/** 플랭크 가상 촬영 동작과 정답, 코치 시범 */
import { allFoursPose, plankPose, type PlankShape } from "../floor-pose";
import { squatPose, STANDING } from "../pose";
import { FLOOR_CAMERA, other, type Case, type ExerciseMotion } from "./motion";

/** 버티는 동안 숨 쉬는 만큼만 흔들린다 */
const plank = (
  expected: string[] | null,
  hips: number,
  support: PlankShape["support"] = "forearms",
): Case => ({
  expected,
  down: 1.2,
  up: 1.2,
  pose: (k, body) =>
    plankPose({ support, elbow: 174, hips: hips + k * 2 }, body),
});

const cases: Record<string, Case> = {
  good: plank([], 0),
  good_palms: plank([], 2, "palms"),
  good_high: plank([], 10),
  good_low: plank([], -5),
  sag: plank(["hips_sag"], -25),
  sag_mild: plank(["hips_sag"], -21),
  pike: plank(["hips_high"], 45),
  pike_mild: plank(["hips_high"], 36),
  // 플랭크가 아닌 자세
  all_fours: other((_, body) => allFoursPose({ arch: 0, neck: 0 }, body)),
  stand: other((_, body) => squatPose(STANDING, 0, body)),
  // 엎드려 누운 자세
  lying: other((_, body) => {
    const pose = plankPose(
      { support: "forearms", elbow: 90, hips: -6 },
      { ...body, upperArm: body.upperArm * 0.2 },
    );
    return pose;
  }),
};

export const PLANK_MOTION: ExerciseMotion = {
  cases,
  mirrored: false,
  camera: FLOOR_CAMERA,
  demo: {
    view: -65,
    down: 1.5,
    up: 1.5,
    pose: (k, body) =>
      plankPose({ support: "forearms", elbow: 90, hips: k * 2 }, body),
  },
};
