import { describe, expect, it } from "vitest";
import { EXERCISES } from "./exercises";
import { runPipeline } from "./pipeline";
import { measurePosture, readBody, standingBody } from "./posture";
import { LM, type Body, type Landmark, type PoseFrame } from "./types";

/** 옆에서 본 자세: 정강이·상체는 앞으로 기운 각도, 허벅지는 수평에서 올라간 각도 */
interface Pose {
  shin: number;
  thigh: number;
  trunk: number;
}

const STAND: Pose = { shin: 0, thigh: 90, trunk: 0 };
const GOOD: Pose = { shin: 32, thigh: 5, trunk: 30 };
const { posture } = EXERCISES.squat;

const rad = (deg: number) => (deg * Math.PI) / 180;

/**
 * 정답을 아는 3D 몸을 카메라에서 `yaw`만큼 돌려 세워 찍는다 (원근 없음).
 * 어깨가 골반보다 넓은 것까지 넣어, 한쪽 관절만 보면 틀리게 만든다.
 */
function capture(
  pose: Pose,
  yaw: number,
  { facing = 1, aspectRatio = 4 / 3, world = true, timestampMs = 0 } = {},
): PoseFrame {
  const landmarks: Landmark[] = [];
  const worldLandmarks: Landmark[] = [];
  const put = (joints: number[], width: number, ahead: number, up: number) =>
    joints.forEach((i, right) => {
      const across = (right ? -1 : 1) * (width / 2);
      const x =
        facing * ahead * Math.sin(rad(yaw)) + across * Math.cos(rad(yaw));
      const z =
        -ahead * Math.cos(rad(yaw)) + facing * across * Math.sin(rad(yaw));
      landmarks[i] = {
        x: (0.5 * aspectRatio + x * 0.4) / aspectRatio,
        y: 0.9 - up * 0.4,
        z: 0,
        visibility: 1,
      };
      worldLandmarks[i] = { x, y: -up, z, visibility: 1 };
    });

  const knee = [Math.sin(rad(pose.shin)), Math.cos(rad(pose.shin))].map(
    (v) => v * 0.4,
  ) as [number, number];
  const hip = [
    knee[0] - 0.4 * Math.cos(rad(pose.thigh)),
    knee[1] + 0.4 * Math.sin(rad(pose.thigh)),
  ] as const;
  put([LM.LEFT_HEEL, LM.RIGHT_HEEL], 0.3, -0.05, -0.05);
  put([LM.LEFT_FOOT_INDEX, LM.RIGHT_FOOT_INDEX], 0.35, 0.15, -0.05);
  put([LM.LEFT_ANKLE, LM.RIGHT_ANKLE], 0.3, 0, 0);
  put([LM.LEFT_KNEE, LM.RIGHT_KNEE], 0.3, ...knee);
  put([LM.LEFT_HIP, LM.RIGHT_HIP], 0.2, ...hip);
  put(
    [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER],
    0.35,
    hip[0] + 0.5 * Math.sin(rad(pose.trunk)),
    hip[1] + 0.5 * Math.cos(rad(pose.trunk)),
  );
  return {
    landmarks,
    timestampMs,
    aspectRatio,
    ...(world && { worldLandmarks }),
  };
}

function measure(
  pose: Pose,
  yaw: number,
  opts?: Parameters<typeof capture>[2],
) {
  const standing = standingBody([readBody(capture(STAND, yaw, opts))]);
  const body = readBody(capture(pose, yaw, opts));
  return {
    trunkVsShin: measurePosture(posture.trunkVsShin, body, standing),
    thighElevation: measurePosture(posture.thighElevation, body, standing),
    kneePastToe: measurePosture(posture.kneePastToe, body, standing),
  };
}

describe("전신 자세 측정", () => {
  it.each([
    ["45°, 오른쪽을 봄", 45, { facing: 1 }],
    ["45°, 왼쪽을 봄", 45, { facing: -1 }],
    ["60°", 60, {}],
    ["완전한 옆모습", 90, {}],
    ["16:9 화면", 45, { aspectRatio: 16 / 9 }],
    ["3D 좌표가 없는 옛 촬영본", 60, { world: false }],
  ])("어느 방향에서 찍어도 실제 자세를 잰다: %s", (_label, yaw, opts) => {
    const m = measure({ shin: 40, thigh: 20, trunk: 25 }, yaw, opts);
    expect(Math.abs(m.trunkVsShin - -15)).toBeLessThan(1.5);
    expect(Math.abs(m.thighElevation - 20)).toBeLessThan(1.5);
    // 무릎 0.257m, 발끝 0.15m, 다리 0.8m
    expect(m.kneePastToe).toBeCloseTo(0.134, 2);
  });
});

describe("자세 → 판정", () => {
  /** 서기 → 자세 → 서기를 1회 하고 결함 이름을 돌려준다 */
  const judge = (pose: Pose, yaw: number) => {
    const frames = Array.from({ length: 41 }, (_, i) => {
      const k = (1 - Math.cos((2 * Math.PI * i) / 40)) / 2;
      const mix = (key: keyof Pose) =>
        STAND[key] + (pose[key] - STAND[key]) * k;
      return capture(
        { shin: mix("shin"), thigh: mix("thigh"), trunk: mix("trunk") },
        yaw,
        { timestampMs: i * 100 },
      );
    });
    return runPipeline(EXERCISES.squat, frames, {
      baseline: 178,
      graceReps: 0,
    })
      .map((e) => e.type)
      .slice(1);
  };

  describe.each([45, 60, 90])("%s°로 섰을 때", (yaw) => {
    it.each<[string, Pose, string[]]>([
      ["정상", GOOD, ["good_rep"]],
      ["무릎이 발끝을 살짝 넘음", { ...GOOD, shin: 38 }, ["good_rep"]],
      ["무릎이 발끝을 많이 넘음", { ...GOOD, shin: 55 }, ["knee_over_toe"]],
      [
        "상체를 세운 채 무릎만 내밂",
        { shin: 45, thigh: 20, trunk: 5 },
        ["knee_over_toe"],
      ],
      ["상체를 너무 숙임", { ...GOOD, trunk: 70 }, ["back_bent"]],
      ["얕게 앉음", { shin: 18, thigh: 50, trunk: 18 }, ["knee_shallow"]],
    ])("%s", (_label, pose, expected) => {
      expect(judge(pose, yaw)).toEqual(expected);
    });
  });
});

describe("앞뒤 다리를 나눠 재기", () => {
  const body = (front: "left" | "right", facing: 1 | -1): Body => {
    const leg = (sign: number) => {
      const at = (forward: number, up: number) => ({
        x: facing * forward,
        y: -up,
      });
      return {
        shoulder: at(0, 1.3),
        hip: at(0, 0.8),
        // 앞다리는 무릎이 발목보다 0.1 앞, 뒷다리는 무릎이 발목보다 앞에 있다
        knee: sign > 0 ? at(0.4, 0.4) : at(-0.1, 0.4),
        ankle: sign > 0 ? at(0.3, 0) : at(-0.5, 0),
        heel: at(sign * 0.3 - 0.05, 0),
        toe: at(sign * 0.3 + 0.15, 0),
      };
    };
    const [ahead, behind] = [leg(1), leg(-1)];
    const sides =
      front === "left"
        ? { left: ahead, right: behind }
        : { left: behind, right: ahead };
    return { points: ahead, sides, yaw: 90, stride: 0.8 };
  };

  it.each([
    ["left", 1],
    ["right", 1],
    ["left", -1],
    ["right", -1],
  ] as const)("앞발이 %s, 화면 방향 %s", (front, facing) => {
    const standing = { forwardScale: facing, legLength: 0.8 };
    const { frontShinLean, frontThighElevation } = EXERCISES.lunge.posture;
    const b = body(front, facing);
    expect(measurePosture(frontShinLean, b, standing)).toBeCloseTo(14, 0);
    expect(measurePosture(frontThighElevation, b, standing)).toBeCloseTo(45, 0);
  });
});
