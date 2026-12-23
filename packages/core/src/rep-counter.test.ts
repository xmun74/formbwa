import { describe, expect, it } from "vitest";
import { EXERCISES } from "./exercises";
import { RepCounter } from "./rep-counter";
import type { Body, PoseFeatures } from "./types";

const S = 172; // 기립 무릎 각도
const newCounter = () => new RepCounter(EXERCISES.squat, S);

function feat(kneeAngle: number): PoseFeatures {
  // 발은 고정, 무릎이 굽은 만큼 엉덩이가 내려간 두 다리
  const legHeight = 0.5 * Math.sin((kneeAngle * Math.PI) / 360);
  const leg = {
    hip: { x: 0.5, y: 0.9 - legHeight },
    ankle: { x: 0.5, y: 0.9 },
    kneeAngle,
    visible: true,
  };
  const at = (x: number, y: number) => ({ x, y });
  const points: Body["points"] = {
    shoulder: at(0.5, leg.hip.y - 0.3),
    hip: leg.hip,
    // 무릎이 굽은 만큼 앞으로 나간다
    knee: at(0.5 + (S - kneeAngle) / 1000, (leg.hip.y + 0.9) / 2),
    ankle: leg.ankle,
    heel: at(0.48, 0.92),
    toe: at(0.6, 0.92),
  };
  const body: Body = {
    points,
    sides: { left: points, right: points },
    yaw: 90,
    stride: 0,
  };
  return {
    angle: kneeAngle,
    side: "left",
    legs: { left: leg, right: leg },
    body,
  };
}

/** 무릎 각도 시퀀스를 30ms 간격으로 투입, 완료된 rep들을 모은다 */
function run(counter: RepCounter, angles: number[]) {
  const reps = [];
  let t = 0;
  for (const a of angles) {
    const rep = counter.update(feat(a), t);
    if (rep) reps.push(rep);
    t += 30;
  }
  return reps;
}

describe("RepCounter", () => {
  it("기립→하강→상승→기립 한 사이클을 1회로 센다", () => {
    const counter = newCounter();
    // 172(서있음) → 90(최저) → 172(복귀)
    const reps = run(counter, [172, 150, 120, 95, 90, 110, 140, 170]);
    expect(counter.repCount).toBe(1);
    expect(reps).toHaveLength(1);
    expect(reps[0]!.repIndex).toBe(1);
  });

  it("두 번 반복하면 2회로 센다", () => {
    const counter = newCounter();
    run(counter, [172, 100, 90, 130, 172, 100, 88, 130, 172]);
    expect(counter.repCount).toBe(2);
  });

  it("살짝 흔들리기만 하면(깊이 부족 미달) 세지 않는다", () => {
    const counter = newCounter();
    // startDelta(20) 안쪽에서만 흔들림 → 하강 진입 안 함
    run(counter, [172, 165, 160, 168, 172]);
    expect(counter.repCount).toBe(0);
  });

  it("골반이 내려가는 구간의 가운데를 지나는 시간을 기록한다", () => {
    // 같은 자세를 두 배 천천히 하면 하강 시간도 두 배
    const angles = [172, 160, 140, 120, 100, 90, 90, 120, 150, 172];
    const descent = (step: number) => {
      const counter = newCounter();
      return angles
        .map((a, i) => counter.update(feat(a), i * step))
        .find((rep) => rep !== null)!.descentMs;
    };
    expect(descent(50)).toBeGreaterThan(80);
    expect(descent(50)).toBeLessThan(200);
    expect(descent(100)).toBeCloseTo(descent(50) * 2);
  });

  it("자세는 가장 낮을 때의 값으로 재고, 한 프레임이 튀어도 흔들리지 않는다", () => {
    const measure = (spike: boolean) => {
      const counter = newCounter();
      const frames = [172, 172, 130, 92, 90, 90, 90, 92, 130, 172].map(feat);
      if (spike) frames[5]!.body.points.knee.x += 0.5;
      return frames
        .map((f, i) => counter.update(f, i * 50))
        .find((rep) => rep !== null)!.posture;
    };
    // 무릎은 발끝보다 0.018 뒤, 서 있을 때 다리 길이는 약 0.5
    expect(measure(false).kneePastToe).toBeCloseTo(-0.036, 2);
    expect(measure(true)).toEqual(measure(false));
  });
});
