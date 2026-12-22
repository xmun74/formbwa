/**
 * 반복 카운트 상태머신 (F1-1, TRD-FE §5.1). 어떤 각도로 셀지는 운동 설정이 정한다.
 * READY → DESCENDING → (최저점) → ASCENDING → 1회 완료(count++) → READY.
 * 각도의 히스테리시스로 한 회를 스스로 잡는다 (시범 영상과 무관 — §5.3).
 *
 * "BOTTOM"은 별도 상태가 아니라 DESCENDING 중 각도의 최저점으로 잡는다
 * (min을 추적하다 reboundDelta만큼 다시 늘면 최저점을 지난 것 → ASCENDING).
 */
import type { ExerciseConfig } from "./exercise";
import { passesMotionGuard } from "./motion-guard";
import { measurePosture, median, standingBody } from "./posture";
import type { Body, PoseFeatures, RepMetric } from "./types";

export type RepState = "ready" | "descending" | "ascending";

/** 서 있는 자세의 기준으로 기억할 프레임 수 (20fps에서 약 2초) */
const STANDING_FRAMES = 40;
/** 최저점과 각도 차이가 이 안인 프레임들의 중앙값으로 자세를 잰다 (한 프레임이 튀어도 안전) */
const BOTTOM_RANGE = 10;

interface Timed {
  f: PoseFeatures;
  timestampMs: number;
}

export class RepCounter {
  private state: RepState = "ready";
  private count = 0;

  // 진행 중인 회의 누적치
  private bottom = Infinity;
  private tBottom = 0;
  private frames: Timed[] = [];
  /** 내려가기 전의 최근 프레임. 각도가 충분히 굽기 전부터 이미 내려가고 있다 */
  private lead: Timed[] = [];
  private standing: Body[] = [];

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
   * 한 프레임 투입. 이 프레임에서 1회가 완료되면 RepMetric을, 아니면 null을 반환.
   * 각도가 줄었다 돌아왔어도 그 운동의 동작이 아니었으면 세지 않는다.
   */
  update(f: PoseFeatures, timestampMs: number): RepMetric | null {
    const { startDelta, reboundDelta, returnDelta } = this.exercise.rep;
    if (this.state !== "ready") this.frames.push({ f, timestampMs });

    switch (this.state) {
      case "ready":
        if (f.angle < this.baseline - startDelta) {
          this.state = "descending";
          this.tBottom = timestampMs;
          this.bottom = f.angle;
          this.frames = [{ f, timestampMs }];
        } else if (f.angle > this.baseline - reboundDelta) {
          this.standing.push(f.body);
          if (this.standing.length > STANDING_FRAMES) this.standing.shift();
        }
        if (this.state === "ready") {
          this.lead.push({ f, timestampMs });
          if (this.lead.length > STANDING_FRAMES) this.lead.shift();
        }
        break;

      case "descending":
        if (f.angle <= this.bottom) {
          this.bottom = f.angle;
          this.tBottom = timestampMs;
        } else if (f.angle > this.bottom + reboundDelta) {
          this.state = "ascending";
        }
        break;

      case "ascending":
        if (f.angle > this.baseline - returnDelta) {
          this.state = "ready";
          const lead = this.lead.splice(0);
          const rep = this.frames.map(({ f }) => f);
          if (!passesMotionGuard(rep, this.exercise, this.baseline)) {
            return null;
          }
          this.count += 1;
          return {
            repIndex: this.count,
            posture: this.measureBottom(rep),
            descentMs: this.measureDescent([...lead, ...this.frames]),
            ascentMs: timestampMs - this.tBottom,
          };
        }
        break;
    }

    return null;
  }

  /**
   * 관절 각도의 최저점은 앉은 채 흔들리면 앞뒤로 튀므로, 골반 높이가 내려가는 구간의
   * 가운데만 잰다. 프레임 사이는 이어서 계산한다.
   */
  private measureDescent(frames: Timed[]): number {
    const path = frames.map(({ f, timestampMs }) => ({
      y: f.body.points.hip.y,
      timestampMs,
    }));
    const lowest = path.reduce((a, b) => (b.y > a.y ? b : a));
    const down = path.slice(0, path.indexOf(lowest) + 1);
    const top = Math.min(...down.map((p) => p.y));
    // 거꾸로 올라가며 찾는다 (서 있는 동안 흔들린 프레임에 속지 않게)
    const reach = (ratio: number) => {
      const y = top + (lowest.y - top) * ratio;
      const i = down.map((p) => p.y <= y).lastIndexOf(true);
      const [a, b] = [down[i], down[i + 1]];
      if (!a || !b) return NaN;
      const passed = (y - a.y) / (b.y - a.y);
      return a.timestampMs + (b.timestampMs - a.timestampMs) * passed;
    };
    const ms = reach(0.8) - reach(0.2);
    return Number.isFinite(ms) ? ms : 0;
  }

  private measureBottom(rep: PoseFeatures[]): Record<string, number> {
    const standing = standingBody(
      // 서 있는 모습을 본 적이 없으면(앉은 채 시작) 이 회의 마지막, 가장 편 자세로 대신한다
      this.standing.length > 0 ? this.standing : [rep.at(-1)!.body],
    );
    const low = rep.filter((f) => f.angle <= this.bottom + BOTTOM_RANGE);
    return Object.fromEntries(
      Object.entries(this.exercise.posture).map(([name, def]) => [
        name,
        median(low.map((f) => measurePosture(def, f.body, standing))),
      ]),
    );
  }
}
