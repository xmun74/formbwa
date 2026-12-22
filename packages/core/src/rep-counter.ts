/**
 * 반복 카운트 상태머신 (F1-1, TRD-FE §5.1). 어떤 측정값으로 셀지는 운동 설정이 정한다.
 * READY → DESCENDING → (최저점) → ASCENDING → 1회 완료(count++) → READY.
 * 측정값의 히스테리시스로 한 회를 스스로 잡는다 (시범 영상과 무관 — §5.3).
 *
 * "BOTTOM"은 별도 상태가 아니라 DESCENDING 중 측정값의 최저점으로 잡는다
 * (min을 추적하다 reboundDelta만큼 다시 늘면 최저점을 지난 것 → ASCENDING).
 */
import type { ExerciseConfig } from "./exercise";
import { passesMotionGuard } from "./motion-guard";
import type { PoseFeatures, RepMetric } from "./types";

export type RepState = "ready" | "descending" | "ascending";

export class RepCounter {
  private state: RepState = "ready";
  private count = 0;

  // 진행 중인 회의 누적치
  private bottom = Infinity;
  private min: Record<string, number> = {};
  private max: Record<string, number> = {};
  private tStart = 0;
  private tBottom = 0;
  private frames: PoseFeatures[] = [];

  /** @param baseline 시작 자세에서 잰 기준값 (캘리브레이션 결과) */
  constructor(
    private readonly exercise: ExerciseConfig,
    private readonly baseline: number,
  ) {}

  get repCount(): number {
    return this.count;
  }

  get currentState(): RepState {
    return this.state;
  }

  /**
   * 한 프레임 측정값 투입. 이 프레임에서 1회가 완료되면 RepMetric을, 아니면 null을 반환.
   * 측정값이 줄었다 돌아왔어도 그 운동의 동작이 아니었으면 세지 않는다.
   */
  update(f: PoseFeatures, timestampMs: number): RepMetric | null {
    const { metric, startDelta, reboundDelta, returnDelta } = this.exercise.rep;
    const value = f.metrics[metric];
    if (value === undefined) return null;

    if (this.state !== "ready") this.accumulate(f);

    switch (this.state) {
      case "ready":
        if (value < this.baseline - startDelta) {
          this.state = "descending";
          this.tStart = timestampMs;
          this.tBottom = timestampMs;
          this.bottom = value;
          this.min = { ...f.metrics };
          this.max = { ...f.metrics };
          this.frames = [f];
        }
        break;

      case "descending":
        if (value <= this.bottom) {
          this.bottom = value;
          this.tBottom = timestampMs;
        } else if (value > this.bottom + reboundDelta) {
          this.state = "ascending";
        }
        break;

      case "ascending":
        if (value > this.baseline - returnDelta) {
          this.state = "ready";
          if (!passesMotionGuard(this.frames, this.exercise, this.baseline)) {
            return null;
          }
          this.count += 1;
          return {
            repIndex: this.count,
            // 세는 기준값은 올라오는 중의 흔들림을 빼고, 하강에서 잡은 최저점을 쓴다
            min: { ...this.min, [metric]: this.bottom },
            max: this.max,
            descentMs: this.tBottom - this.tStart,
            ascentMs: timestampMs - this.tBottom,
          };
        }
        break;
    }

    return null;
  }

  private accumulate(f: PoseFeatures): void {
    this.frames.push(f);
    for (const [name, value] of Object.entries(f.metrics)) {
      this.min[name] = Math.min(this.min[name] ?? value, value);
      this.max[name] = Math.max(this.max[name] ?? value, value);
    }
  }
}
