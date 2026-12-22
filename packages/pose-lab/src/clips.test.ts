import { describe, expect, it } from "vitest";
import { EXERCISES, type ExerciseId } from "@repo/core";
import { listClips, timeline } from "./clips";
import { MOTIONS } from "./motions";

const ids = Object.keys(EXERCISES) as ExerciseId[];

describe.each(ids)("가상 촬영 목록: %s", (exerciseId) => {
  const clips = listClips(exerciseId);

  it("id가 겹치지 않는다", () => {
    expect(new Set(clips.map((c) => c.id)).size).toBe(clips.length);
  });

  it("같은 몸은 tune과 check 중 한쪽에만 쓴다", () => {
    const bodies = (split: string) =>
      new Set(clips.filter((c) => c.split === split).map((c) => c.body));
    expect([...bodies("tune")].filter((b) => bodies("check").has(b))).toEqual(
      [],
    );
  });

  it("모든 결함을 한 번 이상 찍고, 설정에 없는 결함은 쓰지 않는다", () => {
    const expected = Object.values(MOTIONS[exerciseId].cases).flatMap(
      (c) => c.expected ?? [],
    );
    expect([...new Set(expected)].sort()).toEqual(
      EXERCISES[exerciseId].faults.map((f) => f.id).sort(),
    );
  });
});

describe("timeline", () => {
  it("서기에서 시작해 끝까지 내려갔다가 서기로 끝난다", () => {
    const ks = timeline({ down: 2, up: 1 }).map((f) => f.k);
    expect(ks[0]).toBe(0);
    expect(Math.max(...ks)).toBe(1);
    expect(ks.at(-1)).toBe(0);
  });
});
