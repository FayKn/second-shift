"""Equipment cabinets, built in their own scene for the three arenas."""

from math import pi
from pathlib import Path
import sys
import bpy

folder = Path(__file__).resolve().parent
if str(folder) not in sys.path:
    sys.path.insert(0, str(folder))
from kit import Kit, material


def build(scene):
    # Sections are octagons that fit the existing round cover and its flat jump cap.
    night = material('IT graphite', '18203a')
    slate = material('IT steel', '405175')
    porcelain = material('IT ceramic', 'fff4d9')
    stone = material('IT putty', 'b9b6b2')
    alloy = material('IT silver', 'c6d6ed')
    yellow = material('IT orange', 'ff871b')
    violet = material('IT indigo', '443783')
    blue = material('IT cabling', '28dbe6', True)
    pink = material('IT raspberry', 'fd477e', True)
    green = material('IT LED', '81ffb9', True)
    pulse = material('IT pulse', '19dbed', True)
    for i, name in enumerate(['Terminal', 'ScopeBench', 'Rack']):
        kit = Kit(scene, name)
        p = kit.root
        p['cabinet'] = name
        p.location.x = (i - 1) * 2.65
        shell = [porcelain, yellow, violet][i]
        edge = [stone, night, night][i]

        def casing(mat, base, top, w=0.94):
            a = 0.52 * w
            o = kit.plate(
                p,
                'Octagonal enclosure',
                mat,
                [(a, w), (w, a), (w, -a), (a, -w), (-a, -w), (-w, -a), (-w, a), (-a, w)],
                top - base,
                (0, (top + base) / 2, 0),
                min(0.022, (top - base) * 0.21),
            )
            o.rotation_euler.x = -pi / 2

        def block(mat, x, y, z, w, h, d=0.033, bevel=0):
            return kit.box(p, 'Panel', mat, (x, y, z), (w, h, d), bevel)

        casing(night, 0, 0.13, 0.98)
        casing(pulse, 0.13, 0.18, 0.96)
        casing(edge, 0.18, 2.52, 0.90)
        casing(shell, 0.18, 1.14)
        casing(shell, 1.17, 2.46)
        casing(edge, 2.46, 2.54, 0.955)
        casing(shell, 2.54, 2.57, 0.93)
        # Recessed rear service door and cooling fins on both sides.
        block(night, 0, 1.39, -0.944, 0.81, 1.91, 0.042, 0.016)
        for k in range(10):
            block(slate, 0, 1.56 + k * 0.073, -0.971, 0.7, 0.035)
        for k in range(3):
            block(alloy if k == 1 else shell, -0.16, 0.64 + k * 0.12, -0.97, 0.34, 0.065)
        for s in (-1, 1):
            block(edge, s * 0.943, 1.86, 0, 0.04, 0.89, 0.76, 0.012)
            for k in range(7):
                block(night if i == 0 else slate, s * 0.97, 1.57 + k * 0.095, 0, 0.029, 0.045, 0.58)
            block(night, s * 0.94, 0.7, 0, 0.063, 0.17, 0.75, 0.03)
            block(pulse, s * 0.977, 0.7, 0, 0.018, 0.052, 0.52)
        if i == 0:
            # Compact CRT, floppy drives, eject button and a keyboard shelf.
            block(stone, 0, 1.895, 0.933, 1.13, 0.97, 0.095, 0.044)
            block(night, 0, 1.895, 0.98, 1.03, 0.86, 0.084, 0.04)
            block(night, -0.12, 1.321, 0.945, 0.59, 0.071)
            block(green, 0.336, 1.322, 0.947, 0.073, 0.073)
            block(porcelain, 0, 1.115, 0.92, 1.05, 0.11, 0.21, 0.03)
            for row in range(2):
                for k in range(11):
                    block(
                        night if k == 10 else stone,
                        (k - 5) * 0.084,
                        1.181,
                        0.952 + row * 0.052,
                        0.073,
                        0.04,
                        0.044,
                        0.006,
                    )
            for y in [0.49, 0.83]:
                block(stone, 0, y, 0.946, 0.83, 0.26)
                block(night, -0.05, y, 0.967, 0.58, 0.047)
                block(blue, 0.308, y, 0.967, 0.045, 0.05)
            # Decorative note, dog-eared bottom corner.
            note = kit.plate(
                p,
                'Post-it',
                yellow,
                [(-0.12, 0.11), (0.12, 0.11), (0.12, -0.05), (0.06, -0.11), (-0.12, -0.11)],
                0.008,
                (0.445, 1.512, 1.033),
            )
            note.rotation_euler.y = -0.18
        elif i == 1:
            block(night, 0, 1.85, 0.939, 1.11, 1.06, 0.104, 0.04)
            block(slate, 0, 1.903, 0.991, 0.992, 0.75)
            for k in range(5):
                x = (k - 2) * 0.184
                kit.dial(
                    p,
                    'Gain',
                    porcelain if k < 4 else yellow,
                    (x, 1.42, 0.998),
                    0.065,
                    0.09,
                    12,
                    0.052,
                )
                block(night, x, 1.449, 1.046, 0.012, 0.031, 0.009)
            block(night, 0, 0.685, 0.94, 0.87, 0.79, 0.055, 0.024)
            for s, mat in [(-1, blue), (1, pink)]:
                for y in [0.46, 0.91]:
                    kit.dial(p, 'Probe socket', slate, (s * 0.25, y, 0.966), 0.092, 0.075)
                    kit.dial(p, 'Jack', mat, (s * 0.25, y, 1.019), 0.048, 0.067)
                kit.cable(
                    p,
                    'Patch lead',
                    mat,
                    [
                        (s * 0.25, 0.91, 1.04),
                        (s * 0.305, 0.78, 1.04),
                        (s * 0.348, 0.51, 1.028),
                        (s * 0.29, 0.385, 1.025),
                        (s * 0.25, 0.46, 1.04),
                    ],
                    0.021,
                )
            for k in range(4):
                block(pulse, 0, 0.56 + k * 0.089, 0.981, 0.18, 0.045)
        else:
            block(night, 0, 1.342, 0.935, 1.01, 2.198, 0.071, 0.032)
            for k in range(8):
                y = 0.415 + k * 0.204
                block(slate, 0, y, 0.984, 0.914, 0.173, 0.044, 0.012)
                for j in range(4):
                    block(night, -0.318 + j * 0.145, y, 1.01, 0.117, 0.11, 0.026)
                for j in range(3):
                    block(
                        [green, pulse, pink][(j + k // 2) % 3],
                        0.205 + j * 0.086,
                        y,
                        1.012,
                        0.045,
                        0.037,
                    )
            for k in range(3):
                x = -0.318 + k * 0.145
                y = 0.619 + 0.408 * k
                kit.cable(
                    p,
                    'Ethernet',
                    [blue, pink, yellow][k],
                    [
                        (x, y, 1.019),
                        (x + 0.046, y + 0.091, 1.066),
                        (x + 0.15, y + 0.085, 1.06),
                        (x + 0.145, y - 0.204, 1.02),
                    ],
                    0.014,
                )
            block(night, 0, 2.164, 0.986, 0.914, 0.439, 0.052)
    scene.view_layers[0].update()


def publish():
    scene = bpy.data.scenes.new('Office equipment')
    build(scene)
    bpy.data.libraries.write(str(folder / 'office.blend'), {scene}, fake_user=True, compress=True)
    return {coll.name: len(coll.objects) for coll in scene.collection.children}


if __name__ == '__main__':
    print(publish())
