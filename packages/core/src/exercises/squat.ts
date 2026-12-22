import type { ExerciseConfig } from "../exercise";

/**
 * 스쿼트 판정 설정 (튜닝 대상 — TRD-FE §5.3). 화면 비율을 보정한 값 기준이다.
 */
export const SQUAT = {
  id: "squat",
  metrics: {
    kneeAngle: { kind: "angle", joints: ["hip", "knee", "ankle"] },
    torsoLean: { kind: "lean", from: "hip", to: "shoulder" },
    kneeOverToe: { kind: "horizontalOffset", from: "ankle", to: "knee" },
  },
  rep: {
    metric: "kneeAngle",
    startDelta: 20,
    reboundDelta: 8,
    returnDelta: 15,
    defaultBaseline: 170,
    guard: {
      minHipTravel: 0.05, // 촬영본 최소 0.12, 다리 들기 최대 0.01
      minFarKneeRatio: 0.6, // 촬영본 최소 1.22, 다리 들기·춤 최대 0.40
      maxFootShift: 0.25, // 촬영본 최대 0.15
    },
  },
  faults: [
    {
      id: "back_bent",
      label: "허리 굽음",
      severity: "major",
      value: { stat: "max", metric: "torsoLean" },
      // 비율 보정 전의 45°가 640×480에서 실제로 뜻하던 각도 (atan(4/3))
      condition: { above: 53 },
      confidenceRange: 30,
    },
    {
      id: "knee_over_toe",
      label: "무릎 전방 이탈",
      severity: "major",
      value: { stat: "max", metric: "kneeOverToe" },
      // 촬영본의 정상(최대 0.71)과 결함(최소 0.80) 사이. 원본 비율 1~16:9 어디서나 갈린다
      condition: { above: 0.75 },
      // 값의 상한이 1이라 confidence가 빠르게 오르게 한다
      confidenceRange: 0.25,
    },
    {
      id: "knee_shallow",
      label: "깊이 부족",
      severity: "minor",
      value: { stat: "min", metric: "kneeAngle" },
      // 서 있을 때보다 65°는 굽어야 충분한 깊이
      condition: { above: { fromBaseline: -65 } },
      confidenceRange: 40,
    },
    {
      id: "tempo_too_fast",
      label: "너무 빠름",
      severity: "minor",
      value: { stat: "descentMs" },
      // 반동으로 떨어지는 하강 (부상 위험)
      condition: { below: 350 },
      confidenceRange: 300,
    },
  ],
} as const satisfies ExerciseConfig;
