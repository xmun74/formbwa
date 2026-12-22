import { describe, expect, it } from "vitest";
import { EXERCISES } from "./exercises";
import { runPipeline } from "./pipeline";
import { LM, type Landmark, type PoseFrame } from "./types";

/** 한쪽 다리: 엉덩이 높이와 발 위치를 주면 무릎은 앞으로 굽는다 (다리 길이 0.5) */
interface LegPose {
  ankle: { x: number; y: number };
  visibility?: number;
}

const STAND = 0.4; // 서 있을 때 엉덩이 y (발목은 0.9)
const foot = (dx = 0, lift = 0) => ({ x: 0.5 + dx, y: 0.9 - lift });

function frame(
  hipY: number,
  left: LegPose,
  right: LegPose,
  timestampMs: number,
): PoseFrame {
  const landmarks: Landmark[] = Array.from({ length: 33 }, () => ({
    x: 0,
    y: 0,
    z: 0,
    visibility: 0,
  }));
  const put = (i: number, x: number, y: number, visibility: number) => {
    landmarks[i] = { x, y, z: 0, visibility };
  };
  const side = (ids: number[], { ankle, visibility = 1 }: LegPose) => {
    const [shoulder, hip, knee, ankleId] = ids;
    const dx = ankle.x - 0.5;
    const dy = ankle.y - hipY;
    const d = Math.min(Math.hypot(dx, dy), 0.4999);
    const forward = Math.sqrt(0.25 ** 2 - (d / 2) ** 2);
    put(shoulder!, 0.5, hipY - 0.25, visibility);
    put(hip!, 0.5, hipY, visibility);
    put(
      knee!,
      0.5 + dx / 2 + (forward * dy) / d,
      hipY + dy / 2 - (forward * dx) / d,
      visibility,
    );
    put(ankleId!, ankle.x, ankle.y, visibility);
  };
  side([LM.LEFT_SHOULDER, LM.LEFT_HIP, LM.LEFT_KNEE, LM.LEFT_ANKLE], left);
  side([LM.RIGHT_SHOULDER, LM.RIGHT_HIP, LM.RIGHT_KNEE, LM.RIGHT_ANKLE], right);
  return { landmarks, timestampMs };
}

/** k: 0(서기) → 1(동작의 끝) → 0 을 세 번 반복하고, 센 횟수를 돌려준다 */
function countReps(
  pose: (k: number, rep: number) => [number, LegPose, LegPose],
): number {
  const frames: PoseFrame[] = [];
  for (let rep = 0; rep < 3; rep++) {
    for (let i = 0; i <= 30; i++) {
      const k = (1 - Math.cos((2 * Math.PI * i) / 30)) / 2;
      frames.push(frame(...pose(k, rep), frames.length * 50));
    }
  }
  return runPipeline(EXERCISES.squat, frames, { baseline: 175 }).filter(
    (e) => e.type === "rep_counted",
  ).length;
}

describe("스쿼트만 센다", () => {
  it("제자리에서 앉았다 일어나면 센다", () => {
    const n = countReps((k) => [
      STAND + 0.2 * k,
      { ankle: foot() },
      { ankle: foot() },
    ]);
    expect(n).toBe(3);
  });

  it("얕은 스쿼트도 센다 (깊이 부족으로 교정해야 하므로)", () => {
    const n = countReps((k) => [
      STAND + 0.06 * k,
      { ankle: foot() },
      { ankle: foot() },
    ]);
    expect(n).toBe(3);
  });

  it("반대쪽 다리가 가려져도 센다", () => {
    const n = countReps((k) => [
      STAND + 0.2 * k,
      { ankle: foot() },
      { ankle: foot(0, 0.2 * k), visibility: 0.2 },
    ]);
    expect(n).toBe(3);
  });

  it.each([
    ["카메라 쪽", 1, 0.9],
    ["반대쪽", 0.9, 1],
  ])("%s 다리만 들었다 내리면 세지 않는다", (_label, left, right) => {
    const n = countReps((k) => [
      STAND,
      { ankle: foot(0, 0.2 * k), visibility: left },
      { ankle: foot(), visibility: right },
    ]);
    expect(n).toBe(0);
  });

  it("좌우로 번갈아 발을 들며 몸을 흔들면 세지 않는다", () => {
    const n = countReps((k, rep) => {
      const up = { ankle: foot(0.05 * k, 0.15 * k) };
      const down = { ankle: foot() };
      const hip = STAND + 0.02 * k;
      return rep % 2 === 0 ? [hip, up, down] : [hip, down, up];
    });
    expect(n).toBe(0);
  });

  it("앉으면서 발을 크게 옮기면 세지 않는다", () => {
    const n = countReps((k) => [
      STAND + 0.12 * k,
      { ankle: foot(0.3 * k) },
      { ankle: foot() },
    ]);
    expect(n).toBe(0);
  });
});
