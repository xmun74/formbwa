import type { ClipSource, Combo, Rig } from "./types";

/** 조합 산출물(mp4) 파일명 규약. */
export const videoName = (characterId: string, exerciseId: string): string =>
  `${characterId}-${exerciseId}.mp4`;

/**
 * 한 캐릭터로 렌더할 모든 운동. 캐릭터와 운동은 따로 만들고, 조합은 여기서 나온다 (spec 결정 1).
 * 모션 파일이 있는 운동은 그 파일을 쓰고, 뼈대가 맞지 않는 캐릭터에는 숫자로 적은 동작을 쓴다.
 */
export const buildCombos = (
  rig: Rig,
  numeric: ClipSource[],
  recorded: ClipSource[],
): Combo[] => {
  const files = rig.mixamo ? recorded : [];
  return [
    ...files,
    ...numeric.filter(({ id }) => !files.some((f) => f.id === id)),
  ].map((clip) => ({
    characterId: rig.id,
    exerciseId: clip.id,
    rig: rig.path,
    clip,
  }));
};
