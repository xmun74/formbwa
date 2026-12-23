/**
 * 운동 하나의 동작 정의. 가상 촬영본과 코치 시범 영상을 모두 여기에 적은 숫자로 만든다.
 */
import type { BodyLengths, BodyPose } from "../pose";

export interface Action {
  /** 내려가는, 올라오는 데 걸리는 시간(초) */
  down: number;
  up: number;
  /** 서기(k=0)와 가장 낮은 자세(k=1) 사이의 자세 */
  pose: (k: number, body: BodyLengths) => BodyPose;
  /** 끝 자세에서 머무는 시간(초) */
  hold?: number;
}

export interface Case extends Action {
  /** 나와야 하는 결함. 빈 배열이면 정상, null이면 그 운동으로 세면 안 되는 동작 */
  expected: string[] | null;
}

export interface ExerciseMotion {
  cases: Record<string, Case>;
  /** 좌우가 다른 운동이면 절반은 좌우를 바꿔 찍는다 */
  mirrored: boolean;
  /** 코치 시범. 모션 파일(FBX)이 있으면 Mixamo 캐릭터에는 그 파일을 쓴다 */
  demo?: Action & {
    /** 한 번 하고 나서 좌우를 바꿔 한 번 더 한다 */
    bothSides?: boolean;
    /** 카메라가 도는 각도. 0이면 정면. 적지 않으면 비스듬한 옆(-45) */
    view?: number;
  };
  /** 촬영 방향과 카메라가 바라보는 높이. 적지 않으면 서서 옆으로 선 운동 */
  camera?: { yaws: [number, number, number, number]; lookAt: number };
}

/** 엎드린 몸은 낮은 곳에 있어 카메라도 아래를 본다 */
export const FLOOR_CAMERA = {
  yaws: [45, 60, 75, 90],
  lookAt: 0.45,
} satisfies ExerciseMotion["camera"];

export const mix = (from: number, to: number, k: number) =>
  from + (to - from) * k;

export const ease = (x: number) =>
  (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, x)))) / 2;

/** 그 운동이 아닌 동작 */
export const other = (pose: Case["pose"]): Case => ({
  expected: null,
  down: 1.2,
  up: 1.2,
  pose,
});
