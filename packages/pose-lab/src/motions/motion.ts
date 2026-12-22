/**
 * 운동 하나의 동작 정의. 가상 촬영본과 코치 시범 영상을 모두 여기에 적은 숫자로 만든다.
 */
import type { BodyPose, LegLengths } from "../pose";

export interface Action {
  /** 내려가는, 올라오는 데 걸리는 시간(초) */
  down: number;
  up: number;
  /** 서기(k=0)와 가장 낮은 자세(k=1) 사이의 자세 */
  pose: (k: number, legs: LegLengths) => BodyPose;
}

export interface Case extends Action {
  /** 나와야 하는 결함. 빈 배열이면 정상, null이면 그 운동으로 세면 안 되는 동작 */
  expected: string[] | null;
}

export interface ExerciseMotion {
  cases: Record<string, Case>;
  /** 좌우가 다른 운동이면 절반은 좌우를 바꿔 찍는다 */
  mirrored: boolean;
  /** 코치 시범. 없으면 시범 영상은 모션 파일(FBX)로 만든다 */
  demo?: Action;
}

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
