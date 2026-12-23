import { describe, expect, it } from "vitest";
import { buildCombos, videoName } from "./combos";

describe("videoName", () => {
  it("characterId-exerciseId.mp4", () => {
    expect(videoName("character1", "squat")).toBe("character1-squat.mp4");
  });
});

describe("buildCombos", () => {
  const rig = { id: "character1", path: "a.fbx", mixamo: true };
  const numeric = [
    { id: "squat", path: "squat.json", fingerprint: "1" },
    { id: "lunge", path: "lunge.json", fingerprint: "2" },
  ];
  const recorded = [{ id: "squat", path: "squat.fbx" }];
  const clips = (mixamo: boolean) =>
    buildCombos({ ...rig, mixamo }, numeric, recorded).map((c) => c.clip.path);

  it("캐릭터마다 모든 운동을 한 번씩 만든다", () => {
    const combos = buildCombos(rig, numeric, []);
    expect(combos.map((c) => c.exerciseId)).toEqual(["squat", "lunge"]);
    expect(combos[0]).toMatchObject({ characterId: rig.id, rig: "a.fbx" });
  });

  it("모션 파일은 뼈대가 맞는 캐릭터에만 쓴다", () => {
    expect(clips(true)).toEqual(["squat.fbx", "lunge.json"]);
    expect(clips(false)).toEqual(["squat.json", "lunge.json"]);
  });
});
