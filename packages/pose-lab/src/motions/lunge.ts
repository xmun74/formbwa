/**
 * 런지 가상 촬영 동작과 정답, 코치 시범.
 * 보폭과 정강이 각도는 PMC10667687(보폭별 스플릿 스쿼트)의 측정값을 따랐다.
 */
import {
  lungePose,
  squatPose,
  STANDING,
  steppingLungePose,
  type LegLengths,
  type LungeShape,
} from "../pose";
import { mix, other, type Case, type ExerciseMotion } from "./motion";

/** 다리를 벌리고 선 채 제자리에서 내려간다 */
const lunge = (
  expected: string[],
  shape: LungeShape,
  { down = 2, up = 1.5 } = {},
): Case => ({
  expected,
  down,
  up,
  pose: (k, legs) => lungePose(shape, k, legs),
});

/** 서 있다가 앞으로 내딛고 돌아온다 */
const stepping = (expected: string[], shape: LungeShape): Case => ({
  expected,
  down: 2,
  up: 1.6,
  pose: (k, legs) => steppingLungePose(shape, k, legs),
});

const stand = (legs: LegLengths) => squatPose(STANDING, 0, legs);

const GOOD: LungeShape = { stride: 0.95, shin: 5, thigh: 3, trunk: 6 };

const cases: Record<string, Case> = {
  // 정상 — 사람마다 다른 정상 자세를 넓게 둔다
  good: lunge([], GOOD),
  good_short: lunge([], { stride: 0.75, shin: 14, thigh: 5, trunk: 10 }),
  good_long: lunge([], { stride: 1.1, shin: 0, thigh: 4, trunk: 8 }),
  good_leaning: lunge([], { stride: 0.95, shin: 10, thigh: 6, trunk: 20 }),
  good_step: stepping([], { stride: 0.9, shin: 8, thigh: 5, trunk: 8 }),
  good_brisk: lunge([], GOOD, { down: 1.6, up: 1.1 }),
  // 앞무릎이 발끝을 넘어 앞으로 쏠림
  knee_forward: lunge(["knee_over_toe"], {
    stride: 0.7,
    shin: 40,
    thigh: 8,
    trunk: 8,
  }),
  knee_forward_step: stepping(["knee_over_toe"], {
    stride: 0.75,
    shin: 42,
    thigh: 5,
    trunk: 12,
  }),
  // 상체를 너무 숙임
  bent: lunge(["back_bent"], { stride: 0.95, shin: 6, thigh: 8, trunk: 50 }),
  bent_severe: lunge(["back_bent"], {
    stride: 0.9,
    shin: 10,
    thigh: 12,
    trunk: 65,
  }),
  // 얕게 내려감. shallow는 골반이 5cm쯤만 움직인다
  shallow: lunge(["knee_shallow"], {
    stride: 0.8,
    shin: 5,
    thigh: 48,
    trunk: 6,
  }),
  shallow_step: stepping(["knee_shallow"], {
    stride: 0.8,
    shin: 8,
    thigh: 46,
    trunk: 6,
  }),
  // 반동으로 떨어짐
  drop: lunge(["tempo_too_fast"], GOOD, { down: 0.6, up: 0.6 }),
  drop_mild: lunge(["tempo_too_fast"], GOOD, { down: 0.8, up: 0.8 }),
  // 런지가 아닌 동작
  squat: other((k, legs) =>
    squatPose({ shin: 30, thigh: 3, trunk: 32, heel: 0 }, k, legs),
  ),
  leg_lift: other((k, legs) => ({
    ...stand(legs),
    left: { forward: 0.15 * k, lift: 0.4 * k, heel: 0 },
  })),
  // 한 발만 내디뎠다 돌아온다
  step_only: other((k, legs) => {
    const pose = stand(legs);
    return {
      ...pose,
      hip: { forward: 0.22 * k, up: pose.hip.up * mix(1, 0.94, k) },
      left: { forward: 0.45 * k, lift: 0.08 * Math.sin(Math.PI * k), heel: 0 },
      right: { forward: 0, lift: 0, heel: 20 * k },
    };
  }),
  bow: other((k, legs) => ({
    ...stand(legs),
    hip: { forward: -0.14 * k, up: stand(legs).hip.up * mix(1, 0.975, k) },
    trunk: 2 + 73 * k,
    arms: { kind: "down", amount: 0 },
  })),
  // 새 동작은 끝에 더한다. 순서가 바뀌면 앞 동작의 촬영 방향도 바뀐다
  shallow_half: lunge(["knee_shallow"], {
    stride: 0.9,
    shin: 6,
    thigh: 40,
    trunk: 8,
  }),
};

export const LUNGE_MOTION: ExerciseMotion = {
  cases,
  mirrored: true,
  demo: { down: 2, up: 2, pose: (k, legs) => lungePose(GOOD, k, legs) },
};
