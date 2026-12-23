import { describe, expect, it } from "vitest";
import { demoMotion, fingerprint } from "./demo-motion";

const BODY = {
  trunk: 0.6,
  upperArm: 0.3,
  foreArm: 0.3,
  foot: 0.15,
  ankle: 0.12,
};

const action = {
  down: 2,
  up: 1,
  pose: (k: number) => ({
    hip: { forward: 0, up: 1 - k },
    trunk: 0,
    left: { forward: 0, lift: 0, heel: 0 },
    right: { forward: 0, lift: 0, heel: 0 },
    arms: { kind: "down" as const, amount: 0 },
  }),
};

describe("demoMotion", () => {
  const motion = demoMotion(action, BODY);
  const heights = motion.order.map((i) => motion.poses[i]!.hip.up);

  it("서 있다가 가장 낮은 자세까지 내려갔다가 돌아온다", () => {
    expect(heights[0]).toBe(1);
    expect(Math.min(...heights)).toBeCloseTo(0);
    expect(heights.at(-1)).toBe(1);
  });

  it("적은 시간만큼 걸린다", () => {
    const lowest = motion.order.indexOf(motion.poses.length - 1);
    const start = motion.order.lastIndexOf(0, lowest);
    expect((lowest - start) / motion.fps).toBeCloseTo(2);
  });

  it("숫자가 바뀌면 지문도 바뀐다", () => {
    expect(fingerprint(demoMotion(action, BODY))).toBe(fingerprint(motion));
    expect(fingerprint(demoMotion({ ...action, down: 1.9 }, BODY))).not.toBe(
      fingerprint(motion),
    );
  });

  it("좌우가 다른 운동은 바꿔서 한 번 더 한다", () => {
    const step = {
      ...action,
      pose: (k: number) => ({
        ...action.pose(k),
        left: { forward: k, lift: 0, heel: 0 },
      }),
    };
    const { poses, order } = demoMotion({ ...step, bothSides: true }, BODY);
    const forward = (side: "left" | "right") =>
      order.map((i) => poses[i]![side].forward);
    const half = order.length / 2;
    expect(forward("right").slice(half)).toEqual(
      forward("left").slice(0, half),
    );
    expect(Math.max(...forward("left").slice(half))).toBe(0);
  });
});
