/**
 * 판정 이벤트 → 멘트(클립) 결정 (F1-3, TRD-FE §5.2·§5.3).
 * 순수 로직 — 실제 오디오 재생(단일 채널)은 web 쪽 M4에서. 여긴 "무엇을/침묵을" 정한다.
 *
 * 정책:
 * - precision 우선: confidence < minConfidence면 발화하지 않음(침묵이 오탐보다 낫다)
 * - 쿨다운: 마지막 발화 후 cooldownMs 안에는 침묵
 * - 동일 이벤트 연속 발화 금지: 직전과 같은 종류면 침묵(로봇 같은 반복 방지)
 * - 우선순위: judgeRep이 준 순서(=운동 설정의 결함 순서)에서 앞선 것 하나만
 */
import type { CoachDecision, JudgeEvent, JudgeEventType } from "./types";

export interface CoachConfig {
  cooldownMs: number;
  minConfidence: number;
  /** 직전과 같은 종류 이벤트 억제(로봇 반복 방지). false면 쿨다운만으로 빈도 조절 */
  suppressRepeat: boolean;
}

export const DEFAULT_COACH_CONFIG: CoachConfig = {
  cooldownMs: 4000,
  minConfidence: 0.8,
  suppressRepeat: true,
};

export class Coach {
  private lastSpokenMs = Number.NEGATIVE_INFINITY;
  private lastType: JudgeEventType | null = null;

  constructor(private readonly cfg: CoachConfig = DEFAULT_COACH_CONFIG) {}

  /** 한 회 판정 이벤트들 → 이번에 재생할 클립 키(또는 침묵). */
  decide(events: JudgeEvent[], nowMs: number): CoachDecision {
    const pick = events.find(
      (e) => e.type !== "rep_counted" && e.confidence >= this.cfg.minConfidence,
    );
    if (!pick) return { clipKey: null }; // 발화할 게 없음(침묵)
    if (nowMs - this.lastSpokenMs < this.cfg.cooldownMs) {
      return { clipKey: null }; // 쿨다운
    }
    if (this.cfg.suppressRepeat && pick.type === this.lastType) {
      return { clipKey: null }; // 동일 이벤트 연속 발화 금지 (옵션)
    }

    this.lastSpokenMs = nowMs;
    this.lastType = pick.type;
    return { clipKey: pick.type };
  }
}
