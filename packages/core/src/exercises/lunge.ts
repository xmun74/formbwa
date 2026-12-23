import type { StandingExercise } from "../exercise";

/**
 * 런지 판정 설정. 제자리에서 다리를 벌린 채 하는 런지와 앞으로 내딛는 런지를 함께 센다.
 *
 * 기준의 근거
 * - 보폭별 스플릿 스쿼트 비교 2023 (PMC10667687): 앞 허벅지가 바닥과 평행할 때까지 상체를 세우고
 *   2초에 걸쳐 내려간다. 보폭은 다리 길이 정도가 알맞고, 이때 앞 정강이는 3°, 보폭이 절반이어도
 *   평균 14°(표준편차 6°)만 앞으로 기운다.
 * - NSCA, The Undervalued Lunge (PTQ 4.4.9): 앞무릎은 발목 위에 두고 상체는 세운다.
 * - ACE Forward Lunge: 앞 정강이가 조금 기울고 고관절에서 살짝 숙이는 것은 정상이다.
 *
 * 문헌에는 어디부터 틀렸다고 볼지가 없어, 기준값은 가상 촬영본의 tune으로 정했다
 * (`__fixtures__/synthetic/lunge.json`). 뒤에 적은 값은 거기서 잰 것이다.
 */
export const LUNGE = {
  id: "lunge",
  target: { count: 15, unit: "회" },
  setup: { view: "side", start: "standing" },
  rep: {
    joints: ["hip", "knee", "ankle"],
    side: "both",
    startDelta: 12,
    reboundDelta: 8,
    returnDelta: 7,
    // 똑바로 서면 170° 안팎, 다리를 벌리고 서면 143~160°
    stanceRange: 40,
    shallowDelta: 34, // 벌리고 선 자세는 최대 29, 얕게 내디딘 런지는 최소 34 (기준 172)
    defaultBaseline: 170,
    guard: {
      minDurationMs: 700, // 겹친 두 다리의 관절점이 뒤바뀌면 0.5초쯤 튄다. 가장 빠른 동작은 1초 이상
      minHipTravel: 0.04,
      minStride: 0.3, // 런지 최소 0.38, 스쿼트 최대 0.1
    },
  },
  posture: {
    trunkLean: { kind: "lean", from: "hip", to: "shoulder" },
    frontShinLean: { kind: "lean", from: "front.ankle", to: "front.knee" },
    frontThighElevation: {
      kind: "elevation",
      from: "front.knee",
      to: "front.hip",
    },
  },
  faults: [
    {
      id: "back_bent",
      label: "상체를 너무 숙임",
      severity: "major",
      // 정상 최대 19, 숙인 자세 최소 38
      anyOf: [
        {
          value: { posture: "trunkLean" },
          limit: { above: 35 },
          confidenceRange: 30,
        },
      ],
    },
    {
      id: "knee_over_toe",
      label: "앞무릎이 너무 앞으로 나감",
      severity: "major",
      // 정상 최대 17, 앞으로 쏠린 자세 최소 34
      anyOf: [
        {
          value: { posture: "frontShinLean" },
          limit: { above: 30 },
          confidenceRange: 20,
        },
      ],
    },
    {
      id: "knee_shallow",
      label: "깊이 부족",
      severity: "minor",
      // 정상 최대 27, 얕은 자세 최소 44
      anyOf: [
        {
          value: { posture: "frontThighElevation" },
          limit: { above: 35 },
          confidenceRange: 30,
        },
      ],
    },
    {
      id: "tempo_too_fast",
      label: "너무 빠름",
      severity: "minor",
      // 정상 최소 637, 빠른 동작 최대 319
      anyOf: [
        {
          value: { time: "descentMs" },
          limit: { below: 400 },
          confidenceRange: 200,
        },
      ],
    },
  ],
} as const satisfies StandingExercise;
