/**
 * 숫자로 적은 자세. 몸 크기와 무관하게 적고, 실제 관절 위치는 `skeleton.ts`가 계산한다.
 * 길이는 미터, 각도는 도. 앞은 몸이 향한 쪽이다.
 */

export interface FootPose {
  /** 서 있던 자리에서 앞으로 옮긴 거리 */
  forward: number;
  /** 바닥에서 들어 올린 높이 */
  lift: number;
  /** 앞꿈치를 바닥에 두고 뒤꿈치를 든 각도. 90°를 넘으면 발등이 바닥을 향한다 */
  heel: number;
  /** 무릎이 굽는 방향. 0이면 앞(기본값), 90이면 아래 */
  knee?: number;
}

/** 바닥이나 머리처럼 정해진 곳에 둔 손목의 자리 */
export interface HandPose {
  forward: number;
  up: number;
  /** 어깨에서 바깥으로 벌린 거리 */
  out: number;
  /** 팔꿈치가 향하는 쪽 */
  elbow: { forward: number; up: number; out: number };
  /** 손바닥을 바닥에 붙이는 정도 (0~1) */
  flat: number;
}

export type Arms = "front" | "down" | "chest" | "hips" | "head";

export interface BodyPose {
  /** 발목 가운데에서 잰 고관절 가운데의 위치 */
  hip: { forward: number; up: number };
  /** 상체가 앞으로 기운 각도 */
  trunk: number;
  left: FootPose;
  right: FootPose;
  /** 0은 `down`, 1은 `arms` 자세 */
  arms: {
    kind: Arms;
    amount: number;
    /** 한쪽 팔만 움직인다 */
    only?: "left" | "right";
  };
  /**
   * 바닥을 짚는 자세. 골반과 손의 자리를 발이 아니라 서 있던 자리의 바닥에서 잰다.
   * 적지 않은 값은 서서 하는 자세와 같다.
   */
  floor?: {
    hands: { left: HandPose; right: HandPose };
    /** 고개를 앞으로 숙인 각도 (0이면 서서 정면을 볼 때와 같다) */
    head: number;
    /** 골반보다 가슴을 앞으로 더 굽힌 각도. 음수면 등을 젖힌다 */
    arch: number;
  };
  /** 고개를 왼쪽으로 기울인 각도 */
  headTilt?: number;
  /** 몸통을 왼쪽으로 기울인 각도 */
  trunkTilt?: number;
}

export interface LegLengths {
  shin: number;
  thigh: number;
}

/** 손을 짚는 자세를 계산하는 데 필요한 몸의 길이 */
export interface Proportions {
  /** 고관절에서 어깨까지 */
  trunk: number;
  upperArm: number;
  foreArm: number;
  /** 발목에서 앞꿈치까지의 앞뒤 거리와 높이 */
  foot: number;
  ankle: number;
}

export type BodyLengths = LegLengths & Proportions;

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
  arms: {
    ...pose.arms,
    ...(pose.arms.only && {
      only: pose.arms.only === "left" ? "right" : "left",
    }),
  },
  ...(pose.floor && {
    floor: {
      ...pose.floor,
      hands: { left: pose.floor.hands.right, right: pose.floor.hands.left },
    },
  }),
  ...(pose.headTilt && { headTilt: -pose.headTilt }),
  ...(pose.trunkTilt && { trunkTilt: -pose.trunkTilt }),
});
