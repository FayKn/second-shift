"""Curved facial inlays, hairstyles and headsets in local head coordinates."""

from math import cos, exp, pi, sin, sqrt, tau

from casting import gold, ink, milk, mix, navy, paint, rose, spline
from kit import xyz
from mathutils import Vector

# From chin to crown: half width, depth and forward displacement.
profile = [
    (-0.281, 0.009, 0.013, 0.144),
    (-0.272, 0.056, 0.055, 0.125),
    (-0.246, 0.112, 0.127, 0.073),
    (-0.209, 0.173, 0.181, 0.044),
    (-0.158, 0.236, 0.227, 0.018),
    (-0.103, 0.268, 0.252, 0.007),
    (-0.046, 0.28, 0.266, 0),
    (0.05, 0.282, 0.263, 0),
    (0.143, 0.267, 0.249, 0),
    (0.215, 0.219, 0.205, 0),
    (0.274, 0.135, 0.144, 0),
    (0.3, 0.015, 0.017, 0),
]
sections = list(spline(profile, 4))


def depth(x, y):
    # Slightly flattened across the eyes, with a soft bridge at the nose.
    k = next(
        (k for k in range(1, len(sections)) if sections[k][0] >= y), len(sections) - 1
    )
    a, b = sections[k - 1 : k + 1]
    t = (y - a[0]) / (b[0] - a[0])
    w, d, z = [v + t * (u - v) for v, u in zip(a[1:], b[1:])]
    return (
        z
        + d * max(0, 1 - (x / w) ** 2) ** 0.39
        + 0.017 * exp(-((x / 0.027) ** 2) - ((y + 0.124) / 0.035) ** 2)
    )


def complexion(k, p):
    rows = []
    colors = []
    for y, w, d, z in sections:
        ring = []
        for j in range(72):
            a = tau * j / 72
            x = w * sin(a)
            front = cos(a) > 0
            ring.append((x, y, depth(x, y) if front else z + d * cos(a)))
            blush = exp(-(((abs(x) - 0.159) / 0.069) ** 2) - ((y + 0.136) / 0.036) ** 2)
            shadow = max(0, (y - 0.02) * 1.6) + 0.25 * max(0, 1 - cos(a))
            skin = mix(k.skin, "ad444e", shadow * 0.55)
            colors.append(mix(skin, "ff6277", blush * 0.44 if front else 0))
        rows.append(ring)
    k.grid(p, "Cheeks", colors, rows, loop=True, cap=True)
    for s in (-1, 1):
        k.ball(p, k.skin, s * 0.268, -0.078, 0.003, 0.085, 0.131, 0.079)
        k.ball(p, "df8369", s * 0.279, -0.077, 0.034, 0.045, 0.089, 0.02)


def features(k, p):
    # Project the graphic shapes onto the actual face instead of stacking
    # ellipsoids. Layers follow the cheeks even in a three-quarter view.
    def stroke(c, pts, offset=0.008):
        k.lock(
            p,
            c,
            [(x, y, depth(x, y) + offset, r) for x, y, r in pts],
            0.58,
            n=8,
            name="Linework",
        )

    def spot(c, x, y, w, h, offset):
        k.ball(p, c, x, y, depth(x, y) + offset, w, h, 0.006, 12)

    def eye(s):
        start = len(k.collection.objects)
        xc = s * 0.116
        yc = -0.060 if k.name != "Pager" else -0.052
        height = 0.91 if k.name in ("Miku", "Pager", "Cache") else 1

        def lid(t, top):
            arch = sqrt(max(0, 1 - t * t))
            return yc + 0.010 * t + height * (0.064 * arch if top else -0.057 * arch)

        def panel(name, count, interval, span, col, offset):
            rows = []
            colors = []
            for j in range(count + 1):
                u = interval * (2 * j / count - 1)
                x = xc + s * u
                lo, hi = span(u)
                row = []
                for m in range(13):
                    y = lo + (hi - lo) * m / 12
                    row.append((x, y, depth(x, y) + offset))
                    colors.append(col(u, y, m / 12))
                rows.append(row)
            k.grid(p, name, colors, rows, flip=s == 1)

        panel(
            "Sclera",
            22,
            0.076,
            lambda u: (lid(u / 0.076, False), lid(u / 0.076, True)),
            lambda u, y, t: mix("fffaf3", "b2a1b5", t**5),
            0.004,
        )
        radius = 0.049

        def iris(u):
            h = 0.063 * height * sqrt(max(0, 1 - (u / radius) ** 2))
            return max(lid(u / 0.076, False) + 0.002, yc + 0.004 - h), min(
                lid(u / 0.076, True), yc + 0.004 + h
            )

        def color(u, y, t):
            f = (y - yc) / (0.062 * height)
            r = sqrt((u / radius) ** 2 + (f - 0.05) ** 2)
            base = mix(k.eye, "161329", f + 0.23)
            base = mix(
                base,
                "fff7ac" if k.name not in ("Miku", "Pager", "Standby") else "93ffff",
                (-f - 0.27) * 1.28,
            )
            return mix(base, "26152a", max((r - 0.78) * 5, ((0.43 - r) * 7)))

        panel("Iris", 22, radius, iris, color, 0.009)
        spot("ffffff", xc - 0.018, yc + 0.024, 0.028, 0.029, 0.015)
        spot("ffffff", xc + 0.021, yc - 0.018, 0.011, 0.012, 0.015)
        spot("fff4db", xc + 0.001, yc - 0.037 * height, 0.013, 0.007, 0.015)
        lash = "29162a"
        stroke(
            lash,
            [
                (xc + s * 0.076 * t, lid(t, True) - 0.001, r)
                for t, r in [
                    (-1, 0.001),
                    (-0.87, 0.004),
                    (-0.48, 0.0065),
                    (0, 0.009),
                    (0.56, 0.010),
                    (0.88, 0.012),
                    (1, 0.007),
                ]
            ]
            + [
                (xc + s * 0.071, yc - 0.013, 0.004),
                (xc + s * 0.056, yc - 0.032, 0.0004),
            ],
            0.012,
        )
        stroke(
            lash,
            [
                (xc + s * 0.056, yc + 0.042, 0.009),
                (xc + s * 0.078, yc + 0.047, 0.006),
                (xc + s * 0.098, yc + 0.061, 0.0004),
            ],
            0.013,
        )
        stroke(
            lash,
            [
                (xc + s * 0.069, yc + 0.023, 0.006),
                (xc + s * 0.088, yc + 0.029, 0.0004),
            ],
            0.013,
        )
        stroke(
            "7f3941",
            [
                (xc + s * 0.076 * t, lid(t, False), r)
                for t, r in [(0.94, 0.002), (0.66, 0.003), (0.19, 0.0005)]
            ],
        )
        # Fold the inlays into the cheek along an arc. Leave only the
        # upper lashes above the skin when the lid is fully closed.
        for obj in list(k.collection.objects)[start:]:
            lash_line = obj.name.startswith("Linework") and obj.data.materials[
                0
            ] == paint(lash)
            obj.shape_key_add(name="Basis")
            closed = obj.shape_key_add(name="Blink")
            for v in closed.data:
                pt = v.co + obj.location
                u = (pt.x - xc) / 0.076
                y = yc - 0.031 + 0.023 * u**2 + 0.01 * s * u
                y += (pt.z - yc) * (0.39 if lash_line else 0.022)
                z = depth(pt.x, y) + (0.009 if lash_line else -0.0015)
                v.co = Vector((pt.x, -z, y)) - obj.location
        brow = (
            "753735"
            if k.name in ("Teto", "Cache", "Standby")
            else "126375"
            if k.name == "Miku"
            else "392031"
        )
        arch = 0.016 if s > 0 and k.name in ("Teto", "Pager") else 0
        stroke(
            brow,
            [
                (s * 0.057, 0.054 + arch, 0.003),
                (s * 0.095, 0.057 + arch, 0.007),
                (s * 0.146, 0.066 + arch, 0.005),
                (s * 0.184, 0.055 + arch, 0.0005),
            ],
        )
        for j in range(3):
            x = s * (0.143 + j * 0.015)
            stroke("e88279", [(x, -0.143, 0.001), (x + 0.008, -0.129, 0.002)], 0.003)

    for s in (-1, 1):
        eye(s)
    stroke(
        "cb725d",
        [(-0.007, -0.131, 0.001), (0.002, -0.136, 0.003), (0.009, -0.13, 0.0004)],
        0.003,
    )
    if k.name == "Miku":
        # Open singing smile with a curved lip and a lighter lower edge.
        rows = []
        colors = []
        for j in range(23):
            t = j / 11 - 1
            x = 0.051 * t
            top = -0.168 + 0.006 * t * t
            row = []
            for m in range(9):
                y = top - 0.041 * (1 - t * t) ** 0.76 * (1 - m / 8)
                row.append((x, y, depth(x, y) + 0.005))
                colors.append(mix("ee6673", "6e203b", min(1, m / 5 + t * t)))
            rows.append(row)
        k.grid(p, "Smile", colors, rows, flip=True)
        stroke(
            "732239",
            [(-0.05, -0.163, 0.001), (0, -0.168, 0.0035), (0.05, -0.163, 0.001)],
        )
    else:
        stroke(
            "692138",
            [
                (-0.049, -0.176, 0.001),
                (-0.039, -0.18, 0.004),
                (-0.008, -0.187, 0.0027),
                (0.027, -0.182, 0.003),
                (0.049, -0.167, 0.002),
            ],
        )
    spot("fff4da", 0, -0.202, 0.024, 0.004, 0.005)


def crown(k, p):
    # The hairline climbs above the brows and drops to the nape at the back.
    rows = []
    colors = []
    for j in range(23):
        ring = []
        for m in range(64):
            a = tau * m / 64
            angle = (
                1.22
                + 0.97 * (1 - min(1, max(0, (cos(a) - 0.36) * 2.3)))
                + 0.33 * (1 - cos(a))
            ) * (0.999 - j / 22) + 0.003
            x = 0.318 * sin(angle) * sin(a)
            y = 0.046 + 0.327 * cos(angle)
            z = -0.025 + 0.323 * sin(angle) * cos(a)
            ring.append((x, y, z))
            colors.append(
                mix(
                    k.hair,
                    ink,
                    0.12 + 0.46 * max(0, 0.35 - y * 2.7) + 0.035 * sin(a * 22),
                )
            )
        rows.append(ring)
    k.grid(p, "Hairline", colors, rows, loop=True)


def strand(
    k,
    p,
    points,
    base=None,
    light=None,
    *,
    thick=0.48,
    gloss=0.42,
    width=0.125,
    name="Fringe",
    steps=6,
):
    """Sculpt a tapered blade. The painted highlight bends across its ridge."""
    pts = list(spline(points, steps))
    rows = []
    colors = []
    base = base or k.hair
    light = light or k.shine
    for j, (x, y, z, r) in enumerate(pts):
        before = pts[max(0, j - 1)]
        after = pts[min(j + 1, len(pts) - 1)]
        dx, dy = after[0] - before[0], after[1] - before[1]
        l = max(0.00001, sqrt(dx * dx + dy * dy))
        t = j / (len(pts) - 1)
        ring = []
        for m in range(18):
            a = tau * m / 18
            u, v = sin(a), cos(a)
            w = max(0.0003, r)
            ring.append(
                (
                    x - w * dy / l * u,
                    y + w * dx / l * u,
                    z + w * thick * v * (1 - 0.18 * abs(u)),
                )
            )
            tone = mix(base, ink, 0.05 + 0.39 * (1 - v) + 0.20 * t**4)
            tone = mix(tone, light, max(0, 0.27 - 0.72 * abs(u + 0.34)))
            band = abs(
                (t - gloss + 0.042 * u + 0.017 * cos(6 * u) + 0.014 * sin(13 * u))
                / width
            )
            shine = max(0, 1 - band**2) * max(0, 1 - abs(u + 0.14) ** 1.8) * max(0, v)
            tone = mix(tone, light, shine)
            if name in ("Fringe", "Ribbon fall"):
                flare = max(0, 1 - abs(band - 0.18) * 3.9) * max(0, v) ** 2
                tone = mix(tone, "fff6f1", flare * 0.57)
            colors.append(tone)
        rows.append(ring)
    obj = k.grid(p, name, colors, rows, loop=True, cap=True, flip=True)
    obj["strand"] = name
    return obj


def headset(k, p):
    trim = "ed2674" if k.name == "Miku" else k.accent
    for s in (-1, 1):
        for r, a, b, c in [
            (0.126, 0.268, 0.331, ink),
            (0.105, 0.33, 0.352, trim),
            (0.092, 0.35, 0.363, navy),
            (0.067, 0.361, 0.37, ink),
        ]:
            k.bar(p, c, (s * a, -0.048, -0.008), (s * b, -0.048, -0.008), r, n=32)
        for j in (-1, 0, 1):
            k.box(
                p,
                trim,
                s * 0.371,
                -0.046,
                0.021 * j,
                0.008,
                0.062 - abs(j) * 0.027,
                0.01,
            )
    k.path(
        p,
        ink,
        [
            (-0.33, -0.073, 0.022),
            (-0.306, -0.148, 0.163),
            (-0.225, -0.198, 0.25),
            (-0.138, -0.201, 0.276),
        ],
        0.007,
    )
    k.bar(p, ink, (-0.157, -0.201, 0.276), (-0.106, -0.201, 0.28), 0.014)
    k.bar(p, trim, (-0.13, -0.201, 0.278), (-0.122, -0.201, 0.278), 0.015)


def singers(k, p):
    teto = k.name == "Teto"
    for s in (-1, 1):

        def lock(pts, s=s, **kw):
            return strand(k, p, [(s * x, y, z, w) for x, y, z, w in pts], **kw)

        lock(
            [
                (0.045, 0.327, -0.02, 0.04),
                (0.22, 0.213, -0.12, 0.109),
                (0.244, -0.015, -0.129, 0.085),
                (0.208, -0.211, -0.066, 0.062),
                (0.128, -0.258, -0.006, 0.002),
            ],
            thick=1,
        )
        lock(
            [
                (0.056, 0.323, 0.119, 0.047),
                (0.211, 0.218, 0.173, 0.104),
                (0.265, 0.033, 0.159, 0.062),
                (0.252, -0.124, 0.158, 0.037),
                (0.18 if teto else 0.173, -0.22 if teto else -0.326, 0.213, 0.001),
            ],
            thick=0.72,
        )
        lock(
            [
                (0.183, 0.258, 0.151, 0.034),
                (0.268, 0.105, 0.15, 0.048),
                (0.295, -0.06, 0.12, 0.028),
                (0.256, -0.214, 0.127, 0.0003),
            ],
            thick=0.7,
        )
        if teto:
            lock(
                [
                    (0.046, 0.313, 0.178, 0.043),
                    (0.215, 0.204, 0.161, 0.071),
                    (0.313, 0.107, 0.116, 0.032),
                    (0.406, 0.091, 0.069, 0.001),
                ]
            )
            drill(k, p, s)
        else:
            # Square open clasps, with a bright inset on the outer edge.
            clip = k.pivot(p, "Ribbon clasp", (s * 0.302, 0.233, -0.06))
            clip.rotation_euler.y = s * 0.37
            clip.rotation_euler.z = s * -0.32
            for sign in (-1, 1):
                k.box(clip, ink, sign * 0.057, 0, 0, 0.032, 0.221, 0.209, b=0.005)
                k.box(clip, ink, 0, sign * 0.104, 0, 0.129, 0.03, 0.21)
                k.box(clip, "fc2878", sign * 0.057, 0, 0.107, 0.011, 0.197, 0.006)
                k.box(clip, "fc2878", 0, sign * 0.098, 0.107, 0.118, 0.01, 0.006)
    # Part the fringe on opposite sides, leaving both eyes readable.
    sign = 1 if teto else -1

    def fringe(pts, **kw):
        strand(k, p, [(x * sign, y, z, r) for x, y, z, r in pts], **kw)

    fringe(
        [
            (0.073, 0.34, 0.058, 0.037),
            (-0.035, 0.307, 0.183, 0.092),
            (-0.174, 0.187, 0.241, 0.096),
            (-0.251, 0.077, 0.219, 0.056),
            (-0.333, -0.002 if teto else -0.108, 0.168, 0.0005),
        ],
        thick=0.63,
    )
    fringe(
        [
            (0.06, 0.338, 0.081, 0.05),
            (0.143, 0.283, 0.193, 0.085),
            (0.196, 0.17, 0.232, 0.078),
            (0.235, 0.045, 0.211, 0.041),
            (0.32 if teto else 0.268, -0.067 if teto else -0.092, 0.167, 0.0002),
        ],
        thick=0.63,
    )
    fringe(
        [
            (0.04, 0.352, 0.062, 0.032),
            (0.063, 0.298, 0.214, 0.066),
            (0.054, 0.189, 0.287, 0.069),
            (0.014, 0.067, 0.298, 0.044),
            (-0.052, -0.059, 0.282, 0.0004),
        ],
        thick=0.66,
    )
    fringe(
        [
            (0.025, 0.34, 0.134, 0.017),
            (-0.094, 0.254, 0.258, 0.031),
            (-0.17, 0.142, 0.287, 0.02),
            (-0.243, 0.053, 0.27, 0.0003),
        ],
        thick=0.4,
    )
    if teto:
        strand(
            k,
            p,
            [
                (0.017, 0.328, 0.085, 0.008),
                (-0.009, 0.425, 0.073, 0.02),
                (0.03, 0.49, 0.038, 0.023),
                (0.106, 0.518, 0.026, 0.015),
                (0.188, 0.509, 0.001, 0.0002),
            ],
            thick=0.8,
            name="Cowlick",
        )
    else:
        tails(k, p)


def drill(k, p, s):
    # A continuous hollow corkscrew, with a rounded rectangular profile,
    # progressively more daylight between the turns and a flick at the tip.
    rows = []
    colors = []
    k.bar(p, "85203e", (s * 0.208, 0.166, -0.077), (s * 0.409, 0.181, -0.077), 0.084)
    for j in range(161):
        t = j / 160
        a = t * tau * 4.65 + pi
        f = 1 - t
        r = 0.148 * f**0.78 + 0.007
        x = 0.46 + 0.034 * t - 0.011 * cos(t * pi)
        y = 0.199 - 0.579 * t
        z = -0.082 + 0.032 * t
        ring = []
        for m in range(16):
            b = m * tau / 16
            u, v = cos(b), sin(b)
            radius = r + 0.032 * f**0.62 * u * (1 + 0.5 * v * v) + 0.009 * f * v
            height = 0.088 * f**0.64 * v * (1 + 0.43 * u * u)
            ring.append(
                (
                    s * (x + radius * cos(a)),
                    y + height + 0.037 * cos(a) * f,
                    z + radius * sin(a),
                )
            )
            base = mix("ea3457", "610e37", 0.13 + 0.39 * (1 - u) - 0.21 * v)
            stripe = max(0, sin(a + 0.37)) ** 11
            base = mix(base, "ff9a9d", max(0, u) * stripe * (0.62 + 0.23 * v))
            colors.append(mix(base, "ff7988", max(0, v) ** 4 * 0.58))
        rows.append(ring)
    k.grid(p, "Spiral ribbon", colors, rows, loop=True, cap=True, flip=s < 0)[
        "strand"
    ] = "Drill"


def tails(k, p):
    # Keep the roots aligned to the tilted head but let the lengths hang
    # in the body's frame. Vary width, turn and depth along each silhouette.
    for s in (-1, 1):
        origin = (
            p.location
            + p.rotation_euler.to_matrix() @ xyz((s * 0.302, 0.233, -0.06)) * p.scale.x
        )
        pivot = k.pivot(k.body, "Twin tail", (origin.x, origin.z, -origin.y))
        rise = 0.084 if s < 0 else 0
        points = [
            (0, 0, 0, 0.052),
            (0.087, 0.009, -0.038, 0.079),
            (0.153, -0.118, -0.082, 0.099),
            (0.233, -0.415, -0.134, 0.115),
            (0.375, -0.793, -0.14, 0.128),
            (0.438, -1.16 + rise, -0.112, 0.159),
            (0.411, -1.377 + rise, -0.072, 0.131),
            (0.367, -1.539 + rise, 0.019, 0.084),
            (0.389, -1.66 + rise, 0.071, 0.034),
            (0.478, -1.731 + rise, 0.108, 0.0004),
        ]
        for j in range(3):
            pts = []
            for m, (x, y, z, w) in enumerate(points):
                factor = sin(m * pi / 18)
                x += factor * (0.026 * sin(m * 0.8 + s) + [0, -0.074, 0.089][j])
                y += factor * factor * [0, 0.151, 0.096][j]
                if j == 1:
                    x -= max(0, m - 6) ** 2 * 0.02
                if j == 2:
                    x += max(0, m - 6) * 0.011
                pts.append(
                    (
                        s * x,
                        y,
                        z + factor * [0, -0.034, -0.064][j],
                        w * [1, 0.64, 0.59][j],
                    )
                )
            strand(
                k,
                pivot,
                pts,
                ["09cacc", "018ca6", "16b9c9"][j],
                "8afff6",
                thick=0.84,
                gloss=0.35 + 0.04 * j,
                width=0.061,
                steps=6,
                name="Ribbon fall",
            )
        # Narrow strands catch light against the darker underside.
        for j in (-1, 1):
            pts = [
                (
                    s
                    * (x + j * w * 0.52 + 0.026 * sin(m * 0.8 + s) * sin(m * pi / 18)),
                    y,
                    z + w * 0.64,
                    w * 0.081 * sin(m * pi / 9),
                )
                for m, (x, y, z, w) in enumerate(points)
            ]
            strand(
                k,
                pivot,
                pts,
                "5df3ef" if j == 1 else "039bae",
                "bcfff8",
                gloss=0.29,
                steps=4,
                name="Filament",
            )


def crew(k, p):
    name = k.name
    h, l, a = k.hair, k.shine, k.accent
    # Cut a different silhouette for every role. Buns and braids sit behind
    # the fringe so they stay distinct as the model turns.
    if name == "Pager":
        for j in range(7):
            x = -0.248 - 0.04 * sin(j * 0.64) - j * 0.021
            y = -0.126 - j * 0.112
            for s in (-1, 1):
                strand(
                    k,
                    p,
                    [
                        (x + 0.091 * s, y + 0.096, -0.153, 0.014),
                        (x + s * 0.065, y + 0.015, -0.167, 0.078 - 0.004 * j),
                        (x - s * 0.048, y - 0.12, -0.115, 0.056 - j * 0.004),
                        (x - s * 0.061, y - 0.168, -0.1, 0.001),
                    ],
                    h if s == 1 else "6235a2",
                    l,
                    thick=1.38,
                    name="Braid",
                )
        k.bar(p, "af82ff", (-0.34, -0.863, -0.13), (-0.342, -0.912, -0.13), 0.082)[
            "strand"
        ] = "Braid"
        strand(
            k,
            p,
            [
                (-0.342, -0.899, -0.138, 0.054),
                (-0.35, -1.03, -0.163, 0.086),
                (-0.487, -1.178, -0.157, 0.0005),
            ],
            "7c48da",
            l,
            name="Braid",
        )
        for j in range(4):
            strand(
                k,
                p,
                [
                    (0.135, 0.263, 0.086, 0.036),
                    (0.038, 0.219 + 0.023 * j, 0.238, 0.072),
                    (-0.128, 0.104 + 0.038 * j, 0.268, 0.059),
                    (-0.244, 0.024 + 0.043 * j, 0.232, 0.033),
                    (-0.303, -0.146 + 0.084 * j, 0.116, 0.001),
                ],
                "965eff" if j == 1 else h,
                l,
                thick=0.56,
            )
        strand(
            k,
            p,
            [
                (0.099, 0.321, 0.134, 0.03),
                (0.194, 0.23, 0.211, 0.076),
                (0.242, 0.062, 0.197, 0.059),
                (0.256, -0.139, 0.152, 0.001),
            ],
        )
        for j in range(2):
            k.box(
                p,
                milk,
                0.213,
                0.125 + j * 0.037,
                0.255 - j * 0.009,
                0.107,
                0.015,
                0.013,
                0.39,
            ).rotation_euler.z = 0.53
    else:
        for s in (-1, 1):
            if name == "Standby":
                for j in range(4):
                    strand(
                        k,
                        p,
                        [
                            (s * 0.192, 0.184, 0.078 - j * 0.061, 0.076),
                            (s * (0.261 + 0.012 * j), -0.012, 0.15 - j * 0.076, 0.069),
                            (s * 0.276, -0.255, 0.14 - j * 0.079, 0.068),
                            (
                                s * (0.192 + 0.023 * j),
                                -0.409 + 0.028 * j,
                                0.112 - j * 0.054,
                                0.008,
                            ),
                        ],
                        thick=1,
                    )
            if name == "Cache":
                k.ring(p, gold, s * 0.282, -0.189, 0.068, 0.036, 0.009, 1.35)
            strand(
                k,
                p,
                [
                    (s * 0.14, 0.283, 0.158, 0.061),
                    (s * 0.246, 0.089, 0.19, 0.05),
                    (s * 0.24, -0.095, 0.177, 0.034),
                    (s * 0.193, -0.267, 0.183, 0.002),
                ],
            )
            for j in range(2):
                strand(
                    k,
                    p,
                    [
                        (0.065, 0.321, 0.112, 0.046),
                        (
                            s * (0.109 + j * 0.066),
                            0.219 + j * 0.018,
                            0.227 - 0.025 * j,
                            0.081,
                        ),
                        (
                            s * (0.201 + j * 0.047),
                            0.136 + j * 0.026,
                            0.236 - 0.053 * j,
                            0.056,
                        ),
                        (s * (0.261 + j * 0.047), -0.014 + 0.082 * j, 0.15, 0.001),
                    ],
                )
        if name == "Cache":
            start = len(k.collection.objects)
            k.ball(p, h, 0, 0.343, -0.157, 0.422, 0.332, 0.369, 24)
            for j in range(6):
                a = j * tau / 6
                strand(
                    k,
                    p,
                    [
                        (0, 0.336, -0.139, 0.018),
                        (0.16 * cos(a), 0.326 + 0.139 * sin(a), -0.073, 0.066),
                        (
                            0.162 * cos(a + 0.95),
                            0.339 + 0.131 * sin(a + 0.95),
                            -0.045,
                            0.062,
                        ),
                        (0.05, 0.34, -0.018, 0.001),
                    ],
                    thick=1,
                )
            k.ring(p, rose, 0, 0.361, -0.07, 0.167, 0.017, 0.74)
            k.bar(p, ink, (-0.27, 0.254, -0.09), (0.231, 0.52, -0.101), 0.014)
            k.bar(p, rose, (0.19, 0.497, -0.099), (0.244, 0.525, -0.099), 0.017)
            for bit in list(k.collection.objects)[start:]:
                bit["strand"] = "Bun"
        # Side part with a pair of tapered wisps below the hairline.
        for j in range(3):
            strand(
                k,
                p,
                [
                    (0.087, 0.258, 0.147, 0.036),
                    (0.043, 0.203 + 0.011 * j, 0.243, 0.047),
                    (-0.058, 0.132 + 0.027 * j, 0.282, 0.043),
                    (-0.169, 0.078 + 0.033 * j, 0.236, 0.025),
                    (-0.231, 0.013 + 0.029 * j, 0.152, 0.001),
                ],
                thick=0.59,
            )
        strand(
            k,
            p,
            [
                (0.062, 0.269, 0.139, 0.04),
                (0.13, 0.185, 0.243, 0.062),
                (0.175, 0.11, 0.245, 0.032),
                (0.238, 0.065, 0.17, 0.001),
            ],
        )
    if name == "Standby":
        brim = "1b696a"
        k.section(
            p,
            "279486",
            [
                (0.123, 0.337, 0.332),
                (0.246, 0.364, 0.333),
                (0.364, 0.302, 0.287),
                (0.434, 0.188, 0.169),
                (0.466, 0.026, 0.023, -0.067, 0),
            ],
            name="Beanie",
        )
        k.section(
            p,
            brim,
            [
                (0.092, 0.349, 0.34),
                (0.109, 0.368, 0.362),
                (0.223, 0.365, 0.36),
                (0.238, 0.35, 0.34),
            ],
            name="Fold",
        )
        for j in range(38):
            t = tau * j / 38
            k.path(
                p,
                brim,
                [
                    (0.36 * sin(t), 0.096, 0.35 * cos(t)),
                    (0.367 * sin(t), 0.166, 0.361 * cos(t)),
                    (0.359 * sin(t), 0.229, 0.351 * cos(t)),
                ],
                0.006,
            )
        k.box(p, milk, 0, 0.163, 0.367, 0.169, 0.103, 0.015, b=0.008)
        for j in range(3):
            k.box(
                p,
                a,
                -0.042 + 0.042 * j,
                0.163,
                0.381,
                0.021,
                0.029 + 0.012 * j,
                0.021,
            )
        k.ball(p, gold, -0.071, 0.461, 0, 0.142, 0.135, 0.142)
    if name == "Cache":
        for s in (-1, 1):
            lens = k.pivot(p, "Lens", (s * 0.126, -0.057, 0.282))
            lens.rotation_euler.z = s * 0.31
            k.ring(lens, "552438", 0, 0, 0, 0.106, 0.009, 0.856)
            k.path(
                lens,
                ink,
                [
                    (s * 0.106, 0.015, 0),
                    (s * 0.137, 0.015, -0.061),
                    (s * 0.176, 0.01, -0.202),
                ],
                0.009,
            )
            k.box(lens, gold, s * 0.107, 0.011, 0.004, 0.021, 0.013, 0.019)
        k.path(
            p,
            ink,
            [(-0.026, -0.058, 0.309), (0, -0.049, 0.32), (0.026, -0.058, 0.309)],
            0.007,
        )


def sculpt_head(k):
    name = k.name
    scale, tilt, turn = {
        "Miku": (0.612, -0.133, 0.057),
        "Teto": (0.611, 0.096, -0.085),
        "Pager": (0.665, -0.095, 0.093),
        "Cache": (0.61, 0.109, -0.075),
        "Standby": (0.629, 0.077, 0.093),
    }[name]
    p = k.pivot(
        k.body, "Head", (0, 0.594 if name in ("Miku", "Teto") else 0.578, 0.012)
    )
    p.scale = (scale,) * 3
    # Euler Y is roll in Blender. Tilt toward the audience below the stage.
    p.rotation_euler = (0.105, tilt, turn)
    complexion(k, p)
    features(k, p)
    crown(k, p)
    if name in ("Miku", "Teto", "Pager"):
        headset(k, p)
    if name in ("Miku", "Teto"):
        singers(k, p)
    else:
        crew(k, p)
