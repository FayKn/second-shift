"""Render isolated transparent player portraits for the preview, from players.blend."""

import math
import runpy
import sys
from pathlib import Path

import bpy
from mathutils import Vector

folder = Path(__file__).resolve().parent
sc = bpy.context.scene
names = runpy.run_path(str(folder / "players.py"))["names"]
sc.render.engine = "CYCLES"
sc.cycles.samples = 6
sc.cycles.max_bounces = 2
sc.cycles.use_denoising = True
sc.view_settings.view_transform = "Standard"
sc.render.film_transparent = True
sc.render.resolution_percentage = 100
sc.render.resolution_x = 672
sc.render.resolution_y = 840
sc.render.image_settings.file_format = "WEBP"
sc.render.image_settings.quality = 89
sc.world = bpy.data.worlds.new("Studio fill")
sc.world.color = (0.64, 0.67, 0.78)


def light(name, position, color, power, size):
    data = bpy.data.lights.new(name, "AREA")
    o = bpy.data.objects.new(name, data)
    sc.collection.objects.link(o)
    o.location = position
    o.rotation_euler = (
        (Vector((0, 0, 1.1)) - o.location).to_track_quat("-Z", "Y").to_euler()
    )
    data.color = color
    data.energy = power
    data.shape = "DISK"
    data.size = size


light("Key", (-3, -4, 5), (1, 0.87, 0.8), 195, 3.4)
light("Bounce", (1, -3, 1.35), (1, 0.94, 0.91), 83, 3.8)
light("Rim", (1.6, 2.4, 3.8), (0.65, 0.88, 1), 320, 2.3)
cam = bpy.data.objects.new("Portrait", bpy.data.cameras.new("Portrait"))
sc.collection.objects.link(cam)
sc.camera = cam
cam.data.type = "ORTHO"
cam.data.ortho_scale = 2.22
models = {o["player"]: o for o in sc.objects if "player" in o}
for obj in models.values():
    obj.location = (0, 0, 0)
    obj.hide_render = True
out = folder.parent / "auditions" / "portraits"
out.mkdir(exist_ok=True)
for j, angle in enumerate([-0.16, 0.69]):
    for i, name in enumerate(names):
        if "--" in sys.argv and name not in sys.argv[sys.argv.index("--") + 1 :]:
            continue
        typing = name == "Fay" and j == 1
        view = -1.14 if typing else angle
        cam.location = (
            math.sin(view) * 6,
            -math.cos(view) * 6,
            3.35 if typing else 1.58,
        )
        cam.rotation_euler = (
            (Vector((0, 0, 1.043)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        )
        model = models[name]
        model.hide_render = False
        for o in model.children_recursive:
            o.hide_render = False
        for other in models.values():
            if other != model:
                for o in other.children_recursive:
                    o.hide_render = True
        sc.render.filepath = str(out / f"{i + 1:02d}-{j}.webp")
        bpy.ops.render.render(write_still=True)
        model.hide_render = True
