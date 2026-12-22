/**
 * 숫자로 적은 시범 동작(`packages/pose-lab/src/motions`) → Blender가 읽는 파일 내용.
 * 자세는 다리 길이를 1로 놓고 적어, 캐릭터마다 자기 다리 길이를 곱해 쓴다.
 */
import { createHash } from "node:crypto";
import { ease, type Action } from "@repo/pose-lab/motions";

export interface DemoMotion {
  fps: number;
  /** 렌더할 자세. 내려가는 동안만 담고 올라올 때는 거꾸로 다시 쓴다 */
  poses: ReturnType<Action["pose"]>[];
  /** 영상의 프레임마다 보여 줄 자세의 번호 */
  order: number[];
}

const FPS = 30;
/** 반복 재생할 때 서 있는 시간과 가장 낮은 자세에서 멈추는 시간(초) */
const STAND = 0.5;
const HOLD = 0.2;
/** 다리 길이 1을 정강이와 허벅지로 나눈다 */
const UNIT_LEGS = { shin: 0.5, thigh: 0.5 };

export function demoMotion({ down, up, pose }: Action): DemoMotion {
  const last = Math.round(down * FPS);
  const steps = Array.from({ length: last + 1 }, (_, i) => i);
  const rising = Math.round(up * FPS);
  return {
    fps: FPS,
    poses: steps.map((i) => pose(ease(i / last), UNIT_LEGS)),
    order: [
      ...Array.from({ length: Math.round(STAND * FPS) }, () => 0),
      ...steps,
      ...Array.from({ length: Math.round(HOLD * FPS) }, () => last),
      ...Array.from({ length: rising }, (_, i) =>
        Math.round(last * (1 - (i + 1) / rising)),
      ),
    ],
  };
}

/** 동작의 숫자가 바뀌었는지 비교할 지문 */
export const fingerprint = (motion: DemoMotion): string =>
  createHash("sha256")
    .update(JSON.stringify(motion))
    .digest("hex")
    .slice(0, 16);
