"""Pack the five chosen Blender models as indexed smooth meshes for offline play."""

import base64
import json
import struct
from pathlib import Path

import bpy
from mathutils import Matrix

root = Path(__file__).resolve().parents[1]
graph = bpy.context.evaluated_depsgraph_get()
axes = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
chosen = {"Pager": 5, "Cache": 7, "Standby": 10, "Miku": 1, "Teto": 2}


def pack(model):
    # All pieces share a single draw call. XYZ at 0.1 mm resolution, unit
    # normals, then an sRGB color, followed by little-endian triangle indices.
    vertices = bytearray()
    indices = bytearray()
    origin = axes @ model.matrix_world.inverted()
    for part in sorted(model.children_recursive, key=lambda obj: obj.name):
        if part.type != "MESH":
            continue
        ev = part.evaluated_get(graph)
        geo = ev.to_mesh()
        geo.calc_loop_triangles()
        transform = origin @ ev.matrix_world
        rotation = transform.to_3x3().inverted().transposed()
        color = bytes.fromhex(geo.materials[0].name.split()[-1])
        offset = len(vertices) // 12
        for v in geo.vertices:
            pos = transform @ v.co
            normal = (rotation @ v.normal).normalized()
            vertices.extend(
                struct.pack(
                    "<hhhbbb",
                    *(round(x * 10000) for x in pos),
                    *(round(x * 127) for x in normal),
                )
            )
            vertices.extend(color)
        for tri in geo.loop_triangles:
            indices.extend(struct.pack("<HHH", *(offset + i for i in tri.vertices)))
        ev.to_mesh_clear()
    return [len(vertices) // 12, base64.b64encode(vertices + indices).decode()]


models = {
    o["player"]: o for o in bpy.context.scene.objects if o.get("player") in chosen
}
data = {name.lower(): pack(models[name]) for name in chosen}
for name, number in chosen.items():
    image = root / f"auditions/portraits/{number:02}-0.webp"
    data[name.lower()].append(
        "data:image/webp;base64," + base64.b64encode(image.read_bytes()).decode()
    )
print({k: v[0] for k, v in data.items()})
(root / "assets/player-models.js").write_text(
    "const playerModels = " + json.dumps(data) + "\n"
)
