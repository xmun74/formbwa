import { isFullBodyInFrame } from "./angle";
import type { ExerciseConfig } from "./exercise";
import { readBody } from "./posture";
import type { PoseFrame } from "./types";

/** 엎드렸다고 보는 몸통의 기울기. 어깨와 골반의 가로 거리가 세로 거리보다 길다 */
const isLying = (frame: PoseFrame): boolean => {
  const { shoulder, hip } = readBody(frame).points;
  return Math.abs(shoulder.x - hip.x) > Math.abs(shoulder.y - hip.y);
};

/**
 * 운동을 시작할 자리에 있는가 (배치 게이트, F1-5). 엎드려 하는 운동은 엎드린 몸이 화면에
 * 다 들어와야 한다. 서 있을 때 다 보여도 엎드리면 머리나 발이 잘릴 수 있다.
 */
export const isInPlace = (frame: PoseFrame, { setup }: ExerciseConfig) =>
  isFullBodyInFrame(frame) && (setup.start !== "floor" || isLying(frame));
