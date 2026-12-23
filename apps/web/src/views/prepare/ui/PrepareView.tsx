"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { isStanding } from "@repo/core";
import { useExerciseConfig } from "@/entities/workout";
import { ROUTES } from "@/shared/config";
import { CalibrationStage } from "./CalibrationStage";
import { PlacementStage } from "./PlacementStage";

type Step = "placement" | "calibration";

/**
 * `/prepare` — 운동 직전 준비 (PRD §4-4). 카메라 앞 배치 → 기준 자세 캘리브레이션.
 * 캘리브레이션이 끝나면 `/workout`(운동)으로 넘어간다. 서 있는 자세를 기준으로 쓰지 않는 운동은
 * 캘리브레이션을 건너뛴다.
 */
export function PrepareView() {
  const router = useRouter();
  const exercise = useExerciseConfig();
  const [step, setStep] = useState<Step>("placement");
  const start = () => router.push(ROUTES.WORKOUT);

  if (!isStanding(exercise)) return <PlacementStage onNext={start} />;
  if (step === "placement") {
    return <PlacementStage onNext={() => setStep("calibration")} />;
  }
  return <CalibrationStage exercise={exercise} onNext={start} />;
}
