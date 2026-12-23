/** 버피 가상 촬영 동작과 정답, 코치 시범 */
import {
  crouchPose,
  mixPose,
  plankPose,
  shiftPose,
  standPose,
} from "../floor-pose";
import type { BodyLengths, BodyPose } from "../pose";
import { squatPose } from "../pose";
import { mix, other, type Case, type ExerciseMotion } from "./motion";

/** 서기 → 쪼그려 손 짚기 → 다리 뻗기. reach는 다리를 뻗은 정도 */
function burpeePose(
  k: number,
  body: BodyLengths,
  { reach = 1, hips = 2 } = {},
): BodyPose {
  const crouch = crouchPose(body);
  if (k < 0.45) return mixPose(standPose(body), crouch, k / 0.45);
  const plank = plankPose({ support: "palms", elbow: 174, hips }, body);
  // 손은 짚은 자리에 두고 발만 뒤로 보낸다
  const back = shiftPose(
    plank,
    crouch.floor!.hands.left.forward - plank.floor!.hands.left.forward,
  );
  const step = (k - 0.45) / 0.55;
  const pose = mixPose(crouch, back, step * reach);
  const lift = body.shin * 0.2 * Math.sin(Math.PI * step);
  return {
    ...pose,
    left: { ...pose.left, lift: pose.left.lift + lift },
    right: { ...pose.right, lift: pose.right.lift + lift },
  };
}

const burpee = (
  expected: string[],
  shape: { reach?: number; hips?: number } = {},
  seconds = 1.5,
): Case => ({
  expected,
  down: seconds,
  up: seconds,
  hold: 0.4,
  pose: (k, body) => burpeePose(k, body, shape),
});

const cases: Record<string, Case> = {
  good: burpee([]),
  good_slow: burpee([], {}, 2.2),
  good_fast: burpee([], {}, 1.0),
  good_high: burpee([], { hips: 14 }),
  no_kick: burpee(["no_plank"], { reach: 0 }),
  half_kick: burpee(["no_plank"], { reach: 0.4 }),
  sag: burpee(["hips_sag"], { hips: -26 }),
  // 버피가 아닌 동작
  squat: other((k, body) =>
    squatPose({ shin: 30, thigh: 3, trunk: 32, heel: 0 }, k, body),
  ),
  toe_touch: other((k, body) => {
    const pose = standPose(body);
    const { left } = pose.floor!.hands;
    const hand = {
      ...left,
      forward: mix(left.forward, 0.25 * (body.shin + body.thigh), k),
      up: mix(left.up, 0.12, k),
    };
    return {
      ...pose,
      hip: { ...pose.hip, forward: pose.hip.forward - 0.12 * k },
      trunk: mix(2, 115, k),
      floor: {
        ...pose.floor!,
        head: 60 * k,
        hands: { left: hand, right: hand },
      },
    };
  }),
  plank: other((_, body) =>
    plankPose({ support: "palms", elbow: 174, hips: 2 }, body),
  ),
};

export const BURPEE_MOTION: ExerciseMotion = {
  cases,
  mirrored: false,
  camera: { yaws: [45, 60, 75, 90], lookAt: 0.85 },
  demo: {
    view: -65,
    down: 1.5,
    up: 1.5,
    pose: (k, body) => burpeePose(k, body),
  },
};
