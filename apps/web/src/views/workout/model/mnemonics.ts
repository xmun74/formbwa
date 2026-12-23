/**
 * 캐릭터별 멘트 스크립트 (PRD §6·F1-4).
 *
 * 4종 체계:
 *  - motivation : 세트 진행 중 동기부여 (마일스톤·조용할 때). 운동 무관 = 코치 공통.
 *  - good_rep   : 잘한 회 칭찬. 운동 무관 = 코치 공통.
 *  - form_intro : 세트 시작 시 올바른 자세 설명. **운동별**(exerciseId).
 *  - 결함 교정  : 운동 설정의 결함 id (= judge 이벤트). **운동별**.
 *
 * 코치마다 `lines/`에 파일 하나씩 둔다.
 *
 * 멘트 원칙: 한 번에 한 가지, 3초 이내, 캐릭터 톤 유지, 칭찬:지적 최소 1:2.
 *
 * ⚠️ 지금은 자막 텍스트 소스(스타터). 분량 확대는 LLM 생성(카테고리×페르소나) 후 큐레이션.
 *   확정 텍스트로 mp3 일괄 생성 → `public/audio/{coachId}/manifest.json` (사투리 게이트 PRD §12 후).
 */
import type { ExerciseId, FaultIdOf } from "@repo/core";
import type { CoachId } from "@/entities/workout";
import { BUSAN } from "./lines/busan";
import { CALM } from "./lines/calm";
import { PT } from "./lines/pt";

/** 운동별 멘트: 시작 자세 설명 + 결함 교정(키 = 운동 설정의 결함 id) */
type ExerciseMnemonics<E extends ExerciseId> = Record<
  "form_intro" | FaultIdOf<E>,
  string[]
>;

/** 코치별 멘트: 공통(동기부여·칭찬) + 운동별(exerciseId → lines) */
export interface CoachMnemonics {
  motivation: string[];
  good_rep: string[];
  /** 막판 카운트다운 — index+1 = 남은 회수 (예: [4] = 5개 남음, [0] = 마지막 1개). */
  countdown: string[];
  /** 운동이나 결함을 추가하고 멘트를 빠뜨리면 타입 검사가 실패한다 */
  exercises: { [E in ExerciseId]: ExerciseMnemonics<E> };
}

export const MNEMONICS: Record<CoachId, CoachMnemonics> = {
  pt: PT,
  busan: BUSAN,
  calm: CALM,
};

type CommonKey = "motivation" | "good_rep";
const isCommonKey = (k: string): k is CommonKey =>
  k === "motivation" || k === "good_rep";

/**
 * 대사 하나를 고른다 (변형 중 랜덤).
 * 공통 키(motivation·good_rep)는 코치 레벨, 그 외(form_intro·결함)는 운동별에서 찾는다.
 * `exclude`(직전 대사)와 같은 문장은 피한다 — 연속 중복 방지. 변형이 소진되면 null(침묵).
 */
export function pickLine(
  coachId: string,
  exerciseId: string,
  clipKey: string,
  exclude?: string | null,
): string | null {
  const coach = MNEMONICS[coachId as CoachId];
  if (!coach) return null;
  const exercises: Record<string, Record<string, string[]>> = coach.exercises;
  const lines = isCommonKey(clipKey)
    ? coach[clipKey]
    : exercises[exerciseId]?.[clipKey];
  if (!lines || lines.length === 0) return null;
  const pool = exclude ? lines.filter((l) => l !== exclude) : lines;
  if (pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)]!;
}

/** 남은 회수(1~5)에 해당하는 카운트다운 대사. index+1 = 남은 회수. */
export function countdownLine(
  coachId: string,
  remaining: number,
): string | null {
  const c = MNEMONICS[coachId as CoachId];
  return c?.countdown[remaining - 1] ?? null;
}

/**
 * 자막 개인화 — 대사 앞에 이름을 얹는다 (F1-9, TRD-FE §6.1).
 * 텍스트라 비용/지연 0으로 자막은 항상 개인화. **음성은 이걸 쓰지 않는다** —
 * 실시간 교정 음성엔 이름을 넣지 않고, 이름 호명은 세트 경계에서만(WorkoutView).
 */
export function personalize(line: string, name: string): string {
  return `${name}님, ${line}`;
}
