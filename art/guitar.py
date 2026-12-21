"""Build Overdrive in an isolated scene, including its editable hardware.

Run in Blender's Python environment or via Blender MCP. The studio imports
the resulting collection. The origin sits at the grip for first-person swings.
"""

import sys
from pathlib import Path

import bpy

folder = Path(__file__).resolve().parent
if str(folder) not in sys.path:
    sys.path.insert(0, str(folder))
from kit import Kit, material


def build(scene):
    g = Kit(scene, 'Guitar')
    p = g.root
    red = material('Lacquer', 'ec1138')
    wine = material('Wine', '830f31')
    black = material('Obsidian', '10162c')
    ice = material('Pearl', 'f4fcff')
    gold = material('Alloy', 'ffb32e', metal=0.45)
    silver = material('Chrome', 'adc9db', metal=0.7)
    blue = material('Accelerator', '16ffdf', True)
    glow = material('Hotwire', 'ff2145', True)

    # Offset, double-cutaway body. Two overlapping layers leave a blade-thin
    # luminous binding visible from the edge and the reverse of the instrument.
    outline = [
        (-0.041, 0.409),
        (-0.082, 0.418),
        (-0.115, 0.394),
        (-0.154, 0.298),
        (-0.171, 0.305),
        (-0.194, 0.421),
        (-0.184, 0.489),
        (-0.149, 0.553),
        (-0.155, 0.592),
        (-0.238, 0.694),
        (-0.259, 0.769),
        (-0.245, 0.82),
        (-0.193, 0.861),
        (-0.074, 0.89),
        (0.058, 0.874),
        (0.21, 0.813),
        (0.255, 0.762),
        (0.25, 0.693),
        (0.195, 0.628),
        (0.162, 0.568),
        (0.165, 0.528),
        (0.212, 0.462),
        (0.227, 0.4),
        (0.205, 0.335),
        (0.193, 0.335),
        (0.139, 0.402),
        (0.094, 0.437),
        (0.043, 0.424),
    ]

    def cut(name, mat, shape, z, thickness, bevel=0):
        return g.plate(p, name, mat, shape, thickness, (0, 0, z), bevel)

    cut('Back bevel', wine, outline, -0.017, 0.053, 0.012)
    cut('Live binding', blue, outline, 0.012, 0.008, 0.002)
    cut('Candy shell', red, outline, 0.029, 0.03, 0.008)
    guard = [
        (-0.047, 0.434),
        (-0.092, 0.452),
        (-0.147, 0.412),
        (-0.131, 0.49),
        (-0.094, 0.534),
        (-0.105, 0.602),
        (-0.202, 0.737),
        (-0.096, 0.705),
        (0.051, 0.724),
        (0.128, 0.679),
        (0.097, 0.646),
        (0.088, 0.507),
        (0.117, 0.45),
        (0.044, 0.478),
    ]
    cut('Pickguard', ice, guard, 0.046, 0.006, 0.0018)
    cut(
        'Tail slash',
        black,
        [
            (-0.193, 0.852),
            (-0.076, 0.879),
            (0.06, 0.861),
            (0.202, 0.801),
            (0.232, 0.752),
            (0.118, 0.795),
            (-0.037, 0.797),
        ],
        0.0445,
        0.002,
    )
    cut(
        'Tail live edge',
        blue,
        [(-0.13, 0.856), (-0.044, 0.841), (0.16, 0.811), (0.105, 0.837), (-0.04, 0.859)],
        0.0465,
        0.002,
    )
    cut(
        'Bass wing stripe',
        wine,
        [
            (-0.237, 0.713),
            (-0.237, 0.771),
            (-0.207, 0.795),
            (-0.165, 0.783),
            (-0.189, 0.772),
            (-0.197, 0.672),
        ],
        0.045,
        0.002,
    )
    cut(
        'Treble wing stripe',
        black,
        [(0.127, 0.618), (0.189, 0.677), (0.217, 0.741), (0.175, 0.722), (0.147, 0.687)],
        0.045,
        0.002,
    )
    # Paired humbuckers, staggered poles and neck pocket.
    g.box(p, 'Neck pocket', black, (0, 0.453, 0.046), (0.099, 0.099, 0.014), 0.005)
    for y in (0.525, 0.639):
        g.box(p, 'Pickup bezel', gold, (0, y, 0.051), (0.145, 0.065, 0.01), 0.003)
        g.box(p, 'Humbucker', black, (0, y, 0.057), (0.138, 0.058, 0.013), 0.004)
        g.box(p, 'Coil gap', blue, (0, y, 0.064), (0.118, 0.004, 0.002))
        for i in range(6):
            for d in (-1, 1):
                g.dial(p, 'Pole', silver, ((i - 2.5) * 0.014, y + d * 0.014, 0.064), 0.004, 0.003, 8)
    g.box(p, 'Hardtail', black, (0, 0.718, 0.054), (0.133, 0.058, 0.021), 0.006)
    for i in range(6):
        g.box(
            p,
            'Saddle',
            gold,
            ((i - 2.5) * 0.014, 0.711 + 0.002 * (i % 3), 0.065),
            (0.011, 0.026, 0.008),
            0.001,
        )
    for i, (x, y) in enumerate(((0.145, 0.746), (0.11, 0.769), (0.068, 0.78))):
        g.dial(p, 'Volume washer', black, (x, y, 0.047), 0.021, 0.006)
        g.dial(p, 'Volume knob', gold, (x, y, 0.059), 0.015, 0.022, 10, 0.013)
        g.box(p, 'Tick', black, (x, y - 0.006, 0.070), (0.003, 0.01, 0.002), roll=i * 0.25)
    g.cable(
        p,
        'Tremolo',
        silver,
        [(-0.05, 0.715, 0.061), (-0.061, 0.709, 0.088), (-0.136, 0.613, 0.091)],
        0.004,
    )
    g.post(p, 'Arm cap', black, (-0.136, 0.613, 0.091), (-0.16, 0.582, 0.091), 0.007, 8)
    for x, y in [(-0.119, 0.47), (-0.094, 0.609), (-0.149, 0.697), (0.071, 0.496), (0.085, 0.687)]:
        g.dial(p, 'Rivet', silver, (x, y, 0.05), 0.004, 0.003, 8)
    # Painted lightning slash and a five-step LED meter on the opposite wing.
    cut(
        'Bolt',
        ice,
        [(0.196, 0.473), (0.155, 0.526), (0.173, 0.526), (0.123, 0.592), (0.143, 0.542), (0.126, 0.542)],
        0.046,
        0.003,
    )
    for i, x in enumerate((-0.176, -0.157, -0.138, -0.119, -0.1)):
        g.box(
            p,
            'EQ strip',
            blue if i < 4 else gold,
            (x, 0.78 - 0.005 * i, 0.047),
            (0.011, 0.011 * (i + 1), 0.004),
            roll=-0.31,
        )
    # Back plate is visible during the follow through.
    g.box(p, 'Bridge cover', black, (0.014, 0.672, -0.044), (0.166, 0.123, 0.007), 0.004)
    for i in range(4):
        g.box(p, 'Vent', glow, ((i - 1.5) * 0.03, 0.674, -0.048), (0.011, 0.082, 0.003), roll=0.19)

    cut(
        'Maple neck',
        gold,
        [(-0.034, -0.205), (-0.046, 0.45), (0.046, 0.45), (0.034, -0.205)],
        0.014,
        0.05,
        0.006,
    )
    cut(
        'Fretboard',
        black,
        [(-0.034, -0.207), (-0.044, 0.468), (0.044, 0.468), (0.034, -0.207)],
        0.045,
        0.016,
        0.002,
    )
    for s in (-1, 1):
        g.post(p, 'Neck rail', blue, (s * 0.033, -0.2, 0.054), (s * 0.043, 0.454, 0.054), 0.0025, 6)
    last = -0.195
    for i in range(1, 23):
        y = -0.195 + 0.915 * (1 - 2 ** (-i / 12))
        g.box(p, 'Fret', silver, (0, y, 0.055), (0.066 + 0.02 * (y + 0.2) / 0.67, 0.003, 0.003))
        if i in (3, 5, 7, 9, 12, 15, 17, 19, 21):
            for x in (-0.019, 0.019) if i == 12 else (0,):
                g.box(p, 'Diamond', blue, (x, (last + y) * 0.5, 0.054), (0.012, 0.012, 0.001), roll=0.785)
        last = y
    cut(
        'Headstock',
        red,
        [
            (-0.033, -0.192),
            (-0.059, -0.236),
            (-0.068, -0.372),
            (0.052, -0.311),
            (0.061, -0.237),
            (0.034, -0.192),
        ],
        0.021,
        0.044,
        0.006,
    )
    cut(
        'Head cap',
        black,
        [
            (-0.026, -0.215),
            (-0.049, -0.235),
            (-0.06, -0.355),
            (0.043, -0.305),
            (0.047, -0.237),
            (0.025, -0.215),
        ],
        0.044,
        0.004,
    )
    for i in range(6):
        s = 1 if i >= 3 else -1
        x, y = s * 0.039, -0.24 - 0.033 * min(i, 5 - i)
        g.post(p, 'Peg stem', silver, (x, y, 0.02), (s * 0.078, y, 0.02), 0.005)
        g.box(p, 'Tuner key', gold, (s * 0.078, y, 0.02), (0.014, 0.02, 0.025), 0.003)
        g.dial(p, 'Tuner', gold, (x, y, 0.05), 0.011, 0.016, 10)
        g.cable(
            p,
            'String',
            silver if i % 2 else ice,
            [(x, y, 0.058), ((i - 2.5) * 0.010, -0.197, 0.061), ((i - 2.5) * 0.014, 0.712, 0.069)],
            0.00085 + 0.00014 * i,
            5,
        )
    g.box(p, 'Nut', ice, (0, -0.198, 0.055), (0.069, 0.008, 0.011))
    g.dial(p, 'Strap button', gold, (-0.05, 0.895, 0), 0.012, 0.025, 10)
    return g


def publish():
    scene = bpy.data.scenes.new('Overdrive')
    g = build(scene)
    scene.view_layers[0].update()
    bpy.data.libraries.write(str(folder / 'guitar.blend'), {scene}, fake_user=True, compress=True)
    return {
        'scene': scene.name,
        'root': g.root.name,
        'parts': len(g.root.children_recursive),
        'vertices': sum(len(obj.data.vertices) for obj in g.collection.objects if obj.type == 'MESH'),
    }


if __name__ == '__main__':
    print(publish())
