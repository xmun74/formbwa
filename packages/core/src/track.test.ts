import { describe, expect, it } from "vitest";
import type { TrackedExercise } from "./exercise";
import { EXERCISES } from "./exercises";
import { runPipeline } from "./pipeline";
import { isInPlace } from "./placement";
import { Tracker } from "./track";
import { LM, type Landmark, type PoseFrame } from "./types";

type Point = [x: number, y: number];
interface Pose {
  shoulder: Point;
  elbow: Point;
  wrist: Point;
  hip: Point;
  knee: Point;
  ankle: Point;
}

/** 옆에서 본 팔 뻗은 플랭크. 왼쪽을 본다 */
const PLANK: Pose = {
  shoulder: [0.3, 0.5],
  elbow: [0.3, 0.6],
  wrist: [0.3, 0.7],
  hip: [0.5, 0.56],
  knee: [0.65, 0.61],
  ankle: [0.8, 0.66],
};

/** 완전히 옆으로 선 몸. 좌우 관절이 같은 자리에 겹쳐 보인다 */
const frameOf = (pose: Pose, timestampMs: number): PoseFrame => {
  const landmarks: Landmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 1,
  }));
  const worldLandmarks = landmarks.map((p) => ({ ...p }));
  for (const [name, [x, y]] of Object.entries(pose)) {
    const key = name.toUpperCase() as Uppercase<keyof Pose>;
    for (const side of ["LEFT", "RIGHT"] as const) {
      landmarks[LM[`${side}_${key}`]] = { x, y, z: 0, visibility: 1 };
    }
  }
  worldLandmarks[LM.LEFT_SHOULDER]!.z = 1;
  worldLandmarks[LM.LEFT_HIP]!.z = 1;
  return { landmarks, worldLandmarks, timestampMs };
};

const FRAME_MS = 50;
const play = (poses: Pose[]) => poses.map((p, i) => frameOf(p, i * FRAME_MS));
const hold = (pose: Pose, seconds: number): Pose[] =>
  Array.from({ length: (seconds * 1000) / FRAME_MS }, () => pose);

describe("버티는 운동", () => {
  const seconds = (poses: Pose[]) =>
    runPipeline(EXERCISES.plank, play(poses), { graceReps: 0 }).filter(
      (e) => e.type === "rep_counted",
    ).length;
  const standing: Pose = {
    shoulder: [0.5, 0.2],
    elbow: [0.5, 0.3],
    wrist: [0.5, 0.4],
    hip: [0.5, 0.45],
    knee: [0.5, 0.65],
    ankle: [0.5, 0.85],
  };

  it("자세를 지킨 1초마다 하나씩 센다", () => {
    expect(seconds(hold(PLANK, 5.1))).toBe(5);
  });

  it("잠깐 흔들린 것은 이어서 센다", () => {
    const wobble = [
      ...hold(PLANK, 2.5),
      ...hold(standing, 0.2),
      ...hold(PLANK, 2.6),
    ];
    expect(seconds(wobble)).toBe(5);
  });

  it("자세를 풀고 쉰 시간은 세지 않는다", () => {
    const rest = [
      ...hold(PLANK, 2.5),
      ...hold(standing, 3),
      ...hold(PLANK, 2.5),
    ];
    expect(seconds(rest)).toBe(4);
  });

  it("골반이 처지면 지적하고, 곧으면 지적하지 않는다", () => {
    const sagging: Pose = { ...PLANK, hip: [0.5, 0.63] };
    const types = (pose: Pose) =>
      new Set(
        runPipeline(EXERCISES.plank, play(hold(pose, 2.1)), {
          graceReps: 0,
        }).map((e) => e.type),
      );
    expect(types(sagging)).toEqual(new Set(["rep_counted", "hips_sag"]));
    expect(types(PLANK)).toEqual(new Set(["rep_counted", "good_rep"]));
  });
});

describe("한쪽씩 세는 운동", () => {
  /** 한쪽 무릎만 당긴 프레임. 반대쪽 다리는 뻗어 있다 */
  const drive = (side: "LEFT" | "RIGHT", k: number, i: number): PoseFrame => {
    const frame = frameOf(PLANK, i * FRAME_MS);
    const { x, y, ...rest } = frame.landmarks[LM[`${side}_KNEE`]]!;
    frame.landmarks[LM[`${side}_KNEE`]] = {
      ...rest,
      x: x - 0.25 * k,
      y: y + 0.09 * k,
    };
    return frame;
  };

  it("왼쪽과 오른쪽을 따로 한 번씩 센다", () => {
    const wave = Array.from({ length: 20 }, (_, i) =>
      Math.sin((Math.PI * i) / 19),
    );
    const steps = [
      ...Array.from({ length: 5 }, () => ["LEFT", 0] as const),
      ...wave.map((k) => ["LEFT", k] as const),
      ...wave.map((k) => ["RIGHT", k] as const),
      ...Array.from({ length: 5 }, () => ["LEFT", 0] as const),
    ];
    const exercise: TrackedExercise = EXERCISES["mountain-climber"];
    const tracker = new Tracker(exercise);
    steps.forEach(([side, k], i) => tracker.update(drive(side, k, i)));
    expect(tracker.repCount).toBe(2);
  });
});

describe("isInPlace", () => {
  const visible = (pose: Pose) => {
    const frame = frameOf(pose, 0);
    for (const i of [LM.LEFT_FOOT_INDEX, LM.RIGHT_FOOT_INDEX]) {
      frame.landmarks[i] = { x: 0.8, y: 0.72, z: 0, visibility: 1 };
    }
    return frame;
  };
  const upright: Pose = {
    ...PLANK,
    shoulder: [0.5, 0.2],
    hip: [0.5, 0.45],
    knee: [0.5, 0.6],
    ankle: [0.5, 0.75],
  };

  it("엎드려 하는 운동은 엎드려야 시작한다", () => {
    expect(isInPlace(visible(PLANK), EXERCISES.pushup)).toBe(true);
    expect(isInPlace(visible(upright), EXERCISES.pushup)).toBe(false);
  });

  it("서서 하는 운동은 서 있어도 된다", () => {
    expect(isInPlace(visible(upright), EXERCISES.burpee)).toBe(true);
  });
});
