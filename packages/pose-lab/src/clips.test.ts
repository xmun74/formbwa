import { describe, expect, it } from "vitest";
import { getExercise } from "@repo/core";
import { CASES, listClips, timeline } from "./clips";

describe("가상 촬영 목록", () => {
  const clips = listClips();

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

  it("정답은 스쿼트 설정에 있는 결함만 쓴다", () => {
    const known = getExercise("squat")!.faults.map((f) => f.id);
    for (const { expected } of Object.values(CASES)) {
      expect(known).toEqual(expect.arrayContaining(expected ?? []));
    }
  });

  it("서기에서 시작해 끝까지 내려갔다가 서기로 끝난다", () => {
    const ks = timeline({ down: 2, up: 1 }).map((f) => f.k);
    expect(ks[0]).toBe(0);
    expect(Math.max(...ks)).toBe(1);
    expect(ks.at(-1)).toBe(0);
  });
});
