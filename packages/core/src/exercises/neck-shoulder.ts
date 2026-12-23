import type { TrackedExercise } from "../exercise";

/** 실제로 35° 기울이면 16~23°로 보인다 */
const HEAD = { kind: "headTilt" } as const;

/**
 * 목/어깨 스트레칭. 서서 고개를 옆으로 기울여 5초 넘게 머문다. 어깨는 끌어내린 채로 둔다
 * (ACE Lateral Neck Flexion: 5~10초 유지). 한쪽이 1회다.
 */
export const NECK_SHOULDER = {
  id: "neck-shoulder",
  target: { count: 6, unit: "회" },
  setup: { view: "front", start: "standing" },
  track: {
    kind: "cycle",
    signal: HEAD,
    rest: { below: 5 },
    reach: 6.5,
    // 똑바로 서 있어야 한다. 앉거나 상체를 숙이면 목도 기울어 보인다
    during: [{ value: { kind: "rise", from: "knee", to: "hip" }, above: 0.65 }],
    minDurationMs: 800,
  },
  posture: {
    head: { ...HEAD, at: "highest" },
    trunk: { kind: "tilt", from: "hip", to: "shoulder", at: "highest" },
  },
  faults: [
    {
      id: "trunk_lean",
      label: "몸통이 함께 기울어짐",
      severity: "major",
      anyOf: [
        {
          value: { posture: "trunk" },
          limit: { above: 8 },
          confidenceRange: 10,
        },
      ],
    },
    {
      id: "neck_shallow",
      label: "고개를 덜 기울임",
      severity: "minor",
      anyOf: [
        {
          value: { posture: "head" },
          limit: { below: 15.5 },
          confidenceRange: 12,
        },
      ],
    },
    {
      id: "hold_short",
      label: "너무 빨리 돌아옴",
      severity: "minor",
      anyOf: [
        {
          value: { time: "activeMs" },
          limit: { below: 4000 },
          confidenceRange: 3000,
        },
      ],
    },
  ],
} as const satisfies TrackedExercise;
