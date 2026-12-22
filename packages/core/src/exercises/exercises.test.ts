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

    it("반복과 결함이 선언된 측정값만 쓴다", () => {
      const used = [
        exercise.rep.metric,
        ...exercise.faults.flatMap((f) =>
          "metric" in f.value ? [f.value.metric] : [],
        ),
      ];
      expect(Object.keys(exercise.metrics)).toEqual(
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
    expect(getExercise("lunge")).toBeUndefined();
    expect(getExercise("toString")).toBeUndefined();
  });
});

describe("설정만으로 새 운동 판정", () => {
  // 엔진에 스쿼트 전용 가정이 남아 있지 않은지 확인하는 가상의 운동: 선 채로 상체 숙이기
  const hipHinge: ExerciseConfig = {
    id: "hip-hinge",
    metrics: {
      hipAngle: { kind: "angle", joints: ["shoulder", "hip", "knee"] },
    },
    rep: {
      metric: "hipAngle",
      startDelta: 20,
      reboundDelta: 8,
      returnDelta: 15,
      defaultBaseline: 175,
    },
    faults: [
      {
        id: "hinge_shallow",
        label: "덜 숙임",
        severity: "minor",
        value: { stat: "min", metric: "hipAngle" },
        condition: { above: 120 },
        confidenceRange: 40,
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
    // 발목은 보이지 않아도 이 운동의 측정에 쓰이지 않으므로 판정된다
    landmarks[LM.LEFT_KNEE] = { x: 0.5, y: 0.8, z: 0, visibility: 1 };
    landmarks[LM.LEFT_HIP] = { x: 0.5, y: 0.5, z: 0, visibility: 1 };
    landmarks[LM.LEFT_SHOULDER] = {
      x: 0.5 + 0.3 * Math.sin(rad),
      y: 0.5 + 0.3 * Math.cos(rad),
      z: 0,
      visibility: 1,
    };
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
