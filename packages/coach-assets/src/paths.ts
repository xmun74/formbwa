import path from "node:path";
import { fileURLToPath } from "node:url";

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = path.resolve(PKG, "../..");
const PUBLIC = path.join(REPO, "apps/web/public");

/** 원본 (로컬에만 두고 커밋하지 않는다) */
export const ASSETS = process.env.ASSETS_DIR ?? path.join(REPO, "3d-assets");

/** 산출물 (커밋한다) */
export const OUT_DIR = path.join(PUBLIC, "coach-3d");
export const VIDEOS_DIR = path.join(OUT_DIR, "videos");
export const PORTRAITS_DIR = path.join(PUBLIC, "coaches");

/** 영상마다 어떤 동작으로 만들었는지 적어 둔 지문 */
export const RENDERED = path.join(PKG, "rendered.json");
/** 캐릭터 이름과 몸 비율 */
export const CHARACTERS = path.join(PKG, "characters.json");

export const RENDER_SCRIPT = path.join(PKG, "render/clay.py");
export const RIG_SCRIPT = path.join(PKG, "render/rig.py");
export const BLENDER =
  process.env.BLENDER ?? "/Applications/Blender.app/Contents/MacOS/Blender";
