import { EXERCISES, isStanding } from "@repo/core";
import type { SyntheticClip } from "@repo/core/synthetic";
import type { Clip } from "./clips";
import { MOTIONS } from "./motions";
import type { Recording } from "./page/main";

/** 판정에 쓰는 관절점: 어깨, 골반~발끝 */
const JOINTS = [11, 12, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
/** 바닥 운동은 귀, 팔꿈치, 손목까지 쓴다 */
const FLOOR_JOINTS = [7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
/** 몸의 방향을 재는 데만 쓰는 3D 관절점: 어깨, 골반 */
const WORLD_JOINTS = [11, 12, 23, 24];

/** 파일이 작도록 판정에 쓰는 관절점만 정수로 저장한다 (형식은 core의 `synthetic.ts`) */
export function encodeClip(
  clip: Clip,
  { frames, truth }: Pick<Recording, "frames" | "truth">,
): SyntheticClip {
  const standing = isStanding(EXERCISES[clip.exerciseId]);
  const joints = standing ? JOINTS : FLOOR_JOINTS;
  const round = (v: number, digits: number) => Number(v.toFixed(digits));
  return {
    id: clip.id,
    split: clip.split,
    yaw: clip.yaw,
    expected: MOTIONS[clip.exerciseId].cases[clip.caseId]!.expected,
    ...(standing
      ? {
          truth: {
            shin: round(truth.shin, 1),
            thigh: round(truth.thigh, 1),
            trunk: round(truth.trunk, 1),
            kneePastToe: round(truth.kneePastToe, 3),
          },
        }
      : { joints }),
    aspectRatio: round(640 / 480, 4),
    frames: frames.map((f) => [
      f.timestampMs,
      ...joints.flatMap((i) => {
        const { x, y, visibility } = f.landmarks[i]!;
        return [
          Math.round(x * 1e4),
          Math.round(y * 1e4),
          Math.round((visibility ?? 1) * 100),
        ];
      }),
      ...WORLD_JOINTS.flatMap((i) => {
        const { x, z } = f.worldLandmarks[i]!;
        return [Math.round(x * 1e3), Math.round(z * 1e3)];
      }),
    ]),
  };
}
