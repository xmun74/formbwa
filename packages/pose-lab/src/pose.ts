/**
 * 숫자로 적은 자세. 몸 크기와 무관하게 적고, 실제 관절 위치는 `skeleton.ts`가 계산한다.
 * 길이는 미터, 각도는 도. 앞은 몸이 향한 쪽이다.
 */

export interface FootPose {
  /** 서 있던 자리에서 앞으로 옮긴 거리 */
  forward: number;
  /** 바닥에서 들어 올린 높이 */
  lift: number;
  /** 앞꿈치를 바닥에 두고 뒤꿈치를 든 각도 */
  heel: number;
}

export type Arms = "front" | "down" | "chest" | "hips";

export interface BodyPose {
  /** 발목 가운데에서 잰 고관절 가운데의 위치 */
  hip: { forward: number; up: number };
  /** 상체가 앞으로 기운 각도 */
  trunk: number;
  left: FootPose;
  right: FootPose;
  /** 0은 `down`, 1은 `arms` 자세 */
  arms: { kind: Arms; amount: number };
}

export interface LegLengths {
  shin: number;
  thigh: number;
}

/** 스쿼트를 옆에서 본 각도 */
export interface SquatAngles {
  /** 정강이가 앞으로 기운 각도 */
  shin: number;
  /** 허벅지가 수평에서 올라간 각도. 0이면 바닥과 평행 */
  thigh: number;
  trunk: number;
  heel: number;
}

const rad = (deg: number) => (deg * Math.PI) / 180;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export const STANDING: SquatAngles = { shin: 3, thigh: 86, trunk: 2, heel: 0 };
export const PLANTED: FootPose = { forward: 0, lift: 0, heel: 0 };

/** 서기(k=0)와 가장 낮은 자세(k=1) 사이의 스쿼트 */
export function squatPose(
  bottom: SquatAngles,
  k: number,
  legs: LegLengths,
  arms: Arms = "front",
): BodyPose {
  const at = (key: keyof SquatAngles) => mix(STANDING[key], bottom[key], k);
  const [shin, thigh] = [rad(at("shin")), rad(at("thigh"))];
  const foot = { ...PLANTED, heel: at("heel") };
  return {
    hip: {
      forward: legs.shin * Math.sin(shin) - legs.thigh * Math.cos(thigh),
      up: legs.shin * Math.cos(shin) + legs.thigh * Math.sin(thigh),
    },
    trunk: at("trunk"),
    left: foot,
    right: foot,
    arms: { kind: arms, amount: Math.min(1, k * 2) },
  };
}

/** 가장 낮은 자세의 런지를 옆에서 본 모습. 왼발이 앞이다 */
export interface LungeShape {
  /** 두 발의 앞뒤 간격 (다리 길이 대비) */
  stride: number;
  /** 앞 정강이가 앞으로 기운 각도 */
  shin: number;
  /** 앞 허벅지가 수평에서 올라간 각도 */
  thigh: number;
  trunk: number;
}

/** 두 발 사이에서 골반이 놓이는 자리 */
function lungeBottom(shape: LungeShape, legs: LegLengths) {
  const [shin, thigh] = [rad(shape.shin), rad(shape.thigh)];
  const leg = legs.shin + legs.thigh;
  /** 앞발이 골반보다 앞에 놓인 거리 */
  const front = legs.thigh * Math.cos(thigh) - legs.shin * Math.sin(shin);
  return {
    leg,
    front,
    back: shape.stride * leg - front,
    up: legs.shin * Math.cos(shin) + legs.thigh * Math.sin(thigh),
  };
}

/** 두 발을 벌린 채 제자리에서 내려가는 런지 */
export function lungePose(
  shape: LungeShape,
  k: number,
  legs: LegLengths,
): BodyPose {
  const { leg, front, back, up } = lungeBottom(shape, legs);
  // 다리를 벌리고 서면 두 다리가 닿는 높이까지만 일어설 수 있다
  const reach = (away: number) => Math.sqrt((leg * 0.985) ** 2 - away ** 2);
  const top = Math.min(reach(front), reach(back) + leg * 0.06);
  return {
    hip: { forward: 0, up: mix(top, up, k) },
    trunk: mix(3, shape.trunk, k),
    left: { ...PLANTED, forward: front },
    right: { forward: -back, lift: 0, heel: mix(35, 58, k) },
    arms: { kind: "hips", amount: 1 },
  };
}

/** 서 있다가 한 발을 내디디며 내려가는 런지. 뒷발은 제자리에 있다 */
export function steppingLungePose(
  shape: LungeShape,
  k: number,
  legs: LegLengths,
): BodyPose {
  const { leg, front, back, up } = lungeBottom(shape, legs);
  // 내려가는 동작의 절반에서 앞발이 땅에 닿는다
  const step = Math.min(1, k * 2);
  return {
    hip: { forward: back * mix(step, 1, k), up: mix(leg * 0.995, up, k) },
    trunk: mix(2, shape.trunk, k),
    left: {
      forward: (front + back) * step,
      lift: leg * 0.1 * Math.sin(Math.PI * step),
      heel: 0,
    },
    right: { ...PLANTED, heel: 58 * step },
    arms: { kind: "hips", amount: 1 },
  };
}

/** 좌우를 바꾼 자세 */
export const mirrorPose = (pose: BodyPose): BodyPose => ({
  ...pose,
  left: pose.right,
  right: pose.left,
});
