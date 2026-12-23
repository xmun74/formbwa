/**
 * 자세 → 관절 위치와 부위별 회전. 몸의 치수는 사람 모델의 기본 자세에서 읽는다.
 * 좌표는 미터이고 x는 몸의 왼쪽, y는 위, z는 앞이다.
 */
import { Matrix4, Quaternion, Vector3 } from "three";
import type {
  BodyLengths,
  BodyPose,
  FootPose,
  HandPose,
  LegLengths,
} from "./pose";

export type Side = "left" | "right";
export const SIDES: Side[] = ["left", "right"];

export interface SideJoints {
  shoulder: Vector3;
  elbow: Vector3;
  wrist: Vector3;
  hip: Vector3;
  knee: Vector3;
  ankle: Vector3;
  ball: Vector3;
  toe: Vector3;
}

export interface Joints {
  /** 허리가 숙여지는 축 — 양쪽 고관절의 가운데 */
  pelvis: Vector3;
  neck: Vector3;
  left: SideJoints;
  right: SideJoints;
}

export const SEGMENTS = [
  "trunk",
  "head",
  ...SIDES.flatMap((s) =>
    (["upperArm", "foreArm", "thigh", "shin", "foot", "toes"] as const).map(
      (part) => `${s}.${part}` as const,
    ),
  ),
  "chest",
  "left.hand",
  "right.hand",
] as const;
export type Segment = (typeof SEGMENTS)[number];

export interface Posed {
  joints: Joints;
  /** 기본 자세의 점을 자세를 잡은 뒤의 자리로 옮기는 변환 */
  transforms: Record<Segment, Matrix4>;
}

/** 목 아래에서 정수리까지의 높이 */
const HEAD_TOP = 0.27;
const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);
const rad = (deg: number) => (deg * Math.PI) / 180;
/** +z(앞)로 기울이는 회전 */
const pitch = (deg: number) => new Quaternion().setFromAxisAngle(X, rad(deg));
/** 몸의 왼쪽(+x)으로 기울이는 회전 */
const roll = (deg: number) => new Quaternion().setFromAxisAngle(Z, rad(-deg));

/** 옆에서 본 다리 길이 */
export function legLengths({ left }: Joints): LegLengths {
  const flat = (a: Vector3, b: Vector3) => Math.hypot(a.y - b.y, a.z - b.z);
  return {
    shin: flat(left.knee, left.ankle),
    thigh: flat(left.hip, left.knee),
  };
}

/** 손을 짚는 자세까지 계산할 수 있는 몸의 길이 */
export function bodyLengths(rest: Joints): BodyLengths {
  const { shoulder, elbow, wrist, ankle, ball } = rest.left;
  return {
    ...legLengths(rest),
    trunk: Math.hypot(shoulder.y - rest.pelvis.y, shoulder.z - rest.pelvis.z),
    upperArm: shoulder.distanceTo(elbow),
    foreArm: elbow.distanceTo(wrist),
    foot: ball.z - ankle.z,
    ankle: ankle.y - ball.y,
  };
}

/** 손가락은 앞을, 손바닥은 바닥을 향하게 놓는 회전 */
function flatHand(rest: SideJoints, out: number): Quaternion {
  const basis = (fingers: Vector3, thumb: Vector3) => {
    const side = thumb.clone().addScaledVector(fingers, -thumb.dot(fingers));
    side.normalize();
    return new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(fingers, side, fingers.clone().cross(side)),
    );
  };
  const now = basis(rest.wrist.clone().sub(rest.elbow).normalize(), Z);
  return basis(Z, X.clone().multiplyScalar(-out)).multiply(now.invert());
}

function moveSegment(from: Vector3, to: Vector3, turn: Quaternion): Matrix4 {
  return new Matrix4()
    .makeTranslation(to)
    .multiply(new Matrix4().makeRotationFromQuaternion(turn))
    .multiply(new Matrix4().makeTranslation(from.clone().negate()));
}

/** 기본 자세의 뼈(from→to)를 새 뼈 방향으로 돌리는 회전 */
function aim(from: Vector3, to: Vector3, newFrom: Vector3, newTo: Vector3) {
  return new Quaternion().setFromUnitVectors(
    to.clone().sub(from).normalize(),
    newTo.clone().sub(newFrom).normalize(),
  );
}

/** 두 뼈로 target에 닿게 한다. 가운데 관절은 pole 쪽으로 굽는다 */
function bend(
  root: Vector3,
  target: Vector3,
  upper: number,
  lower: number,
  pole: Vector3,
): { middle: Vector3; end: Vector3 } {
  const dir = target.clone().sub(root);
  const d = Math.min(dir.length(), (upper + lower) * 0.9995);
  dir.normalize();
  const along = (upper * upper - lower * lower + d * d) / (2 * d);
  const height = Math.sqrt(Math.max(0, upper * upper - along * along));
  const out = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  return {
    middle: root
      .clone()
      .addScaledVector(dir, along)
      .addScaledVector(out, height),
    end: root.clone().addScaledVector(dir, d),
  };
}

function handTarget(
  hand: HandPose,
  shoulderX: number,
  out: number,
  origin: Vector3,
): Vector3 {
  return new Vector3(shoulderX + out * hand.out, hand.up, hand.forward).add(
    new Vector3(0, origin.y, origin.z),
  );
}

function poseFoot(rest: SideJoints, foot: FootPose) {
  const shift = new Vector3(0, foot.lift, foot.forward);
  // 앞꿈치를 축으로 뒤꿈치를 든다
  const heel = pitch(foot.heel);
  const ball = rest.ball.clone().add(shift);
  const ankle = rest.ankle
    .clone()
    .sub(rest.ball)
    .applyQuaternion(heel)
    .add(ball);
  const toes = pitch(Math.max(0, foot.heel - 90));
  const toe = rest.toe.clone().sub(rest.ball).applyQuaternion(toes).add(ball);
  return { heel, ball, ankle, toe, toes };
}

export function applyPose(rest: Joints, pose: BodyPose): Posed {
  const feet = {
    left: poseFoot(rest.left, pose.left),
    right: poseFoot(rest.right, pose.right),
  };
  // 두 발을 나란히 디디고 뒤꿈치를 들면 발목이 올라간 만큼 몸도 함께 옮겨진다
  const together = pose.left.heel === pose.right.heel && !pose.left.lift;
  const planted = together ? feet : rest;
  const from = planted.left.ankle
    .clone()
    .add(planted.right.ankle)
    .multiplyScalar(0.5);
  const { floor } = pose;
  if (floor) from.set(0, rest.left.ball.y, rest.left.ankle.z);
  const pelvis = new Vector3(
    0,
    from.y + pose.hip.up,
    from.z + pose.hip.forward,
  );
  const lean = roll(pose.trunkTilt ?? 0).multiply(pitch(pose.trunk));
  const onPelvis = (p: Vector3) =>
    p.clone().sub(rest.pelvis).applyQuaternion(lean).add(pelvis);
  // 등은 골반과 목의 가운데에서 굽는다
  const middle = rest.pelvis.clone().lerp(rest.neck, 0.5);
  const spine = onPelvis(middle);
  const chest = pitch(floor?.arch ?? 0).multiply(lean);
  const onTrunk = (p: Vector3) =>
    p.clone().sub(middle).applyQuaternion(chest).add(spine);

  const neck = onTrunk(rest.neck);
  const transforms = {
    trunk: moveSegment(rest.pelvis, pelvis, lean),
    // 시선은 앞을 보려고 해서 상체보다 덜 숙인다
    head: moveSegment(
      rest.neck,
      neck,
      roll(pose.headTilt ?? 0).multiply(
        pitch(floor ? floor.head : pose.trunk * 0.4),
      ),
    ),
    chest: moveSegment(middle, spine, chest),
  } as Record<Segment, Matrix4>;

  // 손을 얹는 정수리
  const headTop = new Vector3(0, HEAD_TOP, 0)
    .applyQuaternion(roll(pose.headTilt ?? 0))
    .add(neck);

  const poseSide = (side: Side): SideJoints => {
    const r = rest[side];
    const out = side === "left" ? 1 : -1;
    const { heel, ball, ankle, toe, toes } = feet[side];

    const hip = onPelvis(r.hip);
    const leg = bend(
      hip,
      ankle,
      r.hip.distanceTo(r.knee),
      r.knee.distanceTo(r.ankle),
      new Vector3(out * 0.18, 0, 1).applyQuaternion(
        pitch(pose[side].knee ?? 0),
      ),
    );

    const shoulder = onTrunk(r.shoulder);
    const upper = r.shoulder.distanceTo(r.elbow);
    const lower = r.elbow.distanceTo(r.wrist);
    const down = new Vector3(out * 0.1, -(upper + lower) * 0.98, 0.04);
    const raised =
      pose.arms.kind === "front"
        ? new Vector3(-out * 0.08, -0.02, (upper + lower) * 0.94)
        : pose.arms.kind === "chest"
          ? new Vector3(-out * 0.16, -0.08, 0.24)
          : pose.arms.kind === "hips"
            ? onTrunk(
                r.hip.clone().add(new Vector3(out * 0.09, 0.1, 0.03)),
              ).sub(shoulder)
            : pose.arms.kind === "head"
              ? headTop.clone().sub(shoulder)
              : down;
    const { only = side } = pose.arms;
    const amount = only === side ? pose.arms.amount : 0;
    const placed = floor?.hands[side];
    const arm = bend(
      shoulder,
      placed
        ? handTarget(placed, shoulder.x, out, from)
        : shoulder.clone().add(down.lerp(raised, amount)),
      upper,
      lower,
      placed
        ? new Vector3(
            out * placed.elbow.out,
            placed.elbow.up,
            placed.elbow.forward,
          )
        : // 허리에 손을 얹으면 팔꿈치가 옆으로 벌어진다
          pose.arms.kind === "hips" || pose.arms.kind === "head"
          ? new Vector3(out, 0, -0.6)
          : new Vector3(out * 0.5, -1, -0.2),
    );

    const foreArm = aim(r.elbow, r.wrist, arm.middle, arm.end);
    const put = (part: string, m: Matrix4) => {
      transforms[`${side}.${part}` as Segment] = m;
    };
    put(
      "upperArm",
      moveSegment(
        r.shoulder,
        shoulder,
        aim(r.shoulder, r.elbow, shoulder, arm.middle),
      ),
    );
    put("foreArm", moveSegment(r.elbow, arm.middle, foreArm));
    put(
      "hand",
      moveSegment(
        r.wrist,
        arm.end,
        foreArm.clone().slerp(flatHand(r, out), placed?.flat ?? 0),
      ),
    );
    put("thigh", moveSegment(r.hip, hip, aim(r.hip, r.knee, hip, leg.middle)));
    put(
      "shin",
      moveSegment(
        r.knee,
        leg.middle,
        aim(r.knee, r.ankle, leg.middle, leg.end),
      ),
    );
    put("foot", moveSegment(r.ankle, leg.end, heel));
    // 발등을 바닥에 대면 발가락도 함께 뒤집힌다
    put("toes", moveSegment(r.ball, ball, toes));
    return {
      shoulder,
      elbow: arm.middle,
      wrist: arm.end,
      hip,
      knee: leg.middle,
      ankle: leg.end,
      ball,
      toe,
    };
  };

  const joints = {
    pelvis,
    neck,
    left: poseSide("left"),
    right: poseSide("right"),
  };
  return { joints, transforms };
}

/** 정답 확인용 — 자세를 잡은 뒤 관절 위치에서 직접 잰 값. 발을 앞뒤로 벌렸으면 앞다리에서 잰다 */
export interface Truth {
  shin: number;
  thigh: number;
  trunk: number;
  /** 무릎이 발끝보다 나간 거리 (다리 길이 대비) */
  kneePastToe: number;
}

export function measureTruth({ left, right }: Joints): Truth {
  const mid = (key: keyof SideJoints) =>
    left[key].clone().add(right[key]).multiplyScalar(0.5);
  const leg = legLengths({ left } as Joints);
  const legLength = leg.shin + leg.thigh;
  const stride = left.toe.z - right.toe.z;
  const front = stride > 0 ? left : right;
  const at = (key: "hip" | "knee" | "ankle" | "toe") =>
    Math.abs(stride) > legLength * 0.4 ? front[key] : mid(key);
  const lean = (a: Vector3, b: Vector3) =>
    (Math.atan2(b.z - a.z, b.y - a.y) * 180) / Math.PI;
  const [hip, knee] = [at("hip"), at("knee")];
  return {
    shin: lean(at("ankle"), knee),
    trunk: lean(mid("hip"), mid("shoulder")),
    thigh: (Math.atan2(hip.y - knee.y, knee.z - hip.z) * 180) / Math.PI,
    kneePastToe: (knee.z - at("toe").z) / legLength,
  };
}
