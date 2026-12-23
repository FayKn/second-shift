"""Pattern pieces for the stage uniforms, folded skirts, trousers and footwear."""

from math import cos, sin, sqrt, tau

from casting import gold, ink, milk, mix, rgb, rose, spline, teal
from mathutils import Vector


def legs(k, hip, shift):
    name = k.name
    skirt = name in ("Miku", "Teto", "Cache")
    singer = name in ("Miku", "Teto")
    for s in (-1, 1):
        p = k.pivot(hip, "Leg" + str(s))
        stance = {
            "Miku": 0.182,
            "Teto": 0.13,
            "Pager": 0.149,
            "Cache": 0.094,
            "Standby": 0.159,
        }[name]
        x = s * stance - shift
        z = 0.063 if (s == 1) == (name in ("Teto", "Standby")) else -0.043
        lift = 0.142 if s > 0 and name == "Teto" else 0
        if lift:
            z = -0.198
        ankle = 0.102 + lift
        knee = (x + s * 0.094 + shift) * 0.5
        if lift:
            knee -= 0.046
        if singer:
            knee -= s * 0.021
        forward = 0.045 + z * 0.44 + lift * 1.16

        def row(y, r, d=1, *, s=s, knee=knee, forward=forward, ankle=ankle, x=x, z=z):
            if y >= 0.53:
                blend = (y - 0.53) / 0.464
                xx = knee + (s * 0.089 - knee) * blend
                zz = forward * (1 - blend)
            else:
                blend = (y - ankle) / (0.53 - ankle)
                xx = x + (knee - x) * blend
                zz = z + (forward - z) * blend
            return (y, r, r * d, xx, zz)

        if skirt:
            top = {"Miku": 0.736, "Teto": 0.681, "Cache": 0.638}[name]
            r = 0.075 if name == "Miku" else 0.069
            k.section(
                p,
                k.skin,
                [
                    row(top - 0.01, r - 0.002),
                    row(0.778, 0.08),
                    row(0.882, 0.091),
                    row(0.99, 0.088),
                ],
                name="Thigh",
            )
            k.section(
                p,
                "252739" if name == "Miku" else "2c2137" if name == "Teto" else ink,
                [
                    row(ankle - 0.026, 0.043),
                    row(ankle + 0.048, 0.036, 1.14),
                    row(ankle + 0.106, 0.037, 1.16),
                    row(0.37, 0.056, 1.18),
                    row(0.432, 0.055, 1.08),
                    row(0.502, 0.048, 1.09),
                    row(0.538, 0.051, 1.1),
                    row(0.578, 0.055, 1.1),
                    row(top, r, 1.04),
                ],
                name="Stocking",
            )
            color = k.accent if name != "Cache" else "764056"
            k.section(
                p,
                color,
                [row(top - 0.013, r + 0.0005, 1.04), row(top + 0.003, r + 0.001, 1.04)],
                steps=1,
                name="Welt",
            )
            if name == "Miku":
                for j in range(5):
                    y = top - 0.033 - j * 0.021
                    _, _, _, xx, zz = row(y, 0)
                    radius = r - 0.003 - j * 0.0031
                    k.path(
                        p,
                        "121528",
                        [
                            (xx + s * radius * sin(t), y, zz + radius * 1.015 * cos(t))
                            for t in (0.27, 0.72, 1.15, 1.7)
                        ],
                        0.005,
                    )
                k.box(
                    p, teal, knee + s * 0.02, 0.53, forward + 0.055, 0.009, 0.023, 0.005
                )
        else:
            k.section(
                p,
                k.pants,
                [
                    row(0.122, 0.061),
                    row(0.185, 0.067),
                    row(0.206, 0.062),
                    row(0.239, 0.066),
                    row(0.371, 0.074),
                    row(0.484, 0.068),
                    row(0.517, 0.075),
                    row(0.546, 0.077),
                    row(0.571, 0.071),
                    row(0.704, 0.086),
                    row(0.895, 0.093),
                    row(1.002, 0.097),
                ],
                name="Trouser leg",
            )
            k.section(
                p,
                "474465" if name == "Pager" else "985444",
                [
                    row(0.133, 0.067),
                    row(0.142, 0.069),
                    row(0.191, 0.069),
                    row(0.194, 0.066),
                ],
                name="Turn-up",
            )
            _, r, _, xx, zz = row(0.71, 0.086)
            k.box(
                p,
                "363359" if name == "Pager" else "985444",
                xx + s * 0.07,
                0.697,
                zz + 0.029,
                0.062,
                0.147,
                0.122,
                b=0.013,
            ).rotation_euler.z = s * 1.14
            k.box(
                p, k.accent, xx + s * 0.077, 0.742, zz + 0.07, 0.04, 0.019, 0.081
            ).rotation_euler.z = s * 1.14
        shoe = k.pivot(p, "Shoe", (x, ankle, z))
        shoe.rotation_euler.z = s * (0.26 if name == "Miku" else 0.17)
        shoe.rotation_euler.x = 0.55 if lift else 0
        leather = "181828" if skirt else milk
        k.section(
            shoe,
            leather,
            [
                (-0.086, 0.053, 0.118, 0, 0.054),
                (-0.07, 0.059, 0.127, 0, 0.055),
                (-0.051, 0.059, 0.12, 0, 0.052),
                (-0.035, 0.056, 0.091, 0, 0.026),
                (-0.002, 0.047, 0.061, 0, 0.004),
                (0.024, 0.043, 0.051),
                (0.039, 0.042, 0.049),
            ],
            name="Boot",
        )
        k.section(
            shoe,
            k.accent if skirt else ink,
            [
                (-0.102, 0.053, 0.121, 0, 0.056),
                (-0.098, 0.058, 0.127, 0, 0.056),
                (-0.085, 0.06, 0.129, 0, 0.056),
                (-0.078, 0.058, 0.127, 0, 0.056),
            ],
            name="Outsole",
            shape=lambda x, y, z, a, t: (
                x,
                y + 0.018 * max(0, -cos(a)) * (1 - t) if singer else y,
                z,
            ),
        )
        if singer:
            k.box(shoe, k.accent, 0, -0.088, -0.041, 0.074, 0.028, 0.058)
            k.section(
                p,
                "19172d",
                [
                    row(ankle + 0.003, 0.045, 1.18),
                    row(ankle + 0.039, 0.046, 1.16),
                    row(ankle + 0.074, 0.046, 1.16),
                    row(ankle + 0.081, 0.042, 1.16),
                ],
                name="Boot shaft",
            )
            if name == "Miku":
                _, _, _, xx, zz = row(ankle + 0.078, 0)
                k.path(
                    p,
                    teal,
                    [
                        (xx, ankle + 0.078, zz + 0.05),
                        (x, ankle + 0.018, z + 0.054),
                        (x, ankle - 0.009, z + 0.073),
                    ],
                    0.004,
                )
                k.box(p, "afd6e0", xx, ankle + 0.063, zz + 0.055, 0.012, 0.022, 0.006)
        else:
            k.section(shoe, k.accent, [(0.033, 0.049, 0.054), (0.063, 0.05, 0.055)])
            for j in range(3):
                k.box(
                    shoe,
                    "adb1c6",
                    0,
                    -0.014 - j * 0.012,
                    0.076 + j * 0.024,
                    0.061,
                    0.009,
                    0.012,
                )


def skirt(k):
    body = k.body
    name = k.name
    hem = {"Miku": -0.286, "Teto": -0.281, "Cache": -0.397}[name]
    count = 16

    def vertex(j, t, offset=0):
        # A long panel, then a short, recessed return at each knife pleat.
        q = j % 6
        a = tau * (j // 6 + [0, 0.07, 0.17, 0.41, 0.69, 0.935][q]) / count
        fold = [0.957, 0.924, 0.982, 1, 1.016, 1.031][q]
        rad = (1 + (fold - 1) * (1 - t)) * (1 + offset)
        y = (
            hem
            + ((-0.061 if name in ("Miku", "Teto") else -0.042) - hem) * t
            + (0.011 * sin(3 * a + 0.6) + 0.009 * sin(a)) * (1 - t)
        )
        waist = 0.174 if name in ("Miku", "Teto") else 0.192
        depth = 0.133 if name in ("Miku", "Teto") else 0.144
        return (
            (waist + (0.286 - waist) * (1 - t) ** 1.37) * rad * sin(a),
            y,
            (depth + (0.192 - depth) * (1 - t) ** 1.37) * rad * cos(a),
        )

    for label, base, start, end in [
        ("Piping", k.accent, 0, 0.085 if name != "Teto" else 0.141),
        ("Knife pleats", k.pants, 0.085 if name != "Teto" else 0.141, 1),
    ]:
        rows = []
        colors = []
        for t in [start, start + 0.015, (start + end) / 2, end - 0.015, end]:
            rows.append([vertex(j, t) for j in range(6 * count)])
            colors.extend(
                mix(base, ink, [0.34, 0.69, 0.32, 0, 0, 0.04][j % 6] + t * t * 0.33)
                for j in range(count * 6)
            )
        k.grid(body, label, colors, rows, loop=True)
    k.section(body, ink, [(hem + 0.026, 0.258, 0.169), (-0.091, 0.173, 0.129)])
    if name == "Miku":
        for j in range(-4, 5):
            for m in range(3):
                k.path(
                    body,
                    gold if m == 0 else "cee5f6",
                    [vertex(j * 6 + q, 0.158 + 0.04 * m, 0.012) for q in (3, 4)],
                    0.0024,
                )
    if name in ("Miku", "Teto"):
        # Flat patterned strap hanging from one side seam to the back waistband.
        rows = []
        colors = []
        for j in range(65):
            t = j / 64
            a = 0.53 + 2.26 * t
            x = (
                (0.20 + (0.139 if name == "Teto" else 0.123) * sin(t * tau / 2))
                * sin(a)
                * (1 if name == "Teto" else -1)
            )
            y = -0.119 - (0.327 if name == "Teto" else 0.279) * sin(t * tau / 2) ** 0.82
            z = (0.15 + 0.19 * sin(t * tau / 2)) * cos(a)
            twist = sin(t * tau / 2)
            rows.append(
                [
                    (
                        x + d * cos(a) * (1 if name == "Teto" else -1),
                        y + d * twist,
                        z - d * sin(a),
                    )
                    for d in (-0.017, 0.017)
                ]
            )
            colors.extend(
                [rgb(k.accent), rgb("ff9aa1" if name == "Teto" else "83f5ef")][
                    :: 1 if (j // 3) % 2 else -1
                ]
            )
        for flip in (False, True):
            k.grid(body, "Hip strap", colors, rows, flip=flip)


def tunic(k):
    body = k.body
    teto = k.name == "Teto"
    trim = k.accent
    k.section(
        body,
        k.skin,
        [
            (0.279, 0.094, 0.078),
            (0.363, 0.063, 0.062),
            (0.414, 0.052, 0.054),
            (0.512, 0.063, 0.064),
        ],
        name="Neck",
    )
    # The same dress form drives the coat and fitted applique.
    pattern = [
        (-0.146, 0.245, 0.185, 0, 0),
        (-0.088, 0.207, 0.158, 0, 0),
        (-0.02, 0.16, 0.124, 0, 0),
        (0.065, 0.136, 0.111, 0, 0),
        (0.148, 0.151, 0.131, 0, 0.011),
        (0.215, 0.169, 0.146, 0, 0.02),
        (0.262, 0.17, 0.126, 0, 0.014),
        (0.314, 0.161, 0.103, 0, 0),
        (0.358, 0.093, 0.076, 0, 0),
    ]
    form = list(spline(pattern, 4))

    def point(y, x, extra=0.004):
        j = next((j for j in range(1, len(form)) if form[j][0] >= y), len(form) - 1)
        a, b = form[j - 1 : j + 1]
        f = (y - a[0]) / (b[0] - a[0])
        _, w, d, _, z = [v + (u - v) * f for v, u in zip(a, b)]
        return x, y, z + d * sqrt(max(0.001, 1 - (x / w) ** 2)) + extra

    def hem(x, y, z, a, t):
        cut = (
            0.018 - abs(sin(a)) * 0.015
            if teto
            else 0.07 * max(0, 1 - abs(sin(a)) / 0.52) - 0.021 * sin(a * 2) ** 2
        )
        return (x, y + (1 - t) ** 4 * cut, z)

    jacket = k.section(
        body, k.shirt, pattern, shape=hem, n=64, steps=4, name="Tunic", cap=teto
    )
    edge = [(v.co.x, v.co.z, -v.co.y) for v in list(jacket.data.vertices)[:64]]
    k.path(body, "27354e" if teto else teal, edge + [edge[0]], 0.004, steps=2)
    k.section(
        body,
        k.shirt,
        [(0.309, 0.111, 0.086), (0.366, 0.081, 0.075), (0.391, 0.073, 0.071)],
        name="Collar",
    )
    k.section(body, trim, [(0.386, 0.075, 0.073), (0.393, 0.074, 0.072)])
    for s in (-1, 1):
        collar = [
            (0, 0.307, 0.141),
            (s * 0.066, 0.387, 0.063),
            (s * 0.124, 0.327, 0.074),
            (s * 0.084, 0.245, 0.144),
        ]
        k.surface(
            body,
            "Point collar",
            "344663" if teto else "f5fbff",
            collar,
            [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)],
        )
        k.path(body, trim if teto else "7083a4", collar + [collar[0]], 0.0033, steps=1)
        if teto:
            # Patch pockets, with overlapping pointed flaps and snap fasteners.
            for c, lo, hi, pad in [
                ("374c68", 0.125, 0.212, 0.006),
                ("6a839b", 0.19, 0.217, 0.012),
            ]:
                rows = []
                for j in range(5):
                    row = []
                    for m in range(6):
                        f = m / 5
                        x = s * (0.045 + f * 0.08)
                        y = lo + (hi - lo) * j / 4 + 0.009 * abs(2 * f - 1)
                        row.append(point(y, x, pad))
                    rows.append(row)
                k.grid(body, "Chest pocket", c, rows, flip=s < 0)
            k.ball(body, trim, *point(0.204, 0.083 * s, 0.017), 0.013, 0.013, 0.008)
        else:
            pts = [
                point(y, s * x)
                for y, x in [
                    (-0.146, 0.119),
                    (-0.074, 0.095),
                    (0.015, 0.074),
                    (0.119, 0.078),
                    (0.201, 0.099),
                    (0.275, 0.097),
                ]
            ]
            k.path(body, "788ba7", pts, 0.0025)
            if s == 1:
                k.box(
                    body, ink, *point(0.224, 0.083, 0.012), 0.062, 0.019, 0.005
                ).rotation_euler.z = 0.44
                k.box(
                    body, rose, *point(0.224, 0.077, 0.017), 0.038, 0.006, 0.003
                ).rotation_euler.z = 0.44
    if teto:
        placket = []
        for j in range(29):
            y, w, d, _, z = form[j]
            placket.append(
                [
                    hem(x, y, z + d * sqrt(1 - (x / w) ** 2) + 0.005, 0, j / 32)
                    for x in (-0.019, 0, 0.019)
                ]
            )
        k.grid(body, "Button placket", trim, placket)
        for y in (0.264, 0.183, 0.098, 0.007, -0.072):
            k.ball(body, ink, *point(y, 0, 0.012), 0.022, 0.022, 0.011)
            k.ball(
                body, "94a2b8", *point(y + 0.003, -0.002, 0.018), 0.008, 0.008, 0.003
            )
    else:
        tie = [
            (-0.047, -0.149, 0.222, 0.001),
            (-0.044, -0.101, 0.216, 0.047),
            (-0.031, -0.04, 0.198, 0.044),
            (-0.012, 0.075, 0.179, 0.034),
            (0, 0.208, 0.184, 0.026),
            (0, 0.279, 0.16, 0.016),
        ]
        k.grid(
            body,
            "Silk tie",
            [
                mix("04b4bc", "55f9eb", f)
                for _ in range(21)
                for f in (0, 0.18, 0.46, 0.14, 0)
            ],
            [
                [
                    (x + w * m, y, z + 0.009 * (1 - abs(m)))
                    for m in (-1, -0.5, 0, 0.5, 1)
                ]
                for x, y, z, w in spline(tie, 4)
            ],
        )
        k.poly(
            body,
            "08b7b6",
            0.158,
            [(-0.032, 0.313), (0.032, 0.313), (0.014, 0.271), (-0.014, 0.271)],
            0.028,
        )
        for j in range(2):
            k.path(
                body,
                ink,
                [
                    (-0.073, -0.074 + j * 0.016, 0.217),
                    (-0.038, -0.079 + j * 0.016, 0.224),
                    (-0.001, -0.07 + j * 0.016, 0.216),
                ],
                0.004,
            )
        k.section(
            body, ink, [(-0.104, 0.171, 0.153), (-0.072, 0.163, 0.147)], name="Belt"
        )
        k.box(body, rose, 0, -0.087, 0.171, 0.061, 0.034, 0.013)
        k.box(body, teal, 0, -0.087, 0.181, 0.041, 0.023, 0.006)


def sleeve(k, s):
    p = k.pivot(k.body, "Arm" + str(s))
    teto = k.name == "Teto"
    shoulder = Vector((s * 0.154, 0.291, 0))
    p["shoulder"] = tuple(shoulder)
    if teto:
        elbow, wrist = (
            ((-0.349, 0.06, -0.019), (-0.203, -0.02, 0.16))
            if s < 0
            else ((0.367, 0.098, 0.029), (0.46, 0.312, 0.192))
        )
    else:
        elbow, wrist = (
            ((-0.329, 0.053, 0.092), (-0.15, 0.151, 0.224))
            if s < 0
            else ((0.241, 0.024, -0.009), (0.318, -0.218, 0.09))
        )
    elbow, wrist = Vector(elbow), Vector(wrist)

    def tube(c, rows, label):
        k.lock(p, c, [(*pt, r) for pt, r in rows], 1.03, n=28, name=label)

    # Continuous shoulder cap and upper arm under the sleeve binding.
    end = shoulder.lerp(elbow, 0.51)
    tube(
        k.skin,
        [
            (shoulder + Vector((-s * 0.056, 0.015, 0)), 0.029),
            (shoulder + Vector((-s * 0.019, 0.017, 0)), 0.046),
            (shoulder, 0.051),
            (shoulder.lerp(elbow, 0.22), 0.061),
            (end, 0.051),
            (elbow, 0.041),
        ],
        "Upper arm",
    )
    cloth = k.shirt if teto else "222538"
    k.bar(p, k.accent, shoulder.lerp(elbow, 0.46), end, 0.057, 0.058)
    k.bar(p, cloth, end, shoulder.lerp(elbow, 0.54), 0.059)
    tube(
        cloth,
        [
            (end, 0.056),
            (shoulder.lerp(elbow, 0.76), 0.05),
            (shoulder.lerp(elbow, 0.918), 0.055),
            (shoulder.lerp(elbow, 0.93).lerp(elbow.lerp(wrist, 0.08), 0.5), 0.061),
            (elbow.lerp(wrist, 0.17), 0.063),
            (elbow.lerp(wrist, 0.48), 0.068),
            (elbow.lerp(wrist, 0.82), 0.083),
            (wrist, 0.097),
        ],
        "Bell sleeve",
    )
    k.bar(p, k.accent, elbow.lerp(wrist, 0.949), wrist, 0.096, 0.098, 32)
    k.bar(p, "0c0b19", wrist, elbow.lerp(wrist, 1.009), 0.085, 0.087, 32)
    k.bar(p, k.skin, elbow.lerp(wrist, 0.96), elbow.lerp(wrist, 1.119), 0.031, 0.027)
    direction = (wrist - elbow).normalized()
    side = Vector((direction.y, -direction.x, 0)).normalized()
    face = direction.cross(side).normalized()
    if face.z < 0:
        face = -face

    def at(t, u=0, offset=0.003):
        return elbow.lerp(wrist, t) + face * (0.061 + 0.033 * t * t + offset) + side * u

    if teto:
        for t in (0.62, 0.785):
            k.bar(
                p,
                "324462",
                elbow.lerp(wrist, t),
                elbow.lerp(wrist, t + 0.06),
                0.078 + (t - 0.62) * 0.05,
                0.08 + (t - 0.62) * 0.05,
                28,
            )
            k.ball(p, rose, *at(t + 0.03, 0, 0.01), 0.014, 0.014, 0.014)
    else:
        # Recessed sequencer panel and two rows of indicator lights.
        k.grid(
            p,
            "Sequencer",
            ink,
            [
                [at(t, u, 0.005) for u in (-0.033, 0, 0.033)]
                for t in (0.24, 0.46, 0.66, 0.89)
            ],
        )
        for j in range(10):
            t = 0.29 + j * 0.054
            k.bar(
                p,
                "f196b3" if j % 3 == 0 else teal,
                at(t, -0.024, 0.008),
                at(t, -0.005 + 0.006 * (j % 3), 0.008),
                0.0025,
                n=6,
            )
            k.ball(
                p, gold if j % 3 else teal, *at(t, 0.02, 0.008), 0.006, 0.006, 0.006, 8
            )
    if s > 0:
        # Numerals follow the slope of the exposed deltoid.
        stamp = k.pivot(
            p, "Arm print", shoulder.lerp(elbow, 0.24) + Vector((0.009, 0, 0.062))
        )
        stamp.rotation_euler.y = -0.37 if teto else -0.21
        for j, digit in enumerate("0401" if teto else "01"):
            x = 0.017 * (j - (1.5 if teto else 0.5))
            for u in [1] if digit == "1" else [-1, 1]:
                k.box(stamp, "d82162", x + u * 0.005, 0, 0, 0.004, 0.026, 0.002)
            for y in [-0.012, 0.012] if digit == "0" else [0] if digit == "4" else []:
                k.box(stamp, "d82162", x, y, 0, 0.013, 0.004, 0.002)
    hand = k.pivot(p, "Hand", elbow.lerp(wrist, 1.076))
    if teto and s > 0:
        # Victory sign. Fold the short fingers into the palm under the thumb.
        hand.rotation_euler.y = 0.075
        k.section(
            hand,
            k.skin,
            [
                (-0.025, 0.024, 0.021),
                (0.018, 0.029, 0.022),
                (0.056, 0.041, 0.023),
                (0.083, 0.034, 0.019),
            ],
            n=20,
            name="Palm",
        )
        for j in range(4):
            x = 0.019 * (j - 1.5)
            if j < 2:
                drift = -0.031 if j == 0 else 0.015
                y = 0.158 + 0.014 * j
                pts = [
                    (x, 0.065, 0, 0.011),
                    (x + drift * 0.51, 0.115, 0.008, 0.01),
                    (x + drift, y, 0.017, 0.007),
                    (x + drift, y + 0.006, 0.019, 0.001),
                ]
            else:
                pts = [
                    (x, 0.069, 0, 0.011),
                    (x, 0.089, 0.019, 0.011),
                    (x - 0.006, 0.072, 0.036, 0.01),
                    (x - 0.009, 0.056, 0.029, 0.006),
                ]
            k.lock(hand, k.skin, pts, 1)
        k.lock(
            hand,
            k.skin,
            [
                (-0.023, 0.022, 0, 0.016),
                (-0.035, 0.051, 0.022, 0.014),
                (-0.02, 0.064, 0.043, 0.012),
                (0.011, 0.064, 0.044, 0.007),
            ],
            1,
        )
    else:
        hand.rotation_euler.y = -0.218 if s > 0 else -2.135 if not teto else -1.087
        hand.rotation_euler.x = -0.19 if s > 0 else 0.076
        k.section(
            hand,
            k.skin,
            [
                (-0.076, 0.035, 0.017),
                (-0.054, 0.039, 0.022),
                (-0.01, 0.026, 0.022),
                (0.043, 0.029, 0.022),
            ],
            n=20,
            name="Palm",
        )
        for j in range(4):
            x = 0.019 * (j - 1.5)
            y = -[0.135, 0.145, 0.131, 0.114][j]
            k.lock(
                hand,
                k.skin,
                [
                    (x, -0.062, 0, 0.011),
                    (x * 1.14, -0.095, 0.004, 0.01),
                    (x * 1.32, y, 0.016, 0.0075),
                    (x * 1.32, y - 0.006, 0.02, 0.001),
                ],
                1,
            )
            if not teto:
                k.ball(hand, teal, x * 1.32, y + 0.004, 0.022, 0.009, 0.012, 0.004, 10)
        k.lock(
            hand,
            k.skin,
            [
                (-0.019, -0.017, 0, 0.016),
                (-0.038, -0.045, 0.009, 0.014),
                (-0.052, -0.066, 0.022, 0.011),
                (-0.056, -0.081, 0.031, 0.003),
            ],
            1,
        )
