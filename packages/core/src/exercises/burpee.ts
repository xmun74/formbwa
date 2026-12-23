import type { TrackedExercise } from "../exercise";
import { HIP_BEND, TRUNK_TILT } from "./floor";

/** 엎드린 순간 */
const LOW = { value: TRUNK_TILT, above: 60 } as const;

/** 버피. 서 있다가 바닥을 짚고, 다리를 뒤로 뻗어 플랭크를 만든 뒤 다시 일어선다 */
export const BURPEE = {
  id: "burpee",
  target: { count: 8, unit: "회" },
  setup: { view: "side", start: "standing" },
  track: {
    kind: "cycle",
    signal: TRUNK_TILT,
    rest: { below: 35 },
    reach: 60,
    through: [
      // 손이 바닥까지 내려오고 골반도 낮아져야 한다 (인사, 허리 숙이기와 구분)
      { value: { kind: "rise", from: "ankle", to: "wrist" }, below: 0.4 },
      { value: { kind: "rise", from: "ankle", to: "hip" }, below: 1 },
    ],
    minDurationMs: 1000,
  },
  posture: {
    legs: {
      kind: "angle",
      joints: ["shoulder", "hip", "ankle"],
      at: "highest",
      when: LOW,
    },
    hipBend: { ...HIP_BEND, at: "lowest", when: LOW },
  },
  faults: [
    {
      id: "no_plank",
      label: "다리를 끝까지 뻗지 않음",
      severity: "major",
      anyOf: [
        {
          value: { posture: "legs" },
          limit: { below: 150 },
          confidenceRange: 40,
        },
      ],
    },
    {
      id: "hips_sag",
      label: "골반이 아래로 처짐",
      severity: "major",
      anyOf: [
        {
          value: { posture: "hipBend" },
          limit: { below: -8 },
          confidenceRange: 15,
        },
      ],
    },
  ],
} as const satisfies TrackedExercise;
