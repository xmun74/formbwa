/**
 * 운동 설정 형식 — 판정 엔진이 운동마다 다르게 읽는 모든 값.
 * 새 운동은 코드가 아니라 이 형식의 설정 하나를 추가해 만든다 (`exercises/`).
 * 함수 없이 값만 담아, 나중에 파일이나 자동 탐색 결과로 바꿔 끼울 수 있게 한다.
 */
import type { Joint } from "./types";

/** 관절 좌표에서 한 프레임의 측정값을 뽑는 방법 */
export type MetricDef =
  /** 가운데 관절에서 세 관절이 이루는 내각(도). 펴짐 ~180 */
  | { kind: "angle"; joints: readonly [Joint, Joint, Joint] }
  /** from→to가 수직에서 벌어진 각(도). 똑바로 서면 ~0 */
  | { kind: "lean"; from: Joint; to: Joint }
  /** from과 to의 가로 거리 ÷ 둘 사이 길이 (0~1) */
  | { kind: "horizontalOffset"; from: Joint; to: Joint };

/**
 * 측정값이 줄었다 돌아와도 이 조건을 어기면 세지 않는다 (다리 들기, 춤 등).
 * 얕거나 자세가 틀린 회까지 버리면 교정할 수 없으므로 느슨하게 잡는다. 필요한 것만 적는다.
 */
export interface MotionGuard {
  /** 엉덩이가 최소한 이만큼 내려가야 한다 (다리 길이 대비) */
  minHipTravel?: number;
  /** 반대쪽 무릎도 이 비율만큼은 같이 굽어야 한다. 무릎 각도로 세는 운동에만 쓴다 */
  minFarKneeRatio?: number;
  /** 발목이 이보다 많이 움직이면 제자리 동작이 아니다 (다리 길이 대비) */
  maxFootShift?: number;
}

/**
 * 한 회를 세는 기준. 기준 자세(시작 자세)에서 `metric` 값이 줄었다가 돌아오면 1회다.
 * 세 값은 모두 도 단위이며, 히스테리시스로 흔들림을 거른다.
 */
export interface RepRule {
  metric: string;
  /** 기준값보다 이만큼 줄면 시작 */
  startDelta: number;
  /** 최저점에서 이만큼 다시 늘면 올라오는 중으로 판정 */
  reboundDelta: number;
  /** 기준값과의 차이가 이 안으로 돌아오면 1회 완료 */
  returnDelta: number;
  /** 캘리브레이션을 못 했을 때의 기준값 */
  defaultBaseline: number;
  guard?: MotionGuard;
}

/** 결함 판정에 쓰는 한 회의 값 */
export type RepStat =
  | { stat: "min" | "max"; metric: string }
  | { stat: "descentMs" | "ascentMs" };

/** 한계값. 고정값이거나, 캘리브레이션 기준값에 더하는 상대값 */
export type Limit = number | { fromBaseline: number };

export interface FaultRule {
  /** 판정 이벤트 이름이자 멘트·음성의 키 */
  id: string;
  /** 요약 화면에 보이는 이름 */
  label: string;
  severity: "major" | "minor";
  value: RepStat;
  /** 한계를 넘으면(above) 또는 못 미치면(below) 결함 */
  condition: { above: Limit } | { below: Limit };
  /** confidence = 0.5 + 한계를 벗어난 양 ÷ 이 값 */
  confidenceRange: number;
}

export interface ExerciseConfig {
  /** 앱의 종목·시범 영상·멘트가 공유하는 id */
  id: string;
  metrics: Readonly<Record<string, MetricDef>>;
  rep: RepRule;
  /** 앞에 있을수록 먼저 지적한다 */
  faults: readonly FaultRule[];
}

/** 측정값 하나가 쓰는 관절들 */
export const metricJoints = (def: MetricDef): readonly Joint[] =>
  def.kind === "angle" ? def.joints : [def.from, def.to];
