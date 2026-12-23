"""Generate editable first-person arms and hands for all five playable characters.

Run in Blender background mode:
    blender -b --factory-startup --python-exit-code 1 -P art/build_hands.py

Each character gets tailored weapon grips for Echo (Pistol), Overdrive (Guitar),
and Sub Bass (Sub) authored in exact weapon-local coordinates (Y-up metres).
"""

import sys
from collections import defaultdict
from math import cos, pi, radians, sin, tau
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector

folder = Path(__file__).resolve().parent
sys.path.insert(0, str(folder))

from build_players import cast
from casting import Figure, gold, ink, milk, navy, rose, spline, teal
from kit import xyz

CHARACTERS = ("Pager", "Cache", "Standby", "Miku", "Teto")
WEAPONS = ("Pistol", "Guitar", "Sub")


def make_hand_basis(finger_dir, palm_dir):
    """Build a right-handed basis (x, y, z) where +Y = fingers, -Z = palm (curl direction), +Z = dorsum.

    In this right-handed frame:
      - Right hand (side = +1): thumb & index sit on -X (radial = -1)
      - Left hand  (side = -1): thumb & index sit on +X (radial = +1)
    """
    y = Vector(finger_dir).normalized()
    z = -Vector(palm_dir)
    z = (z - y * z.dot(y)).normalized()
    x = y.cross(z).normalized()
    return x, y, z


def frame_point(origin, basis, local_pt):
    ox, oy, oz = origin
    bx, by, bz = basis
    lx, ly, lz = local_pt
    p = Vector((ox, oy, oz)) + bx * lx + by * ly + bz * lz
    return (p.x, p.y, p.z)


def build_finger(k, parent, origin, basis, scale, radial, root_local, segs, radii, splay_rad, nail_color=None, tag=None):
    """Build a sculpted 3-phalanx finger starting at root_local in hand frame.

    segs: list of (length, curl_rad) for proximal, middle, distal phalanges.
    curl_rad > 0 curls toward -Z (palm side).
    radial = -1 for right hand (thumb on -X), +1 for left hand (thumb on +X).
    """
    pts = []
    pos = Vector(root_local)
    # Initial direction is along +Y, splayed slightly toward radial side.
    dir_y = Vector((sin(splay_rad) * radial, cos(splay_rad), 0)).normalized()
    # Lateral axis for curling toward -Z (+X curls +Y -> -Z by -angle around +X)
    curl_axis = Vector((cos(splay_rad), -sin(splay_rad) * radial, 0)).normalized()

    # Slight knuckle recess inside palm for seamless blending
    pts.append((*(pos - dir_y * 0.008), radii[0] * 1.06))
    pts.append((*pos, radii[0]))

    angle = 0.0
    tip_pos = pos.copy()
    tip_dir = dir_y.copy()
    for idx, (length, curl) in enumerate(segs):
        angle += curl
        rot = Matrix.Rotation(-angle, 3, curl_axis)
        seg_dir = (rot @ dir_y).normalized()
        mid = pos + seg_dir * (length * 0.55)
        nxt = pos + seg_dir * length
        r0 = radii[idx]
        r1 = radii[idx + 1]
        pts.append((*mid, (r0 + r1) * 0.5))
        pts.append((*nxt, r1))
        pos = nxt
        tip_pos = nxt
        tip_dir = seg_dir

    # Soft rounded fingertip cap
    pts.append((*(tip_pos + tip_dir * 0.0045), radii[-1] * 0.52))
    pts.append((*(tip_pos + tip_dir * 0.007), radii[-1] * 0.14))

    world_pts = [(*frame_point(origin, basis, (x * scale, y * scale, z * scale)), r * scale) for x, y, z, r in pts]
    mesh = k.lock(parent, k.skin, world_pts, 0.94, n=10, steps=2, name="Finger")
    if tag:
        mesh["hand_part"] = tag

    if nail_color:
        # Dorsal fingernail oval perched gently on the distal phalanx
        bx, by, bz = basis
        rot_tip = Matrix.Rotation(-angle, 3, curl_axis)
        dorsal = (rot_tip @ Vector((0, 0, 1))).normalized()
        nail_local = tip_pos - tip_dir * 0.003 + dorsal * (radii[-1] * 0.72)
        nw = frame_point(origin, basis, (nail_local.x * scale, nail_local.y * scale, nail_local.z * scale))
        nail = k.ball(parent, nail_color, nw[0], nw[1], nw[2], 0.011 * scale, 0.013 * scale, 0.006 * scale, n=10)
        # Align nail along finger
        w_dir = (bx * tip_dir.x + by * tip_dir.y + bz * tip_dir.z).normalized()
        w_dor = (bx * dorsal.x + by * dorsal.y + bz * dorsal.z).normalized()
        w_lat = w_dir.cross(w_dor).normalized()
        mat_game = Matrix((
            (w_lat.x, w_dir.x, w_dor.x),
            (w_lat.y, w_dir.y, w_dor.y),
            (w_lat.z, w_dir.z, w_dor.z),
        ))
        # Convert game-space rotation to Blender-space rotation
        to_bl = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
        nail.rotation_mode = "QUATERNION"
        nail.rotation_quaternion = (to_bl @ mat_game @ to_bl.transposed()).to_quaternion()
        if tag:
            nail["hand_part"] = tag

    return mesh


def build_thumb(k, parent, origin, basis, scale, radial, root_local, segs, radii, yaw_in, pitch_palm, nail_color=None):
    """Build an opposable thumb starting from the radial palm pad (radial = -1 right, +1 left)."""
    pts = []
    pos = Vector(root_local)
    # Base direction angles outward (+X * radial), forward (+Y), and slightly palmward (-Z)
    dir0 = Vector((radial * sin(yaw_in), cos(yaw_in), -sin(pitch_palm))).normalized()
    # Bend thumb inward across palm (-X * radial and -Z)
    inward = Vector((-radial * 0.72, 0.15, -0.68)).normalized()
    curl_axis = dir0.cross(inward)
    if curl_axis.length < 1e-4:
        curl_axis = Vector((0, 1, 0))
    curl_axis.normalize()

    pts.append((*(pos - dir0 * 0.014), radii[0] * 1.15))
    pts.append((*pos, radii[0]))

    angle = 0.0
    tip_pos = pos.copy()
    tip_dir = dir0.copy()
    for idx, (length, curl) in enumerate(segs):
        angle += curl
        rot = Matrix.Rotation(angle, 3, curl_axis)
        seg_dir = (rot @ dir0).normalized()
        mid = pos + seg_dir * (length * 0.55)
        nxt = pos + seg_dir * length
        r0 = radii[idx]
        r1 = radii[idx + 1]
        pts.append((*mid, (r0 + r1) * 0.52))
        pts.append((*nxt, r1))
        pos = nxt
        tip_pos = nxt
        tip_dir = seg_dir

    pts.append((*(tip_pos + tip_dir * 0.005), radii[-1] * 0.55))
    pts.append((*(tip_pos + tip_dir * 0.008), radii[-1] * 0.16))

    world_pts = [(*frame_point(origin, basis, (x * scale, y * scale, z * scale)), r * scale) for x, y, z, r in pts]
    mesh = k.lock(parent, k.skin, world_pts, 0.92, n=10, steps=2, name="Thumb")

    if nail_color:
        dorsal = curl_axis.cross(tip_dir).normalized()
        if dorsal.z < 0:
            dorsal = -dorsal
        nail_local = tip_pos - tip_dir * 0.003 + dorsal * (radii[-1] * 0.7)
        nw = frame_point(origin, basis, (nail_local.x * scale, nail_local.y * scale, nail_local.z * scale))
        k.ball(parent, nail_color, nw[0], nw[1], nw[2], 0.012 * scale, 0.013 * scale, 0.006 * scale, n=10)

    return mesh


def build_palm(k, parent, origin, basis, scale, radial):
    """Build an anatomically contoured palm + wrist heel in hand frame (radial = -1 right, +1 left)."""
    # Sections from wrist (y = -0.012) to knuckle ridge (y = 0.092)
    # Each row: (y, half_width_x, half_depth_z, offset_x, offset_z)
    rows = [
        (-0.014, 0.029, 0.021, 0.000 * radial, 0.000),
        (0.005, 0.032, 0.022, 0.001 * radial, -0.001),
        (0.028, 0.041, 0.022, 0.005 * radial, -0.002),
        (0.056, 0.045, 0.019, 0.003 * radial, -0.001),
        (0.080, 0.044, 0.016, 0.000 * radial, 0.001),
        (0.092, 0.038, 0.012, -0.001 * radial, 0.002),
    ]
    sections = list(spline(rows, 2))
    n = 18
    grid = []
    for y, w, d, ox, oz in sections:
        ring = []
        for q in range(n):
            a = tau * (q / n - 0.5)
            sx = sin(a)
            cz = cos(a)
            # Slightly flatter palm (-Z) and gently arched back of hand (+Z)
            z_mod = cz * (0.86 if cz < 0 else 1.08)
            # Subtle thumb muscle (thenar) pad fullness on radial palm side
            thenar = 0.0
            if 0.005 < y < 0.058 and sx * radial > 0.1 and cz < 0.2:
                thenar = 0.008 * sin((y - 0.005) / 0.053 * pi) * max(0.0, sx * radial)
            lx = (ox + w * sx + thenar * 0.5 * radial) * scale
            ly = y * scale
            lz = (oz + d * z_mod - thenar) * scale
            ring.append(frame_point(origin, basis, (lx, ly, lz)))
        grid.append(ring)
    return k.grid(parent, "Palm", k.skin, grid, loop=True, cap=True)


def build_forearm_and_sleeve(k, parent, wrist_pos, elbow_pos, shoulder_pos, dorsal_hint, scale, side):
    """Build character-specific forearm, cuff, and sleeve extending off-screen."""
    name = k.name
    singer = name in ("Miku", "Teto")
    teto = name == "Teto"
    hoodie = name in ("Pager", "Standby")

    w = Vector(wrist_pos)
    e = Vector(elbow_pos)
    s = Vector(shoulder_pos)

    def sleeve_tube(color, pts, label, n=18):
        return k.lock(parent, color, [(*pt, r * scale) for pt, r in pts], 1.02, n=n, steps=2, name=label)

    if singer:
        # Slender bare skin wrist emerging cleanly out of the flared bell sleeve
        wrist_in = w.lerp(e, 0.24)
        sleeve_tube(
            k.skin,
            [
                (w - (e - w).normalized() * 0.010 * scale, 0.028),
                (w, 0.029),
                (w.lerp(e, 0.12), 0.031),
                (wrist_in, 0.033),
            ],
            "Wrist",
            n=14,
        )
        cloth = k.shirt if teto else "222538"
        cuff_start = w.lerp(e, 0.085)
        # Flared bell sleeve matching costume.py
        sleeve_tube(
            cloth,
            [
                (cuff_start, 0.084),
                (w.lerp(e, 0.26), 0.074),
                (w.lerp(e, 0.54), 0.062),
                (w.lerp(e, 0.84), 0.056),
                (e, 0.058),
                (e.lerp(s, 0.35), 0.060),
                (e.lerp(s, 0.72), 0.064),
            ],
            "Bell sleeve",
            n=20,
        )
        # Vibrant accent cuff hem & recessed dark interior rim
        k.bar(parent, k.accent, cuff_start, w.lerp(e, 0.135), 0.086 * scale, 0.084 * scale, 22)
        k.bar(parent, "0c0b19", w.lerp(e, 0.078), cuff_start, 0.076 * scale, 0.078 * scale, 22)

        # Compute top/outer surface frame on the forearm so signature sleeve details face the camera!
        fore_dir = (cuff_start - e).normalized()
        up_vec = Vector(dorsal_hint).normalized()
        lat_vec = fore_dir.cross(up_vec)
        if lat_vec.length < 1e-4:
            lat_vec = fore_dir.orthogonal()
        lat_vec.normalize()
        face_vec = lat_vec.cross(fore_dir).normalized()

        def sleeve_surface(u_t, lat_u=0.0, offset=0.004):
            # u_t = 0 near elbow, 1 near cuff
            base_pt = e.lerp(cuff_start, u_t)
            rad = (0.057 + 0.027 * (u_t ** 1.35) + offset) * scale
            return base_pt + face_vec * rad + lat_vec * (lat_u * scale)

        if teto:
            # Teto's twin dark forearm straps and rose dome buttons
            for frac in (0.48, 0.70):
                a = e.lerp(cuff_start, frac)
                b = e.lerp(cuff_start, frac + 0.085)
                ra = (0.059 + 0.027 * (frac ** 1.35) + 0.004) * scale
                rb = (0.059 + 0.027 * ((frac + 0.085) ** 1.35) + 0.004) * scale
                k.bar(parent, "324462", a, b, ra, rb, 26)
                btn_pos = sleeve_surface(frac + 0.042, 0.0, 0.009)
                k.ball(parent, rose, btn_pos.x, btn_pos.y, btn_pos.z, 0.016 * scale, 0.016 * scale, 0.016 * scale, n=12)
        else:
            # Miku's iconic recessed sequencer display + glowing equalizer bars & LED dots!
            k.grid(
                parent,
                "Sequencer",
                ink,
                [
                    [tuple(sleeve_surface(u_t, lat_u, 0.005)) for lat_u in (-0.032, 0.0, 0.032)]
                    for u_t in (0.28, 0.50, 0.72, 0.90)
                ],
            )
            for j in range(9):
                u_t = 0.34 + j * 0.062
                bar_a = sleeve_surface(u_t, -0.023, 0.0085)
                bar_b = sleeve_surface(u_t, -0.003 + 0.007 * (j % 3), 0.0085)
                k.bar(parent, "f196b3" if j % 3 == 0 else teal, bar_a, bar_b, 0.0032 * scale, n=8)
                dot = sleeve_surface(u_t, 0.019, 0.0085)
                k.ball(parent, gold if j % 3 else teal, dot.x, dot.y, dot.z, 0.0075 * scale, 0.0075 * scale, 0.0075 * scale, n=8)
    else:
        # Pager (purple hoodie), Standby (teal hoodie), Cache (cream dress shirt)
        cuff_start = w.lerp(e, 0.045)
        sleeve_tube(
            k.skin,
            [
                (w - (e - w).normalized() * 0.008 * scale, 0.029),
                (w, 0.031),
                (w.lerp(e, 0.09), 0.033),
            ],
            "Wrist",
            n=16,
        )
        r_cuff = 0.056 if hoodie else 0.050
        sleeve_tube(
            k.shirt,
            [
                (cuff_start, r_cuff * 0.94),
                (w.lerp(e, 0.14), r_cuff * 1.07),
                (w.lerp(e, 0.30), r_cuff * 1.13),
                (w.lerp(e, 0.68), r_cuff * 1.24),
                (e, r_cuff * 1.32),
                (e.lerp(s, 0.45), r_cuff * 1.36),
                (e.lerp(s, 0.82), r_cuff * 1.40),
            ],
            "Sleeve",
            n=22,
        )
        # Signature accent cuff band + dark ink pinstripe
        k.bar(parent, k.accent, cuff_start, w.lerp(e, 0.145), r_cuff * 1.04 * scale, r_cuff * 1.11 * scale, 24)
        k.bar(parent, ink, w.lerp(e, 0.075), w.lerp(e, 0.112), r_cuff * 1.09 * scale, r_cuff * 1.11 * scale, 24)

        if hoodie:
            # Pager & Standby's 3 iconic hoodie arm stripes positioned visibly along the forearm
            for f in range(3):
                a = w.lerp(e, 0.32 + f * 0.085)
                b = w.lerp(e, 0.365 + f * 0.085)
                col = k.accent if f != 1 else milk
                r_s = (r_cuff * (1.16 + f * 0.02)) * scale
                k.bar(parent, col, a, b, r_s, r_s * 1.015, 24)
        else:
            # Cache's crisp cuff button on the outer wrist
            fore_dir = (cuff_start - e).normalized()
            up_vec = Vector(dorsal_hint).normalized()
            lat_vec = fore_dir.cross(up_vec).normalized()
            face_vec = lat_vec.cross(fore_dir).normalized()
            btn_pt = w.lerp(e, 0.095) + face_vec * (r_cuff * 1.12 * scale)
            k.ball(parent, navy, btn_pt.x, btn_pt.y, btn_pt.z, 0.014 * scale, 0.014 * scale, 0.014 * scale, n=12)


def pistol_right_hand(k, parent, scale=1.0, elbow_x=0.165, elbow_y=-0.185):
    """Right hand in a high-tang grip on Pistol/Sub Stock with index finger curling onto Trigger."""
    nail = teal if k.name == "Miku" else None
    radial = -1  # Right hand: thumb & index sit on -X in right-handed hand frame
    origin = (0.040 * scale, -0.110 * scale, 0.072 * scale)
    # Fingers point forward (-Z) along right side of Stock; palm presses LEFT (-X) into Stock.
    basis = make_hand_basis((-0.14, 0.25, -0.96), (-0.96, 0.04, -0.25))

    build_palm(k, parent, origin, basis, scale, radial=radial)

    # Index finger (radial side = -X = UP) reaching forward into trigger guard onto Trigger (0, -0.07, -0.04)
    build_finger(
        k,
        parent,
        origin,
        basis,
        scale,
        radial=radial,
        root_local=(radial * 0.032, 0.086, -0.002),
        segs=[(0.035, 0.34), (0.025, 0.58), (0.020, 0.62)],
        radii=[0.0114, 0.0101, 0.0089, 0.0073],
        splay_rad=0.05,
        nail_color=nail,
        tag="Trigger_R",
    )
    # Middle, ring, pinky fingers curled tightly around the front of the Stock below the Guard
    finger_specs = [
        ((radial * 0.010, 0.089, -0.003), [(0.035, 0.88), (0.027, 1.04), (0.020, 0.82)], [0.0116, 0.0104, 0.0091, 0.0074], -0.02),
        ((radial * -0.011, 0.086, -0.003), [(0.033, 0.90), (0.025, 1.04), (0.019, 0.82)], [0.0110, 0.0098, 0.0086, 0.0070], -0.06),
        ((radial * -0.031, 0.079, -0.002), [(0.028, 0.92), (0.022, 1.02), (0.017, 0.80)], [0.0098, 0.0088, 0.0077, 0.0064], -0.10),
    ]
    for root_l, segs, radii, splay in finger_specs:
        build_finger(k, parent, origin, basis, scale, radial=radial, root_local=root_l, segs=segs, radii=radii, splay_rad=splay, nail_color=nail)

    # Right thumb wrapping over the upper backstrap onto the left side of the Stock
    build_thumb(
        k,
        parent,
        origin,
        basis,
        scale,
        radial=radial,
        root_local=(radial * 0.028, 0.036, -0.014),
        segs=[(0.034, 0.50), (0.029, 0.42), (0.023, 0.24)],
        radii=[0.0150, 0.0128, 0.0109, 0.0086],
        yaw_in=0.52,
        pitch_palm=0.62,
        nail_color=nail,
    )

    wrist = Vector(origin)
    elbow = Vector((elbow_x * scale, elbow_y * scale, 0.335 * scale))
    shoulder = Vector(((elbow_x + 0.135) * scale, (elbow_y - 0.095) * scale, 0.59 * scale))
    build_forearm_and_sleeve(k, parent, wrist, elbow, shoulder, (0.35, 0.90, 0.15), scale, side=1)
    return wrist, Vector(frame_point(origin, basis, (radial * 0.032 * scale, 0.086 * scale, -0.002 * scale)))


def pistol_left_hand(k, parent, scale=1.0):
    """Left support hand cradling the lower pistol grip / right fingers cleanly below the handset."""
    nail = teal if k.name == "Miku" else None
    radial = 1  # Left hand: thumb & index sit on +X in right-handed hand frame
    origin = (-0.056 * scale, -0.138 * scale, 0.044 * scale)
    # Fingers reach forward-right around the grip; palm presses RIGHT-BACK into right hand & grip.
    basis = make_hand_basis((0.55, 0.24, -0.80), (0.82, 0.10, 0.56))

    build_palm(k, parent, origin, basis, scale, radial=radial)

    specs = [
        ((radial * 0.031, 0.087, -0.002), [(0.035, 0.68), (0.027, 0.88), (0.020, 0.72)], [0.0110, 0.0098, 0.0086, 0.0070], 0.06),
        ((radial * 0.010, 0.090, -0.003), [(0.037, 0.72), (0.028, 0.90), (0.021, 0.74)], [0.0114, 0.0102, 0.0090, 0.0073], 0.01),
        ((radial * -0.012, 0.086, -0.003), [(0.034, 0.76), (0.026, 0.90), (0.019, 0.74)], [0.0108, 0.0096, 0.0084, 0.0068], -0.04),
        ((radial * -0.031, 0.078, -0.002), [(0.028, 0.80), (0.022, 0.88), (0.017, 0.72)], [0.0096, 0.0086, 0.0076, 0.0062], -0.09),
    ]
    for root_l, segs, radii, splay in specs:
        build_finger(k, parent, origin, basis, scale, radial=radial, root_local=root_l, segs=segs, radii=radii, splay_rad=splay, nail_color=nail)

    # Left thumb pointing forward along the left underside of the trigger guard (well below orange receiver)
    build_thumb(
        k,
        parent,
        origin,
        basis,
        scale,
        radial=radial,
        root_local=(radial * 0.030, 0.040, -0.010),
        segs=[(0.034, 0.22), (0.028, 0.16), (0.024, 0.10)],
        radii=[0.0145, 0.0125, 0.0105, 0.0084],
        yaw_in=0.22,
        pitch_palm=0.14,
        nail_color=nail,
    )

    wrist = Vector(origin)
    elbow = Vector((-0.24 * scale, -0.22 * scale, 0.26 * scale))
    shoulder = Vector((-0.42 * scale, -0.33 * scale, 0.52 * scale))
    build_forearm_and_sleeve(k, parent, wrist, elbow, shoulder, (-0.30, 0.92, 0.12), scale, side=-1)
    return wrist


def sub_left_hand(k, parent, scale=1.12):
    """Left hand cradling the heavy Sub Bass cannon barrel & left side rail from below."""
    nail = teal if k.name == "Miku" else None
    radial = 1  # Left hand
    origin = (-0.124, -0.146, -0.168)
    # Fingers reach rightward under the cylinder; palm presses UPWARD (+Y) cradling the barrel!
    basis = make_hand_basis((0.91, -0.18, -0.36), (0.24, 0.96, 0.08))

    build_palm(k, parent, origin, basis, scale, radial=radial)

    specs = [
        ((radial * 0.031, 0.088, -0.002), [(0.037, 0.56), (0.029, 0.62), (0.022, 0.48)], [0.0114, 0.0102, 0.0090, 0.0074], 0.07),
        ((radial * 0.010, 0.091, -0.003), [(0.040, 0.58), (0.031, 0.64), (0.023, 0.50)], [0.0118, 0.0106, 0.0093, 0.0076], 0.02),
        ((radial * -0.012, 0.087, -0.003), [(0.037, 0.60), (0.029, 0.64), (0.021, 0.50)], [0.0112, 0.0100, 0.0088, 0.0072], -0.03),
        ((radial * -0.032, 0.079, -0.002), [(0.031, 0.62), (0.024, 0.64), (0.019, 0.50)], [0.0100, 0.0090, 0.0079, 0.0065], -0.09),
    ]
    for root_l, segs, radii, splay in specs:
        build_finger(k, parent, origin, basis, scale, radial=radial, root_local=root_l, segs=segs, radii=radii, splay_rad=splay, nail_color=nail)

    build_thumb(
        k,
        parent,
        origin,
        basis,
        scale,
        radial=radial,
        root_local=(radial * 0.030, 0.036, -0.014),
        segs=[(0.036, 0.34), (0.030, 0.30), (0.024, 0.22)],
        radii=[0.0155, 0.0132, 0.0112, 0.0088],
        yaw_in=0.45,
        pitch_palm=0.65,
        nail_color=nail,
    )

    wrist = Vector(origin)
    elbow = Vector((-0.34, -0.34, 0.14))
    shoulder = Vector((-0.56, -0.49, 0.48))
    build_forearm_and_sleeve(k, parent, wrist, elbow, shoulder, (-0.35, 0.90, 0.20), scale, side=-1)
    return wrist


def build_guitar_rig(k, right_p, left_p, scale=1.62):
    """Two-handed power grip on Overdrive's maple neck & fretboard (thumbs up, anatomically true)."""
    nail = teal if k.name == "Miku" else None

    # --- RIGHT HAND (radial = -1): upper neck around y = 0.20, thumb up toward body ---
    radial_r = -1
    origin_r = (0.062, 0.192, 0.026)
    # Wrist on right-near side of neck; fingers wrap around right edge to far side (-Z) and curl left-near
    # around the neck; thumb wraps right across the front fretboard (+Z)!
    basis_r = make_hand_basis((-0.36, 0.02, -0.93), (-0.93, 0.0, 0.36))
    build_palm(k, right_p, origin_r, basis_r, scale, radial=radial_r)
    r_specs = [
        ((radial_r * 0.032, 0.086, -0.002), [(0.036, 0.94), (0.028, 1.06), (0.022, 0.92)], [0.0116, 0.0104, 0.0091, 0.0074], 0.05),
        ((radial_r * 0.010, 0.089, -0.003), [(0.038, 0.96), (0.029, 1.08), (0.023, 0.94)], [0.0120, 0.0108, 0.0094, 0.0076], 0.01),
        ((radial_r * -0.012, 0.085, -0.003), [(0.036, 0.98), (0.027, 1.08), (0.021, 0.94)], [0.0114, 0.0102, 0.0089, 0.0072], -0.03),
        ((radial_r * -0.032, 0.077, -0.002), [(0.030, 1.00), (0.023, 1.06), (0.019, 0.92)], [0.0102, 0.0091, 0.0080, 0.0066], -0.08),
    ]
    for idx, (root_l, segs, radii, splay) in enumerate(r_specs):
        build_finger(
            k,
            right_p,
            origin_r,
            basis_r,
            scale,
            radial=radial_r,
            root_local=root_l,
            segs=segs,
            radii=radii,
            splay_rad=splay,
            nail_color=nail,
            tag="Trigger_R" if idx == 0 else None,
        )
    # Right thumb pressing boldly across the front fretboard (+Z)
    build_thumb(
        k,
        right_p,
        origin_r,
        basis_r,
        scale,
        radial=radial_r,
        root_local=(radial_r * 0.030, 0.036, -0.015),
        segs=[(0.036, 0.56), (0.030, 0.48), (0.024, 0.34)],
        radii=[0.0155, 0.0132, 0.0112, 0.0088],
        yaw_in=0.52,
        pitch_palm=0.68,
        nail_color=nail,
    )
    wrist_r = Vector(origin_r)
    elbow_r = Vector((0.38, -0.18, 0.38))
    shoulder_r = Vector((0.68, -0.46, 0.80))
    build_forearm_and_sleeve(k, right_p, wrist_r, elbow_r, shoulder_r, (0.25, 0.65, 0.72), scale, side=1)

    # --- LEFT HAND (radial = +1): lower neck around y = -0.02, thumb up toward body ---
    radial_l = 1
    origin_l = (-0.062, -0.024, 0.026)
    basis_l = make_hand_basis((0.36, 0.02, -0.93), (0.93, 0.0, 0.36))
    build_palm(k, left_p, origin_l, basis_l, scale, radial=radial_l)
    l_specs = [
        ((radial_l * 0.032, 0.086, -0.002), [(0.036, 0.94), (0.028, 1.06), (0.022, 0.92)], [0.0116, 0.0104, 0.0091, 0.0074], 0.05),
        ((radial_l * 0.010, 0.089, -0.003), [(0.038, 0.96), (0.029, 1.08), (0.023, 0.94)], [0.0120, 0.0108, 0.0094, 0.0076], 0.01),
        ((radial_l * -0.012, 0.085, -0.003), [(0.036, 0.98), (0.027, 1.08), (0.021, 0.94)], [0.0114, 0.0102, 0.0089, 0.0072], -0.03),
        ((radial_l * -0.032, 0.077, -0.002), [(0.030, 1.00), (0.023, 1.06), (0.019, 0.92)], [0.0102, 0.0091, 0.0080, 0.0066], -0.08),
    ]
    for root_l, segs, radii, splay in l_specs:
        build_finger(k, left_p, origin_l, basis_l, scale, radial=radial_l, root_local=root_l, segs=segs, radii=radii, splay_rad=splay, nail_color=nail)
    build_thumb(
        k,
        left_p,
        origin_l,
        basis_l,
        scale,
        radial=radial_l,
        root_local=(radial_l * 0.030, 0.036, -0.015),
        segs=[(0.036, 0.56), (0.030, 0.48), (0.024, 0.34)],
        radii=[0.0155, 0.0132, 0.0112, 0.0088],
        yaw_in=0.52,
        pitch_palm=0.68,
        nail_color=nail,
    )
    wrist_l = Vector(origin_l)
    elbow_l = Vector((-0.38, -0.36, 0.40))
    shoulder_l = Vector((-0.68, -0.64, 0.84))
    build_forearm_and_sleeve(k, left_p, wrist_l, elbow_l, shoulder_l, (-0.25, 0.65, 0.72), scale, side=-1)

    knuckle_r = Vector(frame_point(origin_r, basis_r, (radial_r * 0.032 * scale, 0.086 * scale, -0.002 * scale)))
    return wrist_r, knuckle_r, wrist_l


def rig_viewmodel(k, rig_name, wrist_r, knuckle_r, wrist_l, trigger_dir):
    """Create a lightweight 4-bone Armature (Root, Arm_R, Trigger_R, Arm_L) and weight all meshes."""
    bpy.context.view_layer.update()
    rig_data = bpy.data.armatures.new(rig_name + " skeleton")
    rig = k.attach(k.root, rig_name + " rig", rig_data, (0, 0, 0))
    rig.data.display_type = "STICK"
    rig.show_in_front = True
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")

    def add_bone(bname, parent_name, head_game, tail_game):
        eb = rig.data.edit_bones.new(bname)
        eb.head = xyz(head_game)
        eb.tail = xyz(tail_game)
        if parent_name:
            eb.parent = rig.data.edit_bones[parent_name]

    add_bone("Root", None, (0, 0, 0), (0, 0.08, 0))
    add_bone("Arm_R", "Root", wrist_r, wrist_r + Vector((0, 0.07, -0.04)))
    add_bone("Trigger_R", "Arm_R", knuckle_r, knuckle_r + Vector(trigger_dir).normalized() * 0.06)
    add_bone("Arm_L", "Root", wrist_l, wrist_l + Vector((0, 0.07, -0.04)))
    bpy.ops.object.mode_set(mode="OBJECT")

    to_local = k.root.matrix_world.inverted()
    knuckle_bl = xyz(knuckle_r)
    trig_axis_bl = xyz(trigger_dir).normalized()

    def apply_weights(obj, pairs):
        groups = defaultdict(list)
        for vi, (a, b, f) in enumerate(pairs):
            w = round(min(1.0, max(0.0, f)) * 255)
            if w < 255:
                groups[a, 255 - w].append(vi)
            if w > 0:
                groups[b, w].append(vi)
        for (bname, amt), idxs in groups.items():
            vg = obj.vertex_groups.get(bname) or obj.vertex_groups.new(name=bname)
            vg.add(idxs, amt / 255, "REPLACE")
        obj.modifiers.new("Viewmodel rig", "ARMATURE").object = rig

    for obj in list(k.collection.objects):
        if obj.type != "MESH" or obj.get("reference"):
            continue
        side_tag = None
        p = obj.parent
        while p:
            if p.get("pivot") in ("Right", "Left"):
                side_tag = p.get("pivot")
                break
            p = p.parent
        verts = obj.data.vertices
        if side_tag == "Left":
            apply_weights(obj, [("Arm_L", "Arm_L", 0.0)] * len(verts))
        elif obj.get("hand_part") == "Trigger_R":
            mat = to_local @ obj.matrix_world
            pairs = []
            for v in verts:
                rel = (mat @ v.co) - knuckle_bl
                d = rel.dot(trig_axis_bl)
                t = min(1.0, max(0.0, (d + 0.004) / 0.022))
                t = t * t * (3.0 - 2.0 * t)
                pairs.append(("Arm_R", "Trigger_R", t))
            apply_weights(obj, pairs)
        else:
            apply_weights(obj, [("Arm_R", "Arm_R", 0.0)] * len(verts))

    return rig


def attach_reference_weapons(scene, roots_by_weapon):
    """Append Pistol (+Extension), Guitar, and Sub (+Spooler) from Second Shift.blend as reference props."""
    studio_path = folder / "Second Shift.blend"
    if not studio_path.exists():
        return
    ref_col = bpy.data.collections.new("Reference Weapons")
    scene.collection.children.link(ref_col)
    wanted = [*WEAPONS, "Extension", "Spooler"]
    with bpy.data.libraries.load(str(studio_path)) as (src, dst):
        dst.collections = [w for w in wanted if w in src.collections]
    loaded_objs = []
    for col in dst.collections:
        if not col:
            continue
        for obj in list(col.objects):
            obj["reference"] = True
            for uc in list(obj.users_collection):
                uc.objects.unlink(obj)
            ref_col.objects.link(obj)
            loaded_objs.append(obj)
        bpy.data.collections.remove(col)
    for obj in loaded_objs:
        if obj.parent is None and obj.name in roots_by_weapon:
            obj.matrix_basis = Matrix.Identity(4)
            obj.location = roots_by_weapon[obj.name].location.copy()


def publish():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.name = "Viewmodels"
    sc.view_settings.view_transform = "Standard"

    counts = {}
    first_row_roots = {}
    for ci, char_name in enumerate(CHARACTERS):
        for wi, weapon_name in enumerate(WEAPONS):
            label = f"{char_name}_{weapon_name}"
            k = Figure(sc, label, ci, *cast[char_name])
            k.name = char_name
            k.root["hand_character"] = char_name.lower()
            k.root["hand_weapon"] = weapon_name
            k.root.location = xyz((wi * 1.6 - 1.6, 0, -ci * 1.5))
            if ci == 0:
                first_row_roots[weapon_name] = k.root

            right_p = k.pivot(k.root, "Right")
            left_p = k.pivot(k.root, "Left")

            if weapon_name == "Pistol":
                wrist_r, knuckle_r = pistol_right_hand(k, right_p, scale=0.96)
                wrist_l = pistol_left_hand(k, left_p, scale=0.96)
                trigger_dir = (-0.28, 0.10, -0.95)
            elif weapon_name == "Sub":
                wrist_r, knuckle_r = pistol_right_hand(k, right_p, scale=1.04, elbow_x=0.22, elbow_y=-0.135)
                wrist_l = sub_left_hand(k, left_p, scale=1.10)
                trigger_dir = (-0.28, 0.10, -0.95)
            else:
                wrist_r, knuckle_r, wrist_l = build_guitar_rig(k, right_p, left_p, scale=1.62)
                trigger_dir = (-0.52, -0.02, 0.85)

            rig_viewmodel(k, label, wrist_r, knuckle_r, wrist_l, trigger_dir)
            counts[label] = sum(len(o.data.vertices) for o in k.collection.objects if o.type == "MESH")

    attach_reference_weapons(sc, first_row_roots)

    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.overlay.show_overlays = False
            view.shading.type = "MATERIAL"
            view.shading.show_cavity = True
            view.shading.cavity_type = "WORLD"
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(folder / "hands.blend"), compress=True)
    return counts


if __name__ == "__main__":
    print(publish())
