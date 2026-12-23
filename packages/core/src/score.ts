/**
 * 가상 촬영본 채점 — 정답과 판정을 비교해 놓친 것과 잘못 지적한 것을 나눠 센다.
 * 놓치면 잘못된 자세를 계속하게 되고, 잘못 지적하면 코치를 믿지 못하게 되므로 합치지 않는다.
 */
import { isStanding, type ExerciseConfig } from "./exercise";
import { EXERCISES, type ExerciseId } from "./exercises";
import { runPipeline } from "./pipeline";
import { decodeClip, type SyntheticClip } from "./synthetic";

export interface ClipResult {
  id: string;
  split: SyntheticClip["split"];
  /** 정답인데 나오지 않은 결함. 세지 못한 회는 `rep_counted` */
  missed: string[];
  /** 정답이 아닌데 나온 결함. 그 운동이 아닌데 센 동작은 `rep_counted` */
  wrong: string[];
}

export function scoreClip(
  exerciseId: ExerciseId,
  clip: SyntheticClip,
): ClipResult {
  const exercise: ExerciseConfig = EXERCISES[exerciseId];
  // 다리를 벌린 채 시작하는 촬영본에는 앱이 재는 똑바로 선 자세가 없다
  const baseline =
    isStanding(exercise) && exercise.rep.stanceRange !== undefined
      ? exercise.rep.defaultBaseline
      : undefined;
  const found = new Set(
    runPipeline(exercise, decodeClip(clip), {
      baseline,
      graceReps: 0,
    }).map((e) => e.type),
  );
  found.delete("good_rep");
  // 그 운동이 아닌 동작은 세지 않는 것이 정답
  const expected = clip.expected ? ["rep_counted", ...clip.expected] : [];
  return {
    id: clip.id,
    split: clip.split,
    missed: expected.filter((t) => !found.has(t)),
    // 세지 말았어야 할 동작에 딸린 지적은 따로 세지 않는다
    wrong: clip.expected
      ? [...found].filter((t) => !expected.includes(t))
      : [...found].filter((t) => t === "rep_counted"),
  };
}
