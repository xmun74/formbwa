/** 마운틴클라이머 가상 촬영 동작과 정답, 코치 시범 */
import { kneeDrivePose, plankPose } from "../floor-pose";
import {
  FLOOR_CAMERA,
  mix,
  other,
  type Case,
  type ExerciseMotion,
} from "./motion";

const drive = (
  expected: string[],
  { tuck, hips = 6 }: { tuck: number; hips?: number },
  seconds = 0.5,
): Case => ({
  expected,
  down: seconds,
  up: seconds,
  pose: (k, body) =>
    kneeDrivePose({ support: "palms", elbow: 174, hips }, tuck * k, body),
});

const cases: Record<string, Case> = {
  good: drive([], { tuck: 100 }),
  good_deep: drive([], { tuck: 115 }),
  good_slow: drive([], { tuck: 100 }, 1.1),
  good_fast: drive([], { tuck: 100 }, 0.3),
  good_high: drive([], { tuck: 100, hips: 16 }),
  shallow: drive(["knee_shallow"], { tuck: 58 }),
  shallow_half: drive(["knee_shallow"], { tuck: 66 }),
  pike: drive(["hips_high"], { tuck: 85, hips: 60 }),
  pike_mild: drive(["hips_high"], { tuck: 85, hips: 50 }),
  // 마운틴클라이머가 아닌 동작
  hold: other((_, body) =>
    plankPose({ support: "palms", elbow: 174, hips: 4 }, body),
  ),
  pushup: other((k, body) =>
    plankPose({ support: "palms", elbow: mix(174, 85, k), hips: 2 }, body),
  ),
};

export const MOUNTAIN_CLIMBER_MOTION: ExerciseMotion = {
  cases,
  mirrored: true,
  camera: FLOOR_CAMERA,
  demo: {
    view: -65,
    down: 0.6,
    up: 0.6,
    bothSides: true,
    pose: (k, body) =>
      kneeDrivePose({ support: "palms", elbow: 174, hips: 6 }, 100 * k, body),
  },
};
