/** 고양이 자세 가상 촬영 동작과 정답, 코치 시범 */
import { allFoursPose, plankPose, type AllFoursShape } from "../floor-pose";
import {
  FLOOR_CAMERA,
  mix,
  other,
  type Case,
  type ExerciseMotion,
} from "./motion";

/** 등을 젖히고 고개를 든 자세에서 등을 말고 고개를 숙인 자세로 */
const COW = { arch: -22, neck: -35 };
const CAT = { arch: 55, neck: 45 };

const cat = (
  expected: string[],
  shape: Partial<AllFoursShape> = {},
  { size = 1, seconds = 2 } = {},
): Case => ({
  expected,
  down: seconds,
  up: seconds,
  hold: 0.5,
  pose: (k, body) =>
    allFoursPose(
      {
        ...shape,
        arch: mix(COW.arch, mix(COW.arch, CAT.arch, size), k),
        neck: mix(COW.neck, mix(COW.neck, CAT.neck, size), k),
      },
      body,
    ),
});

const cases: Record<string, Case> = {
  good: cat([]),
  good_slow: cat([], {}, { seconds: 3 }),
  good_back: cat([], { back: 8 }),
  good_soft_elbow: cat([], { elbow: 165 }),
  small: cat(["neck_shallow"], {}, { size: 0.62 }),
  hips_back: cat(["hips_back"], { back: 32 }),
  hips_forward: cat(["hips_back"], { back: -28 }),
  bent_elbows: cat(["elbow_bent"], { elbow: 118 }),
  fast: cat(["tempo_too_fast"], {}, { seconds: 0.5 }),
  // 고양이 자세가 아닌 동작
  still: other((_, body) => allFoursPose({ arch: 0, neck: 0 }, body)),
  rock_back: other((k, body) =>
    allFoursPose({ arch: 0, neck: 0, back: 40 * k }, body),
  ),
  plank_nod: other((k, body) =>
    plankPose(
      { support: "palms", elbow: 174, hips: 2, neck: mix(-10, 60, k) },
      body,
    ),
  ),
};

export const CAT_POSE_MOTION: ExerciseMotion = {
  cases,
  mirrored: false,
  camera: FLOOR_CAMERA,
  demo: {
    view: -65,
    down: 2.2,
    up: 2.2,
    hold: 0.8,
    pose: (k, body) =>
      allFoursPose(
        { arch: mix(COW.arch, CAT.arch, k), neck: mix(COW.neck, CAT.neck, k) },
        body,
      ),
  },
};
