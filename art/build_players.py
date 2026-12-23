"""Generate the editable casting scene. Run with Blender in background mode."""

import sys
from pathlib import Path

import bpy
from mathutils import Vector

folder = Path(__file__).resolve().parent
sys.path.insert(0, str(folder))
import costume
import player_rig
from casting import Figure, ink, milk, navy, teal
from faces import sculpt_head

# Skin, hair, hair highlights, trim, top, bottoms, irises.
cast = {
    "Miku": ("ffe2cf", "0bc7cc", "8dfdf2", teal, "c4d2e0", "22263d", "067c96"),
    "Teto": ("ffdcc7", "e62e53", "ff93a1", "ff5474", "506887", "415576", "c01d38"),
    "Pager": ("ffc49d", "292041", "ba8eff", "a578ff", "6347b6", "26213e", "6843b9"),
    "Cache": ("ffdfc5", "e9ba73", "fff7ce", "f55539", "ffefda", "653142", "a24526"),
    "Standby": ("ffd1b4", "9c3327", "ff9160", "ffc136", "24827b", "bf7443", "1f8470"),
}


def uniform(k):
    body = k.body
    skin, accent, shirt, pants = k.skin, k.accent, k.shirt, k.pants
    box, ball, bar, poly, section, path, lock = (
        k.box,
        k.ball,
        k.bar,
        k.poly,
        k.section,
        k.path,
        k.lock,
    )
    hoodie = k.name != "Cache"
    w = 0.952
    if hoodie:
        section(
            body,
            pants,
            [(-0.228, 0.161, 0.114), (-0.183, 0.192, 0.137), (-0.06, 0.185, 0.13)],
        )
        section(
            body,
            shirt,
            [
                (-0.169, 0.197 * w, 0.146),
                (-0.146, 0.212 * w, 0.152),
                (-0.097, 0.209 * w, 0.15),
                (-0.061, 0.218 * w, 0.153),
                (0.158, 0.194 * w, 0.15),
                (0.284, 0.209 * w, 0.15),
                (0.327, 0.182 * w, 0.13),
                (0.36, 0.1, 0.093),
            ],
        )
        section(body, shirt, [(-0.173, 0.198 * w, 0.148), (-0.13, 0.207 * w, 0.15)])
        # Fold the hood forward around the collar, with a second piped edge.
        section(
            body,
            shirt,
            [
                (0.239, 0.112, 0.102, 0, -0.091),
                (0.293, 0.175, 0.146, 0, -0.087),
                (0.361, 0.192, 0.14, 0, -0.068),
                (0.397, 0.145, 0.116, 0, -0.052),
                (0.404, 0.111, 0.095, 0, -0.026),
            ],
            name="Hood",
        )
        for s in (-1, 1):
            fold = [
                (s * 0.082, 0.394, -0.098),
                (s * 0.157, 0.363, -0.039),
                (s * 0.146, 0.342, 0.044),
                (s * 0.093, 0.319, 0.117),
                (s * 0.019, 0.24, 0.155),
            ]
            lock(
                body,
                shirt,
                [(*pt, r) for pt, r in zip(fold, [0.043, 0.051, 0.041, 0.039, 0.007])],
                0.72,
                n=16,
            )
            path(body, accent, [(x, y + 0.013, z + 0.016) for x, y, z in fold], 0.004)
            ball(body, ink, s * 0.086, 0.299, 0.148, 0.026, 0.026, 0.015)
            path(
                body,
                accent,
                [
                    (s * 0.09, 0.019, 0.158),
                    (s * 0.107, -0.01, 0.158),
                    (s * 0.134, -0.067, 0.158),
                ],
                0.004,
            )
        section(
            body,
            navy,
            [(-0.166, 0.2 * w, 0.148), (-0.157, 0.202 * w, 0.15)],
            name="Rib trim",
        )
        for s in (-1, 1):
            path(
                body,
                milk,
                [
                    (s * 0.086, 0.299, 0.157),
                    (s * 0.07, 0.203, 0.165),
                    (s * 0.086, 0.138, 0.161),
                ],
                0.005,
            )
            bar(
                body, accent, (s * 0.086, 0.14, 0.161), (s * 0.086, 0.121, 0.161), 0.007
            )
        poly(
            body,
            navy,
            0.152,
            [
                (-0.092, 0.025),
                (0.092, 0.025),
                (0.14, -0.066),
                (0.135, -0.108),
                (-0.135, -0.108),
                (-0.14, -0.066),
            ],
        )
    else:
        section(
            body,
            shirt,
            [
                (-0.09, 0.191, 0.138),
                (-0.036, 0.17 * w, 0.129),
                (0.069, 0.151 * w, 0.117),
                (0.204, 0.191 * w, 0.152, 0, 0.01),
                (0.274, 0.197 * w, 0.137),
                (0.324, 0.189 * w, 0.12),
                (0.372, 0.084, 0.085),
            ],
        )
    bar(body, skin, (0, 0.327, 0), (0, 0.514, 0), 0.067, 0.06)
    if not hoodie:
        section(
            body,
            shirt,
            [(0.325, 0.109, 0.106), (0.377, 0.089, 0.092), (0.404, 0.08, 0.08)],
        )
        for s in [-1, 1]:
            poly(
                body,
                milk,
                0.141,
                [(s * 0.13, 0.323), (s * 0.072, 0.233), (0, 0.321), (s * 0.068, 0.375)],
            )
        poly(
            body,
            accent,
            0.177,
            [
                (-0.018, 0.297),
                (0.018, 0.297),
                (0.048, -0.067),
                (0, -0.132),
                (-0.048, -0.067),
            ],
        )
        box(
            body,
            accent,
            0,
            0.31,
            0.168,
            0.061,
            0.061,
            0.035,
            b=0.012,
        )
    for s in (-1, 1):
        path(
            body,
            ink,
            [
                (s * 0.096, 0.36, 0.084),
                (s * 0.104, 0.298, 0.157),
                (s * 0.078, 0.219, 0.177),
                (0.017, 0.041, 0.19),
            ],
            0.008,
        )
    tag = k.pivot(body, "Pass", (0.017, -0.015, 0.194))
    tag.rotation_euler.y = -0.16
    box(tag, ink, 0, 0, -0.005, 0.113, 0.147, 0.014)
    box(tag, milk, 0, 0, 0, 0.104, 0.137, 0.012)
    box(tag, navy, 0, 0.066, 0.012, 0.024, 0.027, 0.009)
    for bar_id in range(10):
        box(
            tag,
            ink,
            -0.038 + 0.0084 * bar_id,
            -0.043,
            0.009,
            0.005 if bar_id % 3 else 0.002,
            0.014,
            0.003,
        )
    box(tag, accent, 0, 0.047, 0.009, 0.101, 0.027, 0.01)
    box(tag, ink, -0.02, 0, 0.01, 0.034, 0.04, 0.01)
    for j in range(2):
        box(tag, navy, 0.022, 0.005 - j * 0.02, 0.01, 0.032, 0.006, 0.008)
    # Elbows and wrists are landmarks on a continuous sleeve, in chest coordinates.
    poses = {
        "loose": ((0.254, 0.016, 0.027), (0.264, -0.226, 0.099)),
        "waist": ((0.37, 0.074, -0.039), (0.207, -0.028, 0.137)),
        "files": ((0.306, 0.021, 0.037), (0.22, -0.191, 0.191)),
        "coffee": ((0.31, 0.02, 0.025), (0.323, 0.085, 0.29)),
    }
    arms = {
        "Pager": ("waist", "coffee"),
        "Cache": ("files", "loose"),
        "Standby": ("coffee", "waist"),
    }
    for s, pose in zip((-1, 1), arms[k.name], strict=True):
        arm = k.pivot(body, "Arm" + str(s))
        shoulder = Vector((s * (0.188 * w), 0.29, 0))
        arm["shoulder"] = tuple(shoulder)
        elbow, wrist = [Vector((x * s, y, z)) for x, y, z in poses[pose]]
        lock(
            arm,
            shirt,
            [
                (*(shoulder + Vector((-s * 0.055, 0.034, 0))), 0.041),
                (*shoulder, 0.072),
                (*shoulder.lerp(elbow, 0.34), 0.081),
                (*shoulder.lerp(elbow, 0.72), 0.068),
                (*shoulder.lerp(elbow, 0.83), 0.077),
                (*shoulder.lerp(elbow, 0.918), 0.075),
                (*shoulder.lerp(elbow, 1), 0.067),
            ],
            1.04,
            n=20,
        )
        r = 0.06
        lock(
            arm,
            shirt,
            [
                (
                    *shoulder.lerp(elbow, 0.76),
                    0.068,
                ),
                (*elbow, 0.076),
                (*elbow.lerp(wrist, 0.31), 0.073),
                (*elbow.lerp(wrist, 0.72), r + 0.008),
                (*elbow.lerp(wrist, 0.82), r + 0.009),
                (*elbow.lerp(wrist, 0.91), r),
                (*wrist, r * 0.91),
            ],
            1.04,
            n=20,
        )
        bar(arm, accent, elbow.lerp(wrist, 0.872), wrist, r * 1.08, r)
        bar(
            arm,
            ink,
            elbow.lerp(wrist, 0.908),
            elbow.lerp(wrist, 0.941),
            r * 1.073,
            r * 1.06,
        )
        if hoodie:
            for f in range(3):
                a = shoulder.lerp(elbow, 0.28 + f * 0.08)
                b = shoulder.lerp(elbow, 0.317 + f * 0.08)
                bar(arm, accent if f != 1 else milk, a, b, 0.084, 0.085)
        hand = k.pivot(arm, "Hand", tuple(wrist))
        # Open hands follow the forearm. Curled fingers wrap around cups and folders.
        if pose in ("waist", "loose"):
            hand.rotation_euler.y = -s * (-0.88 if pose == "waist" else 0.08)
        if pose == "files":
            # Palm below the board, fingers curling over its bottom lip.
            ball(hand, skin, 0, -0.004, 0.05, 0.101, 0.066, 0.104)
            for f in range(4):
                dx = (f - 1.5) * 0.021
                lock(
                    hand,
                    skin,
                    [
                        (dx, -0.012, 0.059, 0.014),
                        (dx, 0.004, 0.094, 0.013),
                        (dx, 0.045, 0.099, 0.012),
                        (dx, 0.077 - 0.006 * abs(f - 1), 0.093, 0.009),
                    ],
                    1,
                )
            lock(
                hand,
                skin,
                [
                    (-s * 0.021, 0, 0.033, 0.021),
                    (-s * 0.056, 0.015, 0.05, 0.019),
                    (-s * 0.071, 0.036, 0.076, 0.011),
                ],
                1,
            )
        elif pose == "coffee":
            grip = 0.069
            ball(hand, skin, s * grip, -0.01, 0.036, 0.06, 0.098, 0.094)
            for f in range(4):
                y = 0.025 - 0.022 * f
                lock(
                    hand,
                    skin,
                    [
                        (s * grip, y, 0.057, 0.014),
                        (s * grip, y, 0.097, 0.012),
                        (s * grip * 0.65, y, 0.073 + grip * 0.91, 0.012),
                        (s * grip * 0.24, y, 0.082 + grip, 0.009),
                    ],
                    1,
                )
            lock(
                hand,
                skin,
                [
                    (s * grip, 0, 0.022, 0.021),
                    (0, 0.021, 0.004, 0.018),
                    (-s * grip * 0.68, 0.03, 0.03, 0.01),
                ],
                1,
            )
        else:
            section(
                hand,
                skin,
                [
                    (-0.077, 0.038, 0.019, 0, 0.015),
                    (-0.052, 0.042, 0.024, 0, 0.015),
                    (-0.025, 0.036, 0.023, 0, 0.014),
                    (0.021, 0.032, 0.026, 0, 0.009),
                ],
                n=20,
                name="Palm",
            )
            for f in range(4):
                dx = (f - 1.5) * 0.021 * s
                length = [0.064, 0.075, 0.069, 0.052][f]
                lock(
                    hand,
                    skin,
                    [
                        (dx, -0.061, 0.014, 0.013),
                        (dx, -0.092, 0.014, 0.012),
                        (dx * 1.12, -0.06 - length, 0.027, 0.01),
                        (dx * 1.12, -0.065 - length, 0.03, 0.004),
                    ],
                    1,
                )
            lock(
                hand,
                skin,
                [
                    (-s * 0.026, -0.023, 0.022, 0.021),
                    (-s * 0.045, -0.048, 0.038, 0.017),
                    (-s * 0.051, -0.073, 0.058, 0.009),
                ],
                1,
            )
        if pose == "files":
            book = k.pivot(body, "Folio", (s * 0.213, 0.044, 0.229))
            book.rotation_euler.z = s * 0.235
            book.rotation_euler.y = s * 0.10
            box(book, navy, 0, 0, 0, 0.291, 0.40, 0.033, b=0.011)
            box(book, accent, 0, 0, 0.021, 0.278, 0.389, 0.012)
            box(book, milk, 0, 0.008, 0.032, 0.236, 0.332, 0.008)
            for j in range(6):
                box(
                    book,
                    navy,
                    -0.012,
                    0.108 - j * 0.037,
                    0.039,
                    0.159,
                    0.007,
                    0.004,
                )
                box(
                    book,
                    accent,
                    0.086,
                    0.108 - j * 0.037,
                    0.039,
                    0.015,
                    0.013,
                    0.004,
                )
            box(book, "be9864", 0, 0.178, 0.043, 0.115, 0.049, 0.015)
        if pose == "coffee":
            bar(hand, milk, (0, -0.072, 0.075), (0, 0.117, 0.075), 0.064, 0.084)
            bar(hand, "914837", (0, -0.03, 0.075), (0, 0.064, 0.075), 0.072, 0.084)
            bar(hand, ink, (0, 0.117, 0.075), (0, 0.139, 0.075), 0.091)
            bar(hand, accent, (0, -0.024, 0.075), (0, 0.047, 0.075), 0.077, 0.084, 32)
            ball(hand, milk, 0, 0.013, 0.157, 0.052, 0.052, 0.012)
            box(hand, ink, -0.004, 0.012, 0.164, 0.009, 0.031, 0.003, -0.44)
            box(hand, ink, 0.01, 0.012, 0.164, 0.009, 0.031, 0.003, -0.44)
            bar(hand, navy, (0, 0.139, 0.075), (0, 0.15, 0.075), 0.081, 0.078, 32)


def build(scene, i, name):
    k = Figure(scene, name, i, *cast[name])
    k.root.location.x = [-2.7, -1.03, 0.12, 1.1, 2.1][i]
    shift = [-0.048, -0.055, 0.046, -0.025, 0.043][i]
    hip = k.pivot(k.root, "Hip", (shift, 0, 0))
    costume.legs(k, hip, shift)
    k.body = k.pivot(hip, "Chest", (0, 1.128, 0))
    k.body.rotation_euler.y = (
        -0.068 if name == "Miku" else 0.058 if name == "Teto" else shift * 1.8
    )
    k.body.rotation_euler.z = (
        -0.175 if name == "Miku" else 0.105 if name == "Teto" else -0.07
    )
    if name in ("Miku", "Teto", "Cache"):
        costume.skirt(k)
    if name in ("Miku", "Teto"):
        costume.tunic(k)
        for s in (-1, 1):
            costume.sleeve(k, s)
    else:
        uniform(k)
    sculpt_head(k)
    player_rig.animate(k)
    return sum(len(o.data.vertices) for o in k.collection.objects if o.type == "MESH")


def publish():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.name = "Players"
    player_rig.configure(sc)
    counts = {n: build(sc, i, n) for i, n in enumerate(cast)}
    sc.frame_set(0)
    sc.view_settings.view_transform = "Standard"
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.overlay.show_overlays = False
            view.shading.type = "MATERIAL"
            view.shading.show_cavity = True
            view.shading.cavity_type = "WORLD"
            view.region_3d.view_location = (-0.44, 0, 1)
            view.region_3d.view_rotation = (0.777, 0.629, 0, 0)
            view.region_3d.view_distance = 5.65
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(folder / "players.blend"), compress=True)
    return counts


if __name__ == "__main__":
    print(publish())
