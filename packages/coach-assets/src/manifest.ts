import { videoName } from "./combos";
import type { CoachDemoManifest, DemoCharacter } from "./types";

/**
 * 실제로 있는 영상 파일 + 캐릭터 메타 → 웹 매니페스트.
 * 원본이 없는 컴퓨터에서 돌리거나 일부만 렌더해도 이미 만든 영상이 목록에서 빠지지 않는다.
 * videos[characterId][exerciseId] = 파일명. characters는 정체성 메타(전체 등록, 영상 없어도 유지).
 */
export const generateManifest = (
  files: string[],
  exerciseIds: string[],
  characters: Record<string, DemoCharacter>,
): CoachDemoManifest => {
  const videos: CoachDemoManifest["videos"] = {};
  for (const characterId of Object.keys(characters)) {
    for (const exerciseId of exerciseIds) {
      const file = videoName(characterId, exerciseId);
      if (files.includes(file)) (videos[characterId] ??= {})[exerciseId] = file;
    }
  }
  // 몸 비율처럼 영상을 만들 때만 쓰는 값은 웹에 내보내지 않는다
  const names = Object.entries(characters).map(
    ([id, { displayName }]) => [id, { displayName }] as const,
  );
  return { characters: Object.fromEntries(names), videos };
};
