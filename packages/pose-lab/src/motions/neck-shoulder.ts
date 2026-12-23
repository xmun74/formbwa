/** 목/어깨 스트레칭 가상 촬영 동작과 정답, 코치 시범 */
import { squatPose, STANDING, type BodyLengths, type BodyPose } from "../pose";
import { other, type Case, type ExerciseMotion } from "./motion";

/** 왼손을 머리에 얹고 고개를 왼쪽으로 기울인다 */
const tiltPose = (
  k: number,
  body: BodyLengths,
  { head, trunk = 0, hand = true }: Shape,
): BodyPose => ({
  ...squatPose(STANDING, 0, body),
  headTilt: head * k,
  trunkTilt: trunk * k,
  arms: hand
    ? { kind: "head", amount: Math.min(1, k * 1.5), only: "left" }
    : { kind: "down", amount: 0 },
});

interface Shape {
  head: number;
  trunk?: number;
  hand?: boolean;
}

const tilt = (expected: string[], shape: Shape, hold = 5): Case => ({
  expected,
  down: 1.2,
  up: 1.2,
  hold,
  pose: (k, body) => tiltPose(k, body, shape),
});

const cases: Record<string, Case> = {
  good: tilt([], { head: 35 }),
  good_no_hand: tilt([], { head: 32, hand: false }),
  good_deep: tilt([], { head: 45 }),
  good_long: tilt([], { head: 35 }, 8),
  lean: tilt(["trunk_lean"], { head: 40, trunk: 18 }),
  lean_no_hand: tilt(["trunk_lean"], { head: 40, trunk: 15, hand: false }),
  shallow: tilt(["neck_shallow"], { head: 17 }),
  shallow_no_hand: tilt(["neck_shallow"], { head: 17, hand: false }),
  short: tilt(["hold_short"], { head: 35 }, 0.4),
  // 스트레칭이 아닌 동작
  stand: other((_, body) => squatPose(STANDING, 0, body)),
  squat: other((k, body) =>
    squatPose({ shin: 30, thigh: 3, trunk: 32, heel: 0 }, k, body),
  ),
  hand_only: other((k, body) => tiltPose(k, body, { head: 0 })),
};

export const NECK_SHOULDER_MOTION: ExerciseMotion = {
  cases,
  mirrored: true,
  // 고개를 옆으로 기울이는 운동이라 정면에서 찍는다
  camera: { yaws: [0, 10, 20, 5], lookAt: 0.85 },
  demo: {
    view: 0,
    down: 1.2,
    up: 1.2,
    hold: 1.6,
    bothSides: true,
    pose: (k, body) => tiltPose(k, body, { head: 32 }),
  },
};
