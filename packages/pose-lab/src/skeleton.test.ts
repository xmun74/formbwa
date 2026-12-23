import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { lungePose, mirrorPose, squatPose } from "./pose";
import { applyPose, legLengths, measureTruth, type Joints } from "./skeleton";

const side = (s: number) => ({
  shoulder: new Vector3(s * 0.17, 1.35, 0),
  elbow: new Vector3(s * 0.31, 1.13, 0),
  wrist: new Vector3(s * 0.4, 0.95, 0.1),
  hip: new Vector3(s * 0.1, 0.86, 0),
  knee: new Vector3(s * 0.12, 0.46, 0.02),
  ankle: new Vector3(s * 0.15, 0.07, 0),
  ball: new Vector3(s * 0.15, 0.02, 0.13),
  toe: new Vector3(s * 0.15, 0.02, 0.19),
});
const rest: Joints = {
  pelvis: new Vector3(0, 0.86, 0),
  neck: new Vector3(0, 1.42, 0),
  left: side(1),
  right: side(-1),
};
const bottom = { shin: 32, thigh: 5, trunk: 30, heel: 0 };

describe("applyPose", () => {
  const pose = squatPose(bottom, 1, legLengths(rest));

  it("적은 각도대로 관절이 놓인다", () => {
    const truth = measureTruth(applyPose(rest, pose).joints);
    expect(Math.abs(truth.shin - 32)).toBeLessThan(2);
    expect(Math.abs(truth.thigh - 5)).toBeLessThan(2);
    expect(Math.abs(truth.trunk - 30)).toBeLessThan(2);
  });

  it("뼈 길이가 변하지 않고 발은 제자리에 있다", () => {
    const { left } = applyPose(rest, pose).joints;
    expect(left.hip.distanceTo(left.knee)).toBeCloseTo(
      rest.left.hip.distanceTo(rest.left.knee),
    );
    expect(left.knee.distanceTo(left.ankle)).toBeCloseTo(
      rest.left.knee.distanceTo(rest.left.ankle),
    );
    expect(left.ankle.distanceTo(rest.left.ankle)).toBeCloseTo(0);
  });

  it("한쪽 발만 들면 반대쪽 발과 골반은 그대로다", () => {
    const standing = squatPose(bottom, 0, legLengths(rest));
    const lifted = {
      ...standing,
      left: { forward: 0.1, lift: 0.3, heel: 0 },
    };
    const [a, b] = [applyPose(rest, standing), applyPose(rest, lifted)];
    expect(b.joints.pelvis.distanceTo(a.joints.pelvis)).toBeCloseTo(0);
    expect(b.joints.right.ankle.distanceTo(a.joints.right.ankle)).toBeCloseTo(
      0,
    );
    expect(b.joints.left.ankle.y - a.joints.left.ankle.y).toBeCloseTo(0.3);
  });
});

describe("런지", () => {
  const shape = { stride: 0.95, shin: 8, thigh: 4, trunk: 10 };
  const legs = legLengths(rest);

  it("적은 각도대로 앞다리가 놓이고, 좌우를 바꿔도 같다", () => {
    for (const pose of [
      lungePose(shape, 1, legs),
      mirrorPose(lungePose(shape, 1, legs)),
    ]) {
      const truth = measureTruth(applyPose(rest, pose).joints);
      expect(Math.abs(truth.shin - 8)).toBeLessThan(2);
      expect(Math.abs(truth.thigh - 4)).toBeLessThan(2);
      expect(Math.abs(truth.trunk - 10)).toBeLessThan(2);
    }
  });

  it("내려가는 동안 앞발은 제자리에 있고 뒷무릎은 바닥에 닿지 않는다", () => {
    const poses = [0, 0.25, 0.5, 0.75, 1].map(
      (k) => applyPose(rest, lungePose(shape, k, legs)).joints,
    );
    for (const { left, right } of poses) {
      expect(left.ankle.distanceTo(poses[0]!.left.ankle)).toBeLessThan(0.005);
      expect(right.knee.y).toBeGreaterThan(0.03);
    }
  });
});
