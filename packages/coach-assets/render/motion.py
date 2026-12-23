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
# 등을 굽힐 때 척추 뼈마다 나눠 갖는 비율
SPINE = (("Spine", 0.25), ("Spine1", 0.5), ("Spine2", 0.25))


def pitch(degrees):
    return Quaternion(PITCH_AXIS, math.radians(degrees))


def roll(degrees):
    """몸의 왼쪽(+x)으로 기울이는 회전"""
    return Quaternion(Vector((0, 1, 0)), math.radians(degrees))


def palm_down(rig, side, toward, thumb):
    """손가락이 toward를, 손바닥이 아래를 향하는 회전. 기본 자세에서 엄지는 앞을 본다."""

    def basis(fingers, to_thumb):
        across = (to_thumb - fingers * to_thumb.dot(fingers)).normalized()
        return Matrix((fingers, across, fingers.cross(across))).transposed()

    fingers = rig.at_rest(side + "Hand") - rig.at_rest(side + "ForeArm")
    now = basis(fingers.normalized(), FORWARD)
    return (basis(toward, thumb) @ now.transposed()).to_quaternion()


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
        top = max(
            (o.matrix_world @ Vector(corner)).z
            for o in bpy.context.scene.objects
            if o.type == "MESH"
            for corner in o.bound_box
        )
        self.head_size = top - self.at_rest("Head").z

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

    def blend(self, name, rotation, amount):
        """지금 방향과, 기본 자세에서 rotation만큼 돌아간 방향의 사이에 둔다."""
        now = (self.world @ self.bone(name).matrix).to_quaternion()
        rest = self.rest[name].to_quaternion()
        self.orient(name, now.slerp(rotation @ rest, amount) @ rest.inverted())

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
    if kind == "head":
        # 짧은 팔은 정수리를 넘지 못해, 닿는 쪽 머리 옆에 얹는다
        head = rig.head("Head")
        up = (rig.head("Head") - rig.head("Neck")).normalized()
        return head + up * rig.head_size * 0.85 + PITCH_AXIS * out * rig.head_size * 0.35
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

    floor = pose.get("floor")
    lean = roll(pose.get("trunkTilt", 0)) @ pitch(pose["trunk"])
    tilt = pose.get("headTilt", 0)

    # 나란히 디딘 채 뒤꿈치를 들면 발목이 올라간 만큼 몸도 함께 옮겨진다
    together = pose["left"] == pose["right"]
    ankles = [
        feet[side][0] if together else rig.at_rest(side + "Foot") for side, *_ in SIDES
    ]
    hip_joints = (rig.at_rest("LeftUpLeg") + rig.at_rest("RightUpLeg")) / 2
    hip = (ankles[0] + ankles[1]) / 2
    if floor:
        # 바닥을 짚는 자세는 서 있던 자리의 바닥에서 잰다
        origin = (rig.at_rest("LeftFoot") + rig.at_rest("RightFoot")) / 2
        origin.z = rig.at_rest("LeftToeBase").z
        hip = origin.copy()
    hip += FORWARD * pose["hip"]["forward"] * leg + UP * pose["hip"]["up"] * leg
    if floor:
        # 엎드리면 골반도 상체와 함께 눕는다
        move = Matrix.Translation(hip) @ lean.to_matrix().to_4x4()
        rig.place("Hips", move @ Matrix.Translation(-hip_joints) @ rig.rest["Hips"])
        for name, part in SPINE:
            rig.turn(name, pitch(floor["arch"] * part))
        head = pitch(floor["head"])
        rig.blend("Neck", head, 0.5)
        rig.orient("Head", head)
    else:
        hips = rig.rest["Hips"].copy()
        hips.translation += hip - hip_joints
        rig.place("Hips", hips)
        rig.turn("Spine", lean)
        # 시선은 앞을 보려고 해서 상체보다 덜 숙인다
        rig.turn("Neck", roll(tilt * 0.5) @ pitch(-pose["trunk"] * 0.6))
        if tilt:
            rig.turn("Head", roll(tilt * 0.5))

    for side, key, out in SIDES:
        ankle, heel = feet[side]
        chain = tuple(side + part for part in LEGS)
        knee = pitch(pose[key].get("knee", 0)) @ (FORWARD + PITCH_AXIS * out * 0.1)
        rig.reach(chain, ankle, knee)
        rig.orient(side + "Foot", heel)
        # 발등을 바닥에 대면 발가락도 함께 뒤집힌다
        rig.orient(side + "ToeBase", pitch(max(0, pose[key]["heel"] - 90)))

        chain = tuple(side + part for part in ARMS)
        shoulder = rig.head(side + "Arm")
        if floor:
            hand = floor["hands"][key]
            target = origin + (FORWARD * hand["forward"] + UP * hand["up"]) * leg
            target.x = shoulder.x + out * hand["out"] * leg
            to = hand["elbow"]
            pole = FORWARD * to["forward"] + UP * to["up"] + PITCH_AXIS * out * to["out"]
            rig.reach(chain, target, pole)
            flat = palm_down(rig, side, FORWARD, -PITCH_AXIS * out)
            rig.blend(side + "Hand", flat, hand["flat"])
            continue
        arms = pose["arms"]
        amount = arms["amount"] if arms.get("only", key) == key else 0
        down = hand_target(rig, side, out, "down", shoulder)
        raised = hand_target(rig, side, out, arms["kind"], shoulder)
        elbow = (
            PITCH_AXIS * out - FORWARD * 0.6
            if arms["kind"] in ("hips", "head")
            else PITCH_AXIS * out * 0.5 - UP - FORWARD * 0.2
        )
        rig.reach(chain, down.lerp(raised, amount), elbow)
        if arms["kind"] == "head":
            # 손가락이 머리를 덮게 한다
            over = palm_down(rig, side, -PITCH_AXIS * out, -FORWARD)
            rig.blend(side + "Hand", roll(tilt - out * 25) @ over, amount)


def apply_motion(armature, poses):
    """poses를 1번 프레임부터 한 장씩 입힌다."""
    armature.animation_data_clear()
    rig = Rig(armature)
    for frame, pose in enumerate(poses, start=1):
        apply_pose(rig, pose)
        for b in armature.pose.bones:
            b.keyframe_insert("rotation_quaternion", frame=frame)
        rig.bone("Hips").keyframe_insert("location", frame=frame)
