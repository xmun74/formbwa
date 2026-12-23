/** 캐릭터에 입힐 동작. 모션 파일(FBX)이거나 숫자로 적은 동작이다 */
export interface ClipSource {
  id: string;
  /** Blender에 넘길 파일 */
  path: string;
  /** 숫자로 적은 동작의 지문. 모션 파일이면 없고 파일이 바뀐 시각으로 판단한다 */
  fingerprint?: string;
}

/** 렌더할 조합: 캐릭터 리그 × 운동 클립. */
export interface Combo {
  characterId: string;
  exerciseId: string;
  rig: string; // rig fbx 경로
  clip: ClipSource;
}

/** 캐릭터 정체성 메타 (바뀔 수 있는 값은 id가 아니라 여기 — spec §4). */
export interface DemoCharacter {
  displayName: string;
}

/** 웹이 읽는 매니페스트 (apps/web `shared/lib/coach-demo`와 동일 포맷). */
export interface CoachDemoManifest {
  characters: Record<string, DemoCharacter>;
  videos: Record<string, Record<string, string>>;
}
