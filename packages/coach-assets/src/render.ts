import { spawnSync } from "node:child_process";
import type { Combo } from "./types";

export interface RenderOpts {
  blender: string; // Blender 실행 파일 경로
  script: string; // 파이썬 스크립트 경로
}

/** Blender를 화면 없이 띄워 파이썬 스크립트를 돌린다 */
export const runBlender = (
  { blender, script }: RenderOpts,
  args: string[],
): void => {
  const r = spawnSync(
    blender,
    [
      "--background",
      // 스크립트가 실패하면 Blender도 실패로 끝나게 한다
      "--python-exit-code",
      "1",
      "--python",
      script,
      "--",
      ...args,
    ],
    { stdio: "inherit" },
  );
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`Blender 실패: status ${r.status}`);
};

/** clay.py 실행 — rig + clip → mp4. */
export const renderCombo = (
  combo: Combo,
  outPath: string,
  opts: RenderOpts,
): void => runBlender(opts, [combo.rig, combo.clip.path, outPath]);
