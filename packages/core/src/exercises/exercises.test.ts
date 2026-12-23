import { describe, expect, it } from "vitest";
import type { ExerciseConfig } from "../exercise";
import { runPipeline } from "../pipeline";
import { LM, type Landmark, type PoseFrame } from "../types";
import { EXERCISES, getExercise } from "./index";

describe.each(Object.entries<ExerciseConfig>(EXERCISES))(
  "운동 설정: %s",
  (key, exercise) => {
    it("등록한 키와 id가 같다", () => {
      expect(exercise.id).toBe(key);
      expect(getExercise(key)).toBe(exercise);
    });

    it("결함이 선언된 자세 값만 쓴다", () => {
      const used = exercise.faults
        .flatMap((f) => f.anyOf)
        .flatMap(({ value }) => ("posture" in value ? [value.posture] : []));
      expect(Object.keys(exercise.posture)).toEqual(
        expect.arrayContaining(used),
      );
    });

    it("결함 id가 겹치지 않고 예약된 이름을 쓰지 않는다", () => {
      const ids = exercise.faults.map((f) => f.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).not.toContain("rep_counted");
      expect(ids).not.toContain("good_rep");
    });
  },
);

describe("getExercise", () => {
  it("없는 운동이면 undefined", () => {
    expect(getExercise("deadlift")).toBeUndefined();
    expect(getExercise("toString")).toBeUndefined();
  });
});

describe("설정만으로 새 운동 판정", () => {
  // 엔진에 스쿼트 전용 가정이 남아 있지 않은지 확인하는 가상의 운동: 선 채로 상체 숙이기
  const hipHinge: ExerciseConfig = {
    id: "hip-hinge",
    target: { count: 10, unit: "회" },
    setup: { view: "side", start: "standing" },
    rep: {
      joints: ["shoulder", "hip", "knee"],
      side: "clearer",
      startDelta: 20,
      reboundDelta: 8,
      returnDelta: 15,
      defaultBaseline: 175,
    },
    posture: {
      trunkElevation: { kind: "elevation", from: "hip", to: "shoulder" },
    },
    faults: [
      {
        id: "hinge_shallow",
        label: "덜 숙임",
        severity: "minor",
        anyOf: [
          {
            value: { posture: "trunkElevation" },
            limit: { above: 30 },
            confidenceRange: 40,
          },
        ],
      },
    ],
  };

  const frame = (hipAngle: number, timestampMs: number): PoseFrame => {
    const landmarks: Landmark[] = Array.from({ length: 33 }, () => ({
      x: 0,
      y: 0,
      z: 0,
      visibility: 0,
    }));
    const rad = (hipAngle * Math.PI) / 180;
    const put = (joints: number[], x: number, y: number) => {
      for (const i of joints) landmarks[i] = { x, y, z: 0, visibility: 1 };
    };
    put([LM.LEFT_HIP, LM.RIGHT_HIP], 0.5, 0.5);
    put([LM.LEFT_KNEE, LM.RIGHT_KNEE], 0.5, 0.7);
    put([LM.LEFT_ANKLE, LM.RIGHT_ANKLE], 0.5, 0.9);
    put([LM.LEFT_FOOT_INDEX, LM.RIGHT_FOOT_INDEX], 0.6, 0.92);
    put(
      [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER],
      0.5 + 0.3 * Math.sin(rad),
      0.5 + 0.3 * Math.cos(rad),
    );
    return { landmarks, timestampMs };
  };

  it("코드 수정 없이 횟수를 세고 자기 결함을 잡는다", () => {
    const angles = [175, 140, 95, 130, 175, 150, 135, 150, 175];
    const events = runPipeline(
      hipHinge,
      angles.map((a, i) => frame(a, i * 200)),
      { baseline: 175, graceReps: 0 },
    );
    expect(events.map((e) => e.type)).toEqual([
      "rep_counted",
      "good_rep",
      "rep_counted",
      "hinge_shallow",
    ]);
  });
});
