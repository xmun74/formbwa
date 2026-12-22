/**
 * 한 회(RepMetric) → 판정 이벤트 (F1-2, TRD-FE §5.2·§5.3).
 * 내 동작 1회를 운동 설정의 결함 규칙으로 독립 판정 — 시범 영상과 비교하지 않는다.
 * precision 우선: confidence는 여기서 계산하고, 침묵 여부는 coach가 거른다.
 */
import type { ExerciseConfig, Limit, RepStat } from "./exercise";
import type { JudgeEvent, RepMetric } from "./types";

export interface JudgeOptions {
  /** 시작 자세에서 잰 기준값 (캘리브레이션 결과) */
  baseline: number;
  /** 입문자 그레이스: 이 회차까지는 지적을 억제(good만) — 배우는 시간 확보 (§5.3) */
  graceReps?: number;
}

export const DEFAULT_GRACE_REPS = 2;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

const limitValue = (limit: Limit, baseline: number): number =>
  typeof limit === "number" ? limit : baseline + limit.fromBaseline;

function statValue(rep: RepMetric, value: RepStat): number | undefined {
  if ("metric" in value) return rep[value.stat][value.metric];
  // 0이면 시작과 최저점이 같은 프레임이라 속도를 알 수 없다
  return rep[value.stat] || undefined;
}

/**
 * 한 회를 판정한다. 항상 `rep_counted`를 포함하고, 결함이 없으면 `good_rep`,
 * 있으면 설정에 적힌 순서(=우선순위)대로 결함 이벤트를 붙인다. 그레이스 구간에선 지적을 생략한다.
 */
export function judgeRep(
  rep: RepMetric,
  exercise: ExerciseConfig,
  { baseline, graceReps = DEFAULT_GRACE_REPS }: JudgeOptions,
): JudgeEvent[] {
  const { repIndex } = rep;
  const faults: JudgeEvent[] = [];

  if (repIndex > graceReps) {
    for (const fault of exercise.faults) {
      const value = statValue(rep, fault.value);
      if (value === undefined) continue;
      const excess =
        "above" in fault.condition
          ? value - limitValue(fault.condition.above, baseline)
          : limitValue(fault.condition.below, baseline) - value;
      if (excess <= 0) continue;
      faults.push({
        type: fault.id,
        confidence: clamp01(0.5 + excess / fault.confidenceRange),
        repIndex,
      });
    }
  }

  return [
    { type: "rep_counted", confidence: 1, repIndex },
    ...(faults.length > 0
      ? faults
      : [{ type: "good_rep", confidence: 1, repIndex }]),
  ];
}
