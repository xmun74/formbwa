/**
 * 바닥을 짚거나 버티는 운동의 판정. 서서 하는 운동(`rep-counter.ts`)과 달리 시작 자세를
 * 재지 않는다. 엎드리면 몸의 방향이 정해져 있어 바닥과 몸 사이의 각도로 바로 판정할 수 있다.
 *
 * 세 가지로 센다.
 *  - cycle: 어떤 값이 시작 범위를 벗어났다가 돌아오면 1회 (푸시업의 팔꿈치 각도)
 *  - 한쪽씩 세는 cycle: 왼쪽과 오른쪽을 따로 센다 (마운틴클라이머의 무릎 당기기)
 *  - hold: 자세를 지키는 1초마다 1 (플랭크)
 */
import { angleABC } from "./angle";
import type { TrackedExercise } from "./exercise";
import { median, readBody } from "./posture";
import { LM, type PoseFrame, type RepMetric, type Side } from "./types";

const POINTS = {
  ear: [LM.LEFT_EAR, LM.RIGHT_EAR],
  shoulder: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER],
  elbow: [LM.LEFT_ELBOW, LM.RIGHT_ELBOW],
  wrist: [LM.LEFT_WRIST, LM.RIGHT_WRIST],
  hip: [LM.LEFT_HIP, LM.RIGHT_HIP],
  knee: [LM.LEFT_KNEE, LM.RIGHT_KNEE],
  ankle: [LM.LEFT_ANKLE, LM.RIGHT_ANKLE],
} as const;
export type TrackPoint = keyof typeof POINTS;

/** 한 프레임에서 재는 값. 한쪽 관절이면 잘 보이는 쪽, 몸통이면 좌우의 가운데로 잰다 */
export type Measure =
  /** 세 관절이 이루는 각(도). 다 펴면 180 */
  | {
      kind: "angle";
      joints: readonly [TrackPoint, TrackPoint, TrackPoint];
      /** 잘 보이는 쪽 대신 좌우 중 더 펴진 쪽을 잰다 */
      wider?: boolean;
    }
  /** 가운데 관절이 양 끝을 이은 선에서 꺾인 각(도). 위로 솟으면 양수, 아래로 처지면 음수 */
  | { kind: "bend"; joints: readonly [TrackPoint, TrackPoint, TrackPoint] }
  /** from→to가 똑바로 위에서 기운 각(도). 서 있는 몸통은 0, 엎드리면 90 */
  | { kind: "tilt"; from: TrackPoint; to: TrackPoint }
  /** from보다 to가 높은 만큼 (몸통 길이 대비) */
  | { kind: "rise"; from: TrackPoint; to: TrackPoint }
  /** from보다 to가 높은 만큼 (화면 높이 대비). 카메라 거리에 따라 달라져 `relative`와 함께 쓴다 */
  | { kind: "height"; from: TrackPoint; to: TrackPoint }
  /**
   * 고개가 옆으로 기운 각(도). 정면에서 잰다. 두 귀를 이은 선과 목의 기울기는 저마다 실제보다
   * 작게, 다른 때에 틀리게 나와 평균을 쓴다
   */
  | { kind: "headTilt" };

/** 값이 이 범위 안에 있는가 */
export interface Range {
  value: Measure;
  above?: number;
  below?: number;
}

interface CycleRule {
  kind: "cycle";
  signal: Measure;
  /**
   * 신호를 시작 자세의 값에 대한 비율로 본다. 팔 길이처럼 사람마다 다른 값에 쓴다.
   * 시작 자세의 값은 최근 몇 초 동안 가장 크게(작게) 나온 값이다.
   */
  relative?: boolean;
  /** 왼쪽과 오른쪽을 따로 센다 */
  perSide?: boolean;
  /** 시작 자세의 범위. 벗어나면 시작, 돌아오면 끝 */
  rest: { above: number } | { below: number };
  /** 이 값까지 가야 1회로 본다. 얕은 회도 교정할 수 있게 목표보다 느슨하게 잡는다 */
  reach: number;
  /** 회의 대부분(80%)에서 지켜야 하는 자세 */
  during?: readonly Range[];
  /** 한 번은 지나가야 하는 자세 */
  through?: readonly Range[];
  /** 이보다 짧으면 관절점이 튄 것이다 (ms) */
  minDurationMs: number;
}

interface HoldRule {
  kind: "hold";
  /** 이 자세를 지키는 동안만 시간이 간다 */
  during: readonly Range[];
}

export type TrackRule = CycleRule | HoldRule;

/** 결함을 볼 자세 값과, 한 회에서 어느 순간의 값을 쓸지 */
export type TrackedPosture = SignalPosture | MeasuredPosture;

/** 신호가 끝까지 간 정도 */
interface SignalPosture {
  kind: "signal";
}

type MeasuredPosture = Measure & {
  /**
   * peak은 신호가 끝까지 간 순간, highest와 lowest는 그 회의 가장 큰/작은 값(튄 값을 빼고),
   * middle은 중앙값
   */
  at: "peak" | "highest" | "lowest" | "middle";
  /** 이 자세인 순간만 본다 */
  when?: Range;
};

const MIN_VISIBILITY = 0.5;
/** 정면에 가까우면 앞뒤 길이를 되돌리는 배율이 너무 커진다 */
const MIN_YAW = 40;
/** 몸의 방향은 최근 프레임들의 중앙값을 쓴다 */
const YAW_FRAMES = 20;
/** 회의 대부분으로 보는 비율 */
const MOSTLY = 0.8;
/** 버티다가 자세가 잠깐 흔들려도 봐주는 시간 (ms) */
const HOLD_GAP_MS = 400;
/** 프레임 사이가 이보다 벌어지면 그동안은 버틴 시간으로 치지 않는다 (ms) */
const MAX_FRAME_MS = 500;
const HOLD_UNIT_MS = 1000;
/** 시작 자세의 값을 찾아보는 시간 (ms) */
const REST_WINDOW_MS = 8000;

const toDeg = (rad: number) => (rad * 180) / Math.PI;

interface Pt {
  x: number;
  y: number;
}

/** 한 프레임의 관절. 비스듬히 찍혀 짧아진 앞뒤 길이를 되돌린 값 */
class BodyView {
  constructor(
    private readonly frame: PoseFrame,
    private readonly forwardScale: number,
    readonly near: Side,
  ) {}

  private at(point: TrackPoint, side: Side): Pt {
    const p = this.frame.landmarks[POINTS[point][side === "left" ? 0 : 1]]!;
    return {
      x: p.x * (this.frame.aspectRatio ?? 1) * this.forwardScale,
      y: p.y,
    };
  }

  private middle(point: TrackPoint): Pt {
    const [l, r] = [this.at(point, "left"), this.at(point, "right")];
    return { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 };
  }

  measure(m: Measure, side: Side = this.near): number {
    switch (m.kind) {
      case "angle": {
        const angle = (s: Side) => {
          const [a, b, c] = m.joints.map((j) => this.at(j, s)) as [Pt, Pt, Pt];
          return angleABC(a, b, c);
        };
        return m.wider ? Math.max(angle("left"), angle("right")) : angle(side);
      }
      case "bend": {
        const [a, b, c] = m.joints.map((j) => this.middle(j)) as [Pt, Pt, Pt];
        const along = c.x === a.x ? 0.5 : (b.x - a.x) / (c.x - a.x);
        const line = a.y + (c.y - a.y) * along;
        return (180 - angleABC(a, b, c)) * (b.y < line ? 1 : -1);
      }
      case "tilt": {
        const [a, b] = [this.middle(m.from), this.middle(m.to)];
        return toDeg(Math.atan2(Math.abs(b.x - a.x), a.y - b.y));
      }
      case "rise": {
        const [hip, shoulder] = [this.middle("hip"), this.middle("shoulder")];
        const trunk = Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y);
        return (this.middle(m.from).y - this.middle(m.to).y) / (trunk || 1);
      }
      case "height":
        return this.middle(m.from).y - this.middle(m.to).y;
      case "headTilt": {
        const [l, r] = [this.at("ear", "left"), this.at("ear", "right")];
        const ears = toDeg(Math.atan2(l.y - r.y, Math.abs(l.x - r.x)));
        const neck = this.measure({
          kind: "tilt",
          from: "shoulder",
          to: "ear",
        });
        return (Math.abs(ears) + neck) / 2;
      }
    }
  }

  holds({ value, above = -Infinity, below = Infinity }: Range): boolean {
    const v = this.measure(value);
    return v > above && v < below;
  }
}

/** 프레임 → 몸. 어깨부터 발목까지 잘 보이는 쪽이 없으면 null */
export class Viewer {
  private yaws: number[] = [];

  constructor(private readonly view: "side" | "front") {}

  read(frame: PoseFrame): BodyView | null {
    const lm = frame.landmarks;
    const seen = (side: Side, points: readonly TrackPoint[]) =>
      points.map(
        (p) => lm[POINTS[p][side === "left" ? 0 : 1]]?.visibility ?? 0,
      );
    const trunk = ["shoulder", "hip", "knee"] as const;
    const clarity = (side: Side) =>
      seen(side, [...trunk, "elbow", "wrist", "ankle"]).reduce(
        (sum, v) => sum + v,
        0,
      );
    const near = clarity("left") >= clarity("right") ? "left" : "right";
    if (seen(near, trunk).some((v) => v < MIN_VISIBILITY)) return null;
    if (this.view === "front") return new BodyView(frame, 1, near);

    this.yaws.push(readBody(frame).yaw);
    if (this.yaws.length > YAW_FRAMES) this.yaws.shift();
    const yaw = Math.max(MIN_YAW, median(this.yaws));
    return new BodyView(frame, 1 / Math.sin((yaw * Math.PI) / 180), near);
  }
}

interface Seen {
  body: BodyView;
  signal: number;
  timestampMs: number;
}

/** 신호 하나가 시작 범위를 벗어났다가 돌아오는 것을 센다 */
class CycleCounter {
  private frames: Seen[] = [];
  /** 튄 값을 지울 최근 신호 */
  private recent: number[] = [];
  private lastRest: Seen | null = null;
  /** 시작 자세의 값을 찾을 최근 신호 */
  private window: { value: number; timestampMs: number }[] = [];
  private lastRep: Seen[] = [];
  /** 신호가 커지는 쪽으로 움직이면 1, 작아지면 -1 */
  private readonly direction: 1 | -1;

  constructor(
    private readonly rule: CycleRule,
    private readonly side?: Side,
  ) {
    this.direction = "above" in rule.rest ? -1 : 1;
  }

  update(body: BodyView, timestampMs: number): Seen[] | null {
    this.recent.push(this.read(body, timestampMs));
    if (this.recent.length > 3) this.recent.shift();
    const signal = median(this.recent);
    const seen = { body, signal, timestampMs };
    const { rest } = this.rule;
    const resting = "above" in rest ? signal > rest.above : signal < rest.below;
    if (!resting) {
      if (this.frames.length === 0 && this.lastRest) {
        this.frames.push(this.lastRest);
      }
      this.frames.push(seen);
      return null;
    }
    this.lastRest = seen;
    if (this.frames.length === 0) return null;
    const rep = [...this.frames.splice(0), seen];
    if (!this.isRep(rep)) return null;
    this.lastRep = rep;
    return rep;
  }

  /**
   * 반대쪽이 같은 때에 더 크게 움직였는가. 가려진 쪽 관절은 움직이는 쪽을 따라 튀기도 한다.
   */
  outdone(rep: Seen[], other: CycleCounter): boolean {
    const [start, end] = [rep[0]!.timestampMs, rep.at(-1)!.timestampMs];
    return [other.frames, other.lastRep].some((theirs) => {
      if (theirs.length === 0) return false;
      const overlap =
        Math.min(end, theirs.at(-1)!.timestampMs) -
        Math.max(start, theirs[0]!.timestampMs);
      const [mine, deepest] = [this.peakOf(rep), other.peakOf(theirs)];
      return (
        overlap > (end - start) / 2 &&
        (deepest.signal - mine.signal) * this.direction > 0
      );
    });
  }

  private read(body: BodyView, timestampMs: number): number {
    const { signal, relative, during = [] } = this.rule;
    const value = body.measure(signal, this.side);
    if (!relative) return value;
    if (during.every((r) => body.holds(r))) {
      this.window.push({ value, timestampMs });
    }
    while (
      this.window.length > 0 &&
      timestampMs - this.window[0]!.timestampMs > REST_WINDOW_MS
    ) {
      this.window.shift();
    }
    if (this.window.length === 0) return 1;
    const rest = quantile(
      this.window.map((w) => w.value),
      this.direction < 0 ? 0.9 : 0.1,
    );
    return value / rest;
  }

  /** 끝까지 간 순간 */
  peakOf(rep: Seen[]): Seen {
    return rep.reduce((a, b) =>
      (b.signal - a.signal) * this.direction > 0 ? b : a,
    );
  }

  private isRep(rep: Seen[]): boolean {
    const { reach, during = [], through = [], minDurationMs } = this.rule;
    const lasted = rep.at(-1)!.timestampMs - rep[0]!.timestampMs;
    if (lasted < minDurationMs) return false;
    if ((this.peakOf(rep).signal - reach) * this.direction < 0) return false;
    return (
      during.every(
        (r) => rep.filter((f) => f.body.holds(r)).length >= rep.length * MOSTLY,
      ) && through.every((r) => rep.some((f) => f.body.holds(r)))
    );
  }

  /** 시작에서 끝까지 가는 구간의 가운데(20~80%)를 지나는 시간. 끝에서 멈춘 시간은 뺀다 */
  travelMs(rep: Seen[]): number {
    const [start, peak] = [rep[0]!.signal, this.peakOf(rep).signal];
    const crossed = (part: number) => {
      const level = start + (peak - start) * part;
      const i = rep.findIndex((f) => (f.signal - level) * this.direction >= 0);
      const [a, b] = [rep[Math.max(0, i - 1)]!, rep[i]!];
      const k =
        a.signal === b.signal ? 1 : (level - a.signal) / (b.signal - a.signal);
      return a.timestampMs + (b.timestampMs - a.timestampMs) * k;
    };
    return peak === start ? 0 : crossed(0.8) - crossed(0.2);
  }
}

/** 튄 값에 흔들리지 않게 양 끝 10%를 뺀 가장 큰(작은) 값 */
const quantile = (values: number[], q: number): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.round((sorted.length - 1) * q)]!;
};

/** 바닥 운동의 프레임을 받아 1회(또는 1초)가 끝날 때마다 측정값을 낸다 */
export class Tracker {
  private count = 0;
  private readonly viewer: Viewer;
  private readonly cycles: { counter: CycleCounter; side?: Side }[];
  /** 버티는 동안의 프레임 */
  private held: Seen[] = [];
  private heldMs = 0;
  private lastHeldMs: number | null = null;

  constructor(private readonly exercise: TrackedExercise) {
    this.viewer = new Viewer(exercise.setup.view);
    const { track } = exercise;
    this.cycles =
      track.kind === "hold"
        ? []
        : track.perSide
          ? (["left", "right"] as const).map((side) => ({
              counter: new CycleCounter(track, side),
              side,
            }))
          : [{ counter: new CycleCounter(track) }];
  }

  get repCount(): number {
    return this.count;
  }

  update(frame: PoseFrame): RepMetric | null {
    const body = this.viewer.read(frame);
    if (!body) return null;
    const { track } = this.exercise;
    if (track.kind === "hold") return this.hold(track, body, frame.timestampMs);
    for (const { counter, side } of this.cycles) {
      const rep = counter.update(body, frame.timestampMs);
      if (!rep) continue;
      if (
        this.cycles.some(
          (c) => c.side !== side && counter.outdone(rep, c.counter),
        )
      ) {
        continue;
      }
      const peak = counter.peakOf(rep);
      return {
        repIndex: ++this.count,
        posture: this.readPosture(rep, peak, side),
        descentMs: counter.travelMs(rep),
        ascentMs: rep.at(-1)!.timestampMs - peak.timestampMs,
        activeMs: rep.at(-1)!.timestampMs - rep[0]!.timestampMs,
      };
    }
    return null;
  }

  private hold(
    { during }: HoldRule,
    body: BodyView,
    timestampMs: number,
  ): RepMetric | null {
    const since = this.lastHeldMs === null ? 0 : timestampMs - this.lastHeldMs;
    if (!during.every((r) => body.holds(r))) {
      if (since > HOLD_GAP_MS) {
        this.lastHeldMs = null;
        this.held = [];
        this.heldMs = 0;
      }
      return null;
    }
    this.lastHeldMs = timestampMs;
    this.heldMs += since <= MAX_FRAME_MS ? since : 0;
    this.held.push({ body, signal: 0, timestampMs });
    if (this.heldMs < HOLD_UNIT_MS) return null;
    this.heldMs -= HOLD_UNIT_MS;
    const second = this.held.splice(0);
    return {
      repIndex: ++this.count,
      posture: this.readPosture(second, second.at(-1)!),
      descentMs: 0,
      ascentMs: 0,
    };
  }

  private readPosture(
    rep: Seen[],
    peak: Seen,
    side?: Side,
  ): Record<string, number> {
    return Object.fromEntries(
      Object.entries(this.exercise.posture).flatMap(([name, def]) => {
        if (def.kind === "signal") return [[name, peak.signal]];
        const { when } = def;
        const frames = when ? rep.filter((f) => f.body.holds(when)) : rep;
        if (frames.length === 0) return [];
        const values = frames.map((f) => f.body.measure(def, side));
        switch (def.at) {
          case "peak":
            return [[name, peak.body.measure(def, side)]];
          case "highest":
            return [[name, quantile(values, 0.9)]];
          case "lowest":
            return [[name, quantile(values, 0.1)]];
          case "middle":
            return [[name, median(values)]];
        }
      }),
    );
  }
}
