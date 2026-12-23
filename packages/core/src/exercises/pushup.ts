import type { TrackedExercise } from "../exercise";
import { HIP_BEND, hipFaults, LEGS_BACK, PRONE } from "./floor";

/**
 * 푸시업. 팔꿈치가 90°로 굽을 때까지 내려가고 머리부터 발끝까지 일직선을 지킨다
 * (FitnessGram 푸시업 검사 기준: 3초에 1회).
 */
export const PUSHUP = {
  id: "pushup",
  target: { count: 10, unit: "회" },
  setup: { view: "side", start: "floor" },
  track: {
    kind: "cycle",
    // 팔꿈치 각도는 같은 자세도 몸과 방향에 따라 25°까지 다르게 보여, 어깨 높이로 잰다
    signal: { kind: "height", from: "wrist", to: "shoulder" },
    relative: true,
    rest: { above: 0.95 },
    reach: 0.91,
    during: [PRONE, LEGS_BACK],
    minDurationMs: 500,
  },
  posture: {
    depth: { kind: "signal" },
    hipBend: { ...HIP_BEND, at: "middle" },
  },
  faults: [
    ...hipFaults(-13, 25),
    {
      id: "elbow_shallow",
      label: "덜 내려감",
      severity: "minor",
      anyOf: [
        {
          value: { posture: "depth" },
          limit: { above: 0.8 },
          confidenceRange: 0.15,
        },
      ],
    },
    {
      id: "tempo_too_fast",
      label: "너무 빨리 내려감",
      severity: "minor",
      anyOf: [
        {
          value: { time: "descentMs" },
          limit: { below: 215 },
          confidenceRange: 200,
        },
      ],
    },
  ],
} as const satisfies TrackedExercise;
