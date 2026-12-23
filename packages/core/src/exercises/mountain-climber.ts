import type { TrackedExercise } from "../exercise";
import { PRONE } from "./floor";

const HIP_ANGLE = {
  kind: "angle",
  joints: ["shoulder", "hip", "knee"],
} as const;

/** 마운틴클라이머. 플랭크를 지키며 무릎을 번갈아 가슴 쪽으로 당긴다. 한쪽 무릎이 1회다 */
export const MOUNTAIN_CLIMBER = {
  id: "mountain-climber",
  target: { count: 20, unit: "회" },
  setup: { view: "side", start: "floor" },
  track: {
    kind: "cycle",
    signal: HIP_ANGLE,
    perSide: true,
    // 골반이 솟은 채로 당기면 뻗은 자세의 각도부터 작다
    relative: true,
    rest: { above: 0.9 },
    reach: 0.75,
    during: [
      PRONE,
      // 한쪽 다리는 늘 뒤로 뻗어 있다. 네발로 엎드리거나 두 다리를 함께 당기는 동작과 구분한다
      {
        value: {
          kind: "angle",
          joints: ["shoulder", "hip", "ankle"],
          wider: true,
        },
        above: 102,
      },
    ],
    minDurationMs: 400,
  },
  posture: {
    hipAngle: { ...HIP_ANGLE, at: "lowest" },
    trunk: { kind: "tilt", from: "hip", to: "shoulder", at: "middle" },
  },
  faults: [
    {
      id: "hips_high",
      label: "골반이 위로 솟음",
      severity: "major",
      anyOf: [
        {
          value: { posture: "trunk" },
          limit: { above: 95 },
          confidenceRange: 20,
        },
      ],
    },
    {
      id: "knee_shallow",
      label: "무릎을 덜 당김",
      severity: "minor",
      anyOf: [
        {
          value: { posture: "hipAngle" },
          limit: { above: 105 },
          confidenceRange: 30,
        },
      ],
    },
  ],
} as const satisfies TrackedExercise;
