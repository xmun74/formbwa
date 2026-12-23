/**
 * 캐릭터 코치 정의 — PRD §6.
 *
 * ⚠️ 목(mock) 데이터. M4에서 실제 음성/이미지 매니페스트로 교체한다.
 * 화면은 이 배열만 보고 그린다 — 이름·멘트를 컴포넌트에 하드코딩하지 말 것 (TRD-FE §6).
 */
import type { CharacterId, CoachId } from "@/entities/workout";

export interface CoachStat {
  /** 지표 이름 (난이도·집중·템포) */
  label: string;
  value: string;
}

export interface Coach {
  id: CoachId;
  /** 불투명·고정 시범 캐릭터 id (spec §4). 특징이 바뀌어도 불변 */
  characterId: CharacterId;
  name: string;
  /** 아바타 이모지 (실제 이미지는 M4) */
  emoji: string;
  accent: "warm" | "cool" | "fresh";
  quote: string;
  stats: CoachStat[];
}

export const COACHES: Coach[] = [
  {
    id: "pt",
    characterId: "character1",
    name: "열정 PT쌤",
    emoji: "🔥",
    accent: "warm",
    quote: "좋아요!! 딱 하나만 더!!",
    stats: [
      { label: "난이도", value: "고강도" },
      { label: "집중", value: "근지구력" },
      { label: "템포", value: "빠르게" },
    ],
  },
  {
    id: "busan",
    characterId: "character2",
    name: "부산 사투리 쌤",
    emoji: "🧢",
    accent: "cool",
    quote: "무릎 그래 펴면 안 된다카이~",
    stats: [
      { label: "난이도", value: "중강도" },
      { label: "집중", value: "자세교정" },
      { label: "템포", value: "차분히" },
    ],
  },
  {
    id: "calm",
    characterId: "character3",
    name: "차분한 홈트쌤",
    emoji: "🌿",
    accent: "fresh",
    quote: "숨 내쉬고, 천천히 해도 괜찮아요.",
    stats: [
      { label: "난이도", value: "저강도" },
      { label: "집중", value: "호흡" },
      { label: "템포", value: "느리게" },
    ],
  },
];

export const DEFAULT_COACH = COACHES[0]!;
