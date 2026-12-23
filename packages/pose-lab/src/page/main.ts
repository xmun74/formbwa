/** 브라우저에서 도는 가상 촬영장: 자세를 그리고, 앱과 같은 모델로 관절점을 뽑는다 */
import {
  FilesetResolver,
  PoseLandmarker,
  type NormalizedLandmark,
} from "@mediapipe/tasks-vision";
import {
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from "three";
import { timeline, type BodyId, type Clip } from "../clips";
import { MOTIONS } from "../motions";
import { mirrorPose } from "../pose";
import {
  applyPose,
  bodyLengths,
  measureTruth,
  type Joints,
  type Posed,
  type Truth,
} from "../skeleton";
import { loadBody, type Body } from "./body";

const WIDTH = 640;
const HEIGHT = 480;

export interface Recording {
  frames: {
    timestampMs: number;
    landmarks: NormalizedLandmark[];
    worldLandmarks: { x: number; y: number; z: number }[];
  }[];
  /** 관절점을 찾지 못한 프레임 수 */
  missed: number;
  /** 가장 낮은 자세의 실제 값 */
  truth: Truth;
  /** 가장 낮은 자세의 화면 (JPEG data URL) */
  still: string;
}

const canvas = document.querySelector("canvas")!;
const renderer = new WebGLRenderer({
  canvas,
  antialias: true,
  preserveDrawingBuffer: true,
});
renderer.setSize(WIDTH, HEIGHT, false);
renderer.shadowMap.enabled = true;

const scene = new Scene();
scene.background = new Color("#cfcac2");
scene.add(new HemisphereLight("#ffffff", "#8a7f74", 2));
const sun = new DirectionalLight("#fff4e6", 2);
sun.position.set(1.5, 3.5, 2.5);
sun.castShadow = true;
scene.add(sun);
const floor = new Mesh(
  new PlaneGeometry(12, 12),
  new MeshStandardMaterial({ color: "#a98d70", roughness: 0.9 }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const wall = new Mesh(
  new PlaneGeometry(12, 5),
  new MeshStandardMaterial({ color: "#d9d4cb", roughness: 1 }),
);
wall.position.set(0, 2.5, -1.6);
scene.add(wall);

/** 노트북 웹캠에 가까운 화각 */
const camera = new PerspectiveCamera(48, WIDTH / HEIGHT, 0.1, 20);

const bodies = new Map<BodyId, Promise<Body>>();
const getBody = (id: BodyId) => {
  let body = bodies.get(id);
  if (!body) bodies.set(id, (body = loadBody(id)));
  return body;
};

const vision = await FilesetResolver.forVisionTasks("/wasm");
let landmarker: PoseLandmarker | undefined;

/** 앞 영상의 추적이 남지 않게 영상마다 새로 만든다 */
async function newLandmarker() {
  landmarker?.close();
  landmarker = await PoseLandmarker.createFromOptions(vision, {
    // 어디서 만들어도 같은 결과가 나오도록 GPU 대신 CPU
    baseOptions: { modelAssetPath: "/assets/pose.task", delegate: "CPU" },
    runningMode: "VIDEO",
    numPoses: 1,
  });
  return landmarker;
}

/** 바닥을 짚은 몸의 앞뒤 가운데. 서 있으면 0 */
function middleOf({ neck, left, right }: Joints): number {
  const ends = [neck.z, left.ankle.z, right.ankle.z];
  const middle = (Math.max(...ends) + Math.min(...ends)) / 2;
  return Math.abs(neck.z - left.ankle.z) > 0.5 ? middle : 0;
}

async function record(clip: Clip): Promise<Recording> {
  const { mesh, rest, setPose } = await getBody(clip.body);
  const action = MOTIONS[clip.exerciseId].cases[clip.caseId]!;
  const lengths = bodyLengths(rest);

  scene.add(mesh);
  mesh.rotation.y =
    ((clip.facing === "right" ? 1 : -1) * clip.yaw * Math.PI) / 180;
  camera.position.set(0, clip.camera.height, clip.camera.distance);
  camera.lookAt(0, clip.camera.lookAt, 0);
  // 엎드린 몸은 앞뒤로 길어, 몸의 가운데를 화면 가운데에 둔다
  const start = applyPose(rest, action.pose(0, lengths)).joints;
  const end = applyPose(rest, action.pose(1, lengths)).joints;
  const middle = (middleOf(start) + middleOf(end)) / 2;
  mesh.position.set(
    -Math.sin(mesh.rotation.y) * middle,
    0,
    -Math.cos(mesh.rotation.y) * middle,
  );

  const model = await newLandmarker();
  const frames: Recording["frames"] = [];
  let missed = 0;
  let lowest: { k: number; posed: Posed } | undefined;
  for (const { timestampMs, k } of timeline(action)) {
    const pose = action.pose(k, lengths);
    const posed = applyPose(rest, clip.mirrored ? mirrorPose(pose) : pose);
    setPose(posed);
    renderer.render(scene, camera);
    if (k > (lowest?.k ?? -1)) lowest = { k, posed };
    const { landmarks, worldLandmarks } = model.detectForVideo(
      canvas,
      timestampMs,
    );
    if (landmarks[0] && worldLandmarks[0]) {
      frames.push({
        timestampMs,
        landmarks: landmarks[0],
        worldLandmarks: worldLandmarks[0],
      });
    } else {
      missed++;
    }
  }
  const { posed } = lowest!;
  setPose(posed);
  renderer.render(scene, camera);
  const still = canvas.toDataURL("image/jpeg", 0.8);
  scene.remove(mesh);
  return { frames, missed, truth: measureTruth(posed.joints), still };
}

declare global {
  interface Window {
    record: typeof record;
  }
}
window.record = record;
