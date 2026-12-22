import { describe, expect, it } from "vitest";
import { EXERCISES } from "./exercises";
import { judgeRep } from "./judge";
import type { JudgeEventType, RepMetric } from "./types";

const SQUAT = EXERCISES.squat;
const opts = { baseline: 172 }; // 깊이 목표 107, 그레이스 2

interface SquatRep {
  repIndex: number;
  minKneeAngle: number;
  maxTorsoLean: number;
  maxKneeOverToe: number;
  descentMs: number;
}

function makeRep(over: Partial<SquatRep> = {}): RepMetric {
  const rep: SquatRep = {
    repIndex: 3, // 그레이스(2) 이후
    minKneeAngle: 95, // 충분히 깊음
    maxTorsoLean: 20,
    maxKneeOverToe: 0.2,
    descentMs: 800,
    ...over,
  };
  return {
    repIndex: rep.repIndex,
    min: { kneeAngle: rep.minKneeAngle, torsoLean: 0, kneeOverToe: 0 },
    max: {
      kneeAngle: 172,
      torsoLean: rep.maxTorsoLean,
      kneeOverToe: rep.maxKneeOverToe,
    },
    descentMs: rep.descentMs,
    ascentMs: 700,
  };
}

function types(rep: RepMetric): JudgeEventType[] {
  return judgeRep(rep, SQUAT, opts).map((e) => e.type);
}

describe("judgeRep", () => {
  it("완벽한 회는 rep_counted + good_rep", () => {
    expect(types(makeRep())).toEqual(["rep_counted", "good_rep"]);
  });

  it("깊이 부족을 잡는다", () => {
    expect(types(makeRep({ minKneeAngle: 135 }))).toContain("knee_shallow");
  });

  it("허리 굽음을 잡는다", () => {
    expect(types(makeRep({ maxTorsoLean: 60 }))).toContain("back_bent");
  });

  it("무릎 전방 이탈을 잡는다", () => {
    expect(types(makeRep({ maxKneeOverToe: 0.9 }))).toContain("knee_over_toe");
  });

  it("정상 스쿼트 범위의 상체 기울기·무릎 위치는 지적하지 않는다", () => {
    // 화면 비율을 보정한 정상 촬영본의 최댓값(상체 31°, 무릎 0.71) 수준
    expect(types(makeRep({ maxTorsoLean: 35, maxKneeOverToe: 0.71 }))).toEqual([
      "rep_counted",
      "good_rep",
    ]);
  });

  it("반동 급강하(빠른 템포)를 잡는다", () => {
    expect(types(makeRep({ descentMs: 200 }))).toContain("tempo_too_fast");
  });

  it("그레이스 구간(초반 회차)은 지적을 억제하고 완주만 칭찬한다", () => {
    // repIndex 1인데 결함 여러 개여도 good_rep만
    const rep = makeRep({ repIndex: 1, minKneeAngle: 140, maxTorsoLean: 70 });
    expect(types(rep)).toEqual(["rep_counted", "good_rep"]);
  });

  it("결함이 여러 개면 우선순위순(back_bent > knee_over_toe > knee_shallow)", () => {
    const rep = makeRep({
      minKneeAngle: 140, // shallow
      maxKneeOverToe: 0.9, // knee_over_toe
      maxTorsoLean: 70, // back_bent
    });
    const faults = types(rep).filter((t) => t !== "rep_counted");
    expect(faults).toEqual(["back_bent", "knee_over_toe", "knee_shallow"]);
  });

  it("결함이 뚜렷할수록 confidence가 0.8을 넘는다 (coach 발화 조건)", () => {
    const events = judgeRep(makeRep({ maxTorsoLean: 75 }), SQUAT, opts);
    const backBent = events.find((e) => e.type === "back_bent");
    expect(backBent!.confidence).toBeGreaterThan(0.8);
  });
});
