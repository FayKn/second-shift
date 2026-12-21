"""The night crew. Build with Blender or via Blender MCP.

Coordinates are local to the anatomical pivots. Aerial roots sit at their
centre of flight. All ground units start at the contact patch of their feet.
"""

import math
import sys
from pathlib import Path

import bpy

folder = Path(__file__).resolve().parent
if str(folder) not in sys.path:
    sys.path.insert(0, str(folder))
from kit import Kit, material, xyz


def swatches():
    return {
        k: material('HR.' + k, hex_, k in ('LED', 'Error', 'Gold', 'Laser', 'Ice', 'Acid'))
        for k, hex_ in {
            'black': '101529',
            'rubber': '292b46',
            'iron': '50547a',
            'silver': 'a9c5d5',
            'paper': 'f5f7e8',
            'white': 'f6ffff',
            'navy': '193d6d',
            'red': 'ed1236',
            'wine': '700f35',
            'yellow': 'ffbe0d',
            'orange': 'ff5b12',
            'violet': '843bef',
            'purple': '441967',
            'pink': 'ff2d80',
            'teal': '00888d',
            'blue': '186bef',
            'sky': '55d4fe',
            'lime': 'aadc17',
            'mocha': '5a2331',
            'tan': 'd9944a',
            'LED': '27ffe3',
            'Error': 'ff2645',
            'Gold': 'ffdb30',
            'Laser': 'ff47bf',
            'Ice': 'f6ffff',
            'Acid': 'c4ff24',
        }.items()
    }


class Employee(Kit):
    def __init__(self, scene, name, m):
        super().__init__(scene, name)
        self.m = m
        self.root['staff'] = name

    def eyes(self, p, x, y, z, color='LED', scale=1, tilt=0.24):
        for s in (-1, 1):
            self.box(
                p,
                'Pixel brow',
                self.m[color],
                (x + s * 0.111 * scale, y, z),
                (0.135 * scale, 0.048 * scale, 0.026 * scale),
                0.008,
                s * tilt,
            )

    def tie(self, p, at, color='red', length=0.32):
        self.plate(
            p,
            'Tie',
            self.m[color],
            [
                (-0.046, 0),
                (0.046, 0),
                (0.026, -0.058),
                (0.063, -length + 0.068),
                (0.008, -length),
                (-0.064, -length + 0.061),
                (-0.026, -0.058),
            ],
            0.034,
            at,
            0.006,
        )

    def joint(self, p, at, r=0.085, face='silver'):
        self.dial(p, 'Servo', self.m['rubber'], at, r, 0.14)
        self.dial(p, 'Hub', self.m[face], (at[0], at[1], at[2] + 0.075), r * 0.57, 0.034, 8)

    def legs(self, y, color, boot, span=0.145, skate=False):
        m = self.m
        for s in (-1, 1):
            k = 0.055 * s
            leg = self.pivot(self.root, 'leg' + str(s), (s * span, y, 0))
            foot = 0.255 if skate else 0.14
            self.post(leg, 'Piston', m['rubber'], (0, 0, 0), (k, -y * 0.44, 0.054), 0.075, 7, 0.055)
            self.post(
                leg, 'Shin', m[color], (k, -y * 0.44, 0.054), (k, -y + foot, -0.04), 0.084, 7, 0.052
            )
            self.joint(leg, (k, -y * 0.44, 0.058), 0.084)
            self.box(leg, 'Shoe', m[boot], (k, -y + foot, 0.029), (0.211, 0.154, 0.36), 0.035)
            self.box(leg, 'Sole', m['black'], (k, -y + foot - 0.078, 0.041), (0.24, 0.062, 0.395), 0.019)
            self.box(
                leg, 'Toe cap', m['paper'], (k, -y + foot + 0.004, 0.165), (0.21, 0.081, 0.099), 0.012
            )
            if skate:
                for j in [-1, 1]:
                    self.post(
                        leg,
                        'Wheel',
                        m['rubber'],
                        (k - 0.103, -y + 0.083, j * 0.109),
                        (k + 0.103, -y + 0.083, j * 0.109),
                        0.084,
                    )
                    self.post(
                        leg,
                        'Hub',
                        m['Gold'],
                        (k, -y + 0.083, j * 0.109),
                        (k + 0.108 * s, -y + 0.083, j * 0.109),
                        0.045,
                    )
                self.dial(leg, 'Jet', m['iron'], (k, -y + 0.267, -0.202), 0.098, 0.124, 8, 0.073)
                self.dial(leg, 'Flame', m['Gold'], (k, -y + 0.267, -0.373), 0.009, 0.24, 7, 0.073)


def hotfix(g):
    m = g.m
    g.legs(0.87, 'red', 'orange', skate=True)
    t = g.pivot(g.root, 'chest', (0, 0.88, 0))
    g.lathe(
        t,
        'Safety jacket',
        m['orange'],
        (0, 0, 0),
        [(-0.1, 0.197, 0.16), (0.05, 0.18, 0.112), (0.46, 0.312, 0.18), (0.56, 0.176, 0.127)],
        8,
    )
    g.box(t, 'Tool belt', m['black'], (0, -0.015, 0), (0.445, 0.119, 0.324), 0.024)
    g.box(t, 'Buckle', m['silver'], (0, -0.015, 0.17), (0.11, 0.063, 0.029), 0.008)
    for s in (-1, 1):
        g.box(
            t, 'Reflector', m['Gold'], (s * 0.143, 0.288, 0.149), (0.062, 0.44, 0.037), 0.006, -s * 0.18
        )
        g.dial(t, 'Radio', m['black'], (s * 0.267, 0.403, 0), 0.128, 0.21, 10)
        g.post(t, 'Canister', m['red'], (s * 0.117, 0.047, -0.21), (s * 0.117, 0.53, -0.214), 0.106)
        g.post(t, 'Gas cap', m['silver'], (s * 0.117, 0.52, -0.21), (s * 0.117, 0.61, -0.214), 0.068)
        a = g.pivot(t, 'arm' + str(s), (s * 0.28, 0.408, 0))
        g.post(a, 'Sleeve', m['rubber'], (0, 0, 0), (0.153 * s, -0.253, -0.02), 0.107, 8, 0.059)
        g.post(
            a, 'Cuff', m['orange'], (0.153 * s, -0.253, -0.02), (0.17 * s, -0.42, 0.156), 0.066, 8, 0.095
        )
        g.box(a, 'Glove', m['black'], (0.17 * s, -0.469, 0.18), (0.146, 0.159, 0.162), 0.034)
        if s > 0:
            g.post(a, 'Driver', m['iron'], (0.17, -0.587, 0.13), (0.17, 0.057, 0.327), 0.047, 6)
            g.plate(
                a,
                'Spanner',
                m['silver'],
                [
                    (-0.071, -0.084),
                    (-0.132, -0.023),
                    (-0.137, 0.109),
                    (-0.081, 0.167),
                    (-0.063, 0.044),
                    (0, 0.008),
                    (0.076, 0.036),
                    (0.077, 0.163),
                    (0.139, 0.099),
                    (0.129, -0.034),
                    (0.068, -0.084),
                ],
                0.068,
                (0.17, 0.077, 0.332),
                0.012,
            )
        else:
            g.dial(a, 'Torch', m['iron'], (-0.17, -0.439, 0.329), 0.092, 0.235, 8, 0.057)
            g.dial(a, 'Pilot', m['LED'], (-0.17, -0.439, 0.572), 0.049, 0.28, 6, 0.006)
    h = g.pivot(t, 'head', (0, 0.585, 0.035))
    g.box(h, 'Welding mask', m['black'], (0, 0.141, 0.04), (0.527, 0.448, 0.406), 0.075)
    g.plate(
        h,
        'Face shield',
        m['red'],
        [
            (-0.26, 0.322),
            (0.26, 0.322),
            (0.235, 0.058),
            (0.129, -0.071),
            (-0.13, -0.071),
            (-0.235, 0.058),
        ],
        0.101,
        (0, 0, 0.228),
        0.024,
    )
    g.box(h, 'Goggles', m['black'], (0, 0.194, 0.289), (0.463, 0.149, 0.081), 0.028)
    g.eyes(h, 0, 0.195, 0.335, 'Gold', 1, 0.21)
    for i in range(-1, 2):
        g.box(h, 'Filter', m['wine'], (0.056 * i, 0.041, 0.294), (0.026, 0.092, 0.032), 0.004)
    g.oval(h, 'Helmet', m['orange'], (0, 0.365, 0), (0.629, 0.393, 0.552))
    g.box(h, 'Brim', m['yellow'], (0, 0.324, 0.067), (0.666, 0.062, 0.626), 0.027)
    g.box(h, 'Status bar', m['paper'], (0, 0.462, 0), (0.078, 0.208, 0.363), 0.029)
    g.dial(h, 'Emergency light', m['Gold'], (0, 0.426, 0.249), 0.056, 0.089)


def merge(g):
    m = g.m
    g.legs(0.8, 'purple', 'violet')
    t = g.pivot(g.root, 'chest', (0, 0.824, 0))
    g.box(t, 'Torso', m['rubber'], (0, 0.235, 0), (0.42, 0.55, 0.31), 0.064)
    g.tie(t, (0, 0.47, 0.194), 'white')
    for s, col, lit, other in [(-1, 'pink', 'Laser', 'purple'), (1, 'teal', 'LED', 'blue')]:
        g.box(t, 'Split lapel', m[col], (s * 0.13, 0.292, 0.164), (0.121, 0.44, 0.061), 0.012, -s * 0.3)
        h = g.pivot(t, 'half' + str(s), (s * 0.155, 0.552, 0.018))
        g.box(h, 'Branched shell', m[col], (s * 0.046, 0.24, 0), (0.382, 0.515, 0.458), 0.054)
        g.box(h, 'Visor', m['black'], (s * 0.045, 0.205, 0.211), (0.37, 0.253, 0.107), 0.031)
        g.box(h, 'Slash eye', m[lit], (s * 0.032, 0.21, 0.267), (0.22, 0.067, 0.024), 0.014, s * 0.32)
        g.post(h, 'Branch', m[other], (0, 0.458, 0), (s * 0.205, 0.66, 0), 0.042, 8)
        g.dial(h, 'Commit', m[col], (s * 0.21, 0.66, 0), 0.108, 0.133, 10)
        g.dial(h, 'Hash', m[lit], (s * 0.21, 0.66, 0.067), 0.065, 0.023, 10)
        a = g.pivot(t, 'arm' + str(s), (0.263 * s, 0.401, 0))
        g.post(a, 'Upper arm', m[other], (0, 0, 0), (0.16 * s, -0.191, 0), 0.098, 8, 0.066)
        g.post(a, 'Gauntlet', m['black'], (0.16 * s, -0.191, 0), (0.2 * s, -0.371, 0.188), 0.08, 8, 0.114)
        g.joint(a, (0.20 * s, -0.387, 0.19), 0.111, col)
        for j, mat, f in [(0, 'black', 1.09), (1, col, 1), (2, lit, 0.44)]:
            g.plate(
                a,
                'Shears',
                m[mat],
                [
                    (s * x * f, y * f)
                    for x, y in [(-0.062, -0.064), (0.085, -0.017), (0.24, 0.537), (-0.025, 0.122)]
                ],
                0.044,
                (0.201 * s, -0.387, 0.262 + j * 0.038),
                0.006,
            )
        g.box(a, 'Shoulder', m[col], (0.017 * s, 0, 0), (0.223, 0.217, 0.34), 0.043, s * 0.23)
        g.dial(a, 'Light', m[lit], (0.033 * s, 0, 0.17), 0.042, 0.016)
    g.plate(
        t,
        'Conflict',
        m['Ice'],
        [(-0.044, 0), (0.032, 0.13), (-0.017, 0.13), (0.047, 0.285), (-0.074, 0.089), (-0.025, 0.089)],
        0.034,
        (0, 0.682, 0.31),
    )


def duck(g):
    m = g.m
    t = g.pivot(g.root, 'chest')
    g.oval(t, 'Hull', m['yellow'], (0, -0.139, -0.04), (0.905, 0.56, 1.08))
    g.oval(t, 'Bib', m['paper'], (0, -0.213, 0.199), (0.596, 0.37, 0.548))
    g.post(t, 'Tail', m['yellow'], (0, -0.139, -0.28), (0, 0.11, -0.676), 0.242, 7, 0.035)
    h = g.pivot(t, 'head', (0, 0.018, 0.136))
    g.oval(h, 'Duckling', m['yellow'], (0, 0.193, 0), (0.715, 0.658, 0.678))
    g.lathe(
        h,
        'Bill',
        m['orange'],
        (0, 0.068, 0.343),
        [(-0.052, 0.171, 0.148), (0.013, 0.263, 0.204), (0.077, 0.16, 0.154)],
        10,
    )
    g.box(h, 'Gape', m['mocha'], (0, 0.06, 0.501), (0.299, 0.023, 0.079), 0.006)
    g.cable(
        h,
        'Headband',
        m['black'],
        [
            (-0.358, 0.162, 0),
            (-0.342, 0.373, 0),
            (-0.185, 0.545, 0),
            (0.185, 0.545, 0),
            (0.342, 0.373, 0),
            (0.358, 0.162, 0),
        ],
        0.042,
        8,
    )
    for s in (-1, 1):
        g.oval(h, 'Eye', m['black'], (0.149 * s, 0.236, 0.277), (0.098, 0.154, 0.069))
        g.dial(h, 'Eye shine', m['Ice'], (s * 0.149 - 0.009, 0.265, 0.309), 0.023, 0.024, 8)
        g.post(h, 'Ear cup', m['black'], (0.285 * s, 0.193, 0), (0.425 * s, 0.193, 0), 0.159, 10)
        g.post(h, 'Sync light', m['LED'], (0.425 * s, 0.193, 0), (0.444 * s, 0.193, 0), 0.117, 10)
        g.post(h, 'Ear cap', m['navy'], (0.444 * s, 0.193, 0), (0.471 * s, 0.193, 0), 0.077, 10)
        g.plate(
            t,
            'Bow tie',
            m['red'],
            [(0, 0), (0.147 * s, 0.083), (0.147 * s, -0.08)],
            0.058,
            (0, -0.144, 0.466),
            0.008,
        )
        g.post(t, 'Strut', m['navy'], (0.32 * s, -0.165, 0), (0.577 * s, -0.095, -0.044), 0.061, 8)
        g.oval(t, 'Duct', m['black'], (0.563 * s, -0.125, -0.027), (0.259, 0.287, 0.331), 8)
        g.post(t, 'Axle', m['silver'], (0.563 * s, -0.047, -0.027), (0.563 * s, 0.133, -0.027), 0.032, 8)
        rotor = g.pivot(t, 'fan' + str(s), (0.563 * s, 0.093, -0.027))
        g.oval(rotor, 'Spinner', m['red'], (0, 0, 0), (0.141, 0.124, 0.141), 8)
        for a in range(3):
            ang = a * math.tau / 3

            def f(r, ang=ang):
                return (r * math.cos(ang), 0, r * math.sin(ang))

            g.post(rotor, 'Rotor', m['navy'], f(0.037), f(0.255), 0.026, 5, 0.05)
            g.post(rotor, 'Yellow tip', m['Gold'], f(0.255), f(0.311), 0.05, 5, 0.024)
        g.dial(t, 'Sound port', m['silver'], (0.563 * s, -0.142, 0.1), 0.101, 0.129, 12, 0.076)
        g.dial(t, 'Driver', m['LED'], (0.563 * s, -0.142, 0.169), 0.056, 0.022, 12)
    g.oval(t, 'Knot', m['wine'], (0, -0.144, 0.498), (0.093, 0.093, 0.074))
    g.cable(
        h,
        'Mic boom',
        m['black'],
        [(0.372, 0.144, 0.1), (0.336, 0.045, 0.36), (0.205, 0.014, 0.512)],
        0.016,
        6,
    )
    g.box(h, 'Mic', m['rubber'], (0.19, 0.012, 0.505), (0.12, 0.067, 0.088), 0.027)


def mail(g):
    m = g.m
    t = g.pivot(g.root, 'chest')
    g.box(t, 'Envelope', m['white'], (0, 0.006, 0), (0.894, 0.603, 0.175), 0.029)
    g.plate(
        t, 'Seal', m['red'], [(-0.441, 0.292), (0.441, 0.292), (0, -0.117)], 0.076, (0, 0, 0.101), 0.011
    )
    g.plate(
        t, 'Flap', m['paper'], [(-0.418, 0.296), (0.418, 0.296), (0, -0.033)], 0.049, (0, 0, 0.15), 0.009
    )
    g.plate(
        t,
        'Mask',
        m['black'],
        [(-0.38, 0.215), (0.38, 0.215), (0.267, 0.043), (0, -0.027), (-0.267, 0.043)],
        0.037,
        (0, 0, 0.176),
        0.009,
    )
    g.eyes(t, 0, 0.115, 0.198, 'Error', 1.22, 0.304)
    g.dial(t, 'Priority', m['red'], (0, -0.162, 0.109), 0.115, 0.037, 8)
    g.box(t, 'Alert', m['Ice'], (0, -0.139, 0.137), (0.034, 0.083, 0.012))
    g.box(t, 'Alert', m['Ice'], (0, -0.216, 0.137), (0.034, 0.034, 0.012))
    for s in (-1, 1):
        g.plate(
            t,
            'Devil horn',
            m['red'],
            [(x * s, y) for x, y in [(0.19, 0.256), (0.36, 0.491), (0.39, 0.507), (0.37, 0.253)]],
            0.12,
            (0, 0, -0.015),
            0.008,
        )
        g.post(t, 'Seam', m['silver'], (0.427 * s, -0.281, 0.104), (0.205 * s, 0.035, 0.104), 0.016, 5)
        wing = g.pivot(t, 'wing' + str(s), (0.407 * s, 0.021, -0.015))
        for mat, outline, z in [
            (
                'wine',
                [
                    (-0.03, 0.085),
                    (0.22, 0.31),
                    (0.679, 0.433),
                    (0.559, -0.106),
                    (0.358, -0.022),
                    (0.19, -0.228),
                    (-0.027, -0.17),
                ],
                0,
            ),
            ('red', [(0, 0.162), (0.24, 0.369), (0.679, 0.433), (0.44, 0.16), (0, -0.074)], 0.043),
            ('Error', [(0.24, 0.369), (0.679, 0.433), (0.363, 0.275)], 0.073),
            ('paper', [(0, -0.06), (0.39, 0.126), (0.181, -0.145)], 0.06),
            ('pink', [(0.392, 0.09), (0.591, 0.337), (0.545, -0.018)], 0.063),
        ]:
            g.plate(wing, 'Fold', m[mat], [(s * x, y) for x, y in outline], 0.04, (0, 0, z), 0.004)
        g.dial(t, 'Hinge', m['black'], (0.424 * s, 0.012, 0.008), 0.081, 0.183)
    tail = g.pivot(t, 'tail', (0, -0.231, -0.059))
    g.cable(
        tail,
        'USB tail',
        m['wine'],
        [(0, 0, 0), (0.109, -0.175, -0.06), (0.374, -0.244, -0.06), (0.55, -0.179, -0.05)],
        0.029,
    )
    g.plate(
        tail,
        'Arrowhead',
        m['red'],
        [(0.44, -0.094), (0.644, -0.057), (0.587, -0.267)],
        0.063,
        (0, 0, -0.048),
        0.008,
    )


def stack(g):
    m = g.m
    g.legs(0.694, 'iron', 'navy', 0.236)
    t = g.pivot(g.root, 'chest', (0, 0.666, 0))
    g.box(t, 'Chassis', m['rubber'], (0, 0.04, 0), (1.04, 0.299, 0.66), 0.063)
    for s in (-1, 1):
        arm = g.pivot(t, 'arm' + str(s), (0.479 * s, 0.41, 0))
        g.post(arm, 'Humerus', m['iron'], (0, 0, 0), (0.248 * s, -0.238, -0.074), 0.136, 7)
        g.joint(arm, (0.248 * s, -0.238, -0.074), 0.166)
        g.box(arm, 'Num pad', m['paper'], (0.258 * s, -0.411, 0.116), (0.359, 0.476, 0.442), 0.066)
        g.box(arm, 'Keybed', m['rubber'], (0.258 * s, -0.426, 0.33), (0.314, 0.382, 0.104), 0.024)
        for i in range(3):
            for j in range(4):
                mat = 'orange' if i == 2 and j < 2 else 'silver'
                g.box(
                    arm,
                    'Key',
                    m[mat],
                    (0.258 * s + (i - 1) * 0.091, -0.554 + j * 0.087, 0.389),
                    (0.069, 0.067, 0.057),
                    0.011,
                )
        g.box(arm, 'Cuff', m['navy'], (0.258 * s, -0.604, 0.107), (0.38, 0.106, 0.476), 0.022)
    for i, (shell, led, w) in enumerate(
        [('silver', 'LED', 1.03), ('paper', 'Gold', 0.961), ('white', 'Error', 0.926)]
    ):
        scr = g.pivot(t, 'crt' + str(i), (0, 0.308 + 0.527 * i, 0))
        g.box(scr, 'CRT', m[shell], (0, 0, 0), (w, 0.514, 0.616), 0.058)
        g.box(scr, 'Tube', m['iron'], (0, 0, -0.334), (w * 0.71, 0.428, 0.369), 0.051)
        g.box(scr, 'Frame', m['rubber'], (-0.057, 0.011, 0.303), (w - 0.227, 0.403, 0.069), 0.043)
        g.box(scr, 'Glass', m['black'], (-0.057, 0.011, 0.34), (w - 0.259, 0.354, 0.047), 0.045)
        g.dial(scr, 'Power', m[led], (w / 2 - 0.078, -0.143, 0.314), 0.032, 0.04)
        for j in range(4):
            g.box(
                scr, 'Vent', m['iron'], (w / 2 - 0.083, 0.144 - j * 0.049, 0.313), (0.074, 0.023, 0.023)
            )
        if i == 0:
            g.cable(
                scr,
                'Prompt',
                m[led],
                [(-0.26, 0.105, 0.375), (-0.159, 0.006, 0.375), (-0.26, -0.091, 0.375)],
                0.027,
                6,
            )
            g.box(scr, 'Cursor', m[led], (0.046, -0.091, 0.379), (0.228, 0.037, 0.021))
        elif i == 1:
            for j in range(3):
                g.box(scr, 'Wait', m[led], (-0.238 + j * 0.184, 0, 0.38), (0.093, 0.076, 0.025))
        else:
            g.eyes(scr, -0.051, 0.042, 0.38, led, 1.49, 0.418)
            g.box(scr, 'Scowl', m[led], (-0.057, -0.081, 0.382), (0.182, 0.029, 0.022))
    g.cable(
        t,
        'Coil',
        m['black'],
        [(-0.364, 0.16, -0.316), (-0.696, 0.39, -0.455), (-0.703, 1.25, -0.393), (-0.271, 1.34, -0.364)],
        0.046,
    )


def lock(g):
    m = g.m
    g.legs(0.738, 'iron', 'black', 0.286)
    t = g.pivot(g.root, 'chest', (0, 0.682, 0))
    g.box(t, 'Lock body', m['yellow'], (0, 0.388, 0), (1.095, 0.97, 0.664), 0.119)
    g.box(t, 'Black band', m['black'], (0, 0.025, 0), (1.104, 0.206, 0.612), 0.045)
    for i in range(-2, 3):
        g.box(
            t, 'Hazard tape', m['yellow'], (0.192 * i, 0.028, 0.308), (0.125, 0.158, 0.019), 0.004, -0.51
        )
    g.dial(t, 'Keyhole', m['black'], (0, 0.412, 0.322), 0.124, 0.043, 12)
    g.plate(
        t,
        'Slot',
        m['black'],
        [(-0.052, 0), (0.052, 0), (0.098, -0.174), (-0.098, -0.174)],
        0.04,
        (0, 0.377, 0.324),
    )
    g.box(t, 'Visor', m['black'], (0, 0.659, 0.309), (0.9, 0.173, 0.089), 0.036)
    g.eyes(t, 0, 0.659, 0.358, 'Error', 1.72, 0.24)
    hoop = g.pivot(t, 'shackle', (0, 0.802, 0))
    g.cable(
        hoop,
        'U lock',
        m['silver'],
        [
            (-0.361, -0.16, 0),
            (-0.361, 0.409, 0),
            (-0.27, 0.575, 0),
            (-0.114, 0.654, 0),
            (0.114, 0.654, 0),
            (0.27, 0.575, 0),
            (0.361, 0.409, 0),
            (0.361, -0.16, 0),
        ],
        0.099,
        8,
    )
    for s in (-1, 1):
        g.box(t, 'Stop', m['iron'], (s * 0.36, 0.845, 0), (0.297, 0.147, 0.311), 0.027)
        g.dial(t, 'Rivet', m['iron'], (s * 0.409, 0.254, 0.317), 0.045, 0.039, 8)
        a = g.pivot(t, 'arm' + str(s), (s * 0.521, 0.567, 0))
        g.box(a, 'Shoulder', m['rubber'], (0.063 * s, 0, 0), (0.332, 0.351, 0.461), 0.091)
        g.joint(a, (0.087 * s, 0.011, 0.165), 0.132, 'yellow')
        for k in range(3):
            y = -0.197 - 0.129 * k
            d = 0.042 if k % 2 else 0.111
            g.cable(
                a,
                'Chain',
                m['iron'] if k == 1 else m['silver'],
                [
                    (0.198 * s, y + 0.086, 0),
                    (0.198 * s + d, y, 0.02),
                    (0.198 * s, y - 0.111, 0),
                    (0.198 * s - d, y, 0.02),
                    (0.198 * s, y + 0.086, 0),
                ],
                0.04,
                6,
            )
        g.oval(a, 'Wrecker', m['black'], (0.218 * s, -0.763, 0.071), (0.698, 0.682, 0.656), 9)
        g.post(a, 'Cuff', m['yellow'], (0.22 * s, -0.817, 0.071), (0.22 * s, -0.696, 0.071), 0.358, 10)
        for dx, dy, dz in [(1, 0, 0), (0, 0, 1), (0, -1, 0), (0, 0.57, 0.75)]:
            p = (0.218 * s, -0.763, 0.071)
            g.post(
                a,
                'Spike',
                m['silver'],
                p,
                (p[0] + s * dx * 0.446, p[1] + dy * 0.462, p[2] + dz * 0.465),
                0.157,
                5,
                0.008,
            )


def printer(g):
    m = g.m
    t = g.pivot(g.root, 'chest', (0, 0.51, 0))
    g.post(g.root, 'Lift', m['iron'], (0, 0.12, 0), (0, 0.6, 0), 0.108, 8)
    for i in range(5):
        a = i * math.tau / 5
        p = (math.sin(a) * 0.395, 0.13, math.cos(a) * 0.395)
        g.post(g.root, 'Caster leg', m['rubber'], (0, 0.216, 0), p, 0.051, 6)
        g.oval(g.root, 'Caster', m['black'], (p[0], 0.094, p[2]), (0.173, 0.193, 0.173), 8)
    g.box(t, 'Printer', m['white'], (0, 0.424, 0), (0.935, 0.927, 0.753), 0.061)
    for j in range(2):
        g.box(t, 'Paper drawer', m['silver'], (0, 0.089 + j * 0.163, 0.368), (0.842, 0.143, 0.06), 0.016)
        g.box(t, 'Latch', m['rubber'], (0, 0.1 + j * 0.163, 0.404), (0.293, 0.043, 0.018), 0.008)
    g.box(t, 'Output slot', m['black'], (0, 0.521, 0.092), (0.965, 0.292, 0.656), 0.041)
    g.box(t, 'Control panel', m['teal'], (0, 0.785, 0.337), (0.979, 0.23, 0.226), 0.026)
    g.box(t, 'LCD', m['black'], (-0.078, 0.785, 0.444), (0.613, 0.174, 0.039), 0.019)
    g.eyes(t, -0.074, 0.789, 0.471, 'LED', 1.467, 0.313)
    for i in range(3):
        g.dial(
            t, 'Button', m[['red', 'Gold', 'LED'][i]], (0.326, 0.721 + i * 0.067, 0.448), 0.027, 0.023, 8
        )
    h = g.pivot(t, 'lid', (0, 0.912, -0.339))
    g.box(h, 'Platen', m['navy'], (0, 0.023, 0.34), (0.968, 0.079, 0.757), 0.027)
    g.box(h, 'Scanner', m['white'], (0, 0.103, 0.313), (1.017, 0.142, 0.801), 0.047)
    g.box(h, 'Top tray', m['teal'], (0.072, 0.197, 0.318), (0.817, 0.081, 0.518), 0.021)
    for i in range(3):
        sheet = g.box(
            h,
            'Error report',
            m['paper'],
            (-0.206, 0.342 + i * 0.057, 0.306 + i * 0.045),
            (0.559, 0.016, 0.438),
        )
        sheet.rotation_euler.y = 0.423 + i * 0.13
    out = g.pivot(t, 'feed', (0, 0.524, 0.366))
    g.mesh(
        out,
        'Continuous form',
        m['paper'],
        [
            (x, y, z)
            for y, z in [
                (0, 0),
                (0.049, 0.292),
                (-0.101, 0.408),
                (-0.179, 0.341),
                (-0.455, 0.515),
                (-0.53, 0.451),
            ]
            for x in (-0.263, 0.263)
        ],
        [(i, i + 1, i + 3, i + 2) for i in range(0, 10, 2)]
        + [(i, i + 2, i + 3, i + 1) for i in range(0, 10, 2)],
    )
    for i in range(4):
        g.box(
            out,
            'Log',
            m['navy'],
            (-0.041, -0.197 - i * 0.061, 0.36 + i * 0.038),
            (0.317 - 0.045 * i, 0.024, 0.021),
        )
    for s in (-1, 1):
        a = g.pivot(t, 'arm' + str(s), (s * 0.47, 0.571, -0.033))
        g.box(a, 'Cyan housing', m['teal'], (0.083 * s, 0, 0), (0.251, 0.274, 0.486), 0.038)
        g.dial(a, 'Roller', m['black'], (0.102 * s, 0.005, 0.298), 0.123, 0.281, 8)
        g.dial(a, 'Ring', m['LED'], (0.102 * s, 0.005, 0.443), 0.106, 0.02, 8)
        g.dial(a, 'Bore', m['navy'], (0.102 * s, 0.005, 0.468), 0.065, 0.044, 8)
        g.box(a, 'Jam light', m['Error'], (0.09 * s, 0.147, 0.084), (0.082, 0.045, 0.138), 0.019)


def pointer(g):
    m = g.m
    g.legs(0.844, 'navy', 'black', 0.128)
    t = g.pivot(g.root, 'chest', (0, 0.831, 0))
    g.plate(
        t,
        'Suit',
        m['navy'],
        [
            (-0.233, -0.06),
            (0.222, -0.06),
            (0.212, 0.249),
            (0.317, 0.531),
            (0.134, 0.625),
            (-0.134, 0.625),
            (-0.31, 0.53),
            (-0.202, 0.24),
        ],
        0.326,
        bevel=0.029,
    )
    g.plate(t, 'Shirt', m['white'], [(-0.157, 0.589), (0.157, 0.589), (0, 0.187)], 0.044, (0, 0, 0.162))
    g.tie(t, (0, 0.566, 0.195), 'red', 0.326)
    h = g.pivot(t, 'head', (0, 0.579, 0.009))
    outline = [
        (-0.354, 0.781),
        (-0.348, -0.012),
        (-0.132, 0.134),
        (0.005, -0.137),
        (0.216, -0.041),
        (0.082, 0.223),
        (0.35, 0.225),
    ]
    g.plate(h, 'Cursor outline', m['black'], outline, 0.283, (0, 0, 0), 0.012)
    inside = [
        (-0.303, 0.664),
        (-0.303, 0.081),
        (-0.11, 0.206),
        (0.029, -0.067),
        (0.146, -0.015),
        (0.002, 0.273),
        (0.206, 0.273),
    ]
    g.plate(h, 'Cursor', m['white'], inside, 0.079, (0, 0, 0.134))
    g.dial(h, 'Target', m['navy'], (-0.157, 0.315, 0.174), 0.112, 0.033, 12)
    g.dial(h, 'Laser', m['Error'], (-0.157, 0.315, 0.199), 0.075, 0.026, 10)
    g.dial(h, 'Focus', m['black'], (-0.157, 0.315, 0.219), 0.039, 0.016, 8)
    for s in (-1, 1):
        a = g.pivot(t, 'arm' + str(s), (0.284 * s, 0.469, 0))
        g.box(a, 'Pauldron', m['blue'], (s * 0.038, 0, 0), (0.179, 0.154, 0.338), 0.043)
        g.post(a, 'Sleeve', m['navy'], (0, 0, 0), (0.097 * s, -0.223, 0.022), 0.093, 8, 0.067)
        g.post(
            a, 'Cuff', m['white'], (0.097 * s, -0.223, 0.022), (0.116 * s, -0.359, 0.147), 0.072, 8, 0.068
        )
        g.box(a, 'Glove', m['rubber'], (0.121 * s, -0.384, 0.181), (0.148, 0.157, 0.16), 0.037)
        if s == 1:
            g.box(a, 'Clicker', m['black'], (0.116, -0.266, 0.319), (0.226, 0.22, 0.676), 0.043)
            g.dial(a, 'Silencer', m['blue'], (0.116, -0.257, 0.809), 0.089, 0.452, 8)
            g.dial(a, 'Emitter', m['Error'], (0.116, -0.257, 1.04), 0.054, 0.02, 10)
            g.dial(a, 'Optic', m['silver'], (0.116, -0.104, 0.419), 0.068, 0.303)
            g.dial(a, 'Glass', m['LED'], (0.116, -0.104, 0.574), 0.053, 0.02)
        else:
            g.box(a, 'Mouse', m['silver'], (-0.087, -0.516, 0.189), (0.271, 0.274, 0.164), 0.062)
            g.box(a, 'Wheel', m['black'], (-0.087, -0.582, 0.27), (0.04, 0.126, 0.041))
    g.cable(
        t,
        'Mouse cable',
        m['black'],
        [
            (-0.325, 0.096, -0.091),
            (-0.61, 0.373, -0.155),
            (-0.622, 0.808, -0.155),
            (-0.347, 0.923, -0.224),
            (-0.184, 0.701, -0.091),
        ],
        0.024,
    )


def scope(g):
    m = g.m
    t = g.pivot(g.root, 'chest', (0, 0.648, 0))
    g.box(t, 'Clipboard', m['purple'], (0, 0.177, 0), (0.782, 1.04, 0.297), 0.056)
    g.box(t, 'Backlog', m['paper'], (0, 0.175, 0.157), (0.693, 0.93, 0.079), 0.031)
    g.box(t, 'Clip', m['iron'], (0, 0.675, 0.18), (0.481, 0.141, 0.096), 0.015)
    g.dial(t, 'Hanger', m['silver'], (0, 0.766, 0.191), 0.128, 0.07, 10)
    g.dial(t, 'Hole', m['purple'], (0, 0.766, 0.233), 0.064, 0.042, 10)
    g.box(t, 'Glasses', m['black'], (0, 0.411, 0.208), (0.706, 0.215, 0.082), 0.036)
    g.eyes(t, 0, 0.411, 0.251, 'Laser', 1.389, 0.257)
    for i, col in enumerate(('teal', 'blue', 'red')):
        y = 0.18 - i * 0.148
        g.box(t, 'Task', m[col], (-0.205, y, 0.199), (0.107, 0.102, 0.018), 0.007)
        g.box(t, 'Estimate', m['navy'], (0.052 + i * 0.033, y, 0.204), (0.249 + i * 0.066, 0.039, 0.017))
        if i < 2:
            g.cable(
                t,
                'Done',
                m['Ice'],
                [(-0.243, y + 0.023, 0.23), (-0.21, y - 0.024, 0.23), (-0.155, y + 0.041, 0.23)],
                0.013,
                5,
            )
    for s in (-1, 1):
        for j in range(3):
            leg = g.pivot(g.root, 'claw' + str(s) + '_' + str(j), (0.279 * s, 0.638, (1 - j) * 0.183))
            dx = 0.448 if j == 1 else 0.275
            dz = 0.315 * (1 - j)
            g.post(leg, 'Joint', m['violet'], (0, 0, 0), (s * dx, 0.157, dz), 0.073, 6, 0.053)
            g.dial(leg, 'Hinge', m['rubber'], (s * dx, 0.157, dz), 0.096, 0.116, 8)
            g.post(
                leg,
                'Pen',
                m['purple'],
                (s * dx, 0.157, dz),
                (s * (dx + 0.113), -0.501, dz + 0.025),
                0.091,
                6,
                0.053,
            )
            g.post(
                leg,
                'Nib',
                m['pink'],
                (s * (dx + 0.113), -0.501, dz + 0.025),
                (s * (dx + 0.158), -0.637, dz + 0.028),
                0.062,
                6,
                0.007,
            )
        a = g.pivot(t, 'arm' + str(s), (0.338 * s, 0.383, 0))
        g.post(a, 'Extension', m['rubber'], (0, 0, 0), (0.322 * s, 0.303, -0.08), 0.068, 7, 0.051)
        g.joint(a, (0.32 * s, 0.295, -0.061), 0.086, 'pink')
        g.post(
            a,
            'Extension',
            m['violet'],
            (0.326 * s, 0.294, -0.082),
            (0.422 * s, 0.586, 0.096),
            0.074,
            8,
            0.055,
        )
        for k in (-1, 1):
            g.plate(
                a,
                'Pincer',
                m['pink'] if k == s else m['violet'],
                [
                    (k * x, y)
                    for x, y in [(0, 0), (0.053, -0.035), (0.179, 0.119), (0.099, 0.303), (0.048, 0.146)]
                ],
                0.103,
                (0.424 * s, 0.541, 0.102),
                0.011,
            )
        g.box(
            a,
            'Sticky note',
            m['yellow' if s == 1 else 'lime'],
            (0.263 * s, 0.261, 0.071),
            (0.261, 0.276, 0.041),
            0.006,
            s * 0.31,
        )
        g.box(a, 'Plus', m['purple'], (0.26 * s, 0.269, 0.101), (0.154, 0.036, 0.027), roll=s * 0.31)
        g.box(a, 'Plus', m['purple'], (0.26 * s, 0.269, 0.101), (0.036, 0.154, 0.027), roll=s * 0.31)


def coffee(g):
    m = g.m
    g.legs(0.701, 'mocha', 'lime')
    t = g.pivot(g.root, 'chest', (0, 0.699, 0))
    g.lathe(
        t,
        'Double shot',
        m['paper'],
        (0, 0, 0),
        [(-0.134, 0.226, 0.221), (-0.093, 0.27, 0.25), (0.781, 0.391, 0.369)],
        14,
    )
    g.lathe(t, 'Sleeve', m['teal'], (0, 0, 0), [(0.046, 0.317, 0.313), (0.386, 0.359, 0.34)], 14)
    g.dial(t, 'Badge', m['white'], (0, 0.217, 0.316), 0.15, 0.03, 14)
    g.plate(
        t,
        'Lightning',
        m['teal'],
        [
            (-0.007, 0.122),
            (0.066, 0.122),
            (0.03, 0.033),
            (0.102, 0.033),
            (-0.059, -0.119),
            (-0.023, -0.01),
            (-0.099, -0.01),
        ],
        0.017,
        (0, 0.221, 0.344),
    )
    g.box(t, 'Goggles', m['black'], (0, 0.573, 0.309), (0.616, 0.207, 0.142), 0.058)
    g.eyes(t, 0, 0.579, 0.388, 'Acid', 1.29, 0.34)
    g.lathe(
        t,
        'Lid',
        m['mocha'],
        (0, 0.747, 0),
        [
            (0, 0.433, 0.413),
            (0.057, 0.447, 0.42),
            (0.08, 0.41, 0.388),
            (0.166, 0.365, 0.346),
            (0.177, 0.306, 0.288),
        ],
        14,
    )
    g.post(t, 'Stirrer', m['teal'], (0.18, 0.882, 0.007), (0.307, 1.196, 0.028), 0.049, 7)
    for j in range(3):
        g.post(
            t,
            'Stripe',
            m['white'],
            (0.221 + 0.032 * j, 0.975 + 0.081 * j, 0.015),
            (0.237 + 0.032 * j, 1.014 + 0.081 * j, 0.018),
            0.052,
            7,
        )
        vapor = g.pivot(t, 'steam' + str(j), (-0.226 + 0.109 * j, 0.946, -0.105))
        g.cable(
            vapor,
            'Steam',
            m['Ice'],
            [(0, 0, 0), (0.045, 0.071, 0), (-0.04, 0.152, 0), (0.011, 0.235 + j * 0.05, 0)],
            0.016,
            6,
        )
    for s in (-1, 1):
        a = g.pivot(t, 'arm' + str(s), (0.314 * s, 0.356, 0))
        g.post(a, 'Bicep', m['mocha'], (0, 0, 0), (0.222 * s, -0.189, 0), 0.059, 7)
        g.joint(a, (0.222 * s, -0.189, 0), 0.072, 'lime')
        g.post(
            a, 'Forearm', m['teal'], (0.222 * s, -0.189, 0), (0.246 * s, 0.021, 0.131), 0.077, 7, 0.045
        )
        g.box(a, 'Glove', m['rubber'], (0.25 * s, 0.045, 0.147), (0.155, 0.19, 0.177), 0.041)
        g.box(a, 'Wrist stripe', m['Acid'], (0.25 * s, 0.119, 0.149), (0.157, 0.038, 0.153), 0.016)
        if s > 0:
            g.post(a, 'Spoon', m['silver'], (0.25, -0.011, 0.168), (0.356, 0.366, 0.261), 0.029, 7)
            g.oval(a, 'Spoon bowl', m['silver'], (0.38, 0.424, 0.27), (0.166, 0.241, 0.077), 8)


employees = [hotfix, merge, duck, mail, stack, lock, printer, pointer, scope, coffee]


def studio(scene, roots):
    from mathutils import Vector

    for i, g in enumerate(roots):
        g.location = xyz(((i % 5 - 2) * 2.399, (2.86 if i < 5 else 0) + (1.12 if i in (2, 3) else 0), 0))
        g.rotation_euler.z = 0.28 if i % 2 == 0 else -0.28
    scene.view_settings.view_transform = 'Standard'
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 10
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1880, 932
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new('Morning')
    scene.world.color = (0.32, 0.48, 0.67)

    def place(data, pos):
        o = bpy.data.objects.new(data.name, data)
        scene.collection.objects.link(o)
        o.location = pos
        o.rotation_euler = (Vector((0, 0, 2.56)) - o.location).to_track_quat('-Z', 'Y').to_euler()
        return o

    camera = bpy.data.cameras.new('Team photograph')
    camera.type = 'ORTHO'
    camera.ortho_scale = 12.4
    scene.camera = place(camera, (0, -24, 7.88))
    for pos, power in [((-4, -5, 7.4), 653), ((5, -4, 5), 511), ((2, 1.8, 8.5), 801)]:
        data = bpy.data.lights.new('Softbox', 'AREA')
        data.energy = power
        data.size = 6
        place(data, pos)
    scene.view_layers[0].update()


def publish(scene=None):
    if scene is None:
        scene = bpy.data.scenes.new('Night Crew')
    models = {o.get('staff'): o for o in scene.objects if 'staff' in o}
    colors = (
        {m.name[3:]: m for m in bpy.data.materials if m.name.startswith('HR.')} if models else swatches()
    )
    crew = []
    for fn in employees:
        key = 'HR_' + fn.__name__
        if key in models:
            model = models[key]
        else:
            g = Employee(scene, key, colors)
            fn(g)
            model = g.root
        crew.append(model)
    if not scene.camera:
        studio(scene, crew)
    bpy.data.libraries.write(str(folder / 'night-crew.blend'), {scene}, fake_user=True, compress=True)
    return {'scene': scene.name, 'models': [o['staff'] for o in crew], 'objects': len(scene.objects)}


if __name__ == '__main__':
    print(publish())
