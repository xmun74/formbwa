import { describe, expect, it } from "vitest";
import clips from "./__fixtures__/synthetic/squat.json";
import { scoreClip } from "./score";
import type { SyntheticClip } from "./synthetic";

const all = clips as SyntheticClip[];
const results = all.map(scoreClip);

/**
 * 아직 틀리는 것들. 고치면 여기서 지운다. 새로 틀리는 것이 생기면 테스트가 실패한다.
 */
const KNOWN: Record<string, string> = {
  // 실제로 다리 길이의 18%만 넘은 경계 자세. 기준은 20%
  "knee_forward/womanA/90r": "놓침 knee_over_toe",
  // 45°에서 아주 얕게 앉으면 카메라 쪽 무릎이 20°도 굽지 않은 것으로 보인다
  "shallow/womanA/45l": "놓침 rep_counted, 놓침 knee_shallow",
  // 무릎 지적은 맞게 나오고, 깊이 부족이 하나 더 나온다
  "knee_forward_upright/manB/45r": "잘못 knee_shallow",
};

describe("가상 촬영본", () => {
  it.each(["tune", "check"] as const)("%s: 정답과 판정이 같다", (split) => {
    const mistakes = Object.fromEntries(
      results
        .filter((r) => r.split === split)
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
      Object.entries(KNOWN).filter(([id]) =>
        results.some((r) => r.id === id && r.split === split),
      ),
    );
    expect(mistakes).toEqual(known);
  });

  it("정상, 실패, 스쿼트가 아닌 동작이 모두 들어 있다", () => {
    const labels = new Set(all.flatMap((c) => c.expected ?? ["not_squat"]));
    expect([...labels].sort()).toEqual([
      "back_bent",
      "knee_over_toe",
      "knee_shallow",
      "not_squat",
      "tempo_too_fast",
    ]);
    expect(all.some((c) => c.expected?.length === 0)).toBe(true);
  });
});
