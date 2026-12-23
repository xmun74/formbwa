import type { TrackedExercise } from "../exercise";
import { ELBOW, PRONE } from "./floor";

/** 고개가 몸통과 이루는 각. 숙이면 양수, 들면 음수 */
const NECK = { kind: "bend", joints: ["ear", "shoulder", "hip"] } as const;

/**
 * 고양이 자세. 네발로 엎드려 숨을 내쉬며 등을 말고 고개를 숙였다가, 등을 펴며 고개를 든다.
 * 손은 어깨 아래, 무릎은 골반 아래에 둔다 (ACE Cat-Cow).
 * 등에는 관절점이 없어 등이 말린 정도는 보지 못한다. 함께 움직이는 고개로 횟수를 센다.
 */
export const CAT_POSE = {
  id: "cat-pose",
  target: { count: 8, unit: "회" },
  setup: { view: "side", start: "floor" },
  track: {
    kind: "cycle",
    signal: NECK,
    rest: { below: -8 },
    reach: -1,
    during: [
      PRONE,
      {
        value: { kind: "angle", joints: ["hip", "knee", "ankle"] },
        below: 130,
      },
    ],
    minDurationMs: 800,
  },
  posture: {
    neck: { ...NECK, at: "highest" },
    thigh: { kind: "tilt", from: "knee", to: "hip", at: "middle" },
    elbow: { ...ELBOW, at: "middle" },
  },
  faults: [
    {
      id: "hips_back",
      label: "골반이 무릎 위에서 벗어남",
      severity: "major",
      anyOf: [
        {
          value: { posture: "thigh" },
          limit: { above: 17 },
          confidenceRange: 20,
        },
      ],
    },
    {
      id: "elbow_bent",
      label: "팔꿈치가 굽음",
      severity: "minor",
      anyOf: [
        {
          value: { posture: "elbow" },
          limit: { below: 142 },
          confidenceRange: 30,
        },
      ],
    },
    {
      id: "neck_shallow",
      label: "움직임이 작음",
      severity: "minor",
      anyOf: [
        {
          value: { posture: "neck" },
          limit: { below: 12 },
          confidenceRange: 25,
        },
      ],
    },
    {
      id: "tempo_too_fast",
      label: "너무 빨리 움직임",
      severity: "minor",
      anyOf: [
        {
          value: { time: "descentMs" },
          limit: { below: 230 },
          confidenceRange: 300,
        },
      ],
    },
  ],
} as const satisfies TrackedExercise;
