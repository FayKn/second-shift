"""Small Blender mesh tools. Inputs use metres in the game's Y-up frame."""

import itertools
from math import cos, sin, tau

import bpy
from mathutils import Vector


def xyz(v):
    x, y, z = v
    return Vector((x, -z, y))


def material(name, color, glow=False, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    rgb = [int(color[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    rgba = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in rgb] + [1]
    m.diffuse_color = rgba
    shader = m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = rgba
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = 0.38 if metal else 0.55
    if glow:
        shader.inputs['Emission Color'].default_value = rgba
        shader.inputs['Emission Strength'].default_value = 1.05
    return m


class Kit:
    def __init__(self, scene, name):
        self.collection = bpy.data.collections.new(name)
        scene.collection.children.link(self.collection)
        self.root = self.pivot(None, name)

    def attach(self, parent, name, data, at):
        obj = bpy.data.objects.new(name, data)
        self.collection.objects.link(obj)
        obj.parent = parent
        obj.location = xyz(at)
        return obj

    def pivot(self, parent, name, at=(0, 0, 0)):
        obj = self.attach(parent, name, None, at)
        obj.empty_display_size = 0.035
        obj['pivot'] = name
        return obj

    def mesh(self, parent, name, mat, verts, faces, at=(0, 0, 0), bevel=0):
        data = bpy.data.meshes.new(name)
        data.from_pydata([xyz(v) for v in verts], [], faces)
        data.materials.append(mat)
        data.update()
        obj = self.attach(parent, name, data, at)
        if bevel:
            edge = obj.modifiers.new('Facet', 'BEVEL')
            edge.width = bevel
            edge.segments = 1
        return obj

    def plate(self, parent, name, mat, outline, depth, at=(0, 0, 0), bevel=0):
        """Extrude a silhouette along Z, keeping the front cap toward the viewer."""
        points = list(outline)
        n = len(points)
        if sum(points[i - 1][0] * p[1] - p[0] * points[i - 1][1] for i, p in enumerate(points)) < 0:
            points.reverse()
        verts = [(x, y, z) for z in (-0.5 * depth, 0.5 * depth) for x, y in points]
        faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
        for i in range(n):
            j = (i + 1) % n
            faces.append((i, j, j + n, i + n))
        return self.mesh(parent, name, mat, verts, faces, at, bevel)

    def box(self, parent, name, mat, at, size, bevel=0, roll=0):
        x, y, d = size[0] / 2, size[1] / 2, size[2]
        obj = self.plate(parent, name, mat, [(-x, -y), (x, -y), (x, y), (-x, y)], d, at, bevel)
        obj.rotation_euler.y = -roll
        return obj

    def post(self, parent, name, mat, a, b, radius, sides=10, end=None):
        """Tapered round or polygonal section with endpoints in parent space."""
        direction = xyz(b) - xyz(a)
        half = direction.length / 2
        verts, faces = [], [tuple(reversed(range(sides))), tuple(range(sides, sides * 2))]
        for z, r in ((-half, radius), (half, radius if end is None else end)):
            for i in range(sides):
                t = (i + 0.5) * tau / sides
                verts.append((cos(t) * r, sin(t) * r, z))
        for i in range(sides):
            j = (i + 1) % sides
            faces.append((i, j, j + sides, i + sides))
        obj = self.mesh(parent, name, mat, verts, faces)
        obj.location = (xyz(a) + xyz(b)) / 2
        obj.rotation_mode = 'QUATERNION'
        obj.rotation_quaternion = direction.to_track_quat('-Y', 'Z')
        return obj

    def dial(self, parent, name, mat, at, radius, depth, sides=14, end=None):
        x, y, z = at
        return self.post(
            parent, name, mat, (x, y, z - depth / 2), (x, y, z + depth / 2), radius, sides, end
        )

    def cable(self, parent, name, mat, points, radius, sides=6):
        for a, b in itertools.pairwise(points):
            self.post(parent, name, mat, a, b, radius, sides)

    def lathe(self, parent, name, mat, at, rows, sides=12):
        """Join elliptical sections, each (height, half width, half depth)."""
        verts, faces = [], [tuple(range(sides))]
        for j, (y, w, d) in enumerate(rows):
            for i in range(sides):
                t = (i + 0.5) * tau / sides
                verts.append((cos(t) * w, y, sin(t) * d))
                if j:
                    a, b = sides * (j - 1) + i, sides * (j - 1) + (i + 1) % sides
                    faces.append((a, a + sides, b + sides, b))
        faces.append(tuple(reversed(range(len(verts) - sides, len(verts)))))
        return self.mesh(parent, name, mat, verts, faces, at)

    def oval(self, parent, name, mat, at, size, sides=12):
        w, h, d = size
        return self.lathe(
            parent,
            name,
            mat,
            at,
            [
                (y * h / 2, f * w / 2, f * d / 2)
                for y, f in [
                    (-0.98, 0.24),
                    (-0.75, 0.7),
                    (-0.34, 0.97),
                    (0.34, 0.97),
                    (0.75, 0.7),
                    (0.98, 0.24),
                ]
            ],
            sides,
        )
