"""Surface modelling and vertex paint for the casting scene. Dimensions are Y-up."""

from functools import lru_cache
from math import cos, sin, tau

from kit import Kit, material
from mathutils import Vector

ink = "19182f"
navy = "293550"
milk = "fff8ec"
gold = "ffb62b"
rose = "ff4067"
teal = "05c9c4"


@lru_cache(None)
def rgb(code):
    return tuple(int(code[i : i + 2], 16) / 255 for i in (0, 2, 4))


def mix(a, b, t):
    t = min(1, max(0, t))
    return tuple(
        x + (y - x) * t
        for x, y in zip(
            rgb(a) if isinstance(a, str) else a, rgb(b) if isinstance(b, str) else b
        )
    )


@lru_cache(None)
def paint(c):
    if c == "Pigment":
        m = material("Pigment", "ffffff")
        tree = m.node_tree
        attr = tree.nodes.new("ShaderNodeVertexColor")
        attr.layer_name = "Pigment"
        attr.location = (-350, 300)
        tree.links.new(
            attr.outputs["Color"], tree.nodes["Principled BSDF"].inputs["Base Color"]
        )
        return m
    return material("Cast " + c, c)


def spline(points, steps):
    """Catmull-Rom interpolation for a series of control sections."""
    for j in range(len(points) - 1):
        a, b, c, d = [
            points[max(0, min(i, len(points) - 1))] for i in (j - 1, j, j + 1, j + 2)
        ]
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


class Figure(Kit):
    def __init__(self, scene, name, i, skin, hair, shine, accent, shirt, pants, eye):
        super().__init__(scene, name)
        self.root["player"] = name
        self.name = name
        self.i = i
        self.skin, self.hair, self.shine = skin, hair, shine
        self.accent, self.shirt, self.pants, self.eye = accent, shirt, pants, eye

    def surface(self, p, name, color, vs, fs):
        painted = not isinstance(color, str)
        o = self.mesh(p, name, paint("Pigment" if painted else color), vs, fs)
        data = o.data
        data.polygons.foreach_set("use_smooth", [True] * len(fs))
        if painted:
            layer = data.color_attributes.new("Pigment", "BYTE_COLOR", "POINT")
            layer.data.foreach_set(
                "color_srgb", [v for col in color for v in (*col, 1)]
            )
        return o

    def grid(self, p, name, c, rows, *, loop=False, cap=False, flip=False):
        n = len(rows[0])
        verts = [pt for row in rows for pt in row]
        faces = []
        for j in range(len(rows) - 1):
            for m in range(n if loop else n - 1):
                a = j * n + m
                b = j * n + (m + 1) % n
                faces.append((a, b, b + n, a + n))
        if cap:
            faces.extend(
                [tuple(reversed(range(n))), tuple(range(len(verts) - n, len(verts)))]
            )
        if flip:
            faces = [f[::-1] for f in faces]
        return self.surface(p, name, c, verts, faces)

    def box(self, p, c, x, y, z, w, h, d, r=0, b=0.003):
        o = super().box(
            p, "Panel", paint(c), (x, y, z), (w, h, d), min(b, w / 3, h / 3, d / 3), r
        )
        if o.modifiers:
            o.modifiers[0].segments = 2
        return o

    def poly(self, p, c, z, xy, d=0.01):
        return self.plate(p, "Cut", paint(c), xy, d, (0, 0, z), min(d * 0.32, 0.003))

    def bar(self, p, c, a, b, r, e=None, n=18):
        o = self.post(p, "Rod", paint(c), a, b, r, n, e)
        for f in o.data.polygons:
            f.use_smooth = len(f.vertices) == 4
        return o

    def ball(self, p, c, x, y, z, w, h, d, n=16):
        rows = [
            (sin(t) * h * 0.5, cos(t) * w * 0.5, cos(t) * d * 0.5)
            for t in [-1.56 + j * 3.12 / (n // 2 + 2) for j in range(n // 2 + 3)]
        ]
        o = self.lathe(p, "Inset", paint(c), (x, y, z), rows, n)
        o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
        return o

    def lock(self, p, c, points, thick=0.65, *, n=10, steps=4, name="Contour"):
        # Transport the cross section so an elbow can turn through the depth axis.
        pts = list(spline(points, steps))
        rows = []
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
            rows.append(
                [
                    Vector((x, y, z))
                    + max(0.0002, r)
                    * (side * cos(a * tau / n) + depth * thick * sin(a * tau / n))
                    for a in range(n)
                ]
            )
        return self.grid(p, name, c, rows, loop=True, cap=True, flip=True)

    def path(self, p, c, pts, r, **kw):
        return self.lock(p, c, [(*v, r) for v in pts], 1, **kw)

    def ring(self, p, c, x, y, z, r, w, ys=1):
        return self.path(
            p,
            c,
            [
                (x + r * cos(j * tau / 48), y + r * ys * sin(j * tau / 48), z)
                for j in range(49)
            ],
            w,
            steps=1,
        )

    def section(
        self, p, c, rows, *, n=32, steps=3, name="Tailoring", shape=None, cap=True
    ):
        # A loft through elliptical sections. The shape function can cut a
        # curved hem or add an asymmetric seam without detaching the trim.
        sections = list(spline([(*row, *(0,) * (5 - len(row))) for row in rows], steps))
        grid = []
        for j, (y, w, d, x, z) in enumerate(sections):
            ring = []
            for q in range(n):
                a = tau * (q / n - 0.5)
                point = (x + w * sin(a), y, z + d * cos(a))
                ring.append(
                    shape(*point, a, j / (len(sections) - 1)) if shape else point
                )
            grid.append(ring)
        obj = self.grid(p, name, c, grid, loop=True, cap=cap)
        return obj
