/**
 * 가상 촬영본(`packages/pose-lab`이 만든 데이터)의 저장 형식.
 * 판정에 쓰는 관절점만 정수로 담아 파일을 작게 유지한다.
 */
import type { ExerciseId } from "./exercises";
import type { JudgeEventType, Landmark, PoseFrame } from "./types";

const JOINTS = [11, 12, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
const WORLD_JOINTS = [11, 12, 23, 24];

export interface SyntheticClip {
  id: string;
  /** tune은 기준값을 정할 때, check는 정한 뒤 확인할 때만 쓴다 */
  split: "tune" | "check";
  yaw: number;
  /** 나와야 하는 결함. 빈 배열이면 정상, null이면 세면 안 되는 동작 */
  expected: JudgeEventType[] | null;
  /** 가장 낮은 자세의 실제 값 */
  truth: { shin: number; thigh: number; trunk: number; kneePastToe: number };
  aspectRatio: number;
  /** [시각ms, 관절점마다 x·y(만분율)·가시성(%), 3D 관절점마다 x·z(mm)] */
  frames: number[][];
}

const EMPTY: Landmark = { x: 0, y: 0, z: 0, visibility: 0 };

/** 저장 형식 → 판정 엔진이 읽는 프레임 */
export function decodeClip(clip: SyntheticClip): {
  exerciseId: ExerciseId;
  frames: PoseFrame[];
} {
  return {
    exerciseId: "squat",
    frames: clip.frames.map(([timestampMs, ...values]) => {
      const landmarks = Array.from({ length: 33 }, () => EMPTY);
      JOINTS.forEach((joint, i) => {
        const [x, y, visibility] = values.slice(i * 3) as [
          number,
          number,
          number,
        ];
        landmarks[joint] = {
          x: x / 1e4,
          y: y / 1e4,
          z: 0,
          visibility: visibility / 100,
        };
      });
      const worldLandmarks = Array.from({ length: 33 }, () => EMPTY);
      WORLD_JOINTS.forEach((joint, i) => {
        const [x, z] = values.slice(JOINTS.length * 3 + i * 2) as [
          number,
          number,
        ];
        worldLandmarks[joint] = { x: x / 1e3, y: 0, z: z / 1e3, visibility: 1 };
      });
      return {
        timestampMs: timestampMs!,
        landmarks,
        worldLandmarks,
        aspectRatio: clip.aspectRatio,
      };
    }),
  };
}
