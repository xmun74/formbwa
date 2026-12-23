/**
 * 운동 목록 데이터 (PRD §4-2). 부위(카테고리)별 종목.
 * 판정 설정(`@repo/core`의 EXERCISES)이 있는 종목은 "가능"(ready), 나머지는 "준비 중"(soon).
 */
import { getExercise } from "@repo/core";

export type ExerciseStatus = "ready" | "soon";

export interface Exercise {
  id: string;
  name: string;
  status: ExerciseStatus;
  image?: string;
}

export interface ExerciseCategory {
  id: string;
  name: string;
  /** 카테고리 옆 회색 라벨 ("몸풀기", "지금 가능") */
  note?: string;
  exercises: Exercise[];
}

const CATEGORIES: (Omit<ExerciseCategory, "exercises"> & {
  exercises: Omit<Exercise, "status">[];
})[] = [
  {
    id: "warmup",
    name: "웜업",
    note: "몸풀기",
    exercises: [
      {
        id: "neck-shoulder",
        name: "목/어깨 스트레칭",
        image: "/exercises/pose_neck-shoulder.png",
      },
      {
        id: "cat-pose",
        name: "고양이 자세",
        image: "/exercises/pose_cat-pose.png",
      },
    ],
  },
  {
    id: "upper",
    name: "상체",
    exercises: [
      {
        id: "pushup",
        name: "푸시업",
        image: "/exercises/pose_pushup.png",
      },
      {
        id: "plank",
        name: "플랭크",
        image: "/exercises/pose_plank.png",
      },
    ],
  },
  {
    id: "lower",
    name: "하체",
    note: "지금 가능",
    exercises: [
      {
        id: "squat",
        name: "스쿼트",
        image: "/exercises/pose_squat.png",
      },
      {
        id: "lunge",
        name: "런지",
        image: "/exercises/pose_lunge.png",
      },
    ],
  },
  {
    id: "full",
    name: "전신",
    exercises: [
      {
        id: "burpee",
        name: "버피",
        image: "/exercises/pose_burpee.png",
      },
      {
        id: "mountain-climber",
        name: "마운틴클라이머",
        image: "/exercises/pose_mountain-climber.png",
      },
    ],
  },
];

export const EXERCISE_CATEGORIES: ExerciseCategory[] = CATEGORIES.map(
  (category) => ({
    ...category,
    exercises: category.exercises.map((e) => ({
      ...e,
      status: getExercise(e.id) ? "ready" : "soon",
    })),
  }),
);

export const ALL_EXERCISES = EXERCISE_CATEGORIES.flatMap((c) => c.exercises);

/** 기본 선택 종목 — 첫 번째 "가능" 종목 (스쿼트). 목록은 항상 비어있지 않다. */
export const DEFAULT_EXERCISE: Exercise =
  ALL_EXERCISES.find((e) => e.status === "ready") ?? ALL_EXERCISES[0]!;
