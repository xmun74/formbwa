import { statSync } from "node:fs";
import type { Combo } from "./types";

/** 파일이 바뀐 시각. 없으면 null */
export const mtime = (p: string): number | null => {
  try {
    return statSync(p).mtimeMs;
  } catch {
    return null;
  }
};

/** 산출물(mp4)이 없거나 입력보다 오래됐으면 다시 렌더한다 */
export const isStale = (
  inputMs: (number | null)[],
  videoMs: number | null,
): boolean => videoMs === null || inputMs.some((ms) => (ms ?? 0) > videoMs);

/**
 * 다시 렌더해야 하는가.
 * 숫자로 적은 동작은 git으로 받을 때마다 파일 시각이 바뀌므로 내용의 지문을 비교한다.
 * @param rendered 이 영상을 만들 때 쓴 동작의 지문
 */
export const needsRender = (
  { rig, clip }: Combo,
  videoPath: string,
  rendered: string | undefined,
): boolean => {
  const video = mtime(videoPath);
  if (clip.fingerprint === undefined) {
    return isStale([mtime(rig), mtime(clip.path)], video);
  }
  return isStale([mtime(rig)], video) || clip.fingerprint !== rendered;
};
