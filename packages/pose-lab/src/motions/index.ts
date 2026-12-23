import type { ExerciseId } from "@repo/core";
import { BURPEE_MOTION } from "./burpee";
import { CAT_POSE_MOTION } from "./cat-pose";
import { LUNGE_MOTION } from "./lunge";
import type { ExerciseMotion } from "./motion";
import { MOUNTAIN_CLIMBER_MOTION } from "./mountain-climber";
import { NECK_SHOULDER_MOTION } from "./neck-shoulder";
import { PLANK_MOTION } from "./plank";
import { PUSHUP_MOTION } from "./pushup";
import { SQUAT_MOTION } from "./squat";

/** 판정 설정이 있는 운동은 모두 동작 정의가 있어야 한다 (빠뜨리면 타입 검사가 실패한다) */
export const MOTIONS: Record<ExerciseId, ExerciseMotion> = {
  squat: SQUAT_MOTION,
  lunge: LUNGE_MOTION,
  pushup: PUSHUP_MOTION,
  plank: PLANK_MOTION,
  "mountain-climber": MOUNTAIN_CLIMBER_MOTION,
  burpee: BURPEE_MOTION,
  "cat-pose": CAT_POSE_MOTION,
  "neck-shoulder": NECK_SHOULDER_MOTION,
};

export * from "./motion";
export type { BodyLengths, BodyPose, Proportions } from "../pose";
export { mirrorPose } from "../pose";
