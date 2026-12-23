/**
 * 반복 카운트 상태머신 (F1-1, TRD-FE §5.1). 어떤 각도로 셀지는 운동 설정이 정한다.
 * READY → DESCENDING → (최저점) → ASCENDING → 1회 완료(count++) → READY.
 * 각도의 히스테리시스로 한 회를 스스로 잡는다 (시범 영상과 무관 — §5.3).
 *
 * "BOTTOM"은 별도 상태가 아니라 DESCENDING 중 각도의 최저점으로 잡는다
 * (min을 추적하다 reboundDelta만큼 다시 늘면 최저점을 지난 것 → ASCENDING).
 */
import type { StandingExercise } from "./exercise";
import { passesMotionGuard } from "./motion-guard";
import { measurePosture, median, standingBody } from "./posture";
import type { Body, PoseFeatures, RepMetric } from "./types";

export type RepState = "ready" | "descending" | "ascending";

/** 서 있는 자세의 기준으로 기억할 프레임 수 (20fps에서 약 2초) */
const STANDING_FRAMES = 40;
/** 최저점과 각도 차이가 이 안인 프레임들의 중앙값으로 자세를 잰다 (한 프레임이 튀어도 안전) */
const BOTTOM_RANGE = 10;

/** 이만큼 오래, 이 범위 안에 머물면 멈춰 선 것으로 본다 */
const STILL_MS = 500;
const STILL_RANGE = 4;
/** 벌리고 선 자세를 찾은 뒤 이 안에 다시 똑바로 서면, 자세를 잡은 것이 아니라 얕은 1회였다 */
const STANCE_MIN_MS = 2000;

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
  /** 지금의 시작 자세. 다리를 벌리고 시작하면 캘리브레이션 때와 달라진다 */
  private baseline: number;
  /** 이미 다리를 벌리고 선 시작 자세를 찾았는가 */
  private inStance = false;
  /** 벌리고 선 자세로 보고 접어 둔 하강. 곧바로 일어서면 이어서 1회로 센다 */
  private held: {
    foundMs: number;
    baseline: number;
    bottom: number;
    tBottom: number;
    lead: Timed[];
    frames: Timed[];
  } | null = null;
  /** 올라오는 동안 가장 편 각도 */
  private peak = 0;
  /** 멈춰 섰는지 보는 최근 각도 */
  private recent: { angle: number; timestampMs: number }[] = [];

  /** @param calibrated 똑바로 선 자세에서 잰 기준값 (캘리브레이션 결과) */
  constructor(
    private readonly exercise: StandingExercise,
    private readonly calibrated: number,
  ) {
    this.baseline = calibrated;
  }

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

    const stance = this.findStance(f.angle, timestampMs);
    // 벌리고 선 뒤에 더 낮은 자세로 멈춘 것은 얕게 내려가 버틴 것이지 새 시작 자세가 아니다
    if (stance !== null && !(this.inStance && stance < this.baseline)) {
      const wasDescending = this.state === "descending";
      // 다리를 벌리고 섰을 뿐이면 아직 내려간 것이 아니다
      if (wasDescending) this.state = "ready";
      const { shallowDelta = Infinity } = this.exercise.rep;
      if (wasDescending && this.bottom <= this.calibrated - shallowDelta) {
        const { baseline, bottom, tBottom, frames } = this;
        const lead = this.lead.splice(0);
        this.held = {
          foundMs: timestampMs,
          baseline,
          bottom,
          tBottom,
          lead,
          frames,
        };
      }
      this.baseline = stance;
      this.inStance = this.isSplit(f.body);
    }
    this.resumeHeld(f, timestampMs);

    switch (this.state) {
      case "ready":
        if (f.angle < this.baseline - startDelta) {
          this.state = "descending";
          this.tBottom = timestampMs;
          this.bottom = f.angle;
          this.frames = [{ f, timestampMs }];
          this.held = null;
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
          this.peak = f.angle;
        }
        break;

      case "ascending": {
        this.peak = Math.max(this.peak, f.angle);
        if (f.angle < this.bottom) {
          // 잠깐 올라온 것처럼 보였을 뿐 아직 내려가는 중이다
          this.state = "descending";
          this.bottom = f.angle;
          this.tBottom = timestampMs;
          break;
        }
        const { minDurationMs = 0 } = this.exercise.rep.guard ?? {};
        const longEnough =
          timestampMs - this.frames[0]!.timestampMs >= minDurationMs;
        if (
          f.angle > this.baseline - returnDelta ||
          (longEnough && this.turnedBack(f.angle))
        ) {
          this.state = "ready";
          const lead = this.lead.splice(0);
          const rep = this.frames.map(({ f }) => f);
          // 벌리고 선 채 얕게 내려가면 무릎이 굽기 시작할 때 골반은 이미 꽤 내려와 있다
          const before =
            this.exercise.rep.stanceRange === undefined
              ? []
              : lead.map(({ f }) => f);
          if (
            !longEnough ||
            !passesMotionGuard(rep, before, this.exercise, this.baseline)
          ) {
            // 이어지는 회의 하강이 여기서 시작됐을 수 있다
            this.lead = [...lead, ...this.frames].slice(-STANDING_FRAMES);
            return null;
          }
          this.count += 1;
          return {
            repIndex: this.count,
            posture: this.measureBottom(rep, lead),
            descentMs: this.measureDescent([...lead, ...this.frames]),
            ascentMs: timestampMs - this.tBottom,
          };
        }
        break;
      }
    }

    return null;
  }

  /** 시작 자세로 볼 만한 자세로 멈춰 있으면 그 각도, 아니면 null */
  private findStance(angle: number, timestampMs: number): number | null {
    const { stanceRange } = this.exercise.rep;
    if (stanceRange === undefined) return null;
    this.recent.push({ angle, timestampMs });
    const from = timestampMs - STILL_MS;
    // 창을 꽉 채우는지 알 수 있게 창 밖의 프레임 하나를 남긴다
    while (this.recent[1] && this.recent[1].timestampMs <= from) {
      this.recent.shift();
    }
    if (this.recent[0]!.timestampMs > from) return null;
    const angles = this.recent.map((r) => r.angle);
    const still = Math.max(...angles) - Math.min(...angles) <= STILL_RANGE;
    const settled = median(angles);
    return still && settled >= this.calibrated - stanceRange ? settled : null;
  }

  /** 벌리고 선 자세인 줄 알았는데 곧바로 똑바로 일어서면, 접어 둔 하강을 되살린다 */
  private resumeHeld(f: PoseFeatures, timestampMs: number): void {
    if (!this.held || this.state !== "ready") return;
    const { foundMs, frames, ...rest } = this.held;
    // 접어 둔 때의 프레임은 이미 들어 있다
    if (timestampMs > foundMs) frames.push({ f, timestampMs });
    if (timestampMs - foundMs > STANCE_MIN_MS) {
      this.held = null;
    } else if (f.angle > rest.baseline - this.exercise.rep.returnDelta) {
      Object.assign(this, rest, { frames, state: "ascending", held: null });
      this.inStance = false;
    }
  }

  private isSplit({ points, stride }: Body): boolean {
    const { minStride = 0 } = this.exercise.rep.guard ?? {};
    return stride >= minStride * (points.ankle.y - points.hip.y);
  }

  /** 벌리고 선 자세까지만 올라왔다가 멈추지 않고 다음 회로 내려가는가 */
  private turnedBack(angle: number): boolean {
    const { stanceRange, startDelta, reboundDelta } = this.exercise.rep;
    if (stanceRange === undefined) return false;
    const turned =
      angle < this.peak - reboundDelta &&
      this.peak >= this.calibrated - stanceRange &&
      this.peak - this.bottom >= startDelta;
    if (turned) this.baseline = this.peak;
    return turned;
  }

  /**
   * 관절 각도의 최저점은 앉은 채 흔들리면 앞뒤로 튀므로, 골반 높이가 내려가는 구간의
   * 가운데만 잰다. 프레임 사이는 이어서 계산한다.
   */
  private measureDescent(frames: Timed[]): number {
    const heights = frames.map(({ f }) => f.body.points.hip.y);
    // 한 프레임만 튄 높이는 앞뒤와의 중앙값으로 지운다
    const path = frames.map(({ timestampMs }, i) => ({
      y: median(heights.slice(Math.max(0, i - 1), i + 2)),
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

  private measureBottom(
    rep: PoseFeatures[],
    lead: Timed[],
  ): Record<string, number> {
    const standing = standingBody(
      // 똑바로 선 모습을 본 적이 없으면 내려가기 직전(다리를 벌리고 시작한 런지)이나
      // 이 회의 마지막, 가장 편 자세(앉은 채 시작)로 대신한다
      this.standing.length > 0
        ? this.standing
        : [...lead.map(({ f }) => f), rep.at(-1)!].map((f) => f.body),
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
