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

export type Arms = "front" | "down" | "chest";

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
