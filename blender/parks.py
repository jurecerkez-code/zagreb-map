"""What makes Zagreb's green horseshoe: King Tomislav on his horse (Robert Frangeš-Mihanović, set up in 1947), and on
Zrinjevac the music pavilion (1891), the Mushroom (Hermann Bollé's fountain) and the Twins, for the real look.

    $S/bin/python blender/parks.py --out web/models [--preview DIR]

Measured: the steps and the shaft under the king (5.8 x 8.8 m and 2.0 x 5.0 m) and the pavilion's octagon and height come
from the city's own 3D model. The rest is modelled by eye: the king to the photograph on his card (Diego Delso, CC BY-SA
3.0), whose upright lines are upright, so that heights could be read off it against the people on the steps; the pavilion to
its general type, an iron one of its time. The fountains' basins are OpenStreetMap's outlines (47 and 132 square metres);
that the Mushroom swells like its name and that the Twins are plain and loud is all that was to be read about them, so its
proportions and their jets are guesses. The horse is the ban's own (blender/trg.py), held straighter.

The file is blender/trg.py's: x to the front, y to the left, z up, the origin on the pavement.
"""
from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import bpy  # isort: skip
import numpy as np
from mathutils import Matrix, Vector
from trg import BRONZE, FOAM, GILT, GRANITE, SLATE, WATER, Mesh, assemble, box, cast_in_one, from_mesh, horse, limb, preview, spline, tack, write

RED, CREAM = 12, 13                         # polished red granite; iron painted a light stone colour
SHAFT, STEPS = 7.30, 1.05                   # metres: the top of the granite, the two steps
HORSE = (1.86, 1.80, 1.92)


def king(m):
    """Bare arms and legs, a short tunic, a cloak to the horse's croup, a crown and a full beard; the right arm holds out the
    sceptre, the left hand rests on his hip."""
    for s in (1, -1):
        limb(m, [(-0.02, 0.10 * s, 1.60, 0.125, 0.150), (0.17, 0.25 * s, 1.55, 0.112, 0.128), (0.34, 0.350 * s, 1.40, 0.084, 0.098), (0.33, 0.385 * s, 1.24, 0.066, 0.080),
                 (0.27, 0.392 * s, 1.09, 0.070, 0.084), (0.23, 0.392 * s, 0.92, 0.046, 0.050), (0.24, 0.392 * s, 0.86, 0.044, 0.048)], n=16)
        limb(m, [(0.20, 0.392 * s, 0.835, 0.042, 0.042), (0.32, 0.405 * s, 0.775, 0.044, 0.034), (0.43, 0.412 * s, 0.735, 0.030, 0.020)], 4, 12)      # the foot hangs, toes down
        limb(m, [(-0.02, 0.11 * s, 1.62, 0.150, 0.165), (0.13, 0.225 * s, 1.60, 0.140, 0.155), (0.235, 0.29 * s, 1.52, 0.128, 0.142)], 4, 18,
             ripple=lambda q, t: 0.05 * math.sin(9 * q) * t)                                                                                        # the tunic's skirt
    limb(m, [(-0.02, 0, 1.52, 0.235, 0.225), (-0.02, 0, 1.63, 0.200, 0.180), (-0.01, 0, 1.74, 0.176, 0.146), (0.02, 0, 1.88, 0.200, 0.160), (0.035, 0, 2.03, 0.240, 0.172),
             (0.00, 0, 2.15, 0.205, 0.124), (0.00, 0, 2.23, 0.088, 0.086), (0.015, 0, 2.30, 0.070, 0.076)], n=26)
    for s in (1, -1):
        limb(m, [(0.155, 0.06 * s, 2.04, 0.075, 0.035), (0.165, 0.12 * s, 1.98, 0.080, 0.036), (0.13, 0.17 * s, 1.95, 0.04, 0.02)], 3, 12)           # the breast
        for i in range(3):
            limb(m, [(0.150, 0.045 * s, 1.88 - 0.07 * i, 0.034, 0.022), (0.150, 0.075 * s, 1.88 - 0.07 * i, 0.026, 0.016)], 2, 8)
    limb(m, [(0.035, 0, 2.33, 0.074, 0.088), (0.035, 0, 2.43, 0.092, 0.114), (0.025, 0, 2.54, 0.095, 0.120), (0.005, 0, 2.60, 0.075, 0.092)], 5, 20)
    limb(m, [(0.140, 0, 2.505, 0.014, 0.012), (0.170, 0, 2.452, 0.019, 0.017), (0.150, 0, 2.430, 0.016, 0.010)], 3, 10)
    limb(m, [(0.120, 0, 2.415, 0.075, 0.030), (0.135, 0, 2.360, 0.074, 0.040), (0.140, 0, 2.290, 0.050, 0.034), (0.135, 0, 2.235, 0.016, 0.014)], 4, 14,
         ripple=lambda q, t: 0.08 * math.sin(7 * q + 4 * t))                                                                                       # the beard
    for i in range(9):
        q = -1.45 + 0.3625 * i
        limb(m, [(-0.03, 0.100 * math.sin(q), 2.585, 0.030, 0.026), (-0.085, 0.108 * math.sin(q), 2.48, 0.034, 0.034), (-0.090, 0.105 * math.sin(q), 2.34, 0.030, 0.030), (-0.075, 0.095 * math.sin(q), 2.24, 0.012, 0.014)], 4, 8)
    limb(m, [(0.020, 0, 2.565, 0.108, 0.134), (0.018, 0, 2.625, 0.112, 0.138)], 2, 24)                                                             # the crown's band and its points
    for i in range(8):
        a = math.tau * i / 8
        limb(m, [(0.018 + 0.128 * math.cos(a), 0.102 * math.sin(a), 2.620, 0.034, 0.018), (0.018 + 0.134 * math.cos(a), 0.107 * math.sin(a), 2.690, 0.012, 0.010)], 2, 8, side=(-math.sin(a), math.cos(a), 0))
    # the left hand on the hip, over the cloak's edge
    limb(m, [(0.00, 0.22, 2.12, 0.096, 0.104), (-0.03, 0.34, 1.98, 0.082, 0.090), (-0.05, 0.43, 1.83, 0.068, 0.072), (0.04, 0.36, 1.76, 0.058, 0.060), (0.13, 0.25, 1.75, 0.046, 0.050),
             (0.165, 0.20, 1.76, 0.048, 0.040)], n=14)
    # the right arm out past the horse's neck, the sceptre upright in the fist
    limb(m, [(0.02, -0.21, 2.12, 0.096, 0.104), (0.12, -0.33, 2.14, 0.084, 0.092), (0.26, -0.44, 2.18, 0.068, 0.074), (0.40, -0.52, 2.28, 0.060, 0.064), (0.52, -0.57, 2.39, 0.044, 0.046), (0.575, -0.585, 2.45, 0.052, 0.054)], n=16)
    # the cloak, off both shoulders and over the horse's back
    rows, thick = [], 0.030
    path = spline([(-0.05, 2.21, 0.15), (-0.13, 2.10, 0.265), (-0.22, 1.90, 0.310), (-0.32, 1.68, 0.355), (-0.46, 1.46, 0.400), (-0.58, 1.20, 0.430), (-0.63, 0.98, 0.440)], 5)
    for i, (x, z, w) in enumerate(path):
        t = i / (len(path) - 1)
        out, back = [], []
        for j in range(33):
            q = -1 + j / 16
            fold = 0.036 * (0.25 + t) * math.cos(q * 13 + 1.6 * t)
            wrap, drop = 0.19 * (1 - t) * abs(q) ** 2.0 - 0.02 * t * abs(q), -0.36 * t * t * abs(q) ** 2.2
            p = Vector((x + wrap + fold, w * math.sin(q * 1.25) / math.sin(1.25), z + drop))
            out.append(p + Vector((-thick, 0, 0.008)))
            back.append(p + Vector((thick, 0, -0.008)))
        rows.append(out + back[::-1])
    m.grid(rows)


def sceptre(m):
    x, y = 0.60, -0.60
    limb(m, [(x, y, 1.52, 0.006, 0.006), (x, y, 1.60, 0.014, 0.014), (x, y, 2.45, 0.013, 0.013), (x, y, 2.90, 0.013, 0.013)], 2, 8)
    limb(m, [(x, y, 2.88, 0.012, 0.012), (x, y, 2.93, 0.026, 0.026), (x, y, 2.97, 0.014, 0.014), (x, y, 3.00, 0.004, 0.004)], 3, 10)


def reins(m):
    """The bridle and the breast strap; no sabre and no stirrups: he rides as a king of 925."""
    whole = Mesh()
    tack(whole)
    m.v, m.f = whole.v, whole.f
    keep = {i for i, p in enumerate(m.v) if p[0] > 0.30 and p[2] < 2.25 and abs(p[1]) < 0.30}
    m.f = [q for q in m.f if all(i in keep for i in q)]


def shaft(m):
    """Two steps, the plinth and the tall block, its joints left to the shader."""
    for x, y, z0, z1 in ((4.40, 2.92, -0.6, 0.52), (3.60, 2.20, 0.52, STEPS)):
        m.grid([[(sx * a, sy * b, z) for sx, sy in ((1, -1), (1, 1), (-1, 1), (-1, -1))] for z, a, b in ((z0, x, y), (z1 - 0.03, x, y), (z1, x - 0.03, y - 0.03))])
    m.grid([[(sx * a, sy * b, z) for sx, sy in ((1, -1), (1, 1), (-1, 1), (-1, -1))]
            for z, a, b in ((STEPS, 2.62, 1.12), (1.80, 2.62, 1.12), (1.84, 2.52, 1.03), (SHAFT - 0.32, 2.50, 1.00), (SHAFT - 0.30, 2.38, 0.88), (SHAFT, 2.36, 0.86))])


def relief(m, side):
    """Seven Croats of 925 in a row on a ledge along the shaft, half out of the stone."""
    y = side * 1.00
    box(m, (0.10, y + side * 0.15, 3.82), (4.40, 0.36, 0.16))
    rng = np.random.default_rng(925 + side)
    for i in range(7):
        x, h, out = -1.72 + 0.605 * i + rng.uniform(-0.05, 0.05), rng.uniform(2.16, 2.42), y + side * 0.15
        z = 3.90
        turn = rng.uniform(-0.05, 0.05)
        k = h / 1.75                                          # drawn for a man of 1.75 m; the bronze ones are larger than life
        limb(m, [(x, out, z, 0.20 * k, 0.12 * k), (x + turn * 0.3, out, z + 0.5 * h, 0.180 * k, 0.115 * k), (x + turn * 0.6, out + side * 0.01, z + 0.70 * h, 0.205 * k, 0.125 * k),
                 (x + turn, out, z + 0.82 * h, 0.155 * k, 0.095 * k), (x + turn, out, z + 0.86 * h, 0.055 * k, 0.05 * k)],
             4, 16, side=(1, 0, 0), ripple=lambda q, t, i=i: 0.10 * math.sin(6 * q + i) * (1 - t))
        limb(m, [(x + turn, out + side * 0.02, z + 0.86 * h, 0.065 * k, 0.07 * k), (x + turn, out + side * 0.02, z + 0.95 * h, 0.078 * k, 0.088 * k), (x + turn, out, z + h, 0.05 * k, 0.06 * k)], 3, 12, side=(1, 0, 0))
        for s in (1, -1):
            bend = rng.uniform(0.30, 0.62)
            limb(m, [(x + s * 0.17 * k, out, z + 0.78 * h, 0.055 * k, 0.06 * k), (x + s * 0.21 * k, out + side * 0.06, z + 0.62 * h, 0.05 * k, 0.05 * k),
                     (x + s * 0.21 * k * bend, out + side * 0.17, z + (0.50 + 0.12 * bend) * h, 0.04 * k, 0.04 * k)], 4, 8)


def rod(m, a, b, r):
    """A thin bar, four-sided and open at its ends: nobody ever sees them."""
    a, b = Vector(a), Vector(b)
    t = (b - a).normalized()
    u = t.orthogonal().normalized()
    w = t.cross(u)
    m.grid([[p + u * r * math.cos(q) + w * r * math.sin(q) for q in (math.tau * (j + 0.5) / 4 for j in range(4))] for p in (a, b)], cap=False)


def letters(lines, x):
    out = Mesh()
    for text, z, size in lines:
        c = bpy.data.curves.new("line", "FONT")
        c.body, c.size, c.align_x, c.extrude, c.resolution_u = text, size, "CENTER", 0.012, 1
        o = bpy.data.objects.new("line", c)
        o.matrix_world = Matrix.Translation((x, 0, z)) @ Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
        bpy.context.collection.objects.link(o)
        bpy.context.view_layer.update()
        me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        out.add([o.matrix_world @ v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
        bpy.data.objects.remove(o)
    return out


def arms(plate, gold, x):
    """The chequered shield: 25 fields, the first one dark as the photograph has it."""
    shield = [(-0.44, 0.52), (0.44, 0.52), (0.44, -0.10), (0.30, -0.36), (0.0, -0.56), (-0.30, -0.36), (-0.44, -0.10)]
    n, z0 = len(shield), 5.55
    plate.add([(x + d, y, z0 + z) for d in (0, 0.05) for y, z in shield], [tuple(range(2 * n - 1, n - 1, -1))[::-1], *((i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n))])
    for i in range(5):
        for j in range(5):
            y, z = -0.32 + 0.16 * i, 0.38 - 0.18 * j
            if (i + j) % 2 and not (j == 4 and i in (0, 4)):
                box(gold, (x + 0.055, y, z0 + z), (0.014, 0.15, 0.17))


def pavilion(cream, slate, stone, gilt):
    """Zrinjevac's: an octagon of thin iron columns on a stone base, arches of ironwork between them, a roof like a bell."""
    R, floor, spring, eave, top = 4.72, 0.95, 4.05, 5.05, 7.55
    corner = [math.pi / 8 + k * math.pi / 4 for k in range(8)]
    ring = lambda r, z: [(r * math.cos(a), r * math.sin(a), z) for a in corner]  # noqa: E731
    stone.grid([ring(r, z) for z, r in ((-0.5, 5.02), (0.12, 5.02), (0.14, 4.94), (floor - 0.16, 4.94), (floor - 0.14, 5.06), (floor, 5.06))])
    for i in range(6):                                                                             # steps up its front
        box(stone, (4.70 + 0.30 * (6 - i), 0, floor * (i + 0.5) / 6 - 0.1), (0.32, 2.4, floor * (i + 1) / 6 - floor * i / 6 + 0.35))
    for k, a in enumerate(corner):
        x, y = R * math.cos(a), R * math.sin(a)
        rows = [[(x + r * math.cos(q), y + r * math.sin(q), z) for q in (math.tau * j / 12 for j in range(12))]
                for z, r in ((floor, 0.16), (floor + 0.34, 0.16), (floor + 0.38, 0.115), (floor + 0.46, 0.13), (floor + 0.52, 0.085), (spring - 0.32, 0.070), (spring - 0.28, 0.10), (spring - 0.22, 0.082), (spring - 0.02, 0.155), (spring + 0.05, 0.155), (eave, 0.09))]
        cream.grid(rows)
        b = corner[(k + 1) % 8]
        p0, p1 = Vector((x, y, 0)), Vector((R * math.cos(b), R * math.sin(b), 0))
        d, wide = (p1 - p0).normalized(), (p1 - p0).length
        out = Vector((math.cos((a + corner[k] + math.pi / 4) / 2), math.sin((a + corner[k] + math.pi / 4) / 2), 0))
        at = lambda s, z, o=0.0: p0 + d * s + out * o + Vector((0, 0, z))  # noqa: B023, E731
        arch = [(at(wide / 2 - (wide / 2 - 0.10) * math.cos(t), spring + 0.02 + 0.74 * math.sin(t))) for t in np.linspace(0, math.pi, 15)]
        limb(cream, [(*q, 0.030, 0.034) for q in arch], 1, 6, side=tuple(out))
        for j in range(1, 14):                                                                     # bars from the arch to the beam, a ring on each second one
            q = arch[j]
            rod(cream, q, (q.x, q.y, eave - 0.08), 0.014)
        for s in (0.42, wide - 0.42):
            hoop = [at(s + 0.20 * math.cos(t), spring + 0.62 + 0.20 * math.sin(t)) for t in np.linspace(0, math.tau, 11)]
            for p, q in zip(hoop[:-1], hoop[1:], strict=True):
                rod(cream, p, q, 0.018)
        for z0, z1, o0, o1 in ((eave - 0.10, eave + 0.16, -0.06, 0.10), (eave + 0.16, eave + 0.26, -0.06, 0.26)):
            cream.add([at(s, z, o) for s in (-0.06, wide + 0.06) for o, z in ((o0, z0), (o1, z0), (o1, z1), (o0, z1))], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)])
        for j in range(7):                                                                         # the drops of the frieze
            s = wide * (j + 0.5) / 7
            cream.add([at(s - 0.05, eave + 0.16, 0.24), at(s + 0.05, eave + 0.16, 0.24), at(s, eave - 0.04, 0.24)], [(0, 1, 2), (2, 1, 0)])
        if k != 7:                                                                                 # the railing, open at the steps
            for z in (floor + 0.12, floor + 0.95):
                rod(cream, at(0.10, z), at(wide - 0.10, z), 0.026)
            for j in range(1, 20):
                s = 0.10 + (wide - 0.20) * j / 20
                rod(cream, at(s, floor + 0.12), at(s, floor + 0.95), 0.012)
    slate.grid([ring(r, z) for z, r in ((eave + 0.24, 5.10), (eave + 0.30, 5.12), (eave + 0.62, 4.40), (eave + 1.02, 3.30), (eave + 1.36, 2.20), (eave + 1.62, 1.30), (eave + 1.86, 0.78), (eave + 2.16, 0.62), (eave + 2.22, 0.80), (eave + 2.40, 0.52), (top, 0.10))])
    cream.grid([ring(r, z) for z, r in ((eave + 0.10, 0.05), (eave + 0.20, 4.80))], cap=False)       # its ceiling
    limb(gilt, [(0, 0, top - 0.1, 0.05, 0.05), (0, 0, top + 0.10, 0.12, 0.12), (0, 0, top + 0.26, 0.04, 0.04), (0, 0, top + 0.62, 0.006, 0.006)], 3, 10)


def basin(stone, water, half, r, along, n=20):
    """A long pool with round ends (half: metres from its middle to the middle of an end; r: its water's half width), or
    with half = 0 a round one: a kerb a foot high, rounded, and the water a hand under its top."""
    side = Vector((-along.y, along.x, 0))

    def ring(q, z):
        out = []
        for way in (1, -1):
            for t in np.linspace(-math.pi / 2, math.pi / 2, n):
                p = way * (along * (half + (r + q) * math.cos(t)) + side * ((r + q) * math.sin(t)))
                out.append((p.x, p.y, z))
        return out
    prof = [(0.30, -0.5), (0.30, 0.05), (0.27, 0.07), (0.27, 0.29), (0.31, 0.32), (0.31, 0.36), (0.25, 0.41), (0.10, 0.43), (-0.06, 0.43), (-0.12, 0.40), (-0.14, 0.34), (-0.14, 0.10)]
    stone.grid([ring(q, z) for q, z in prof], cap=False)
    rim = ring(-0.12, 0.27)
    water.add([*rim, (0, 0, 0.27)], [(j, (j + 1) % len(rim), len(rim)) for j in range(len(rim))])


def spout(foam, x, y, z, tall, r, seed, n=9):
    """Water thrown straight up: thin, ragged, thicker where it falls back."""
    rows = []
    for k, t in enumerate(np.linspace(0, 1, 12)):
        w = r * (0.62 + 0.75 * math.sin(math.pi * min(1, 0.15 + t)) * t) * (1 if t < 0.93 else 0.45) + (0.16 * (1 - t / 0.12) if t < 0.12 else 0)
        rows.append([(x + w * (1 + 0.22 * math.sin(3 * a + 1.9 * k + seed)) * math.cos(a), y + w * (1 + 0.20 * math.cos(2 * a - 2.3 * k + seed)) * math.sin(a), z + tall * t) for a in (math.tau * j / n for j in range(n))])
    foam.grid(rows)


def fall(foam, r0, z0, r1, z1, a, wide, n=5):
    """A thread of water from a rim down into the basin."""
    limb(foam, [(r * math.cos(a), r * math.sin(a), z, wide, wide * 0.7) for r, z in ((r0 + (r1 - r0) * (1 - (1 - t) ** 1.6), z0 + (z1 - z0) * t * t) for t in np.linspace(0, 1, n))], 1, 5)


def mushroom(stone, water, foam):
    basin(stone, water, 0.0, 3.82, Vector((1, 0, 0)), 24)
    ring = lambda r, z, n=40: [(r * math.cos(a), r * math.sin(a), z) for a in (math.tau * j / n for j in range(n))]  # noqa: E731
    prof = [(1.02, -0.3), (1.02, 0.42), (0.92, 0.50), (0.60, 0.56), (0.44, 0.70), (0.36, 1.00), (0.34, 1.35), (0.42, 1.66), (0.72, 1.86), (1.18, 1.94), (1.46, 1.95), (1.58, 2.00), (1.60, 2.08), (1.52, 2.20), (1.30, 2.38), (0.96, 2.56), (0.58, 2.68), (0.30, 2.73), (0.20, 2.80), (0.21, 2.92), (0.12, 3.00)]
    stone.grid([[(x * (1 + 0.012 * math.sin(5 * math.atan2(y, x) + 3 * z)), y * (1 + 0.012 * math.sin(5 * math.atan2(y, x) + 3 * z)), z) for x, y, z in ring(r, z)] for r, z in prof])
    spout(foam, 0, 0, 2.96, 0.62, 0.07, 1.0)
    for j in range(46):
        a = math.tau * (j + 0.35 * math.sin(7.3 * j)) / 46
        fall(foam, 1.60, 2.02, 1.74 + 0.05 * math.sin(5 * j), 0.26, a, 0.016 + 0.010 * math.sin(3.1 * j) ** 2)


def twin(stone, water, foam):
    along = Vector((0.129, -0.992, 0)).normalized()
    basin(stone, water, 4.64, 4.2, along, 18)
    for k, (d, tall) in enumerate(((-3.2, 1.9), (0, 3.1), (3.2, 1.9))):
        p = along * d
        spout(foam, p.x, p.y, 0.25, tall, 0.11 if k == 1 else 0.08, 2.0 * k)
        stone.grid([[(p.x + r * math.cos(a), p.y + r * math.sin(a), z) for a in (math.tau * j / 12 for j in range(12))] for r, z in ((0.34, 0.0), (0.34, 0.24), (0.24, 0.31), (0.10, 0.33))])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=Path("web/models"))
    ap.add_argument("--preview", type=Path)
    a = ap.parse_args(sys.argv[1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="cycles")
    animal, man, thin, staff = Mesh(), Mesh(), Mesh(), Mesh()
    horse(animal)
    king(man)
    reins(thin)
    sceptre(staff)
    figures = [cast_in_one(animal, "horse", 0.013, 3, 5600), cast_in_one(man, "king", 0.009, 2, 6000), from_mesh(thin, "tack"), from_mesh(staff, "sceptre")]
    for o in figures:
        o.data.transform(Matrix.Translation((0.05, 0, SHAFT + 0.12)) @ Matrix.Diagonal((*HORSE, 1)))
    stone, plate, people, shield, gold = Mesh(), Mesh(), Mesh(), Mesh(), Mesh()
    shaft(stone)
    plate.grid([[(sx * p, sy * q, z) for sx, sy in ((1, -1), (1, 1), (-1, 1), (-1, -1))] for z, p, q in ((SHAFT - 0.02, 2.30, 0.80), (SHAFT + 0.10, 2.30, 0.80), (SHAFT + 0.13, 2.25, 0.75))])
    for side in (1, -1):
        relief(people, side)
    arms(shield, gold, 2.51)
    words = letters([("KRALJ", 6.62, 0.30), ("TOMISLAV", 6.32, 0.30), ("CMXXV", 6.08, 0.20)], 2.505)
    tomislav = assemble([*((o, BRONZE) for o in figures), (plate, BRONZE), (cast_in_one(people, "people", 0.018, 2, 5200), BRONZE), (shield, BRONZE), (gold, GILT), (words, GILT), (stone, RED)], {BRONZE: 55, RED: 24, GILT: 30})
    cream, slate, base, gilt = Mesh(), Mesh(), Mesh(), Mesh()
    pavilion(cream, slate, base, gilt)
    music = assemble([(base, GRANITE), (cream, CREAM), (slate, SLATE), (gilt, GILT)], {GRANITE: 30, CREAM: 45, SLATE: 25, GILT: 50})
    pools = []
    for build in (twin, mushroom):
        kerb, wet, drops = Mesh(), Mesh(), Mesh()
        build(kerb, wet, drops)
        pools.append(assemble([(kerb, GRANITE), (wet, WATER), (drops, FOAM)], {GRANITE: 40, WATER: 30, FOAM: 180}, turned={GRANITE, WATER, FOAM}))
    for name, q in (("tomislav", tomislav), ("pavilion", music), ("twin", pools[0]), ("mushroom", pools[1])):
        print(name, len(q[0]), "corners", len(q[4]), "triangles, tallest", round(q[0][:, 2].max(), 2))
    a.out.mkdir(parents=True, exist_ok=True)
    print(f"parks {write(a.out / 'parks.bin.gz', [tomislav, music, *pools]) / 1024:.0f} KB")
    if a.preview:
        a.preview.mkdir(parents=True, exist_ok=True)
        import trg
        trg.LOOK |= {RED: ((0.17, 0.075, 0.055), 0.25, 0.0), CREAM: ((0.62, 0.58, 0.48), 0.5, 0.0)}
        preview(a.preview, [tomislav, music, *pools], (("king-front", (15.5, -7.5, 1.7), (0, 0, 6.6), 30, (853, 1280)), ("king-close", (8.0, -5.5, 9.0), (0.4, 0, 10.2), 40, (1000, 1000)),
                                               ("king-back", (-12, 9, 1.7), (0, 0, 6.6), 30, (800, 1100)), ("pavilion", (54, -9, 1.7), (40, 0, 3.6), 30, (1200, 900)), ("twin", (90, -9, 3.5), (80, 0, 0.8), 30, (1200, 800)), ("mushroom", (129, -7, 2.2), (120, 0, 1.3), 35, (1200, 900))))


if __name__ == "__main__":
    main()
