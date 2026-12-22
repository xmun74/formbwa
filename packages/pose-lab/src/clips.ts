/**
 * 가상 촬영 목록 — 어떤 몸이 어떤 방향에서 무슨 동작을 하는지와 그 정답.
 * 정답은 자세를 정할 때 함께 적는다. 판정 결과를 보고 고치지 않는다.
 */
import {
  PLANTED,
  squatPose,
  STANDING,
  type Arms,
  type BodyPose,
  type LegLengths,
  type SquatAngles,
} from "./pose";

export type BodyId = "womanA" | "manA" | "womanB" | "manB";

interface Case {
  /** 나와야 하는 결함. 빈 배열이면 정상, null이면 스쿼트로 세면 안 되는 동작 */
  expected: string[] | null;
  /** 내려가는, 올라오는 데 걸리는 시간(초) */
  down: number;
  up: number;
  pose: (k: number, legs: LegLengths) => BodyPose;
}

/** 빠르기는 직접 찍은 촬영본에 맞췄다: 정상은 약 2초, 빠른 템포는 1초 안에 내려간다 */
const squat = (
  expected: string[],
  bottom: SquatAngles,
  { down = 2, up = 1.3, arms = "front" as Arms } = {},
): Case => ({
  expected,
  down,
  up,
  pose: (k, legs) => squatPose(bottom, k, legs, arms),
});

const other = (pose: Case["pose"]): Case => ({
  expected: null,
  down: 1.2,
  up: 1.2,
  pose,
});

const stand = (legs: LegLengths) => squatPose(STANDING, 0, legs);

export const CASES: Record<string, Case> = {
  // 정상 — 사람마다 다른 정상 자세를 넓게 둔다
  good_parallel: squat([], { shin: 30, thigh: 3, trunk: 32, heel: 0 }),
  good_deep: squat([], { shin: 36, thigh: -12, trunk: 36, heel: 0 }),
  good_upright: squat([], { shin: 32, thigh: 8, trunk: 22, heel: 0 }),
  good_hip_back: squat([], { shin: 21, thigh: 8, trunk: 38, heel: 0 }),
  good_brisk: squat(
    [],
    { shin: 30, thigh: 5, trunk: 30, heel: 0 },
    { down: 1.6, up: 1, arms: "chest" },
  ),
  // 무릎이 발끝을 많이 넘음
  knee_forward: squat(["knee_over_toe"], {
    shin: 50,
    thigh: 10,
    trunk: 16,
    heel: 15,
  }),
  knee_forward_leaning: squat(["knee_over_toe"], {
    shin: 55,
    thigh: 0,
    trunk: 42,
    heel: 20,
  }),
  knee_forward_upright: squat(["knee_over_toe"], {
    shin: 52,
    thigh: 24,
    trunk: 4,
    heel: 22,
  }),
  // 상체를 너무 숙임
  bent: squat(["back_bent"], { shin: 22, thigh: 10, trunk: 62, heel: 0 }),
  bent_severe: squat(["back_bent"], {
    shin: 14,
    thigh: 22,
    trunk: 75,
    heel: 0,
  }),
  // 얕게 앉음
  shallow: squat(["knee_shallow"], { shin: 17, thigh: 55, trunk: 18, heel: 0 }),
  shallow_half: squat(["knee_shallow"], {
    shin: 22,
    thigh: 45,
    trunk: 24,
    heel: 0,
  }),
  // 반동으로 떨어짐
  drop: squat(
    ["tempo_too_fast"],
    { shin: 30, thigh: 5, trunk: 32, heel: 0 },
    { down: 0.6, up: 0.6 },
  ),
  drop_mild: squat(
    ["tempo_too_fast"],
    { shin: 30, thigh: 5, trunk: 32, heel: 0 },
    { down: 0.8, up: 0.8 },
  ),
  // 스쿼트가 아닌 동작
  leg_lift: other((k, legs) => ({
    ...stand(legs),
    left: { forward: 0.12 * k, lift: 0.32 * k, heel: 0 },
  })),
  lunge: other((k, legs) => {
    const pose = stand(legs);
    return {
      ...pose,
      hip: { forward: 0.02, up: pose.hip.up * mixDown(0.95, 0.6, k) },
      trunk: 6,
      left: { ...PLANTED, forward: 0.38 },
      right: { forward: -0.38, lift: 0, heel: 35 + 25 * k },
    };
  }),
  bow: other((k, legs) => ({
    ...stand(legs),
    hip: { forward: -0.14 * k, up: stand(legs).hip.up * mixDown(1, 0.975, k) },
    trunk: 2 + 73 * k,
    arms: { kind: "down", amount: 0 },
  })),
  reach: other((k, legs) => ({
    ...stand(legs),
    arms: { kind: "front", amount: k },
  })),
};

function mixDown(from: number, to: number, k: number): number {
  return from + (to - from) * k;
}

export type CaseId = keyof typeof CASES & string;

export interface Clip {
  id: string;
  caseId: CaseId;
  body: BodyId;
  /** 카메라를 정면으로 보면 0°, 완전히 옆으로 서면 90° */
  yaw: number;
  /** 화면에서 몸이 향하는 쪽 */
  facing: "left" | "right";
  camera: { height: number; distance: number };
  /** tune은 기준값을 정할 때, check는 정한 뒤 확인할 때만 쓴다 */
  split: "tune" | "check";
}

const BODIES: { body: BodyId; split: Clip["split"] }[] = [
  { body: "womanA", split: "tune" },
  { body: "manA", split: "tune" },
  { body: "womanB", split: "check" },
  { body: "manB", split: "check" },
];
const YAWS = [45, 60, 75, 90];
/** 책상 위 노트북과 낮은 탁자 위 노트북 */
const CAMERAS = [
  { height: 1.0, distance: 2.6 },
  { height: 0.7, distance: 3.0 },
];

/** 모든 동작 × 몸을 방향 2개씩으로 찍는다. 방향은 돌아가며 골고루 배정한다 */
export function listClips(): Clip[] {
  return Object.keys(CASES).flatMap((caseId, c) =>
    BODIES.flatMap(({ body, split }, b) =>
      [0, 1].map((n): Clip => {
        const yaw = YAWS[(c + b + n * 2) % YAWS.length]!;
        const facing = (c + n) % 2 === 0 ? "right" : "left";
        return {
          id: `${caseId}/${body}/${yaw}${facing[0]}`,
          caseId,
          body,
          yaw,
          facing,
          camera: CAMERAS[(b + n) % CAMERAS.length]!,
          split,
        };
      }),
    ),
  );
}

/** 서기 0.8초 → 동작 1회 → 서기 0.6초 */
const LEAD = 0.8;
const HOLD = 0.15;
const TAIL = 0.6;
const FPS = 20;

/** 프레임마다의 시각(ms)과 동작의 진행 정도(0 서기 ~ 1 끝) */
export function timeline({
  down,
  up,
}: Pick<Case, "down" | "up">): { timestampMs: number; k: number }[] {
  const ease = (x: number) =>
    (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, x)))) / 2;
  const total = LEAD + down + HOLD + up + TAIL;
  return Array.from({ length: Math.round(total * FPS) }, (_, i) => {
    const t = i / FPS;
    const k =
      t < LEAD + down + HOLD
        ? ease((t - LEAD) / down)
        : 1 - ease((t - LEAD - down - HOLD) / up);
    return { timestampMs: Math.round(t * 1000), k };
  });
}
