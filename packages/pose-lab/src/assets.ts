/**
 * MakeHuman의 사람 모델 — 자산이 CC0라 학습·시험에 제한 없이 쓸 수 있다.
 * https://github.com/makehumancommunity/makehuman/blob/v1.3.0/LICENSE.md (C절)
 */
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const MAKEHUMAN =
  "https://raw.githubusercontent.com/makehumancommunity/makehuman/v1.3.0/makehuman/data";
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

const TARGETS = [
  "asian-female-young",
  "asian-male-young",
  "caucasian-female-young",
  "caucasian-male-young",
  "universal-female-young-averagemuscle-averageweight",
  "universal-male-young-averagemuscle-averageweight",
  "universal-female-young-averagemuscle-maxweight",
  "universal-male-young-averagemuscle-minweight",
];

const FILES: Record<string, string> = {
  "base.obj": `${MAKEHUMAN}/3dobjs/base.obj`,
  "skeleton.json": `${MAKEHUMAN}/rigs/default.mhskel`,
  "weights.json": `${MAKEHUMAN}/rigs/default_weights.mhw`,
  // 앱이 쓰는 것과 같은 모델
  "pose.task": MODEL,
  ...Object.fromEntries(
    TARGETS.map((t) => [
      `targets/${t}.target`,
      `${MAKEHUMAN}/targets/macrodetails/${t}.target`,
    ]),
  ),
};

/** 없는 파일만 내려받는다 (약 10MB, 처음 한 번) */
export async function downloadAssets(dir: string): Promise<void> {
  for (const [name, url] of Object.entries(FILES)) {
    const file = join(dir, name);
    if (existsSync(file)) continue;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url} 내려받기 실패: ${res.status}`);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, Buffer.from(await res.arrayBuffer()));
  }
}
