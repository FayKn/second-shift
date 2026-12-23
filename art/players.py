"""Standalone casting session. All dimensions in metres, Y up. Run with Blender."""

import sys
from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

folder = Path(__file__).resolve().parent
sys.path.insert(0, str(folder))
from kit import Kit, material

names = [
    "Miku",
    "Teto",
    "Fay",
    "Patch",
    "Pager",
    "Kernel",
    "Cache",
    "Pixel",
    "Root",
    "Standby",
]
ink = "171835"
milk = "fff7eb"
navy = "26324c"
teal = "09c8c0"
rose = "f53b61"
gold = "ffb62b"
blue = "4975fa"
palette = {}


def textile():
    # A seamless teal daisy repeat, UV mapped over the blouse and both sleeves.
    import numpy as np

    y, x = np.mgrid[0:384, 0:384] / 384
    img = np.ones((384, 384, 4), dtype=np.float32)
    img[:, :, :3] = [1, 0.965, 0.889]
    for u, v, angle in [(0.24, 0.22, 0.21), (0.74, 0.72, 0.56)]:
        dx = x - u
        dy = y - v
        for j in range(6):
            a = angle + j * tau / 6
            petal = ((dx * cos(a) + dy * sin(a) - 0.11) / 0.106) ** 2 + (
                (dy * cos(a) - dx * sin(a)) / 0.064
            ) ** 2 < 1
            img[petal, :3] = [0.02, 0.42, 0.49] if j % 2 else [0.02, 0.57, 0.60]
        img[dx**2 + dy**2 < 0.056**2, :3] = [1, 0.665, 0.15]
    for u, v in [(0.26, 0.705), (0.76, 0.205)]:
        dx = x - u
        dy = y - v
        for sign in (-1, 1):
            img[
                ((dx + 0.5 * dy - sign * 0.075) / 0.093) ** 2
                + ((dy - 0.5 * dx) / 0.049) ** 2
                < 1,
                :3,
            ] = [0.033, 0.32, 0.4]
    image = bpy.data.images.new("Teal daisies", width=384, height=384)
    image.pixels.foreach_set(img.ravel())
    image.pack()
    m = material("Printed cotton", "fff6dc")
    tex = m.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = image
    m.node_tree.links.new(
        tex.outputs["Color"],
        m.node_tree.nodes.get("Principled BSDF").inputs["Base Color"],
    )
    return m


def paint(c):
    if c not in palette:
        palette[c] = textile() if c == "print" else material("Cast " + c, c)
    return palette[c]


def build(scene, i):
    k = Kit(scene, names[i])
    root = k.root
    root["player"] = names[i]
    root.location.x = (i % 5 - 2) * 1.95
    root.location.y = (i // 5) * 2.1
    skin = [
        "ffdbc2",
        "ffd0b5",
        "ffce98",
        "99513a",
        "f6b08c",
        "b56a47",
        "ffdfc5",
        "894732",
        "e6a680",
        "ffcfaa",
    ][i]
    hair = [
        "12bacc",
        "d62b53",
        "79351d",
        "30203d",
        "201c36",
        "23172c",
        "f4e3ba",
        "2b2034",
        "313459",
        "8e3627",
    ][i]
    shine = [
        "65f7eb",
        "ff637d",
        "bc6029",
        "634060",
        "524870",
        "59403f",
        "fff3d4",
        "6d4357",
        "adb5d3",
        "df6736",
    ][i]
    accent = [
        teal,
        rose,
        "08999e",
        "ff8025",
        "8b69f8",
        "97de48",
        "f55539",
        "f569c4",
        "00c5e1",
        "ffc136",
    ][i]
    shirt = [
        milk,
        "425571",
        "fff6dc",
        accent,
        "5745a7",
        navy,
        "ffefda",
        "fff0b1",
        "213459",
        "33807b",
    ][i]
    pants = [
        navy,
        navy,
        "234074",
        navy,
        "26213e",
        "58644d",
        "5e3647",
        "713458",
        "161d35",
        "be7443",
    ][i]
    eye = [
        "068aab",
        "cb2242",
        "296564",
        "96571c",
        "6444ae",
        "37633e",
        "9f4528",
        "8a4823",
        "30486d",
        "1f8470",
    ][i]

    diva_role = i < 2
    slim = i not in (3, 5, 8)
    hoodie = i in (3, 4, 5, 7, 9)

    def smooth(o):
        for f in o.data.polygons:
            f.use_smooth = True
        return o

    def ball(p, c, x, y, z, w, h, d, n=16):
        rows = [
            (sin(t) * h * 0.5, cos(t) * w * 0.5, cos(t) * d * 0.5)
            for t in [-1.56 + j * 3.12 / 18 for j in range(19)]
        ]
        return smooth(k.lathe(p, "Oval", paint(c), (x, y, z), rows, max(n, 28)))

    def box(p, c, x, y, z, w, h, d, r=0, b=0.004):
        o = k.box(
            p, "Panel", paint(c), (x, y, z), (w, h, d), min(b, w / 3, h / 3, d / 3), r
        )
        if o.modifiers:
            o.modifiers[0].segments = 4
        return o

    def poly(p, c, z, xy, d=0.01):
        return k.plate(p, "Cut", paint(c), xy, d, (0, 0, z), min(d * 0.32, 0.003))

    def bar(p, c, a, b, r, e=None, n=9):
        o = k.post(p, "Link", paint(c), a, b, r, max(n, 20), e)
        for f in o.data.polygons:
            f.use_smooth = len(f.vertices) == 4
        return o

    def interpolate(points, steps):
        for j in range(len(points) - 1):
            a, b, c, d = (
                points[max(0, min(len(points) - 1, m))]
                for m in (j - 1, j, j + 1, j + 2)
            )
            for q in range(steps):
                t = q / steps
                yield tuple(
                    y
                    + 0.5
                    * t
                    * (
                        z
                        - x
                        + t * (2 * x - 5 * y + 4 * z - w + t * (3 * y - 3 * z + w - x))
                    )
                    for x, y, z, w in zip(a, b, c, d)
                )
        yield points[-1]

    def lock(p, c, points, thick=0.65):
        # Parallel transport prevents twists where a curl doubles back.
        pts = list(interpolate(points, 5 if len(points) < 20 else 2))
        verts = []
        faces = []
        n = 16
        depth = Vector((0, 0, 1))
        for j, (x, y, z, r) in enumerate(pts):
            t = (
                Vector(pts[min(j + 1, len(pts) - 1)][:3])
                - Vector(pts[max(0, j - 1)][:3])
            ).normalized()
            side = t.cross(depth)
            if side.length < 1e-5:
                side = t.orthogonal()
            side.normalize()
            depth = side.cross(t).normalized()
            for m in range(n):
                theta = tau * m / n
                verts.append(
                    Vector((x, y, z))
                    + max(0.0003, r) * (side * cos(theta) + depth * thick * sin(theta))
                )
                if j:
                    v = (j - 1) * n + m
                    u = (j - 1) * n + (m + 1) % n
                    faces.append((v, v + n, u + n, u))
        faces.extend(
            [tuple(range(n)), tuple(reversed(range(len(verts) - n, len(verts))))]
        )
        return smooth(k.mesh(p, "Sweep", paint(c), verts, faces))

    def path(p, c, pts, r):
        return lock(p, c, [(*v, r) for v in pts], 1)

    def ring(p, c, x, y, z, r, w, ys=1):
        path(
            p,
            c,
            [
                (x + r * cos(j * tau / 32), y + r * ys * sin(j * tau / 32), z)
                for j in range(33)
            ],
            w,
        )

    def section(p, c, rows, pleat=0, open_hem=False):
        # Horizontal fitted rings. Optional lateral and depth offsets follow the pose.
        vs = []
        fs = []
        uv = []
        rows = [tuple(row) + (0,) * (5 - len(row)) for row in rows]
        n = 144 if pleat else 40
        for j, (y, w, d, x, z) in enumerate(interpolate(rows, 4)):
            for q in range(n):
                a = tau * (q / n - 0.5)
                fold = 1 + pleat * (0.68 * sin(a * 18) + 0.32 * sin(a * 36))
                vs.append((x + w * sin(a) * fold, y, z + d * cos(a) * fold))
                uv.append((q / n, y))
                if j:
                    v = (j - 1) * n + q
                    u = (j - 1) * n + (q + 1) % n
                    fs.append((v, u, u + n, v + n))
        if not open_hem:
            fs.append(tuple(reversed(range(n))))
        fs.append(tuple(range(len(vs) - n, len(vs))))
        obj = smooth(k.mesh(p, "Tailoring", paint(c), vs, fs))
        if c == "print":
            tex = obj.data.uv_layers.new(name="Cloth")
            for f in obj.data.polygons:
                wrap = any(v % n == n - 1 for v in f.vertices)
                for idx in f.loop_indices:
                    u, v = uv[obj.data.loops[idx].vertex_index]
                    tex.data[idx].uv = (
                        (1 if wrap and u == 0 else u) * (4 if p == body else 2),
                        v * 3.2,
                    )
        return obj

    # Upright figures with relaxed knees and a consistent shoe contact plane.
    shift = [-0.063, -0.055, -0.02, 0.024, 0.046, -0.034, -0.025, -0.03, 0.026, 0.043][
        i
    ]
    hip = k.pivot(root, "Hip", (shift, 0, 0))
    skirt = i in (0, 1, 6, 7)
    for s in (-1, 1):
        stance = [0.252, 0.17, 0.122, 0.216, 0.118, 0.185, 0.126, 0.184, 0.174, 0.148][
            i
        ]
        x = s * stance - shift
        z = 0.069 if (s == 1) == (i % 2 == 1) else -0.055
        lift = [0.005, 0.086, 0, 0, 0.014, 0, 0, 0.064, 0, 0.003][i] if s > 0 else 0
        if lift > 0.03:
            z = -0.27
        if i == 0 and s == 1:
            z = -0.126
        if i == 0 and s == -1:
            z = 0.014
        leg = k.pivot(hip, "Leg" + str(s))
        knee = (x + s * 0.092) * 0.5 + shift * 0.5
        if lift > 0.02:
            knee -= 0.058
        forward = 0.045 + z * 0.44 + lift * 1.72
        ankle = 0.102 + lift

        def legrow(
            y, r, d=1, *, knee=knee, s=s, forward=forward, ankle=ankle, x=x, z=z
        ):
            if y >= 0.54:
                blend = (y - 0.54) / 0.476
                xx = knee + (s * 0.094 - knee) * blend
                zz = forward * (1 - blend)
            else:
                blend = (y - ankle) / (0.54 - ankle)
                xx = x + (knee - x) * blend
                zz = z + (forward - z) * blend
            return (y, r, r * d, xx, zz)

        if skirt:
            top = 0.745 if diva_role else 0.65
            section(
                leg,
                skin,
                [
                    legrow(top - 0.008, 0.074 if diva_role else 0.067),
                    legrow(0.798, 0.083),
                    legrow(0.872, 0.095),
                    legrow(1.015, 0.091),
                ],
            )
            section(
                leg,
                ink,
                [
                    legrow(ankle - 0.024, 0.05),
                    legrow(ankle + 0.063, 0.042),
                    legrow(0.286, 0.052),
                    legrow(0.386, 0.063),
                    legrow(0.48, 0.054),
                    legrow(0.54, 0.058),
                    legrow(0.583, 0.063),
                    legrow(top, 0.085 if diva_role else 0.078),
                ],
            )
            if diva_role:
                section(leg, accent, [legrow(top - 0.016, 0.086), legrow(top, 0.086)])
        else:
            width = 1 if slim else 1.15
            section(
                leg,
                pants,
                [
                    legrow(0.10, 0.055),
                    legrow(0.177, 0.066),
                    legrow(0.224, 0.06),
                    legrow(0.38, 0.073),
                    legrow(0.5, 0.071),
                    legrow(0.54, 0.075),
                    legrow(0.576, 0.071),
                    legrow(0.727, 0.091),
                    legrow(0.905, 0.098 * width),
                    legrow(1.022, 0.099 * width),
                ],
            )
            section(
                leg,
                "435472" if i != 9 else "9b573d",
                [legrow(0.138, 0.067), legrow(0.155, 0.071), legrow(0.19, 0.069)],
            )
        shoe = k.pivot(leg, "Shoe", (x, ankle, z))
        shoe.rotation_euler.z = s * 0.16
        shoe.rotation_euler.x = lift * 6
        leather = ink if skirt or i == 8 else "703b28" if i == 2 else milk
        section(
            shoe,
            leather,
            [
                (-0.09, 0.064, 0.125, 0, 0.044),
                (-0.066, 0.068, 0.129, 0, 0.046),
                (-0.037, 0.065, 0.114, 0, 0.038),
                (-0.01, 0.058, 0.081, 0, 0.008),
                (0.021, 0.055, 0.06),
                (0.053, 0.056, 0.06),
            ],
        )
        section(
            shoe,
            accent if skirt else ink,
            [
                (-0.102, 0.064, 0.128, 0, 0.044),
                (-0.095, 0.068, 0.132, 0, 0.044),
                (-0.081, 0.068, 0.133, 0, 0.044),
                (-0.078, 0.066, 0.131, 0, 0.044),
            ],
        )
        for j in range(3):
            box(
                shoe,
                navy if diva_role else "acb3bc",
                0,
                -0.013 - j * 0.013,
                0.084 + j * 0.023,
                0.069,
                0.009,
                0.012,
            )
    body = k.pivot(hip, "Chest", (0, 1.14, 0))
    body.rotation_euler.y = -0.152 if i == 0 else shift * 1.8
    if skirt:
        hem = -0.301 if i != 6 else -0.391
        section(
            body,
            pants,
            [
                (hem, 0.289, 0.187),
                (hem + 0.036, 0.28, 0.181),
                (-0.139, 0.225, 0.161),
                (-0.067, 0.191, 0.144),
            ],
            0.052,
        )
        section(body, pants, [(-0.102, 0.224, 0.165), (-0.056, 0.197, 0.149)])
        section(
            body,
            accent,
            [(hem - 0.003, 0.29, 0.188), (hem + 0.019, 0.285, 0.186)],
            0.052,
        )
        if i == 0:
            for j in range(-4, 5):
                ang = (j + 0.2) * tau / 18
                for m in range(3):
                    box(
                        body,
                        "c3e3ed",
                        0.288 * sin(ang),
                        hem + 0.039 + m * 0.011,
                        0.188 * cos(ang),
                        0.023,
                        0.005,
                        0.01,
                    ).rotation_euler.z = ang
    else:
        section(
            body,
            pants,
            [(-0.228, 0.161, 0.114), (-0.183, 0.192, 0.137), (-0.06, 0.185, 0.13)],
        )
    w = 0.92 if diva_role else 1 if slim else 1.13
    base = "print" if i == 2 else shirt
    if hoodie and not skirt:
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
        ball(body, shirt, 0, 0.316, -0.074, 0.47, 0.165, 0.357)
        for s in (-1, 1):
            path(
                body,
                milk,
                [
                    (s * 0.086, 0.299, 0.147),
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
        hemrows = (
            [(-0.09, 0.191, 0.138)]
            if skirt
            else [(-0.151, 0.214 * w, 0.15), (-0.138, 0.216 * w, 0.15)]
        )
        section(
            body,
            base,
            [
                *hemrows,
                (-0.036, 0.17 * w, 0.129),
                (0.069, 0.151 * w if i != 2 else 0.174, 0.117),
                (0.204, 0.191 * w, 0.152, 0, 0.01),
                (0.274, 0.197 * w, 0.137),
                (0.324, 0.189 * w, 0.12),
                (0.372, 0.084, 0.085),
            ],
        )
    if i == 0:
        # Split tails of the tunic sit over the pleats and taper toward the tie.
        flare = section(
            body,
            milk,
            [
                (-0.181, 0.27, 0.198),
                (-0.13, 0.242, 0.183),
                (-0.066, 0.208, 0.16),
                (-0.025, 0.168, 0.13),
            ],
            open_hem=True,
        )
        for v in flare.data.vertices:
            if v.co.y < 0:
                v.co.z += (
                    max(0, 1 - abs(v.co.x) / 0.13) * max(0, -v.co.z - 0.055) * 0.57
                )
        trim = [(v.co.x, v.co.z, -v.co.y) for v in list(flare.data.vertices)[:40]]
        path(body, teal, trim + [trim[0]], 0.005)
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
                milk if i != 1 else navy,
                0.141,
                [(s * 0.13, 0.323), (s * 0.072, 0.233), (0, 0.321), (s * 0.068, 0.375)],
            )
        if i == 2:
            path(
                body,
                "267379",
                [
                    (0, 0.323, 0.145),
                    (0, 0.205, 0.168),
                    (0, 0.07, 0.124),
                    (0, -0.034, 0.137),
                    (0, -0.149, 0.159),
                ],
                0.004,
            )
            for y, z in [
                (0.29, 0.156),
                (0.203, 0.167),
                (0.106, 0.14),
                (0.01, 0.136),
                (-0.083, 0.154),
            ]:
                ball(body, navy, 0, y, z, 0.016, 0.016, 0.01)
        else:
            poly(
                body,
                accent,
                0.209 if i == 0 else 0.177,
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
                0.177 if i == 0 else 0.168,
                0.061,
                0.061,
                0.035,
                b=0.012,
            )
            if i == 1:
                for j in range(5):
                    ball(body, ink, 0, 0.245 - 0.077 * j, 0.191, 0.018, 0.018, 0.013)
                for s in [-1, 1]:
                    box(body, navy, s * 0.106, 0.18, 0.142, 0.077, 0.082, 0.022)
            if i == 0:
                for j in range(2):
                    box(
                        body,
                        navy,
                        0,
                        -0.032 - 0.019 * j,
                        0.22,
                        0.075,
                        0.009,
                        0.011,
                        -0.11,
                    )
    if i > 2:
        for s in (-1, 1):
            path(
                body,
                ink,
                [
                    (s * 0.117, 0.349, 0.104),
                    (s * 0.104, 0.298, 0.147),
                    (s * 0.078, 0.219, 0.177),
                    (0.017, 0.041, 0.19),
                ],
                0.008,
            )
        tag = k.pivot(body, "Pass", (0.017, -0.015, 0.194))
        tag.rotation_euler.y = -0.16
        box(tag, milk, 0, 0, 0, 0.104, 0.137, 0.012)
        box(tag, accent, 0, 0.047, 0.009, 0.101, 0.027, 0.01)
        box(tag, ink, -0.02, 0, 0.01, 0.034, 0.04, 0.01)
        for j in range(2):
            box(tag, navy, 0.022, 0.005 - j * 0.02, 0.01, 0.032, 0.006, 0.008)
    # Elbows and wrists are landmarks on a continuous sleeve, in chest coordinates.
    if i == 2:
        # The back of the display faces the viewer. Keep the keyboard in reach
        # and offset it to the supporting hand, to leave the typing hand visible.
        laptop = k.pivot(body, "Laptop", (0.091, -0.046, 0.347))
        box(laptop, navy, 0, 0, 0, 0.382, 0.023, 0.255, b=0.009)
        box(laptop, "adb8cc", 0, 0.011, 0, 0.378, 0.009, 0.251)
        for row in range(5):
            for col in range(13):
                box(
                    laptop,
                    ink,
                    (col - 6) * 0.026,
                    0.018,
                    0.091 - row * 0.027,
                    0.023,
                    0.007,
                    0.022,
                )
        box(laptop, "7a88a5", 0, 0.017, -0.073, 0.122, 0.003, 0.06)
        lid = k.pivot(laptop, "Display", (0, 0, 0.119))
        lid.rotation_euler.x = -0.37
        box(lid, "394768", 0, 0.119, 0, 0.382, 0.239, 0.019, b=0.009)
        box(lid, ink, 0, 0.12, -0.011, 0.362, 0.211, 0.005)
        for j in range(8):
            box(
                lid,
                teal if j % 2 else milk,
                0.047 - 0.01 * j,
                0.202 - j * 0.02,
                -0.015,
                0.147 + j * 0.011,
                0.006,
                0.003,
            )
        for a in [-1, 1]:
            box(
                lid,
                milk,
                -0.025,
                0.132 + 0.01 * a,
                0.012,
                0.034,
                0.008,
                0.004,
                -a * 0.59,
            )
        box(lid, teal, 0.015, 0.122, 0.012, 0.039, 0.008, 0.004)
        box(lid, gold, 0.128, 0.045, 0.013, 0.064, 0.035, 0.005, -0.17)
    poses = {
        "type": ((0.285, 0.028, 0.052), (0.165, 0.049, 0.289)),
        "support": ((0.27, -0.015, 0.055), (0.203, -0.093, 0.308)),
        "loose": ((0.254, 0.016, 0.027), (0.264, -0.226, 0.099)),
        "sweep": ((0.298, 0.042, -0.065), (0.463, -0.161, 0.058)),
        "waist": ((0.37, 0.074, -0.039), (0.207, -0.028, 0.137)),
        "ear": ((0.42, 0.19, 0.108), (0.228, 0.471, 0.108)),
        "wave": ((0.377, 0.084, 0.093), (0.43, 0.328, 0.185)),
        "files": ((0.306, 0.021, 0.037), (0.22, -0.191, 0.191)),
        "coffee": ((0.31, 0.02, 0.025), (0.323, 0.085, 0.29)),
        "tool": ((0.283, 0.009, 0.012), (0.38, -0.146, 0.225)),
    }
    for s in (-1, 1):
        pose = [
            ("sweep", "sweep"),
            ("waist", "wave"),
            ("type", "support"),
            ("ear", "loose"),
            ("waist", "coffee"),
            ("loose", "tool"),
            ("files", "loose"),
            ("ear", "sweep"),
            ("files", "loose"),
            ("coffee", "waist"),
        ][i][int(s > 0)]
        arm = k.pivot(body, "Arm" + str(s))
        shoulder = Vector((s * (0.169 if i == 0 else 0.188 * w), 0.29, 0))
        elbow, wrist = [Vector((x * s, y, z)) for x, y, z in poses[pose]]
        upper = skin if diva_role else base
        if i != 2:
            ball(arm, upper, *shoulder, 0.127, 0.126, 0.133)

        def limb(c, pts, arm=arm):
            return lock(arm, c, [(*v, r) for v, r in pts], 1.04)

        if i == 2:
            section(
                arm,
                base,
                [
                    (0.081, 0.069, 0.074, s * 0.25, 0.026),
                    (0.089, 0.079, 0.081, s * 0.243, 0.02),
                    (0.247, 0.085, 0.081, s * 0.22, 0),
                    (0.318, 0.071, 0.071, s * 0.201, 0),
                    (0.351, 0.031, 0.034, s * 0.181, 0),
                ],
            )
            section(
                arm,
                milk,
                [
                    (0.066, 0.079, 0.082, s * 0.25, 0.026),
                    (0.103, 0.082, 0.084, s * 0.249, 0.022),
                ],
            )
        else:
            limb(
                upper,
                [
                    (shoulder, 0.069),
                    (shoulder.lerp(elbow, 0.34), 0.068 if diva_role else 0.079),
                    (shoulder.lerp(elbow, 0.89), 0.049 if diva_role else 0.071),
                    (elbow, 0.05 if diva_role else 0.068),
                ],
            )
        cuff = navy if diva_role or i == 3 else skin if i in (2, 7) else shirt
        bare = i in (2, 7)
        r = 0.043 if bare else 0.071 if i != 0 else 0.094
        ball(
            arm,
            cuff,
            *elbow,
            0.108 if bare or diva_role else 0.137,
            0.11 if bare or diva_role else 0.143,
            0.11 if bare or diva_role else 0.137,
        )
        start = shoulder.lerp(elbow, 0.53 if diva_role else 0.83)
        limb(
            cuff,
            [
                (start, 0.062 if diva_role else 0.05 if bare else 0.068),
                (elbow, 0.054 if diva_role or bare else 0.075),
                (elbow.lerp(wrist, 0.29), 0.058 if bare else 0.072),
                (elbow.lerp(wrist, 0.82), r),
                (wrist, r * 0.91),
            ],
        )
        if not bare:
            bar(arm, accent, elbow.lerp(wrist, 0.93), wrist, r * 1.03, r)
            if diva_role:
                bar(arm, accent, start, start.lerp(elbow, 0.137), 0.063)
                for j in range(4):
                    pos = elbow.lerp(wrist, 0.32 + j * 0.104)
                    pos.z += 0.071
                    box(arm, accent if j == 0 else "7892a6", *pos, 0.032, 0.011, 0.007)
        hand = k.pivot(arm, "Hand", tuple(wrist))
        if pose in ("type", "support"):
            if pose == "type":
                ball(hand, skin, 0.04, -0.006, 0.017, 0.127, 0.057, 0.091)
                for f in range(4):
                    z = 0.001 + f * 0.02
                    lock(
                        hand,
                        skin,
                        [
                            (0.063, -0.004, z, 0.013),
                            (0.096, 0.002, z, 0.012),
                            (0.119, -0.012, z, 0.011),
                            (0.126, -0.063 + 0.009 * (3 - f), z, 0.009),
                        ],
                        1,
                    )
                path(
                    hand,
                    skin,
                    [
                        (0.033, -0.012, -0.014),
                        (0.055, -0.035, -0.028),
                        (0.082, -0.055, -0.017),
                    ],
                    0.013,
                )
            else:
                ball(hand, skin, -0.02, 0.002, 0.062, 0.105, 0.061, 0.14)
                for f in range(4):
                    x = -0.048 + f * 0.021
                    lock(
                        hand,
                        skin,
                        [
                            (x, 0, 0.096, 0.014),
                            (x, 0.009, 0.141, 0.013),
                            (x, 0.019, 0.172, 0.012),
                            (x, 0.049, 0.179, 0.01),
                        ],
                        1,
                    )
                path(
                    hand,
                    skin,
                    [
                        (0.018, 0.001, 0.031),
                        (0.064, 0.013, 0.054),
                        (0.088, 0.046, 0.069),
                    ],
                    0.015,
                )
            continue
        # Open hands follow the forearm. Curled fingers wrap around cups and folders.
        curled = pose in ("coffee", "files", "tool")
        if not curled:
            hand.rotation_euler.y = -s * {
                "sweep": 1.16,
                "wave": 2.84,
                "ear": 3.04,
                "waist": -0.7,
            }.get(pose, 0.08)
            if pose == "sweep":
                hand.rotation_euler.x = -0.19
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
        elif pose in ("coffee", "tool"):
            grip = 0.069 if pose == "coffee" else 0.039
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
            ball(hand, skin, 0, -0.038, 0.014, 0.089, 0.111, 0.065)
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
            box(book, accent if i == 6 else "607995", 0, 0, 0.021, 0.278, 0.389, 0.012)
            if i == 6:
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
            else:
                for t in [-1, 1]:
                    box(
                        book,
                        milk,
                        -0.038,
                        0.049 + 0.017 * t,
                        0.044,
                        0.049,
                        0.013,
                        0.01,
                        t * 0.64,
                    )
                box(book, accent, 0.028, 0.034, 0.044, 0.056, 0.011, 0.01)
        if pose == "coffee":
            bar(hand, milk, (0, -0.072, 0.075), (0, 0.117, 0.075), 0.064, 0.084)
            bar(hand, "914837", (0, -0.03, 0.075), (0, 0.064, 0.075), 0.072, 0.084)
            bar(hand, ink, (0, 0.117, 0.075), (0, 0.139, 0.075), 0.091)
            ball(hand, gold, 0, 0.018, 0.157, 0.045, 0.045, 0.012)
        if pose == "tool":
            bar(hand, accent, (0, -0.13, 0.061), (0, 0.104, 0.061), 0.039)
            bar(hand, "c2d5ee", (0, 0.104, 0.061), (0, 0.351, 0.061), 0.014)
            box(hand, ink, 0, 0.35, 0.061, 0.03, 0.046, 0.017)
    scale = 0.467 if i == 0 else 0.507 if i == 1 else 0.57
    head = k.pivot(body, "Head", (0, 0.446 + 0.248 * scale, 0))
    head.scale = (scale,) * 3
    if i == 2:
        head.rotation_euler.x = 0.32
    head.rotation_euler.y = [
        0.128,
        0.095,
        -0.08,
        0.04,
        0.12,
        -0.05,
        -0.11,
        0.07,
        0.015,
        0.1,
    ][i]
    head.rotation_euler.z = [
        -0.22,
        0.095,
        -0.085,
        0.15,
        -0.06,
        -0.1,
        0.12,
        -0.03,
        -0.13,
        0.065,
    ][i]
    section(
        head,
        skin,
        [
            (-0.274, 0.043, 0.059),
            (-0.255, 0.115, 0.142),
            (-0.23, 0.169, 0.196),
            (-0.157, 0.254, 0.235),
            (-0.062, 0.282, 0.258),
            (0.121, 0.277, 0.243),
            (0.2, 0.206, 0.192),
        ],
    )
    for s in (-1, 1):
        ball(head, skin, s * 0.263, -0.092, 0, 0.09, 0.121, 0.095)
        eyeNode = k.pivot(head, "Eye", (s * 0.115, -0.069, 0.227))
        eyeNode.rotation_euler.z = s * 0.32
        ball(eyeNode, ink, 0, 0, 0, 0.126, 0.157, 0.049)
        ball(eyeNode, "fffaf0", 0, -0.008, 0.008, 0.117, 0.139, 0.052)
        ball(eyeNode, eye, 0, 0.003, 0.026, 0.087, 0.132, 0.023)
        ball(eyeNode, ink, 0, 0.019, 0.035, 0.071, 0.103, 0.017)
        ball(eyeNode, "ffffff", -0.019, 0.043, 0.048, 0.03, 0.033, 0.011)
        ball(eyeNode, milk, 0.018, -0.024, 0.047, 0.012, 0.012, 0.009)
        bar(
            eyeNode,
            ink,
            (s * 0.025, 0.064, 0.014),
            (s * 0.078, 0.087, 0.014),
            0.012,
            0.002,
        )
        bar(
            eyeNode,
            hair,
            (-s * 0.048, 0.108, 0.004),
            (s * 0.052, 0.121, 0.003),
            0.011,
            0.006,
        )
        if i in (2, 5, 6, 8):
            ring(eyeNode, ink, s * 0.009, 0, 0.058, 0.112, 0.012, 0.87)
            bar(eyeNode, ink, (s * 0.112, 0, 0.067), (s * 0.19, 0, -0.094), 0.011)
        if i in (0, 1, 2, 4, 6, 9):
            ball(eyeNode, "ec8e81", s * 0.036, -0.092, -0.008, 0.054, 0.022, 0.023)
    if i in (2, 5, 6, 8):
        bar(head, ink, (-0.05, -0.057, 0.286), (0.05, -0.057, 0.286), 0.011)
    path(
        head,
        "773d42",
        [
            (-0.045, -0.181, 0.22),
            (-0.017, -0.193, 0.218),
            (0.014, -0.193, 0.218),
            (0.046, -0.18, 0.22),
        ],
        0.006,
    )
    ball(head, skin, 0, -0.133, 0.239, 0.032, 0.029, 0.03)
    ball(head, hair, 0, 0.094, -0.054, 0.648, 0.55, 0.609, 18)
    ball(head, hair, 0, 0.184, 0.016, 0.642, 0.412, 0.544, 18)
    if i in (0, 1, 3, 4, 7):
        for s in (-1, 1):
            ball(head, ink, s * 0.301, -0.008, 0.011, 0.122, 0.256, 0.218)
            ball(head, accent, s * 0.35, -0.008, 0.011, 0.055, 0.163, 0.161)
            ball(head, navy, s * 0.37, -0.008, 0.011, 0.038, 0.113, 0.102)
        path(
            head,
            ink,
            [(-0.342, -0.026, 0.055), (-0.308, -0.151, 0.179), (-0.164, -0.195, 0.272)],
            0.009,
        )
        ball(head, ink, -0.148, -0.196, 0.274, 0.061, 0.033, 0.036)
    if i in (0, 1):
        diva(head, i, hair, shine, accent, lock, ball, box, path, bar)
    else:
        office(head, i, hair, shine, accent, lock, ball, box, path, bar, ring)
    return len(root.children_recursive)


def diva(p, i, h, l, a, lock, ball, box, path, bar):
    for s in (-1, 1):
        lock(
            p,
            h,
            [
                (s * 0.17, 0.28, 0.14, 0.096),
                (s * 0.25, 0.151, 0.164, 0.071),
                (s * 0.256, -0.064, 0.163, 0.039),
                (s * 0.21, -0.202, 0.184, 0.002),
            ],
        )
        if not i:
            box(p, ink, s * 0.31, 0.263, -0.05, 0.094, 0.243, 0.218, -s * 0.59, 0.012)
            box(p, rose, s * 0.316, 0.273, -0.05, 0.055, 0.251, 0.225, -s * 0.59, 0.009)
            box(p, ink, s * 0.32, 0.282, -0.05, 0.033, 0.257, 0.231, -s * 0.59, 0.007)
            # Separate curving ribbons graduate from the tie to a turned-up point.
            for j in range(6):
                a = j * 0.075
                pts = [
                    (0.32, 0.257, -0.078, 0.083),
                    (0.467 + a * 0.26, 0.085, -0.153, 0.125),
                    (0.55 + a * 0.5, -0.35, -0.31, 0.155),
                    (0.87 + a * 0.78, -0.914, -0.5, 0.142),
                    (1.25 + a * 0.89, -1.43, -0.52, 0.126),
                    (1.48 + a * 0.68, -1.94, -0.365, 0.116),
                    (1.347 + a * 0.77, -2.36 - 0.45 * a, -0.14, 0.095),
                    (1.08 + a * 0.72, -2.53 - 0.66 * a, 0.075, 0.058),
                    (0.827 + a * 0.22, -2.49 - 0.67 * a, 0.12, 0.023),
                    (0.692 + a * 0.6, -2.277 - 0.93 * a, 0.144, 0.001),
                ]
                lock(
                    p,
                    [h, "0793ad", "29cfd3", "087e9d", "54e2dd", "18baca"][j],
                    [
                        (
                            s * x * (0.795 if s < 0 else 0.92),
                            y + (0.44 if s == -1 else 0) * min(1, m / 6),
                            z + (0.168 if j in (2, 4) else 0) + 0.052 * sin(m + j),
                            r * (0.18 if j == 4 else 0.6 if j == 2 else 1),
                        )
                        for m, (x, y, z, r) in enumerate(pts)
                    ],
                    0.86,
                )
        else:
            # Teto's drills are continuous helical ribbons with contrasting ridges.
            for j in range(4):
                pts = []
                for q in range(20):
                    t = (q / 19 + j) / 4
                    f = 1 - 0.87 * t
                    angle = q / 19 * tau
                    pts.append(
                        (
                            s * (0.428 + 0.089 * t + 0.158 * f * cos(angle)),
                            0.228 - 0.517 * t,
                            -0.056 + 0.158 * f * sin(angle),
                            0.093 * (1 - 0.79 * t),
                        )
                    )
                lock(p, h, pts, 1.04)
                path(
                    p,
                    l,
                    [
                        (x, y + 0.025, z + 0.041 * (1 - j * 0.16))
                        for x, y, z, r in pts[2:9]
                    ],
                    0.012 - j * 0.0018,
                )
            box(p, ink, s * 0.306, 0.18, -0.045, 0.066, 0.136, 0.17, -s * 0.21)
    for s in (-1, 1):
        lock(
            p,
            h,
            [
                (0.022, 0.32, 0.115, 0.056),
                (0.112 * s, 0.225, 0.201, 0.105),
                (0.171 * s, 0.142, 0.239, 0.062),
                (0.24 * s, 0.019, 0.212, 0.002),
            ],
        )
        lock(
            p,
            l,
            [
                (0.05 * s, 0.31, 0.161, 0.004),
                (0.135 * s, 0.227, 0.268, 0.018),
                (0.208 * s, 0.102, 0.26, 0.002),
            ],
        )
    lock(
        p,
        h,
        [
            (0.115, 0.273, 0.197, 0.057),
            (0.06, 0.206, 0.253, 0.076),
            (0.012, 0.105, 0.271, 0.054),
            (-0.081, 0.002, 0.269, 0.003),
        ],
    )
    lock(
        p,
        l,
        [
            (0.087, 0.269, 0.24, 0.002),
            (0.04, 0.196, 0.304, 0.015),
            (-0.029, 0.066, 0.302, 0.001),
        ],
    )
    if i:
        lock(
            p,
            h,
            [
                (0, 0.33, 0.041, 0.018),
                (-0.045, 0.48, 0.066, 0.034),
                (0.003, 0.542, 0.097, 0.022),
                (0.116, 0.567, 0.097, 0.001),
            ],
        )


def office(p, i, h, l, a, lock, ball, box, path, bar, ring):
    if i in (2, 7):
        # Warm double curls, or a pair of puff buns.
        for s in [-1, 1]:
            if i == 7:
                ball(p, a, s * 0.253, 0.263, -0.04, 0.265, 0.182, 0.264)
                ball(p, h, s * 0.34, 0.359, -0.066, 0.311, 0.319, 0.344)
                for j in range(8):
                    t = j * tau / 8
                    ball(
                        p,
                        l if j % 5 == 1 else h,
                        s * 0.346 + 0.104 * cos(t),
                        0.368 + 0.094 * sin(t),
                        -0.005,
                        0.154,
                        0.167,
                        0.175,
                    )
                ball(p, gold, s * 0.282, -0.174, 0.065, 0.044, 0.105, 0.044)
            else:
                ball(p, h, s * 0.214, -0.089, -0.148, 0.357, 0.604, 0.325)
                for j in range(4):
                    pts = []
                    for q in range(37):
                        t = q / 36
                        f = 13 * t + j * 1.83
                        pts.append(
                            (
                                s
                                * (
                                    0.288
                                    + 0.045 * cos(f)
                                    + 0.012 * j
                                    - max(0, 0.12 - t)
                                ),
                                0.264 - 0.663 * t,
                                -0.14 + j * 0.077 + 0.071 * sin(f),
                                (0.077 - 0.067 * t) * min(1, 0.26 + 10 * t),
                            )
                        )
                    lock(p, h if j % 2 else l, pts, 1)
        for s in [-1, 1]:
            for j in range(3):
                x0 = 0.035 + j * 0.068
                if i == 2:
                    ball(
                        p,
                        h,
                        s * (0.092 + 0.069 * j),
                        0.265 - 0.031 * j,
                        0.123,
                        0.221,
                        0.208,
                        0.207,
                    )
                    lock(
                        p,
                        l if j == 1 else h,
                        [
                            (s * (0.026 + 0.037 * j), 0.324, 0.11, 0.031),
                            (s * (0.085 + 0.059 * j), 0.289, 0.174, 0.071),
                            (s * (0.119 + 0.054 * j), 0.211, 0.219, 0.065),
                            (s * (0.197 + 0.043 * j), 0.155, 0.187, 0.046),
                            (s * (0.213 + 0.043 * j), 0.063, 0.171, 0.018),
                            (s * (0.245 + 0.043 * j), 0.024, 0.163, 0.003),
                        ],
                    )
                    continue
                lock(
                    p,
                    l if j == 1 else h,
                    [
                        (s * x0, 0.313, 0.08, 0.063),
                        (s * (x0 + 0.067), 0.24, 0.185, 0.092),
                        (s * (x0 + 0.048), 0.17, 0.232, 0.065),
                        (s * (x0 + 0.113), 0.063, 0.207, 0.029),
                        (s * (x0 + 0.064), 0.035, 0.188, 0.004),
                    ],
                )
    if i == 3:
        # Field service cap with a white patch and crossed bandages.
        ball(p, a, 0, 0.224, -0.025, 0.711, 0.403, 0.663)
        box(p, navy, 0, 0.133, 0.244, 0.648, 0.042, 0.384, 0.02, 0.018)
        box(p, milk, 0, 0.261, 0.29, 0.189, 0.132, 0.029, b=0.012)
        for r in [-0.63, 0.93]:
            box(p, rose, 0, 0.261, 0.314, 0.117, 0.037, 0.018, r)
        ball(p, ink, 0, 0.421, -0.025, 0.073, 0.039, 0.072)
    if i == 4:
        # Off-centre undercut and lilac fishtail.
        for j in range(6):
            ball(
                p,
                h if j % 2 else l,
                -0.282 - j * 0.028,
                -0.185 - j * 0.15,
                -0.194,
                0.239 - j * 0.026,
                0.248,
                0.18,
            )
            if j in (1, 4):
                bar(
                    p,
                    a,
                    (-0.29 - j * 0.028, -0.228 - j * 0.15, -0.194),
                    (-0.29 - j * 0.028, -0.254 - j * 0.15, -0.194),
                    0.112 - j * 0.012,
                )
        for j in range(4):
            lock(
                p,
                h if j % 2 else a,
                [
                    (0.13, 0.256 + j * 0.023, 0.086, 0.05),
                    (-0.026, 0.196 + j * 0.039, 0.242, 0.079),
                    (-0.19, 0.071 + j * 0.026, 0.232, 0.073),
                    (-0.311, -0.167 + j * 0.063, 0.109, 0.002),
                ],
            )
        for j in range(2):
            box(p, milk, 0.213, 0.093 + j * 0.033, 0.194, 0.104, 0.013, 0.034, 0.39)
    if i == 8:
        for j in range(6):
            x = -0.22 + 0.087 * j
            lock(
                p,
                l if j in (1, 4) else h,
                [
                    (x, 0.122, 0.195, 0.057),
                    (x + 0.019, 0.267, 0.119, 0.104),
                    (x - 0.069, 0.387, 0.058, 0.081),
                    (x - 0.163, 0.434 - 0.018 * j, 0.043, 0.001),
                ],
            )
    if i == 5:
        ball(p, "445743", 0, 0.251, -0.036, 0.72, 0.503, 0.682)
        ball(p, "688456", 0, 0.155, -0.002, 0.754, 0.203, 0.716)
        box(p, ink, 0, 0.152, 0.361, 0.153, 0.106, 0.017, b=0.01)
        for s in (-1, 1):
            box(p, a, -0.024, 0.152 + s * 0.014, 0.377, 0.047, 0.012, 0.014, s * -0.61)
        box(p, milk, 0.028, 0.137, 0.377, 0.042, 0.012, 0.012)

        ball(p, h, 0, -0.213, -0.026, 0.488, 0.313, 0.394)
        for s in [-1, 1]:
            ball(p, h, s * 0.217, -0.17, 0.12, 0.113, 0.191, 0.126)
        box(p, a, 0.31, 0.036, 0, 0.04, 0.263, 0.063, -0.31)
        box(p, gold, 0.351, 0.161, 0, 0.037, 0.04, 0.059, -0.31)
    if i == 8:
        for s in [-1, 1]:
            lock(
                p,
                l,
                [
                    (s * 0.25, 0.15, 0.11, 0.056),
                    (s * 0.282, 0.015, 0.076, 0.045),
                    (s * 0.27, -0.11, 0.037, 0.002),
                ],
            )
            box(p, ink, s * 0.293, -0.095, 0.035, 0.057, 0.118, 0.098, b=0.017)
            ball(p, a, s * 0.295, -0.095, 0.084, 0.026, 0.067, 0.017)
    if i == 6:
        ball(p, h, 0, 0.348, -0.184, 0.432, 0.358, 0.359)
        ring(p, rose, 0, 0.358, -0.079, 0.176, 0.017, 0.74)
        for s in [-1, 1]:
            lock(
                p,
                h,
                [
                    (0.12, 0.311, 0.105, 0.067),
                    (0.165 * s, 0.211, 0.195, 0.116),
                    (0.248 * s, 0.065, 0.173, 0.077),
                    (0.246 * s, -0.203, 0.176, 0.027),
                    (0.187 * s, -0.242, 0.18, 0.001),
                ],
            )
            ball(p, gold, s * 0.272, -0.183, 0.084, 0.064, 0.08, 0.065)
        bar(p, ink, (-0.27, 0.254, -0.09), (0.231, 0.52, -0.101), 0.014)
        bar(p, rose, (0.19, 0.497, -0.099), (0.244, 0.525, -0.099), 0.017)
    if i == 9:
        ball(p, h, 0, -0.051, -0.169, 0.672, 0.604, 0.493)
        for s in [-1, 1]:
            lock(
                p,
                h,
                [
                    (s * 0.227, 0.204, 0.155, 0.069),
                    (s * 0.282, -0.012, 0.135, 0.064),
                    (s * 0.273, -0.252, 0.131, 0.054),
                    (s * 0.198, -0.34, 0.075, 0.002),
                ],
            )
        ball(p, "299288", 0, 0.263, -0.009, 0.677, 0.424, 0.655)
        box(p, a, 0, 0.454, -0.01, 0.087, 0.086, 0.091, b=0.03)
        ball(p, "2e6e71", 0, 0.189, 0.015, 0.737, 0.167, 0.71)
        box(p, milk, 0, 0.181, 0.365, 0.155, 0.112, 0.031)
        for j in range(3):
            box(p, a, -0.042 + 0.042 * j, 0.183, 0.394, 0.021, 0.029 + 0.012 * j, 0.021)


def publish():
    sc = bpy.data.scenes.new("Casting")
    counts = {n: build(sc, i) for i, n in enumerate(names)}
    sc.view_layers[0].update()
    bpy.data.libraries.write(
        str(folder.parent / "auditions" / "players.blend"),
        {sc},
        fake_user=True,
        compress=True,
    )
    return counts


if __name__ == "__main__":
    print(publish())
