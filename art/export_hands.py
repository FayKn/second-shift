"""Pack first-person viewmodel hands from art/hands.blend into assets/player-hands.js."""

import base64
import json
import struct
from math import cos, sin, sqrt
from pathlib import Path

import bpy
from mathutils import Color, Matrix, Vector
from mathutils.bvhtree import BVHTree

root = Path(__file__).resolve().parents[1]
graph = bpy.context.evaluated_depsgraph_get()
axes = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))


def samples():
    for i in range(24):
        y = (i + 0.5) / 12 - 1
        radius = sqrt(1 - y * y)
        yield Vector((radius * cos(i * 2.39996), y, radius * sin(i * 2.39996)))


directions = list(samples())


def occlusion(tree, point, normal):
    origin = point + normal * 0.0015
    hit = 0.0
    for direction in directions:
        weight = direction.dot(normal)
        if weight <= 0:
            continue
        distance = tree.ray_cast(origin, direction, 0.085)[3]
        if distance is not None:
            hit += weight * (1 - distance / 0.085)
    return min(1.0, hit / 6.5)


def encode(data):
    return base64.b64encode(data).decode()


def influence(part, vertex, bone_ids):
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


def local(b):
    matrix = (b.parent.matrix.inverted() if b.parent else axes) @ b.matrix
    pos, q, _ = matrix.decompose()
    return [round(x, 6) for x in pos], [round(x, 6) for x in (q.x, q.y, q.z, q.w)]


def pack(model, rig):
    positions = []
    normals = []
    colors = []
    faces = []
    skin = bytearray()
    bone_ids = {b.name: i for i, b in enumerate(rig.pose.bones)}
    origin = axes @ model.matrix_world.inverted()

    for part in sorted(model.children_recursive, key=lambda obj: obj.name):
        if part.type != "MESH" or part.get("reference"):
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
        for v in geo.vertices:
            positions.append(transform @ v.co)
            normals.append((rotation @ v.normal).normalized())
            skin.extend(influence(part, v, bone_ids))
        faces.extend(
            tuple(offset + i for i in tri.vertices) for tri in geo.loop_triangles
        )
        ev.to_mesh_clear()

    if len(positions) > 65536:
        raise ValueError(f"{model.name} exceeds 16-bit index limit")

    tree = BVHTree.FromPolygons(positions, faces, all_triangles=True)
    data = bytearray()
    for pos, normal, color in zip(positions, normals, colors, strict=True):
        ao = occlusion(tree, pos, normal)
        data.extend(
            struct.pack(
                "<hhhbbbBBB",
                *(max(-32767, min(32767, round(x * 10000))) for x in pos),
                *(max(-127, min(127, round(x * 127))) for x in normal),
                *(
                    round(255 * min(1, max(0, c)) * (1 - ao * d))
                    for c, d in zip(color, (0.28, 0.34, 0.24))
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
        "bones": bones,
    }


def export():
    scene = bpy.context.scene
    scene.frame_set(0)
    out = {}
    for obj in sorted(scene.objects, key=lambda o: o.name):
        char = obj.get("hand_character")
        weapon = obj.get("hand_weapon")
        if not char or not weapon:
            continue
        rig = next(o for o in obj.children if o.type == "ARMATURE")
        out.setdefault(char, {})[weapon] = pack(obj, rig)
    summary = {c: {w: d["count"] for w, d in ws.items()} for c, ws in out.items()}
    print("Exported viewmodel hands:", summary)
    payload = json.dumps(out, separators=(",", ":"))
    (root / "assets/player-hands.js").write_text(
        "// Generated from art/hands.blend by art/export_hands.py.\nconst playerHands = "
        + payload
        + "\n"
    )


if __name__ == "__main__":
    export()
