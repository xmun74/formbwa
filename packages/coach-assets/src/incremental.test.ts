import { mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isStale, needsRender } from "./incremental";

describe("isStale", () => {
  it("산출물이 없거나 입력 하나라도 더 새로우면 다시 렌더한다", () => {
    expect(isStale([100, 100], null)).toBe(true);
    expect(isStale([200, 100], 150)).toBe(true);
    expect(isStale([100, 200], 150)).toBe(true);
    expect(isStale([100, 100], 200)).toBe(false);
  });
});

describe("needsRender", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "incremental-"));
  const file = (name: string, time: number) => {
    const p = path.join(dir, name);
    writeFileSync(p, "");
    utimesSync(p, time, time);
    return p;
  };
  const rig = file("rig.fbx", 100);
  const video = file("video.mp4", 200);
  // 숫자로 적은 동작은 실행할 때마다 새 임시 파일로 내보낸다
  const clip = { id: "lunge", path: file("lunge.json", 300) };

  it("숫자로 적은 동작은 파일 시각이 아니라 내용이 바뀌었을 때만 렌더한다", () => {
    const combo = {
      characterId: "character1",
      exerciseId: "lunge",
      rig,
      clip: { ...clip, fingerprint: "a" },
    };
    expect(needsRender(combo, video, "a")).toBe(false);
    expect(needsRender(combo, video, "b")).toBe(true);
    expect(needsRender(combo, video, undefined)).toBe(true);
    expect(needsRender(combo, path.join(dir, "none.mp4"), "a")).toBe(true);
  });
});
