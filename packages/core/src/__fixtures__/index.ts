import type { Fixture } from "../fixture";
import type { PoseFrame } from "../types";
import squatBackBent from "./squat-back_bent.json";
import squatGood from "./squat-good.json";
import squatKneeOverToe from "./squat-knee_over_toe.json";
import squatKneeShallow from "./squat-knee_shallow.json";
import squatTempoTooFast from "./squat-tempo_too_fast.json";

/**
 * 초기 촬영본 5종의 원본 화면 비율(가로/세로). 기록이 없어 관절점에서 역산했다:
 * 허벅지 길이는 앉아도 변하지 않고 어깨·골반 너비는 몸통에 비례한다는 두 조건으로 풀면
 * 1.45~1.51이 나온다 (빠른 템포 촬영본만 1.66). 새 촬영본에는 비율이 함께 저장된다.
 */
export const ESTIMATED_ASPECT_RATIO = 1.5;

const legacy = (json: object): Fixture => {
  const fixture = json as Fixture;
  const frames = fixture.frames.map(
    (f): PoseFrame => ({ ...f, aspectRatio: ESTIMATED_ASPECT_RATIO }),
  );
  return { ...fixture, frames };
};

/**
 * 회귀 하네스가 도는 fixture 목록.
 * 촬영본을 추가할 때: JSON을 이 폴더에 저장 → 여기에 import + 배열 한 줄만 추가하면
 * `fixture.test.ts`의 스냅샷·기대 검증에 자동 포함된다.
 *
 * 5종 전부 판정 기대를 충족(expect 선언) — 정상은 오탐 없음, 결함 4종은 각 이벤트 검출.
 * (sample-squat.json은 형식 예시 파일)
 */
export const FIXTURES: { file: string; fixture: Fixture }[] = [
  { file: "squat-good.json", fixture: legacy(squatGood) },
  {
    file: "squat-knee_over_toe.json",
    fixture: legacy(squatKneeOverToe),
  },
  {
    file: "squat-knee_shallow.json",
    fixture: legacy(squatKneeShallow),
  },
  {
    file: "squat-back_bent.json",
    fixture: legacy(squatBackBent),
  },
  {
    file: "squat-tempo_too_fast.json",
    fixture: legacy(squatTempoTooFast),
  },
];
