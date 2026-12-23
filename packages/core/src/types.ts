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
  /** MediaPipe의 3D 좌표(미터). 몸이 카메라에서 얼마나 돌아섰는지 재는 데 쓴다 */
  worldLandmarks?: Landmark[];
}

/** MediaPipe Pose(BlazePose 33) 랜드마크 인덱스 — 판정에 쓰는 것만 */
export const LM = {
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_HEEL: 29,
  RIGHT_HEEL: 30,
  LEFT_FOOT_INDEX: 31,
  RIGHT_FOOT_INDEX: 32,
} as const;

/** 좌우 구분 없는 관절 이름 */
export type LegJoint = "shoulder" | "hip" | "knee" | "ankle";
export type Joint = LegJoint | "heel" | "toe";
/** 몸에서 재는 지점. 관절 이름만 쓰면 좌우의 가운데, 두 발을 앞뒤로 벌리는 운동은 앞뒤 다리를 나눠 쓴다 */
export type BodyPoint = Joint | `front.${Joint}` | `back.${Joint}`;

export type Side = "left" | "right";
/** 화면 비율을 보정한 관절 위치 */
export type JointPoints = Record<Joint, { x: number; y: number }>;

/** 한쪽 다리. 좌표는 화면 비율을 보정한 값 */
export interface Leg {
  hip: { x: number; y: number };
  ankle: { x: number; y: number };
  kneeAngle: number;
  /** 엉덩이·무릎·발목이 모두 믿을 만하게 보이는가 */
  visible: boolean;
}

/** 몸 전체. 좌표는 화면 비율을 보정한 값 */
export interface Body {
  /** 좌우 관절의 가운데 점 */
  points: JointPoints;
  sides: Record<Side, JointPoints>;
  /** 카메라를 정면으로 보면 0°, 완전히 옆으로 서면 90° */
  yaw: number;
  /** 두 발목이 앞뒤로 벌어진 거리 (`points`와 같은 단위) */
  stride: number;
}

/** 한 프레임에서 뽑은 판정용 값 */
export interface PoseFeatures {
  /** 횟수를 세는 각도 (운동 설정의 `rep.joints`) */
  angle: number;
  /** 각도를 잰 쪽 (가시성 높은 쪽) */
  side: Side;
  /** 양쪽 다리 — 정말 그 운동의 동작이었는지 확인하는 데 쓴다 */
  legs: { left: Leg; right: Leg };
  /** 몸 전체 — 자세를 판정하는 데 쓴다 */
  body: Body;
}

/** 한 회(rep)의 지표 — 판정 입력 */
export interface RepMetric {
  repIndex: number;
  /** 가장 낮은 자세에서 잰 값. 키는 운동 설정의 `posture` 이름 */
  posture: Record<string, number>;
  /** 골반이 내려가는 구간의 가운데(20~80%)를 지나는 데 걸린 시간. 모르면 0 */
  descentMs: number;
  /** 최저점 → 완료 */
  ascentMs: number;
  /** 시작 자세를 벗어나 있던 시간. 서서 하는 운동에서는 재지 않는다 */
  activeMs?: number;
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
