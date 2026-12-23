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
import { fileURLToPath } from "node:url";
import { EXERCISES } from "@repo/core";
import { MOTIONS } from "@repo/pose-lab/motions";
import { buildCombos, videoName } from "./combos";
import { demoMotion, fingerprint } from "./demo-motion";
import { discoverClips, discoverRigs } from "./discover";
import { needsRender } from "./incremental";
import { generateManifest } from "./manifest";
import { renderCombo } from "./render";
import type { ClipSource, DemoCharacter } from "./types";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.resolve(HERE, "..");
const REPO = path.resolve(PKG, "../..");

// 원본(로컬 gitignored)
const ASSETS = process.env.ASSETS_DIR ?? path.join(REPO, "3d-assets");
// 산출물(커밋)
const OUT_DIR = path.join(REPO, "apps/web/public/coach-3d");
const VIDEOS_DIR = path.join(OUT_DIR, "videos");
/** 영상마다 어떤 동작으로 만들었는지 적어 둔 지문 */
const RENDERED = path.join(PKG, "rendered.json");
// 도구
const RENDER_SCRIPT = path.join(PKG, "render/clay.py");
const BLENDER =
  process.env.BLENDER ?? "/Applications/Blender.app/Contents/MacOS/Blender";

const log = (m: string): void => console.log(`[coach-assets] ${m}`);
const readJson = <T>(file: string): T =>
  JSON.parse(readFileSync(file, "utf8")) as T;
const writeJson = (file: string, value: unknown): void =>
  writeFileSync(file, JSON.stringify(value, null, 2) + "\n");

/** 숫자로 적은 동작을 Blender가 읽을 임시 파일로 내보낸다 */
const exportMotions = (): ClipSource[] => {
  const dir = mkdtempSync(path.join(tmpdir(), "coach-motions-"));
  return Object.entries(MOTIONS).flatMap(([id, { demo }]) => {
    if (!demo) return [];
    const motion = demoMotion(demo);
    const file = path.join(dir, `${id}.json`);
    writeJson(file, motion);
    return [{ id, path: file, fingerprint: fingerprint(motion) }];
  });
};

const main = (): void => {
  const only = process.argv[2];
  if (only && !Object.hasOwn(EXERCISES, only)) {
    throw new Error(`판정 설정이 없는 운동: ${only}`);
  }
  mkdirSync(VIDEOS_DIR, { recursive: true });

  const rigs = discoverRigs(path.join(ASSETS, "characters"));
  if (rigs.length === 0) log(`캐릭터 원본이 없음: ${ASSETS}/characters`);
  const numeric = exportMotions();
  const recorded = discoverClips(path.join(ASSETS, "motions")).filter(
    ({ id }) => !numeric.some((m) => m.id === id),
  );
  const combos = buildCombos(rigs, [...numeric, ...recorded]).filter(
    ({ exerciseId }) => !only || exerciseId === only,
  );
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
      if (c.clip.fingerprint) rendered[name] = c.clip.fingerprint;
      else delete rendered[name];
      writeJson(RENDERED, rendered);
    } catch (e) {
      // 하나가 실패해도 나머지는 계속 만들고, 끝에 모아서 알린다
      failed.push(name);
      console.error(e);
    }
  }

  const characters = readJson<Record<string, DemoCharacter>>(
    path.join(PKG, "characters.json"),
  );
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
