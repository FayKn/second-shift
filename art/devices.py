"""Desk hardware for the instruments, in metres in the game coordinate frame."""

from math import sin, cos, tau
from kit import Kit, material


def phone(scene, pistol, dark, ice, steel, mint):
    kit = Kit(scene, 'Extension')
    p = kit.root
    p.parent = pistol
    orange = material('Hotline', 'fe542b')
    # A twelve-button office phone mounted across the back of the speaker.
    kit.box(p, 'Housing', ice, (0, 0.005, -0.004), (0.135, 0.119, 0.135), 0.014)
    kit.box(p, 'Dial bezel', steel, (0, 0.009, 0.067), (0.116, 0.115, 0.019), 0.008)
    kit.box(p, 'Dial pad', dark, (0, 0.008, 0.077), (0.103, 0.109, 0.01), 0.004)
    kit.box(p, 'LCD', mint, (0, 0.041, 0.083), (0.087, 0.027, 0.003), 0.001)
    for k in range(3):
        x = (k - 1) * 0.019
        for y in [-0.007, 0, 0.007]:
            kit.box(p, 'Digit', dark, (x, 0.041 + y, 0.085), (0.012, 0.002, 0.001))
        for sign in (-1, 1):
            kit.box(
                p,
                'Digit',
                dark,
                (x + sign * 0.005, 0.041 + sign * 0.0035, 0.085),
                (0.002, 0.008, 0.001),
            )
    for k in range(3):
        kit.box(
            p,
            'Signal',
            dark,
            (0.029 + k * 0.004, 0.035 + 0.002 * k, 0.085),
            (0.002, 0.004 + 0.004 * k, 0.001),
        )
    for i in range(12):
        x, y = (i % 3 - 1) * 0.031, 0.016 - (i // 3) * 0.0167
        key = [orange, ice, mint][i - 9] if i >= 9 else ice
        kit.box(p, 'Key', key, (x, y, 0.085), (0.026, 0.014, 0.009), 0.0025)
        if i < 9:
            kit.box(p, 'Legend', steel, (x, y, 0.0897), (0.006, 0.003, 0.001))
    for k in range(5):
        kit.box(p, 'Speaker grille', dark, (0.007, 0.065, 0.016 - 0.013 * k), (0.067, 0.003, 0.006))
    # A separate pivot lets the receiver jump in its cradle when fired.
    h = kit.pivot(p, 'Receiver', (-0.086, 0.024, -0.027))
    kit.box(h, 'Handset', orange, (-0.017, 0, 0), (0.031, 0.041, 0.17), 0.009)
    for s in (-1, 1):
        kit.box(h, 'Earpiece', orange, (0, 0, s * 0.081), (0.063, 0.066, 0.059), 0.015)
        kit.box(h, 'Pad', dark, (0.03, 0, s * 0.081), (0.01, 0.054, 0.05), 0.004)
        kit.box(
            p, 'Cradle', steel, (-0.068, -0.015, s * 0.081 - 0.027), (0.06, 0.018, 0.058), 0.005
        )
        for k in range(4):
            kit.box(
                h,
                'Receiver vent',
                dark,
                (-0.032, 0, s * 0.081 + 0.008 * (k - 1.5)),
                (0.002, 0.025, 0.003),
            )
    cord = [(-0.092, -0.005, 0.06)]
    for i in range(57):
        t = i / 56
        a = t * tau * 7
        cord.append(
            (
                -0.093 + 0.054 * t + 0.007 * cos(a),
                -0.021 - 0.085 * sin(t * 2.35),
                0.061 + 0.008 * sin(a),
            )
        )
    cord.append((-0.023, -0.082, 0.04))
    kit.cable(p, 'Coiled cord', dark, cord, 0.0029, 5)


def printer(scene, sub, dark, ice, steel, red, rose, white):
    kit = Kit(scene, 'Spooler')
    p = kit.root
    p.parent = sub
    # Duplex laser housing, paper drawer, control bezel and toner levels.
    kit.box(p, 'Printer chassis', ice, (0, 0.006, -0.078), (0.294, 0.179, 0.235), 0.018)
    kit.box(p, 'Scanner seam', dark, (0, 0.104, -0.079), (0.299, 0.031, 0.24), 0.009)
    kit.box(p, 'Scanner lid', ice, (0, 0.129, -0.079), (0.303, 0.027, 0.243), 0.009)
    for i in range(6):
        kit.box(p, 'Exhaust', steel, (-0.147, 0.06 - i * 0.016, -0.052), (0.005, 0.007, 0.13))
    kit.box(p, 'Drawer', steel, (0, -0.033, 0.046), (0.265, 0.073, 0.018), 0.005)
    kit.box(p, 'Handle', dark, (0, -0.027, 0.058), (0.135, 0.02, 0.012), 0.004)
    kit.box(p, 'Console', dark, (0, 0.087, 0.055), (0.265, 0.082, 0.042), 0.009)
    kit.box(p, 'Spool slot', dark, (0, 0.144, -0.07), (0.219, 0.016, 0.046), 0.004)
    kit.box(p, 'Scanner glass', steel, (0, 0.144, 0.003), (0.235, 0.006, 0.054), 0.002)
    for i, ink in enumerate(
        [material('Cyan toner', '26dbe3'), rose, material('Yellow toner', 'fbd039'), steel]
    ):
        kit.box(
            p, 'Toner', ink, (-0.111 + i * 0.014, 0.093, 0.077), (0.009, 0.032 - i * 0.004, 0.005)
        )
    for i, y in enumerate([0.102, 0.079]):
        kit.dial(p, 'Start and stop', red if i else white, (0.099, y, 0.08), 0.009, 0.008)
    page = kit.pivot(p, 'Printout', (0, 0.148, -0.07))
    page.rotation_euler.x = -0.30
    kit.box(page, 'Thermal paper', white, (0, 0.062, 0), (0.174, 0.169, 0.003))
    kit.box(page, 'Report header', dark, (-0.022, 0.127, 0.002), (0.103, 0.011, 0.001))
    kit.box(page, 'Status', rose, (0.054, 0.127, 0.002), (0.038, 0.011, 0.001))
    for i, h in enumerate([1, 3, 2, 6, 9, 5, 4, 2, 5, 8, 6, 2, 3, 1, 2]):
        kit.box(page, 'Waveform', red, ((i - 7) * 0.0098, 0.081, 0.002), (0.007, h * 0.007, 0.001))
    for i in range(3):
        kit.box(
            page,
            'Fine print',
            steel,
            (-0.006 * i, 0.038 - i * 0.01, 0.002),
            (0.142 - i * 0.012, 0.004, 0.001),
        )


def keyboard(g, p, black, ice, blue, red, gold):
    # A split mechanical board leaves a channel for the six strings.
    grey = material('Keywell', '546080')
    for s in (-1, 1):
        hand = g.pivot(p, 'Keybank' + str(s), (s * 0.127, 0.647, 0.049))
        hand.rotation_euler.y = s * 0.14
        g.box(hand, 'PCB', black, (0, 0, 0.006), (0.142, 0.147, 0.014), 0.006)
        for row in range(3):
            for col in range(3):
                x, y = (col - 1) * 0.045, (1 - row) * 0.046
                cap = ice
                if row == 0:
                    cap = red if col == 0 and s < 0 else grey
                if row == 2 and col == 2 and s > 0:
                    cap = blue
                g.box(hand, 'Keycap', cap, (x, y, 0.023), (0.041, 0.042, 0.024), 0.006)
                if row > 0:
                    g.box(
                        hand,
                        'Key legend',
                        black,
                        (x - 0.007, y + 0.006, 0.036),
                        (0.009, 0.005, 0.002),
                    )
                else:
                    g.box(hand, 'Key legend', ice, (x, y, 0.036), (0.016, 0.004, 0.002))
    # Pixelated command prompt and a six-segment level meter.
    g.box(p, 'Terminal bezel', black, (0.004, 0.784, 0.052), (0.242, 0.069, 0.014), 0.006)
    for x, y, a in [(-0.077, 0.793, -0.61), (-0.077, 0.776, 0.61)]:
        g.box(p, 'Prompt', blue, (x, y, 0.061), (0.035, 0.008, 0.003), roll=a)
    g.box(p, 'Cursor', blue, (-0.036, 0.769, 0.061), (0.037, 0.007, 0.003))
    for k in range(6):
        g.box(
            p,
            'Level',
            blue if k < 5 else gold,
            (0.012 + k * 0.016, 0.78, 0.061),
            (0.009, 0.01 + 0.005 * k, 0.003),
        )
    # Patch cable clipped along the horn.
    g.cable(
        p,
        'Bus',
        gold,
        [
            (-0.16, 0.65, 0.034),
            (-0.246, 0.635, 0.003),
            (-0.266, 0.548, 0.008),
            (-0.215, 0.457, 0.012),
            (-0.177, 0.456, 0.024),
        ],
        0.009,
        8,
    )
    g.box(p, 'USB plug', black, (-0.198, 0.455, 0.024), (0.062, 0.04, 0.05), 0.005)
