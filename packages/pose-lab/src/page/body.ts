/** 사람 모델 파일 → 자세를 잡을 수 있는 three.js 메시 */
import {
  Bone,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Matrix4,
  MeshStandardMaterial,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector3,
} from "three";
import type { BodyId } from "../clips";
import {
  SEGMENTS,
  type Joints,
  type Posed,
  type Segment,
  type Side,
  type SideJoints,
} from "../skeleton";

interface Look {
  /** 체형 파일과 섞는 비율 */
  targets: Record<string, number>;
  skin: string;
  hair: string;
  top: string;
  bottom: string;
}

const LOOKS: Record<BodyId, Look> = {
  womanA: {
    targets: {
      "asian-female-young": 1,
      "universal-female-young-averagemuscle-averageweight": 1,
    },
    skin: "#e0b08f",
    hair: "#1d1715",
    top: "#5b7f95",
    bottom: "#23262d",
  },
  manA: {
    targets: {
      "asian-male-young": 1,
      "universal-male-young-averagemuscle-averageweight": 1,
    },
    skin: "#cf9d78",
    hair: "#171412",
    top: "#d8d8d4",
    bottom: "#4a4f5a",
  },
  womanB: {
    targets: {
      "caucasian-female-young": 1,
      "universal-female-young-averagemuscle-maxweight": 0.7,
    },
    skin: "#b98262",
    hair: "#3a2418",
    top: "#a34a4a",
    bottom: "#2b2f45",
  },
  manB: {
    targets: {
      "caucasian-male-young": 1,
      "universal-male-young-averagemuscle-minweight": 0.6,
    },
    skin: "#8d5f43",
    hair: "#0f0d0c",
    top: "#3e6b4f",
    bottom: "#8a8479",
  },
};

/** 사람 모델의 뼈 이름 → 우리가 움직이는 부위. 적지 않은 얼굴 뼈는 모두 머리 */
function segmentOf(bone: string): Segment {
  if (/^(root|pelvis|spine0[45])/.test(bone)) return "trunk";
  if (/^(spine|breast|clavicle)/.test(bone)) return "chest";
  const side = bone.endsWith(".L") ? "left" : "right";
  if (/^(shoulder|upperarm)/.test(bone)) return `${side}.upperArm`;
  if (bone.startsWith("lowerarm")) return `${side}.foreArm`;
  if (/^(wrist|metacarpal|finger)/.test(bone)) return `${side}.hand`;
  if (bone.startsWith("upperleg")) return `${side}.thigh`;
  if (bone.startsWith("lowerleg")) return `${side}.shin`;
  if (bone.startsWith("foot")) return `${side}.foot`;
  if (bone.startsWith("toe")) return `${side}.toes`;
  return "head";
}

interface RawSkeleton {
  joints: Record<string, number[]>;
  bones: Record<string, { head: string; tail: string }>;
}

const text = async (path: string) => (await fetch(`/assets/${path}`)).text();

export interface Body {
  mesh: SkinnedMesh;
  rest: Joints;
  setPose: (posed: Posed) => void;
}

/** 모델 원본 단위는 10cm */
const TO_METERS = 0.1;

export async function loadBody(id: BodyId): Promise<Body> {
  const look = LOOKS[id];
  const [obj, skeletonText, weightsText, ...targets] = await Promise.all([
    text("base.obj"),
    text("skeleton.json"),
    text("weights.json"),
    ...Object.keys(look.targets).map((t) => text(`targets/${t}.target`)),
  ]);

  const vertices: Vector3[] = [];
  const faces: number[] = [];
  let group = "";
  for (const line of obj.split("\n")) {
    const [kind, ...parts] = line.trim().split(/\s+/);
    if (kind === "v") {
      const [x, y, z] = parts.map(Number) as [number, number, number];
      vertices.push(new Vector3(x, y, z));
    } else if (kind === "g") {
      group = parts[0]!;
    } else if (kind === "f" && group === "body") {
      const [a, b, c, d] = parts.map((p) => parseInt(p, 10) - 1);
      faces.push(a!, b!, c!);
      if (d !== undefined) faces.push(a!, c!, d);
    }
  }

  Object.values(look.targets).forEach((amount, i) => {
    for (const line of targets[i]!.split("\n")) {
      if (!line.trim() || line.startsWith("#")) continue;
      const [index, x, y, z] = line.trim().split(/\s+/).map(Number);
      vertices[index!]!.add(new Vector3(x, y, z).multiplyScalar(amount));
    }
  });
  for (const v of vertices) v.multiplyScalar(TO_METERS);

  const raw = JSON.parse(skeletonText) as RawSkeleton;
  const joint = (bone: string, end: "head" | "tail" = "head") => {
    const ids = raw.joints[raw.bones[bone]![end]]!;
    return ids
      .reduce((sum, i) => sum.add(vertices[i]!), new Vector3())
      .divideScalar(ids.length);
  };
  const sideJoints = (side: Side): SideJoints => {
    const s = side === "left" ? "L" : "R";
    return {
      shoulder: joint(`upperarm01.${s}`),
      elbow: joint(`lowerarm01.${s}`),
      wrist: joint(`wrist.${s}`),
      hip: joint(`upperleg01.${s}`),
      knee: joint(`lowerleg01.${s}`),
      ankle: joint(`foot.${s}`),
      ball: joint(`toe1-1.${s}`),
      toe: joint(`toe1-2.${s}`, "tail"),
    };
  };
  const [left, right] = [sideJoints("left"), sideJoints("right")];
  const floor = Math.min(...faces.map((i) => vertices[i]!.y));
  const shift = new Vector3(0, -floor, 0);
  for (const v of vertices) v.add(shift);
  const neck = joint("neck01");
  for (const j of [left, right]) for (const p of Object.values(j)) p.add(shift);
  const rest: Joints = {
    pelvis: left.hip.clone().add(right.hip).multiplyScalar(0.5),
    neck,
    left,
    right,
  };

  // 뼈 139개의 가중치를 부위별로 합친다
  const weights = JSON.parse(weightsText) as {
    weights: Record<string, [number, number][]>;
  };
  const perVertex = vertices.map(() => new Map<number, number>());
  for (const [bone, list] of Object.entries(weights.weights)) {
    const segment = SEGMENTS.indexOf(segmentOf(bone));
    for (const [v, w] of list) {
      const map = perVertex[v]!;
      map.set(segment, (map.get(segment) ?? 0) + w);
    }
  }

  const skinIndex: number[] = [];
  const skinWeight: number[] = [];
  const colors: number[] = [];
  const headTop = Math.max(...faces.map((i) => vertices[i]!.y));
  vertices.forEach((v, i) => {
    const top = [...perVertex[i]!].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((s, [, w]) => s + w, 0) || 1;
    for (let n = 0; n < 4; n++) {
      skinIndex.push(top[n]?.[0] ?? 0);
      skinWeight.push((top[n]?.[1] ?? 0) / sum);
    }
    const segment = SEGMENTS[top[0]?.[0] ?? 0]!;
    const isHair =
      segment === "head" &&
      v.y > headTop - 0.19 &&
      (v.z < neck.z + 0.02 || v.y > headTop - 0.05);
    const color =
      segment.endsWith("toes") || segment.endsWith("foot")
        ? "#e8e8ea"
        : segment.endsWith("thigh") || segment.endsWith("shin")
          ? look.bottom
          : segment === "trunk" || segment === "chest"
            ? v.y < rest.pelvis.y + 0.1
              ? look.bottom
              : look.top
            : segment.endsWith("upperArm") && v.y > left.elbow.y + 0.06
              ? look.top
              : isHair
                ? look.hair
                : look.skin;
    colors.push(...new Color(color).toArray());
  });

  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute(
      vertices.flatMap((v) => v.toArray()),
      3,
    ),
  );
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setAttribute("skinIndex", new Uint16BufferAttribute(skinIndex, 4));
  geometry.setAttribute(
    "skinWeight",
    new Float32BufferAttribute(skinWeight, 4),
  );
  geometry.setIndex(faces);
  geometry.computeVertexNormals();

  // 뼈는 계층 없이 두고 부위별 변환을 직접 넣는다
  const bones = SEGMENTS.map(() => {
    const bone = new Bone();
    bone.matrixAutoUpdate = false;
    return bone;
  });
  const mesh = new SkinnedMesh(
    geometry,
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
  );
  mesh.add(...bones);
  mesh.bind(
    new Skeleton(
      bones,
      bones.map(() => new Matrix4()),
    ),
    new Matrix4(),
  );
  mesh.frustumCulled = false;
  mesh.castShadow = true;

  return {
    mesh,
    rest,
    setPose: ({ transforms }) =>
      SEGMENTS.forEach((s, i) => bones[i]!.matrix.copy(transforms[s])),
  };
}
