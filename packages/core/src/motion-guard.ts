/**
 * 측정값이 줄었다 돌아온 한 회가 정말 그 운동의 동작이었는지 확인 (F1-1).
 * 관절 각도 하나만 보면 한쪽 다리 들기나 춤도 1회로 세어지므로, 운동 설정에 적힌
 * 조건(엉덩이가 내려간다 · 두 무릎이 함께 굽는다 · 발이 제자리에 있다 · 두 발이
 * 나란하다)을 함께 본다.
 */
import type { StandingExercise } from "./exercise";
import { median } from "./posture";
import type { Leg, PoseFeatures } from "./types";

const footShift = (from: Leg, to: Leg): number =>
  Math.hypot(to.ankle.x - from.ankle.x, to.ankle.y - from.ankle.y);

/**
 * @param rep 하강 시작부터 시작 자세 복귀까지의 프레임들
 * @param lead 하강 직전의 프레임들. 각도가 줄기 전부터 이미 내려가고 있을 수 있다
 */
export function passesMotionGuard(
  rep: PoseFeatures[],
  lead: PoseFeatures[],
  exercise: StandingExercise,
  baseline: number,
): boolean {
  const { guard } = exercise.rep;
  if (!guard) return true;
  const {
    minHipTravel = 0,
    minFarKneeRatio,
    maxFootShift = Infinity,
    maxStride = Infinity,
    minStride = 0,
  } = guard;
  const first = rep[0];
  if (!first) return false;

  // 내려가 있던 구간: 최저점까지 줄어든 폭의 절반 아래로 내려간 프레임
  const bottom = Math.min(...rep.map((f) => f.angle));
  const low = rep.filter((f) => f.angle <= (baseline + bottom) / 2);

  // 회 도중 잘 보이는 쪽이 바뀔 수 있어, 그 구간에서 더 자주 쓰인 쪽으로 고정한다
  const lefts = low.filter((f) => f.side === "left").length;
  const near = lefts * 2 >= low.length ? "left" : "right";
  const far = near === "left" ? "right" : "left";

  const legLength = Math.max(
    ...rep.map((f) => f.legs[near].ankle.y - f.legs[near].hip.y),
  );
  if (legLength <= 0) return false;

  const highestHip = Math.min(
    ...[...lead, ...rep].map((f) => f.legs[near].hip.y),
  );
  const hipTravel = median(low.map((f) => f.legs[near].hip.y)) - highestHip;
  if (hipTravel < minHipTravel * legLength) return false;

  const stride = median(low.map((f) => f.body.stride)) / legLength;
  if (stride < minStride || stride > maxStride) return false;

  const maxShift = maxFootShift * legLength;
  const nearShift = low.map((f) => footShift(first.legs[near], f.legs[near]));
  if (median(nearShift) > maxShift) return false;

  // 옆으로 서면 반대쪽 다리가 가려질 수 있다. 잘 보일 때만 확인한다
  const farVisible = low.filter((f) => f.legs[far].visible);
  if (!first.legs[far].visible || farVisible.length * 2 < low.length) {
    return true;
  }
  const farShift = farVisible.map((f) =>
    footShift(first.legs[far], f.legs[far]),
  );
  if (median(farShift) > maxShift) return false;

  if (minFarKneeRatio === undefined) return true;
  const bend = (side: "left" | "right") =>
    baseline - median(farVisible.map((f) => f.legs[side].kneeAngle));
  return bend(far) >= minFarKneeRatio * bend(near);
}
