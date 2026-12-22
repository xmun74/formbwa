/**
 * 코어 엔진 공용 타입 (TRD-FE §5.2). BE와 공유되는 타입의 원본.
 * react/next/DOM 금지 — 순수 TS.
 */

export interface Landmark {
  x: number;
  y: number;
  z: number;
  visibility: number;
}

export interface PoseFrame {
  /** MediaPipe Pose 33개 랜드마크 */
  landmarks: Landmark[];
  timestampMs: number;
  /**
   * 원본 영상의 가로/세로 비율 (예: 640×480 → 1.333). x·y가 각각 0~1로 정규화돼 있어
   * 이 값이 없으면 화면 비율에 따라 각도가 달라진다. 없으면 1(보정 없음)로 본다.
   */
  aspectRatio?: number;
}

/** MediaPipe Pose(BlazePose 33) 랜드마크 인덱스 — 판정에 쓰는 것만 */
export const LM = {
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
} as const;

/** 좌우 구분 없는 관절 이름. 어느 쪽을 쓸지는 프레임마다 더 잘 보이는 쪽으로 정한다 */
export type Joint = "shoulder" | "hip" | "knee" | "ankle";

/** 한쪽 다리. 좌표는 화면 비율을 보정한 값 */
export interface Leg {
  hip: { x: number; y: number };
  ankle: { x: number; y: number };
  kneeAngle: number;
  /** 엉덩이·무릎·발목이 모두 믿을 만하게 보이는가 */
  visible: boolean;
}

/** 한 프레임에서 뽑은 판정용 측정값 */
export interface PoseFeatures {
  /** 운동 설정의 `metrics` 이름 → 값 */
  metrics: Record<string, number>;
  /** 판정에 쓴 쪽 (가시성 높은 쪽) */
  side: "left" | "right";
  /** 양쪽 다리 — 정말 그 운동의 동작이었는지 확인하는 데 쓴다 */
  legs: { left: Leg; right: Leg };
}

/** 한 회(rep) 동안 누적된 지표 — 판정 입력 */
export interface RepMetric {
  repIndex: number;
  /** 회 중 측정값별 최솟값·최댓값 */
  min: Record<string, number>;
  max: Record<string, number>;
  /** 시작 → 최저점 */
  descentMs: number;
  /** 최저점 → 완료 */
  ascentMs: number;
}

/** `rep_counted`, `good_rep`, 또는 운동 설정에 선언된 결함 id */
export type JudgeEventType = string;

export interface JudgeEvent {
  type: JudgeEventType;
  /** 0~1. 임계값 미만이면 coach가 무시 (침묵 정책, §5.3) */
  confidence: number;
  repIndex: number;
}

export interface CoachDecision {
  /** 재생할 mp3 키. null = 침묵 */
  clipKey: string | null;
}
