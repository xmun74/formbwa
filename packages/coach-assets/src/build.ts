/**
 * 시범 영상 만들기: `pnpm --filter @repo/coach-assets render-demos [운동]`
 * 캐릭터 × 운동의 모든 조합 중 새로 만들거나 바뀐 것만 렌더한다.
 * 동작은 `packages/pose-lab/src/motions`에 숫자로 적은 것이나 `3d-assets/motions/*.fbx`를 쓴다.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { EXERCISES } from "@repo/core";
import { MOTIONS, type Proportions } from "@repo/pose-lab/motions";
import { buildCombos, videoName } from "./combos";
import { demoMotion, fingerprint } from "./demo-motion";
import { discoverClips, discoverRigs } from "./discover";
import { needsRender } from "./incremental";
import { generateManifest } from "./manifest";
import {
  ASSETS,
  BLENDER,
  CHARACTERS,
  OUT_DIR,
  RENDER_SCRIPT,
  RENDERED,
  VIDEOS_DIR,
} from "./paths";
import { renderCombo } from "./render";
import type { CharacterEntry, ClipSource, Rig } from "./types";

const log = (m: string): void => console.log(`[coach-assets] ${m}`);
const readJson = <T>(file: string): T =>
  JSON.parse(readFileSync(file, "utf8")) as T;
const writeJson = (file: string, value: unknown): void =>
  writeFileSync(file, JSON.stringify(value, null, 2) + "\n");

/** 모션 파일로 만든 영상이라는 표시. 지문 대신 적는다 */
const motionFile = (exerciseId: string): string => `motions/${exerciseId}.fbx`;

/** 숫자로 적은 동작을 그 캐릭터의 몸 비율로 계산해, Blender가 읽을 임시 파일로 내보낸다 */
const exportMotions = (
  dir: string,
  rig: Rig,
  proportions: Proportions,
): ClipSource[] =>
  Object.entries(MOTIONS).flatMap(([id, { demo }]) => {
    if (!demo) return [];
    const motion = demoMotion(demo, proportions);
    const file = path.join(dir, `${rig.id}-${id}.json`);
    writeJson(file, motion);
    return [{ id, path: file, fingerprint: fingerprint(motion) }];
  });

const main = (): void => {
  const only = process.argv[2];
  if (only && !Object.hasOwn(EXERCISES, only)) {
    throw new Error(`판정 설정이 없는 운동: ${only}`);
  }
  mkdirSync(VIDEOS_DIR, { recursive: true });

  const rigs = discoverRigs(path.join(ASSETS, "characters"));
  if (rigs.length === 0) log(`캐릭터 원본이 없음: ${ASSETS}/characters`);
  const characters = readJson<Record<string, CharacterEntry>>(CHARACTERS);
  const recorded = discoverClips(path.join(ASSETS, "motions"));
  const work = mkdtempSync(path.join(tmpdir(), "coach-motions-"));
  const combos = rigs
    .flatMap((rig) => {
      const entry = characters[rig.id];
      if (!entry) {
        throw new Error(
          `등록하지 않은 캐릭터: ${rig.id}. 먼저 pnpm make-character ${rig.id}`,
        );
      }
      return buildCombos(
        rig,
        exportMotions(work, rig, entry.proportions),
        recorded,
      );
    })
    .filter(({ exerciseId }) => !only || exerciseId === only);
  log(`조합 ${combos.length}개 발견`);

  const rendered: Record<string, string> = existsSync(RENDERED)
    ? readJson(RENDERED)
    : {};
  const failed: string[] = [];
  for (const c of combos) {
    const name = videoName(c.characterId, c.exerciseId);
    const out = path.join(VIDEOS_DIR, name);
    if (!needsRender(c, out, rendered[name])) {
      log(`스킵(최신) ${name}`);
      continue;
    }
    log(`렌더 ${name} …`);
    try {
      renderCombo(c, out, { blender: BLENDER, script: RENDER_SCRIPT });
      rendered[name] = c.clip.fingerprint ?? motionFile(c.exerciseId);
      writeJson(RENDERED, rendered);
    } catch (e) {
      // 하나가 실패해도 나머지는 계속 만들고, 끝에 모아서 알린다
      failed.push(name);
      console.error(e);
    }
  }

  writeJson(
    path.join(OUT_DIR, "manifest.json"),
    generateManifest(
      readdirSync(VIDEOS_DIR),
      Object.keys(EXERCISES),
      characters,
    ),
  );
  if (failed.length > 0) throw new Error(`렌더 실패: ${failed.join(", ")}`);
  log("매니페스트 갱신 ✅");
};

main();
