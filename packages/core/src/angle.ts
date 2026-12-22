/**
 * 3관절 각도 계산(atan2)과 프레임 → 특징값 추출 (TRD-FE §5.1).
 * 랜드마크는 x·y가 각각 화면 너비·높이로 나뉜 값이라, x에 화면 비율(가로/세로)을 곱해
 * 두 축의 단위를 맞춘 뒤 각도를 잰다. (원근 보정은 캘리브 대비 상대값으로 §5.3)
 */
import { metricJoints, type ExerciseConfig, type MetricDef } from "./exercise";
import {
  LM,
  type Joint,
  type Landmark,
  type Leg,
  type PoseFeatures,
  type PoseFrame,
} from "./types";

interface Pt {
  x: number;
  y: number;
}

/** 꼭짓점 b에서 a–b–c가 이루는 내각 (0~180도). atan2로 안정적. */
export function angleABC(a: Pt, b: Pt, c: Pt): number {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const cbx = c.x - b.x;
  const cby = c.y - b.y;
  const dot = abx * cbx + aby * cby;
  const cross = abx * cby - aby * cbx;
  return (Math.atan2(Math.abs(cross), dot) * 180) / Math.PI;
}

/** 벡터 a→b가 수직(위)에서 벌어진 각 (0~180도). 이미지 좌표라 위는 y 감소 방향. */
export function angleFromVertical(a: Pt, b: Pt): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  // up = (0, -1): dot = -vy, cross = -vx
  return (Math.atan2(Math.abs(vx), -vy) * 180) / Math.PI;
}

function dist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function visSum(lms: Landmark[], idxs: number[]): number {
  return idxs.reduce((s, i) => s + (lms[i]?.visibility ?? 0), 0);
}

/**
 * 전신이 프레임 안에 제대로 들어왔는지 (배치 게이트, F1-5).
 * 가시성 높은 쪽의 어깨~발목이 모두 보이고, 화면 여백(margin) 안쪽에 있으면 true.
 */
export function isFullBodyInFrame(
  frame: PoseFrame,
  margin = 0.05,
  minVisibility = 0.6,
): boolean {
  const lm = frame.landmarks;
  const left = [LM.LEFT_SHOULDER, LM.LEFT_HIP, LM.LEFT_KNEE, LM.LEFT_ANKLE];
  const right = [
    LM.RIGHT_SHOULDER,
    LM.RIGHT_HIP,
    LM.RIGHT_KNEE,
    LM.RIGHT_ANKLE,
  ];
  const chain = visSum(lm, left) >= visSum(lm, right) ? left : right;

  return chain.every((i) => {
    const p = lm[i];
    if (!p || p.visibility < minVisibility) return false;
    return (
      p.x >= margin && p.x <= 1 - margin && p.y >= margin && p.y <= 1 - margin
    );
  });
}

const JOINT_INDEX: Record<PoseFeatures["side"], Record<Joint, number>> = {
  left: {
    shoulder: LM.LEFT_SHOULDER,
    hip: LM.LEFT_HIP,
    knee: LM.LEFT_KNEE,
    ankle: LM.LEFT_ANKLE,
  },
  right: {
    shoulder: LM.RIGHT_SHOULDER,
    hip: LM.RIGHT_HIP,
    knee: LM.RIGHT_KNEE,
    ankle: LM.RIGHT_ANKLE,
  },
};

function measure(def: MetricDef, at: (joint: Joint) => Pt): number {
  switch (def.kind) {
    case "angle": {
      const [a, b, c] = def.joints;
      return angleABC(at(a), at(b), at(c));
    }
    case "lean":
      return angleFromVertical(at(def.from), at(def.to));
    case "horizontalOffset": {
      const from = at(def.from);
      const to = at(def.to);
      const length = dist(from, to);
      return length > 0 ? Math.abs(to.x - from.x) / length : 0;
    }
  }
}

function readLeg(
  lm: Landmark[],
  side: PoseFeatures["side"],
  toScreen: (p: Pt) => Pt,
  minVisibility: number,
): Leg {
  const index = JOINT_INDEX[side];
  const joints = [lm[index.hip]!, lm[index.knee]!, lm[index.ankle]!] as const;
  const [hip, knee, ankle] = joints.map(toScreen) as [Pt, Pt, Pt];
  return {
    hip,
    ankle,
    kneeAngle: angleABC(hip, knee, ankle),
    visible: joints.every((p) => p.visibility >= minVisibility),
  };
}

/**
 * 프레임 → 운동 설정에 선언된 측정값. 가시성 높은 쪽(측면 45° 촬영이라 한쪽이 잘 보임)을 고른다.
 * 측정에 쓰는 관절이 하나라도 `minVisibility` 미만이면 null (그 프레임은 판정 제외 — TRD-FE §4).
 */
export function extractFeatures(
  frame: PoseFrame,
  exercise: ExerciseConfig,
  minVisibility = 0.5,
): PoseFeatures | null {
  const lm = frame.landmarks;
  const joints = [
    ...new Set(Object.values(exercise.metrics).flatMap(metricJoints)),
  ];
  const indexes = (side: PoseFeatures["side"]) =>
    joints.map((j) => JOINT_INDEX[side][j]);

  const side =
    visSum(lm, indexes("left")) >= visSum(lm, indexes("right"))
      ? "left"
      : "right";
  if (indexes(side).some((i) => !(lm[i] && lm[i].visibility >= minVisibility)))
    return null;

  const aspectRatio = frame.aspectRatio ?? 1;
  const toScreen = (p: Pt): Pt => ({ x: p.x * aspectRatio, y: p.y });
  const at = (joint: Joint): Pt => toScreen(lm[JOINT_INDEX[side][joint]]!);

  return {
    metrics: Object.fromEntries(
      Object.entries(exercise.metrics).map(([name, def]) => [
        name,
        measure(def, at),
      ]),
    ),
    side,
    legs: {
      left: readLeg(lm, "left", toScreen, minVisibility),
      right: readLeg(lm, "right", toScreen, minVisibility),
    },
  };
}
