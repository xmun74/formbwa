import { describe, expect, it } from "vitest";
import { generateManifest } from "./manifest";

const characters = {
  character1: { displayName: "열정 PT쌤" },
  character2: { displayName: "부산 코치" },
};

describe("generateManifest", () => {
  it("있는 영상만 올리고, 영상이 없는 캐릭터의 이름도 유지한다", () => {
    const m = generateManifest(
      ["character1-squat.mp4", "character1-lunge.mp4", "README.md"],
      ["squat", "lunge"],
      characters,
    );
    expect(m.videos).toEqual({
      character1: {
        squat: "character1-squat.mp4",
        lunge: "character1-lunge.mp4",
      },
    });
    expect(m.characters.character2?.displayName).toBe("부산 코치");
  });

  it("영상이 하나도 없으면 videos가 비어 있다", () => {
    expect(generateManifest([], ["squat"], characters).videos).toEqual({});
  });
});
