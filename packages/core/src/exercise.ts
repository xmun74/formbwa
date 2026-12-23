/**
 * 운동 설정 형식 — 판정 엔진이 운동마다 다르게 읽는 모든 값.
 * 새 운동은 코드가 아니라 이 형식의 설정 하나를 추가해 만든다 (`exercises/`).
 * 함수 없이 값만 담아, 나중에 파일이나 자동 탐색 결과로 바꿔 끼울 수 있게 한다.
 */
import type { TrackedPosture, TrackRule } from "./track";
import type { BodyPoint, LegJoint } from "./types";

/** 한 회의 가장 낮은 자세에서 몸 전체를 기준으로 재는 값 (`posture.ts`) */
export type PostureDef =
  /** from→to가 수직에서 앞으로 기운 각(도) */
  | { kind: "lean"; from: BodyPoint; to: BodyPoint }
  /** 두 부위가 앞으로 기운 각도의 차이(도). 양수면 segment가 더 숙여져 있다 */
  | {
      kind: "leanDifference";
      segment: readonly [BodyPoint, BodyPoint];
      reference: readonly [BodyPoint, BodyPoint];
    }
  /** from→to가 수평에서 올라간 각(도). 수평이면 0 */
  | { kind: "elevation"; from: BodyPoint; to: BodyPoint }
  /** joint가 reference보다 앞으로 나간 거리 (다리 길이 대비) */
  | { kind: "forwardOf"; joint: BodyPoint; reference: BodyPoint };

/**
 * 각도가 줄었다 돌아와도 이 조건을 어기면 세지 않는다 (다리 들기, 춤 등).
 * 얕거나 자세가 틀린 회까지 버리면 교정할 수 없으므로 느슨하게 잡는다. 필요한 것만 적는다.
 */
export interface MotionGuard {
  /** 이보다 짧으면 관절점이 튄 것이다 (ms) */
  minDurationMs?: number;
  /** 엉덩이가 최소한 이만큼 내려가야 한다 (다리 길이 대비) */
  minHipTravel?: number;
  /** 반대쪽 무릎도 이 비율만큼은 같이 굽어야 한다. 무릎 각도로 세는 운동에만 쓴다 */
  minFarKneeRatio?: number;
  /** 발목이 이보다 많이 움직이면 제자리 동작이 아니다 (다리 길이 대비) */
  maxFootShift?: number;
  /** 두 발이 이보다 앞뒤로 벌어지면 다른 운동이다 (다리 길이 대비, 런지 제외) */
  maxStride?: number;
  /** 두 발이 최소한 이만큼 앞뒤로 벌어져야 한다 (런지처럼 다리를 벌리는 운동) */
  minStride?: number;
}

/**
 * 한 회를 세는 기준. 시작 자세에서 `joints`가 이루는 각도가 줄었다가 돌아오면 1회다.
 * 값은 모두 도 단위이며, 히스테리시스로 흔들림을 거른다.
 */
export interface RepRule {
  joints: readonly [LegJoint, LegJoint, LegJoint];
  /**
   * 어느 쪽 관절로 각도를 잴지. 두 다리가 함께 움직이면 잘 보이는 쪽(`clearer`),
   * 앞뒤 다리가 다르게 움직이면 양쪽의 평균(`both`)을 쓴다.
   */
  side: "clearer" | "both";
  /** 기준값보다 이만큼 줄면 시작 */
  startDelta: number;
  /** 최저점에서 이만큼 다시 늘면 올라오는 중으로 판정 */
  reboundDelta: number;
  /** 기준값과의 차이가 이 안으로 돌아오면 1회 완료 */
  returnDelta: number;
  /**
   * 똑바로 서지 않고 다른 자세로 시작할 수 있는 운동(다리를 벌리고 시작하는 런지).
   * 기준값과의 차이가 이 안인 자세로 잠시 멈추면 그 자세를 새 시작 자세로 삼는다.
   */
  stanceRange?: number;
  /** 벌리고 선 채 잠깐 멈췄다 곧바로 일어설 때, 기준값에서 이만큼 넘게 굽혔으면 얕은 1회로 본다 */
  shallowDelta?: number;
  /** 캘리브레이션을 못 했을 때의 기준값 */
  defaultBaseline: number;
  guard?: MotionGuard;
}

/** 한계를 벗어나면 결함으로 보는 조건 하나 */
export interface FaultCondition {
  /** 설정의 `posture` 이름, 또는 내려가는·올라오는 데 걸린 시간 */
  value: { posture: string } | { time: "descentMs" | "ascentMs" | "activeMs" };
  limit: { above: number } | { below: number };
  /** confidence = 0.5 + 한계를 벗어난 양 ÷ 이 값 */
  confidenceRange: number;
}

export interface FaultRule {
  /** 판정 이벤트 이름이자 멘트·음성의 키 */
  id: string;
  /** 요약 화면에 보이는 이름 */
  label: string;
  severity: "major" | "minor";
  /** 하나라도 해당하면 결함. confidence는 가장 뚜렷한 조건을 따른다 */
  anyOf: readonly FaultCondition[];
}

interface ExerciseBase {
  /** 앱의 종목·시범 영상·멘트가 공유하는 id */
  id: string;
  /** 한 세트의 목표. 버티는 운동은 초로 센다 */
  target: { count: number; unit: "회" | "초" };
  /** 카메라에 보여야 하는 방향과 시작 자세 */
  setup: { view: "side" | "front"; start: "standing" | "floor" };
  /** 앞에 있을수록 먼저 지적한다 */
  faults: readonly FaultRule[];
}

/** 두 발로 서서 앉았다 일어나는 운동. 서 있는 자세를 재서 기준으로 삼는다 */
export interface StandingExercise extends ExerciseBase {
  rep: RepRule;
  posture: Readonly<Record<string, PostureDef>>;
}

/** 바닥을 짚거나 버티는 운동. 기준을 재지 않고 정해진 각도로 판정한다 (`track.ts`) */
export interface TrackedExercise extends ExerciseBase {
  track: TrackRule;
  posture: Readonly<Record<string, TrackedPosture>>;
}

export type ExerciseConfig = StandingExercise | TrackedExercise;

export const isStanding = (e: ExerciseConfig): e is StandingExercise =>
  "rep" in e;
