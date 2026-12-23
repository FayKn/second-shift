"""Blender deformation rigs and two looping takes for the title cast."""

import itertools
from collections import defaultdict
from math import cos, sin, tau

import bpy
from kit import xyz
from mathutils import Euler, Matrix

FPS = 24
IDLE = 1
IDLE_LENGTH = 8 * FPS
BEAT = 201
BEAT_LENGTH = 2 * FPS  # Four beats at 120 BPM. The player retimes this take.
SIDES = ((-1, "R"), (1, "L"))


def configure(scene):
    scene.render.fps = FPS
    scene.frame_start = IDLE
    scene.frame_end = BEAT + BEAT_LENGTH - 1
    for frame, label in [(0, "Rest"), (IDLE, "Idle · 8 s"), (BEAT, "Beat · 4 counts")]:
        scene.timeline_markers.new(label, frame=frame)
    scene.frame_set(0)


def ramp(t):
    t = min(1, max(0, t))
    return t * t * (3 - 2 * t)


def skin(obj, rig, weights):
    # Batch assignments by weight. Quantizing the second influence here
    # keeps the Blender preview and the offline vertex layout identical.
    groups = defaultdict(list)
    for index, (first, second, factor) in enumerate(weights):
        w = round(factor * 255)
        if w < 255:
            groups[first, 255 - w].append(index)
        if w:
            groups[second, w].append(index)
    for (name, amount), indices in groups.items():
        group = obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
        group.add(indices, amount / 255, "REPLACE")
    obj.modifiers.new("Stage rig", "ARMATURE").object = rig


def chain(names, t):
    # t advances by one per joint. Ease over the first segment to pin roots.
    t = min(len(names) - 1, max(0, t))
    j = int(t)
    return names[j], names[min(len(names) - 1, j + 1)], ramp(t - j)


def bind(obj, rig, character, to_local):
    pivots = {}
    parent = obj.parent
    while parent:
        pivots[parent.get("pivot")] = parent
        parent = parent.parent
    strand = obj.get("strand")
    vertices = obj.data.vertices

    def rigid(bone):
        skin(obj, rig, [(bone, None, 0)] * len(vertices))

    if "Twin tail" in pivots:
        side = "R" if pivots["Twin tail"].location.x < 0 else "L"
        # Use a common height field for the layered locks and highlights.
        bones = ["Head"] + [f"Tail{n}_{side}" for n in range(4)]
        skin(obj, rig, (chain(bones, 1.15 - v.co.z / 0.42) for v in vertices))
    elif strand == "Drill":
        side = "R" if vertices[0].co.x < 0 else "L"
        bones = ["Head"] + [f"Drill{n}_{side}" for n in range(3)]
        skin(obj, rig, (chain(bones, (0.245 - v.co.z) / 0.158) for v in vertices))
    elif strand == "Braid":
        bones = ["Head", "Braid0", "Braid1", "Braid2"]
        skin(
            obj,
            rig,
            (chain(bones, (-obj.location.z - v.co.z + 0.089) / 0.32) for v in vertices),
        )
    elif strand == "Fringe":
        side = "R" if sum(v.co.x for v in vertices) < 0 else "L"
        skin(
            obj,
            rig,
            (
                ("Head", "Fringe_" + side, ramp((0.21 - v.co.z) / 0.36))
                for v in vertices
            ),
        )
    elif strand in ("Cowlick", "Bun"):
        rigid(strand)
    elif "Head" in pivots:
        rigid("Head")
    elif "Pass" in pivots:
        rigid("Pass")
    elif "Folio" in pivots:
        rigid("Arm_R")
    elif "Chest" in pivots:
        for sign, side in SIDES:
            if "Arm" + str(sign) in pivots:
                rigid(("Hand_" if "Hand" in pivots else "Arm_") + side)
                return
        rigid("Chest")
    else:
        # Keep shoes planted while weight shifts through the hips. The
        # bent leg can follow the rhythm in the one-footed poses.
        lifted = character == "Teto" and "Leg1" in pivots
        if lifted:
            rigid("Lift")
        else:
            matrix = to_local @ obj.matrix_world
            skin(
                obj,
                rig,
                (
                    ("Floor", "Hips", ramp(((matrix @ v.co).z - 0.19) / 0.78))
                    for v in vertices
                ),
            )


def skeleton(k):
    bpy.context.view_layer.update()
    name = k.root["player"]
    to_local = k.root.matrix_world.inverted()
    objects = list(k.collection.objects)
    pivots = {o["pivot"]: o for o in objects if "pivot" in o}

    def at(parent, point):
        return to_local @ parent.matrix_world @ xyz(point)

    head = pivots["Head"]
    neck = at(head, (0, -0.243, 0))
    hip = at(k.body, (0, -0.14, 0))
    rig = k.attach(
        k.root, name + " rig", bpy.data.armatures.new(name + " skeleton"), (0, 0, 0)
    )
    rig.data.display_type = "STICK"
    rig.show_in_front = True
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")

    def bone(key, parent, a, b):
        joint = rig.data.edit_bones.new(key)
        joint.head = a
        joint.tail = b
        if parent:
            joint.parent = rig.data.edit_bones[parent]

    bone("Floor", None, (0, 0, 0), (0, 0, 0.13))
    bone("Hips", "Floor", hip, at(k.body, (0, 0, 0)))
    bone("Chest", "Hips", at(k.body, (0, 0, 0)), neck)
    bone("Head", "Chest", neck, at(head, (0, 0.27, 0)))
    if name == "Teto":
        bone("Lift", "Hips", hip, at(k.body, (0.105, -0.62, 0.08)))
    if "Pass" in pivots:
        bone(
            "Pass",
            "Chest",
            at(pivots["Pass"], (0, 0.067, 0)),
            at(pivots["Pass"], (0, -0.067, 0)),
        )
    for s, side in SIDES:
        arm = pivots["Arm" + str(s)]
        hand = next(o for o in arm.children if o.get("pivot") == "Hand")
        wrist = at(hand, (0, 0, 0))
        bone("Arm_" + side, "Chest", at(arm, arm["shoulder"]), wrist)
        bone("Hand_" + side, "Arm_" + side, wrist, at(hand, (0, -0.095, 0)))
        bone(
            "Fringe_" + side,
            "Head",
            at(head, (s * 0.225, 0.135, 0.17)),
            at(head, (s * 0.247, -0.22, 0.182)),
        )
        if name == "Miku":
            tail = next(
                o
                for o in objects
                if o.get("pivot") == "Twin tail" and s * o.location.x > 0
            )
            pts = [
                at(tail, (s * x, -j * 0.42, z))
                for j, (x, z) in enumerate(
                    [
                        (0, 0),
                        (0.233, -0.134),
                        (0.38, -0.14),
                        (0.42, -0.10),
                        (0.389, 0.071),
                    ]
                )
            ]
            prefix = "Tail"
        elif name == "Teto":
            pts = [
                at(head, (s * (0.426 + j * 0.02), 0.188 - j * 0.177, -0.081))
                for j in range(4)
            ]
            prefix = "Drill"
        else:
            continue
        for j, (a, b) in enumerate(itertools.pairwise(pts)):
            bone(
                f"{prefix}{j}_{side}", f"{prefix}{j - 1}_{side}" if j else "Head", a, b
            )
    if name == "Pager":
        for j in range(3):
            bone(
                f"Braid{j}",
                "Head" if j == 0 else f"Braid{j - 1}",
                at(head, (-0.27 - 0.039 * j, -0.08 - 0.35 * j, -0.13)),
                at(head, (-0.309 - 0.039 * j, -0.43 - 0.35 * j, -0.13)),
            )
    if name == "Teto":
        bone(
            "Cowlick",
            "Head",
            at(head, (0, 0.334, 0.075)),
            at(head, (0.11, 0.519, 0.028)),
        )
    if name == "Cache":
        bone("Bun", "Head", at(head, (0, 0.217, -0.105)), at(head, (0, 0.51, -0.161)))
    bpy.ops.object.mode_set(mode="OBJECT")
    # A single editable slider and curve drive every eye detail on both sides.
    rig["Blink"] = 0.0
    rig.id_properties_ui("Blink").update(
        min=0.0, max=1.0, description="Close both eyes"
    )
    for close in (37 + k.i * 4, 136 - k.i * 3):
        for step, value in [(-3, 0), (-1, 0.8), (0, 1), (1, 1), (4, 0)]:
            rig["Blink"] = float(value)
            rig.keyframe_insert(data_path='["Blink"]', frame=IDLE + close + step)
    for o in objects:
        if o.type != "MESH":
            continue
        bind(o, rig, name, to_local)
        if o.data.shape_keys:
            blink = o.data.shape_keys.key_blocks["Blink"]
            driver = blink.driver_add("value").driver
            driver.type = "AVERAGE"
            variable = driver.variables.new()
            variable.type = "SINGLE_PROP"
            variable.targets[0].id = rig
            variable.targets[0].data_path = '["Blink"]'
    return rig


def pose(name, index, u, music):
    """Translations in metres and rotations in radians in stage space.
    Idle and rhythm are independent layers. u spans one full take.
    """
    t = tau * u
    off = 1.31 * index
    singer = name in ("Miku", "Teto")
    result = {}

    def move(key, pitch=0, yaw=0, roll=0, shift=(0, 0, 0)):
        result[key] = (pitch, yaw, roll, shift)

    if music:
        # Anticipate the kick, settle on it and return over the offbeat.
        count = 4 * t
        down = cos(count - 0.17)
        bounce = 0.5 + 0.5 * down
        rock = sin(t - 0.24)
        accent = 1 if singer else 0.78
        roll = 0.039 * rock * accent
        nod = 0.078 * down * accent
        move(
            "Hips",
            0,
            0.024 * rock,
            0.012 * rock,
            (0.021 * rock, -0.034 * bounce * accent, 0),
        )
        move("Chest", 0.028 * down, -0.075 * rock, roll)
        move("Head", nod, 0.067 * sin(t - 0.61), -0.041 * sin(2 * t - 0.37))
        lag = sin(count - 0.82)
        wave = sin(2 * t - 0.6)
        move("Lift", -0.046 * down, 0.036 * wave, 0.049 * wave)
        move("Pass", -0.089 * bounce, 0.034 * lag, -0.177 * sin(t - 0.84))
    else:
        # Breathing, occasional glances, and a slow weight transfer.
        breath = sin(t * 2 + off)
        rock = sin(t + off)
        roll = 0.022 * sin(t + off - 0.61)
        nod = 0.027 * cos(t * 2 + off - 0.4)
        move("Hips", 0, 0.018 * rock, 0.008 * rock, (0.013 * rock, 0.003 * breath, 0))
        move(
            "Chest",
            -0.018 * breath,
            0.034 * sin(t + off - 0.48),
            roll,
            (0, 0.006 * breath, 0),
        )
        move(
            "Head",
            nod,
            0.104 * sin(t + off + 0.5) + 0.028 * sin(3 * t + off),
            0.048 * sin(2 * t + off - 0.55),
        )
        move("Lift", -0.034 * breath, 0.016 * rock, 0.02 * rock)
        move("Pass", -0.028 * (1 + breath), 0.023 * rock, 0.058 * sin(t + off - 0.8))
        lag = sin(2 * t + off - 0.74)
        wave = sin(t + off - 0.65)

    # Counter-rotate long locks at the clasp. The azimuth and depth of
    # each successive segment lag behind the one above it.
    for s, side in SIDES:

        def joint(part, *args, side=side):
            move(part + "_" + side, *args)

        if name == "Teto" and s > 0:
            joint("Arm", 0.038 * lag, 0.034 * rock, 0.063 * wave)
            joint("Hand", 0.029 * lag, 0, 0.18 * wave)
        elif name == "Cache" and s < 0:
            # Maintain the grip on the folio.
            joint("Arm", 0.023 * lag)
        elif (s == 1 and name == "Pager") or (s == -1 and name == "Standby"):
            joint("Arm", -0.067 * lag, 0.035 * rock, s * 0.042 * wave)
            joint("Hand", 0.068 * lag, 0, -s * 0.042 * wave)
        else:
            amount = 0.056 if music else 0.033
            joint("Arm", s * amount * lag, 0.024 * rock, s * amount * wave)
            joint("Hand", 0.04 * wave, 0.026 * lag, s * 0.039 * lag)
        flick = 0.082 if music else 0.04
        joint(
            "Fringe", -0.04 * (1 + lag), 0.035 * wave, flick * (wave + s * lag * 0.76)
        )
        pitch, twist, tilt = result["Head"][:3]
        for j in range(4):
            a = 2 * t - 0.56 * j + 0.14 * s
            if music:
                gust = 4 * t - 0.73 * j - 0.11 * s
                swing = 0.069 * sin(a) + s * 0.047 * sin(gust)
                depth = 0.071 * cos(a) + 0.082 * cos(gust)
            else:
                swing = 0.052 * sin(a + off) + s * 0.022 * cos(t + off - j * 0.69)
                depth = 0.052 * cos(a + off)
            # Convert target segment angles to local bend angles.
            if j == 0:
                prev = (tilt + roll, pitch, twist)
            joint(
                f"Tail{j}",
                depth - prev[1],
                (-0.82 * prev[2] if j == 0 else 0.024 * sin(a)),
                swing - prev[0],
            )
            prev = (swing, depth, 0)
        for j in range(3):
            pulse = sin((4 * t if music else 2 * t + off) - 0.82 * j - 0.39)
            spring = (0.102 if music else 0.044) * pulse
            joint(
                f"Drill{j}",
                spring * 0.55,
                s * spring * 1.35,
                s * spring + 0.045 * wave,
                (0, spring * 0.067, 0),
            )
    for j in range(3):
        a = (4 * t if music else 2 * t + off) - j * 0.77
        move(
            f"Braid{j}",
            0.071 * sin(a),
            0.053 * wave,
            (0.127 if music else 0.073) * cos(a) - 0.047,
        )
    move("Bun", 0.089 * lag, -0.091 * wave, 0.104 * lag)
    move("Cowlick", 0.101 * wave, 0.176 * lag, (0.261 if music else 0.103) * lag)
    return result


def animate(k):
    rig = skeleton(k)
    name = k.root["player"]
    # Map stage-space directions onto each edit bone's own axes.
    basis = {b.name: b.matrix_local.to_3x3() for b in rig.data.bones}
    for start, length, step in [(IDLE, IDLE_LENGTH, 6), (BEAT, BEAT_LENGTH, 2)]:
        for frame in range(0, length + 1, step):
            channels = pose(name, k.i, frame / length, start == BEAT)
            for b in rig.pose.bones:
                if b.name not in channels:
                    continue
                pitch, yaw, roll, shift = channels[b.name]
                axes = basis[b.name]
                rotation = Euler((pitch, -roll, yaw)).to_matrix()
                b.rotation_quaternion = (
                    axes.transposed() @ rotation @ axes
                ).to_quaternion()
                b.keyframe_insert(data_path="rotation_quaternion", frame=start + frame)
                if b.name in ("Hips", "Chest") or b.name.startswith("Drill"):
                    b.location = axes.transposed() @ xyz(shift)
                    b.keyframe_insert(data_path="location", frame=start + frame)
    for b in rig.pose.bones:
        b.matrix_basis = Matrix.Identity(4)
        if b.name != "Floor":
            b.keyframe_insert(data_path="rotation_quaternion", frame=0)
            b.keyframe_insert(data_path="location", frame=0)
    rig.animation_data.action.name = name + " · Idle and four counts"
