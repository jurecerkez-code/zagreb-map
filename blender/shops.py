"""What stands behind the shop windows of the real look: ten rooms, path-traced, each in three layers of depth.

    <bpy python> blender/shops.py --out web/models [--only cafe,books] [--size 512] [--samples 96] [--preview DIR]

A room is a box 3.4 m wide, 3.6 m high and 5.2 m deep behind a window. One camera stands in the street before the middle
of it and takes three pictures under the same lamps: the room itself (walls, floor, ceiling and all that stands against
them), the furniture and the people in its middle, and the display behind the glass; the last two on nothing, with their
outlines in alpha. web/walls.js casts the eye's own ray through the pane into that box and reads the picture where the ray
lands, so the three slide past one another as a real room does when a tram goes by.

Everything here is a type: a bakery, a bookshop. No shop of the city is copied and no brand is shown. The customers are the
map's own figures (blender/people.py, MakeHuman's CC0 bodies); every other thing is modelled below.

Written: shops.webp (the three layers of a room side by side, a room to a row; colour) and shops-alpha.webp (the outlines).
"""

import argparse
import json
import math
import random
import struct
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from pipeline import dense  # noqa: E402

W, H, D, EYE = 3.4, 3.6, 5.2, 4.2          # the box, and how far before the glass the camera stands (web/walls.js SHOP_BOX)
AT = (0.0, 2.3, 0.55)                       # how deep the middle layer and the display are read
ROOM, MIDDLE, WINDOW = range(3)
SKIN, TOP, BOTTOM, HAIR, SHOE, KNIT = range(6)


# ---------- colours and materials ----------
def lin(h):
    return tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)))


MATS = {}


def laid(nt):
    """Where bricks and tiles are laid: metres along a wall and up it, or across a floor."""
    n, link = nt.nodes, nt.links.new
    g, p, q = n.new("ShaderNodeNewGeometry"), n.new("ShaderNodeSeparateXYZ"), n.new("ShaderNodeSeparateXYZ")
    link(g.outputs["Position"], p.inputs[0])
    link(g.outputs["Normal"], q.inputs[0])

    def calc(op, *v):
        m = n.new("ShaderNodeMath")
        m.operation = op
        for i, x in enumerate(v):
            if isinstance(x, (int, float)):
                m.inputs[i].default_value = x
            else:
                link(x, m.inputs[i])
        return m.outputs[0]
    flat = calc("GREATER_THAN", calc("ABSOLUTE", q.outputs[2]), 0.5)
    wall = calc("SUBTRACT", 1.0, flat)
    out = n.new("ShaderNodeCombineXYZ")
    link(calc("ADD", p.outputs[0], calc("MULTIPLY", p.outputs[1], wall)), out.inputs[0])
    link(calc("ADD", calc("MULTIPLY", p.outputs[1], flat), calc("MULTIPLY", p.outputs[2], wall)), out.inputs[1])
    return out.outputs[0]


def mat(colour, rough=0.6, metal=0.0, kind="plain", other=None, scale=1.0, glow=0.0, bump=0.0, clear=0.0):
    """A principled material, once for each set of its numbers. kind: plain, wood, cloth, brick, tile, marble, boards."""
    key = (colour, rough, metal, kind, other, scale, glow, bump, clear)
    if key in MATS:
        return MATS[key]
    m = bpy.data.materials.new("m")
    m.use_nodes = True
    nt = m.node_tree
    n, link = nt.nodes, nt.links.new
    b = n["Principled BSDF"]
    a = (*lin(colour), 1)
    o = (*lin(other), 1) if other else (*(c * 0.62 for c in a[:3]), 1)
    b.inputs["Base Color"].default_value = a
    b.inputs["Roughness"].default_value, b.inputs["Metallic"].default_value = rough, metal
    if clear:
        b.inputs["Transmission Weight"].default_value, b.inputs["IOR"].default_value = clear, 1.25
    if glow:
        b.inputs["Emission Color"].default_value, b.inputs["Emission Strength"].default_value = a, glow
    if kind != "plain":
        xyz = n.new("ShaderNodeTexCoord")
        mp = n.new("ShaderNodeMapping")
        link(xyz.outputs["Object"], mp.inputs[0])
        mix = n.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.inputs[6].default_value, mix.inputs[7].default_value = a, o
        if kind in ("brick", "tile", "boards"):
            t = n.new("ShaderNodeTexBrick")
            t.inputs["Color1"].default_value, t.inputs["Color2"].default_value = a, o
            t.inputs["Mortar"].default_value = (*(c * 0.45 for c in a[:3]), 1) if kind == "boards" else (*lin("b9b2a6"), 1)
            t.inputs["Scale"].default_value = 1.0
            size, row, gap, off = {"brick": (0.25, 0.075, 0.006, 0.5), "tile": (0.30 * scale, 0.30 * scale, 0.004, 0.0), "boards": (1.6, 0.14, 0.003, 0.37)}[kind]
            t.inputs["Brick Width"].default_value, t.inputs["Row Height"].default_value, t.inputs["Mortar Size"].default_value, t.offset = size, row, gap, off
            link(laid(nt), t.inputs[0])
            link(t.outputs[0], b.inputs["Base Color"])
        else:
            t = n.new("ShaderNodeTexNoise")
            t.inputs["Scale"].default_value, t.inputs["Detail"].default_value = {"wood": 3.0, "cloth": 60.0, "marble": 2.2}[kind] * scale, 6
            if kind == "wood":
                mp.inputs["Scale"].default_value = (14, 14, 1.2)
            if kind == "marble":
                t.inputs["Distortion"].default_value = 2.5
            link(mp.outputs[0], t.inputs[0])
            ramp = n.new("ShaderNodeValToRGB")
            ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = (0.35, 0.65) if kind != "marble" else (0.52, 0.60)
            link(t.outputs[0], ramp.inputs[0])
            link(ramp.outputs[0], mix.inputs[0])
            link(mix.outputs[2], b.inputs["Base Color"])
            if bump:
                bp = n.new("ShaderNodeBump")
                bp.inputs["Strength"].default_value = bump
                link(t.outputs[0], bp.inputs["Height"])
                link(bp.outputs[0], b.inputs["Normal"])
    MATS[key] = m
    return m


# ---------- things ----------
class Set:
    """One room's stage: whatever is put on it belongs to one of the three layers."""
    def __init__(self, seed):
        self.r, self.layer, self.meshes = random.Random(seed), ROOM, {}

    def put(self, me, material, at=(0, 0, 0), turn=0.0, scale=1.0, tilt=None):
        o = bpy.data.objects.new("o", me)
        o.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Z") @ (Matrix.Rotation(tilt[0], 4, tilt[1]) if tilt else Matrix()) \
            @ Matrix.Diagonal((*(scale if isinstance(scale, tuple) else (scale,) * 3), 1))
        o["layer"] = self.layer
        bpy.context.collection.objects.link(o)
        if material is not None:
            if not me.materials:
                me.materials.append(None)
            o.material_slots[0].link = "OBJECT"
            o.material_slots[0].material = material
        return o

    def mesh(self, key, build):
        if key not in self.meshes:
            v, f, smooth = build()
            me = bpy.data.meshes.new(str(key)[:40])
            me.from_pydata([tuple(p) for p in v], [], f)
            me.polygons.foreach_set("use_smooth", [smooth] * len(me.polygons))
            if smooth:
                me.set_sharp_from_angle(angle=math.radians(50))
            me.update()
            self.meshes[key] = me
        return self.meshes[key]

    def box(self, material, x, y, z, sx, sy, sz, turn=0.0, soft=0.0, tilt=None):
        """A box by the middle of its foot and its size; `soft` rounds its edges, as cloth and bread are."""
        def build():
            if not soft:
                v = [(a / 2, b / 2, c) for a in (-1, 1) for b in (-1, 1) for c in (0, 1)]
                return v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], False
            n, v, f = 8, [], []
            for i in range(n + 1):
                for j in range(2 * n):
                    a, b = math.pi * (i / n - 0.5), math.tau * j / (2 * n)
                    s = lambda q: math.copysign(abs(q) ** soft, q)  # noqa: E731
                    v.append((0.5 * s(math.cos(a)) * s(math.cos(b)), 0.5 * s(math.cos(a)) * s(math.sin(b)), 0.5 + 0.5 * s(math.sin(a))))
            for i in range(n):
                for j in range(2 * n):
                    f.append((i * 2 * n + j, i * 2 * n + (j + 1) % (2 * n), (i + 1) * 2 * n + (j + 1) % (2 * n), (i + 1) * 2 * n + j))
            return v, f, True
        return self.put(self.mesh(("box", soft), build), material, (x, y, z), turn, (sx, sy, sz), tilt)

    def turned(self, material, prof, x, y, z, scale=1.0, n=20, tilt=None, turn=0.0):
        """A profile [(radius, height)] on the wheel."""
        def build():
            v = [(r * math.cos(math.tau * j / n), r * math.sin(math.tau * j / n), h) for r, h in prof for j in range(n)]
            f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(prof) - 1) for j in range(n)]
            return v, [*f, tuple(range(n))[::-1], tuple(range((len(prof) - 1) * n, len(prof) * n))], True
        return self.put(self.mesh(("lathe", tuple(prof), n), build), material, (x, y, z), turn, scale, tilt)

    def tube(self, material, pts, r, n=8, closed=False, at=(0, 0, 0), turn=0.0, scale=1.0):
        def build():
            p, v, f = [Vector(q) for q in pts], [], []
            for i, q in enumerate(p):
                t = (p[(i + 1) % len(p)] - p[i - 1]) if closed else p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)]
                t.normalize()
                a = t.orthogonal().normalized() if abs(t.z) > 0.9 else t.cross(Vector((0, 0, 1))).normalized()
                b = t.cross(a)
                v += [q + (a * math.cos(math.tau * j / n) + b * math.sin(math.tau * j / n)) * r for j in range(n)]
            m = len(p)
            for i in range(m if closed else m - 1):
                f += [(i * n + j, i * n + (j + 1) % n, ((i + 1) % m) * n + (j + 1) % n, ((i + 1) % m) * n + j) for j in range(n)]
            return v, f, True
        return self.put(self.mesh(("tube", tuple(map(tuple, pts)), r, n, closed), build), material, at, turn, scale)

    def ball(self, material, x, y, z, s, rough=0.0, seed=0):
        """A lump: a sphere, `rough` how uneven."""
        def build():
            rr, n, v, f = random.Random(seed), 8, [], []
            w = [(rr.uniform(-3, 3), rr.uniform(-3, 3), rr.uniform(-3, 3), rr.random() * 6) for _ in range(5)]
            for i in range(n + 1):
                for j in range(2 * n):
                    a, b = math.pi * (i / n - 0.5), math.tau * j / (2 * n)
                    p = Vector((math.cos(a) * math.cos(b), math.cos(a) * math.sin(b), math.sin(a)))
                    k = 1 + rough * sum(math.sin(q[0] * p.x * 2 + q[1] * p.y * 2 + q[2] * p.z * 2 + q[3]) for q in w) / 5
                    v.append(p * 0.5 * k)
            for i in range(n):
                for j in range(2 * n):
                    f.append((i * 2 * n + j, i * 2 * n + (j + 1) % (2 * n), (i + 1) * 2 * n + (j + 1) % (2 * n), (i + 1) * 2 * n + j))
            return v, f, True
        return self.put(self.mesh(("ball", rough, seed), build), material, (x, y, z), self.r.random() * 6 if rough else 0, s)

    # ---- light ----
    def lamp(self, x, y, z, watts, size=0.12, colour=(1.0, 0.80, 0.58), kind="AREA", down=True, at=None, spot=1.2):
        d = bpy.data.lights.new("l", kind)
        d.energy, d.color = watts, colour
        if kind == "AREA":
            d.size = size
        elif kind == "SPOT":
            d.spot_size, d.spot_blend, d.shadow_soft_size = spot, 0.6, size
        else:
            d.shadow_soft_size = size
        o = bpy.data.objects.new("l", d)
        o.location = (x, y, z)
        if at:
            o.rotation_euler = (Vector(at) - Vector((x, y, z))).to_track_quat("-Z", "Y").to_euler()
        o["layer"] = -1
        bpy.context.collection.objects.link(o)

    # ---- goods ----
    def shell(self, wall, floor, ceiling="efece4", back=None):
        """Floor, ceiling, side walls and the back one."""
        k = self.layer
        self.layer = ROOM
        self.box(floor, W / 2, D / 2, -0.05, W + 0.2, D + 0.2, 0.05)
        self.box(mat(ceiling, 0.9), W / 2, D / 2, H, W + 0.2, D + 0.2, 0.05)
        self.box(wall, -0.05, D / 2, 0, 0.1, D, H)
        self.box(wall, W + 0.05, D / 2, 0, 0.1, D, H)
        self.box(back or wall, W / 2, D + 0.05, 0, W + 0.2, 0.1, H)
        for y in np.arange(0.9, D, 1.4):                       # spots let into the ceiling
            for x in (0.75, W - 0.75):
                self.turned(mat("fff3dd", glow=16.0), [(0.055, 0), (0.055, 0.004)], x, y, H - 0.006)
                self.turned(mat("d8d6d0", 0.4), [(0.080, 0), (0.080, 0.003), (0.056, 0.003)], x, y, H - 0.004)
        self.layer = k

    def shelves(self, wood, x0, x1, y, z0, tiers, gap, deep=0.32, fill=None, back=None, sides=True):
        """A wall of shelves whose front looks to the street; `fill(x0, x1, y, z, room)` stocks each board."""
        top = z0 + tiers * gap
        self.box(back or wood, (x0 + x1) / 2, y + deep - 0.01, z0, x1 - x0, 0.02, top - z0)
        for i in range(tiers + 1):
            self.box(wood, (x0 + x1) / 2, y + deep / 2, z0 + i * gap - 0.03, x1 - x0, deep, 0.03)
        for x in np.linspace(x0, x1, max(2, round((x1 - x0) / 0.9) + 1)) if sides else ():
            self.box(wood, x, y + deep / 2, z0 - 0.03, 0.03, deep, top - z0 + 0.03)
        if fill:
            for i in range(tiers):
                fill(x0 + 0.03, x1 - 0.03, y + 0.05, z0 + i * gap, gap)

    def side_shelves(self, wood, left, y0, y1, z0, tiers, gap, deep=0.30, fill=None):
        """The same along a side wall: what is stocked is turned to face the room."""
        x, k = (deep / 2, 1) if left else (W - deep / 2, -1)
        for i in range(tiers + 1):
            self.box(wood, x, (y0 + y1) / 2, z0 + i * gap - 0.03, deep, y1 - y0, 0.03)
        for y in np.linspace(y0, y1, max(2, round((y1 - y0) / 0.9) + 1)):
            self.box(wood, x, y, z0 - 0.03, deep, 0.03, tiers * gap + 0.03)
        if fill:
            for i in range(tiers):
                fill(y0, y1, x + k * 0.05, z0 + i * gap, gap, k)

    PRINT = ("7c1f22", "1f3355", "2f4a36", "c9b48a", "e6e1d4", "222222", "8a5a2b", "b8862f", "4a6a80", "93372a", "d9cfb8", "3b2a3f", "567a54", "c65b2e", "eee9dd", "1d1d24")

    def books(self, x0, x1, y, z, room, k=0):
        r, x = self.r, x0
        while x < x1 - 0.03:
            w, h = r.uniform(0.014, 0.045), min(room - 0.06, r.uniform(0.17, 0.29))
            m = mat(r.choice(self.PRINT), 0.55)
            if r.random() < 0.05:
                x += r.uniform(0.03, 0.14)
                continue
            if k:
                self.box(m, y - k * 0.05, x + w / 2, z, 0.19, w * 0.94, h)
            else:
                self.box(m, x + w / 2, y + 0.09, z, w * 0.94, 0.19, h, tilt=(r.choice((0, 0, 0, 0, 0.10)), "Y"))
            x += w

    def folded(self, x0, x1, y, z, room, k=0):
        r, step = self.r, 0.36
        for i in range(int((x1 - x0) / step)):
            x, h, c = x0 + (i + 0.5) * step, 0.0, r.choice(("e9e4d8", "2b2f3a", "8f8a80", "5b2a2d", "c9b79a", "3d4a3b", "9aa7b0", "1f1f21", "7a5a3c"))
            for _ in range(r.randint(2, 5)):
                if h > room - 0.12:
                    break
                p = (y, x) if k else (x, y + 0.12)
                self.box(mat(c, 0.95, kind="cloth", bump=0.3), p[0], p[1], z + h, 0.28 if not k else 0.24, 0.24 if not k else 0.28, 0.055, soft=0.35)
                h += 0.05

    BOTTLE = ((0.036, 0), (0.038, 0.012), (0.038, 0.185), (0.030, 0.215), (0.0145, 0.245), (0.0140, 0.295), (0.0165, 0.297), (0.0165, 0.31))

    def bottle(self, x, y, z, s=1.0, c=None):
        r = self.r
        c = c or r.choice(("10180f", "10180f", "2a0d10", "1c2414", "5a5a2a", "3a2410"))
        self.turned(mat(c, 0.12, clear=0.0), self.BOTTLE, x, y, z, s, 12)
        self.turned(mat(r.choice(("ece6d6", "e4d9b8", "d9d4cc", "1d1d1f", "ddd2a8")), 0.7), ((0.0392, 0.06), (0.0392, 0.15)), x, y, z, s, 12)
        self.turned(mat(r.choice(("5c1a1f", "141414", "a8843a", "2b3b2c")), 0.35, 0.4), ((0.0175, 0.255), (0.0175, 0.312), (0.004, 0.314)), x, y, z, s, 10)

    def bottles(self, x0, x1, y, z, room, k=0):
        for i in range(int((x1 - x0) / 0.095)):
            if self.r.random() < 0.93:
                q = x0 + (i + 0.5) * 0.095
                self.bottle(*((y, q) if k else (q, y + 0.08)), z, self.r.uniform(0.95, 1.05))

    SHOE_RINGS = ((0.0, 0.030, 0.045, 0.0), (0.035, 0.038, 0.085, 0.0), (0.08, 0.036, 0.092, 0.004), (0.12, 0.034, 0.080, 0.006), (0.17, 0.040, 0.055, 0.004), (0.22, 0.043, 0.042, 0.0), (0.255, 0.036, 0.034, 0.0), (0.28, 0.016, 0.022, 0.0))

    def shoe(self, x, y, z, turn, c, heel=0.0, boot=0.0):
        """One shoe on its sole, its toe along +x before the turn."""
        rr = Matrix.Rotation(turn, 3, "Z")

        def build():
            v, f, n = [], [], 12
            for a, half, high, up in self.SHOE_RINGS:
                lift = heel * max(0.0, 1 - a / 0.17) ** 0.8 + up
                for j in range(n):
                    q = math.tau * j / n
                    v.append((a, half * math.cos(q), lift + max(0.0, high * (0.5 + 0.5 * math.sin(q)))))
            m = len(self.SHOE_RINGS)
            f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m - 1) for j in range(n)]
            return v, [*f, tuple(range(n))[::-1], tuple(range((m - 1) * n, m * n))], True
        m = mat(c, 0.28)
        self.put(self.mesh(("shoe", heel), build), m, (x, y, z), turn)
        if heel:
            p = rr @ Vector((0.022, 0, 0))
            self.turned(m, ((0.006, 0), (0.008, heel * 0.5), (0.022, heel)), x + p.x, y + p.y, z, 1, 8)
        if boot:
            p = rr @ Vector((0.045, 0, 0))
            self.turned(m, ((0.040, 0.05), (0.038, 0.12), (0.050, boot * 0.7), (0.054, boot)), x + p.x, y + p.y, z + heel, 1, 12)

    def pair(self, x, y, z, turn=None):
        r = self.r
        c, heel, boot = r.choice(("16130f", "3a2114", "6b3c1c", "1d2230", "7c1a1e", "d8d0c0", "0f0f10", "9a7a55")), r.choice((0, 0, 0.02, 0.07)), r.choice((0, 0, 0, 0.24, 0.36))
        t = -math.pi / 2 + r.uniform(-0.5, 0.5) if turn is None else turn
        for s in (-0.055, 0.055):
            self.shoe(x + s * math.sin(t) * -1, y + s * math.cos(t), z, t, c, heel, boot)

    def garment(self, x, y, z, turn, c, long=0.75, wide=0.42):
        """A coat, a shirt or a dress on its hanger: shoulders, a body with folds, sleeves."""
        seed = self.r.randint(0, 5)

        def build():
            v, f, m, n = [], [], 9, 22
            for i in range(m):
                t = i / (m - 1)
                half = wide / 2 * (0.42 + 0.58 * min(1, t * 6)) * (1 + 0.10 * t)
                for j in range(n):
                    q = math.tau * j / n
                    fold = 0.010 * t * math.sin(5 * q + seed) + 0.006 * math.sin(9 * q + 2 * seed)
                    v.append((half * math.copysign(abs(math.cos(q)) ** 0.7, math.cos(q)), (0.045 + fold + 0.018 * t) * math.sin(q), -long * t - 0.09 * (abs(math.cos(q)) if i == 0 else 0)))
            f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m - 1) for j in range(n)]
            return v, [*f, tuple(range(n))], True
        cloth = mat(c, 0.92, kind="cloth", bump=0.25, scale=0.8)
        self.put(self.mesh(("garment", long, wide, seed), build), cloth, (x, y, z), turn)
        rr = Matrix.Rotation(turn, 3, "Z")
        for s in (-1, 1):
            p = rr @ Vector((s * wide * 0.47, 0, -0.10))
            self.turned(cloth, ((0.040, -0.52), (0.048, -0.3), (0.058, -0.02), (0.02, 0.03)), x + p.x, y + p.y, z + p.z, (0.9, 0.9, 1), 10, (s * -0.10, "Y"), turn)
        self.tube(mat("c8c8c8", 0.3, 0.9), ((0, 0, -0.04), (0, 0, 0.02), (0.02, 0, 0.05), (0, 0, 0.075)), 0.003, 5, at=(x, y, z), turn=turn)

    def rack(self, x0, x1, y, z=1.55, colours=("20242e", "8b8378", "5a2426", "ded8ca", "33443a", "b59a72", "6d7d8a", "151517")):
        """A rail on two legs with clothes hung side on."""
        m = mat("2a2a2c", 0.35, 0.8)
        self.tube(m, ((x0, y, z), (x1, y, z)), 0.013)
        for x in (x0, x1):
            self.tube(m, ((x, y, 0), (x, y, z)), 0.013)
            self.tube(m, ((x, y - 0.24, 0.015), (x, y + 0.24, 0.015)), 0.013)
        x = x0 + 0.08
        while x < x1 - 0.06:
            self.garment(x, y, z - 0.075, math.pi / 2 + self.r.uniform(-0.22, 0.22), self.r.choice(colours), self.r.choice((0.62, 0.72, 0.95)))
            x += self.r.uniform(0.055, 0.10)

    def loaf(self, x, y, z, long=0.24, c="a8652c", turn=0.0):
        self.box(mat(c, 0.75, kind="cloth", other="d9a765", scale=0.18, bump=0.4), x, y, z, long, 0.105, 0.085, turn, soft=0.62)
        for i in (-1, 0, 1):
            p = Matrix.Rotation(turn, 3, "Z") @ Vector((i * long * 0.24, 0, 0))
            self.box(mat("e3c08c", 0.9), x + p.x, y + p.y, z + 0.074, 0.014, 0.075, 0.013, turn + 0.5, soft=0.7)

    def croissant(self, x, y, z, turn):
        for i in range(-3, 4):
            a = i * 0.32
            p = Matrix.Rotation(turn, 3, "Z") @ Vector((0.055 * math.sin(a), 0.055 * (1 - math.cos(a)), 0))
            s = 0.055 - 0.010 * abs(i)
            self.ball(mat("b5702f", 0.5, kind="cloth", other="7d4316", scale=0.2), x + p.x, y + p.y, z + s * 0.42, s)

    def chair(self, x, y, turn, c="2a1a10"):
        m = mat(c, 0.35)
        self.turned(m, ((0.205, 0.445), (0.215, 0.455), (0.215, 0.475), (0.19, 0.480)), x, y, 0, 1, 24)
        for a in (0.6, -0.6):
            self.tube(m, ((0.17 * math.cos(a), 0.17 * math.sin(a), 0.45), (0.21 * math.cos(a), 0.21 * math.sin(a), 0)), 0.014, at=(x, y, 0), turn=turn)
        hoop = [(-0.17, -0.155, 0.0), (-0.175, -0.165, 0.45)] + [(-0.20 - 0.05 * math.sin(t), -0.165 * math.cos(t), 0.60 + 0.30 * math.sin(t)) for t in np.linspace(0.0, math.pi, 13)] + [(-0.175, 0.165, 0.45), (-0.17, 0.155, 0.0)]
        self.tube(m, hoop, 0.014, at=(x, y, 0), turn=turn)
        self.tube(m, [(-0.18 - 0.045 * math.sin(t), -0.10 * math.cos(t), 0.46 + 0.32 * math.sin(t)) for t in np.linspace(0.0, math.pi, 11)], 0.010, at=(x, y, 0), turn=turn)

    def table(self, x, y, r=0.32, top="e4dfd6", cups=True, lamp=False):
        self.turned(mat("1c1c1d", 0.4, 0.7), ((0.20, 0), (0.20, 0.012), (0.05, 0.03), (0.026, 0.06), (0.026, 0.70), (0.09, 0.715)), x, y, 0)
        self.turned(mat(top, 0.18, kind="marble", other="a7a29a"), ((r - 0.01, 0.715), (r, 0.72), (r, 0.738), (r - 0.01, 0.742)), x, y, 0, 1, 32)
        if cups:
            for a in (0.5, 3.4):
                self.cup(x + 0.15 * math.cos(a), y + 0.15 * math.sin(a), 0.742)
            self.box(mat("f2efe8", 0.8), x - 0.02, y + 0.03, 0.742, 0.055, 0.055, 0.085)

    def cup(self, x, y, z):
        w = mat("f4f1ea", 0.15)
        self.turned(w, ((0.03, 0), (0.066, 0.008), (0.068, 0.012), (0.03, 0.010)), x, y, z)
        self.turned(w, ((0.020, 0.010), (0.036, 0.03), (0.042, 0.065), (0.039, 0.065), (0.034, 0.055)), x, y, z)
        self.turned(mat("2a1509", 0.1), ((0.038, 0.057), (0.001, 0.0575)), x, y, z)

    def pendant(self, x, y, z, c="1d2a26", r=0.17, watts=9):
        self.tube(mat("111111", 0.5), ((x, y, z + 0.18), (x, y, H)), 0.004, 5)
        self.turned(mat(c, 0.3, 0.3), ((0.03, 0.20), (0.035, 0.16), (r * 0.7, 0.09), (r, 0.0), (r - 0.006, 0.0), (r * 0.66, 0.085)), x, y, z)
        self.ball(mat("ffe2b4", glow=30.0), x, y, z + 0.055, 0.075)
        self.lamp(x, y, z - 0.01, watts, 0.10, (1.0, 0.74, 0.46), "POINT")

    def vase(self, x, y, z, s, c):
        r = self.r
        k = r.choice((((0.05, 0), (0.09, 0.05), (0.105, 0.12), (0.07, 0.21), (0.035, 0.26), (0.05, 0.30), (0.043, 0.30)),
                      ((0.06, 0), (0.062, 0.02), (0.085, 0.16), (0.075, 0.22), (0.070, 0.22)),
                      ((0.04, 0), (0.09, 0.03), (0.13, 0.08), (0.135, 0.10), (0.125, 0.10), (0.08, 0.04)),
                      ((0.045, 0), (0.05, 0.02), (0.05, 0.30), (0.036, 0.34), (0.03, 0.34))))
        self.turned(mat(c, r.choice((0.15, 0.6))), k, x, y, z, s)

    def bunch(self, x, y, z, s, bloom, n=16, high=0.42):
        """Flowers in a bucket: stems, leaves and heads."""
        r = self.r
        self.turned(mat(r.choice(("4a4e50", "7d8488", "2c2f31", "a9aba6")), 0.45, 0.6), ((0.075, 0), (0.10, 0.24), (0.105, 0.245), (0.095, 0.245)), x, y, z, s)
        for _ in range(n):
            a, q = r.random() * math.tau, r.random() ** 0.6
            p = (x + s * 0.17 * q * math.cos(a), y + s * 0.17 * q * math.sin(a), z + s * (0.24 + high * (1 - 0.35 * q * q) * r.uniform(0.75, 1.0)))
            self.tube(mat("3c5a2a", 0.6), ((x + 0.3 * (p[0] - x), y + 0.3 * (p[1] - y), z + 0.2 * s), p), 0.004, 4)
            self.ball(mat(r.choice(bloom), 0.7), *p, s * r.uniform(0.050, 0.085), 0.45, r.randint(0, 5))
            for _ in range(2):
                self.leaf(p[0] + r.uniform(-0.05, 0.05), p[1] + r.uniform(-0.05, 0.05), p[2] - s * r.uniform(0.06, 0.20), s * r.uniform(0.10, 0.17))

    def leaf(self, x, y, z, s, c=None):
        r = self.r

        def build():
            v, f = [], []
            for i in range(6):
                t = i / 5
                w = 0.22 * math.sin(math.pi * min(1, t * 1.05)) + 0.01
                v += [(t, -w, 0.25 * t - 0.45 * t * t), (t, 0, 0.25 * t - 0.45 * t * t - 0.03), (t, w, 0.25 * t - 0.45 * t * t)]
            for i in range(5):
                f += [(3 * i, 3 * i + 1, 3 * i + 4, 3 * i + 3), (3 * i + 1, 3 * i + 2, 3 * i + 5, 3 * i + 4)]
            return v, f, True
        self.put(self.mesh("leaf", build), mat(c or r.choice(("2f5224", "3f6b2c", "24421d", "557f38")), 0.5), (x, y, z), r.random() * 6.3, s, (r.uniform(-1.1, 0.2), "Y"))

    def plant(self, x, y, z, s, n=26, pot="b06a48"):
        r = self.r
        self.turned(mat(pot, 0.8), ((0.09, 0), (0.12, 0.2), (0.13, 0.205), (0.13, 0.235), (0.115, 0.235), (0.11, 0.19)), x, y, z, s)
        for _ in range(n):
            a, h = r.random() * 6.3, r.uniform(0.25, 0.75) * s
            p = (x + 0.10 * s * math.cos(a), y + 0.10 * s * math.sin(a), z + h)
            self.tube(mat("3c5a2a", 0.6), ((x, y, z + 0.18 * s), p), 0.004, 4)
            self.leaf(*p, s * r.uniform(0.18, 0.32))

    def picture(self, x, y, z, w, h, turn=0.0, frame="2a1d12", side=0, lean=0.0):
        """A framed picture facing the street (or, side=±1, out of a side wall): fields and strokes of colour."""
        r = self.r
        m = bpy.data.materials.new("art")
        m.use_nodes = True
        nt = m.node_tree
        t, ramp, mp, xyz = (nt.nodes.new(k) for k in ("ShaderNodeTexNoise", "ShaderNodeValToRGB", "ShaderNodeMapping", "ShaderNodeTexCoord"))
        nt.links.new(xyz.outputs["Object"], mp.inputs[0])
        mp.inputs["Location"].default_value, mp.inputs["Scale"].default_value = (r.random() * 9, r.random() * 9, r.random() * 9), (r.uniform(1, 3), 1, r.uniform(1, 5))
        nt.links.new(mp.outputs[0], t.inputs[0])
        t.inputs["Scale"].default_value, t.inputs["Detail"].default_value, t.inputs["Distortion"].default_value = r.uniform(1.0, 2.5), 5, r.uniform(0, 2)
        nt.links.new(t.outputs[0], ramp.inputs[0])
        e = ramp.color_ramp.elements
        tones = r.sample(("d9cba8", "274b63", "a3452c", "e6dfd0", "43602f", "caa24a", "1f2126", "7f9bab", "6b3a52"), 4)
        e[0].position, e[0].color, e[1].position, e[1].color = 0.30, (*lin(tones[0]), 1), 0.72, (*lin(tones[1]), 1)
        for p, c in ((0.45, tones[2]), (0.56, tones[3])):
            e.new(p).color = (*lin(c), 1)
        nt.links.new(ramp.outputs[0], nt.nodes["Principled BSDF"].inputs["Base Color"])
        turn = turn + side * math.pi / 2
        self.box(mat(frame, 0.4), x, y, z, w + 0.07, 0.035, h + 0.07, turn, tilt=(lean, "X"))
        f = Matrix.Rotation(turn, 3, "Z") @ Vector((0, -0.022, 0))
        self.box(m, x + f.x, y + f.y, z + 0.035, w, 0.012, h, turn, tilt=(lean, "X"))

    # ---- people ----
    def person(self, who, x, y, turn, top, bottom, hair="2a1c12", plain=None, arms=0.0, reach=None):
        """One of the map's own figures, arms let down; plain: a colour for a shop-window dummy's skin."""
        head, blob, img = FOLK
        row = next(p for p in head["people"] if p["name"] == who)
        at, nv, ni = row["lods"][0]
        cols = np.frombuffer(blob, "<i2", nv * 8, at).reshape(8, nv)
        idx = np.cumsum(np.frombuffer(blob, "<i2", ni, at + nv * 16).astype(np.int32)).reshape(-1, 3) & 0xFFFF
        pos = cols[:3].T / head["unit"]
        uv = np.stack([cols[4].astype(np.uint16), cols[5].astype(np.uint16)], 1) / 65535.0
        q = cols[6].astype(np.uint16).astype(int)
        b0, b1, kind, share = q & 31, (q >> 5) & 31, (q >> 10) & 7, cols[7].astype(float) / 255
        joints, names = np.array(row["joints"]).reshape(-1, 3), [b[0] for b in head["bones"]]
        parent = [b[1] for b in head["bones"]]
        # figures are kept with their arms away from the body: turn them down at the shoulder, and a forearm forward if asked
        world = [None] * len(names)
        for i, (nm, p) in enumerate(zip(names, parent, strict=True)):
            m = Matrix()
            side = 1 if nm.endswith(".L") else -1
            if nm.startswith("arm."):
                m = Matrix.Rotation(-side * (0.62 - arms), 4, "Z")
            if nm.startswith("fore.") and reach and nm[-1] in reach:
                m = Matrix.Rotation(-1.2, 4, "X")
            j = Matrix.Translation(joints[i])
            local = j @ m @ j.inverted()
            world[i] = (world[p] @ local) if p >= 0 else local
        ms = np.array([np.array(m) for m in world])
        ph = np.c_[pos, np.ones(nv)]
        a, b = np.einsum("nij,nj->ni", ms[b0], ph), np.einsum("nij,nj->ni", ms[np.minimum(b1, len(ms) - 1)], ph)
        pos = (a * share[:, None] + b * (1 - share[:, None]))[:, :3]
        keep = np.ones(len(idx), bool)
        if plain:
            keep = kind[idx[:, 0]] != HAIR
        me = bpy.data.meshes.new(who)
        me.from_pydata([(p[0], -p[2], p[1]) for p in pos], [], idx[keep].tolist())
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        me.uv_layers.new(name="uv").data.foreach_set("uv", uv[idx[keep]].astype(np.float32).ravel())
        table = np.ones((8, 4), np.float32) * 0.5
        for k, c in ((TOP, top), (KNIT, top), (BOTTOM, bottom), (HAIR, hair)):
            table[k, :3] = lin(c)
        col = me.color_attributes.new("t", "FLOAT_COLOR", "CORNER")
        col.data.foreach_set("color", table[kind[idx[keep]]].ravel())
        for m in FOLK_MATS(img, plain):
            me.materials.append(m)
        me.polygons.foreach_set("material_index", [int(kind[t[0]] == SKIN) if plain else 0 for t in idx[keep]])
        self.put(me, None, (x, y, 0), turn)


FOLK = None


def folk(models):
    global FOLK
    raw = dense.read(models / "people-winter.bin.gz")
    n = struct.unpack_from("<I", raw)[0]
    FOLK = json.loads(raw[4:4 + n]), raw[4 + n:], bpy.data.images.load(str((models / "people-winter.webp").resolve()))


def FOLK_MATS(img, plain):
    if ("folk", plain) in MATS:
        return MATS["folk", plain]
    m = bpy.data.materials.new("folk")
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = 0.8
    t, a, mul, two = nt.nodes.new("ShaderNodeTexImage"), nt.nodes.new("ShaderNodeVertexColor"), nt.nodes.new("ShaderNodeVectorMath"), nt.nodes.new("ShaderNodeVectorMath")
    t.image, a.layer_name, mul.operation, two.operation, two.inputs["Scale"].default_value = img, "t", "MULTIPLY", "SCALE", 2.0
    nt.links.new(t.outputs[0], mul.inputs[0])
    nt.links.new(a.outputs[0], mul.inputs[1])
    nt.links.new(mul.outputs[0], two.inputs[0])
    nt.links.new(two.outputs[0], b.inputs["Base Color"])
    nt.links.new(t.outputs[1], b.inputs["Alpha"])
    MATS["folk", plain] = [m] + ([mat(plain, 0.35)] if plain else [])
    return MATS["folk", plain]


# ---------- the ten rooms ----------
def cafe(s):
    oak, dark = mat("8a5c34", 0.45, kind="wood", other="5a3719"), mat("3a2416", 0.4, kind="wood", other="24150c")
    s.shell(mat("cdbb9c", 0.9), mat("6d4a2c", 0.4, kind="boards", other="54371f"), "e6dccb", mat("33473f", 0.7))
    s.box(oak, W / 2, D - 1.15, 0, W - 0.5, 0.55, 1.05)
    s.box(mat("d9d4ca", 0.2, kind="marble", other="99938a"), W / 2, D - 1.17, 1.05, W - 0.4, 0.66, 0.045)
    s.shelves(dark, 0.35, W - 0.35, D - 0.33, 1.25, 3, 0.42, 0.28, s.bottles)
    s.box(mat("b9bcbd", 0.22, 0.95), W * 0.68, D - 1.05, 1.095, 0.72, 0.42, 0.42, soft=0.18)        # the machine
    for i in range(3):
        s.turned(mat("1a1a1a", 0.4), ((0.03, 0), (0.03, 0.06)), W * 0.60 + 0.2 * i, D - 1.28, 1.2)
    for i in range(7):
        s.cup(W * 0.22 + 0.09 * i, D - 1.05 + 0.05 * (i % 2), 1.095)
    s.picture(0.03, 2.4, 1.35, 0.9, 0.62, side=1)
    s.picture(W - 0.03, 2.9, 1.3, 0.7, 0.9, side=-1)
    s.layer = MIDDLE
    s.table(0.85, 2.3)
    s.chair(0.38, 2.35, 0.2)
    s.chair(1.36, 2.45, math.pi - 0.3)
    s.table(2.55, 2.5)
    s.chair(3.02, 2.45, math.pi + 0.2)
    s.person("m3", 1.85, 2.55, math.pi - 0.4, "39424d", "2a2c33", "b9b4ac")
    s.person("f2", 2.35, 2.75, 0.5, "7a3b34", "23252c", reach="R")
    for x in (0.85, W / 2, 2.55):
        s.pendant(x, 2.3, 2.15)
    s.layer = WINDOW
    s.table(0.82, 0.55)
    s.chair(0.34, 0.60, 0.0)
    s.chair(1.32, 0.58, math.pi)
    s.table(2.52, 0.58)
    s.chair(2.03, 0.55, 0.1)
    s.chair(3.02, 0.60, math.pi - 0.1)
    s.plant(W / 2 - 0.02, 0.42, 0, 1.15, 22, "e6e0d3")


def bakery(s):
    pine, white = mat("c79a62", 0.6, kind="wood", other="a97a45"), mat("eae5da", 0.25, kind="tile", other="dfd9cc", scale=0.5)
    s.shell(mat("efe7d8", 0.9), mat("9a938a", 0.35, kind="tile", other="7f7870"), "f2ede3", white)

    def bread(x0, x1, y, z, room, k=0):
        for i in range(int((x1 - x0) / 0.27)):
            q = x0 + 0.14 + i * 0.27
            if s.r.random() < 0.9:
                p = (y, q) if k else (q, y + 0.12)
                s.loaf(*p, z, s.r.uniform(0.21, 0.26), s.r.choice(("a8652c", "8a4c1e", "bd7c3c")), (math.pi / 2 if k else 0) + s.r.uniform(-0.15, 0.15))
    s.shelves(pine, 0.3, W - 0.3, D - 0.40, 0.95, 4, 0.40, 0.36, bread)
    s.side_shelves(pine, True, 2.6, 4.2, 0.9, 3, 0.42, 0.3, bread)
    s.box(mat("20302b", 0.8), W / 2, D - 0.05, 2.72, 1.7, 0.03, 0.55)
    for i in range(4):
        s.box(mat("e8e4d8", 0.9), W / 2 - 0.4, D - 0.075, 2.80 + 0.10 * i, 0.6, 0.01, 0.018)
        s.box(mat("e8e4d8", 0.9), W / 2 + 0.6, D - 0.075, 2.80 + 0.10 * i, 0.14, 0.01, 0.018)
    s.person("f3", W * 0.62, D - 0.85, 0.0, "ece7dc", "d8d2c5", "9a9186")
    s.layer = MIDDLE
    s.box(mat("e6dcc8", 0.5), W / 2, 2.55, 0, 2.7, 0.62, 0.86)
    s.box(pine, W / 2, 2.50, 0.86, 2.8, 0.74, 0.04)
    for z in (0.92, 1.13):
        s.box(mat("dfe6e6", 0.08, clear=0.0), W / 2, 2.62, z, 2.6, 0.40, 0.012)
        for i in range(13):
            x = 0.48 + 0.20 * i
            (s.croissant if s.r.random() < 0.6 else lambda a, b, c, t: s.ball(mat("d9a765", 0.6), a, b, c + 0.03, 0.085))(x, 2.45 + 0.05 * (i % 2), z + 0.014, s.r.uniform(-0.6, 0.6))
    s.person("m1", 0.62, 2.1, math.pi + 0.3, "4a5a68", "1f2530", reach="R")
    for x in (0.9, 2.5):
        s.pendant(x, 2.5, 2.05, "c9a24a", 0.14)
    s.layer = WINDOW
    for i, (y, z) in enumerate(((0.36, 0.62), (0.58, 0.92), (0.80, 1.22))):
        s.box(pine, W / 2, y, z - 0.035, 3.0, 0.27, 0.035)
        for j in range(10):
            x = 0.36 + j * 0.298
            if i == 0:
                s.croissant(x, y - 0.02, z, s.r.uniform(-0.5, 0.5))
            elif s.r.random() < 0.92:
                s.loaf(x, y, z, s.r.uniform(0.21, 0.27), s.r.choice(("a8652c", "8a4c1e", "bd7c3c")), s.r.uniform(-0.3, 0.3))
    for x in (0.22, W - 0.22):
        s.box(pine, x, 0.6, 0, 0.04, 0.72, 1.24)
    s.box(mat("ded3bd", 0.8), W / 2, 0.95, 0, 3.0, 0.03, 0.9)


def boutique(s):
    white, oak = mat("efece5", 0.7), mat("b79468", 0.5, kind="wood", other="96744a")
    s.shell(mat("e9e5dc", 0.9), mat("a98a64", 0.35, kind="boards", other="8f7250"), "f5f2ec", mat("cfc3b2", 0.9))
    s.shelves(oak, 0.25, 1.45, D - 0.42, 0.45, 5, 0.42, 0.38, s.folded, white)
    s.shelves(oak, W - 1.45, W - 0.25, D - 0.42, 0.45, 5, 0.42, 0.38, s.folded, white)
    s.box(mat("8d8a84", 0.1, 0.9), W / 2, D - 0.03, 0.4, 0.62, 0.02, 2.0)
    s.side_shelves(oak, False, 2.4, 4.4, 0.5, 4, 0.42, 0.3, s.folded)
    s.tube(mat("2a2a2c", 0.35, 0.8), ((0.30, 2.2, 1.75), (0.30, 4.4, 1.75)), 0.013)
    y = 2.25
    while y < 4.35:
        s.garment(0.30, y, 1.67, s.r.uniform(-0.2, 0.2), s.r.choice(("20242e", "8b8378", "5a2426", "ded8ca", "33443a", "b59a72")), s.r.choice((0.7, 0.95)))
        y += s.r.uniform(0.07, 0.12)
    s.layer = MIDDLE
    s.rack(0.55, 1.65, 2.35)
    s.box(white, 2.55, 2.45, 0, 0.95, 0.6, 0.72)
    s.folded(2.12, 3.0, 2.28, 0.72, 0.4)
    s.person("f1", 1.95, 2.75, 0.5, "8c2f36", "20242c", "3a2414", reach="L")
    s.layer = WINDOW
    s.box(white, W / 2, 0.52, 0, 3.2, 0.95, 0.30)
    dummies = (("f4", 0.72, "6e2430", "1e2026", 0.25), ("f2", 1.72, "d9cdb6", "3a3f48", -0.1), ("m2", 2.70, "39485a", "2b2622", -0.35))
    for who, x, a, b, t in dummies:
        s.person(who, x, 0.55, t, a, b, plain="e9e4da", arms=0.05)
        bpy.context.collection.objects[-1].location.z = 0.30
    s.box(mat("7a4a2a", 0.4), 2.18, 0.36, 0.30, 0.28, 0.13, 0.22, 0.2, soft=0.3)
    s.tube(mat("7a4a2a", 0.4), [(2.18 + 0.07 * math.cos(t), 0.36, 0.51 + 0.10 * math.sin(t)) for t in np.linspace(0, math.pi, 9)], 0.007, 6)


def shoes(s):
    dark, wall = mat("4a3222", 0.4, kind="wood", other="33210f"), mat("d8d0c2", 0.9)
    s.shell(wall, mat("5f564d", 0.95, kind="cloth", scale=0.6), "f0ece4", mat("7c8a86", 0.9))

    def stock(x0, x1, y, z, room, k=0):
        for i in range(int((x1 - x0) / 0.27)):
            if s.r.random() < 0.9:
                q = x0 + 0.14 + 0.27 * i
                s.pair(*((y, q) if k else (q, y + 0.20)), z, (0.0 if k > 0 else math.pi) if k else None)
    s.shelves(dark, 0.3, W - 0.3, D - 0.42, 0.45, 5, 0.42, 0.38, stock, mat("efe9dc", 0.8))
    s.side_shelves(dark, True, 1.8, 4.4, 0.6, 4, 0.42, 0.3, stock)
    s.side_shelves(dark, False, 1.8, 4.4, 0.6, 4, 0.42, 0.3, stock)
    s.layer = MIDDLE
    s.box(mat("7a3b2c", 0.7, kind="cloth"), W / 2, 2.4, 0.30, 1.5, 0.5, 0.17, soft=0.25)
    for x in (W / 2 - 0.62, W / 2 + 0.62):
        s.box(dark, x, 2.4, 0, 0.05, 0.4, 0.30)
    s.person("f2", 0.75, 2.7, 0.7, "54616b", "2a2a30", "6b4a2c")
    s.person("m4", 2.75, 2.5, -0.6, "2f3a33", "39414d", "20160e")
    for x in (1.1, 1.6, 2.1):
        s.pair(x, 2.15, 0)
    s.layer = WINDOW
    cloth = mat("ece6da", 0.8)
    r = s.r
    for i in range(9):
        x, h = 0.30 + 0.35 * i, (0.45, 0.78, 0.58, 0.95, 0.50, 0.85, 0.62, 1.00, 0.52)[i]
        s.box(cloth, x, 0.42 + 0.26 * (i % 2), 0, 0.31, 0.31, h)
        s.pair(x, 0.42 + 0.26 * (i % 2) + 0.10, h, -math.pi / 2 + r.uniform(-0.35, 0.35))
    for x in (0.62, 1.7, 2.78):
        s.tube(mat("c9c4b8", 0.3, 0.8), ((x, 0.86, 0), (x, 0.86, 1.42)), 0.010)
        s.box(cloth, x, 0.80, 1.42, 0.62, 0.24, 0.02)
        s.pair(x - 0.15, 0.90, 1.44)
        s.box(mat(r.choice(("7a4a2a", "7c1a1e", "1c1c1f")), 0.35), x + 0.16, 0.80, 1.44, 0.24, 0.11, 0.18, r.uniform(-0.3, 0.3), soft=0.3)


def books(s):
    oak = mat("6b4526", 0.5, kind="wood", other="4c2f18")
    s.shell(mat("d9cfb9", 0.9), mat("7a5433", 0.4, kind="boards", other="5d3e24"), "ece5d6")
    s.shelves(oak, 0.1, W - 0.1, D - 0.32, 0.25, 8, 0.36, 0.30, s.books)
    s.side_shelves(oak, True, 1.3, D - 0.35, 0.25, 7, 0.36, 0.28, s.books)
    s.side_shelves(oak, False, 1.3, D - 0.35, 0.25, 7, 0.36, 0.28, s.books)
    s.layer = MIDDLE
    s.box(oak, W / 2, 2.4, 0.70, 1.9, 0.85, 0.05)
    for x in (-0.86, 0.86):
        for y in (-0.36, 0.36):
            s.box(oak, W / 2 + x, 2.4 + y, 0, 0.06, 0.06, 0.70)
    for i in range(8):
        for j in range(3):
            h = 0.0
            c = s.r.choice(s.PRINT)
            for _ in range(s.r.randint(2, 7)):
                s.box(mat(c, 0.5), 0.88 + 0.235 * i, 2.13 + 0.26 * j, 0.75 + h, 0.155, 0.215, 0.024, s.r.uniform(-0.05, 0.05))
                h += 0.026
    s.person("m2", 0.60, 2.75, 0.9, "4d5648", "2c2f38", "4a3828", reach="LR")
    s.person("f4", 2.95, 2.35, -1.3, "8f6b3a", "242a38", "5a3a1e", reach="LR")
    s.pendant(W / 2, 2.4, 2.1, "274034", 0.2, 11)
    s.layer = WINDOW
    cloth = mat("57302a", 0.95, kind="cloth")
    for i, (y, z) in enumerate(((0.28, 0.55), (0.50, 0.78), (0.72, 1.03))):
        s.box(cloth, W / 2, y + 0.08, 0, 3.1, 0.26, z)
        x = 0.30
        while x < W - 0.3:
            w, h = s.r.uniform(0.13, 0.19), s.r.uniform(0.19, 0.27)
            m = mat(s.r.choice(s.PRINT), 0.45)
            s.box(m, x + w / 2, y + 0.05, z, w, 0.025, h, tilt=(-0.22, "X"))
            s.box(mat(s.r.choice(("ece6d6", "caa24a", "1d1d22", "b5452f")), 0.5), x + w / 2, y + 0.032, z + h * 0.55, w * 0.7, 0.012, h * 0.16, tilt=(-0.22, "X"))
            s.box(mat(s.r.choice(("ece6d6", "caa24a", "2d4a5c")), 0.5), x + w / 2, y + 0.030, z + h * 0.18, w * 0.5, 0.012, h * 0.10, tilt=(-0.22, "X"))
            x += w + s.r.uniform(0.03, 0.10)


def gifts(s):
    pine = mat("cbb08a", 0.55, kind="wood", other="b3946b")
    tones = ("e8e2d4", "3f6a74", "c4683f", "d9b04c", "88a08a", "222a30", "b7c3c4", "8f3b30", "efe8da", "5d6f94")
    s.shell(mat("e2ddd0", 0.9), mat("b9b1a5", 0.4, kind="tile", other="a79f93", scale=1.6), "f3efe7", mat("9fb0a6", 0.9))

    def ware(x0, x1, y, z, room, k=0):
        x = x0 + 0.12
        while x < x1 - 0.1:
            p, sc = ((y, x) if k else (x, y + 0.14)), s.r.uniform(0.6, 1.0)
            s.vase(*p, z, sc, s.r.choice(tones))
            x += s.r.uniform(0.18, 0.30)
    s.shelves(pine, 0.25, W - 0.25, D - 0.36, 0.45, 5, 0.43, 0.33, ware)
    s.side_shelves(pine, False, 2.0, 4.6, 0.5, 4, 0.45, 0.3, ware)
    s.picture(0.03, 2.4, 1.2, 0.6, 0.8, side=1, frame="d9d2c2")
    s.picture(0.03, 3.3, 1.3, 0.7, 0.55, side=1, frame="d9d2c2")
    s.layer = MIDDLE
    s.box(pine, 1.05, 2.35, 0.72, 1.3, 0.8, 0.045)
    for x in (0.47, 1.63):
        s.box(pine, x, 2.35, 0, 0.05, 0.7, 0.72)
    for i in range(6):
        s.vase(0.55 + 0.21 * i, 2.2 + 0.25 * (i % 2), 0.765, s.r.uniform(0.7, 1.15), s.r.choice(tones))
    s.turned(mat("efe5cf", 0.9, glow=1.6), ((0.21, 0), (0.15, 0.27)), 2.75, 2.4, 1.32)
    s.turned(mat("8a6a3a", 0.3, 0.8), ((0.14, 0), (0.14, 0.02), (0.012, 0.03), (0.012, 1.34)), 2.75, 2.4, 0)
    s.lamp(2.75, 2.4, 1.45, 14, 0.12, (1.0, 0.76, 0.48), "POINT")
    s.person("f3", 2.1, 2.8, 0.2, "6a7a86", "33363e", "c9c2b6")
    s.layer = WINDOW
    for i, (x, h) in enumerate(((0.45, 0.55), (1.02, 0.85), (1.60, 0.60), (2.20, 1.00), (2.82, 0.70))):
        s.box(mat(("f0ebe0", "c9d3cd")[i % 2], 0.8), x, 0.55, 0, 0.52, 0.52, h)
        for j in range(3):
            s.vase(x - 0.15 + 0.15 * j, 0.45 + 0.14 * (j % 2), h, s.r.uniform(0.7, 1.35), s.r.choice(tones))
    for x in (0.75, 1.9, 2.6):
        s.tube(mat("111111", 0.5), ((x, 0.5, 2.3), (x, 0.5, H)), 0.003, 5)
        s.ball(mat("f7ecd2", 0.9, glow=2.2), x, 0.5, 2.15, 0.34)
    s.plant(3.15, 0.75, 0, 1.0, 20)


def jewels(s):
    green, brass = mat("1f3a33", 0.55), mat("b08a3f", 0.25, 0.95)
    s.shell(mat("294840", 0.7), mat("d5cdbf", 0.2, kind="marble", other="a99f8f"), "efe9dd", green)
    for i in range(3):                                         # lit niches in panelled walls
        x = 0.62 + 1.08 * i
        s.box(mat("f3e9d2", 0.8), x, D - 0.01, 1.1, 0.74, 0.02, 1.15)
        s.box(brass, x, D - 0.02, 1.06, 0.82, 0.03, 0.04)
        s.box(brass, x, D - 0.02, 2.25, 0.82, 0.03, 0.04)
        for z in (1.12, 1.50, 1.88):
            s.box(mat("dfe6e6", 0.1), x, D - 0.10, z, 0.7, 0.16, 0.01)
            for j in range(4):
                s.box(mat("f4f0e6", 0.8), x - 0.25 + 0.165 * j, D - 0.12, z + 0.01, 0.09, 0.09, 0.05, soft=0.3)
                s.turned(brass if (i + j) % 3 else mat("c9ccd0", 0.15, 0.95), ((0.024, 0.0), (0.028, 0.006), (0.024, 0.012)), x - 0.25 + 0.165 * j, D - 0.12, z + 0.062)
        s.lamp(x, D - 0.18, 2.2, 5, 0.3, (1.0, 0.86, 0.66), at=(x, D, 1.3))
    for side, x in ((1, 0.03), (-1, W - 0.03)):
        for y in (1.9, 3.2):
            s.box(brass, x, y, 0.9, 0.02, 1.0, 1.4)
            s.box(green, x + side * 0.012, y, 0.93, 0.02, 0.94, 1.34)
    s.layer = MIDDLE
    s.box(green, W / 2, 2.4, 0, 2.3, 0.55, 0.80)
    s.box(brass, W / 2, 2.4, 0.80, 2.34, 0.58, 0.02)
    s.box(mat("efe7d6", 0.9), W / 2, 2.4, 0.82, 2.2, 0.48, 0.03)
    for i in range(15):
        s.turned(brass if i % 3 else mat("c9ccd0", 0.15, 0.95), ((0.022, 0.0), (0.027, 0.008), (0.022, 0.016)), 0.70 + 0.145 * i, 2.30 + 0.12 * (i % 2), 0.85)
    s.box(mat("cfd8d8", 0.05, clear=0.9), W / 2, 2.4, 1.0, 2.3, 0.55, 0.012)
    s.person("m2", W * 0.66, 2.95, 0.0, "1e222a", "1b1d22", "3c3026")
    s.pendant(0.95, 2.4, 2.0, "b08a3f", 0.13)
    s.pendant(2.45, 2.4, 2.0, "b08a3f", 0.13)
    s.layer = WINDOW
    velvet = mat("16302a", 0.95, kind="cloth")
    s.box(velvet, W / 2, 0.55, 0, 3.15, 0.8, 0.78)
    for i in range(8):
        x, h = 0.38 + 0.378 * i, (0.10, 0.30, 0.16, 0.40, 0.12, 0.34, 0.18, 0.26)[i]
        s.box(mat("ece4d2", 0.9), x, 0.52, 0.78, 0.27, 0.27, h)
        if i % 2:                                              # a bust with a chain
            s.turned(mat("ece4d2", 0.9), ((0.085, 0), (0.105, 0.04), (0.085, 0.12), (0.040, 0.17), (0.038, 0.24), (0.028, 0.26)), x, 0.55, 0.78 + h, (1, 0.6, 1))
            s.tube(brass, [(x + 0.055 * math.sin(t), 0.55 - 0.045 - 0.012 * math.cos(t), 0.78 + h + 0.135 - 0.055 * math.cos(t)) for t in np.linspace(-2.2, 2.2, 15)], 0.005, 5)
        else:                                                  # watches on cushions
            for k in (-0.07, 0.07):
                s.box(mat("4a1e1c", 0.9), x + k, 0.50, 0.78 + h, 0.09, 0.10, 0.06, soft=0.35)
                s.turned(mat("c9ccd0", 0.15, 0.95) if i % 4 else brass, ((0.034, 0), (0.036, 0.008), (0.030, 0.012)), x + k, 0.445, 0.78 + h + 0.038, 1, 18, (1.35, "X"))
                s.turned(mat("f4f0e6", 0.4), ((0.028, 0.0125), (0.001, 0.0127)), x + k, 0.445, 0.78 + h + 0.038, 1, 18, (1.35, "X"))


def wine(s):
    oak = mat("5a3a20", 0.5, kind="wood", other="3d2613")
    s.shell(mat("a5634a", 0.9, kind="brick", other="8a4d38"), mat("8d8478", 0.5, kind="tile", other="756c61", scale=1.3), "e0d6c4", mat("a5634a", 0.9, kind="brick", other="8a4d38"))
    s.shelves(oak, 0.2, W - 0.2, D - 0.34, 0.35, 6, 0.40, 0.31, s.bottles)
    s.side_shelves(oak, True, 1.6, D - 0.4, 0.35, 5, 0.40, 0.28, s.bottles)
    s.side_shelves(oak, False, 1.6, D - 0.4, 0.35, 5, 0.40, 0.28, s.bottles)
    s.layer = MIDDLE
    barrel = ((0.24, 0), (0.29, 0.18), (0.32, 0.45), (0.29, 0.72), (0.24, 0.90), (0.225, 0.90), (0.225, 0.87))
    for x in (0.80, 2.65):
        s.turned(mat("8a5f38", 0.6, kind="wood", other="63421f"), barrel, x, 2.35, 0, 1, 28)
        for z, r in ((0.10, 0.272), (0.27, 0.309), (0.62, 0.309), (0.80, 0.272)):
            s.turned(mat("2e2f31", 0.4, 0.8), ((r, z - 0.02), (r + 0.004, z), (r, z + 0.02)), x, 2.35, 0, 1, 28)
        for i in range(4):
            s.bottle(x - 0.12 + 0.08 * i, 2.35 + 0.05 * (i % 2), 0.88)
    s.person("m3", 1.75, 2.7, 0.3, "5a4a3a", "2b2d33", "b9b4ac", reach="R")
    s.pendant(0.8, 2.35, 1.95, "1c1c1e", 0.18)
    s.pendant(2.65, 2.35, 1.95, "1c1c1e", 0.18)
    s.layer = WINDOW
    crate = mat("b98f5a", 0.7, kind="wood", other="98703f")
    for x, y, z, h in ((0.52, 0.5, 0, 0.42), (0.52, 0.55, 0.42, 0.36), (1.42, 0.5, 0, 0.55), (2.25, 0.55, 0, 0.38), (2.88, 0.5, 0, 0.66)):
        s.box(crate, x, y, z, 0.66, 0.44, h - 0.01)
        for k in range(1, 4):
            s.box(mat("6e4c28", 0.8), x, y - 0.222, z + h * k / 4, 0.66, 0.004, 0.008)
    for x, h, n in ((0.52, 0.78, 5), (1.42, 0.55, 6), (2.25, 0.38, 5), (2.88, 0.66, 5)):
        for i in range(n):
            s.bottle(x - 0.26 + 0.52 * i / (n - 1), 0.46 + 0.10 * (i % 2), h, 1.12)
    for x in (1.86, 1.98, 1.05):
        s.turned(mat("dfe6e8", 0.05, clear=0.7), ((0.034, 0), (0.030, 0.004), (0.004, 0.012), (0.004, 0.09), (0.030, 0.12), (0.040, 0.16), (0.034, 0.21)), x, 0.4, 0.0 if x > 1.5 else 0.0, 1.0)


def florist(s):
    zinc = mat("8a8f90", 0.4, 0.7)
    bloom = (("c22f4a", "e2738a", "f0c9cf"), ("f2ead8", "e9d9a8", "ffffff"), ("d98a1f", "f0b93a", "c4511f"), ("6d4a9a", "9a7cc0", "d9cfe8"), ("b8203a", "8a1428", "d65a6a"))
    s.shell(mat("dfe2d6", 0.9), mat("8f8a80", 0.45, kind="tile", other="7b766c", scale=1.2), "f0eee6", mat("54685a", 0.9))
    for i in range(2):
        s.box(zinc, W / 2, D - 0.45 + 0.2 * i, 0.45 + 0.5 * i, W - 0.4, 0.4, 0.03)
        for j in range(7):
            s.bunch(0.45 + 0.42 * j, D - 0.45 + 0.2 * i, 0.48 + 0.5 * i, 0.95, bloom[(i * 3 + j) % 5], 9)
    for y in (2.2, 3.0, 3.8):
        s.plant(0.28, y, 1.1, 1.0, 18)
        s.box(zinc, 0.2, y, 1.06, 0.36, 0.5, 0.03)
        s.bunch(W - 0.3, y, 0, 1.2, bloom[int(y * 10) % 5], 10)
    s.layer = MIDDLE
    s.box(mat("a07a4e", 0.6, kind="wood", other="7e5c36"), 2.4, 2.45, 0, 1.35, 0.55, 0.92)
    s.bunch(2.1, 2.4, 0.92, 0.9, bloom[1], 12)
    s.bunch(2.75, 2.45, 0.92, 0.85, bloom[0], 12)
    s.person("f1", 1.35, 2.6, 0.2, "46604a", "2c3038", "6a4426", reach="LR")
    s.plant(0.45, 2.3, 0, 1.9, 34, "d9d2c4")
    s.layer = WINDOW
    for i in range(8):
        x, h = 0.28 + 0.40 * i, (0.0, 0.34, 0.05, 0.42, 0.0, 0.30, 0.10, 0.44)[i]
        if h > 0.02:
            s.box(mat("a07a4e", 0.7, kind="wood", other="7e5c36"), x, 0.55, 0, 0.36, 0.36, h + 0.18)
        (s.plant if i in (2, 5) else lambda a, b, c, d: s.bunch(a, b, c, d, bloom[i % 5], 18))(x, 0.50 + 0.10 * (i % 2), h + 0.18 if h > 0.02 else 0.0, 1.15)  # noqa: B023


def gallery(s):
    white = mat("f1eee7", 0.9)
    s.shell(white, mat("8c8a86", 0.25), "f6f4ef")
    s.picture(1.05, D - 0.03, 1.0, 1.15, 0.9, frame="d8d3c8")
    s.picture(2.5, D - 0.03, 0.95, 0.85, 1.1, frame="1d1d1e")
    for side, x in ((1, 0.03), (-1, W - 0.03)):
        for y, w, h in ((1.7, 0.8, 0.6), (2.9, 1.0, 0.75), (4.2, 0.7, 0.95)):
            s.picture(x, y, 1.05, w, h, side=side, frame=s.r.choice(("1d1d1e", "d8d3c8", "7a5a34")))
    for y in (1.7, 2.9, 4.2):
        s.lamp(0.9, y, 3.4, 26, 0.05, (1, 0.90, 0.76), "SPOT", at=(0.0, y, 1.4))
        s.lamp(W - 0.9, y, 3.4, 26, 0.05, (1, 0.90, 0.76), "SPOT", at=(W, y, 1.4))
    s.lamp(1.05, D - 1.1, 3.4, 30, 0.05, (1, 0.90, 0.76), "SPOT", at=(1.05, D, 1.4))
    s.lamp(2.5, D - 1.1, 3.4, 30, 0.05, (1, 0.90, 0.76), "SPOT", at=(2.5, D, 1.4))
    s.layer = MIDDLE
    s.box(white, 2.35, 2.3, 0, 0.42, 0.42, 1.0)
    s.ball(mat("5a3b22", 0.25, 0.7), 2.35, 2.3, 1.24, (0.34, 0.30, 0.48), 0.9, 3)
    s.person("f2", 1.0, 2.7, 2.7, "2a2d33", "23262d", "7a5230")
    s.person("m1", 1.52, 2.8, 2.9, "7d6b52", "2b3240", "2b1c10")
    s.layer = WINDOW
    pine = mat("b9905c", 0.6, kind="wood", other="97703f")
    for x, w, h, t in ((0.85, 0.80, 0.95, 0.10), (2.50, 0.95, 0.72, -0.12)):
        for k in (-0.28, 0.28):
            s.tube(pine, ((x + k, 0.50, 0), (x + k * 0.25, 0.72, 1.75)), 0.016)
        s.box(pine, x, 0.52, 0.72, 0.8, 0.07, 0.04)
        s.picture(x, 0.55, 0.76, w, h, t, s.r.choice(("1d1d1e", "8a6a3a")), lean=-0.10)
    s.box(white, 1.70, 0.5, 0, 0.34, 0.34, 0.62)
    s.vase(1.70, 0.5, 0.62, 1.6, "2c4a52")


ROOMS = [("cafe", cafe), ("bakery", bakery), ("boutique", boutique), ("shoes", shoes), ("books", books), ("gifts", gifts), ("jewels", jewels), ("wine", wine), ("florist", florist), ("gallery", gallery)]


# ---------- the pictures ----------
def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m)
    for m in list(bpy.data.lights):
        bpy.data.lights.remove(m)


def take(name, build, size, samples, tmp):
    clear()
    s = Set(name)
    build(s)
    for y, w in ((1.1, 34), (2.7, 40), (4.2, 40)):             # the room's own light
        s.lamp(W / 2, y, H - 0.05, w, 1.6, (1.0, 0.87, 0.70))
    for x in (0.7, 1.7, 2.7):                                  # and the display's
        s.lamp(x, 0.12, H - 0.25, 24, 0.06, (1.0, 0.88, 0.70), "SPOT", at=(x, 0.7, 0.8), spot=1.25)
    s.lamp(W / 2, -0.4, 1.9, 34, 3.0, (0.80, 0.90, 1.0), at=(W / 2, 3, 1.0))      # the day through the window
    sc = bpy.context.scene
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    cam.location, cam.rotation_euler = (W / 2, -EYE, H / 2), (math.pi / 2, 0, 0)
    cam.data.sensor_fit, cam.data.sensor_width, cam.data.lens, cam.data.clip_start = "VERTICAL", 36, 24 * EYE / H, EYE - 0.02
    cam.data.sensor_height = 24
    bpy.context.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine, sc.cycles.samples, sc.render.film_transparent = "CYCLES", samples, True
    sc.cycles.max_bounces, sc.cycles.diffuse_bounces, sc.cycles.glossy_bounces, sc.cycles.transparent_max_bounces = 6, 4, 2, 6
    sc.cycles.sample_clamp_indirect, sc.cycles.caustics_reflective, sc.cycles.caustics_refractive = 3.0, False, False
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = round(size * W / H), size, 100
    sc.render.image_settings.file_format, sc.render.image_settings.color_mode, sc.render.image_settings.color_depth = "PNG", "RGBA", "8"
    sc.view_settings.view_transform, sc.view_settings.exposure = "Standard", -0.35
    sc.cycles.use_denoising = DENOISE
    if DENOISE:
        sc.cycles.denoiser = "OPENIMAGEDENOISE"
    out = []
    for layer in range(3):
        for o in bpy.data.objects:
            if o.type == "MESH":
                o.visible_camera = o["layer"] == layer
        sc.render.filepath = str(tmp / f"{name}-{layer}.png")
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(sc.render.filepath)
        w, h = img.size
        px = np.empty(w * h * 4, np.float32)
        img.pixels.foreach_get(px)
        bpy.data.images.remove(img)
        px = px.reshape(h, w, 4)[::-1]
        ix = np.clip(((np.arange(size) + 0.5) * w / size - 0.5).round().astype(int), 0, w - 1)      # square on the sheet
        out.append(px[:, ix])
    return out


def bleed(px):
    """Colour carried out over the outline, so that a filtered edge does not take in black."""
    c, a = px[..., :3].copy(), px[..., 3:].copy()
    have = a[..., 0] > 0.02
    c[~have] = 0
    for _ in range(24):
        w = have.astype(np.float32)[..., None]
        s, n = np.zeros_like(c), np.zeros_like(w)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            s += np.roll(c * w, (dy, dx), (0, 1))
            n += np.roll(w, (dy, dx), (0, 1))
        grow = ~have & (n[..., 0] > 0)
        c[grow] = (s / np.maximum(n, 1))[grow]
        have |= grow
    c[~have] = c[have].mean(0) if have.any() else 0
    return c


def save(arr, path, quality):
    h, w = arr.shape[:2]
    img = bpy.data.images.new("sheet", w, h, alpha=False)
    img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(np.dstack([arr, np.ones((h, w), np.float32)])[::-1].astype(np.float32).ravel())
    s = bpy.context.scene
    s.render.image_settings.file_format, s.render.image_settings.color_mode, s.render.image_settings.quality = "WEBP", "RGB", quality
    s.view_settings.view_transform, s.view_settings.exposure = "Raw", 0
    img.save_render(str(path), scene=s)
    bpy.data.images.remove(img)


DENOISE = True


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--only", default="")
    ap.add_argument("--size", type=int, default=512)
    ap.add_argument("--samples", type=int, default=96)
    ap.add_argument("--preview", type=Path, required=True)
    a = ap.parse_args()
    a.preview.mkdir(parents=True, exist_ok=True)
    folk(a.out)
    for name, build in ROOMS:
        if a.only and name not in a.only.split(","):
            continue
        np.save(a.preview / f"{name}.npy", np.stack(take(name, build, a.size, a.samples, a.preview)))
        print(name, "taken", flush=True)
    files = [a.preview / f"{n}.npy" for n, _ in ROOMS]
    if all(f.exists() for f in files):
        rooms = [np.load(f) for f in files]
        save(np.concatenate([np.concatenate([bleed(px) if k else px[..., :3] for k, px in enumerate(r)], 1) for r in rooms]), a.out / "shops.webp", 80)
        save(np.concatenate([np.concatenate([np.repeat(px[..., 3:], 3, 2) for px in r[1:]], 1) for r in rooms]), a.out / "shops-alpha.webp", 80)
        print("shops.webp %d KB, shops-alpha.webp %d KB" % tuple((a.out / f).stat().st_size // 1024 for f in ("shops.webp", "shops-alpha.webp")))


if __name__ == "__main__":
    main()
