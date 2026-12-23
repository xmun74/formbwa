export const CORE_VERSION = "0.0.0";

export * from "./types";
export { angleABC, extractFeatures, isFullBodyInFrame } from "./angle";
export { isInPlace } from "./placement";
export { isStanding } from "./exercise";
export type {
  ExerciseConfig,
  FaultCondition,
  FaultRule,
  PostureDef,
  RepRule,
  StandingExercise,
  TrackedExercise,
} from "./exercise";
export { EXERCISES, getExercise } from "./exercises";
export type { ExerciseId, FaultIdOf } from "./exercises";
export { RepCounter } from "./rep-counter";
export type { RepState } from "./rep-counter";
export { judgeRep } from "./judge";
export type { JudgeOptions } from "./judge";
export { Coach, DEFAULT_COACH_CONFIG } from "./coach";
export type { CoachConfig } from "./coach";
export {
  baselineFromSamples,
  createCounter,
  estimateBaseline,
  runPipeline,
} from "./pipeline";
export type { FrameCounter, PipelineOptions } from "./pipeline";
export { checkFixture } from "./fixture";
export type { Fixture, FixtureExpectation, FixtureCheck } from "./fixture";
