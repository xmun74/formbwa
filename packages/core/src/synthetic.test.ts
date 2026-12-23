import { describe, expect, it } from "vitest";
import { EXERCISES, type ExerciseId } from "./exercises";
import { runPipeline } from "./pipeline";
import { scoreClip } from "./score";
import { decodeClip, type SyntheticClip } from "./synthetic";
import type { PoseFrame } from "./types";

declare global {
  interface ImportMeta {
    glob: (
      pattern: string,
      options: { eager: true; import: "default" },
    ) => Record<string, unknown>;
  }
}

/** 파일이 커서, 타입 검사가 내용을 읽지 않도록 import 문을 쓰지 않는다 */
const FILES = import.meta.glob("./__fixtures__/synthetic/*.json", {
  eager: true,
  import: "default",
});
const clipsOf = (exerciseId: ExerciseId) =>
  FILES[`./__fixtures__/synthetic/${exerciseId}.json`] as SyntheticClip[];
const lunge = clipsOf("lunge");

/**
 * 아직 틀리는 것들. 고치면 여기서 지운다. 새로 틀리는 것이 생기면 테스트가 실패한다.
 */
const KNOWN: Partial<Record<ExerciseId, Record<string, string>>> = {
  squat: {
    // 실제로 다리 길이의 18%만 넘은 경계 자세. 기준은 20%
    "knee_forward/womanA/90r": "놓침 knee_over_toe",
    // 45°에서 아주 얕게 앉으면 카메라 쪽 무릎이 20°도 굽지 않은 것으로 보인다
    "shallow/womanA/45l": "놓침 rep_counted, 놓침 knee_shallow",
    // 무릎 지적은 맞게 나오고, 깊이 부족이 하나 더 나온다
    "knee_forward_upright/manB/45r": "잘못 knee_shallow",
  },
  lunge: Object.fromEntries([
    // 상체를 많이 숙이면 앞다리 관절점이 밀린다. 상체 지적은 맞게 나오고 하나가 더 나온다
    ["bent/womanB/75r", "잘못 knee_over_toe"],
    ["bent_severe/manB/75r", "잘못 knee_over_toe"],
    ["bent_severe/womanA/60l", "잘못 knee_shallow"],
    // 골반이 5cm쯤만 내려가 서 있는 자세와 구분하지 못한다
    ...[
      "shallow/womanA/75r",
      "shallow/womanA/45l",
      "shallow/manA/90r",
      "shallow/manA/60l",
      "shallow/womanB/45r",
      "shallow/womanB/75l",
      "shallow/manB/60r",
      "shallow/manB/90l",
      // 내디딘 뒤 얕게 버티면 다리를 벌리고 선 시작 자세로 본다
      "shallow_step/womanA/60r",
      "shallow_step/manA/45l",
      "shallow_half/womanA/45l",
      "shallow_half/manB/90l",
    ].map((id) => [id, "놓침 rep_counted, 놓침 knee_shallow"]),
  ]) as Record<string, string>,
  pushup: {
    // 어깨가 10%도 내려가지 않아, 골반만 들썩이는 동작과 구분하지 못한다
    "shallow/womanA/60l": "놓침 rep_counted, 놓침 elbow_shallow",
    "shallow/womanB/90l": "놓침 rep_counted, 놓침 elbow_shallow",
  },
  "mountain-climber": {
    // 먼 쪽 다리는 앞다리에 가려, 무릎을 조금 당기면 움직인 것이 거의 보이지 않는다
    "shallow/manA/45r": "놓침 rep_counted, 놓침 knee_shallow",
    "shallow/manB/75r": "놓침 rep_counted, 놓침 knee_shallow",
    "shallow_half/womanA/75r": "놓침 rep_counted, 놓침 knee_shallow",
    "shallow_half/womanB/45r": "놓침 rep_counted, 놓침 knee_shallow",
    // 45°에서는 당긴 정도가 실제보다 크게 보인다
    "shallow/manB/45l": "놓침 knee_shallow",
    "shallow_half/womanA/45l": "놓침 knee_shallow",
  },
  burpee: {
    // 45°에서 반쯤 뻗은 다리가 더 펴진 것으로 보인다
    "half_kick/manB/45l": "놓침 no_plank",
  },
  "neck-shoulder": {
    // 17°만 기울이면 가만히 서 있을 때의 흔들림과 구분되지 않는다
    "shallow/womanA/0l": "놓침 rep_counted, 놓침 neck_shallow",
    "shallow/manA/5r": "놓침 rep_counted, 놓침 neck_shallow",
    "shallow/manA/10l": "놓침 rep_counted, 놓침 neck_shallow",
    "shallow/manB/10r": "놓침 rep_counted, 놓침 neck_shallow",
  },
};

describe.each(Object.keys(EXERCISES) as ExerciseId[])(
  "가상 촬영본: %s",
  (exerciseId) => {
    const clips = clipsOf(exerciseId);
    const results = clips.map((clip) => scoreClip(exerciseId, clip));

    it.each(["tune", "check"] as const)("%s: 정답과 판정이 같다", (split) => {
      const inSplit = results.filter((r) => r.split === split);
      const mistakes = Object.fromEntries(
        inSplit
          .filter((r) => r.missed.length + r.wrong.length > 0)
          .map((r) => [
            r.id,
            [
              ...r.missed.map((t) => `놓침 ${t}`),
              ...r.wrong.map((t) => `잘못 ${t}`),
            ].join(", "),
          ]),
      );
      const known = Object.fromEntries(
        Object.entries(KNOWN[exerciseId] ?? {}).filter(([id]) =>
          inSplit.some((r) => r.id === id),
        ),
      );
      expect(mistakes).toEqual(known);
    });

    it("정상, 모든 결함, 그 운동이 아닌 동작이 들어 있다", () => {
      const labels = new Set(clips.flatMap((c) => c.expected ?? ["other"]));
      expect([...labels].sort()).toEqual(
        [...EXERCISES[exerciseId].faults.map((f) => f.id), "other"].sort(),
      );
      expect(clips.some((c) => c.expected?.length === 0)).toBe(true);
    });
  },
);

describe("런지를 이어서 할 때", () => {
  const find = (id: string) => decodeClip(lunge.find((c) => c.id === id)!);
  /** 여러 촬영본을 시간 순서로 잇는다 */
  const join = (parts: PoseFrame[][]) => {
    let end = 0;
    return parts.flatMap((part) => {
      const shift = end - part[0]!.timestampMs;
      end += part.at(-1)!.timestampMs - part[0]!.timestampMs + 50;
      return part.map((f) => ({ ...f, timestampMs: f.timestampMs + shift }));
    });
  };
  /** 촬영본 앞뒤의 멈춘 부분 (`pose-lab`의 timeline) */
  const [LEAD, TAIL] = [16, 12];
  const count = (frames: PoseFrame[]) =>
    runPipeline(EXERCISES.lunge, frames, { baseline: 172, graceReps: 0 }).map(
      (e) => e.type,
    );

  it("똑바로 섰다가 다리를 벌리고, 쉬지 않고 3회 하면 3회로 센다", () => {
    const standing = find("good_step/womanA/75l").slice(0, LEAD);
    const good = find("good/womanA/75l");
    const moving = good.slice(LEAD, -TAIL);
    const frames = join([standing, good.slice(0, -TAIL), moving, moving]);
    expect(count(frames)).toEqual(
      Array.from({ length: 3 }, () => ["rep_counted", "good_rep"]).flat(),
    );
  });

  it("매번 내디뎠다가 돌아와도 센다", () => {
    const step = find("good_step/manA/90l");
    const other = find("good_step/womanA/75l");
    expect(count(join([step, other, step]))).toEqual(
      Array.from({ length: 3 }, () => ["rep_counted", "good_rep"]).flat(),
    );
  });

  it.each([1, 2, 3, 4])(
    "다리를 벌리고 %i번 멈출 만큼 서 있다가 돌아오면 세지 않는다",
    (holds) => {
      const stances = lunge.filter((c) =>
        /^(good|good_short|good_long|shallow)\//.test(c.id),
      );
      const counted = stances.filter(({ id }) => {
        const body = id.split("/")[1]!;
        const step = lunge.find((c) => c.id.startsWith(`good_step/${body}/`))!;
        const standing = decodeClip(step).slice(0, LEAD);
        const stance = find(id).slice(0, LEAD);
        const held = Array.from({ length: holds }, () => stance);
        return count(join([standing, ...held, standing])).length > 0;
      });
      expect(counted.map((c) => c.id)).toEqual([]);
    },
  );
});
