"""
뼈대 없는 3D 모델에 뼈대를 넣어 캐릭터 FBX로 저장한다.

두 번 나눠 실행한다. 사이에 정면 사진에서 관절을 찾는다 (packages/pose-lab/src/detect.ts).
  rig.py -- front <모델.glb> <정면.png>
  rig.py -- rig   <모델.glb> <관절.json> <캐릭터.fbx>
뼈대가 있는 캐릭터의 몸 비율도 여기서 잰다. 손을 짚는 자세는 팔과 몸통 길이가 있어야 계산된다.
  rig.py -- measure <캐릭터.fbx> <비율.json>

모델은 정면을 보고 두 발로 서 있고, 팔이 몸통에 붙지 않아야 한다. 팔을 완전히 벌리지 않아도 된다.
뼈 이름은 motion.py가 찾는 이름(Mixamo와 같은 이름)을 쓴다.
"""

import json
import math
import os
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

HEIGHT = 1.7  # 모델마다 크기 단위가 달라 키를 맞춘다
VIEW = 2.2  # 정면 사진에 담는 폭과 높이
PIXELS = 1024
FORWARD = Vector((0, -1, 0))
UP = Vector((0, 0, 1))

# MediaPipe 관절 번호. 사람 기준 왼쪽과 오른쪽이다
LANDMARKS = {
    "Arm": (11, 12),
    "ForeArm": (13, 14),
    "Hand": (15, 16),
    "UpLeg": (23, 24),
    "Leg": (25, 26),
    "Foot": (27, 28),
}
EARS = (7, 8)
SIDES = ("Left", "Right")


def load_model(path):
    """모델을 하나로 합치고, 키를 맞춰 원점에 세운다."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError(f"메시 없음: {path}")
    for o in meshes:
        matrix = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = matrix
    select(meshes, meshes[0])
    if len(meshes) > 1:
        bpy.ops.object.join()
    model = bpy.context.view_layer.objects.active
    model.name = "model"
    for o in list(bpy.context.scene.objects):
        if o is not model:
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # 무늬 경계마다 끊긴 점을 이어, 면이 각져 보이지 않게 한다
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=max(model.dimensions) * 1e-5)
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.shade_smooth()

    low, high = bounds(model)
    scale = HEIGHT / (high.z - low.z)
    center = (low + high) / 2
    for v in model.data.vertices:
        v.co = Vector((v.co.x - center.x, v.co.y - center.y, v.co.z - low.z)) * scale
    model.data.update()
    return model


def bounds(model):
    axes = list(zip(*(v.co for v in model.data.vertices)))
    return Vector(map(min, axes)), Vector(map(max, axes))


def select(objects, active):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active


def render_front(path):
    scene = bpy.context.scene
    data = bpy.data.cameras.new("front")
    data.type = "ORTHO"
    data.ortho_scale = VIEW
    camera = bpy.data.objects.new("front", data)
    scene.collection.objects.link(camera)
    camera.location = (0, -5, HEIGHT / 2)
    camera.rotation_euler = (math.pi / 2, 0, 0)
    scene.camera = camera
    world = bpy.data.worlds.new("front")
    scene.world = world
    world.use_nodes = True
    background = world.node_tree.nodes["Background"].inputs
    background["Color"].default_value = (1, 1, 1, 1)
    background["Strength"].default_value = 1
    light = bpy.data.lights.new("front", "SUN")
    light.energy = 2.2
    light.angle = math.radians(12)
    sun = bpy.data.objects.new("front", light)
    sun.rotation_euler = (math.radians(50), 0, math.radians(-25))
    scene.collection.objects.link(sun)
    # 배경이 투명해 코치 고르는 화면의 그림으로도 쓴다
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x = scene.render.resolution_y = PIXELS
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def find_joints(model, landmarks):
    """사진에서 찾은 관절을 모델 안의 위치로 옮긴다. 깊이는 앞면과 뒷면의 가운데로 잡는다."""
    tree = BVHTree.FromObject(model, bpy.context.evaluated_depsgraph_get())

    def flat(index):
        p = landmarks[index]
        return Vector(((p["x"] - 0.5) * VIEW, 0, HEIGHT / 2 + (0.5 - p["y"]) * VIEW))

    def inside(p):
        front, *_ = tree.ray_cast(Vector((p.x, -5, p.z)), -FORWARD)
        back, *_ = tree.ray_cast(Vector((p.x, 5, p.z)), FORWARD)
        if front is None:
            # 관절이 윤곽 밖으로 조금 벗어났으면 가장 가까운 표면을 쓴다
            near = tree.find_nearest(Vector((p.x, 0, p.z)))[0]
            return Vector((p.x, near.y, p.z))
        return Vector((p.x, (front.y + back.y) / 2, p.z))

    joints = {
        side + name: inside(flat(pair[i]))
        for name, pair in LANDMARKS.items()
        for i, side in enumerate(SIDES)
    }
    hips = (joints["LeftUpLeg"] + joints["RightUpLeg"]) / 2
    neck = (joints["LeftArm"] + joints["RightArm"]) / 2
    ears = (flat(EARS[0]) + flat(EARS[1])) / 2
    spine = lambda t: inside(hips.lerp(neck, t))  # noqa: E731
    joints["Hips"] = spine(0.05)
    joints["Spine"] = spine(0.2)
    joints["Spine1"] = spine(0.45)
    joints["Spine2"] = spine(0.7)
    joints["Neck"] = inside(neck.lerp(ears, 0.12))
    joints["Head"] = inside(neck.lerp(ears, 0.55))
    joints["HeadTop"] = Vector((joints["Head"].x, joints["Head"].y, HEIGHT))

    vertices = [v.co for v in model.data.vertices]
    for side in SIDES:
        sign = 1 if side == "Left" else -1
        joints[side + "Shoulder"] = joints["Spine2"].lerp(joints[side + "Arm"], 0.25)
        joints[side + "Shoulder"].z = joints[side + "Arm"].z
        elbow, wrist = joints[side + "ForeArm"], joints[side + "Hand"]
        joints[side + "HandTip"] = wrist + (wrist - elbow) * 0.4
        # 발은 발목 앞쪽으로 가장 멀리 나온 곳까지다
        ankle = joints[side + "Foot"]
        foot = [
            v
            for v in vertices
            if v.z < ankle.z and v.x * sign > 0 and abs(v.x - ankle.x) < 0.15
        ]
        toe = min(foot, key=lambda v: v.y).y
        heel = max(v.y for v in foot)
        ankle.y = heel + (toe - heel) * 0.28
        joints[side + "ToeBase"] = Vector((ankle.x, heel + (toe - heel) * 0.72, 0.02))
        joints[side + "ToeTip"] = Vector((ankle.x, toe, 0.02))
    return joints


# 뼈: (부모, 시작 관절, 끝 관절)
def skeleton():
    bones = {
        "Hips": (None, "Hips", "Spine"),
        "Spine": ("Hips", "Spine", "Spine1"),
        "Spine1": ("Spine", "Spine1", "Spine2"),
        "Spine2": ("Spine1", "Spine2", "Neck"),
        "Neck": ("Spine2", "Neck", "Head"),
        "Head": ("Neck", "Head", "HeadTop"),
    }
    for s in SIDES:
        bones |= {
            s + "Shoulder": ("Spine2", s + "Shoulder", s + "Arm"),
            s + "Arm": (s + "Shoulder", s + "Arm", s + "ForeArm"),
            s + "ForeArm": (s + "Arm", s + "ForeArm", s + "Hand"),
            s + "Hand": (s + "ForeArm", s + "Hand", s + "HandTip"),
            s + "UpLeg": ("Hips", s + "UpLeg", s + "Leg"),
            s + "Leg": (s + "UpLeg", s + "Leg", s + "Foot"),
            s + "Foot": (s + "Leg", s + "Foot", s + "ToeBase"),
            s + "ToeBase": (s + "Foot", s + "ToeBase", s + "ToeTip"),
        }
    return bones


def build_armature(joints):
    data = bpy.data.armatures.new("Armature")
    armature = bpy.data.objects.new("Armature", data)
    bpy.context.scene.collection.objects.link(armature)
    select([armature], armature)
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (parent, head, tail) in skeleton().items():
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = joints[head], joints[tail]
        if parent:
            bone.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    return armature


def bind(model, armature):
    """
    뼈가 움직일 때 살이 얼마나 따라갈지 정한다.
    이미지로 만든 모델은 표면이 조각나 있어 자동 계산이 실패하기 쉽다. 겉모양을 하나로 이어 붙인
    사본에서 계산한 뒤 원래 모델로 옮긴다.
    """
    proxy = model.copy()
    proxy.data = model.data.copy()
    bpy.context.scene.collection.objects.link(proxy)
    remesh = proxy.modifiers.new("remesh", "REMESH")
    remesh.mode = "VOXEL"
    remesh.voxel_size = 0.012
    select([proxy], proxy)
    bpy.ops.object.modifier_apply(modifier=remesh.name)
    keep_largest_piece(proxy)

    select([proxy, armature], armature)
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    unbound = sum(1 for v in proxy.data.vertices if not v.groups)
    if unbound > len(proxy.data.vertices) * 0.01:
        raise RuntimeError(f"뼈대에 붙지 않은 점이 많음: {unbound}")

    for bone in armature.data.bones:
        model.vertex_groups.new(name=bone.name)
    transfer = model.modifiers.new("weights", "DATA_TRANSFER")
    transfer.object = proxy
    transfer.use_vert_data = True
    transfer.data_types_verts = {"VGROUP_WEIGHTS"}
    transfer.vert_mapping = "POLYINTERP_NEAREST"
    transfer.layers_vgroup_select_src = "ALL"
    transfer.layers_vgroup_select_dst = "NAME"
    select([model], model)
    bpy.ops.object.modifier_apply(modifier=transfer.name)
    bpy.ops.object.vertex_group_limit_total(limit=4)
    bpy.ops.object.vertex_group_normalize_all(lock_active=False)
    bpy.data.objects.remove(proxy, do_unlink=True)

    model.parent = armature
    model.modifiers.new("Armature", "ARMATURE").object = armature


def keep_largest_piece(proxy):
    """안쪽에 갇힌 작은 조각은 뼈와 이어지지 않아 계산을 망친다."""
    select([proxy], proxy)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.separate(type="LOOSE")
    bpy.ops.object.mode_set(mode="OBJECT")
    pieces = sorted(bpy.context.selected_objects, key=lambda o: len(o.data.vertices))
    largest = pieces[-1].data.copy()
    for o in pieces:
        if o is not proxy:
            bpy.data.objects.remove(o, do_unlink=True)
    proxy.data = largest


def measure(source, path):
    """관절 사이의 길이를 다리 길이에 대한 비율로 적는다."""
    from motion import Rig

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=source, automatic_bone_orientation=True)
    rig = Rig(next(o for o in bpy.context.scene.objects if o.type == "ARMATURE"))
    middle = lambda name: (rig.at_rest("Left" + name) + rig.at_rest("Right" + name)) / 2  # noqa: E731
    thigh, shin = rig.length("LeftUpLeg", "LeftLeg"), rig.length("LeftLeg", "LeftFoot")
    leg = thigh + shin
    ankle, ball = rig.at_rest("LeftFoot"), rig.at_rest("LeftToeBase")
    floor = min(ball.z, ankle.z)
    lengths = {
        "trunk": (middle("Arm") - middle("UpLeg")).length,
        "upperArm": rig.length("LeftArm", "LeftForeArm"),
        "foreArm": rig.length("LeftForeArm", "LeftHand"),
        "foot": ball.y - ankle.y,
        "ankle": ankle.z - floor,
    }
    with open(path, "w", encoding="utf-8") as f:
        json.dump({k: round(abs(v) / leg, 3) for k, v in lengths.items()}, f)


def main():
    command, source, *rest = sys.argv[sys.argv.index("--") + 1 :]
    if command == "measure":
        measure(source, rest[0])
        return
    model = load_model(source)
    if command == "front":
        render_front(rest[0])
        return
    with open(rest[0], encoding="utf-8") as f:
        joints = find_joints(model, json.load(f))
    armature = build_armature(joints)
    bind(model, armature)
    select([model, armature], armature)
    bpy.ops.export_scene.fbx(
        filepath=rest[1],
        use_selection=True,
        add_leaf_bones=False,
        bake_anim=False,
        path_mode="COPY",
        embed_textures=True,
    )
    print(f"[rig] done ✅ → {rest[1]}")


if __name__ == "__main__":
    main()
