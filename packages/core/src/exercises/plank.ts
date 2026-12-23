import type { TrackedExercise } from "../exercise";
import { HIP_BEND, hipFaults, PRONE } from "./floor";

/** 플랭크. 팔뚝이나 손바닥으로 짚고 어깨부터 발목까지 일직선으로 버틴다 */
export const PLANK = {
  id: "plank",
  target: { count: 30, unit: "초" },
  setup: { view: "side", start: "floor" },
  track: {
    kind: "hold",
    during: [
      PRONE,
      // 엎드려 누우면 어깨가 팔꿈치 높이까지 내려온다
      {
        value: { kind: "rise", from: "elbow", to: "shoulder" },
        above: 0.32,
      },
      // 무릎을 대고 있으면 세지 않는다
      {
        value: { kind: "angle", joints: ["hip", "knee", "ankle"] },
        above: 140,
      },
    ],
  },
  posture: { hipBend: { ...HIP_BEND, at: "middle" } },
  faults: hipFaults(-13, 25),
} as const satisfies TrackedExercise;
