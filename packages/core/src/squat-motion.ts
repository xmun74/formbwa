/**
 * 무릎이 굽었다 펴진 한 회가 정말 스쿼트였는지 확인 (F1-1).
 * 무릎 각도만 보면 한쪽 다리 들기나 춤도 1회로 세어지므로, 스쿼트라면 반드시 같이 일어나는
 * 세 가지를 본다: 엉덩이가 내려간다 · 두 무릎이 함께 굽는다 · 발이 제자리에 있다.
 * 얕거나 자세가 틀린 스쿼트까지 버리면 교정할 수 없으므로 한계는 느슨하게 잡는다.
 */
import type { Leg, PoseFeatures } from "./types";

/** 엉덩이가 다리 길이의 이만큼은 내려가야 한다. 촬영본 최소 0.12, 다리 들기 최대 0.01 */
const MIN_HIP_TRAVEL = 0.05;
/** 안 보이던 쪽 무릎도 이 비율만큼은 같이 굽어야 한다. 촬영본 최소 1.22, 다리 들기·춤 최대 0.40 */
const MIN_FAR_KNEE_RATIO = 0.6;
/** 발목이 다리 길이의 이보다 많이 움직이면 제자리 동작이 아니다. 촬영본 최대 0.15 */
const MAX_FOOT_SHIFT = 0.25;

/** 프레임 몇 개가 튀어도 결과가 바뀌지 않게 중앙값을 쓴다 */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

const footShift = (from: Leg, to: Leg): number =>
  Math.hypot(to.ankle.x - from.ankle.x, to.ankle.y - from.ankle.y);

/** @param rep 하강 시작부터 기립 복귀까지의 프레임들 */
export function isSquatMotion(
  rep: PoseFeatures[],
  standingKneeAngle: number,
): boolean {
  const first = rep[0];
  if (!first) return false;

  // 앉아 있던 구간: 최저점까지 굽힌 폭의 절반 아래로 내려간 프레임
  const minKnee = Math.min(...rep.map((f) => f.kneeAngle));
  const low = rep.filter(
    (f) => f.kneeAngle <= (standingKneeAngle + minKnee) / 2,
  );

  // 회 도중 잘 보이는 쪽이 바뀔 수 있어, 앉은 구간에서 더 자주 쓰인 쪽으로 고정한다
  const lefts = low.filter((f) => f.side === "left").length;
  const near = lefts * 2 >= low.length ? "left" : "right";
  const far = near === "left" ? "right" : "left";

  const legLength = Math.max(
    ...rep.map((f) => f.legs[near].ankle.y - f.legs[near].hip.y),
  );
  if (legLength <= 0) return false;

  const highestHip = Math.min(...rep.map((f) => f.legs[near].hip.y));
  const hipTravel = median(low.map((f) => f.legs[near].hip.y)) - highestHip;
  if (hipTravel < MIN_HIP_TRAVEL * legLength) return false;

  const maxShift = MAX_FOOT_SHIFT * legLength;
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

  const bend = (side: "left" | "right") =>
    standingKneeAngle - median(farVisible.map((f) => f.legs[side].kneeAngle));
  return bend(far) >= MIN_FAR_KNEE_RATIO * bend(near);
}
