/** 엎드려 하는 운동이 함께 쓰는 측정값 */
import type { FaultRule } from "../exercise";
import type { Measure, Range } from "../track";

export const TRUNK_TILT = {
  kind: "tilt",
  from: "hip",
  to: "shoulder",
} as const satisfies Measure;

/** 골반이 어깨와 발목을 이은 선에서 벗어난 각. 솟으면 양수, 처지면 음수 */
export const HIP_BEND = {
  kind: "bend",
  joints: ["shoulder", "hip", "ankle"],
} as const satisfies Measure;

/** 다리를 뒤로 뻗었다. 네발로 엎드린 자세와 구분한다 */
export const LEGS_BACK: Range = {
  value: { kind: "angle", joints: ["shoulder", "hip", "knee"] },
  above: 115,
};

export const ELBOW = {
  kind: "angle",
  joints: ["shoulder", "elbow", "wrist"],
} as const satisfies Measure;

/** 몸통이 바닥과 나란하다 */
export const PRONE: Range = { value: TRUNK_TILT, above: 50, below: 125 };

/** 골반이 처지거나 솟은 것. 허용 각도를 숫자로 정한 문헌은 찾지 못해 가상 촬영본으로 정했다 */
export const hipFaults = (sag: number, high: number) =>
  [
    {
      id: "hips_sag",
      label: "골반이 아래로 처짐",
      severity: "major",
      anyOf: [
        {
          value: { posture: "hipBend" },
          limit: { below: sag },
          confidenceRange: 15,
        },
      ],
    },
    {
      id: "hips_high",
      label: "골반이 위로 솟음",
      severity: "minor",
      anyOf: [
        {
          value: { posture: "hipBend" },
          limit: { above: high },
          confidenceRange: 20,
        },
      ],
    },
  ] as const satisfies readonly FaultRule[];
