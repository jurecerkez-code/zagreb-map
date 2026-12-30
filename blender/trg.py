"""Ban Jelacic Square for the real look: Fernkorn's Ban Jelacic on his pedestal, the Mandusevac fountain in its pit, and
what the city's 3D model leaves off the two houses behind them: the gable and the oriel of No. 6, the turrets of No. 7.

    python blender/trg.py --out web/models [--preview DIR]

What is measured: the pedestal's height (5.04 m), its length and its turn come from the city's own 3D model, the
fountain's place and its octagon from OpenStreetMap. The rest is modelled by eye to the photographs the map already
shows on the two monuments' cards (Diego Delso, CC BY-SA 3.0; Mister No, CC BY 3.0): no drawing, no scan. Where the first of
them was taken from was worked out from the corners of the houses and of the pedestal and from the houses' eaves (it fits
them to a pixel or two in 640), so the heights and widths of the gable, the oriel and the turrets are read off it in metres.

Local frame, metres: x to the front (the ban looks south along the square's own axis), y to the left, z up, the origin
on the pavement. The file holds whole numbers: positions in millimetres, a normal and the sky each corner sees in bytes.
"""
from __future__ import annotations

import argparse
import gzip
import itertools
import math
import struct
import sys
from pathlib import Path

import bpy  # isort: skip
import bmesh  # noqa: E402  bpy brings it
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

BRONZE, STONE, GRANITE, WATER, IRON, FOAM, YELLOW, PALE, COPPER, SLATE, GILT, PANE = range(12)
PEDESTAL = 5.16                    # as drawn below; SQUEEZE brings it to the photograph
SQUEEZE = (0.95, 0.90, 0.94)
HORSE = (2.00, 2.20, 1.72)         # how much larger than life: the bronze is heavier in the body than a horse of its height
SEAM = (23.9, -22.6, 24.0)         # where No. 6 meets No. 7: the houses' origin, x, z and metres above the sea
MAGIC = b"TRG1"


# ---------- solids ----------
class Mesh:
    def __init__(self):
        self.v, self.f = [], []

    def add(self, v, f):
        n = len(self.v)
        self.v += [tuple(p) for p in v]
        self.f += [tuple(i + n for i in q) for q in f]

    def grid(self, rows, closed=True, cap=True):
        """Rows of points, each a ring: quads between them, a fan at either end."""
        n, m = len(rows), len(rows[0])
        v = [p for r in rows for p in r]
        f = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j)
             for i in range(n - 1) for j in range(m if closed else m - 1)]
        if cap:
            f += [tuple(range(m))[::-1], tuple((n - 1) * m + j for j in range(m))]
        self.add(v, f)


def spline(p, steps):
    """Through every point, smoothly (Catmull-Rom), `steps` pieces a gap."""
    p = np.asarray(p, float)
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(q) - 2):
        for t in np.linspace(0, 1, steps, endpoint=False):
            a, b, c, d = q[i - 1:i + 3]
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array([*out, p[-1]])


def limb(m, knots, steps=5, n=18, side=(0, 1, 0), ripple=None):
    """A body part: knots (x, y, z, half across, half along the picture plane), rounded off at both ends."""
    k = spline(knots, steps)
    k[:, 3:] = np.maximum(k[:, 3:], 0.004)
    rows = []
    for i, (x, y, z, a, b) in enumerate(k):
        t = Vector(k[min(i + 1, len(k) - 1), :3] - k[max(i - 1, 0), :3]).normalized()
        s = Vector(side) - t * t.dot(Vector(side))
        s.normalize()
        u = t.cross(s)
        ring = lambda w, go: [Vector((x, y, z)) + t * go + (s * a * math.cos(q) + u * b * math.sin(q)) * w  # noqa: B023, E731
                              * (1 + (ripple(q, i / (len(k) - 1)) if ripple else 0))  # noqa: B023
                              for q in (math.tau * j / n for j in range(n))]
        r = min(a, b)
        if i == 0:
            rows += [ring(math.cos(e), -r * math.sin(e)) for e in (1.35, 0.95, 0.5)]
        rows.append(ring(1, 0))
        if i == len(k) - 1:
            rows += [ring(math.cos(e), r * math.sin(e)) for e in (0.5, 0.95, 1.35)]
    m.grid(rows)


def mirror(knots):
    return [(x, -y, z, a, b) for x, y, z, a, b in knots]


def from_mesh(m, name):
    me = bpy.data.meshes.new(name)
    me.from_pydata(m.v, [], m.f)
    me.validate()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


def modify(o, kind, **kw):
    mod = o.modifiers.new(kind, kind)
    for k, v in kw.items():
        setattr(mod, k, v)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=mod.name)


def cast_in_one(m, name, voxel, smooth, tris):
    """All parts poured as one skin, its seams rubbed down, then as few triangles as it needs."""
    o = from_mesh(m, name)
    modify(o, "REMESH", mode="VOXEL", voxel_size=voxel)
    modify(o, "SMOOTH", factor=0.5, iterations=smooth)
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > tris:
        modify(o, "DECIMATE", ratio=tris / n)
    return o


# ---------- the ban ----------
def horse(m, step=True):
    """step: the right fore lifted; otherwise he stands on all four."""
    # the barrel, rump to chest; then the neck, bent hard at the poll, and the head tucked under it
    limb(m, [(-0.83, 0, 1.25, 0.09, 0.10), (-0.74, 0, 1.25, 0.21, 0.24), (-0.55, 0, 1.25, 0.285, 0.315), (-0.28, 0, 1.21, 0.290, 0.300),
             (0.02, 0, 1.16, 0.300, 0.315), (0.28, 0, 1.16, 0.290, 0.345), (0.48, 0, 1.20, 0.255, 0.350), (0.64, 0, 1.22, 0.215, 0.275),
             (0.73, 0, 1.23, 0.130, 0.170)], n=28)
    limb(m, [(0.36, 0, 1.32, 0.180, 0.34), (0.52, 0, 1.56, 0.158, 0.335), (0.66, 0, 1.80, 0.136, 0.300), (0.80, 0, 2.00, 0.116, 0.245),
             (0.94, 0, 2.10, 0.098, 0.180), (1.05, 0, 2.10, 0.086, 0.125)], n=22)
    limb(m, [(1.01, 0, 2.15, 0.080, 0.100), (1.07, 0, 2.03, 0.108, 0.168), (1.10, 0, 1.87, 0.098, 0.172), (1.125, 0, 1.70, 0.072, 0.118),
             (1.125, 0, 1.55, 0.062, 0.094), (1.115, 0, 1.44, 0.068, 0.100), (1.095, 0, 1.38, 0.054, 0.074)], n=20)
    for s in (1, -1):
        limb(m, [(1.02, 0.055 * s, 2.20, 0.030, 0.030), (1.01, 0.062 * s, 2.27, 0.026, 0.018), (1.02, 0.060 * s, 2.345, 0.006, 0.006)], 3, 10)
        limb(m, [(0.99, 0.075 * s, 2.00, 0.035, 0.080), (1.01, 0.084 * s, 1.88, 0.036, 0.095), (1.05, 0.070 * s, 1.78, 0.02, 0.05)], 3, 12)  # cheek
        limb(m, [(1.135, 0.092 * s, 2.03, 0.020, 0.030), (1.165, 0.098 * s, 1.985, 0.022, 0.034), (1.175, 0.086 * s, 1.93, 0.014, 0.022)], 3, 10)    # brow and eye
        limb(m, [(1.185, 0.040 * s, 1.50, 0.018, 0.022), (1.195, 0.042 * s, 1.455, 0.020, 0.024), (1.180, 0.036 * s, 1.41, 0.012, 0.016)], 3, 8)      # nostril
        limb(m, [(0.52, 0.17 * s, 1.40, 0.075, 0.12), (0.56, 0.20 * s, 1.20, 0.090, 0.15), (0.50, 0.19 * s, 1.02, 0.075, 0.11)], 4, 14)     # shoulder
        limb(m, [(0.56, 0.09 * s, 1.40, 0.095, 0.13), (0.60, 0.10 * s, 1.22, 0.100, 0.130), (0.55, 0.12 * s, 1.03, 0.090, 0.11)], 3, 14)    # breast
        limb(m, [(-0.55, 0.16 * s, 1.40, 0.110, 0.15), (-0.58, 0.19 * s, 1.18, 0.125, 0.21), (-0.50, 0.19 * s, 0.98, 0.105, 0.17)], 4, 16)  # thigh
    # the left fore stands, the right one is lifted into the step
    limb(m, [(0.51, 0.16, 1.05, 0.099, 0.135), (0.49, 0.165, 0.90, 0.077, 0.105), (0.50, 0.165, 0.70, 0.058, 0.075), (0.51, 0.165, 0.53, 0.055, 0.064),
             (0.505, 0.165, 0.46, 0.047, 0.054), (0.50, 0.165, 0.30, 0.036, 0.043), (0.50, 0.165, 0.17, 0.044, 0.055), (0.53, 0.165, 0.10, 0.040, 0.044)], n=14)
    if step:
        limb(m, [(0.55, -0.16, 1.05, 0.099, 0.135), (0.64, -0.17, 0.94, 0.077, 0.103), (0.82, -0.17, 0.885, 0.058, 0.073), (0.95, -0.17, 0.865, 0.055, 0.066),
                 (0.965, -0.17, 0.78, 0.044, 0.051), (0.925, -0.17, 0.63, 0.036, 0.042), (0.885, -0.17, 0.52, 0.044, 0.054), (0.835, -0.17, 0.465, 0.039, 0.043)], n=14)
    else:
        limb(m, [(0.51, -0.16, 1.05, 0.099, 0.135), (0.55, -0.165, 0.90, 0.077, 0.105), (0.59, -0.165, 0.70, 0.058, 0.075), (0.60, -0.165, 0.53, 0.055, 0.064),
                 (0.60, -0.165, 0.46, 0.047, 0.054), (0.60, -0.165, 0.30, 0.036, 0.043), (0.60, -0.165, 0.17, 0.044, 0.055), (0.63, -0.165, 0.10, 0.040, 0.044)], n=14)
    # the hind pair, the left one behind
    limb(m, [(-0.44, 0.17, 0.98, 0.123, 0.193), (-0.52, 0.175, 0.80, 0.087, 0.135), (-0.70, 0.175, 0.62, 0.061, 0.084), (-0.83, 0.175, 0.52, 0.056, 0.077),
             (-0.86, 0.175, 0.42, 0.044, 0.058), (-0.895, 0.175, 0.28, 0.040, 0.047), (-0.92, 0.175, 0.16, 0.048, 0.058), (-0.90, 0.175, 0.09, 0.042, 0.047)], n=14)
    limb(m, [(-0.42, -0.17, 0.98, 0.123, 0.193), (-0.40, -0.175, 0.80, 0.087, 0.135), (-0.47, -0.175, 0.62, 0.061, 0.084), (-0.55, -0.175, 0.52, 0.056, 0.077),
             (-0.53, -0.175, 0.42, 0.044, 0.058), (-0.48, -0.175, 0.28, 0.040, 0.047), (-0.455, -0.175, 0.16, 0.048, 0.058), (-0.42, -0.175, 0.09, 0.042, 0.047)], n=14)
    for x, y, z, lean in ((0.555, 0.165, 0.0, 0.0), (-0.875, 0.175, 0.0, 0.0), (-0.395, -0.175, 0.0, 0.0), (0.80, -0.17, 0.365, 0.75) if step else (0.655, -0.165, 0.0, 0.0)):      # hooves
        up = Matrix.Rotation(lean, 3, "Y")
        rows = [[Vector((x, y, z)) + up @ Vector((r * 1.12 * math.cos(q) + dx, r * math.sin(q), h)) for q in (math.tau * j / 14 for j in range(14))]
                for h, r, dx in ((0.0, 0.086, 0.014), (0.04, 0.080, 0.006), (0.10, 0.066, -0.006), (0.13, 0.054, -0.012))]
        m.grid(rows)
    strands = lambda k: lambda q, t: 0.13 * math.sin(k * q + 5 * t) * math.sin(math.pi * min(1, 1.4 * t + 0.1))  # noqa: E731
    limb(m, [(-0.78, 0, 1.42, 0.050, 0.055), (-0.90, 0.01, 1.42, 0.066, 0.070), (-1.00, 0.02, 1.26, 0.088, 0.088), (-1.05, 0.03, 1.00, 0.100, 0.100),
             (-1.07, 0.03, 0.74, 0.088, 0.090), (-1.08, 0.02, 0.50, 0.050, 0.055), (-1.10, 0.02, 0.36, 0.012, 0.014)], 6, 30, ripple=strands(7))
    for i in range(14):                                       # the mane stands thick on the crest and falls to the right, lock by lock
        t = i / 13
        x, z = 0.26 + 0.70 * t, 1.62 + 0.62 * t + 0.17 * math.sin(math.pi * t)
        limb(m, [(x - 0.03, 0.03, z + 0.01, 0.055, 0.060), (x + 0.01, -0.095, z - 0.05, 0.044, 0.058), (x + 0.06, -0.165, z - 0.20 - 0.06 * (i % 3), 0.032, 0.044),
                 (x + 0.03, -0.190, z - 0.36 - 0.07 * (i % 2), 0.008, 0.012)], 4, 10)
    limb(m, [(1.03, 0, 2.23, 0.038, 0.035), (1.125, 0, 2.17, 0.038, 0.026), (1.21, 0, 2.03, 0.014, 0.012)], 4, 10)          # forelock


def rider(m):
    for s in (1, -1):
        limb(m, [(-0.02, 0.10 * s, 1.60, 0.125, 0.150), (0.16, 0.25 * s, 1.56, 0.108, 0.130), (0.33, 0.350 * s, 1.42, 0.086, 0.102),
                 (0.34, 0.380 * s, 1.28, 0.074, 0.088), (0.25, 0.390 * s, 1.10, 0.066, 0.080), (0.20, 0.395 * s, 0.95, 0.048, 0.054)], n=16)
        limb(m, [(0.17, 0.395 * s, 0.925, 0.046, 0.046), (0.28, 0.410 * s, 0.915, 0.044, 0.040), (0.41, 0.420 * s, 0.915, 0.028, 0.026)], 4, 12)
        limb(m, [(0.34, 0.385 * s, 1.36, 0.086, 0.104), (0.32, 0.388 * s, 1.31, 0.088, 0.106)], 2, 14)                         # the boot's top
    limb(m, [(-0.02, 0, 1.52, 0.235, 0.225), (-0.02, 0, 1.63, 0.205, 0.185), (-0.01, 0, 1.73, 0.178, 0.150), (0.02, 0, 1.88, 0.195, 0.160), (0.03, 0, 2.04, 0.225, 0.165),
             (0.00, 0, 2.16, 0.195, 0.120), (0.00, 0, 2.23, 0.085, 0.082), (0.015, 0, 2.30, 0.066, 0.072)], n=26)
    limb(m, [(0.035, 0, 2.33, 0.074, 0.088), (0.035, 0, 2.43, 0.094, 0.118), (0.025, 0, 2.54, 0.097, 0.122), (0.005, 0, 2.625, 0.070, 0.088)], 5, 20)
    limb(m, [(0.140, 0, 2.495, 0.014, 0.012), (0.168, 0, 2.440, 0.020, 0.018), (0.150, 0, 2.415, 0.016, 0.010)], 3, 10)         # nose
    limb(m, [(0.135, 0, 2.395, 0.070, 0.022), (0.142, 0, 2.370, 0.086, 0.018), (0.130, 0, 2.350, 0.050, 0.010)], 3, 12)         # moustache
    for i in range(9):                                        # hair, brushed back off the forehead
        q = -1.2 + 0.3 * i
        limb(m, [(0.10, 0.075 * math.sin(q), 2.585 + 0.01 * (i % 2), 0.026, 0.026), (-0.02, 0.105 * math.sin(q), 2.620 - 0.02 * abs(q), 0.034, 0.030), (-0.095, 0.105 * math.sin(q), 2.50, 0.034, 0.034),
                 (-0.085, 0.090 * math.sin(q), 2.36, 0.016, 0.018)], 4, 8)
    # the left hand holds the reins, the right one the sabre, thrown up and forward past his head
    limb(m, [(0.00, 0.22, 2.12, 0.092, 0.100), (-0.01, 0.31, 1.98, 0.080, 0.088), (0.03, 0.36, 1.84, 0.070, 0.074), (0.18, 0.27, 1.76, 0.058, 0.060),
             (0.32, 0.14, 1.77, 0.044, 0.048), (0.38, 0.10, 1.78, 0.046, 0.050)], n=14)
    limb(m, [(0.00, -0.21, 2.11, 0.094, 0.102), (-0.01, -0.31, 2.22, 0.084, 0.092), (-0.02, -0.37, 2.37, 0.074, 0.080), (0.03, -0.36, 2.52, 0.064, 0.068),
             (0.13, -0.32, 2.67, 0.048, 0.050), (0.195, -0.30, 2.745, 0.050, 0.054)], n=16)
    limb(m, [(0.105, -0.33, 2.635, 0.064, 0.066), (0.135, -0.32, 2.68, 0.060, 0.062)], 2, 14)                                   # cuff
    limb(m, [(-0.02, 0, 1.655, 0.200, 0.178), (-0.02, 0, 1.715, 0.192, 0.166)], 2, 26)                                          # sash
    for i in range(6):                                        # the cords across his chest
        z = 1.80 + 0.055 * i
        w = 0.13 + 0.008 * i
        limb(m, [(0.105, -w, z + 0.012, 0.014, 0.014), (0.182 + 0.004 * i, 0.0, z - 0.012, 0.015, 0.015), (0.105, w, z + 0.012, 0.014, 0.014)], 4, 8, side=(0, 0, 1))
    # the cloak, off the shoulders and over the horse's back
    rows, thick = [], 0.030
    path = spline([(-0.05, 2.20, 0.12), (-0.13, 2.10, 0.235), (-0.21, 1.90, 0.270), (-0.31, 1.68, 0.325), (-0.45, 1.48, 0.385), (-0.56, 1.22, 0.420), (-0.60, 1.05, 0.430)], 5)
    for i, (x, z, w) in enumerate(path):
        t = i / (len(path) - 1)
        out, back = [], []
        for j in range(33):
            q = -1 + j / 16
            fold = 0.032 * (0.25 + t) * math.cos(q * 15 + 2.2 * t)
            wrap = 0.17 * (1 - t) * abs(q) ** 2.0 - 0.02 * t * abs(q)
            drop = -0.34 * t * t * abs(q) ** 2.2
            p = Vector((x + wrap + fold, w * math.sin(q * 1.25) / math.sin(1.25), z + drop))
            out.append(p + Vector((-thick, 0, 0.008)))
            back.append(p + Vector((thick, 0, -0.008)))
        rows.append(out + back[::-1])
    m.grid(rows)


def tack(m):
    """What is too thin for the one skin: the sabre, the scabbard, the reins and straps, the saddle cloth's border."""
    limb(m, [(0.15, -0.31, 2.72, 0.013, 0.015), (0.255, -0.285, 2.765, 0.013, 0.015)], 2, 8)
    limb(m, [(0.22, -0.30, 2.695, 0.010, 0.045), (0.235, -0.295, 2.76, 0.050, 0.022), (0.25, -0.29, 2.82, 0.010, 0.012)], 3, 8)
    limb(m, [(0.25, -0.29, 2.765, 0.008, 0.022), (0.50, -0.25, 2.90, 0.008, 0.021), (0.74, -0.21, 3.05, 0.007, 0.017), (0.93, -0.18, 3.19, 0.002, 0.004)], 5, 6)
    limb(m, [(0.06, 0.27, 1.62, 0.020, 0.030), (-0.18, 0.36, 1.32, 0.018, 0.028), (-0.46, 0.41, 1.06, 0.017, 0.026), (-0.66, 0.42, 0.95, 0.014, 0.020)], 5, 8)
    for s in (1, -1):
        limb(m, [(0.36, 0.09 * s, 1.77, 0.008, 0.008), (0.70, 0.125 * s, 1.72, 0.008, 0.008), (0.98, 0.11 * s, 1.58, 0.009, 0.009), (1.11, 0.074 * s, 1.52, 0.009, 0.009)], 5, 6)
        limb(m, [(1.11, 0.074 * s, 1.52, 0.009, 0.014), (1.08, 0.112 * s, 1.80, 0.009, 0.014), (1.02, 0.118 * s, 2.08, 0.009, 0.014)], 4, 6)
        limb(m, [(1.02, 0.080 * s, 1.63, 0.010, 0.014), (1.14, 0.082 * s, 1.645, 0.010, 0.014), (1.235, 0.040 * s, 1.655, 0.010, 0.014), (1.246, 0.0, 1.655, 0.010, 0.014)], 4, 6)   # noseband
        limb(m, [(0.20, 0.33 * s, 1.02, 0.010, 0.030), (0.205, 0.40 * s, 0.925, 0.034, 0.010), (0.20, 0.45 * s, 1.02, 0.010, 0.030)], 3, 8, side=(1, 0, 0))   # stirrup
        limb(m, [(0.62, 0.0, 1.42, 0.010, 0.020), (0.60, 0.17 * s, 1.36, 0.010, 0.020), (0.42, 0.265 * s, 1.34, 0.010, 0.020), (0.16, 0.312 * s, 1.30, 0.010, 0.020)], 5, 6)  # breast strap
    ring = [(0.24 + 0.0 * q, 0.302 * math.cos(q), 1.155 + 0.345 * math.sin(q), 0.028, 0.010) for q in np.linspace(math.pi * 0.95, math.pi * 2.05, 14)]
    limb(m, ring, 2, 8, side=(1, 0, 0))


def cloth(m):
    """The saddle cloth: a skin over the barrel, longer to a point behind."""
    rows = []
    for t in np.linspace(0, 1, 12):
        x = 0.20 - 0.72 * t
        wide, high, mid = np.interp(x, (-0.55, -0.28, 0.02, 0.28), (0.285, 0.290, 0.300, 0.290)), np.interp(x, (-0.55, -0.28, 0.02, 0.28), (0.315, 0.300, 0.315, 0.345)), \
            np.interp(x, (-0.55, -0.28, 0.02, 0.28), (1.25, 1.21, 1.16, 1.16))
        low = 0.10 + 0.55 * t ** 3 * 0.9
        out = []
        for grow in (0.034, 0.0):
            row = [Vector((x - 0.10 * max(0, abs(q) - 1.2) * t, (wide + grow) * math.sin(q), mid + (high + grow) * math.cos(q))) for q in np.linspace(-1.75 - low * 0.35, 1.75 + low * 0.35, 21)]
            out += row if grow else row[::-1]
        rows.append(out)
    m.grid(rows)


def rounded(half_x, half_y, cut):
    x, y, c = half_x, half_y, cut
    return [(x, -y + c), (x, y - c), (x - c, y), (-x + c, y), (-x, y - c), (-x, -y + c), (-x + c, -y), (x - c, -y)]


def pedestal(m):
    """Stacked tiers of dark stone, their long corners cut, as deep as the photograph has them."""
    tiers = [  # height, half length, half width, cut
        (-0.6, 4.05, 2.75, 1.10), (0.24, 4.05, 2.75, 1.10), (0.29, 3.98, 2.68, 1.10), (0.29, 3.12, 1.86, 0.42), (0.66, 3.12, 1.86, 0.42), (0.72, 3.06, 1.80, 0.42),
        (0.78, 2.92, 1.66, 0.40), (1.02, 2.88, 1.62, 0.40), (1.10, 2.78, 1.52, 0.38), (1.20, 2.66, 1.42, 0.36), (1.34, 2.58, 1.35, 0.34), (1.42, 2.50, 1.28, 0.33),
        (3.96, 2.42, 1.21, 0.33), (4.02, 2.50, 1.29, 0.34), (4.12, 2.52, 1.31, 0.34), (4.22, 2.62, 1.41, 0.36), (4.34, 2.84, 1.62, 0.40), (4.40, 2.92, 1.70, 0.41),
        (4.54, 2.92, 1.70, 0.41), (4.60, 2.82, 1.60, 0.40), (4.72, 2.58, 1.38, 0.36), (4.78, 2.52, 1.32, 0.35), (5.08, 2.46, 1.26, 0.34), (PEDESTAL, 2.36, 1.16, 0.32)]
    m.grid([[(x, y, z) for x, y in rounded(a, b, c)] for z, a, b, c in tiers])
    for sx in (1, -1):                                         # a flat strip up each cut corner's flank
        for sy in (1, -1):
            box(m, (sx * 1.82, sy * 1.265, 2.69), (0.34, 0.05, 2.5))
    for sy in (1, -1):
        box(m, (0, sy * 1.262, 2.69), (2.5, 0.03, 2.0))


def box(m, c, s, turn=None):
    v = [Vector((a * s[0] / 2, b * s[1] / 2, d * s[2] / 2)) for a in (-1, 1) for b in (-1, 1) for d in (-1, 1)]
    if turn:
        v = [turn @ p for p in v]
    m.add([p + Vector(c) for p in v], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])


def plaque(m):
    """The bronze tablet on the front with its scrolled frame, and a wreath on either side of the pedestal."""
    x = 2.475
    box(m, (x, 0, 2.72), (0.10, 1.16, 2.02))
    for a, b, w in (((-0.56, 1.72), (0.56, 1.72), 0.09), ((-0.56, 3.72), (0.56, 3.72), 0.10), ((-0.56, 1.72), (-0.56, 3.72), 0.08), ((0.56, 1.72), (0.56, 3.72), 0.08)):
        limb(m, [(x + 0.05, a[0], a[1], w, 0.07), (x + 0.06, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, w * 0.8, 0.06), (x + 0.05, b[0], b[1], w, 0.07)], 4, 10, side=(0, 0, 1) if a[1] == b[1] else (0, 1, 0))
    for y in (-0.56, 0.56):
        for z in (1.72, 3.72):
            limb(m, [(x, y, z, 0.13, 0.13), (x + 0.12, y, z, 0.13, 0.13)], 2, 14)
    limb(m, [(x + 0.03, -0.22, 3.86, 0.05, 0.05), (x + 0.05, 0, 4.0, 0.11, 0.07), (x + 0.03, 0.22, 3.86, 0.05, 0.05)], 5, 10, side=(0, 0, 1))
    for sy in (1, -1):
        ring = [(1.82 + 0.25 * math.cos(q), sy * 1.31, 2.72 + 0.25 * math.sin(q), 0.045, 0.060) for q in np.linspace(0, math.tau, 17)]
        limb(m, ring, 2, 10, side=(0, 1, 0), ripple=lambda q, t: 0.22 * math.sin(3 * q + 90 * t))


def lettering(lines):
    """BAN / JELACIC / 1848 as the card has it, raised on the tablet."""
    out = []
    for text, z, size in lines:
        c = bpy.data.curves.new("line", "FONT")
        c.body, c.size, c.align_x, c.extrude, c.resolution_u = text, size, "CENTER", 0.012, 1
        o = bpy.data.objects.new("line", c)
        o.matrix_world = Matrix.Translation((2.54, 0, z)) @ Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
        bpy.context.collection.objects.link(o)
        out.append(o)
    bpy.context.view_layer.update()
    m, deps = Mesh(), bpy.context.evaluated_depsgraph_get()
    for o in out:
        me = o.evaluated_get(deps).to_mesh()
        m.add([o.matrix_world @ v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    for o in out:
        bpy.data.objects.remove(o)
    return m


# ---------- Mandusevac ----------
RIM, LEDGE, FLOOR_R, DEEP = 7.10, 6.30, 5.50, 0.92             # the octagon's reach at the pavement, at the ledge; the round floor
FULL = 0.335                                                  # the water over the floor
SPAN = math.tan(math.pi / 8)


def turn_out(stone):
    """Every face of the pit towards who looks at it: treads and floor up, walls to the middle, the basin's outside and the
    coping's edge away from it. The light goes by which way a face looks."""
    for i, q in enumerate(stone.f):
        p = [Vector(stone.v[k]) for k in q]
        n = sum(((p[k] - p[0]).cross(p[k + 1] - p[0]) for k in range(1, len(p) - 1)), Vector())
        c = sum(p, Vector()) / len(p)
        r = math.hypot(c.x, c.y)
        if abs(n.z) > 0.6 * n.length:
            good = n.z > 0
        else:
            good = (n.x * c.x + n.y * c.y > 0) == (r > RIM + 0.45 or 2.55 < r < 3.2)
        if not good:
            stone.f[i] = q[::-1]


def well(stone, water, iron, foam):
    """An octagon let into the square: every other side a flight of steps, the others two seats deep; the round basin."""
    turn = [Matrix.Rotation(k * math.pi / 4, 3, "Z") for k in range(8)]
    for k in range(8):
        r = turn[k]
        at = lambda d, s, z: r @ Vector((d, s, z))  # noqa: B023, E731
        step = k % 2 == 0
        w0, w1, flight = RIM * SPAN, LEDGE * SPAN, 0.80 * RIM * SPAN
        # the coping lies a hair over the pavement, so its edge reads
        lip = [(RIM + 0.62, (RIM + 0.62) * SPAN), (RIM, w0)]
        a, b = lip
        stone.add([at(a[0], -a[1], 0.03), at(a[0], a[1], 0.03), at(b[0], b[1], 0.03), at(b[0], -b[1], 0.03)], [(0, 1, 2, 3)])
        stone.add([at(a[0], -a[1], -0.1), at(a[0], a[1], -0.1), at(a[0], a[1], 0.03), at(a[0], -a[1], 0.03)], [(0, 1, 2, 3)])
        if step:
            n, run = 6, (RIM - FLOOR_R - 0.02) / 6
            rise = (DEEP + 0.03) / n
            for i in range(n):
                d0, z0, z1 = RIM - i * run, 0.03 - i * rise, 0.03 - (i + 1) * rise
                stone.add([at(d0, -flight, z1), at(d0, flight, z1), at(d0, flight, z0), at(d0, -flight, z0)], [(0, 3, 2, 1)])
                if i < n - 1:
                    stone.add([at(d0 - run, -flight, z1), at(d0 - run, flight, z1), at(d0, flight, z1), at(d0, -flight, z1)], [(0, 3, 2, 1)])
            sides = [(-w0, -flight), (flight, w0)]
            inner = [(-w1, -flight), (flight, w1)]
        else:
            sides, inner = [(-w0, w0)], [(-w1, w1)]
        for (s0, s1), (t0, t1) in zip(sides, inner, strict=True):
            top, mid = 0.03, -DEEP * 0.48
            stone.add([at(RIM, s0, mid), at(RIM, s1, mid), at(RIM, s1, top), at(RIM, s0, top)], [(0, 3, 2, 1)])
            stone.add([at(LEDGE, t0, mid), at(LEDGE, t1, mid), at(RIM, s1, mid), at(RIM, s0, mid)], [(0, 3, 2, 1)])
            stone.add([at(LEDGE, t0, -DEEP), at(LEDGE, t1, -DEEP), at(LEDGE, t1, mid), at(LEDGE, t0, mid)], [(0, 3, 2, 1)])
            if step:                                           # the seat's cheek beside the steps
                s = flight if s0 > 0 else -flight
                q = [at(RIM, s, top), at(RIM, s, -DEEP), at(LEDGE, s, -DEEP), at(LEDGE, s, mid), at(RIM, s, mid)]
                stone.add(q, [(4, 3, 2, 1) if s < 0 else (1, 2, 3, 4)])
        # the floor in rings and strips, from under the basin to the lowest step or the seat: the open sky is told at its corners
        last = RIM - 5 * (RIM - FLOOR_R - 0.02) / 6             # where the lowest riser stands
        foot = [2.80, 3.14, 3.6, 4.4, 5.1, last, LEDGE]
        for d0, d1 in itertools.pairwise(foot):
            if step and d0 >= last:
                strips = [(-d1 * SPAN, -flight, -d0 * SPAN, -flight), (flight, d1 * SPAN, flight, d0 * SPAN)]
            else:
                strips = [(d1 * SPAN * a, d1 * SPAN * b, d0 * SPAN * a, d0 * SPAN * b) for a, b in itertools.pairwise(np.linspace(-1, 1, 7))]
            for a, b, a0, b0 in strips:
                stone.add([at(d1, a, -DEEP), at(d1, b, -DEEP), at(d0, b0, -DEEP), at(d0, a0, -DEEP)], [(0, 1, 2, 3)])
    seg = 56
    ring = lambda r, z: [(r * math.cos(math.tau * j / seg), r * math.sin(math.tau * j / seg), z) for j in range(seg)]  # noqa: E731
    # the basin: a footing, a gutter, and a rim as round as a tyre, the water nearly at its top
    prof = [(3.12, -0.02), (3.10, 0.05), (2.94, 0.07), (2.86, 0.07), (2.85, 0.17), (2.80, 0.29), (2.70, 0.375), (2.57, 0.405), (2.45, 0.385), (2.37, 0.32), (2.34, 0.22), (2.34, -0.05), (0.01, -0.06)]
    stone.grid([ring(r, z - DEEP) for r, z in prof], cap=False)
    turn_out(stone)
    # the steps' own ends, where they stand over the seats beside them and out past those
    run = (RIM - FLOOR_R - 0.02) / 6
    for k in range(0, 8, 2):
        for i in range(5):
            d1, d0, z = RIM - i * run, RIM - (i + 1) * run, 0.03 - (i + 1) * (DEEP + 0.03) / 6
            for a, b, low in ((max(d0, LEDGE), d1, -DEEP * 0.48), (d0, min(d1, LEDGE), -DEEP)):
                if b - a > 1e-6 and z > low + 1e-6:
                    for s in (-1, 1):
                        q = [turn[k] @ Vector((d, s * 0.80 * RIM * SPAN, h)) for d, h in ((a, low), (b, low), (b, z), (a, z))]
                        stone.add(q, [(0, 1, 2, 3)[::-s]])
    water.add([*ring(2.38, FULL - DEEP), (0, 0, FULL - DEEP)], [(j, (j + 1) % seg, seg) for j in range(seg)])
    # the spring in the middle: a hand-high mound and the water thrown up out of it
    jet = lambda r, z, k: [(r * (1 + 0.16 * math.sin(3 * a + 1.7 * k) + 0.10 * math.sin(5 * a - k)) * math.cos(a), r * math.sin(a) * (1 + 0.12 * math.cos(4 * a + k)), z)  # noqa: E731
                           for a in (math.tau * j / 14 for j in range(14))]
    foam.grid([jet(r, z + FULL - DEEP, k) for k, (r, z) in enumerate(((0.20, -0.01), (0.185, 0.05), (0.165, 0.12), (0.145, 0.22), (0.120, 0.33), (0.085, 0.43), (0.045, 0.50), (0.008, 0.54)))], cap=False)
    # posts and chains round it, open where the steps are
    r1 = (RIM + 0.42) / math.cos(math.pi / 8)
    posts = [turn[k] @ Vector((r1 * math.cos(math.pi / 8), r1 * math.sin(math.pi / 8) * s, 0)) for k in range(8) for s in (-1, 1)][::1]
    for k in range(8):
        p = posts[2 * k + 1]
        rows = [[(p.x + r * math.cos(q), p.y + r * math.sin(q), z) for q in (math.tau * j / 12 for j in range(12))]
                for z, r in ((0.02, 0.105), (0.09, 0.105), (0.11, 0.075), (0.82, 0.068), (0.84, 0.082), (0.90, 0.082), (0.94, 0.062), (1.00, 0.055), (1.05, 0.02))]
        iron.grid(rows)
        if k % 2 == 1:
            a, b = posts[2 * k], posts[2 * k + 1]
            pts = [(a + (b - a) * t + Vector((0, 0, 0.80 - 0.34 * (1 - (2 * t - 1) ** 2)))) for t in np.linspace(0, 1, 13)]
            limb(iron, [(*q, 0.015, 0.015) for q in pts], 2, 6, side=(0, 0, 1), ripple=lambda q, t: 0.35 * math.sin(180 * t))


# ---------- the houses behind ----------
class Front:
    """A facade: s metres along it from its western end, out metres towards the square, z metres above the sea."""
    def __init__(self, a, b):
        self.a, d = Vector(a), Vector(b) - Vector(a)
        self.long, self.d = d.length, d.normalized()

    def at(self, s, out, z):
        x, y = self.a.x + s * self.d.x - out * self.d.y, self.a.y + s * self.d.y + out * self.d.x
        return Vector((x - SEAM[0], -(y - SEAM[1]), z - SEAM[2]))

    def block(self, m, s0, s1, o0, o1, z0, z1, top=None):
        """A box; `top`: how far its upper edge draws in (or, below nought, out)."""
        t = top or 0
        v = [self.at(s, o, z) for z, k in ((z0, 0), (z1, t)) for s, o in ((s0 + k, o0 + min(k, 0)), (s1 - k, o0 + min(k, 0)), (s1 - k, o1 - k), (s0 + k, o1 - k))]
        m.add(v, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)])

    def cut(self, m, outline, o0, o1):
        """An outline (s, z) as a slab from o0 to o1."""
        n = len(outline)
        m.add([self.at(s, o, z) for o in (o0, o1) for s, z in outline],
              [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1)), *((i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n))])

    def turned(self, m, s, out, prof, n=16, half=False, flat=1.0):
        """A profile (radius, z) turned about an upright axis; `half`: only the part towards the square."""
        span = np.linspace(0, math.pi, n) if half else np.arange(n) * math.tau / n
        m.grid([[self.at(s + r * math.cos(q), out + flat * r * math.sin(q), z) for q in span] for r, z in prof], cap=True)

    def bay(self, m, s, prof):
        """An oriel's half octagon: prof holds (half width, depth, z)."""
        m.grid([[self.at(s + u * w, o * d - 0.05, z) for u, o in ((-1, 0), (-1, 0.45), (-0.62, 1), (0.62, 1), (1, 0.45), (1, 0))] for w, d, z in prof])


def arch(s, z0, w, h, n=9):
    r = w / 2
    return [(s - r, z0), (s + r, z0), *((s + r * math.cos(q), z0 + h - r + r * math.sin(q)) for q in np.linspace(0, math.pi, n))]


def houses():
    yellow, pale, copper, slate, gilt, pane, iron = (Mesh() for _ in range(7))
    # No. 6: the long front, and the step forward at its eastern end that carries the oriel and the gable
    west, g = Front((-1.0, -30.4), (18.4, -25.8)), Front((18.2, -24.7), (23.9, -23.4))
    for f, a, b in ((west, 0, west.long), (g, 0, g.long)):
        for z0, z1, o in ((41.55, 41.70, 0.10), (42.28, 42.50, 0.22), (42.50, 42.78, 0.52), (42.78, 43.0, 0.72)):
            f.block(yellow, a, b, -0.1, o, z0, z1)
        f.block(copper, a - 0.02, b + 0.02, -0.1, 0.80, 43.0, 43.07)
        for i in range(int((b - a) / 0.62)):
            f.block(yellow, a + 0.2 + 0.62 * i, a + 0.42 + 0.62 * i, 0, 0.44, 42.24, 42.5)
        f.block(yellow, a, b, -0.1, 0.12, 28.9, 29.15)
    for s in (0.32, g.long - 0.32):
        g.block(yellow, s - 0.32, s + 0.32, -0.1, 0.13, 29.1, 42.3)
        g.block(yellow, s - 0.40, s + 0.40, -0.1, 0.22, 41.75, 42.05)
    c = g.long / 2
    side = [(1.95, 43.0), (1.84, 43.5), (1.66, 44.2), (1.55, 44.9), (1.56, 45.4), (1.72, 45.72), (1.72, 45.9), (1.42, 46.05), (1.20, 46.35), (1.11, 46.7)]
    crown = [(1.10 * math.cos(q), 46.76 + 1.08 * math.sin(q)) for q in np.linspace(0, math.pi, 17)]
    g.cut(yellow, [*((c + a, z) for a, z in side), *((c + a, z) for a, z in crown), *((c - a, z) for a, z in side[::-1])], -0.75, 0.06)
    for k in (1, -1):                                         # the copper on its edges, the mouldings under it
        for run in (side[5:9], [(a, z) for a, z in crown if a >= -0.01]):
            for (a, z), (b, y) in zip(run, run[1:], strict=False):
                g.cut(copper, [(c + k * a, z), (c + k * b, y), (c + k * b * 1.045, y + 0.07), (c + k * a * 1.045 + k * 0.02, z + 0.06)][::k], -0.82, 0.20)
                g.cut(yellow, [(c + k * a, z), (c + k * b, y), (c + k * b * 0.90, y - 0.11), (c + k * a * 0.90, z - 0.11)][::k], -0.10, 0.15)
        g.block(yellow, c + k * 2.42 - 0.52, c + k * 2.42 + 0.52, -0.80, 0.30, 43.05, 43.35)
        g.block(yellow, c + k * 2.42 - 0.42, c + k * 2.42 + 0.42, -0.70, 0.20, 43.35, 44.15)
        g.block(yellow, c + k * 2.42 - 0.50, c + k * 2.42 + 0.50, -0.78, 0.28, 44.15, 44.27)
        g.block(yellow, c + k * 2.42 - 0.40, c + k * 2.42 + 0.40, -0.68, 0.18, 44.27, 44.55, 0.22)
        g.turned(copper, c + k * 2.42, -0.25, [(0.10, 44.5), (0.07, 44.62), (0.20, 44.70), (0.29, 44.86), (0.28, 44.98), (0.31, 45.02), (0.20, 45.08), (0.02, 45.16)])
        g.block(yellow, c + k * 1.32 - 0.13, c + k * 1.32 + 0.13, -0.1, 0.14, 43.1, 45.55)
    g.cut(yellow, arch(c, 43.1, 1.62, 2.30), 0.05, 0.13)
    g.cut(pane, arch(c, 43.1, 1.14, 2.02), 0.05, 0.145)
    g.cut(yellow, [(c - 0.95, 45.42), (c + 0.95, 45.42), (c + 0.7, 45.58), (c, 45.80), (c - 0.7, 45.58)], 0.05, 0.20)
    for r0, r1, m, o in ((0.52, 0.33, yellow, 0.17), (0.33, 0.0, pane, 0.09)):
        g.cut(m, [(c + r0 * math.cos(q), 46.52 + 1.15 * r0 * math.sin(q)) for q in np.linspace(0, math.tau, 20, endpoint=False)], 0.04, o if m is pane else o - 0.05)
        if r1:
            for q in np.linspace(0, math.tau, 20, endpoint=False):
                e = q + math.tau / 20
                g.cut(m, [(c + r * math.cos(w), 46.52 + 1.15 * r * math.sin(w)) for r, w in ((r1, q), (r0, q), (r0, e), (r1, e))], 0.05, o)
    g.turned(gilt, c, -0.32, [(0.20, 47.80), (0.24, 47.92), (0.13, 48.05), (0.21, 48.20), (0.24, 48.32), (0.13, 48.50), (0.07, 48.85), (0.045, 49.0), (0.09, 49.06), (0.03, 49.13)], 12)
    g.turned(iron, c, -0.32, [(0.022, 49.1), (0.022, 49.45), (0.07, 49.52), (0.02, 49.6), (0.014, 50.15)], 8)
    g.block(gilt, c - 0.42, c + 0.30, -0.335, -0.305, 49.72, 49.90)
    # the little balcony before the gable's door
    g.turned(yellow, c, 0.0, [(0.12, 42.35), (0.45, 42.62), (0.90, 42.95), (1.08, 43.05), (1.08, 43.18), (1.02, 43.18)], 16, half=True, flat=0.85)
    for q in np.linspace(0.05, math.pi - 0.05, 19):
        s, o = c + 1.02 * math.cos(q), 0.86 * math.sin(q)
        belly = 0.07 * math.sin(q) if 0.3 < q < 2.8 else 0
        limb(iron, [(*g.at(s, o, 43.16), 0.012, 0.012), (*g.at(s, o + belly, 43.45), 0.012, 0.012), (*g.at(s, o, 43.95), 0.012, 0.012)], 2, 5)
    limb(iron, [(*g.at(c + 1.02 * math.cos(q), 0.86 * math.sin(q), 43.97), 0.024, 0.02) for q in np.linspace(0.05, math.pi - 0.05, 13)], 1, 6, side=(0, 0, 1))
    # the oriel, two floors of it on a corbel, under its copper cap
    g.bay(yellow, c, [(0.25, 0.12, 32.9), (0.70, 0.42, 33.2), (1.25, 0.85, 33.75), (1.72, 1.12, 34.0), (1.76, 1.16, 34.18), (1.66, 1.05, 34.2), (1.66, 1.05, 37.70), (1.78, 1.18, 37.74), (1.78, 1.18, 37.98),
                      (1.68, 1.06, 38.0), (1.68, 1.06, 38.42), (1.76, 1.15, 38.45), (1.76, 1.15, 38.62), (1.64, 1.03, 38.64), (1.64, 1.03, 40.72), (1.74, 1.13, 40.76), (1.80, 1.22, 41.0), (1.86, 1.28, 41.12)])
    g.bay(copper, c, [(1.88, 1.30, 41.12), (1.88, 1.30, 41.18), (1.72, 1.16, 41.42), (1.36, 0.88, 41.68), (0.80, 0.48, 41.86), (0.1, 0.1, 41.93)])
    g.cut(yellow, [(c - 1.12, 40.9), (c + 1.12, 40.9), (c + 1.12, 41.05), (c, 41.62), (c - 1.12, 41.05)], 0.9, 1.34)
    for z, h in ((34.75, 2.45), (38.75, 1.80)):
        round_top = z < 36
        shape = arch(c, z, 1.16, h) if round_top else [(c - 0.58, z), (c + 0.58, z), (c + 0.58, z + h), (c - 0.58, z + h)]
        frame = arch(c, z - 0.1, 1.44, h + 0.26) if round_top else [(c - 0.74, z - 0.1), (c + 0.74, z - 0.1), (c + 0.74, z + h + 0.16), (c - 0.74, z + h + 0.16)]
        g.cut(yellow, frame, 0.9, 1.05)
        g.cut(pane, shape, 0.9, 1.075)
        for a, b, y0, y1 in ((-0.03, 0.03, z, z + h * 0.72), (-0.58, 0.58, z + h * 0.68, z + h * 0.68 + 0.07)):
            g.block(pale, c + a, c + b, 0.95, 1.10, y0, y1)
        for k in (1, -1):                                     # a narrow light and a round one in each slanting side
            for y0, y1 in ((z + 0.1, z + 1.35), (z + 1.62, z + 1.96)):
                p = [g.at(c + k * u, o, y) for u, o, y in ((1.55, 0.62, y0), (1.18, 0.93, y0), (1.18, 0.93, y1), (1.55, 0.62, y1))]
                pane.add(p, [(0, 1, 2, 3) if k > 0 else (3, 2, 1, 0)])
    # No. 7: its cornice, the two turrets of the middle part with a curved gable between them, the lantern on the roof
    h = Front((23.9, -22.6), (49.4, -16.6))
    for z0, z1, o in ((41.9, 42.08, 0.10), (42.9, 43.12, 0.20), (43.12, 43.42, 0.55), (43.42, 43.62, 0.74)):
        h.block(pale, 0, h.long, -0.1, o, z0, z1)
    h.block(slate, 0, h.long, -0.1, 0.80, 43.62, 43.68)
    for i in range(int(h.long / 0.55)):
        h.block(pale, 0.15 + 0.55 * i, 0.38 + 0.55 * i, 0, 0.46, 42.86, 43.12)
    h.block(pale, 0, h.long, -0.1, 0.12, 28.2, 28.45)
    for c in (8.70, 13.90):
        for s in (c - 0.78, c + 0.78):
            h.block(pale, s - 0.27, s + 0.27, -0.1, 0.22, 28.4, 42.9)
            h.block(pale, s - 0.36, s + 0.36, -0.1, 0.34, 42.3, 42.75)
        h.block(pale, c - 1.22, c + 1.22, -1.7, 0.92, 43.12, 43.62)
        h.block(pale, c - 1.05, c + 1.05, -1.6, 0.62, 43.62, 44.25)
        h.block(pale, c - 0.86, c + 0.86, -1.45, 0.42, 44.25, 46.05)
        for s in (c - 0.92, c + 0.92):                       # a column at each corner
            for o in (0.50, -1.50):
                h.turned(pale, s, o, [(0.17, 44.25), (0.17, 44.38), (0.125, 44.42), (0.115, 45.75), (0.17, 45.85), (0.18, 45.95)], 10)
        for s in (c - 0.33, c + 0.33):
            h.cut(pane, arch(s, 44.45, 0.40, 1.35), 0.38, 0.435)
        for o in (-0.95, -0.15):
            h.block(pane, c - 0.875, c + 0.875, o - 0.2, o + 0.2, 44.5, 45.7)
        h.block(pale, c - 1.14, c + 1.14, -1.75, 0.76, 46.0, 46.18)
        h.block(pale, c - 1.24, c + 1.24, -1.85, 0.86, 46.18, 46.32)
        h.cut(pale, [(c - 1.1, 46.32), (c + 1.1, 46.32), *((c + 1.1 * math.cos(q), 46.32 + 0.52 * math.sin(q)) for q in np.linspace(0.12, math.pi - 0.12, 9))], 0.3, 0.72)
        h.block(pale, c - 0.62, c + 0.62, -1.12, 0.18, 46.32, 47.02)
        h.cut(pale, [(c - 0.78, 47.02), (c + 0.78, 47.02), (c, 47.42)], -1.25, 0.32)
        h.block(slate, c - 0.60, c + 0.60, -1.10, 0.16, 47.02, 47.45, 0.38)
        h.turned(pale, c, -0.47, [(0.24, 47.35), (0.15, 47.45), (0.10, 47.55), (0.21, 47.66), (0.22, 47.76), (0.08, 47.88), (0.08, 47.95), (0.02, 48.05)], 12)
    c = 11.30
    top = [(c + 1.55 * math.cos(q), 43.62 + 1.75 * math.sin(q) ** 0.8) for q in np.linspace(0, math.pi, 15)]
    h.cut(pale, top, -0.55, 0.40)
    h.cut(pane, [(c + 0.42 * math.cos(q), 44.42 + 0.5 * math.sin(q)) for q in np.linspace(0, math.tau, 16, endpoint=False)], 0.35, 0.43)
    # the lantern stands 3.1 m behind the front, on the axis of the turrets: that is where the picture's line of sight crosses it
    o = -3.1
    rows = [(2.35, 43.0), (2.05, 44.6), (1.70, 46.3), (1.42, 47.7), (1.30, 48.5)]
    slate.grid([[h.at(c + a * r, o + b * r, z) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for r, z in rows])
    h.block(pale, c - 1.42, c + 1.42, o - 1.42, o + 1.42, 48.5, 48.68)
    h.block(pale, c - 1.52, c + 1.52, o - 1.52, o + 1.52, 48.68, 48.80)
    for a in (-1, 1):                                         # the balustrade
        for q in np.linspace(-1.34, 1.34, 12):
            for u, v in ((a * 1.38, q), (q, a * 1.38)):
                h.block(pale, c + u - 0.05, c + u + 0.05, o + v - 0.05, o + v + 0.05, 48.8, 49.42)
        h.block(pale, c - 1.46, c + 1.46, o + a * 1.38 - 0.09, o + a * 1.38 + 0.09, 49.42, 49.52)
        h.block(pale, c + a * 1.38 - 0.09, c + a * 1.38 + 0.09, o - 1.46, o + 1.46, 49.42, 49.52)
    for q in np.arange(8) * math.pi / 4 + math.pi / 8:
        h.turned(pale, c + 0.74 * math.cos(q), o + 0.74 * math.sin(q), [(0.13, 48.8), (0.13, 49.0), (0.095, 49.05), (0.095, 50.35), (0.14, 50.45)], 8)
    h.turned(slate, c, o, [(0.42, 48.8), (0.42, 50.45)], 10)
    h.turned(pale, c, o, [(0.86, 50.42), (0.98, 50.55), (1.10, 50.62), (1.10, 50.72), (0.90, 50.80)], 8)
    h.turned(slate, c, o, [(0.98, 50.80), (0.70, 51.0), (0.42, 51.18), (0.34, 51.25)], 8)
    h.turned(gilt, c, o, [(0.36, 51.25), (0.46, 51.42), (0.47, 51.60), (0.36, 51.80), (0.17, 51.94), (0.06, 52.02), (0.09, 52.10), (0.02, 52.2), (0.012, 52.65)], 14)
    return [(yellow, YELLOW), (pale, PALE), (copper, COPPER), (slate, SLATE), (gilt, GILT), (pane, PANE), (iron, IRON)]


# ---------- the sky each corner sees, and the file ----------
def rays(n):
    out = []
    for i in range(n):
        z, a = math.sqrt((i + 0.5) / n), i * 2.399963
        r = math.sqrt(1 - z * z)
        out.append((r * math.cos(a), r * math.sin(a), z))
    return out


def assemble(parts, angle, reach=5.0, samples=72, ground=True, turned=(), out=0.0):
    """parts: [(object or Mesh, kind)]. Corners split where faces meet hard, each with its normal and its open sky. turned: the
    kinds whose faces look the right way already. out: metres in from its corners where a face looks for the sky; a corner sunk
    into its neighbour looks from further in, or both ends of a pier under a beam would leave all of it black."""
    pos, nor, kind, tri, faces = [], [], [], [], []
    for part, k in parts:
        o = from_mesh(part, "part") if isinstance(part, Mesh) else part
        me = o.data
        if k >= YELLOW and k not in turned:                                       # slabs and boxes are set down either way round: turn them all outward
            b = bmesh.new()
            b.from_mesh(me)
            bmesh.ops.recalc_face_normals(b, faces=b.faces)
            b.to_mesh(me)
            b.free()
        smooth = angle.get(k, 40)
        bpy.context.view_layer.objects.active = o
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        me.set_sharp_from_angle(angle=math.radians(smooth))
        me.calc_loop_triangles()
        seen = {}
        base = len(pos)
        co = [v.co for v in me.vertices]
        normals = [tuple(n.vector) for n in me.corner_normals]
        for t in me.loop_triangles:
            q = []
            for li in t.loops:
                vi, n = me.loops[li].vertex_index, normals[li]
                key = (vi, tuple(round(c * 24) for c in n))
                if key not in seen:
                    seen[key] = len(pos) - base
                    pos.append(tuple(co[vi]))
                    nor.append(n)
                    kind.append(k)
                q.append(seen[key] + base)
            tri.append(q)
        bpy.data.objects.remove(o)
    p, n = np.array(pos), np.array(nor)
    faces = [tuple(t) for t in tri]
    if ground:
        g = len(p)
        q = 14.0
        inner = [(RIM * math.cos(a) / math.cos(math.pi / 8), RIM * math.sin(a) / math.cos(math.pi / 8), 0) for a in (math.pi / 8 + i * math.pi / 4 for i in range(8))] if ground == "pit" else None
        if inner:
            outer = [(q * math.cos(a), q * math.sin(a), 0) for a in (math.pi / 8 + i * math.pi / 4 for i in range(8))]
            verts, extra = [*map(tuple, p), *inner, *outer], [(g + i, g + (i + 1) % 8, g + 8 + (i + 1) % 8, g + 8 + i) for i in range(8)]
        else:
            verts, extra = [*map(tuple, p), (-q, -q, 0), (q, -q, 0), (q, q, 0), (-q, q, 0)], [(g, g + 1, g + 2, g + 3)]
    else:
        verts, extra = [*map(tuple, p)], []
    tree = BVHTree.FromPolygons(verts, faces + extra)
    dirs, sky = rays(samples), np.zeros(len(p))
    # In the pit walls and floor meet at every corner: there the sky is looked for a hand's breadth out on the faces themselves.
    at, way = p.copy(), None
    if ground == "pit" or out:
        t = np.array(tri)
        middle, many = np.zeros_like(p), np.zeros(len(p))
        for c in range(3):
            np.add.at(middle, t[:, c], p[t].mean(1))
            np.add.at(many, t[:, c], 1)
        way = middle / np.maximum(many, 1)[:, None] - p
        long = np.linalg.norm(way, axis=1, keepdims=True)
        at += way * np.minimum(0.25, (out or 0.09) / np.maximum(long, 1e-6))
    for i in range(len(p)):
        v = Vector(n[i]).normalized()
        a = v.orthogonal().normalized()
        b = v.cross(a)
        o, free = Vector(at[i]) + v * 0.012, 0.0
        if out:
            for share in (0.0, 0.12, 0.25, 0.5, 0.8):
                o = Vector(at[i] + way[i] * share) + v * 0.012
                sunk = [tree.ray_cast(o, a * x + b * y + v * z, reach) for x, y, z in dirs[::5]]
                if sum(h[0] is not None and h[1].dot(h[0] - o) > 0 for h in sunk) * 3 < len(sunk):
                    break
        for x, y, z in dirs:
            hit = tree.ray_cast(o, a * x + b * y + v * z, reach)
            free += 1 if hit[0] is None else min(1, hit[3] / reach) ** 0.6 * 0.6
        sky[i] = free / samples
    return p, n, sky, np.array(kind), np.array(tri)


def write(path, meshes, unit=1000):
    blob = MAGIC + struct.pack("<I", len(meshes))
    body = b""
    for p, n, sky, kind, tri in meshes:
        assert len(p) < 65536 and np.abs(p).max() * unit < 32767
        order = np.c_[p[:, 0], p[:, 2], -p[:, 1]]              # three.js: y up
        normal = np.c_[n[:, 0], n[:, 2], -n[:, 1]]
        blob += struct.pack("<II", len(p), tri.size)
        body += np.c_[np.round(order * unit), kind].astype("<i2").tobytes()
        body += np.c_[np.round(normal * 127), np.round(np.clip(sky, 0, 1) * 127)].astype("<i1").tobytes()
        idx = tri.astype("<u2").tobytes()
        body += idx + b"\0" * (-len(idx) % 4)
    data = gzip.compress(blob + body, 9, mtime=0)
    path.write_bytes(data)
    return len(data)


# ---------- a look before it goes out ----------
LOOK = {BRONZE: ((0.022, 0.030, 0.027), 0.42, 0.7), STONE: ((0.030, 0.030, 0.031), 0.38, 0.0), GRANITE: ((0.30, 0.285, 0.26), 0.8, 0.0),
        WATER: ((0.10, 0.30, 0.27), 0.05, 0.0), IRON: ((0.012, 0.035, 0.028), 0.5, 0.0), FOAM: ((0.8, 0.85, 0.86), 0.6, 0.0),
        YELLOW: ((0.76, 0.57, 0.24), 0.9, 0.0), PALE: ((0.58, 0.49, 0.39), 0.9, 0.0), COPPER: ((0.12, 0.42, 0.34), 0.7, 0.0), SLATE: ((0.30, 0.33, 0.34), 0.6, 0.0),
        GILT: ((0.75, 0.48, 0.12), 0.35, 0.8), PANE: ((0.03, 0.035, 0.04), 0.1, 0.0)}


def preview(folder, meshes, views=None):
    for i, (p, n, sky, kind, tri) in enumerate(meshes):
        me = bpy.data.meshes.new("shown")
        me.from_pydata([tuple(q) for q in p], [], [tuple(t) for t in tri])
        for k, (c, rough, metal) in LOOK.items():
            mat = bpy.data.materials.new(f"look{k}")
            mat.use_nodes = True
            b = mat.node_tree.nodes["Principled BSDF"]
            b.inputs["Base Color"].default_value = (*c, 1)
            b.inputs["Roughness"].default_value = rough
            b.inputs["Metallic"].default_value = metal
            me.materials.append(mat)
        nth = {k: j for j, k in enumerate(LOOK)}
        me.polygons.foreach_set("material_index", [nth[int(kind[t[0]])] for t in tri])
        me.polygons.foreach_set("use_smooth", [True] * len(tri))
        me.normals_split_custom_set_from_vertices([tuple(q) for q in n])
        o = bpy.data.objects.new("shown", me)
        o.location.x = 40 * i
        bpy.context.collection.objects.link(o)
    scene = bpy.context.scene
    world = bpy.data.worlds.new("sky")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.55, 0.68, 0.9, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.9
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle = 4.0, 0.01
    sun.rotation_euler = (0.75, 0.25, 2.3)
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera, scene.render.engine = cam, "CYCLES"
    scene.cycles.samples, scene.cycles.use_denoising = 24, False
    scene.view_settings.view_transform = "Standard"
    for name, eye, at, lens, size in views or (("ban-side", (7.5, -18, 1.7), (0.4, 0, 5.4), 38, (900, 1000)), ("ban-front", (13, -8, 1.7), (0.3, 0, 5.6), 38, (900, 1000)),
                                      ("ban-close", (5.6, -11.0, 7.6), (0.5, 0, 8.1), 42, (1000, 1000)), ("well", (31.2, 2.0, 1.65), (40, 0, -0.6), 26, (1200, 800)),
                                      ("houses", (55, -24, 8.5), (82.5, 1.5, 20.3), 52, (1500, 1000)), ("bay", (70, -20, 12), (76.5, 1.0, 17.5), 62, (900, 1100))):
        cam.location = eye
        cam.rotation_euler = (Vector(at) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = lens
        scene.render.resolution_x, scene.render.resolution_y = size
        scene.render.filepath = str(folder / f"{name}.png")
        bpy.ops.render.render(write_still=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=Path("web/models"))
    ap.add_argument("--preview", type=Path)
    a = ap.parse_args(sys.argv[1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="cycles")

    animal, man, thin, blanket = Mesh(), Mesh(), Mesh(), Mesh()
    horse(animal)
    rider(man)
    tack(thin)
    cloth(blanket)
    figures = [cast_in_one(animal, "horse", 0.013, 3, 5600), cast_in_one(man, "rider", 0.009, 2, 5200), from_mesh(thin, "tack"), from_mesh(blanket, "cloth")]
    for o in figures:                                          # life size, then as large as the bronze, onto the pedestal
        o.data.transform(Matrix.Translation((0.05, 0, (PEDESTAL + 0.10) * SQUEEZE[2])) @ Matrix.Diagonal((*HORSE, 1)))
    base, tablet, plate = Mesh(), Mesh(), Mesh()
    pedestal(base)
    plaque(tablet)
    plate.grid([[(x, y, z) for x, y in rounded(2.0, 0.62, 0.30)] for z in (PEDESTAL - 0.02, PEDESTAL + 0.11)])
    words = lettering([("BAN", 3.18, 0.36), ("JELAČIĆ", 2.66, 0.235), ("1848", 2.12, 0.30)])
    for q in (base, tablet, plate, words):
        q.v = [tuple(c * k for c, k in zip(p, SQUEEZE, strict=True)) for p in q.v]
    ban = assemble([*((o, BRONZE) for o in figures), (plate, BRONZE), (tablet, BRONZE), (words, BRONZE), (base, STONE)], {BRONZE: 55, STONE: 24})
    stone, water, iron, foam = Mesh(), Mesh(), Mesh(), Mesh()
    well(stone, water, iron, foam)
    pit = assemble([(stone, GRANITE), (water, WATER), (iron, IRON), (foam, FOAM)], {GRANITE: 35, WATER: 30, IRON: 45, FOAM: 180}, ground="pit")
    front = assemble(houses(), {k: 35 for k in range(12)}, reach=3.0, ground=False)
    for name, q in (("ban", ban), ("well", pit), ("houses", front)):
        print(name, len(q[0]), "corners", len(q[4]), "triangles, tallest", round(q[0][:, 2].max(), 2))
    a.out.mkdir(parents=True, exist_ok=True)
    print(f"trg {write(a.out / 'trg.bin.gz', [ban, pit, front]) / 1024:.0f} KB")
    if a.preview:
        a.preview.mkdir(parents=True, exist_ok=True)
        preview(a.preview, [ban, pit, front])


if __name__ == "__main__":
    main()
