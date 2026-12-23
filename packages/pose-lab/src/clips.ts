/**
 * 가상 촬영 목록 — 어떤 몸이 어떤 방향에서 무슨 동작을 하는지와 그 정답.
 * 동작과 정답은 `motions/`에 적는다. 정답은 판정 결과를 보고 고치지 않는다.
 */
import type { ExerciseId } from "@repo/core";
import { ease, MOTIONS, type Action } from "./motions";

export type BodyId = "womanA" | "manA" | "womanB" | "manB";

export interface Clip {
  id: string;
  exerciseId: ExerciseId;
  caseId: string;
  body: BodyId;
  /** 카메라를 정면으로 보면 0°, 완전히 옆으로 서면 90° */
  yaw: number;
  /** 화면에서 몸이 향하는 쪽 */
  facing: "left" | "right";
  /** 좌우를 바꿔 찍는다 (런지는 앞에 둔 발이 바뀐다) */
  mirrored: boolean;
  camera: { height: number; distance: number; lookAt: number };
  /** tune은 기준값을 정할 때, check는 정한 뒤 확인할 때만 쓴다 */
  split: "tune" | "check";
}

const BODIES: { body: BodyId; split: Clip["split"] }[] = [
  { body: "womanA", split: "tune" },
  { body: "manA", split: "tune" },
  { body: "womanB", split: "check" },
  { body: "manB", split: "check" },
];
const STANDING_CAMERA = { yaws: [45, 60, 75, 90], lookAt: 0.85 };
/** 책상 위 노트북과 낮은 탁자 위 노트북 */
const CAMERAS = [
  { height: 1.0, distance: 2.6 },
  { height: 0.7, distance: 3.0 },
];

/** 모든 동작 × 몸을 방향 2개씩으로 찍는다. 방향은 돌아가며 골고루 배정한다 */
export function listClips(exerciseId: ExerciseId): Clip[] {
  const { cases, mirrored, camera } = MOTIONS[exerciseId];
  const { yaws, lookAt } = camera ?? STANDING_CAMERA;
  return Object.keys(cases).flatMap((caseId, c) =>
    BODIES.flatMap(({ body, split }, b) =>
      [0, 1].map((n): Clip => {
        const yaw = yaws[(c + b + n * 2) % yaws.length]!;
        const facing = (c + n) % 2 === 0 ? "right" : "left";
        return {
          id: `${caseId}/${body}/${yaw}${facing[0]}`,
          exerciseId,
          caseId,
          body,
          yaw,
          facing,
          mirrored: mirrored && (b + n) % 2 === 1,
          camera: { ...CAMERAS[(b + n) % CAMERAS.length]!, lookAt },
          split,
        };
      }),
    ),
  );
}

/** 서기 0.8초 → 동작 1회 → 서기 0.6초 */
const LEAD = 0.8;
const HOLD = 0.15;
const TAIL = 0.6;
const FPS = 20;

/** 프레임마다의 시각(ms)과 동작의 진행 정도(0 서기 ~ 1 끝) */
export function timeline({
  down,
  up,
  hold = HOLD,
}: Pick<Action, "down" | "up" | "hold">): { timestampMs: number; k: number }[] {
  const total = LEAD + down + hold + up + TAIL;
  return Array.from({ length: Math.round(total * FPS) }, (_, i) => {
    const t = i / FPS;
    const k =
      t < LEAD + down + hold
        ? ease((t - LEAD) / down)
        : 1 - ease((t - LEAD - down - hold) / up);
    return { timestampMs: Math.round(t * 1000), k };
  });
}
