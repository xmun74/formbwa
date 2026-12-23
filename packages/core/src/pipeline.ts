/**
 * 프레임 시퀀스 → 판정 이벤트 로그 (TRD-FE §5.4 회귀 하네스).
 * 운동에 맞는 방식으로 횟수를 세고 judgeRep로 판정하는 재사용 러너.
 * fixture(랜드마크 시퀀스)를 넣어 스냅샷 회귀하거나, 녹화본을 오프라인 분석할 때 쓴다.
 */
import { extractFeatures } from "./angle";
import {
  isStanding,
  type ExerciseConfig,
  type StandingExercise,
} from "./exercise";
import { judgeRep } from "./judge";
import { RepCounter } from "./rep-counter";
import { Tracker } from "./track";
import type { JudgeEvent, PoseFrame, RepMetric } from "./types";

/**
 * 시작 자세 샘플 → 기준값. 관절을 가장 편 상태가 시작 자세라 상위 백분위(p90)를 쓴다.
 * 자세 잡는 초반·미세 흔들림 프레임에 눌리는 중앙값보다 견고 — 저측정되면 깊이 목표가
 * 과하게 깊어져 정상 동작이 깊이 부족으로 오탐난다. 라이브 캘리브(/prepare)와 fixture 추정이
 * 이 한 함수를 공유해 경로 불일치를 없앤다.
 */
export const baselineFromSamples = (
  exercise: StandingExercise,
  samples: number[],
): number => {
  const sorted = [...samples].sort((a, b) => a - b);
  return (
    sorted[Math.floor(sorted.length * 0.9)] ?? exercise.rep.defaultBaseline
  );
};

/**
 * 프레임에서 기준값 추정.
 * (캘리브 없이 fixture를 돌릴 때의 기본값. /workout은 캘리브 결과를 직접 넘긴다.)
 */
export const estimateBaseline = (
  exercise: StandingExercise,
  frames: PoseFrame[],
): number =>
  baselineFromSamples(
    exercise,
    frames
      .map((f) => extractFeatures(f, exercise)?.angle)
      .filter((v): v is number => v !== undefined),
  );

/** 프레임을 하나씩 받아, 1회(버티는 운동은 1초)가 끝나면 그 측정값을 낸다 */
export interface FrameCounter {
  update(frame: PoseFrame): RepMetric | null;
}

/**
 * 운동에 맞는 횟수 세기를 만든다.
 * @param baseline 서 있는 자세에서 잰 기준값. 서서 하는 운동에만 쓴다
 */
export const createCounter = (
  exercise: ExerciseConfig,
  baseline?: number | null,
): FrameCounter => {
  if (!isStanding(exercise)) return new Tracker(exercise);
  const counter = new RepCounter(
    exercise,
    baseline ?? exercise.rep.defaultBaseline,
  );
  return {
    update: (frame) => {
      const features = extractFeatures(frame, exercise);
      return features && counter.update(features, frame.timestampMs);
    },
  };
};

export interface PipelineOptions {
  /** 시작 자세 기준값(캘리브 결과). 없으면 프레임에서 추정 */
  baseline?: number;
  /** fixture 판정력 검증은 그레이스 없이(0) 돌린다 */
  graceReps?: number;
}

/** 프레임 시퀀스를 파이프라인에 흘려 발생한 판정 이벤트를 순서대로 모은다. */
export function runPipeline(
  exercise: ExerciseConfig,
  frames: PoseFrame[],
  opts: PipelineOptions = {},
): JudgeEvent[] {
  const baseline =
    opts.baseline ??
    (isStanding(exercise) ? estimateBaseline(exercise, frames) : null);
  const counter = createCounter(exercise, baseline);

  const events: JudgeEvent[] = [];
  for (const frame of frames) {
    const rep = counter.update(frame);
    if (rep) {
      events.push(...judgeRep(rep, exercise, { graceReps: opts.graceReps }));
    }
  }
  return events;
}
