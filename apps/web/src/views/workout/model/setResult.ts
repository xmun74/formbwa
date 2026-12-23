import type { ExerciseConfig, FaultRule } from "@repo/core";
import type { SetResult } from "@/entities/workout";

function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

interface BuildArgs {
  reps: number;
  goodReps: number;
  target: ExerciseConfig["target"];
  /** 운동 설정의 결함 목록 — 이름과 심각도를 여기서 읽는다 */
  faults: readonly FaultRule[];
  faultCounts: Record<string, number>;
  durationMs: number;
}

/**
 * 라이브 집계값 → 세트 요약(SetResult) 조립 (F1-6).
 * 지적 포인트는 세트 중 누적된 결함 횟수에서 상위 2개.
 * coachComment는 임시 템플릿 — 2단계 AI 리포트(F2-3)에서 캐릭터 톤 총평으로 교체.
 */
export function buildSetResult({
  reps,
  goodReps,
  target,
  faultCounts,
  durationMs,
  faults,
}: BuildArgs): SetResult {
  const quality = reps > 0 ? Math.round((goodReps / reps) * 100) : 0;

  const points = faults
    .map((f) => ({
      label: f.label,
      count: faultCounts[f.id] ?? 0,
      tone: f.severity === "major" ? ("coral" as const) : ("amber" as const),
    }))
    .filter((p) => p.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 2);

  const holding = target.unit === "초";
  const coachComment =
    reps === 0
      ? `이번엔 ${holding ? "1초도" : "한 개도"} 못 셌네요. 카메라 배치를 확인하고 다시 해봐요!`
      : `${reps}${holding ? "초 버티기" : "개"} 완주! ${
          quality >= 80
            ? "폼이 아주 좋았어요."
            : "다음 세트엔 지적 포인트만 조금 더 신경 써봐요."
        } 오늘도 잘 해냈어요 💪`;

  return {
    reps,
    targetReps: target.count,
    unit: target.unit,
    quality,
    durationLabel: formatDuration(durationMs),
    liveCaption: "",
    points,
    coachComment,
  };
}
