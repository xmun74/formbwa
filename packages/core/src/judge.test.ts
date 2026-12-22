import { describe, expect, it } from "vitest";
import { EXERCISES } from "./exercises";
import { judgeRep } from "./judge";
import type { JudgeEventType, RepMetric } from "./types";

const SQUAT = EXERCISES.squat;

/** 그레이스(2) 이후의 정상 자세에서 일부만 바꾼 회 */
function makeRep(
  posture: Partial<Record<keyof typeof SQUAT.posture, number>> = {},
  over: Partial<RepMetric> = {},
): RepMetric {
  return {
    repIndex: 3,
    posture: {
      trunkVsShin: 0,
      thighElevation: 10,
      kneePastToe: 0.1,
      ...posture,
    },
    descentMs: 800,
    ascentMs: 700,
    ...over,
  };
}

function types(rep: RepMetric): JudgeEventType[] {
  return judgeRep(rep, SQUAT).map((e) => e.type);
}

describe("judgeRep", () => {
  it("완벽한 회는 rep_counted + good_rep", () => {
    expect(types(makeRep())).toEqual(["rep_counted", "good_rep"]);
  });

  it("깊이 부족을 잡는다", () => {
    expect(types(makeRep({ thighElevation: 50 }))).toContain("knee_shallow");
  });

  it("상체를 너무 숙인 자세를 잡는다", () => {
    expect(types(makeRep({ trunkVsShin: 45 }))).toContain("back_bent");
  });

  it("무릎이 발끝을 많이 넘으면 잡는다", () => {
    expect(types(makeRep({ kneePastToe: 0.35 }))).toContain("knee_over_toe");
  });

  it("엉덩이를 빼지 않고 무릎만 내밀면 발끝을 조금 넘어도 잡는다", () => {
    expect(types(makeRep({ trunkVsShin: -50 }))).toContain("knee_over_toe");
  });

  it("무릎이 발끝을 살짝 넘는 정상 자세는 지적하지 않는다", () => {
    expect(types(makeRep({ kneePastToe: 0.16, trunkVsShin: -20 }))).toEqual([
      "rep_counted",
      "good_rep",
    ]);
  });

  it("반동 급강하(빠른 템포)를 잡는다", () => {
    expect(types(makeRep({}, { descentMs: 200 }))).toContain("tempo_too_fast");
  });

  it("하강 시간을 잴 수 없으면(0) 템포를 지적하지 않는다", () => {
    expect(types(makeRep({}, { descentMs: 0 }))).not.toContain(
      "tempo_too_fast",
    );
  });

  it("그레이스 구간(초반 회차)은 지적을 억제하고 완주만 칭찬한다", () => {
    const rep = makeRep(
      { thighElevation: 60, trunkVsShin: 60 },
      { repIndex: 1 },
    );
    expect(types(rep)).toEqual(["rep_counted", "good_rep"]);
  });

  it("결함이 여러 개면 우선순위순(back_bent > knee_over_toe > knee_shallow)", () => {
    const rep = makeRep({
      thighElevation: 60,
      kneePastToe: 0.4,
      trunkVsShin: 60,
    });
    const faults = types(rep).filter((t) => t !== "rep_counted");
    expect(faults).toEqual(["back_bent", "knee_over_toe", "knee_shallow"]);
  });

  it("결함이 뚜렷할수록 confidence가 0.8을 넘는다 (coach 발화 조건)", () => {
    const events = judgeRep(makeRep({ trunkVsShin: 60 }), SQUAT);
    const backBent = events.find((e) => e.type === "back_bent");
    expect(backBent!.confidence).toBeGreaterThan(0.8);
  });
});
