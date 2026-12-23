import type { ExerciseConfig } from "../exercise";
import { BURPEE } from "./burpee";
import { CAT_POSE } from "./cat-pose";
import { LUNGE } from "./lunge";
import { MOUNTAIN_CLIMBER } from "./mountain-climber";
import { NECK_SHOULDER } from "./neck-shoulder";
import { PLANK } from "./plank";
import { PUSHUP } from "./pushup";
import { SQUAT } from "./squat";

/** 판정할 수 있는 운동 목록. 새 운동은 설정 파일을 만들고 여기에 한 줄 추가한다. */
export const EXERCISES = {
  squat: SQUAT,
  lunge: LUNGE,
  pushup: PUSHUP,
  plank: PLANK,
  "mountain-climber": MOUNTAIN_CLIMBER,
  burpee: BURPEE,
  "cat-pose": CAT_POSE,
  "neck-shoulder": NECK_SHOULDER,
} as const satisfies Record<string, ExerciseConfig>;

export type ExerciseId = keyof typeof EXERCISES;
/** 해당 운동에 선언된 결함 id. 멘트 누락을 타입 검사에서 잡는 데 쓴다 */
export type FaultIdOf<E extends ExerciseId> =
  (typeof EXERCISES)[E]["faults"][number]["id"];

/** id로 운동 설정을 찾는다. 판정을 지원하지 않는 운동이면 undefined */
export const getExercise = (id: string): ExerciseConfig | undefined =>
  Object.hasOwn(EXERCISES, id) ? EXERCISES[id as ExerciseId] : undefined;
