/**
 * 프레임 시퀀스 → 판정 이벤트 로그 (TRD-FE §5.4 회귀 하네스).
 * extractFeatures → RepCounter → judgeRep를 한 줄로 엮는 재사용 러너.
 * fixture(랜드마크 시퀀스)를 넣어 스냅샷 회귀하거나, 녹화본을 오프라인 분석할 때 쓴다.
 */
import { extractFeatures } from "./angle";
import type { ExerciseConfig } from "./exercise";
import { judgeRep } from "./judge";
import { RepCounter } from "./rep-counter";
import type { JudgeEvent, PoseFrame } from "./types";

/**
 * 시작 자세 샘플 → 기준값. 관절을 가장 편 상태가 시작 자세라 상위 백분위(p90)를 쓴다.
 * 자세 잡는 초반·미세 흔들림 프레임에 눌리는 중앙값보다 견고 — 저측정되면 깊이 목표가
 * 과하게 깊어져 정상 동작이 깊이 부족으로 오탐난다. 라이브 캘리브(/prepare)와 fixture 추정이
 * 이 한 함수를 공유해 경로 불일치를 없앤다.
 */
export const baselineFromSamples = (
  exercise: ExerciseConfig,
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
  exercise: ExerciseConfig,
  frames: PoseFrame[],
): number =>
  baselineFromSamples(
    exercise,
    frames
      .map((f) => extractFeatures(f, exercise)?.metrics[exercise.rep.metric])
      .filter((v): v is number => v !== undefined),
  );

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
  const baseline = opts.baseline ?? estimateBaseline(exercise, frames);
  const counter = new RepCounter(exercise, baseline);

  const events: JudgeEvent[] = [];
  for (const frame of frames) {
    const features = extractFeatures(frame, exercise);
    if (!features) continue;
    const rep = counter.update(features, frame.timestampMs);
    if (rep) {
      events.push(
        ...judgeRep(rep, exercise, { baseline, graceReps: opts.graceReps }),
      );
    }
  }
  return events;
}
