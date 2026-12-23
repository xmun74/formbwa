/** 스쿼트 가상 촬영 동작과 정답 */
import {
  PLANTED,
  squatPose,
  STANDING,
  type Arms,
  type LegLengths,
  type SquatAngles,
} from "../pose";
import { mix, other, type Case, type ExerciseMotion } from "./motion";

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

const stand = (legs: LegLengths) => squatPose(STANDING, 0, legs);

const cases: Record<string, Case> = {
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
      hip: { forward: 0.02, up: pose.hip.up * mix(0.95, 0.6, k) },
      trunk: 6,
      left: { ...PLANTED, forward: 0.38 },
      right: { forward: -0.38, lift: 0, heel: 35 + 25 * k },
    };
  }),
  bow: other((k, legs) => ({
    ...stand(legs),
    hip: { forward: -0.14 * k, up: stand(legs).hip.up * mix(1, 0.975, k) },
    trunk: 2 + 73 * k,
    arms: { kind: "down", amount: 0 },
  })),
  reach: other((k, legs) => ({
    ...stand(legs),
    arms: { kind: "front", amount: k },
  })),
};

/** Mixamo 캐릭터의 시범은 기존 모션 파일(`3d-assets/motions/squat.fbx`)을 쓴다 */
export const SQUAT_MOTION: ExerciseMotion = {
  cases,
  mirrored: false,
  demo: {
    down: 1.8,
    up: 1.5,
    pose: (k, legs) =>
      squatPose({ shin: 30, thigh: 3, trunk: 32, heel: 0 }, k, legs),
  },
};
