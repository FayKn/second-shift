"""Pack the five chosen Blender models as indexed smooth meshes for offline play."""

import base64
import json
import struct
import sys
from collections import defaultdict
from math import cos, sin, sqrt
from pathlib import Path

import bpy
from mathutils import Color, Matrix, Vector
from mathutils.bvhtree import BVHTree

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "art"))
from player_rig import BEAT, BEAT_LENGTH, FPS, IDLE, IDLE_LENGTH

graph = bpy.context.evaluated_depsgraph_get()
axes = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
chosen = ("Pager", "Cache", "Standby", "Miku", "Teto")


def samples():
    # Fibonacci sphere. Use the same directions at neighbouring vertices
    # to avoid speckle along the narrow, closely spaced folds.
    for i in range(32):
        y = (i + 0.5) / 16 - 1
        radius = sqrt(1 - y * y)
        yield Vector((radius * cos(i * 2.39996), y, radius * sin(i * 2.39996)))


directions = list(samples())


def occlusion(tree, point, normal):
    origin = point + normal * 0.002
    hit = 0
    for direction in directions:
        weight = direction.dot(normal)
        if weight <= 0:
            continue
        distance = tree.ray_cast(origin, direction, 0.105)[3]
        if distance is not None:
            hit += weight * (1 - distance / 0.105)
    return min(1, hit / 8)


def encode(data):
    return base64.b64encode(data).decode()


def influence(part, vertex, bone_ids):
    # The cast uses at most two influences. Do not silently drop hand-painted
    # weights when a model is edited in Blender.
    weights = [
        (bone_ids[part.vertex_groups[g.group].name], g.weight)
        for g in vertex.groups
        if g.weight > 0 and part.vertex_groups[g.group].name in bone_ids
    ]
    if len(weights) == 1:
        return (weights[0][0], weights[0][0], 0)
    if len(weights) == 2:
        (a, wa), (b, wb) = weights
        return (a, b, round(255 * wb / (wa + wb)))
    raise ValueError(f"{part.name} vertex {vertex.index} needs one or two joints")


def pack(model, rig):
    positions = []
    normals = []
    colors = []
    faces = []
    occluders = []
    skin = bytearray()
    blink = bytearray()
    bone_ids = {b.name: i for i, b in enumerate(rig.pose.bones)}
    origin = axes @ model.matrix_world.inverted()
    for part in sorted(model.children_recursive, key=lambda obj: obj.name):
        if part.type != "MESH":
            continue
        ev = part.evaluated_get(graph)
        geo = ev.to_mesh()
        geo.calc_loop_triangles()
        transform = origin @ ev.matrix_world
        rotation = transform.to_3x3().inverted().transposed()
        pigment = geo.color_attributes.get("Pigment")
        offset = len(positions)
        if pigment:
            colors.extend(c.color_srgb[:3] for c in pigment.data)
        else:
            shader = geo.materials[0].node_tree.nodes["Principled BSDF"]
            color = Color(
                shader.inputs["Base Color"].default_value[:3]
            ).from_scene_linear_to_srgb()
            colors.extend([tuple(color)] * len(geo.vertices))
        if part.data.shape_keys:
            keys = part.data.shape_keys.key_blocks
            for i, (rest, closed) in enumerate(
                zip(keys["Basis"].data, keys["Blink"].data, strict=True)
            ):
                delta = transform.to_3x3() @ (closed.co - rest.co)
                blink.extend(
                    struct.pack("<Hhhh", offset + i, *(round(x * 10000) for x in delta))
                )
        for v in geo.vertices:
            positions.append(transform @ v.co)
            normals.append((rotation @ v.normal).normalized())
            skin.extend(influence(part, v, bone_ids))
        triangles = [
            tuple(offset + i for i in tri.vertices) for tri in geo.loop_triangles
        ]
        faces.extend(triangles)
        # Eye inlays fold away when blinking. Never bake them into the skin.
        if not part.data.shape_keys:
            occluders.extend(triangles)
        ev.to_mesh_clear()

    if len(positions) > 65536:
        raise ValueError(f"{model.name} exceeds the 16-bit index limit")
    tree = BVHTree.FromPolygons(positions, occluders, all_triangles=True)
    # XYZ at 0.1 mm resolution, signed normals, then sRGB. Bake soft contact
    # shadows with a cool tint so the menu needs no live shadow map.
    data = bytearray()
    for pos, normal, color in zip(positions, normals, colors, strict=True):
        ao = occlusion(tree, pos, normal)
        data.extend(
            struct.pack(
                "<hhhbbbBBB",
                *(round(x * 10000) for x in pos),
                *(round(x * 127) for x in normal),
                *(
                    round(255 * min(1, max(0, c)) * (1 - ao * d))
                    for c, d in zip(color, (0.31, 0.37, 0.27))
                ),
            )
        )
    for tri in faces:
        data.extend(struct.pack("<HHH", *tri))
    bones = []
    for b in rig.pose.bones:
        pos, quat = local(b)
        bones.append([b.name, bone_ids[b.parent.name] if b.parent else -1, pos, quat])
    return {
        "count": len(positions),
        "mesh": encode(data),
        "skin": encode(skin),
        "blink": encode(blink),
        "bones": bones,
    }


def local(b):
    # Root transform changes coordinates from Blender Z-up to game Y-up.
    # Children keep Blender's local bone axes for hierarchical interpolation.
    matrix = (b.parent.matrix.inverted() if b.parent else axes) @ b.matrix
    pos, q, _ = matrix.decompose()
    return [round(x, 6) for x in pos], [round(x, 6) for x in (q.x, q.y, q.z, q.w)]


def export():
    scene = bpy.context.scene
    scene.frame_set(0)
    models = {
        name.lower(): next(o for o in scene.objects if o.get("player") == name)
        for name in chosen
    }
    rigs = {
        key: next(o for o in root.children if o.type == "ARMATURE")
        for key, root in models.items()
    }
    data = {key: pack(model, rigs[key]) for key, model in models.items()}
    # Only the armatures and blink curves need evaluation during sampling.
    for obj in scene.objects:
        if obj.type == "MESH":
            obj.hide_viewport = True
    for take, start, length, step in [
        ("idle", IDLE, IDLE_LENGTH, 3),
        ("beat", BEAT, BEAT_LENGTH, 1),
    ]:
        tracks = {key: defaultdict(list) for key in data}
        for frame in range(length + 1):
            scene.frame_set(start + frame)
            for key, rig in rigs.items():
                if take == "idle":
                    # Preserve short blinks at the full scene frame rate.
                    data[key].setdefault("eyelids", []).append(round(rig["Blink"], 4))
                if frame % step:
                    continue
                for b in rig.pose.bones:
                    pos, quat = local(b)
                    tracks[key][b.name + ".position"].append(pos)
                    tracks[key][b.name + ".quaternion"].append(quat)
        for key, model_data in data.items():
            model_data[take] = {
                keyframe: [v for sample in series for v in sample]
                for keyframe, series in tracks[key].items()
                if any(s != series[0] for s in series)
            }
            model_data["seconds"] = IDLE_LENGTH / FPS
    print({k: v["count"] for k, v in data.items()})
    payload = json.dumps(data, separators=(",", ":"))
    (root / "assets/player-models.js").write_text(
        "// Generated from art/players.blend by art/export_players.py.\nconst playerModels = "
        + payload
        + "\n"
    )


export()
