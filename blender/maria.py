"""The column of the Virgin Mary with the fountain and the four angels before Zagreb Cathedral, for the real look.

    $S/bin/python blender/maria.py --data <ara3d-data/assets> --out web/models [--cache DIR] [--only mary,faith] [--preview DIR]

Anton Dominik Fernkorn's gilded figures on Hermann Bolle's column. Modelled by eye to the photograph the map shows on the
monument's card (LBM1948, CC BY-SA 4.0). Its heights and widths were read off that picture in metres: the octagon of the
steps, seen square on, gives the distance it was taken from (about 24 m) and with it the scale; the corners of the two
houses behind give its bearing (329 degrees), and with it the way the column faces: the cathedral's door. Of the four angels it shows
two, the one with crossed hands and the one with the cross; the other two are of the same cut, with poses of our own. No
drawing, no scan. The bodies are MakeHuman's (CC0, see blender/people.py), the drapery Blender's cloth.

Local frame, metres: x to the front, towards the cathedral's door, y to the left, z up, the origin on the pavement.
"""
from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bpy  # isort: skip
import numpy as np
from mathutils import Matrix, Vector, kdtree
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
from cathedral import corners, open_sky, split, write  # noqa: E402
from drapery import Posed, collider, fall, pour, profile, ripples, shawl, solid, thick, tube, turn  # noqa: E402
from people import Data  # noqa: E402
from trg import Mesh, from_mesh, limb, modify, spline  # noqa: E402


ROUND = 184                       # corners round a gown


def slices(p, zs):
    """The trunk's own middle and half-measures at some heights, the arms left out."""
    v = p.v[(p.arm < 0.35) & (p.region < 200)]
    out = []
    for z in zs:
        s = v[np.abs(v[:, 2] - z) < 0.025]
        lo, hi = s[:, :2].min(0), s[:, :2].max(0)
        out.append((*(lo + hi) / 2, *(hi - lo) / 2))
    return np.array(out)


def gown(p, seed, belt, neck, hem=0.0, full=0.36, folds=0.10, bow=0.0):
    """A long gown, girt at `belt`: laid round the trunk in folds, then let fall."""
    zs = [neck, neck - 0.05, neck - 0.13, (neck + belt) / 2, belt + 0.05, belt, belt - 0.05, belt - 0.16]
    s = slices(p, zs)
    ease = [0.010, 0.018, 0.02, 0.03, 0.03, 0.006, 0.02, 0.045]
    deep = [0.0, 0.03, 0.06, 0.10, 0.12, 0.07, 0.10, folds]
    k = [(z, x, y, a + e, b + e, f) for z, (x, y, a, b), e, f in zip(zs, s, ease, deep, strict=True)]
    x, y = s[-1][:2]
    for t in (0.35, 0.7, 1.0):
        z = zs[-1] * (1 - t) + hem * t
        k.append((z, x * (1 - t) + 0.02 * t, y * (1 - t), k[7][3] * (1 - t) + full * 0.80 * t, k[7][4] * (1 - t) + full * t, folds * (1 + 0.5 * t)))
    rows = profile(k, 112)
    m = tube(rows, ROUND, seed, ((5, .5), (8, .8), (13, 1.0), (19, .9), (29, .7), (41, .4)), sway=bow, clear=p.v[(p.arm < 0.35) & (p.region < 200) & (p.v[:, 2] < belt - 0.1)])
    pins = np.zeros(len(m.v))
    for i, r in enumerate(rows):
        if i < 1 or abs(r[0] - belt) < 0.012:
            pins[i * ROUND:(i + 1) * ROUND] = 1
    return m, pins


def strands(p, long=0.10, seed=1, n=17):
    """Waved hair parted over the brow, drawn back past the ears, loose at the nape."""
    m, rng = Mesh(), np.random.default_rng(seed)
    v = p.v[p.region == 0]
    c = Vector((v.min(0) + v.max(0)) / 2) + Vector((0, 0, 0.02))
    skull = BVHTree.FromPolygons([tuple(q) for q in p.v], [tuple(f) for f in p.faces[np.isin(p.region[p.faces], (0, 1)).all(1)]])
    r0 = p.turned["head"]

    def on(across, down, off):
        """A point over the skull: degrees round from the brow, degrees down from the crown."""
        a, b = math.radians(across), math.radians(down)
        d = r0 @ Vector((math.sin(b) * math.cos(a), math.sin(b) * math.sin(a), math.cos(b)))
        hit = skull.ray_cast(c, d, 0.3)
        return c + d * ((hit[3] if hit[0] is not None else 0.10) + off)
    for side in (-1, 1):
        for i in range(n):
            u, k, wave = i / (n - 1), [], rng.uniform(0, math.tau)
            for t in np.linspace(0, 1, 7):
                across = 12 + 165 * u + (62 * (1 - u) ** 1.5) * t ** 0.7 + 5 * math.sin(7 * t + wave)
                k.append((*on(side * across, 14 + (74 + 22 * u) * t, 0.008 + 0.005 * math.sin(9 * t + wave)), 0.013, 0.015))
            tail = Vector(k[-1][:3])
            for t in (0.35, 0.7, 1.0):
                k.append((tail.x - 0.02 * t + 0.010 * math.sin(6 * t + wave), tail.y + side * 0.022 * t + 0.010 * math.cos(6 * t + wave), tail.z - long * t, 0.014, 0.014 - 0.005 * t))
            limb(m, k, 4, 8, side=(0.2, 0.9 * side, 0.4))
    return m, c, None


def cord(p, belt):
    """The girdle: two turns of cord."""
    m = Mesh()
    (x, y, a, b), = slices(p, [belt])
    for h in (0.008, -0.010):
        ring = [(x + (a + 0.014) * math.cos(q), y + (b + 0.014) * math.sin(q), belt + h + 0.004 * math.sin(3 * q)) for q in np.linspace(0, math.tau, 25)]
        limb(m, [(*q, 0.009, 0.009) for q in ring], 2, 6, side=(0, 0, 1))
    return m


def sleeves(p, wide=0.050, long=0.92, seed=5):
    """Sleeves standing off the arms, open at the wrist."""
    m = Mesh()
    for i, s in enumerate("LR"):
        a, b, c = (p.at[f"{n}.{s}"] for n in ("arm", "fore", "hand"))
        fold = ripples(np.random.default_rng(seed + i), ((3, 1), (5, .8), (7, .6)))
        ends = [(a.lerp(b, t), r) for t, r in ((0.02, 0.066), (0.35, 0.060), (0.75, 0.056))] + [(b, 0.056)] + [(b.lerp(c, t * long), 0.055 + (wide - 0.055) * t) for t in (0.4, 0.75, 1.0)]
        limb(m, [(*(q - Vector((0, 0, max(0, r - 0.045) * 0.7))), r, r * 1.1) for q, r in ends], 7, 26, side=(0.6, 0.0, 0.8),
             ripple=lambda q, t, f=fold: 0.10 * (0.3 + t) * f(q + 1.2 * math.sin(7 * t)) + 0.05 * math.sin(26 * t + 2 * math.cos(q)) * (1 - abs(2 * t - 1)))  # noqa: B023
    return m


def cross(p, tall, wide, bar, up, side):
    """A plain cross of square bars from p along `up`, its arms along `side`."""
    m, up = Mesh(), Vector(up).normalized()
    side = (Vector(side) - up * up.dot(Vector(side))).normalized()
    deep = up.cross(side)
    for c, a, h, w in ((p + up * tall / 2, up, tall / 2, side), (p + up * tall * 0.72, side, wide / 2, up)):
        v = [c + a * h * i + w * bar * j + deep * bar * k for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
        f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        out = (v[3] - v[1]).cross(v[0] - v[1]).dot(v[0] - v[4]) > 0          # a box turned inside out would be poured as nothing
        m.add(v, f if out else [q[::-1] for q in f])
    return m


def wing(p, side, spread=0.42, seed=2):
    """One folded wing: long pinions, a second row, and two of small feathers over the bone."""
    m, rng = Mesh(), np.random.default_rng(seed)
    root = Vector((p.at["chest"].x - 0.10, side * 0.045, p.at["arm.L"].z - 0.10))
    out = Vector((-0.62, side * spread, 0)).normalized()
    back = Vector((0, 0, 1)).cross(out).normalized() * side
    at = lambda u, v, o=0.0: root + out * u + Vector((0, 0, v)) + back * o  # noqa: E731
    bone = spline([(0.0, 0.0), (0.07, 0.19), (0.17, 0.30), (0.27, 0.25), (0.33, 0.08)], 12)
    on = lambda t: bone[min(len(bone) - 1, int(t * (len(bone) - 1)))]  # noqa: E731
    limb(m, [(*at(*on(t), 0.004), 0.030 - 0.010 * t, 0.034 - 0.010 * t) for t in np.linspace(0, 1, 7)], 4, 10, side=tuple(back))
    for row, (n, t0, t1, l0, l1, w, o) in enumerate(((7, 0.42, 1.0, 0.52, 0.92, 0.046, -0.008), (7, 0.05, 0.98, 0.32, 0.58, 0.044, 0.010), (7, 0.05, 0.97, 0.20, 0.34, 0.044, 0.026), (8, 0.06, 0.95, 0.11, 0.17, 0.038, 0.040))):
        for i in range(n):
            f = i / (n - 1)
            u, v = on(t0 + (t1 - t0) * f)
            long = l0 + (l1 - l0) * f ** 0.8 + rng.uniform(-0.01, 0.01)
            a = 0.10 - 0.34 * f + 0.16 * (row == 3)
            knots = [(*at(u + math.sin(a) * long * t - 0.10 * f * long * t * t, v - math.cos(a) * long * t, o - 0.02 * t), 0.008, w * k)
                     for t, k in ((0, 0.6), (0.3, 1.0), (0.7, 0.95), (0.92, 0.62), (1.0, 0.22))]
            limb(m, knots, 3, 8, side=tuple(back + out * 0.42))
    return m


def robed(d, name, spec, pose, seed, belt=1.13, full=0.30, wings=True, extra=None, hood=False, over=True):
    p = Posed(d, spec, pose)
    trunk, floor = collider(from_mesh(p.part(p.arm < 0.5), "trunk")), collider(from_mesh(slab(1.5, -0.02), "floor"))
    m, pins = gown(p, seed, belt=belt, neck=p.at["neck"].z - (0.045 if hood else 0.02), full=full, folds=0.20)
    robe = fall(m, pins, "gown", frames=40, bend=0.12, shrink=-0.10, gap=0.003)
    bpy.data.objects.remove(trunk)
    robe = collider(robe)
    hair, *_ = strands(p, long=0.08 if hood else 0.13, seed=seed)
    head = p.v[p.region == 0]
    c = (head.min(0) + head.max(0)) / 2
    whole, arms = collider(from_mesh(p.part(p.region < 200), "whole")), collider(from_mesh(sleeves(p, seed=seed), "arms"))
    z = lambda n: p.at[n].z  # noqa: E731
    parts = []
    if hood:
        rows = [(c[0] - 0.005, c[1], c[2] + 0.015, 26, 0.106, 0.142, 0.05, 0.1), (c[0] - 0.012, c[1], c[2], 55, 0.110, 0.146, 0.09, 0.3),
                (c[0] - 0.03, c[1] * 0.7, c[2] - 0.10, 80, 0.125, 0.115, 0.13, 0.5), (-0.02, 0, z("arm.L") + 0.055, 88, 0.19, 0.12, 0.19, 0.4),
                (0.0, 0, z("arm.L") - 0.08, 90, 0.29, 0.17, 0.20, 0.7), (0.0, 0, z("fore.L"), 90, 0.36, 0.19, 0.17, 0.9),
                (0.0, 0, z("hand.L"), 90, 0.38, 0.21, 0.16, 1.0), (0.0, 0, 0.62, 90, 0.35, 0.23, 0.10, 1.2), (0.0, 0, 0.20, 90, 0.33, 0.24, 0.02, 1.3)]
        cloak, _ = shawl(rows, 124, 104, seed + 8, 0.17, ((2, .4), (3.5, .9), (5.5, 1.0), (8, .8), (12, .5)))
        pins = np.zeros(len(cloak.v))
        pins[:248][np.tile(np.abs(np.linspace(-1, 1, 124)) < 0.66, 2)] = 1
        parts.append(thick(fall(cloak, pins, "mantle", frames=36, bend=0.10, shrink=-0.08, gap=0.003), 0.013))
    elif over:                                                   # the tunic's upper half falls over the girdle as far as the hips
        s = slices(p, [z("neck") - 0.03, z("arm.L") - 0.02, belt + 0.06, belt - 0.08, belt - 0.26])
        rows = profile([(h, x, y, a + e, b + e, f) for h, (x, y, a, b), e, f in zip((z("neck") - 0.03, z("arm.L") - 0.02, belt + 0.06, belt - 0.08, belt - 0.26), s, (0.02, 0.035, 0.05, 0.07, 0.10), (0.05, 0.10, 0.16, 0.20, 0.24), strict=True)], 44)
        m = tube(rows, 160, seed + 4, ((4, .6), (7, 1.0), (11, .9), (17, .5)))
        pins = np.zeros(len(m.v))
        pins[:320] = 1
        parts.append(thick(fall(m, pins, "tunic", frames=30, bend=0.10, shrink=-0.10, gap=0.003), 0.013))
    for o in (whole, floor, arms):
        bpy.data.objects.remove(o)
    parts += [solid(robe, ROUND), from_mesh(p.part(p.region < 200), "body"), from_mesh(hair, "hair"), from_mesh(sleeves(p, seed=seed), "sleeves"), from_mesh(cord(p, belt), "cord")]
    if wings:
        parts += [from_mesh(wing(p, s), "wing") for s in (-1, 1)]
    if extra:
        parts.append(from_mesh(extra(p), "extra"))
    return pour(parts, name, 0.0062, 1, 80000)


def mary(d):
    return robed(d, "mary", dict(sex="female", age=0.0, weight=-0.35, muscle=0, height=0.45),
                 {"hips": turn(tilt=-4), "spine": turn(lean=-3, tilt=5), "chest": turn(lean=2, tilt=2), "neck": turn(lean=10, yaw=5), "head": turn(lean=14, yaw=10, tilt=6),
                  "arm.L": (0.12, 0.40, -0.90), "fore.L": (0.52, 0.40, -0.76), "hand.L": turn(),
                  "arm.R": (0.06, -0.34, -0.93), "fore.R": (0.34, -0.20, -0.92),
                  "thigh.L": (0.0, 0.05, -1), "shin.L": (-0.05, 0.02, -1), "thigh.R": (0.46, -0.12, -0.88), "shin.R": (-0.30, -0.02, -0.95), "foot.R": (0.80, -0.20, -0.56)},
                 3, belt=1.20, wings=False, hood=True)


ANGEL = dict(sex="female", age=0.0, weight=-0.25, muscle=0.1, height=0.35)
STAND = {"hips": turn(tilt=3), "spine": turn(lean=-2, tilt=-4), "chest": turn(lean=2),
         "thigh.R": (0.0, -0.05, -1), "shin.R": (-0.05, -0.02, -1), "thigh.L": (0.34, 0.10, -0.93), "shin.L": (-0.24, 0.03, -0.97), "foot.L": (0.84, 0.20, -0.50)}
SWAP = {**STAND, "hips": turn(tilt=-3), "spine": turn(lean=-2, tilt=4), "thigh.L": (0.0, 0.05, -1), "shin.L": (-0.05, 0.02, -1),
        "thigh.R": (0.34, -0.10, -0.93), "shin.R": (-0.24, -0.03, -0.97), "foot.R": (0.84, -0.20, -0.50)}


def humility(d):
    return robed(d, "humility", ANGEL, {**STAND, "neck": turn(lean=6), "head": turn(lean=8, yaw=-8, tilt=-4), "arm.L": (0.16, 0.26, -0.95), "fore.L": (0.68, -0.52, -0.50),
                                        "arm.R": (0.16, -0.26, -0.95), "fore.R": (0.72, 0.52, -0.42)}, 21)


def faith(d):
    def held(p):
        up = Vector((0.26, 0.42, 0.82)).normalized()
        return cross(p.at["hand.L"] + Vector((0.055, 0.015, 0.02)) - up * 0.34, 0.64, 0.27, 0.017, up, (0.55, 0.35, -0.6))
    return robed(d, "faith", ANGEL, {**SWAP, "neck": turn(lean=4, yaw=8), "head": turn(lean=8, yaw=14, tilt=3), "arm.L": (0.14, 0.36, -0.92), "fore.L": (0.70, -0.16, 0.66),
                                     "arm.R": (0.16, -0.24, -0.95), "fore.R": (0.70, 0.62, -0.10)}, 22, extra=held)


def hope(d):
    return robed(d, "hope", ANGEL, {**STAND, "neck": turn(lean=-4), "head": turn(lean=-10, yaw=6), "arm.L": (0.24, 0.24, -0.94), "fore.L": (0.62, -0.52, 0.58),
                                    "arm.R": (0.24, -0.24, -0.94), "fore.R": (0.62, 0.52, 0.58)}, 23)


def innocence(d):
    return robed(d, "innocence", ANGEL, {**SWAP, "neck": turn(lean=6, yaw=-4), "head": turn(lean=10, yaw=-10, tilt=5), "arm.L": (0.14, 0.34, -0.93), "fore.L": (0.62, 0.10, -0.76),
                                         "arm.R": (0.22, -0.26, -0.94), "fore.R": (0.56, 0.62, 0.52)}, 24)


def slab(r, z):
    m = Mesh()
    m.add([(-r, -r, z), (r, -r, z), (r, r, z), (-r, r, z)], [(0, 1, 2, 3)])
    return m


FIGURES = {"mary": mary, "humility": humility, "faith": faith, "hope": hope, "innocence": innocence}


# ---------- the column ----------
STONE, GILT, CARVED, MARBLE, DIAPER, PANEL, BRONZE, WATER, SETTS, SPRAY = 0, 4, 7, 8, 9, 10, 11, 12, 13, 14   # as web/cathedral.js has them
UNIT = 0.0005
EIGHTH = math.tau / 8
M: dict[int, Mesh] = {}
FINE = True


def put(kind):
    return M.setdefault(kind, Mesh())


def lathe(kind, prof, n, turn=0.0, c=(0, 0), cap=False):
    """(half width, height) up an octagon (n = 8, measured to its flats) or a round."""
    k = 1 / math.cos(math.pi / n) if n == 8 else 1
    put(kind).grid([[(c[0] + r * k * math.cos(turn + math.tau * j / n), c[1] + r * k * math.sin(turn + math.tau * j / n), z) for j in range(n)] for r, z in prof], cap=cap)


def octagon(kind, prof, **kw):
    lathe(kind, prof, 8, turn=EIGHTH / 2, **kw)


def round_(kind, prof, n=32, **kw):
    lathe(kind, prof, n if FINE else 12, **kw)


def torus(r, z, t, bulge=1.0, n=5):
    """A round moulding between z and z + t."""
    n = n if FINE else 2
    return [(r + bulge * t / 2 * math.sin(math.pi * i / n), z + t / 2 - t / 2 * math.cos(math.pi * i / n)) for i in range(n + 1)]


def leaf(kind, at, out, up, w, tall, curl):
    """A leaf standing on a moulding, its tip curling over."""
    side = up.cross(out)
    m, rows = put(kind), []
    for t in ((0, 0.35, 0.7, 0.92, 1.0) if FINE else (0, 1.0)):
        o = curl * t ** 2.2
        z = tall * (t if t < 0.9 else 0.86 + 0.02 * (1 - t))
        half = w / 2 * (0.72 + 0.6 * t - 1.0 * t ** 3)
        rows.append([at + out * (o - 0.012) + up * z - side * half, at + out * (o + 0.018) + up * z, at + out * (o - 0.012) + up * z + side * half])
    m.grid(rows, closed=False, cap=False)


def leaves(kind, r, z, tall, curl, per):
    """A row of leaves round an octagon."""
    for i in range(8):
        out = Vector((math.cos(i * EIGHTH), math.sin(i * EIGHTH), 0))
        side, long = Vector((-out.y, out.x, 0)), 2 * r * math.tan(EIGHTH / 2)
        for j in range(per):
            leaf(kind, out * r + side * long * ((j + 0.5) / per - 0.5) + Vector((0, 0, z)), out, Vector((0, 0, 1)), long / per * 0.98, tall, curl)


def ball(kind, c, r, n=8):
    rows = [[(c[0] + r[0] * math.cos(a) * math.cos(b), c[1] + r[1] * math.cos(a) * math.sin(b), c[2] + r[2] * math.sin(a)) for b in (math.tau * j / n for j in range(n))]
            for a in np.linspace(-1.45, 1.45, n * 3 // 4)]
    put(kind).grid(rows)


def capital():
    round_(CARVED, [(0.318, 10.28), *torus(0.322, 10.30, 0.05), (0.318, 10.36), (0.325, 10.50), (0.355, 10.68), (0.40, 10.86)], 24)
    up = Vector((0, 0, 1))
    for n, z, tall, curl, w, r, turn_ in ((16, 10.35, 0.17, 0.035, 0.115, 0.322, 0.5), (8, 10.42, 0.30, 0.13, 0.17, 0.335, 0.0), (8, 10.50, 0.28, 0.12, 0.15, 0.36, 0.5)) if FINE else ((8, 10.42, 0.36, 0.13, 0.24, 0.335, 0.0),):
        for i in range(n):
            q = math.tau * (i + turn_) / n
            out = Vector((math.cos(q), math.sin(q), 0))
            leaf(CARVED, out * r + up * z, out, up, w, tall, curl)
    for i in range(8 if FINE else 0):                            # heads of angels under the corners, volutes between
        q = (i + 0.5) * EIGHTH
        out = Vector((math.cos(q), math.sin(q), 0))
        ball(CARVED, out * 0.465 + up * 10.80, (0.058, 0.058, 0.075))
        for s in (-1, 1):
            ball(CARVED, out * 0.452 + Vector((-out.y, out.x, 0)) * 0.062 * s + up * 10.79, (0.036, 0.036, 0.055), 6)
    octagon(MARBLE, [(0.40, 10.86), (0.455, 10.90), (0.468, 10.90), (0.468, 11.00), (0.445, 11.03), (0.41, 11.06), (0.40, 11.12), (0.355, 11.20), (0.335, 11.22), (0.330, 11.25),
                     (0.330, 11.50), (0.35, 11.54), (0.345, 11.56), (0.36, 11.72), (0.425, 11.74), (0.425, 11.82), (0.36, 11.86), (0.0, 11.87)])
    leaves(CARVED, 0.350, 11.55, 0.19, 0.065, 3 if FINE else 1)


def shaft():
    n = 40
    round_(MARBLE, [(0.375, 7.76), (0.345, 7.80), *[(0.340 - 0.020 * t ** 1.6, 7.80 + 2.50 * t) for t in (np.linspace(0, 1, 6) if FINE else (0, 1))]], n)
    round_(MARBLE, [(0.355, 7.62), *torus(0.360, 7.64, 0.06), (0.372, 7.72), (0.375, 7.76)], n)
    round_(DIAPER, [(0.362, 6.42), (0.355, 7.62)], n)
    round_(MARBLE, [(0.47, 6.10), *torus(0.455, 6.10, 0.12, 1.1), (0.425, 6.23), (0.405, 6.27), *torus(0.395, 6.28, 0.09), (0.375, 6.38), (0.362, 6.42)], n)
    for i in range(24 if FINE else 0):                           # the wreath on the lowest ring
        q = math.tau * i / 24
        out = Vector((math.cos(q), math.sin(q), 0))
        leaf(CARVED, out * 0.50 + Vector((0, 0, 6.12)), out, (Vector((0, 0, 0.35)) + Vector((-out.y, out.x, 0)) * (1 if i % 2 else -1)).normalized(), 0.085, 0.13, 0.02)
    octagon(MARBLE, [(0.60, 3.89), (0.60, 4.02), (0.655, 4.06), (0.665, 4.14), (0.640, 4.20), (0.615, 4.24), (0.60, 4.36), (0.585, 4.44), (0.570, 4.48)])
    octagon(PANEL, [(0.570, 4.48), (0.570, 5.42)])
    octagon(MARBLE, [(0.570, 5.42), (0.585, 5.45), (0.60, 5.68), (0.665, 5.70), (0.665, 5.78), (0.60, 5.84), (0.56, 5.90), (0.535, 5.98), (0.525, 6.06), (0.47, 6.10)])
    leaves(CARVED, 0.585, 5.46, 0.25, 0.075, 4 if FINE else 1)
    octagon(MARBLE, [(0.90, 2.24), (0.86, 2.26), (0.82, 2.40), (0.78, 2.52), (0.78, 2.60), (0.735, 2.66), (0.71, 2.76), (0.675, 2.84), (0.66, 2.90), (0.655, 3.62), (0.70, 3.80), (0.755, 3.82), (0.755, 3.89), (0.60, 3.92)])
    leaves(CARVED, 0.660, 3.62, 0.21, 0.075, 5 if FINE else 1)


def block(kind, a, r0, r1, w, prof):
    """An arm of the pedestal at the bearing a, from r0 out to r1 and w to either side; prof: (how much larger, height)."""
    c, s = math.cos(a), math.sin(a)
    put(kind).grid([[(x * c - y * s, x * s + y * c, z) for x, y in ((r0 - (g if r0 > 0.8 else 0), -w - g), (r1 + g, -w - g), (r1 + g, w + g), (r0 - (g if r0 > 0.8 else 0), w + g))] for g, z in prof])


def pedestal():
    base = [(0.10, 0.40), (0.10, 0.84), *[(g - 0.0, z) for g, z in torus(0.045, 0.84, 0.14, 0.9, 4)], (0.05, 0.99), (0.035, 1.06), (0.0, 1.16), (0.0, 1.90)]
    top = [(0.02, 1.92), (0.03, 2.04), (0.085, 2.05), (0.095, 2.12), (0.07, 2.15), (0.10, 2.17), (0.10, 2.235), (0.0, 2.25)]
    octagon(MARBLE, [(0.93 + g, z) for g, z in base + top])
    drop = Vector((0, 0, -1))
    for i in range(8):
        if i % 2:                                                # between the arms the frieze runs on along the middle block
            out = Vector((math.cos(i * EIGHTH), math.sin(i * EIGHTH), 0))
            side = Vector((-out.y, out.x, 0))
            for j in range(5 if FINE else 0):
                leaf(CARVED, out * 0.95 + side * (j - 2) * 0.115 + Vector((0, 0, 2.05)), out, drop, 0.10, 0.13, 0.022)
            continue
        a = i * EIGHTH
        block(MARBLE, a, 0.6, 1.60, 0.35, base + top)
        block(MARBLE, a, 1.22 - 0.26, 1.22 + 0.26, 0.26, [(0.11, 2.23), (0.11, 2.36), (0.08, 2.38), (0.075, 2.43), (0.035, 2.50), (0.0, 2.56), (0.0, 2.90), (0.02, 2.92), (0.035, 2.96), (0.085, 2.99), (0.085, 3.06), (0.05, 3.10)])
        block(GILT, a, 1.22 - 0.21, 1.22 + 0.21, 0.21, [(0.0, 3.09), (0.0, 3.14)])
        c, s = math.cos(a), math.sin(a)
        spin = lambda x, y, z: Vector((x * c - y * s, x * s + y * c, z))  # noqa: B023, E731
        if FINE:
            for u, n, face in ((1.62, 6, 0), (0.37, 7, 1), (0.37, 7, -1)):
                for j in range(n):
                    t = (j - (n - 1) / 2) * 0.115
                    q, o = ((spin(u, t, 2.05), spin(1, 0, 0)) if face == 0 else (spin(1.24 + t, u * face, 2.05), spin(0, face, 0)))
                    leaf(CARVED, q, o, drop, 0.10, 0.13, 0.022)
        # the masks: a face in acanthus, a gilt ring over it, the water out of its mouth
        rough = ripples(np.random.default_rng(40 + i), ((5, 1), (9, .8), (14, .7)))
        grain = lambda q, t, f=rough: 0.16 * f(q + 5 * t) + 0.08 * math.sin(31 * t + 3 * q)  # noqa: E731
        limb(put(BRONZE), [(*spin(1.62, 0, z), wide, deep) for z, wide, deep in ((1.86, 0.075, 0.045), (1.76, 0.125, 0.075), (1.62, 0.145, 0.090), (1.47, 0.125, 0.095), (1.33, 0.080, 0.070), (1.22, 0.035, 0.035))],
             5 if FINE else 1, 20 if FINE else 6, side=tuple(spin(0, 1, 0)), ripple=grain if FINE else None)
        if FINE:
            ball(BRONZE, spin(1.705, 0, 1.63), (0.030, 0.030, 0.050), 6)
            for s_ in (-1, 1):
                ball(BRONZE, spin(1.69, 0.045 * s_, 1.68), (0.026, 0.026, 0.020), 6)
            limb(put(GILT), [(*spin(1.66, 0.075 * math.cos(q), 1.87 + 0.075 * math.sin(q)), 0.018, 0.018) for q in np.linspace(-0.4, math.pi + 0.4, 9)], 2, 7, side=tuple(spin(1, 0, 0)))
        jet = [(1.70 + 1.55 * t, 1.55 + 0.06 * t - 0.93 * t * t) for t in np.linspace(0, 1, 9 if FINE else 4)]
        limb(put(SPRAY), [(*spin(r, 0.004 * math.sin(9 * r), z), 0.011 + 0.010 * k, 0.012 + 0.012 * k) for k, (r, z) in zip(np.linspace(0, 1, len(jet)), jet, strict=True)], 2 if FINE else 1, 6 if FINE else 4, side=tuple(spin(0, 1, 0)))


def basin():
    n = 96 if FINE else 24
    wide = lambda q: min(1.0, 0.972 / max(0.5, math.cos((q + EIGHTH / 2) % (2 * EIGHTH) - EIGHTH / 2 - EIGHTH)))  # noqa: E731  flat between the arms, round before them
    ring = lambda r, z: [(r * wide(q) * math.cos(q), r * wide(q) * math.sin(q), z) for q in (math.tau * j / n for j in range(n))]  # noqa: E731
    put(MARBLE).grid([ring(r, z) for r, z in ((4.30, 0.50), (4.30, 0.60), (4.305, 0.655), *((4.18 + 0.17 * math.cos(q), 0.735 + 0.095 * math.sin(q)) for q in np.linspace(-0.7, 3.6, 9 if FINE else 4)), (4.00, 0.55), (4.00, 0.45))], cap=False)
    put(WATER).grid([ring(4.02, 0.63), ring(2.6, 0.63), ring(0.8, 0.63)], cap=False)
    octagon(STONE, [(5.66, -0.6), (5.66, 0.31), (5.70, 0.32), (5.70, 0.485), (5.68, 0.50), (4.0, 0.50)])
    # the setts lie on the city's own ground: web/maria.js lets them down on it, so they need corners to bend at
    k = 64 if FINE else 24
    flat = lambda r, q: r / math.cos((q + EIGHTH / 2) % EIGHTH - EIGHTH / 2)  # noqa: E731
    put(SETTS).grid([[(flat(r, q) * math.cos(q), flat(r, q) * math.sin(q), z) for q in (math.tau * j / k for j in range(k))]
                     for r, z in ((8.24, -0.5), (8.24, 0.07), (8.22, 0.085), (8.02, 0.085), (8.00, 0.06), (7.2, 0.055), (6.4, 0.05), (5.55, 0.04))], cap=False)


def globe():
    k = 12 if FINE else 5
    round_(GILT, [(0.385 * math.cos(q), 11.84 + 0.30 * math.sin(q)) for q in np.linspace(0, 1.5, k)], 28)
    horn = [(0.10 + 0.03 * math.cos(q), 0.50 * math.sin(q), 12.16 - 0.30 * math.cos(q) + 0.02) for q in np.linspace(-1.75, 1.75, 15)]
    limb(put(GILT), [(x, y, z, 0.050 * math.cos(q / 1.12) + 0.006, 0.035 * math.cos(q / 1.12) + 0.005) for (x, y, z), q in zip(horn, np.linspace(-1.75, 1.75, 15), strict=True)], 2 if FINE else 1, 8 if FINE else 4, side=(0, 0.3, 1))


def halo(c, r=0.185):
    ax, up = Vector((0.92, 0.12, -0.36)).normalized(), Vector((0.36, 0, 0.92))
    up = (up - ax * ax.dot(up)).normalized()
    side = ax.cross(up)
    at = lambda q, k=1.0: c + (up * math.cos(q) + side * math.sin(q)) * r * k  # noqa: E731
    limb(put(GILT), [(*at(q), 0.0045, 0.0045) for q in np.linspace(0, math.tau, 25 if FINE else 9)], 1, 5 if FINE else 3, side=tuple(ax))
    for i in range(12 if FINE else 0):
        q = math.tau * i / 12
        o, u, v = at(q), (at(q, 1.2) - at(q)).normalized(), None
        v = ax.cross(u)
        pts = [o + (u * math.cos(e) + v * math.sin(e)) * (0.024 if j % 2 == 0 else 0.010) for j, e in ((j, math.pi * j / 5) for j in range(10))]
        put(GILT).add([*pts, o + ax * 0.010, o - ax * 0.010], [(j, (j + 1) % 10, 10) for j in range(10)] + [((j + 1) % 10, j, 11) for j in range(10)])


# ---------- put together ----------
def cast(d, name, cache):
    """A figure in full, life size: (corners, triangles), from the cache if it is there."""
    path = cache / f"{name}.npz" if cache else None
    if path and path.exists():
        z = np.load(path)
        return z["v"], z["f"]
    o = FIGURES[name](d)
    me = o.data
    me.calc_loop_triangles()
    v = np.array([q.co for q in me.vertices])
    f = np.array([t.vertices for t in me.loop_triangles])
    bpy.data.objects.remove(o)
    if path:
        np.savez_compressed(path, v=v, f=f)
    return v, f


def set_down(figure, tris, scale, where, a):
    """A figure of so many triangles in its place, with the full one's own normals: the folds stay in the light."""
    v, f = figure
    full = Mesh()
    full.add(v, f)
    o = from_mesh(full, "full")
    o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
    n = np.array([q.vector for q in o.data.vertex_normals])
    tree = kdtree.KDTree(len(v))
    for i, q in enumerate(v):
        tree.insert(q, i)
    tree.balance()
    modify(o, "DECIMATE", ratio=tris / len(f))
    me = o.data
    me.calc_loop_triangles()
    p = np.array([q.co for q in me.vertices])
    t = np.array([q.vertices for q in me.loop_triangles])
    own = np.array([q.vector for q in me.vertex_normals])
    m = np.zeros_like(p)
    for i, q in enumerate(p):                                    # from the same side of the cloth only, and a few of them
        near = np.array([n[j] for _, j, _ in tree.find_n(q, 4)])
        near = near[near @ own[i] > 0.35]
        m[i] = near.sum(0) if len(near) else own[i]
    m /= np.linalg.norm(m, axis=1)[:, None]
    bpy.data.objects.remove(o)
    r = np.array(Matrix.Rotation(a, 3, "Z"))
    return (p * scale) @ r.T + np.array(where), m @ r.T, np.full(len(p), GILT), t


def evened(p, tri, kind, sky):
    """A corner sunk in other stone sees no sky and drags a dark wedge over the face it ends: it takes the light of the face's open corners.
    Corners that share a place and a face then agree, so a flat stone is shaded evenly."""
    stone = np.isin(kind, (MARBLE, STONE, SETTS, PANEL, DIAPER))
    out = sky.copy()
    for _ in range(3):
        low = stone & (out < 0.40)
        total, count = np.zeros(len(p)), np.zeros(len(p))
        for a, b in ((0, 1), (1, 2), (2, 0), (1, 0), (2, 1), (0, 2)):
            q = tri[:, b][~low[tri[:, b]]]
            to = tri[:, a][~low[tri[:, b]]]
            np.add.at(total, to, out[q])
            np.add.at(count, to, 1)
        fix = low & (count > 0)
        out[fix] = np.maximum(out[fix], 0.80 * total[fix] / count[fix])
    # corners at one height on a face of the octagon (or on a ring) are lit alike
    ring = {}
    for i in np.flatnonzero(stone):
        ring.setdefault((kind[i], round(p[i, 2] / 0.004), round(math.hypot(p[i, 0], p[i, 1]) / 0.03)), []).append(i)
    for same in ring.values():
        out[same] = 0.35 * out[same] + 0.65 * out[same].mean()
    return out


def build(fine, figures):
    global FINE
    FINE = fine
    M.clear()
    for part in (basin, pedestal, shaft, capital, globe):
        part()
    top = figures["mary"][0][:, 2].max()
    mary_ = 2.20 / top
    v = figures["mary"][0]
    crown = v[v[:, 2] > top - 0.10].mean(0) * mary_
    halo(Vector((crown[0] - 0.03, crown[1], 12.10 + crown[2] - 0.02)))
    sets = [corners(M, UNIT, lambda k: 50 if k in (CARVED, BRONZE, GILT, SPRAY) else 28)]
    sets.append(set_down(figures["mary"], 17000 if fine else 700, mary_, (0.02, 0, 12.09), 0))
    for i, name in enumerate(("faith", "hope", "innocence", "humility")):       # round from the front, which looks at the cathedral
        a = i * math.pi / 2
        sets.append(set_down(figures[name], 7500 if fine else 380, 0.885, (1.22 * math.cos(a), 1.22 * math.sin(a), 3.13), a))
    p, n, kind, tri = (np.concatenate([s[k] + (sum(len(q[0]) for q in sets[:i]) if k == 3 else 0) for i, s in enumerate(sets)]) for k in range(4))
    mesh = p, n, evened(p, tri, kind, open_sky(p, n, tri, 40 if fine else 20, 1.6, 0.012)), kind, tri
    print("near" if fine else "far", len(p), "corners", len(tri), "triangles, top %.2f m" % p[:, 2].max(), {k: len(m.f) for k, m in sorted(M.items())}, flush=True)
    return mesh


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, required=True)
    ap.add_argument("--out", type=Path, default=Path("web/models"))
    ap.add_argument("--cache", type=Path)
    ap.add_argument("--only", help="cast these figures into the cache and stop")
    ap.add_argument("--preview", type=Path)
    a = ap.parse_args(sys.argv[1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="cycles")
    d = Data(a.data)
    if a.cache:
        a.cache.mkdir(parents=True, exist_ok=True)
    figures = {n: cast(d, n, a.cache) for n in (a.only.split(",") if a.only else FIGURES)}
    if a.only:
        return
    for name, fine in (("maria-near", True), ("maria", False)):
        mesh = build(fine, figures)
        print(name, "%.0f KB" % (write(a.out / f"{name}.bin.gz", split(mesh), UNIT) / 1024), flush=True)
        if fine and a.preview:
            preview(a.preview, mesh)


LOOK = {STONE: (0.66, 0.62, 0.54), GILT: (0.85, 0.55, 0.13), CARVED: (0.52, 0.50, 0.46), MARBLE: (0.70, 0.69, 0.66), DIAPER: (0.60, 0.58, 0.55), PANEL: (0.58, 0.57, 0.54),
        BRONZE: (0.07, 0.14, 0.12), WATER: (0.05, 0.12, 0.12), SETTS: (0.20, 0.20, 0.20), SPRAY: (0.9, 0.95, 1.0)}


def preview(folder, mesh):
    """The photograph's own view, and three closer ones."""
    p, n, _, kind, tri = mesh
    me = bpy.data.meshes.new("shown")
    me.from_pydata([tuple(q) for q in p], [], [tuple(t) for t in tri])
    for k in range(max(LOOK) + 1):
        mat = bpy.data.materials.new(f"look{k}")
        mat.use_nodes = True
        b = mat.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = (*LOOK.get(k, (1, 0, 1)), 1)
        b.inputs["Roughness"].default_value = 0.36 if k == GILT else 0.75
        b.inputs["Metallic"].default_value = 0.6 if k == GILT else 0
        me.materials.append(mat)
    me.polygons.foreach_set("material_index", [int(kind[t[0]]) for t in tri])
    me.polygons.foreach_set("use_smooth", [True] * len(tri))
    me.normals_split_custom_set_from_vertices([tuple(q) for q in n])
    scene = bpy.context.scene
    scene.collection.objects.link(bpy.data.objects.new("shown", me))
    from_mesh(slab(60, 0.0), "ground")
    world = bpy.data.worlds.new("sky")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.35, 0.5, 0.9, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.7
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle = 4.0, 0.01
    sun.rotation_euler = Vector((0.35, -1.0, 1.1)).to_track_quat("Z", "Y").to_euler()
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera, scene.render.engine = cam, "CYCLES"
    scene.cycles.samples, scene.cycles.use_denoising = 12, False
    scene.view_settings.view_transform = "Standard"
    q = -EIGHTH                                                  # the photographer stood between the front and the right-hand angel
    for name, far, up, to, lens, size in (("photo", 23.7, 1.6, 5.6, 46, (912, 1280)), ("angels", 9.5, 2.6, 3.2, 40, (1000, 900)), ("mary", 11.0, 12.0, 12.6, 75, (760, 1000))):
        cam.location = (far * math.cos(q), far * math.sin(q), up)
        cam.rotation_euler = (Vector((0, 0, to)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = lens
        scene.render.resolution_x, scene.render.resolution_y = size
        scene.render.filepath = str(folder / f"maria-{name}.png")
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
