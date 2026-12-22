import { spawnSync } from "node:child_process";
import type { Combo } from "./types";

export interface RenderOpts {
  blender: string; // Blender 실행 파일 경로
  script: string; // clay.py 경로
}

/** Blender 헤드리스로 clay.py 실행 — rig + clip → mp4. */
export const renderCombo = (
  combo: Combo,
  outPath: string,
  opts: RenderOpts,
): void => {
  const r = spawnSync(
    opts.blender,
    [
      "--background",
      // 스크립트가 실패하면 Blender도 실패로 끝나게 한다
      "--python-exit-code",
      "1",
      "--python",
      opts.script,
      "--",
      combo.rig,
      combo.clip.path,
      outPath,
    ],
    { stdio: "inherit" },
  );
  if (r.error) throw r.error;
  if (r.status !== 0) {
    throw new Error(
      `렌더 실패(${combo.characterId}-${combo.exerciseId}): status ${r.status}`,
    );
  }
};
