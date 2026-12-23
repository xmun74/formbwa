/** 푸시업 가상 촬영 동작과 정답, 코치 시범 */
import { allFoursPose, plankPose } from "../floor-pose";
import {
  FLOOR_CAMERA,
  mix,
  other,
  type Case,
  type ExerciseMotion,
} from "./motion";

interface Shape {
  /** 가장 낮은 자세의 팔꿈치 각도 */
  elbow: number;
  hips?: number;
}

const pushup = (
  expected: string[],
  { elbow, hips = 2 }: Shape,
  { down = 1.6, up = 1.3 } = {},
): Case => ({
  expected,
  down,
  up,
  pose: (k, body) =>
    plankPose({ support: "palms", elbow: mix(174, elbow, k), hips }, body),
});

const cases: Record<string, Case> = {
  good: pushup([], { elbow: 85 }),
  good_deep: pushup([], { elbow: 65 }),
  good_high_hips: pushup([], { elbow: 85, hips: 10 }),
  good_low_hips: pushup([], { elbow: 85, hips: -4 }),
  good_brisk: pushup([], { elbow: 85 }, { down: 1.1, up: 0.9 }),
  shallow: pushup(["elbow_shallow"], { elbow: 130 }),
  shallow_half: pushup(["elbow_shallow"], { elbow: 122 }),
  sag: pushup(["hips_sag"], { elbow: 85, hips: -24 }),
  sag_mild: pushup(["hips_sag"], { elbow: 85, hips: -20 }),
  pike: pushup(["hips_high"], { elbow: 85, hips: 42 }),
  drop: pushup(["tempo_too_fast"], { elbow: 85 }, { down: 0.45, up: 0.5 }),
  // 푸시업이 아닌 동작
  hold: other((_, body) =>
    plankPose({ support: "palms", elbow: 174, hips: 2 }, body),
  ),
  rock_hips: other((k, body) =>
    plankPose({ support: "palms", elbow: 174, hips: mix(0, 40, k) }, body),
  ),
  cat: other((k, body) =>
    allFoursPose({ arch: mix(-20, 50, k), neck: mix(-30, 40, k) }, body),
  ),
};

export const PUSHUP_MOTION: ExerciseMotion = {
  cases,
  mirrored: false,
  camera: FLOOR_CAMERA,
  demo: {
    view: -65,
    down: 1.8,
    up: 1.4,
    pose: (k, body) =>
      plankPose({ support: "palms", elbow: mix(174, 85, k), hips: 2 }, body),
  },
};
