"""
숫자로 적은 동작을 캐릭터에 입힌다 (형식과 뜻은 packages/pose-lab/src/pose.ts).

길이는 모두 다리 길이에 대한 비율이라 키가 다른 캐릭터에도 그대로 쓴다. 뼈의 방향은 캐릭터의
기본 자세에서 직접 계산한다. 동작을 FBX로 저장했다가 다시 읽으면 뼈 방향이 어긋나 자세가 깨진다.
"""

import math

import bpy
from mathutils import Matrix, Quaternion, Vector

FORWARD = Vector((0, -1, 0))
UP = Vector((0, 0, 1))
# 이 축으로 양의 각도를 돌리면 위(+z)가 앞(-y)으로 기운다
PITCH_AXIS = Vector((1, 0, 0))
LEGS = ("UpLeg", "Leg", "Foot")
ARMS = ("Arm", "ForeArm", "Hand")
SIDES = (("Left", "left", 1), ("Right", "right", -1))


def pitch(degrees):
    return Quaternion(PITCH_AXIS, math.radians(degrees))


class Rig:
    """Mixamo 이름을 쓰는 아마추어. 모든 계산은 월드 좌표에서 한다."""

    def __init__(self, armature):
        self.armature = armature
        self.world = armature.matrix_world.copy()
        self.inverse = self.world.inverted()
        prefix = next(
            b.name[: -len("Hips")]
            for b in armature.pose.bones
            if b.name.endswith("Hips")
        )
        self.bone = lambda name: armature.pose.bones[prefix + name]
        for b in armature.pose.bones:
            b.rotation_mode = "QUATERNION"
        self.reset()
        self.rest = {
            b.name[len(prefix) :]: (self.world @ b.matrix).copy()
            for b in armature.pose.bones
            if b.name.startswith(prefix)
        }

    def reset(self):
        for b in self.armature.pose.bones:
            b.matrix_basis = Matrix()
        bpy.context.view_layer.update()

    def at_rest(self, name):
        return self.rest[name].translation.copy()

    def head(self, name):
        return (self.world @ self.bone(name).matrix).translation.copy()

    def length(self, a, b):
        return (self.at_rest(b) - self.at_rest(a)).length

    def place(self, name, matrix):
        self.bone(name).matrix = self.inverse @ matrix
        bpy.context.view_layer.update()

    def turn(self, name, rotation):
        """지금 방향에서 rotation만큼 더 돌린다."""
        m = self.world @ self.bone(name).matrix
        head = Matrix.Translation(m.translation)
        self.place(name, head @ rotation.to_matrix().to_4x4() @ head.inverted() @ m)

    def orient(self, name, rotation):
        """부모와 상관없이, 기본 자세에서 rotation만큼 돌아간 방향으로 둔다."""
        m = rotation.to_matrix().to_4x4() @ self.rest[name]
        m.translation = self.head(name)
        self.place(name, m)

    def aim(self, name, child, target):
        now, wanted = self.head(child) - self.head(name), target - self.head(name)
        self.turn(name, now.rotation_difference(wanted))

    def reach(self, chain, target, pole):
        """두 뼈로 target에 닿게 한다. 가운데 관절은 pole 쪽으로 굽는다."""
        a, b, c = chain
        root = self.head(a)
        upper, lower = self.length(a, b), self.length(b, c)
        direction = target - root
        d = min(direction.length, (upper + lower) * 0.9995)
        direction.normalize()
        along = (upper**2 - lower**2 + d**2) / (2 * d)
        height = math.sqrt(max(0, upper**2 - along**2))
        out = (pole - direction * pole.dot(direction)).normalized()
        self.aim(a, b, root + direction * along + out * height)
        self.aim(b, c, target)


def hand_target(rig, side, out, kind, shoulder):
    arm = rig.length(side + "Arm", side + "ForeArm") + rig.length(
        side + "ForeArm", side + "Hand"
    )
    if kind == "front":
        return shoulder + FORWARD * arm * 0.94 - UP * 0.02
    if kind == "chest":
        return shoulder + FORWARD * arm * 0.45 - UP * arm * 0.15 - PITCH_AXIS * out * arm * 0.3
    if kind == "hips":
        hip = rig.head(side + "UpLeg")
        return hip + PITCH_AXIS * out * arm * 0.16 + UP * arm * 0.22 + FORWARD * arm * 0.06
    return shoulder - UP * arm * 0.98 + PITCH_AXIS * out * arm * 0.15


def apply_pose(rig, pose):
    rig.reset()
    leg = rig.length("LeftUpLeg", "LeftLeg") + rig.length("LeftLeg", "LeftFoot")

    feet = {}
    for side, key, _ in SIDES:
        foot = pose[key]
        shift = FORWARD * foot["forward"] * leg + UP * foot["lift"] * leg
        ball, ankle = rig.at_rest(side + "ToeBase"), rig.at_rest(side + "Foot")
        # 앞꿈치를 축으로 뒤꿈치를 든다
        heel = pitch(foot["heel"])
        feet[side] = (ball + heel @ (ankle - ball) + shift, heel)

    # 나란히 디딘 채 뒤꿈치를 들면 발목이 올라간 만큼 몸도 함께 옮겨진다
    together = pose["left"] == pose["right"]
    ankles = [
        feet[side][0] if together else rig.at_rest(side + "Foot") for side, *_ in SIDES
    ]
    hip_joints = (rig.at_rest("LeftUpLeg") + rig.at_rest("RightUpLeg")) / 2
    hip = (ankles[0] + ankles[1]) / 2
    hip += FORWARD * pose["hip"]["forward"] * leg + UP * pose["hip"]["up"] * leg
    hips = rig.rest["Hips"].copy()
    hips.translation += hip - hip_joints
    rig.place("Hips", hips)
    rig.turn("Spine", pitch(pose["trunk"]))
    # 시선은 앞을 보려고 해서 상체보다 덜 숙인다
    rig.turn("Neck", pitch(-pose["trunk"] * 0.6))

    for side, _, out in SIDES:
        ankle, heel = feet[side]
        chain = tuple(side + part for part in LEGS)
        rig.reach(chain, ankle, FORWARD + PITCH_AXIS * out * 0.1)
        rig.orient(side + "Foot", heel)
        rig.orient(side + "ToeBase", Quaternion())

        chain = tuple(side + part for part in ARMS)
        shoulder = rig.head(side + "Arm")
        arms = pose["arms"]
        down = hand_target(rig, side, out, "down", shoulder)
        raised = hand_target(rig, side, out, arms["kind"], shoulder)
        elbow = (
            PITCH_AXIS * out - FORWARD * 0.6
            if arms["kind"] == "hips"
            else PITCH_AXIS * out * 0.5 - UP - FORWARD * 0.2
        )
        rig.reach(chain, down.lerp(raised, arms["amount"]), elbow)


def apply_motion(armature, poses):
    """poses를 1번 프레임부터 한 장씩 입힌다."""
    armature.animation_data_clear()
    rig = Rig(armature)
    for frame, pose in enumerate(poses, start=1):
        apply_pose(rig, pose)
        for b in armature.pose.bones:
            b.keyframe_insert("rotation_quaternion", frame=frame)
        rig.bone("Hips").keyframe_insert("location", frame=frame)
