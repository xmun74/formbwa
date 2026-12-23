import type { ExerciseConfig } from "@repo/core";

/** 다크 패널 대각 스트라이프 — 웹캠 플레이스홀더 (실제 웹캠은 M4). */
export const DARK_STRIPE =
  "bg-[repeating-linear-gradient(135deg,var(--color-dark-surface)_0_16px,var(--color-dark-canvas)_16px_32px)]";

/** 운동마다 다른 배치 안내 */
export function placementGuide({ view, start }: ExerciseConfig["setup"]) {
  if (start === "floor") {
    return {
      title: "몸 전체가 보이게 엎드려 주세요",
      view: "옆모습",
      action: "이 보이게 바닥을 짚고 엎드려 주세요.",
      waiting: "엎드린 몸이 화면에 다 들어오면 자동으로 시작해요",
    };
  }
  return {
    title: "몸 전체가 보이게 서주세요",
    ...(view === "front"
      ? { view: "정면", action: "을 보고 서주세요." }
      : { view: "옆모습", action: "이 보이게 돌아 서주세요." }),
    waiting: "전신이 화면에 들어오면 자동으로 시작해요",
  };
}
