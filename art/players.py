"""Standalone casting session. All dimensions in metres, Y up. Run with Blender."""

import sys
from math import cos, pi, sin, tau
from pathlib import Path

import bpy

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


def paint(c):
    if c not in palette:
        palette[c] = material("Cast " + c, c)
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

    def ball(p, c, x, y, z, w, h, d, n=12):
        return k.oval(p, "Facet", paint(c), (x, y, z), (w, h, d), n)

    def box(p, c, x, y, z, w, h, d, r=0, b=0.004):
        return k.box(
            p, "Panel", paint(c), (x, y, z), (w, h, d), min(b, w / 4, h / 4, d / 4), r
        )

    def poly(p, c, z, xy, d=0.01):
        return k.plate(p, "Cut", paint(c), xy, d, (0, 0, z))

    def bar(p, c, a, b, r, e=None, n=9):
        return k.post(p, "Link", paint(c), a, b, r, n, e)

    def path(p, c, pts, r):
        return k.cable(p, "Line", paint(c), pts, r, 7)

    def ring(p, c, x, y, z, r, w, ys=1):
        path(
            p,
            c,
            [
                (x + r * cos(j * tau / 20), y + r * ys * sin(j * tau / 20), z)
                for j in range(21)
            ],
            w,
        )

    def lathe(p, c, rows):
        return k.lathe(p, "Shell", paint(c), (0, 0, 0), rows, 16)

    def lock(p, c, points, thick=0.65):
        # A tapered strand joining elliptical cross sections along a gesture.
        verts = []
        faces = []
        n = 9
        for j, (x, y, z, r) in enumerate(points):
            a = points[max(0, j - 1)]
            b = points[min(len(points) - 1, j + 1)]
            dx, dy = b[0] - a[0], b[1] - a[1]
            l = max(0.00001, (dx * dx + dy * dy) ** 0.5)
            for m in range(n):
                u, v = r * cos(tau * m / n), r * sin(tau * m / n)
                verts.append((x + dy / l * u, y - dx / l * u, z + thick * v))
                if j:
                    t = (j - 1) * n + m
                    q = (j - 1) * n + (m + 1) % n
                    faces.append((t, q, q + n, t + n))
        faces.extend(
            [tuple(reversed(range(n))), tuple(range(len(verts) - n, len(verts)))]
        )
        k.mesh(p, "Sweep", paint(c), verts, [tuple(reversed(f)) for f in faces])

    # Different silhouettes and weight shifts, all keeping a common ground origin.
    shift = [-0.025, 0.035, -0.01, -0.025, 0.03, -0.04, 0.02, -0.015, 0.01, 0.03][i]
    hip = k.pivot(root, "Hip", (shift, 0, 0))
    for s in (-1, 1):
        foot = s * [
            0.168,
            0.171,
            0.125,
            0.211,
            0.112,
            0.187,
            0.134,
            0.204,
            0.17,
            0.147,
        ][i] + (shift if s < 0 else 0)
        z = 0.09 if (s == 1) == (i % 2 == 1) else -0.065
        leg = k.pivot(hip, "Leg" + str(s), (s * 0.102, 0.798, 0))
        lift = (
            (0.108 if i in (0, 7) else 0.044 if i in (1, 4, 6) else 0) if s > 0 else 0
        )
        if lift:
            z = -0.165
        end = (foot - shift - s * 0.102, -0.67 + lift, z)
        knee = (
            end[0] * 0.39 - (0.048 if lift else 0),
            -0.313 + lift * 0.43,
            z * 0.65 + 0.045 + lift * 1.63,
        )
        skirt = i in (0, 1, 6, 7)
        bar(leg, skin if skirt else pants, (0, 0, 0), knee, 0.099, 0.071)
        bar(
            leg,
            ink if skirt else pants,
            knee,
            end,
            0.075 if skirt else 0.087,
            0.054 if skirt else 0.068,
        )
        if skirt:
            bar(leg, ink, (knee[0] * 0.68, -0.215, knee[2] * 0.75), knee, 0.08, 0.075)
            bar(
                leg,
                accent,
                (knee[0] * 0.68, -0.224, knee[2] * 0.76),
                (knee[0] * 0.7, -0.242, knee[2] * 0.81),
                0.082,
            )
        else:
            box(
                leg,
                navy if i != 4 else accent,
                end[0],
                -0.59,
                z,
                0.142,
                0.054,
                0.15,
                b=0.012,
            )
        shoe = k.pivot(leg, "Shoe", end)
        shoe.rotation_euler.z = s * 0.16
        shoe.rotation_euler.x = lift * 4.5
        box(
            shoe,
            ink if i in (0, 1, 8) else milk,
            0,
            -0.045,
            0.04,
            0.17,
            0.126,
            0.286,
            b=0.032,
        )
        box(
            shoe,
            accent if skirt else ink,
            0,
            -0.105,
            0.04,
            0.178,
            0.044,
            0.294,
            b=0.016,
        )
        if i > 1:
            for j in range(2):
                box(shoe, accent, 0, 0.017, 0.065 - j * 0.035, 0.107, 0.015, 0.021)
    body = k.pivot(hip, "Chest", (0, 1, 0))
    body.rotation_euler.y = shift * 0.95
    if i in (0, 1, 6, 7):
        lathe(
            body,
            pants,
            [(-0.33, 0.293, 0.19), (-0.28, 0.281, 0.18), (-0.105, 0.181, 0.125)],
        )
        for j in range(18):
            a = j * tau / 18
            b = a + 0.174
            polypts = [
                (0.19 * sin(a), -0.119, 0.131 * cos(a)),
                (0.306 * sin(a), -0.332, 0.197 * cos(a)),
                (0.30 * sin(b), -0.332, 0.197 * cos(b)),
            ]
            k.mesh(
                body,
                "Pleat",
                paint("405076" if i < 2 else shirt),
                polypts,
                [(0, 1, 2), (2, 1, 0)],
            )
        lathe(body, accent, [(-0.34, 0.295, 0.193), (-0.313, 0.294, 0.193)])
    else:
        lathe(
            body,
            pants,
            [(-0.243, 0.18, 0.13), (-0.19, 0.206, 0.15), (-0.09, 0.17, 0.13)],
        )
    lathe(
        body,
        shirt,
        [
            (-0.173, 0.224, 0.153),
            (-0.111, 0.192, 0.14),
            (-0.018, 0.175, 0.136),
            (0.126, 0.223, 0.165),
            (0.216, 0.24, 0.137),
            (0.265, 0.131, 0.104),
        ],
    )
    bar(body, skin, (0, 0.2, 0), (0, 0.39, 0), 0.087)
    if i in (0, 1, 6, 8):
        if i == 8:
            poly(body, milk, 0.16, [(-0.107, 0.249), (0.107, 0.249), (0, -0.06)])
        for s in (-1, 1):
            poly(
                body,
                shirt if i != 8 else "47649c",
                0.172,
                [(s * 0.134, 0.231), (s * 0.064, 0.14), (0, 0.201), (s * 0.071, 0.27)],
            )
        poly(
            body,
            accent,
            0.19,
            [
                (-0.022, 0.18),
                (0.022, 0.18),
                (0.05, -0.149),
                (0, -0.212),
                (-0.05, -0.149),
            ],
        )
        box(body, accent, 0, 0.196, 0.19, 0.064, 0.053, 0.041, b=0.012)
        if i == 1:
            for j in range(4):
                ball(body, ink, 0, 0.14 - 0.08 * j, 0.204, 0.023, 0.023, 0.02)
            for s in (-1, 1):
                box(body, navy, s * 0.117, 0.108, 0.144, 0.083, 0.086, 0.029)
    if i == 2:
        for j in range(5):
            for m in range(-2, 3):
                x = m * 0.071 + (0.01 if j % 2 else -0.01)
                y = 0.173 - 0.074 * j
                z = (0.16 if j < 2 else 0.143) * (1 - (x / 0.21) ** 2) ** 0.5 + 0.003
                for a in range(4):
                    t = a * pi / 2 + j
                    ball(
                        body,
                        [accent, "25375c"][a % 2],
                        x + 0.017 * cos(t),
                        y + 0.017 * sin(t),
                        z,
                        0.024,
                        0.024,
                        0.026,
                        7,
                    )
                ball(body, gold, x, y, z + 0.01, 0.015, 0.015, 0.012)
    if i in (3, 4, 5, 7, 9):
        ball(body, shirt, 0, 0.238, -0.086, 0.51, 0.19, 0.39)
        for s in (-1, 1):
            path(
                body,
                milk,
                [
                    (s * 0.083, 0.218, 0.14),
                    (s * 0.06, 0.135, 0.17),
                    (s * 0.067, 0.089, 0.17),
                ],
                0.008,
            )
        box(body, navy, 0, -0.085, 0.129, 0.232, 0.102, 0.052, b=0.017)
    if i > 1:
        for s in (-1, 1):
            path(
                body,
                ink,
                [
                    (s * 0.113, 0.251, 0.112),
                    (s * 0.074, 0.111, 0.177),
                    (0.011, 0.005, 0.185),
                ],
                0.009,
            )
        tag = k.pivot(body, "Pass", (0.012, -0.038, 0.193))
        tag.rotation_euler.y = -0.16
        box(tag, milk, 0, 0, 0, 0.103, 0.125, 0.012)
        box(tag, accent, 0, 0.047, 0.009, 0.101, 0.027, 0.01)
        box(tag, ink, -0.02, 0, 0.01, 0.034, 0.04, 0.01)
        for j in range(2):
            box(tag, navy, 0.022, 0.005 - j * 0.02, 0.01, 0.032, 0.006, 0.008)
    # Hands rest on hips, hold a prop, or reach up to the headphones.
    for s in (-1, 1):
        pose = [
            ("out", "up"),
            ("hip", "up"),
            ("down", "laptop"),
            ("up", "down"),
            ("hip", "cup"),
            ("down", "tool"),
            ("file", "hip"),
            ("up", "out"),
            ("laptop", "down"),
            ("cup", "hip"),
        ][i][int(s > 0)]
        arm = k.pivot(body, "Arm" + str(s), (s * 0.228, 0.169, 0))
        elbow = (s * 0.113, -0.217, 0.025)
        wrist = {
            "out": (0.35, -0.303, 0.165),
            "hip": (0.004, -0.204, 0.17),
            "up": (0.101, 0.243, 0.169),
            "down": (0.122, -0.452, 0.1),
            "cup": (0.161, -0.068, 0.316),
            "file": (0.092, -0.304, 0.171),
            "tool": (0.21, -0.328, 0.224),
            "laptop": (0.087, -0.315, 0.17),
        }[pose]
        wrist = (s * wrist[0], *wrist[1:])
        if pose == "up":
            elbow = (s * 0.25, 0.008, 0.114)
        if pose == "hip":
            elbow = (s * 0.167, -0.152, 0.008)
        ball(arm, skin if i < 2 else shirt, 0, 0, 0, 0.161, 0.164, 0.17)
        bar(arm, skin if i < 2 else shirt, (0, 0, 0), elbow, 0.083, 0.061)
        sleeved = i not in (2, 7)
        cuff = navy if i in (0, 1, 3, 8) else shirt
        bar(
            arm,
            cuff if sleeved else skin,
            elbow,
            wrist,
            0.067,
            0.088 if sleeved else 0.045,
        )
        if sleeved:
            bar(
                arm,
                accent,
                tuple(a * 0.12 + b * 0.88 for a, b in zip(elbow, wrist)),
                wrist,
                0.09,
            )
        else:
            bar(arm, shirt, (0, 0, 0), tuple(q * 0.58 for q in elbow), 0.09, 0.084)
        hand = k.pivot(arm, "Hand", wrist)
        ball(hand, skin, 0, -0.02, 0.024, 0.113, 0.132, 0.11)
        ball(hand, skin, -s * 0.043, -0.004, 0.055, 0.048, 0.077, 0.048)
        if pose in ("laptop", "file"):
            book = k.pivot(hand, "Folio", (s * 0.072, 0.118, -0.048))
            book.rotation_euler.z = s * 0.56
            book.rotation_euler.y = s * 0.19
            box(book, navy, 0, 0, 0, 0.34, 0.453, 0.047, b=0.016)
            box(
                book,
                accent if pose == "file" else "7284a5",
                0,
                0,
                0.028,
                0.327,
                0.438,
                0.013,
            )
            if pose == "file":
                box(book, milk, 0, 0.052, 0.04, 0.273, 0.307, 0.01)
                for j in range(5):
                    box(book, ink, 0, 0.153 - j * 0.035, 0.049, 0.186, 0.012, 0.008)
            else:
                for a in [-1, 1]:
                    box(
                        book,
                        milk,
                        -0.038,
                        0.094 + 0.017 * a,
                        0.044,
                        0.049,
                        0.013,
                        0.01,
                        a * 0.64,
                    )
                box(book, accent, 0.028, 0.079, 0.044, 0.056, 0.011, 0.01)
        if pose == "cup":
            bar(hand, milk, (0, -0.072, 0.075), (0, 0.117, 0.075), 0.064, 0.084)
            bar(hand, "914837", (0, -0.03, 0.075), (0, 0.064, 0.075), 0.072, 0.084)
            bar(hand, ink, (0, 0.117, 0.075), (0, 0.139, 0.075), 0.091)
            ball(hand, gold, 0, 0.018, 0.157, 0.045, 0.045, 0.012)
        if pose == "tool":
            bar(hand, accent, (0, -0.13, 0.061), (0, 0.104, 0.061), 0.039)
            bar(hand, "c2d5ee", (0, 0.104, 0.061), (0, 0.351, 0.061), 0.014)
            box(hand, ink, 0, 0.35, 0.061, 0.03, 0.046, 0.017)
    head = k.pivot(body, "Head", (0, 0.562, 0))
    head.rotation_euler.y = [
        -0.075,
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
        -0.10,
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
    lathe(
        head,
        skin,
        [
            (-0.274, 0.082, 0.107),
            (-0.237, 0.172, 0.181),
            (-0.157, 0.254, 0.235),
            (-0.062, 0.282, 0.258),
            (0.121, 0.277, 0.243),
            (0.2, 0.206, 0.192),
        ],
    )
    for s in (-1, 1):
        ball(head, skin, s * 0.263, -0.092, 0, 0.09, 0.121, 0.095)
        eyeNode = k.pivot(head, "Eye", (s * 0.115, -0.069, 0.225))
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
            ring(eyeNode, ink, s * 0.009, 0, 0.06, 0.112, 0.012, 0.87)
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
            # Streamers divide into separate tapered tips below the knee.
            for j in range(3):
                x = j * 0.052
                lock(
                    p,
                    [h, "0487a5", l][j],
                    [
                        (s * 0.33, 0.257, -0.078, 0.087),
                        (s * (0.445 + x), 0.157, -0.134, 0.124 - j * 0.023),
                        (s * (0.492 + x), -0.088, -0.192, 0.115 - j * 0.028),
                        (s * (0.49 + x), -0.419, -0.293, 0.102 - j * 0.027),
                        (s * (0.576 + x), -0.723, -0.306, 0.092 - j * 0.02),
                        (s * (0.701 + x), -0.97, -0.19, 0.084 - j * 0.024),
                        (s * (0.679 + x), -1.144 + x, 0.013, 0.054 - j * 0.013),
                        (s * (0.513 + x * 2), -1.243 + x, 0.192, 0.023 - j * 0.008),
                        (s * (0.414 + x * 3), -1.184 + x, 0.25, 0.002),
                    ],
                    0.87,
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
