/**
 * 바닥을 짚는 자세 계산. 옆에서 본 그림에서 발, 손, 골반이 놓일 자리를 몸의 길이로 구한다.
 * 원점은 서 있을 때의 발목 바로 아래 바닥이고, 앞은 머리 쪽이다.
 */
import type { BodyLengths, BodyPose, FootPose, HandPose } from "./pose";

const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

interface Point {
  forward: number;
  up: number;
}

/** 바닥을 짚은 손목과 팔꿈치의 높이 (다리 길이 대비) */
const PALM = 0.05;
const ELBOW = 0.05;
const legOf = (b: BodyLengths) => b.shin + b.thigh;

/** 뒤꿈치를 든 발의 발목이 앞꿈치에서 얼마나 떨어지는가 */
function ankleFromBall(heel: number, { ankle, foot }: BodyLengths): Point {
  const h = rad(heel);
  return {
    forward: ankle * Math.sin(h) - foot * Math.cos(h),
    up: ankle * Math.cos(h) + foot * Math.sin(h),
  };
}

/** 발목이 `at`에 오도록 발을 놓는다 */
function footAt(
  at: Point,
  heel: number,
  body: BodyLengths,
  knee?: number,
): FootPose {
  const ankle = ankleFromBall(heel, body);
  return {
    forward: at.forward - ankle.forward - body.foot,
    lift: at.up - ankle.up,
    heel,
    ...(knee !== undefined && { knee }),
  };
}

export interface PlankShape {
  /** 손바닥으로 짚는가, 팔뚝으로 버티는가 */
  support: "palms" | "forearms";
  /** 팔꿈치 각도. 다 펴면 180. 팔뚝으로 버틸 때는 쓰지 않는다 */
  elbow: number;
  /** 골반이 어깨와 발목을 이은 선에서 꺾인 각도. 양수면 솟고 음수면 처진다 */
  hips: number;
  /** 고개를 몸통보다 숙인 각도 */
  neck?: number;
}

/** 어깨에서 발목까지 뻗어 바닥과 나란한 자세 */
export function plankPose(shape: PlankShape, body: BodyLengths): BodyPose {
  const leg = legOf(body);
  const heel = 80;
  const ball = ankleFromBall(heel, body);
  const ankle = { forward: body.foot + ball.forward, up: ball.up };

  // 어깨는 짚은 곳 바로 위에 둔다. 팔을 굽히면 조금 앞으로 나간다
  const palms = shape.support === "palms";
  const { upperArm: u, foreArm: f } = body;
  const reach = Math.sqrt(
    u * u + f * f - 2 * u * f * Math.cos(rad(shape.elbow)),
  );
  const ahead = palms ? 0.12 * f * (1 - Math.cos(rad(180 - shape.elbow))) : 0;
  const shoulderUp = palms
    ? PALM * leg + Math.sqrt(reach * reach - ahead * ahead)
    : ELBOW * leg + u;

  // 발목, 골반, 어깨가 이루는 삼각형
  const legs = leg * 0.998;
  const bend = rad(180 - Math.abs(shape.hips));
  const span = Math.sqrt(
    legs ** 2 + body.trunk ** 2 - 2 * legs * body.trunk * Math.cos(bend),
  );
  const rise = shoulderUp - ankle.up;
  const line = Math.asin(Math.max(-1, Math.min(1, rise / span)));
  const atAnkle = Math.asin((body.trunk * Math.sin(bend)) / span);
  const legAngle = line + Math.sign(shape.hips) * atAnkle;
  const hip = {
    forward: ankle.forward + legs * Math.cos(legAngle),
    up: ankle.up + legs * Math.sin(legAngle),
  };
  const shoulder = {
    forward: ankle.forward + span * Math.cos(line),
    up: shoulderUp,
  };
  const trunk = deg(
    Math.atan2(shoulder.forward - hip.forward, shoulder.up - hip.up),
  );

  const hand: HandPose = palms
    ? {
        forward: shoulder.forward - ahead,
        up: PALM * leg,
        out: 0.05 * leg,
        elbow: { forward: -1, up: 0.1, out: 0.7 },
        flat: 1,
      }
    : {
        forward: shoulder.forward + f,
        up: ELBOW * leg,
        out: 0,
        elbow: { forward: -0.2, up: -1, out: 0.1 },
        flat: 1,
      };
  const foot: FootPose = { forward: 0, lift: 0, heel, knee: 80 };
  return {
    hip,
    trunk,
    left: foot,
    right: foot,
    arms: { kind: "down", amount: 0 },
    floor: {
      hands: { left: hand, right: hand },
      head: trunk - 45 + (shape.neck ?? 0),
      arch: 0,
    },
  };
}

/** 플랭크에서 왼쪽 무릎을 가슴으로 당긴 자세. tuck은 허벅지가 몸통 쪽으로 접힌 각도 */
export function kneeDrivePose(
  shape: PlankShape,
  tuck: number,
  body: BodyLengths,
): BodyPose {
  const pose = plankPose(shape, body);
  const straight = {
    forward: pose.left.forward,
    lift: pose.left.lift,
  };
  if (tuck <= 0) return pose;
  // 뒤로 뻗은 다리의 방향에서 아래를 지나 앞으로 돌린다
  const back = Math.atan2(
    ankleFromBall(80, body).up - pose.hip.up,
    body.foot + ankleFromBall(80, body).forward - pose.hip.forward,
  );
  const thigh = back + rad(tuck);
  // 무릎은 허벅지보다 조금 더 접힌다
  const shin = thigh - rad(Math.min(125, tuck * 1.15));
  const at = {
    forward:
      pose.hip.forward +
      body.thigh * Math.cos(thigh) +
      body.shin * Math.cos(shin),
    up: pose.hip.up + body.thigh * Math.sin(thigh) + body.shin * Math.sin(shin),
  };
  const foot = footAt(at, 80, body, 10);
  return {
    ...pose,
    left: { ...foot, lift: Math.max(foot.lift, straight.lift) },
  };
}

export interface AllFoursShape {
  /** 등을 둥글게 만 각도. 음수면 젖힌다 */
  arch: number;
  /** 고개를 숙인 각도. 0이면 등과 나란하다 */
  neck: number;
  /** 골반이 무릎보다 뒤로 간 각도 */
  back?: number;
  /** 팔꿈치 각도 */
  elbow?: number;
}

/** 두 손과 두 무릎을 바닥에 댄 자세 */
export function allFoursPose(
  shape: AllFoursShape,
  body: BodyLengths,
): BodyPose {
  const leg = legOf(body);
  const { arch, neck, back = 0, elbow = 176 } = shape;
  const { upperArm: u, foreArm: f, trunk } = body;
  const knee = { forward: 0, up: 0.08 * leg };
  const hip = {
    forward: knee.forward - body.thigh * Math.sin(rad(back)),
    up: knee.up + body.thigh * Math.cos(rad(back)),
  };
  const reach = Math.sqrt(u * u + f * f - 2 * u * f * Math.cos(rad(elbow)));
  const shoulderUp = PALM * leg + reach;
  // 등을 굽히면 골반과 어깨 사이가 짧아진다
  const span = trunk * Math.cos(rad(arch) / 2);
  const line = Math.asin(
    Math.max(-1, Math.min(1, (shoulderUp - hip.up) / span)),
  );
  const shoulderForward = hip.forward + span * Math.cos(line);
  const middle = 90 - deg(line);
  const heel = 165;
  const foot = footAt(
    { forward: knee.forward - body.shin, up: 0.07 * leg },
    heel,
    body,
    40,
  );
  const hand: HandPose = {
    forward: shoulderForward,
    up: PALM * leg,
    out: 0,
    elbow: { forward: -1, up: 0, out: 0.5 },
    flat: 1,
  };
  return {
    hip,
    trunk: middle - arch / 2,
    left: foot,
    right: foot,
    arms: { kind: "down", amount: 0 },
    floor: {
      hands: { left: hand, right: hand },
      head: middle - 30 + neck,
      arch,
    },
  };
}

/** 바닥을 짚는 자세로 이어 갈 수 있게 적은 서 있는 자세 */
export function standPose(body: BodyLengths): BodyPose {
  const leg = legOf(body);
  const hip = { forward: 0, up: body.ankle + leg * 0.995 };
  const arm = (body.upperArm + body.foreArm) * 0.97;
  const hand: HandPose = {
    forward: 0.04 * leg,
    up: hip.up + body.trunk - arm,
    out: 0.08 * leg,
    elbow: { forward: -1, up: 0, out: 0.5 },
    flat: 0,
  };
  const foot: FootPose = { forward: 0, lift: 0, heel: 0, knee: 0 };
  return {
    hip,
    trunk: 2,
    left: foot,
    right: foot,
    arms: { kind: "down", amount: 0 },
    floor: { hands: { left: hand, right: hand }, head: 0, arch: 0 },
  };
}

/** 쪼그려 앉아 두 손으로 바닥을 짚은 자세 */
export function crouchPose(body: BodyLengths): BodyPose {
  const heel = 35;
  const ball = ankleFromBall(heel, body);
  const [shin, trunk] = [rad(38), rad(80)];
  const hip = {
    forward:
      body.foot + ball.forward + body.shin * Math.sin(shin) - body.thigh * 0.98,
    up: ball.up + body.shin * Math.cos(shin) + body.thigh * 0.05,
  };
  const hand: HandPose = {
    forward: hip.forward + body.trunk * Math.sin(trunk),
    up: PALM * legOf(body),
    out: 0.05 * legOf(body),
    elbow: { forward: -1, up: 0.1, out: 0.7 },
    flat: 1,
  };
  const foot: FootPose = { forward: 0, lift: 0, heel, knee: 0 };
  return {
    hip,
    trunk: 80,
    left: foot,
    right: foot,
    arms: { kind: "down", amount: 0 },
    floor: { hands: { left: hand, right: hand }, head: 35, arch: 0 },
  };
}

/** 두 자세 사이. 버피처럼 여러 자세를 이어 갈 때 쓴다 */
export function mixPose(a: BodyPose, b: BodyPose, k: number): BodyPose {
  const blend = <T>(from: T, to: T): T => {
    if (typeof from === "number") return mix(from, to as number, k) as T;
    if (typeof from !== "object" || from === null) return from;
    return Object.fromEntries(
      Object.entries(from).map(([key, value]) => [
        key,
        blend(value, (to as Record<string, unknown>)[key] ?? value),
      ]),
    ) as T;
  };
  return blend(a, b);
}

/** 자세 전체를 앞뒤로 옮긴다 */
export function shiftPose(pose: BodyPose, by: number): BodyPose {
  const foot = (f: FootPose) => ({ ...f, forward: f.forward + by });
  const hand = (h: HandPose) => ({ ...h, forward: h.forward + by });
  return {
    ...pose,
    hip: { ...pose.hip, forward: pose.hip.forward + by },
    left: foot(pose.left),
    right: foot(pose.right),
    ...(pose.floor && {
      floor: {
        ...pose.floor,
        hands: {
          left: hand(pose.floor.hands.left),
          right: hand(pose.floor.hands.right),
        },
      },
    }),
  };
}
