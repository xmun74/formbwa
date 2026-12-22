export const CORE_VERSION = "0.0.0";

export * from "./types";
export {
  angleABC,
  angleFromVertical,
  extractFeatures,
  isFullBodyInFrame,
} from "./angle";
export type {
  ExerciseConfig,
  FaultRule,
  Limit,
  MetricDef,
  RepRule,
  RepStat,
} from "./exercise";
export { EXERCISES, getExercise } from "./exercises";
export type { ExerciseId, FaultIdOf } from "./exercises";
export { RepCounter } from "./rep-counter";
export type { RepState } from "./rep-counter";
export { judgeRep } from "./judge";
export type { JudgeOptions } from "./judge";
export { Coach, DEFAULT_COACH_CONFIG } from "./coach";
export type { CoachConfig } from "./coach";
export { runPipeline, estimateBaseline, baselineFromSamples } from "./pipeline";
export type { PipelineOptions } from "./pipeline";
export { checkFixture } from "./fixture";
export type { Fixture, FixtureExpectation, FixtureCheck } from "./fixture";
