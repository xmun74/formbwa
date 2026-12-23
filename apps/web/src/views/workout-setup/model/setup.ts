import type { ExerciseConfig } from "@repo/core";

/** 셋업 안내 3단계 — PRD §4-3. 웹캠·거리·각도. 각도는 운동마다 다르다 */
export const setupSteps = ({ view, start }: ExerciseConfig["setup"]) => [
  {
    title: "웹캠 준비",
    desc: "노트북 내장 카메라 또는 외장 웹캠이면 충분해요.",
  },
  {
    title: "약 2m 거리",
    desc:
      start === "floor"
        ? "엎드렸을 때 머리부터 발끝까지 화면에 들어오도록 물러나세요."
        : "머리부터 발끝까지 화면에 들어오도록 물러나세요.",
  },
  view === "front"
    ? {
        title: "정면이 보이게",
        desc: "카메라를 마주 보고 서면 고개의 기울기를 정확히 봐요.",
      }
    : {
        title: "옆모습이 보이게",
        desc: "카메라에 옆모습을 보일수록 몸의 각도를 정확히 봐요.",
      },
];
