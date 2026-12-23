/**
 * 캐릭터 준비: `pnpm --filter @repo/coach-assets character <캐릭터>`
 * `3d-assets/characters/<캐릭터>/`에 둔 `<캐릭터>.png`(정면 전신 그림)로 3D 모델을 만들고,
 * 뼈대를 넣고, 코치 고르는 화면의 그림과 몸 비율을 만든다. 3D 모델(`.glb`)이나 뼈대가 있는
 * 캐릭터(`.fbx`)가 이미 있으면 그 단계는 건너뛴다.
 */
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { detectPose } from "@repo/pose-lab/detect";
import { imageToModel } from "./image-to-3d";
import { isStale, mtime } from "./incremental";
import {
  ASSETS,
  BLENDER,
  CHARACTERS,
  PORTRAITS_DIR,
  RIG_SCRIPT,
} from "./paths";
import { runBlender } from "./render";
import type { CharacterEntry } from "./types";

const log = (m: string): void => console.log(`[character] ${m}`);
const rigTool = (...args: string[]): void =>
  runBlender({ blender: BLENDER, script: RIG_SCRIPT }, args);

const [id = ""] = process.argv.slice(2);
if (!/^character\d+$/.test(id)) {
  throw new Error("캐릭터를 골라 주세요 (예: character3)");
}
const file = (ext: string): string =>
  path.join(ASSETS, "characters", id, `${id}.${ext}`);
const [image, model, rig] = [file("png"), file("glb"), file("fbx")];
const work = mkdtempSync(path.join(tmpdir(), "coach-character-"));

if (!existsSync(rig) && !existsSync(model)) {
  if (!existsSync(image)) {
    throw new Error(`캐릭터 그림이나 3D 모델이 없음: ${image}`);
  }
  log("그림으로 3D 모델 만드는 중 …");
  await imageToModel(image, model);
  log(`3D 모델 ✅ ${model}`);
}
if (existsSync(model) && isStale([mtime(model)], mtime(rig))) {
  const front = path.join(work, "front.png");
  rigTool("front", model, front);
  const landmarks = await detectPose(front);
  if (!landmarks) {
    throw new Error(
      `사람 모습을 찾지 못함. 정면으로 선 모델인지 확인: ${front}`,
    );
  }
  const joints = path.join(work, "joints.json");
  writeFileSync(joints, JSON.stringify(landmarks));
  rigTool("rig", model, joints, rig);
  copyFileSync(front, path.join(PORTRAITS_DIR, `${id}-pose.png`));
  log(`뼈대 넣기 ✅ ${rig}`);
}

const measured = path.join(work, "proportions.json");
rigTool("measure", rig, measured);
const read = (f: string): unknown => JSON.parse(readFileSync(f, "utf8"));
const characters = read(CHARACTERS) as Record<string, CharacterEntry>;
characters[id] = {
  displayName: characters[id]?.displayName ?? id,
  proportions: read(measured) as CharacterEntry["proportions"],
};
writeFileSync(CHARACTERS, JSON.stringify(characters, null, 2) + "\n");
log(`몸 비율 저장 ✅ ${CHARACTERS}`);
