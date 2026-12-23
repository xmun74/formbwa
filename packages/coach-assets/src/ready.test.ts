/**
 * 등록한 운동에 필요한 것이 모두 있는지 확인한다. 운동을 추가하고 빠뜨린 것이 여기서 드러난다.
 * (동작 정의는 pose-lab, 코치 멘트는 web의 타입 검사가 잡는다)
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { EXERCISES, type ExerciseId } from "@repo/core";
import { MOTIONS } from "@repo/pose-lab/motions";
import characters from "../characters.json";
import rendered from "../rendered.json";
import { videoName } from "./combos";
import { demoMotion, fingerprint } from "./demo-motion";
import type { CharacterEntry } from "./types";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);
const read = (file: string): unknown =>
  JSON.parse(readFileSync(path.join(REPO, file), "utf8"));

describe.each(Object.keys(EXERCISES) as ExerciseId[])("운동 준비: %s", (id) => {
  it("가상 촬영본이 있다", () => {
    const file = `packages/core/src/__fixtures__/synthetic/${id}.json`;
    expect(existsSync(path.join(REPO, file))).toBe(true);
  });

  it.each(Object.entries(characters as Record<string, CharacterEntry>))(
    "%s의 시범 영상이 있다",
    (character, { proportions }) => {
      const { videos } = read("apps/web/public/coach-3d/manifest.json") as {
        videos: Record<string, Record<string, string>>;
      };
      const file = videoName(character, id);
      expect(videos[character]?.[id]).toBe(file);
      expect(
        existsSync(path.join(REPO, "apps/web/public/coach-3d/videos", file)),
      ).toBe(true);
      // 동작의 숫자를 바꾸고 영상을 다시 만들지 않으면 실패한다
      const { demo } = MOTIONS[id];
      const madeFrom = (rendered as Record<string, string>)[file];
      if (demo && madeFrom !== `motions/${id}.fbx`) {
        expect(madeFrom).toBe(fingerprint(demoMotion(demo, proportions)));
      }
    },
  );
});
