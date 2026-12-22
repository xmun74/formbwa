/**
 * 전신 자세 측정 — 판정에 쓰는 자세 값을 몸 전체 기준으로 잰다.
 *
 * 한쪽 관절의 화면 각도만 보면 비스듬히 선 만큼 기울기가 작게 나오고, 어깨가 골반보다 넓은
 * 것까지 기울기로 잡힌다. 그래서 두 가지를 보정한다.
 * 1. 좌우 관절의 가운데 점을 이어 몸의 중심선을 만든다 (몸의 너비가 상쇄된다)
 * 2. 서 있을 때 잰 몸의 방향으로 앞뒤 거리를 되돌린다 (45°로 서면 앞뒤가 약 0.7배로 보인다)
 *
 * 볼 수 없는 것: 등이 둥글게 말리는지는 척추 관절점이 없어서, 무릎이 안으로 모이는지는
 * 옆에서 찍어서 판정하지 않는다.
 */
import type { PostureDef } from "./exercise";
import { LM, type Body, type Joint, type PoseFrame } from "./types";

const BODY_JOINTS: Record<Joint, readonly [left: number, right: number]> = {
  shoulder: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER],
  hip: [LM.LEFT_HIP, LM.RIGHT_HIP],
  knee: [LM.LEFT_KNEE, LM.RIGHT_KNEE],
  ankle: [LM.LEFT_ANKLE, LM.RIGHT_ANKLE],
  heel: [LM.LEFT_HEEL, LM.RIGHT_HEEL],
  toe: [LM.LEFT_FOOT_INDEX, LM.RIGHT_FOOT_INDEX],
};

/** 정면에 가까울수록 보정 배율이 커져 오차도 커진다. 이 각도 아래로는 더 키우지 않는다 */
const MIN_YAW = 30;
/** 몸통 길이 대비 실제 너비. 3D 좌표가 없는 옛 촬영본의 방향을 짐작할 때만 쓴다 */
const SHOULDER_WIDTH = 0.7;
const HIP_WIDTH = 0.4;

/** 골반 너비 대비 발 간격. 스쿼트는 어깨너비로 선다 */
const STANCE_WIDTH = 1.4;

const toDeg = (rad: number) => (rad * 180) / Math.PI;

const sinYaw = (yaw: number) =>
  Math.sin((Math.max(yaw, MIN_YAW) * Math.PI) / 180);

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

/** 카메라를 정면으로 보면 0°, 완전히 옆으로 서면 90° */
function estimateYaw(frame: PoseFrame, points: Body["points"]): number {
  const world = frame.worldLandmarks;
  if (world) {
    // 어깨선과 골반선의 방향 (3D)
    const across = (axis: "x" | "z") =>
      world[LM.LEFT_SHOULDER]![axis] -
      world[LM.RIGHT_SHOULDER]![axis] +
      world[LM.LEFT_HIP]![axis] -
      world[LM.RIGHT_HIP]![axis];
    return toDeg(Math.atan2(Math.abs(across("z")), Math.abs(across("x"))));
  }
  const torso = Math.abs(points.hip.y - points.shoulder.y);
  if (torso === 0) return 90;
  const width = (joint: Joint) => {
    const [l, r] = BODY_JOINTS[joint];
    const dx = frame.landmarks[l]!.x - frame.landmarks[r]!.x;
    return Math.abs(dx * (frame.aspectRatio ?? 1)) / torso;
  };
  const facing =
    (width("shoulder") / SHOULDER_WIDTH + width("hip") / HIP_WIDTH) / 2;
  return toDeg(Math.acos(Math.min(1, facing)));
}

/** 프레임 → 좌우 가운데 점과 몸의 방향 */
export function readBody(frame: PoseFrame): Body {
  const aspectRatio = frame.aspectRatio ?? 1;
  const points = Object.fromEntries(
    Object.entries(BODY_JOINTS).map(([joint, [l, r]]) => {
      const a = frame.landmarks[l]!;
      const b = frame.landmarks[r]!;
      return [
        joint,
        { x: ((a.x + b.x) / 2) * aspectRatio, y: (a.y + b.y) / 2 },
      ];
    }),
  ) as Body["points"];
  const yaw = estimateYaw(frame, points);
  const across = (joint: Joint) => {
    const [l, r] = BODY_JOINTS[joint];
    return (frame.landmarks[l]!.x - frame.landmarks[r]!.x) * aspectRatio;
  };
  // 두 발목의 가로 간격에서 골반 너비로 설명되는 만큼을 빼면 앞뒤 간격이 남는다
  const stride =
    Math.abs(across("ankle") - across("hip") * STANCE_WIDTH) / sinYaw(yaw);
  return { points, yaw, stride };
}

/** 서 있을 때의 몸 — 방향과 크기의 기준 */
export interface StandingBody {
  /** 앞뒤 거리에 곱할 값. 부호는 화면에서 몸이 향한 쪽 */
  forwardScale: number;
  legLength: number;
}

export function standingBody(frames: Body[]): StandingBody {
  const yaw = median(frames.map((b) => b.yaw));
  const footX = median(frames.map((b) => b.points.toe.x - b.points.heel.x));
  return {
    forwardScale: (footX < 0 ? -1 : 1) / sinYaw(yaw),
    legLength: median(frames.map((b) => b.points.ankle.y - b.points.hip.y)),
  };
}

/** 자세 값 하나를 잰다 */
export function measurePosture(
  def: PostureDef,
  body: Body,
  standing: StandingBody,
): number {
  const forward = (from: Joint, to: Joint) =>
    (body.points[to].x - body.points[from].x) * standing.forwardScale;
  const up = (from: Joint, to: Joint) =>
    body.points[from].y - body.points[to].y;
  const lean = ([from, to]: readonly [Joint, Joint]) =>
    toDeg(Math.atan2(forward(from, to), up(from, to)));

  switch (def.kind) {
    case "leanDifference":
      return lean(def.segment) - lean(def.reference);
    case "elevation":
      return toDeg(
        Math.atan2(up(def.from, def.to), Math.abs(forward(def.from, def.to))),
      );
    case "forwardOf":
      return forward(def.reference, def.joint) / standing.legLength;
  }
}
