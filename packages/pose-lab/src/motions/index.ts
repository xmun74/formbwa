import type { ExerciseId } from "@repo/core";
import { LUNGE_MOTION } from "./lunge";
import type { ExerciseMotion } from "./motion";
import { SQUAT_MOTION } from "./squat";

/** 판정 설정이 있는 운동은 모두 동작 정의가 있어야 한다 (빠뜨리면 타입 검사가 실패한다) */
export const MOTIONS: Record<ExerciseId, ExerciseMotion> = {
  squat: SQUAT_MOTION,
  lunge: LUNGE_MOTION,
};

export * from "./motion";
