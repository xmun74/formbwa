/**
 * fixture 회귀 하네스 (TRD-FE §5.4). 촬영본(랜드마크 시퀀스)을 파이프라인에 돌리고,
 * fixture가 선언한 기대(expect)를 자동 검증한다.
 *
 * 스냅샷은 "변했나(회귀)"만 잡지만, expect는 "옳은가(의도)"까지 잡는다 —
 * 촬영자가 "이건 정상 3회" / "이건 무릎 안쪽 결함"을 알고 찍으니, 그 의도를 fixture에 적으면
 * 판정 튜닝 때 자동으로 검증된다. 순수 함수라 웹 `/dev/extract` 미리보기에서도 재사용.
 */
import { getExercise } from "./exercises";
import { runPipeline } from "./pipeline";
import type { JudgeEvent, JudgeEventType, PoseFrame } from "./types";

export interface FixtureExpectation {
  /** 세어야 할 rep 수 (rep_counted 이벤트 수) */
  repCount?: number;
  /** 모든 회에서 나와야 하는 판정 이벤트 (모든 회를 같은 결함으로 찍은 fixture) */
  everyRep?: JudgeEventType[];
  /** 반드시 나와야 하는 판정 이벤트 (결함 fixture — 예: 무릎 전방 이탈 → knee_over_toe) */
  mustInclude?: JudgeEventType[];
  /** 절대 나오면 안 되는 판정 이벤트 (정상 fixture — 예: 오탐 없어야) */
  mustExclude?: JudgeEventType[];
}

export interface Fixture {
  name: string;
  /** 어느 운동 설정으로 판정할지 (`EXERCISES`의 키) */
  exerciseId: string;
  /** (선택) 시작 자세 기준값(캘리브 결과). 없으면 프레임에서 추정 */
  baseline?: number;
  frames: PoseFrame[];
  /** (선택) 이 fixture가 만족해야 할 판정 기대 */
  expect?: FixtureExpectation;
}

export interface FixtureCheck {
  ok: boolean;
  /** 기대를 어긴 항목들 (사람이 읽는 메시지). ok면 빈 배열 */
  failures: string[];
  /** 파이프라인이 낸 판정 이벤트 (스냅샷·디버깅용) */
  events: JudgeEvent[];
}

/** fixture를 파이프라인에 돌리고 expect(있으면)를 검증한다. expect 없으면 항상 ok(스냅샷만). */
export const checkFixture = (fixture: Fixture): FixtureCheck => {
  const exercise = getExercise(fixture.exerciseId);
  if (!exercise) {
    return {
      ok: false,
      failures: [`운동 '${fixture.exerciseId}'의 판정 설정이 없음`],
      events: [],
    };
  }

  const events = runPipeline(exercise, fixture.frames, {
    baseline: fixture.baseline,
    // 그레이스(입문자 배려)는 실제 앱용 — fixture는 판정력 자체를 검증하므로 끈다
    graceReps: 0,
  });
  const failures: string[] = [];
  const exp = fixture.expect;

  if (exp) {
    const present = new Set(events.map((e) => e.type));
    const known = new Set(["good_rep", ...exercise.faults.map((f) => f.id)]);

    // 이름을 잘못 적으면 mustExclude가 조용히 통과하므로 먼저 잡는다
    for (const t of [
      ...(exp.everyRep ?? []),
      ...(exp.mustInclude ?? []),
      ...(exp.mustExclude ?? []),
    ]) {
      if (!known.has(t)) failures.push(`설정에 없는 이벤트 '${t}'`);
    }

    if (exp.repCount !== undefined) {
      const reps = events.filter((e) => e.type === "rep_counted").length;
      if (reps !== exp.repCount) {
        failures.push(`rep 수: ${exp.repCount} 기대, 실제 ${reps}`);
      }
    }
    // 어느 회를 놓쳤는지까지 알려준다 (한 회만 잡고 나머지를 놓쳐도 통과하지 않게)
    for (const t of exp.everyRep ?? []) {
      if (!present.has("rep_counted")) failures.push("센 회가 없음");
      for (const { repIndex } of events.filter(
        (e) => e.type === "rep_counted",
      )) {
        if (!events.some((e) => e.type === t && e.repIndex === repIndex)) {
          failures.push(`${repIndex}회: '${t}' 기대했으나 없음`);
        }
      }
    }
    for (const t of exp.mustInclude ?? []) {
      if (!present.has(t)) failures.push(`이벤트 '${t}' 기대했으나 없음`);
    }
    for (const t of exp.mustExclude ?? []) {
      const reps = events.filter((e) => e.type === t).map((e) => e.repIndex);
      if (reps.length > 0) {
        failures.push(`${reps.join(", ")}회: '${t}' 없어야 하나 발생`);
      }
    }
  }

  return { ok: failures.length === 0, failures, events };
};
