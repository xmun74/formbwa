import type { StandingExercise } from "../exercise";

/**
 * 스쿼트 판정 설정 (TRD-FE §5.3).
 *
 * 기준의 근거
 * - Myer 외 2014, Back Squat Assessment (PMC4262933): 상체는 정강이와 나란히, 허벅지는
 *   바닥과 평행까지, 무릎이 발 앞으로 지나치게 나가지 않게, 내려갈 때는 일정한 속도로.
 * - 무릎 이동 문헌 검토 2023 (PMC10143703): 건강한 사람은 무릎이 발끝을 6~10cm쯤 넘는 것이
 *   흔하고 해롭다는 근거가 없다. 그래서 "넘었는가"가 아니라 "많이 넘었는가"를 본다.
 *
 * 뒤에 적은 촬영본 값은 가장 낮은 자세에서 잰 것이다 (`__fixtures__`).
 */
export const SQUAT = {
  id: "squat",
  target: { count: 15, unit: "회" },
  setup: { view: "side", start: "standing" },
  rep: {
    joints: ["hip", "knee", "ankle"],
    side: "clearer",
    startDelta: 20,
    reboundDelta: 8,
    returnDelta: 15,
    defaultBaseline: 170,
    guard: {
      minHipTravel: 0.05, // 촬영본 최소 0.12, 다리 들기 최대 0.01
      minFarKneeRatio: 0.6, // 촬영본 최소 1.22, 다리 들기·춤 최대 0.40
      maxFootShift: 0.25, // 촬영본 최대 0.15
      maxStride: 0.35, // 가상 촬영 스쿼트 최대 0.22, 런지 최소 0.75
    },
  },
  posture: {
    trunkVsShin: {
      kind: "leanDifference",
      segment: ["hip", "shoulder"],
      reference: ["ankle", "knee"],
    },
    thighElevation: { kind: "elevation", from: "knee", to: "hip" },
    kneePastToe: { kind: "forwardOf", joint: "knee", reference: "toe" },
  },
  faults: [
    {
      id: "back_bent",
      label: "상체를 너무 숙임",
      severity: "major",
      // 정상 최대 0, 상체를 숙인 촬영본 최소 58
      anyOf: [
        {
          value: { posture: "trunkVsShin" },
          limit: { above: 25 },
          confidenceRange: 30,
        },
      ],
    },
    {
      id: "knee_over_toe",
      label: "무릎이 너무 앞으로 나감",
      severity: "major",
      anyOf: [
        // 정상 최대 0.16, 무릎이 나간 촬영본 최소 0.50. 0.2는 다리 길이 80cm에서 약 16cm
        {
          value: { posture: "kneePastToe" },
          limit: { above: 0.2 },
          confidenceRange: 0.15,
        },
        // 엉덩이를 빼지 않고 무릎만 내민 자세. 정상 최소 -8, 촬영본 최대 -46
        {
          value: { posture: "trunkVsShin" },
          limit: { below: -30 },
          confidenceRange: 30,
        },
      ],
    },
    {
      id: "knee_shallow",
      label: "깊이 부족",
      severity: "minor",
      // 평행이 0. 관절점이 실제보다 높게 잡히는 것과 입문자를 감안. 정상 최대 13, 얕은 촬영본 최소 42
      anyOf: [
        {
          value: { posture: "thighElevation" },
          limit: { above: 35 },
          confidenceRange: 30,
        },
      ],
    },
    {
      id: "tempo_too_fast",
      label: "너무 빠름",
      severity: "minor",
      // 반동으로 떨어지는 하강 (부상 위험). 정상 촬영본 최소 571, 빠른 촬영본 최대 276
      anyOf: [
        {
          value: { time: "descentMs" },
          limit: { below: 330 },
          confidenceRange: 200,
        },
      ],
    },
  ],
} as const satisfies StandingExercise;
