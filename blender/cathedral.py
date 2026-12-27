"""Zagreb Cathedral for the real look, as Schmidt and Bolle left it and as it stood until the earthquake of 22 March 2020.

    $S/bin/python blender/cathedral.py --out web/models [--preview DIR]

What is measured: the plan, every eaves and ridge height, the two spires' height and where they stand come from the
city's own 3D model (building 92547), which has the walls blank and the spires as blunt shafts. The west front is modelled
by eye to two photographs the map already shows: Kaptol from the square (VitVit, CC BY-SA 4.0), read off in metres
against those same heights, and the spires over the roofs (Bernard Gagnon, CC BY-SA 4.0). No photograph of the long sides
was at hand: their windows are the plain two-light kind of the front, set where the plan leaves room between the
buttresses. No drawing, no scan.

The plan's own frame, metres: s to the south, e into the church, the origin on the front midway between the spires; h
above the foot the city's model gives the building (32.1 m above the sea); the square lies 3.8 m below it. Two files, for near
and far. Each holds whole numbers: positions in 4 mm steps, a normal and the open sky each corner sees in bytes.
"""
from __future__ import annotations

import argparse
import gzip
import math
import struct
import sys
import time
from pathlib import Path

import bpy  # isort: skip
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
from trg import MAGIC, Mesh, from_mesh, limb, rays  # noqa: E402

STONE, SLATE, GLASS, LOUVRE, GILT, CLOCK, DOOR, CARVED = range(8)
UNIT = 0.004
FOOT = -8.0                        # walls run on below the lowest ground around them
M: dict[int, Mesh] = {}
FINE = True


def put(kind, v, f):
    M.setdefault(kind, Mesh()).add(v, f)


def at(s, e, h):
    return Vector((-e, s, h))


class Face:
    """A wall's plane: u metres to the right as one looks at it, out metres towards the onlooker, h metres up."""
    def __init__(self, s, e, ds, de):
        d = math.hypot(ds, de)
        self.n = Vector((-de / d, ds / d, 0))
        self.u = Vector((-self.n.y, self.n.x, 0))
        self.o = at(s, e, 0)

    def p(self, u, o, h):
        return self.o + self.u * u + self.n * o + Vector((0, 0, h))

    @classmethod
    def between(cls, a, b):
        """The wall from a to b, seen with a at its left end; u runs from 0 to its length."""
        f = cls(*a, 0, -1)
        d = at(*b, 0) - at(*a, 0)
        f.u, f.long = d.normalized(), d.length
        f.n = Vector((f.u.y, -f.u.x, 0))
        return f


def quad(kind, a, b, c, d):
    put(kind, [a, b, c, d], [(0, 1, 2, 3)])


def head(w, h0, h1, top, n):
    """The outline of an opening w wide about 0, from its left foot round by the right one."""
    r = w / 2
    n = n if FINE else 2
    if top == "flat":
        return [(-r, h0), (r, h0), (r, h1), (-r, h1)]
    if top == "circle":
        m, k = (h0 + h1) / 2, 4 * n
        return [(r * math.cos(q), m + r * math.sin(q)) for q in (math.tau * (i / k - 0.375) for i in range(k))]
    if top == "round":
        return [(-r, h0), (r, h0), *((r * math.cos(q), h1 - r + r * math.sin(q)) for q in np.linspace(0, math.pi, 2 * n + 1))]
    rise = min(w * 0.88, h1 - h0)                              # two arcs, each struck near the other's foot
    c = (rise * rise - r * r) / (2 * r)
    a = math.atan2(rise, c)
    right = [(-c + (c + r) * math.cos(q), h1 - rise + (c + r) * math.sin(q)) for q in np.linspace(0, a, n + 1)]
    return [(-r, h0), (r, h0), *right, *((-x, y) for x, y in right[-2::-1])]


def hole(u, w, h0, h1, top="pointed", deep=0.5, back=GLASS, splay=0.0, n=5):
    return dict(u=u, w=w, h0=h0, h1=h1, top=top, deep=deep, back=back, splay=splay, n=n)


def cuts(a, b, marks, step):
    m = sorted({round(x, 4) for x in (a, b, *(x for x in marks if a < x < b))})
    out = []
    for x, y in zip(m, m[1:], strict=False):
        k = max(1, math.ceil((y - x) / step - 1e-6))
        out += [x + (y - x) * i / k for i in range(k)]
    return [*out, b]


def wall(f, u0, u1, h0, h1, holes=(), out=0.0, kind=STONE, step=4.0):
    if not FINE:
        step = 12.0
    box = [(o["u"] - o["w"] / 2, o["u"] + o["w"] / 2, o["h0"], o["h1"]) for o in holes]
    us = cuts(u0, u1, [x for b in box for x in b[:2]], step)
    hs = cuts(h0, h1, [x for b in box for x in b[2:]], step)
    v, face, index = [], [], {}

    def at_(u, h):
        k = (round(u, 4), round(h, 4))
        if k not in index:
            index[k] = len(v)
            v.append(f.p(u, out, h))
        return index[k]
    for a, b in zip(us, us[1:], strict=False):
        for c, d in zip(hs, hs[1:], strict=False):
            x, y = (a + b) / 2, (c + d) / 2
            if not any(p < x < q and r < y < t for p, q, r, t in box):
                face.append((at_(a, c), at_(b, c), at_(b, d), at_(a, d)))
    put(kind, v, face)
    for o, (a, b, c, d) in zip(holes, box, strict=True):
        ring = [(o["u"] + x, y) for x, y in head(o["w"], o["h0"], o["h1"], o["top"], o["n"])]
        if o["top"] != "flat":                                 # the wall about the arch, corner by corner
            mid = (o["h0"] + o["h1"]) / 2
            for x0, y0 in ((a, d), (b, d), (a, c), (b, c))[: 4 if o["top"] == "circle" else 2]:
                pts = [(x, y) for x, y in ring if (x - o["u"]) * (x0 - o["u"]) >= -1e-9 and ((y - mid) * (y0 - mid) >= -1e-9 if o["top"] == "circle" else y > c + 1e-6)]
                if o["top"] == "circle":                       # the ring starts at the lower left: sort round the corner
                    pts.sort(key=lambda p: p[0])
                area = sum((p[0] - x0) * (q[1] - y0) - (q[0] - x0) * (p[1] - y0) for p, q in zip(pts, pts[1:], strict=False))
                pts = pts if area > 0 else pts[::-1]
                put(kind, [f.p(x, out, y) for x, y in ((x0, y0), *pts)], [(0, i, i + 1) for i in range(1, len(pts))])
        if o["deep"]:
            k = 1 - o["splay"]
            mid = (o["h0"] + o["h1"]) / 2 if o["top"] == "circle" else o["h0"]
            inner = [(o["u"] + (x - o["u"]) * k, mid + (y - mid) * (k if o["top"] == "circle" else 1 - o["splay"] * o["w"] / 2 / (o["h1"] - o["h0"]))) for x, y in ring]
            n = len(ring)
            va, vb = [f.p(x, out, y) for x, y in ring], [f.p(x, out - o["deep"], y) for x, y in inner]
            put(kind, [*va, *vb], [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)])
            if o["back"] is not None:
                put(o["back"], vb, [tuple(range(n))])


def slab(f, kind, poly, o0, o1, back=False):
    """An outline (u, h), anticlockwise, standing out from o0 to o1."""
    n = len(poly)
    v = [f.p(u, o, h) for o in (o1, o0) for u, h in poly]
    put(kind, v, [tuple(range(n)), *((i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)), *([tuple(range(2 * n - 1, n - 1, -1))] if back else [])])


def box(f, kind, u0, u1, o0, o1, h0, h1, top=True, bottom=False):
    v = [f.p(u, o, h) for h in (h0, h1) for u, o in ((u0, o1), (u1, o1), (u1, o0), (u0, o0))]
    put(kind, v, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), *([(4, 5, 6, 7)] if top else []), *([(3, 2, 1, 0)] if bottom else [])])


def ribbon(f, kind, pts, w, o0, o1, closed=False):
    """A bar bent along a line on the wall."""
    p = np.array(pts, float)
    n = len(p)
    d = np.array([(p[(i + 1) % n] - p[i - 1]) if closed else p[min(i + 1, n - 1)] - p[max(i - 1, 0)] for i in range(n)])
    q = np.c_[-d[:, 1], d[:, 0]] / np.linalg.norm(d, axis=1)[:, None] * w / 2
    a, b = p + q, p - q                                        # a to the left of the way, b to the right
    v = [f.p(*x) for i in range(n) for x in ((a[i][0], o1, a[i][1]), (b[i][0], o1, b[i][1]), (a[i][0], o0, a[i][1]), (b[i][0], o0, b[i][1]))]
    faces = []
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        i4, j4 = 4 * i, 4 * j
        faces += [(i4 + 1, j4 + 1, j4, i4), (i4, j4, j4 + 2, i4 + 2), (i4 + 3, j4 + 3, j4 + 1, i4 + 1)]
    put(kind, v, faces)


def course(f, u0, u1, h, tall=0.42, out=0.30, kind=STONE, wrap=True):
    """A string course: a drip below, its top sloped to shed the rain."""
    e = out if wrap else 0
    lo = [f.p(u0 - e, out, h - tall * 0.5), f.p(u1 + e, out, h - tall * 0.5), f.p(u1, 0, h - tall), f.p(u0, 0, h - tall)]
    hi = [f.p(u0 - e, out, h - tall * 0.2), f.p(u1 + e, out, h - tall * 0.2), f.p(u1, 0, h + tall * 0.25), f.p(u0, 0, h + tall * 0.25)]
    put(kind, [*lo, *hi], [(3, 2, 1, 0), (0, 1, 5, 4), (4, 5, 6, 7), (1, 2, 6, 5), (3, 0, 4, 7)])


def frieze(f, u0, u1, top, module=0.80, drop=0.78, out=0.16):
    """The little pointed arches hung under a cornice."""
    if not FINE:
        return quad(CARVED, f.p(u0, out, top - drop * 0.45), f.p(u1, out, top - drop * 0.45), f.p(u1, out, top), f.p(u0, out, top))
    k = max(1, round((u1 - u0) / module))
    m = (u1 - u0) / k
    wall(f, u0, u1, top - drop, top, [hole(u0 + (i + 0.5) * m, m * 0.74, top - drop, top - 0.16, deep=out, back=None, n=3) for i in range(k)], out=out, kind=CARVED, step=99)


def rail(f, u0, u1, h, tall=1.35, o=0.0, thick=0.26):
    """A pierced balustrade."""
    if not FINE:
        for a in (o - thick / 2, o + thick / 2):
            q = [f.p(u0, a, h), f.p(u1, a, h), f.p(u1, a, h + tall), f.p(u0, a, h + tall)]
            quad(CARVED, *(q if a > o else q[::-1]))
        return
    box(f, CARVED, u0, u1, o - thick / 2, o + thick / 2, h, h + 0.18)
    box(f, CARVED, u0, u1, o - thick / 2 - 0.04, o + thick / 2 + 0.04, h + tall - 0.24, h + tall, bottom=True)
    k = max(1, round((u1 - u0) / 0.52))
    for i in range(k):
        u = u0 + (i + 0.5) * (u1 - u0) / k
        box(f, CARVED, u - 0.085, u + 0.085, o - 0.08, o + 0.08, h + 0.18, h + tall - 0.24, top=False)
        if i:
            v = u - (u1 - u0) / k / 2
            slab(f, CARVED, [(v, h + tall - 0.60), (v + 0.20, h + tall - 0.24), (v - 0.20, h + tall - 0.24)], o - 0.06, o + 0.06, back=True)


def leaf(p, d, size):
    """A crocket: a bud curling out of an edge at p, the way d points."""
    d = Vector(d).normalized()
    side = d.cross(Vector((0, 0, 1))).normalized() * size * 0.42
    up = Vector((0, 0, size))
    put(CARVED, [p - up * 0.35, p + d * size + up * 0.30, p + side, p + up * 0.55, p - side], [(0, 2, 1), (2, 3, 1), (3, 4, 1), (4, 0, 1)])


def finial(p, size, kind=CARVED):
    """The flower on a point."""
    rows = [(0.10, -0.6), (0.14, 0.0), (0.50, 0.35), (0.16, 0.62), (0.30, 0.95), (0.03, 1.5)] if FINE and size > 0.45 else [(0.12, -0.3), (0.46, 0.35), (0.04, 1.4)]
    n = 6 if FINE and size > 0.45 else 4 if FINE else 3
    M.setdefault(kind, Mesh()).grid([[p + Vector((r * size * math.cos(q), r * size * math.sin(q), z * size)) for q in (math.tau * i / n for i in range(n))] for r, z in rows], cap=False)


def pinnacle(c, h0, w, shaft, tall, turn=0.0, buds=None, gables=True, kind=CARVED):
    """A square shaft, a gablet on each face, a tall pyramid with buds up its edges and a flower on top. c: (s, e)."""
    r = w / 2
    mid = at(*c, 0)
    ax = Vector((math.cos(turn), math.sin(turn), 0))
    ay = Vector((-ax.y, ax.x, 0))
    ring = lambda k, h: [mid + ax * x * k + ay * y * k + Vector((0, 0, h)) for x, y in ((1, -1), (1, 1), (-1, 1), (-1, -1))]  # noqa: E731
    top = h0 + shaft
    put(kind, [*ring(r, h0), *ring(r, top)], [(i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4) for i in range(4)])
    foot = r * (0.80 if gables else 1.12)
    put(kind, [*ring(foot, top - 0.02), mid + Vector((0, 0, top + tall))], [(i, (i + 1) % 4, 4) for i in range(4)])
    if gables and FINE:
        for i in range(4):
            n = (ax, ay, -ax, -ay)[i]
            t = Vector((-n.y, n.x, 0))
            a, b, p = (mid + n * r * 1.08 + t * r * x + Vector((0, 0, top + y)) for x, y in ((-1.12, -0.12 * w), (1.12, -0.12 * w), (0, 1.25 * w)))
            q = mid + n * r * 0.1 + Vector((0, 0, top + 1.25 * w))
            back = [mid + n * r * 0.55 + t * r * x + Vector((0, 0, top - 0.12 * w)) for x in (-1.12, 1.12)]
            put(kind, [a, b, p, q, *back], [(0, 1, 2), (1, 5, 3, 2), (4, 0, 2, 3), (0, 4, 5, 1)])
            if FINE and w > 0.8:
                leaf(p, n, w * 0.24)
    if FINE:
        n = buds if buds is not None else max(2, round(tall / 0.75))
        for i in range(4):
            d = (ax * (1, 1, -1, -1)[i] + ay * (-1, 1, 1, -1)[i])
            for j in range(n):
                t = (j + 0.9) / (n + 0.8)
                leaf(mid + d * foot * (1 - t) + Vector((0, 0, top + tall * t)), d, min(0.34, w * 0.30) * (1 - 0.45 * t))
    finial(mid + Vector((0, 0, top + tall - 0.1 * w)), w * 0.34 + 0.05)


def saint(f, u, h, o=0.0, tall=6.6):
    """A figure on its corbel under a canopy, against the wall."""
    k = tall / 6.6
    c = f.p(u, o + 0.42 * k, h)
    x, y = f.n, f.u
    n = 7 if FINE else 3
    ring = lambda r, z: [c + x * r * math.cos(q) + y * r * math.sin(q) + Vector((0, 0, z * k)) for q in (math.tau * i / n for i in range(n))]  # noqa: E731
    m = M.setdefault(CARVED, Mesh())
    if not FINE:
        m.grid([ring(r * k, z) for r, z in ((0.05, -0.1), (0.42, 1.0), (0.36, 2.8), (0.1, 3.4))])
        pinnacle((c.y, -c.x), h + 3.72 * k, 0.86 * k, 0.55 * k, 2.4 * k)
        return
    m.grid([ring(r * k, z) for r, z in ((0.05, -0.1), (0.26, 0.45), (0.30, 0.75), (0.46, 0.95), (0.46, 1.15))])
    robed(f, u, o + 0.42 * k, h + 1.15 * k, 2.25 * k, 0.03)
    s, e = c.y, -c.x
    turn = math.atan2(f.n.y, f.n.x)
    pinnacle((s, e), h + 3.72 * k, 0.86 * k, 0.55 * k, 2.4 * k, turn, buds=4)


def lights(f, o, n=2, bar=0.16, front=-0.12, foil=True):
    """Stone bars in an opening: its lights, each with a pointed head, and a ring above them."""
    if not FINE:
        return
    u, w, h0, h1, back = o["u"], o["w"] * (1 - o["splay"]), o["h0"], o["h1"], -o["deep"]
    spring = h1 - w * 0.88
    for i in range(1, n):
        x = u - w / 2 + w * i / n
        box(f, CARVED, x - bar / 2, x + bar / 2, back, back + 0.22, h0, spring + 0.1 * w, top=False)
    for i in range(n):
        c = u - w / 2 + w * (i + 0.5) / n
        ring = head(w / n - bar * 0.4, h0, spring + 0.42 * w / n * 2, "pointed", 3)[2:] if n > 1 else []
        if ring:
            ribbon(f, CARVED, [(c + x, y) for x, y in ring], bar * 0.8, back, back + 0.20)
    if foil and n == 2:
        r = w * 0.19
        ribbon(f, CARVED, [(u + r * math.cos(q), h1 - w * 0.42 + r * math.sin(q)) for q in np.linspace(0, math.tau, 10, endpoint=False)], bar * 0.8, back, back + 0.20, closed=True)


def corner(c, w, d, face, h0, steps, pin):
    """A buttress: boxes drawing in as they rise, each with a sloped top, and a pinnacle. steps: (top, how much it draws in)."""
    f = Face(*c, *face)
    o1 = d
    for i, (h1, back) in enumerate(steps):
        wall(f, -w / 2, w / 2, h0, h1, out=o1)
        for s in (-1, 1):
            g = [f.p(s * w / 2, o1, h0), f.p(s * w / 2, 0, h0), f.p(s * w / 2, 0, h1 + (0.9 if i < len(steps) - 1 else 2.4)), f.p(s * w / 2, max(0, o1 - back) if i < len(steps) - 1 else 0, h1 + (0.9 if i < len(steps) - 1 else 2.4)), f.p(s * w / 2, o1, h1)]
            put(STONE, g, [tuple(range(5)) if s > 0 else tuple(range(4, -1, -1))])
        n1 = max(0, o1 - back) if i < len(steps) - 1 else 0
        up = h1 + (0.92 if i < len(steps) - 1 else 2.42)
        quad(STONE, f.p(-w / 2 - 0.1, o1 + 0.1, h1), f.p(w / 2 + 0.1, o1 + 0.1, h1), f.p(w / 2 + 0.1, n1, up), f.p(-w / 2 - 0.1, n1, up))
        box(f, STONE, -w / 2 - 0.1, w / 2 + 0.1, 0, o1 + 0.1, h1 - 0.28, h1, top=False, bottom=True)
        for s in (-1, 1):
            g = [f.p(s * (w / 2 + 0.1), o1 + 0.1, h1), f.p(s * (w / 2 + 0.1), 0, h1), f.p(s * (w / 2 + 0.1), 0, up), f.p(s * (w / 2 + 0.1), n1, up)]
            put(STONE, g, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)])
        if pin:
            p = f.p(0, o1 - 0.55, 0)
            last = i == len(steps) - 1
            pinnacle((p.y, -p.x), h1 - 0.2, min(0.95, w * 0.62), 2.6 if last else 1.3, 4.2 if last else 3.3, math.atan2(f.n.y, f.n.x))
        h0, o1 = h1 + 0.9, n1
    return f


def about(f, kind, ring, edge, top, out):
    """The wall between a niche's outline and a gable's slope: edge(h) is the gable's half width. Up to its top."""
    for s in (-1, 1):
        run = sorted({(round(x * s, 5), round(y, 5)) for x, y in ring if x * s >= -1e-6}, key=lambda p: p[1])
        run = [p for i, p in enumerate(run) if i == 0 or p[0] > 1e-4 or p[1] == run[-1][1]]
        for (x0, y0), (x1, y1) in zip(run, run[1:], strict=False):
            if y1 - y0 > 1e-4:
                q = [f.p(s * x0, out, y0), f.p(s * edge(y0), out, y0), f.p(s * edge(y1), out, y1), f.p(s * x1, out, y1)]
                put(kind, q if s > 0 else q[::-1], [(0, 1, 2, 3)])
        y = run[-1][1]
        q = [f.p(0, out, y), f.p(s * edge(y), out, y), f.p(0, out, top)]
        put(kind, q if s > 0 else q[::-1], [(0, 1, 2)])


def robed(f, u, o, h, tall, sway=0.0, wings=0, seated=False):
    """A saint in a long robe, its folds and shoulders; a halo behind the head, wings on an angel."""
    k = tall / 1.75
    c = f.p(u, o, h)
    n = 12
    rows = ([(0.36, 0, 0.0), (0.34, 0.30, 0.05), (0.35, 0.62, 0.10), (0.25, 0.72, 0.0), (0.21, 0.95, -0.02), (0.25, 1.26, 0.0)] if seated
            else [(0.27, 0, 0.0), (0.24, 0.35, 0.0), (0.21, 0.75, 0.0), (0.19, 1.05, 0.0), (0.23, 1.38, 0.0)])
    top = rows[-1][1]
    rows += [(0.20, top + 0.06, 0), (0.07, top + 0.11, 0), (0.065, top + 0.15, 0), (0.10, top + 0.21, 0.01), (0.108, top + 0.29, 0.01), (0.07, top + 0.37, 0)]
    grid = []
    for j, (r, z, fwd) in enumerate(rows):
        fold = 0.13 * max(0, 1 - z / 1.1)
        grid.append([c + (f.n * (r * 0.66 * math.cos(q) + fwd) + f.u * (r * math.sin(q) + sway * z)) * k * (1 + fold * math.sin(4 * q + 0.4 * j)) + Vector((0, 0, z * k))
                     for q in (math.tau * i / n for i in range(n))])
    M[CARVED].grid(grid)
    face = top + 0.27
    slab(f, CARVED, [(u + (sway * face + 0.19 * math.cos(q)) * k, h + (face + 0.19 * math.sin(q)) * k) for q in np.linspace(0, math.tau, 12, endpoint=False)], o - 0.14 * k, o - 0.05 * k)
    for s in (-1, 1):
        limb(M[CARVED], [(*(c + (f.u * s * 0.22 + Vector((0, 0, top - 0.05))) * k), 0.07 * k, 0.075 * k), (*(c + (f.u * s * 0.24 + f.n * 0.10 + Vector((0, 0, top - 0.38))) * k), 0.055 * k, 0.06 * k),
                         (*(c + (f.u * s * 0.05 + f.n * 0.22 + Vector((0, 0, top - 0.30))) * k), 0.035 * k, 0.035 * k)], 1, 5)
    if wings:
        slab(f, CARVED, [(u + x * wings * k, h + y * k) for x, y in ((0.05, 1.15), (0.42, 1.62), (0.66, 1.50), (0.60, 0.95), (0.36, 0.42), (0.16, 0.75))][::wings], o - 0.14 * k, o - 0.04 * k)


# ---------- the west front ----------
def front():
    f = Face(0, 0, 0, -1)
    lancets = [hole(u, 2.2, 25.7, 35.3, deep=0.9, splay=0.14, n=6) for u in (-3.2, 0.0, 2.8)]
    rose = hole(0, 8.0, 15.1, 23.1, "circle", deep=1.0, splay=0.40, n=8)
    slits = [hole(u, 0.42, 29.7, 34.9, deep=0.45, back=LOUVRE, n=3) for u in (-11.7, -10.3, 10.1, 11.5)]
    small = [hole(-11.2, 0.42, 8.2, 11.0, deep=0.4, n=3), hole(-11.2, 0.42, 5.5, 7.6, "flat", 0.4), hole(10.4, 0.75, 8.2, 11.3, deep=0.4, n=3), hole(10.5, 1.1, 2.9, 4.0, "circle", 0.35, splay=0.2, n=3),
             hole(-11.4, 0.36, 19.2, 20.6, "flat", 0.4), hole(-11.4, 0.36, 15.9, 17.2, "flat", 0.4), hole(10.1, 0.36, 18.6, 20.4, "flat", 0.4), hole(10.1, 0.36, 16.2, 17.4, "flat", 0.4),
             hole(-7.3, 0.6, 7.9, 9.4, "flat", 0.4), hole(-7.9, 0.6, 3.0, 4.3, "flat", 0.4),
             *(hole(s, 1.15, -3.8, -0.4, "flat", 0.5, back=DOOR) for s in (-11.0, 10.4))]
    porch = hole(0, 9.4, FOOT, 9.9, "flat", 0, None)
    wall(f, -15.4, 15.4, FOOT, 38.9, [*lancets, rose, *slits, *small, porch])
    for o in lancets:
        lights(f, o)
        ribbon(f, CARVED, [(o["u"] + x, y) for x, y in head(2.55, 30, 35.62, "pointed", 5)[2:]], 0.24, 0, 0.16)
    # the rose: a ring of eight about one
    if FINE:
        r = 2.4
        m = 19.1
        ring = lambda x, y, q, k: [(x + q * math.cos(a), y + q * math.sin(a)) for a in np.linspace(0, math.tau, k, endpoint=False)]  # noqa: E731
        ribbon(f, CARVED, ring(0, m, 4.15, 32), 0.34, 0, 0.18, closed=True)
        ribbon(f, CARVED, ring(0, m, 3.2, 28), 0.16, -0.75, -0.32, closed=True)
        ribbon(f, CARVED, ring(0, m, 0.72, 12), 0.18, -1.0, -0.68, closed=True)
        for i in range(8):
            a = math.tau * (i + 0.5) / 8
            ribbon(f, CARVED, ring(1.62 * math.cos(a), m + 1.62 * math.sin(a), 0.58, 9), 0.15, -1.0, -0.70, closed=True)
            a += math.tau / 16
            ribbon(f, CARVED, [(0.80 * math.cos(a), m + 0.80 * math.sin(a)), (r * math.cos(a), m + r * math.sin(a))], 0.15, -1.0, -0.72)
    for h in (13.4, 24.5):
        for a, b in ((-15.4, -6.2), (5.9, 15.4)):
            frieze(f, a, b, h - 0.34)
            course(f, a, b, h, wrap=False)
        course(f, -6.2, 5.9, h, 0.36, 0.22, wrap=False)
    for a, b in ((-15.4, -6.2), (-6.2, 5.9), (5.9, 15.4)):
        frieze(f, a, b, 38.0)
    for a, b in ((-15.4, -11.9), (-10.1, -6.3), (6.3, 9.5), (11.3, 15.4)):
        course(f, a, b, -1.7, 0.5, 0.28, wrap=False)
    for u in (-6.2, 5.9):                                      # the shafts between the bays
        box(f, STONE, u - 0.22, u + 0.22, 0, 0.30, 8.0, 38.0)
    for u in (-5.5, 4.9):
        saint(f, u, 15.6)
        saint(f, u, 28.6)
    box(f, CARVED, -8.6, -6.7, 0, 1.0, 6.3, 7.4, bottom=True)  # the little balcony
    for a, b in ((-15.4, -6.2), (5.9, 15.4)):                  # the side doors' frames
        u = -11.0 if a < 0 else 10.4
        ribbon(f, CARVED, [(u - 0.7, -3.8), (u - 0.7, -0.25), (u, 0.05), (u + 0.7, -0.25), (u + 0.7, -3.8)], 0.22, 0, 0.12)
    for s in (-1, 1):                                          # the corner buttresses, one to the front, two to the side
        corner((s * 16.05, 0), 1.7, 2.4, (0, -1), FOOT, [(1.4, 0.25), (8.4, 0.3), (18.0, 0.55), (28.6, 0.6)], True)
        for e in (1.65, 12.5):
            corner((s * 16.6, e), 1.9, 3.2, (s, 0), FOOT, [(1.4, 0.3), (8.4, 0.35), (14.6, 0.75), (25.4, 0.9)], True)
        g = Face(s * 16.6, 7.0, s, 0)
        w = [hole(0, 0.5, 29.7, 34.9, deep=0.45, back=LOUVRE, n=3), hole(0, 1.5, 14.8, 21.5, deep=0.6, splay=0.1)]
        wall(g, -7.0, 7.0, FOOT, 38.9, w)
        lights(g, w[1])
        for h in (13.4, 24.5):
            course(g, -7, 7, h, wrap=False)
            frieze(g, -4.3, 4.3, h - 0.34)
        frieze(g, -7, 7, 38.0)
        wall(f, *((-16.6, -15.4) if s < 0 else (15.4, 16.6)), FOOT, 38.9)
    b = Face(0, 14.0, 0, 1)
    wall(b, -16.6, 16.6, FOOT, 38.9)
    # the terrace and its balustrade
    quad(STONE, at(-16.6, 0, 38.9), at(16.6, 0, 38.9), at(16.6, 14, 38.9), at(-16.6, 14, 38.9))
    for g, a, z in ((f, -16.6, 16.6), (Face(-16.6, 7, -1, 0), -7, 7), (Face(16.6, 7, 1, 0), -7, 7), (b, -16.6, 16.6)):
        course(g, a, z, 38.9, 0.62, 0.55)
        if g is not b:
            rail(g, a - 0.4, z + 0.4, 38.95, 1.45, 0.38)
            if FINE:
                for i in range(int((z - a) / 1.0)):            # the brackets under it
                    u = a + 0.5 + i
                    box(g, CARVED, u - 0.13, u + 0.13, 0, 0.42, 38.02, 38.42, top=False, bottom=True)


def portal():
    f = Face(0, 0, 0, -1)
    top = 9.0
    wall(f, -4.75, 4.75, FOOT, 10.3, [hole(0, 8.4, FOOT, top, deep=0, back=None, n=8)], out=1.2, kind=CARVED)
    n = 6
    w, a, o = 8.4, top, 1.2
    for k in range(n):                                         # the orders, stepping in
        outer = head(w, FOOT, a, "pointed", 8)
        w1, a1, o1 = w - 0.66, a - 0.40, o - 0.50
        inner = head(w1, FOOT, a1, "pointed", 8)
        m = len(outer)
        va, vb, vc = [f.p(x, o, y) for x, y in outer], [f.p(x, o1, y) for x, y in outer], [f.p(x, o1, y) for x, y in inner]
        put(CARVED, [*va, *vb], [(i, i + 1, i + 1 + m, i + m) for i in range(1, m - 1)] + [(m - 1, 0, m, 2 * m - 1)])
        put(CARVED, [*vb, *vc], [(i, i + 1, i + 1 + m, i + m) for i in range(1, m - 1)] + [(m - 1, 0, m, 2 * m - 1)])
        if FINE:                                               # a roll on each step's edge, on a shaft with its capital
            for x, y in ((-1, 0), (1, 0)):
                c = f.p(x * (w1 / 2 + 0.10), o1 + 0.14, y)
                M[CARVED].grid([[c + Vector((r * math.cos(q), r * math.sin(q), h)) for q in (math.tau * i / 6 for i in range(6))]
                                for r, h in ((0.17, -3.8), (0.17, -3.3), (0.10, -3.1), (0.10, 1.0), (0.13, 1.1), (0.20, 1.55), (0.20, 1.7))], cap=False)
            ribbon(f, CARVED, [(x * (1 + 0.24 / w1), y + 0.1) for x, y in inner[2:]], 0.17, o1, o1 + 0.17)
            for i in range(1, 8):                              # the foliage in the hollows
                for s in (-1, 1):
                    x, y = head(w1 + 0.34, FOOT, a1 + 0.2, "pointed", 8)[1 + i]
                    leaf(f.p(s * x, o1 + 0.03, y), f.n + Vector((0, 0, 0.3)), 0.24)
        w, a, o = w1, a1, o1
    # the doors, the lintel and the carved field above it
    put(CARVED, [f.p(x, o, y) for x, y in [(-w / 2, 1.4), (w / 2, 1.4), *head(w, 0, a, "pointed", 8)[2:]]], [tuple(range(2 + len(head(w, 0, a, "pointed", 8)[2:])))])
    box(f, CARVED, -w / 2, w / 2, o, o + 0.30, 1.05, 1.55, bottom=True)
    for s in (-1, 1):
        q = sorted((0.04 * s, s * w / 2))
        quad(DOOR, f.p(q[0], o + 0.02, FOOT), f.p(q[1], o + 0.02, FOOT), f.p(q[1], o + 0.02, 1.1), f.p(q[0], o + 0.02, 1.1))
    if FINE:                                                   # Christ enthroned between two angels
        robed(f, 0, o + 0.30, 1.6, 3.5, seated=True)
        ribbon(f, CARVED, [(0.98 * math.cos(q), 3.45 + 1.95 * math.sin(q)) for q in np.linspace(0, math.tau, 20, endpoint=False)], 0.16, o, o + 0.18, closed=True)
        for s in (-1, 1):
            robed(f, s * 1.45, o + 0.22, 1.6, 2.3, -s * 0.10, wings=s)
    # the gable: three figures in a niche, its edges in leaf
    course(f, -5.0, 5.0, 10.5, 0.4, 1.45, wrap=False)
    rail(f, -4.6, 4.6, 10.55, 0.9, 1.18, 0.18)
    poly = [(-4.7, 10.5), (4.7, 10.5), (0, 18.3)]
    niche = head(4.6, 11.4, 16.6, "pointed", 6)
    ring = [*niche]
    v = lambda p, d: f.p(p[0], d, p[1])  # noqa: E731
    slope = lambda y: 4.7 * (18.3 - y) / 7.8  # noqa: E731
    about(f, CARVED, ring, slope, 18.3, 1.0)
    quad(CARVED, v(poly[0], 1.0), v(poly[1], 1.0), v((slope(11.4), 11.4), 1.0), v((-slope(11.4), 11.4), 1.0))
    k = len(ring)
    put(CARVED, [*(v(q, 1.0) for q in ring), *(v(q, 0.35) for q in ring)], [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)])
    put(CARVED, [v(q, 0.35) for q in ring], [tuple(range(k))])
    for a, b in ((poly[1], poly[2]), (poly[2], poly[0])):      # its sloping back, down to the wall
        quad(CARVED, v(a, 1.0), f.p(a[0], 0, a[1]), f.p(b[0], 0, b[1]), v(b, 1.0))
        ribbon(f, CARVED, [a, b], 0.34, 0.6, 1.18)
        if FINE:
            for t in np.linspace(0.08, 0.94, 9):
                leaf(f.p(a[0] + (b[0] - a[0]) * t, 1.05, a[1] + (b[1] - a[1]) * t + 0.12), f.u * (1 if a[0] > 0 or b[0] > 0 else -1) + Vector((0, 0, 0.6)), 0.42)
    finial(f.p(0, 0.9, 18.6), 0.9)
    for u, h in ((-1.35, 10.7), (0, 11.3), (1.35, 10.7)):
        saint(f, u, h, 0.35, 5.2 if u else 5.6)
    for s in (-1, 1):                                          # the piers beside it, with their pinnacles
        box(f, CARVED, *sorted((s * 4.75, s * 6.25)), 0, 1.75, FOOT, 1.6)
        box(f, CARVED, *sorted((s * 4.80, s * 6.15)), 0, 1.55, 1.6, 7.6)
        for u, h, t in ((s * 5.1, 7.6, 3.4), (s * 5.85, 7.6, 2.6)):
            pinnacle((u, -1.0 if abs(u) < 5.5 else -0.6), h, 0.78, 2.6, t, buds=5)


def gable():
    """The gable between the towers and the roof behind it."""
    f = Face(0, 0.9, 0, -1)
    lo, eave, apex, w = 38.9, 45.2, 51.7, 3.75
    niche = hole(0, 4.6, 42.9, 48.6, deep=0.7, back=CARVED, n=6)
    wall(f, -w, w, lo, 42.9, [hole(0, 0.9, 39.2, 40.9, "flat", 0.5, DOOR)])
    left = [(niche["u"] + x, y) for x, y in head(4.6, 42.9, 48.6, "pointed", 6)]
    v = lambda p, d=0.0: f.p(p[0], d, p[1])  # noqa: E731
    about(f, STONE, left, lambda y: w * min(1, (apex - y) / (apex - eave)), apex, 0)
    n = len(left)
    put(CARVED, [*(v(q) for q in left), *(v(q, -0.7) for q in left)], [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)])
    put(CARVED, [v(q, -0.7) for q in left], [tuple(range(n))])
    ribbon(f, CARVED, [(x * 1.06, y + 0.12) for x, y in head(4.6, 42.9, 48.6, "pointed", 6)[2:]], 0.3, 0, 0.2)
    for s in (-1, 1):
        a, b = (s * w, eave), (0, apex)
        ribbon(f, CARVED, [a, b] if s > 0 else [b, a], 0.40, -0.5, 0.25)
        if FINE:
            for t in np.linspace(0.08, 0.94, 8):
                leaf(f.p(a[0] * (1 - t), 0.0, eave + (apex - eave) * t + 0.18), f.u * s + Vector((0, 0, 0.6)), 0.45)
        c = f.p(s * (w + 0.35), 0.15, 0)
        pinnacle((c.y, -c.x), lo, 0.95, 7.2, 3.6)
        c = f.p(s * (w + 1.35), 0.25, 0)
        pinnacle((c.y, -c.x), lo, 0.7, 3.2, 2.6)
        quad(SLATE, *([f.p(s * w, 0, eave), f.p(s * w, -13, eave), f.p(0, -13, apex - 0.2), f.p(0, 0, apex - 0.2)][:: s]))
        g = Face(s * w, 7.4, s, 0)
        wall(g, -6.5, 6.5, lo, eave)
    slab(Face(0, 13.9, 0, 1), STONE, [(-w, lo), (w, lo), (w, eave), (0, apex), (-w, eave)], -0.2, 0)
    # the Virgin and two angels in the niche, the arms under them
    if FINE:
        robed(f, 0, -0.30, 43.2, 3.9, seated=True)
        for s in (-1, 1):
            robed(f, s * 1.35, -0.36, 43.1, 2.9, -s * 0.10, wings=s)
    box(f, CARVED, -2.5, 2.5, 0, 0.45, 42.5, 42.95, bottom=True)
    if FINE:
        for u in (-1.3, 0, 1.3):
            slab(f, CARVED, [(u - 0.42, 41.2), (u, 40.75), (u + 0.42, 41.2), (u + 0.42, 42.1), (u - 0.42, 42.1)], 0, 0.14)
    p = f.p(0, -0.1, apex + 0.1)
    finial(p, 1.0)
    cross(p + Vector((0, 0, 1.3)), 1.5, CARVED, 0.11)


def cross(p, tall, kind, t):
    """A cross across the way the church faces, its ends in buds."""
    f = Face(p.y, -p.x, 0, -1)
    z = p.z
    box(f, kind, -t, t, -t, t, z, z + tall, bottom=True)
    box(f, kind, -tall * 0.32, tall * 0.32, -t, t, z + tall * 0.56, z + tall * 0.56 + 2 * t, bottom=True)
    if FINE:
        for u, h in ((-tall * 0.34, z + tall * 0.56 + t), (tall * 0.34, z + tall * 0.56 + t), (0, z + tall)):
            slab(f, kind, [(u + 2.1 * t * math.cos(q), h + 2.1 * t * math.sin(q)) for q in np.linspace(0, math.tau, 6, endpoint=False)], -t * 0.8, t * 0.8, back=True)


# ---------- a tower and its spire ----------
R0 = 5.25
# half the spire's width, flat to flat, by height
SPIRE = [(67.7, 3.25), (69.4, 3.08), (72.6, 2.78), (75.6, 2.50), (78.3, 2.25), (81.0, 1.98), (83.6, 1.72), (86.2, 1.46), (88.8, 1.22), (92.3, 0.94), (92.9, 0.84), (95.2, 0.72), (98.2, 0.42)]
# the floors of the spire, and how wide the arch in each side of each: half its width, of half the side
TIERS = [(67.9, 72.6, 0), (72.6, 75.6, 0.52), (75.6, 78.3, 0.52), (78.3, 81.0, 0.50), (81.0, 83.6, 0.48), (83.6, 86.2, 0.46), (86.2, 88.8, 0.42), (88.8, 92.3, 0.24), (92.9, 95.2, 0.42), (95.4, 98.2, 0.22)]


def reach(h):
    return float(np.interp(h, [a for a, _ in SPIRE], [b for _, b in SPIRE]))


def tower(s0):
    e0 = 0.9 + R0
    for ds, de in ((0, -1), (1, 0), (0, 1), (-1, 0)):
        f = Face(s0 + ds * R0, e0 + de * R0, ds, de)
        bells = [hole(u, 1.0, 43.3, 54.6, deep=0.75, back=LOUVRE, splay=0.12) for u in (-0.72, 0.72)]
        blind = [hole(u, 1.55, 43.3, 54.6, deep=0.20, back=STONE) for u in (-3.05, 3.05)]
        wall(f, -R0, R0, 38.9, 57.9, [*bells, *blind, hole(0, 0.9, 39.6, 40.8, "flat", 0.4, DOOR)])
        for u in (-0.72, 0.72):
            ribbon(f, CARVED, [(u + x, y) for x, y in head(1.22, 53, 54.85, "pointed", 5)[2:]], 0.16, 0, 0.14)
        for u in (-3.05, 3.05):
            saint(f, u, 43.9, -0.2, 6.3)
        for s in (-1, 1):
            box(f, STONE, *sorted((s * R0, s * (R0 - 0.75))), 0, 0.16, 38.9, 55.6)
        course(f, -R0, R0, 42.4, 0.4, 0.25)
        frieze(f, -R0, R0, 56.5, 0.62, 0.9)
        course(f, -R0, R0, 57.0, 0.36, 0.22)
        course(f, -R0, R0, 57.9, 0.62, 0.50)
        rail(f, -R0 - 0.35, R0 + 0.35, 57.95, 1.4, 0.33)
    q = [at(s0 + a * R0, e0 + b * R0, 57.9) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    quad(STONE, *q)
    # the clock's stage: a square with its corners cut, a little open turret before each cut
    flat, half = 3.55, 2.15
    for ds, de in ((0, -1), (1, 0), (0, 1), (-1, 0)):
        f = Face(s0 + ds * flat, e0 + de * flat, ds, de)
        wall(f, -half, half, 57.9, 67.7, [hole(0, 0.95, 59.4, 62.2, deep=0.6, back=LOUVRE)])
        n = 28 if FINE else 10
        dial = [(1.50 * math.cos(a), 64.78 + 1.50 * math.sin(a)) for a in np.linspace(0, math.tau, n, endpoint=False)]
        put(CLOCK, [f.p(u, 0.14, h) for u, h in dial], [tuple(range(n))])
        ribbon(f, CARVED, dial, 0.16, 0, 0.24, closed=True)
        frieze(f, -half, half, 63.1, 0.55, 0.6)
        course(f, -half, half, 66.9, 0.34, 0.2)
        ribbon(f, CARVED, [(x, y) for x, y in head(1.2, 61, 62.5, "pointed", 4)[2:]], 0.15, 0, 0.12)
        for s in (-1, 1):
            box(f, CARVED, *sorted((s * half, s * (half - 0.32))), 0, 0.14, 57.9, 66.6)
    ring = [(s0 + a, e0 + b) for a, b in ((-half, -flat), (half, -flat), (flat, -half), (flat, half), (half, flat), (-half, flat), (-flat, half), (-flat, -half))]
    for i in range(8):
        a, b = ring[i], ring[(i + 1) % 8]
        f = Face.between(a, b)
        if i % 2:
            wall(f, 0, f.long, 57.9, 67.7)
        course(f, 0, f.long, 67.7, 0.5, 0.36)
        rail(f, -0.1, f.long + 0.1, 67.75, 1.1, 0.22, 0.2)
    put(STONE, [at(*p, 67.7) for p in ring], [tuple(range(8))])
    d = 3.95
    for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        turret((s0 + a * d, e0 + b * d), (a, b))
    spire(s0, e0)


def turret(c, out):
    w = 1.12
    for ds, de in ((0, -1), (1, 0), (0, 1), (-1, 0)):
        f = Face(c[0] + ds * w, c[1] + de * w, ds, de)
        o = hole(0, 1.30, 58.0, 62.7, deep=0.26, back=None)
        wall(f, -w, w, 57.9, 63.2, [o], kind=CARVED)
        g = Face(c[0] + ds * (w - 0.26), c[1] + de * (w - 0.26), -ds, -de)
        wall(g, -w + 0.26, w - 0.26, 58.0, 63.1, [hole(0, 1.30, 58.0, 62.7, deep=0, back=None)], kind=CARVED)
        put(CARVED, [f.p(-w, 0.1, 62.9), f.p(w, 0.1, 62.9), f.p(0, 0.1, 65.6), f.p(0, -w, 65.6), f.p(-w, -w * 0.2, 62.9), f.p(w, -w * 0.2, 62.9)], [(0, 1, 2), (1, 5, 3, 2), (4, 0, 2, 3), (0, 4, 5, 1)])
        if FINE:
            finial(f.p(0, 0.05, 65.6), 0.42)
            for t in (0.25, 0.5, 0.75):
                for s in (-1, 1):
                    leaf(f.p(s * w * (1 - t), 0.05, 62.9 + 2.7 * t), f.u * s + Vector((0, 0, 0.7)), 0.26)
    # a low roof, and pinnacles that climb from the outermost corner to the innermost, so the tower runs into its spire
    pinnacle(c, 63.0, 1.7, 0.1, 2.4, buds=4, gables=False)
    pinnacle(c, 64.4, 0.66, 2.5, 4.4, buds=6)
    for a, b, top, w1 in ((1, 1, 66.6, 0.50), (1, -1, 69.0, 0.52), (-1, 1, 69.0, 0.52), (-1, -1, 72.6, 0.56)):
        tall = 3.0 if top < 67 else 3.6
        pinnacle((c[0] + out[0] * a * (w - 0.05), c[1] + out[1] * b * (w - 0.05)), 57.9, w1, top - 57.9 - tall, tall, buds=5)


def spire(s0, e0):
    """Eight ribs in leaf, and between them arches one above the other, open to the sky."""
    c = at(s0, e0, 0)
    turn = [math.pi / 8 + k * math.pi / 4 for k in range(8)]
    sec = 1 / math.cos(math.pi / 8)

    def spot(k, x, h, o=0.0):
        """On side k, x from -1 to 1 between its ribs."""
        r = (reach(h) + o) * sec
        a, b = turn[k % 8], turn[(k + 1) % 8]
        p, q = Vector((math.cos(a), math.sin(a), 0)) * r, Vector((math.cos(b), math.sin(b), 0)) * r
        return c + p + (q - p) * (x + 1) / 2 + Vector((0, 0, h))
    for j, (h0, h1, open_) in enumerate(TIERS):
        tall = h1 - h0
        if not FINE and j > 7:
            open_ = 0.3
        for k in range(8):
            f0, f1 = h0 + tall * (0.30 if j else 0.22), h0 + tall * 0.90
            arcs = [(0.0, open_)] if open_ else [(-0.40, 0.27), (0.40, 0.27)]
            v = lambda x, h, o=0.0, k=k: spot(k, x, h, o)  # noqa: E731
            xs = [-1, *(q for m, r in arcs for q in (m - r, m + r)), 1]
            quad(CARVED, v(-1, h0), v(1, h0), v(1, f0), v(-1, f0))
            quad(CARVED, v(-1, f1), v(1, f1), v(1, h1), v(-1, h1))
            for a, b in zip(xs[::2], xs[1::2], strict=True):
                quad(CARVED, v(a, f0), v(b, f0), v(b, f1), v(a, f1))
            for m, r in arcs:
                spring = f1 - tall * 0.24
                arch = [(m + r, spring), (m + r * 0.62, spring + (f1 - spring) * 0.66), (m, f1 - 0.02)]
                put(CARVED, [v(m + r, f1), v(m, f1), *(v(*q) for q in arch[::-1])], [(0, i, i + 1) for i in range(1, 4)])
                put(CARVED, [v(m - r, f1), *(v(2 * m - q[0], q[1]) for q in arch), v(m, f1)], [(0, i, i + 1) for i in range(1, 4)])
                ring = [(m - r, f0), (m + r, f0), *arch, *((2 * m - x, y) for x, y in arch[-2::-1])]
                n = len(ring)
                put(CARVED, [*(v(x, y) for x, y in ring), *(v(m + (x - m) * 0.92, y, -0.24) for x, y in ring)], [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)])
            if FINE:                                           # the gablet over each arch, a band at every floor
                g = 0.10
                a, b, p = v(-0.86, f1 - tall * 0.10, g), v(0.86, f1 - tall * 0.10, g), v(0, h1 + tall * 0.20, g + 0.10)
                w = 0.07 + 0.02 * tall
                up = Vector((0, 0, w * 2.6))
                put(CARVED, [a, b, p, a - up, b - up, p - up * 1.4], [(3, 5, 2, 0), (5, 4, 1, 2)])
                leaf(p, v(0, h1, 1) - v(0, h1), 0.20)
                quad(CARVED, v(-1, h0 - 0.05, 0.10), v(1, h0 - 0.05, 0.10), v(1, h0 + 0.12, 0.10), v(-1, h0 + 0.12, 0.10))
                quad(CARVED, v(-1, h0 + 0.12, 0.10), v(1, h0 + 0.12, 0.10), v(1, h0 + 0.20, 0), v(-1, h0 + 0.20, 0))
    step = 0.72
    for a in turn:                                             # the ribs
        d = Vector((math.cos(a), math.sin(a), 0))
        t = Vector((-d.y, d.x, 0))
        rows = []
        for h in ([h for h, _ in SPIRE] if FINE else [SPIRE[0][0], SPIRE[4][0], SPIRE[9][0], SPIRE[-1][0]]):
            r, w = reach(h) * sec, 0.09 + 0.030 * reach(h)
            rows.append([c + d * (r - 0.05) - t * w + Vector((0, 0, h)), c + d * (r + w * 1.7) - t * w * 0.7 + Vector((0, 0, h)), c + d * (r + w * 1.7) + t * w * 0.7 + Vector((0, 0, h)), c + d * (r - 0.05) + t * w + Vector((0, 0, h))])
        M[CARVED].grid(rows, closed=False, cap=False)
        if FINE:
            for h in np.arange(68.6, 98.0, step):
                r = reach(h)
                leaf(c + d * (r * sec + 0.14) + Vector((0, 0, float(h))), d, 0.21 + 0.070 * r)
        p = c + d * 3.85
        pinnacle((p.y, -p.x), 67.7, 0.64, 3.7, 4.5, a, buds=7)
        q = c + d * 3.02
        pinnacle((q.y, -q.x), 72.0, 0.44, 1.7, 3.0, a, buds=5, gables=False)
        if FINE:
            q = c + d * 1.14
            pinnacle((q.y, -q.x), 92.8, 0.20, 0.5, 1.0, a, buds=2, gables=False)
    # two galleries on the way up, the crown, a slim needle in leaf, and the gilded cross
    n = 8
    ring = lambda r, h: [c + Vector((r * math.cos(a), r * math.sin(a), h)) for a in turn]  # noqa: E731
    for rows in (((1.00, 91.9), (1.30, 92.4), (1.30, 92.8), (0.84, 92.95)), ((0.76, 94.9), (0.98, 95.2), (0.98, 95.45), (0.74, 95.55)),
                 ((0.44, 97.9), (0.72, 98.4), (0.72, 98.7), (0.38, 98.8), (0.33, 100.0), (0.24, 100.5), (0.13, 101.0), (0.10, 101.2))):
        M[CARVED].grid([ring(r, h) for r, h in rows], cap=False)
    for k in range(n):
        d = Vector((math.cos(turn[k]), math.sin(turn[k]), 0))
        if k % 2 == 0:
            p = c + d * 0.60
            pinnacle((p.y, -p.x), 98.7, 0.22, 0.6, 1.0, turn[k], buds=2, gables=False)
        for h, r, z in ((99.4, 0.36, 0.40), (100.2, 0.29, 0.36), (100.8, 0.16, 0.28)):
            leaf(c + d * r + Vector((0, 0, h)), d, z)
    M.setdefault(GILT, Mesh()).grid([ring(r, h) for r, h in ((0.05, 101.1), (0.17, 101.25), (0.20, 101.42), (0.13, 101.6), (0.05, 101.7))], cap=False)
    cross(c + Vector((0, 0, 101.6)), 1.9, GILT, 0.085)


# ---------- the long body behind ----------
RIDGE, MID = 42.2, -0.7


def roof(*p):
    """A roof's plane, wound so that it looks up."""
    v = [at(*q) for q in p]
    n = sum((v[i].cross(v[(i + 1) % len(v)]) for i in range(len(v))), Vector())
    put(SLATE, v if n.z > 0 else v[::-1], [tuple(range(len(v)))])


def body():
    n0, n1 = 14.0, 38.5
    bays = [(14.0, 19.0, 16.6), (19.9, 26.0, 23.4), (26.9, 32.5, 30.0), (33.4, 38.5, 36.7)]
    for side, wall_s, foot in ((-1, -17.1, -5.5), (1, 16.2, 4.1)):
        f = Face(wall_s, 0, side, 0)
        u = lambda e, side=side: -e * side if side > 0 else e  # noqa: E731
        # facing south, u runs from the front to the choir; facing north, the other way round
        sign = f.u.x * -1                                      # d(e)/d(u)
        U = lambda e, sign=sign: e * sign  # noqa: E731, N806
        for a, b, m in bays:
            o = hole(U(m), 2.5, 6.5, 24.0, deep=0.75, splay=0.12, n=6)
            wall(f, *sorted((U(a), U(b))), FOOT, 27.8, [o])
            lights(f, o)
            ribbon(f, CARVED, [(U(m) + x, y) for x, y in head(2.9, 19, 24.35, "pointed", 5)[2:]], 0.24, 0, 0.16)
            g = [(min(U(a), U(b)), 27.8), (max(U(a), U(b)), 27.8), (U(m), 34.4)]
            wall_ = [f.p(x, 0, y) for x, y in g]
            put(STONE, wall_, [(0, 1, 2)])
            for p, q in ((g[1], g[2]), (g[2], g[0])):
                ribbon(f, CARVED, [(p[0], p[1] + 0.12), (q[0], q[1] + 0.12)], 0.34, -0.35, 0.18)
            slab(f, CARVED, [(U(m) + 0.75 * math.cos(q), 30.4 + 0.75 * math.sin(q)) for q in np.linspace(0, math.tau, 10, endpoint=False)], 0, 0.12)
            finial(f.p(U(m), -0.1, 34.7), 0.7)
            for x in (a, b):                                   # each bay's own roof runs in under the great one
                roof((wall_s - side * 0.1, x, 27.8), (wall_s - side * 0.1, m, 34.3), (foot, m, 34.3), (foot, x, 27.8))
            course(f, *sorted((U(a), U(b))), 5.4, wrap=False)
            if FINE:
                frieze(f, *sorted((U(a), U(b))), 27.3)
        for a, b in ((19.0, 19.9), (26.0, 26.9), (32.5, 33.4)):
            wall(f, *sorted((U(a), U(b))), FOOT, 27.8)
            roof((wall_s, a, 27.8), (wall_s, b, 27.8), (foot, b, 27.8), (foot, a, 27.8))
        for e in (19.45, 26.45, 32.95):
            corner((wall_s, e), 1.6, 3.3 if side > 0 else 2.0, (side, 0), FOOT, [(5.4, 0.35), (16.5, 0.7), (25.6, 0.8)], False)
            p = f.p(U(e), 0.55, 0)
            pinnacle((p.y, -p.x), 26.2, 1.05, 4.2, 4.4)
        wall(Face(foot, 0, side, 0), *sorted((U(n0), U(40.2))), 27.0, 34.0)       # the nave's own wall over the aisles
        wall(Face(0, n1, 0, 1), *sorted((-wall_s, -foot)), FOOT, 27.8)            # and the aisle's end
    end = 66.0
    lo = {-1: (-9.1, 26.9), 1: (7.5, 26.9)}
    for side in (-1, 1):
        s1, h1 = lo[side]
        mid = -5.5 if side < 0 else 4.1
        roof((MID, 13.8, RIDGE), (MID, 40.2, RIDGE), (mid, 40.2, 33.7), (mid, 13.8, 33.7))
        roof((MID, 40.2, RIDGE), (MID, end, RIDGE), (s1, end, h1), (s1, 40.2, h1))
        f = Face(s1, 0, side, 0)
        sign = -f.u.x
        wall(f, *sorted((40.2 * sign, end * sign)), FOOT, h1)
        course(f, *sorted((40.2 * sign, end * sign)), h1, 0.5, 0.3, wrap=False)
        put(STONE, [at(s1, 40.2, h1), at(mid, 40.2, 33.7), at(mid, 40.2, 27), at(s1, 40.2, 20)][:: -side], [(0, 1, 2, 3)])
    f = Face(0, 13.9, 0, -1)                                   # the great roof's gable, over the terrace's back
    put(STONE, [at(-5.7, 13.85, 33.7), at(4.3, 13.85, 33.7), at(MID, 13.85, RIDGE + 0.3)], [(0, 1, 2), (2, 1, 0)])
    if FINE:                                                   # the ridge's iron comb
        g = Face(MID, 0, 1, 0)
        sign = -g.u.x
        for e in np.arange(14.5, end, 0.9):
            u = float(e) * sign
            slab(g, SLATE, [(u - 0.16, RIDGE), (u + 0.16, RIDGE), (u, RIDGE + 0.5)], -0.03, 0.03, back=True)
    # the choir's end: five sides, tall windows, buttresses between them
    apse = [(7.5, end), (6.6, 69.6), (2.6, 72.6), (-3.0, 73.0), (-7.2, 71.0), (-9.1, end)]
    top = (MID, end, RIDGE)
    for a, b in zip(apse, apse[1:], strict=False):
        f = Face.between(a, b)
        m = f.long / 2
        o = hole(m, min(2.3, f.long * 0.5), 5.5, 24.0, deep=0.7, splay=0.12)
        wall(f, 0, f.long, FOOT, 26.9, [o])
        lights(f, o)
        course(f, 0, f.long, 26.9, 0.5, 0.3)
        course(f, 0, f.long, 4.6)
        roof((*a, 26.9), (*b, 26.9), top)
    for q, w in ((((-8.9, 66.8), (-12.3, 68.2), (-11.2, 71.1), (-8.6, 70.2)), 0), (((-6, 72.1), (-7.4, 75.4), (-4.4, 76.7), (-2.9, 73.1)), 0),
                 (((-0.2, 73.3), (1.2, 77.0), (4.2, 75.8), (2.9, 72.5)), 0), (((5.8, 70.7), (8.3, 71.9), (9.9, 68.8), (6.9, 67.4)), 0)):
        s, e = np.mean(q, 0)
        d = np.array([s + 1.0, e - end])
        d /= np.linalg.norm(d)
        c = (s - d[0] * 1.9, e - d[1] * 1.9)
        corner(c, 1.9, 3.7, tuple(d), FOOT, [(4.6, 0.5), (15.5, 0.9), (25.0, 1.0)], False)
        pinnacle((s - d[0] * 0.7, e - d[1] * 0.7), 24.5, 1.25, 3.4, 4.8, math.atan2(d[0], -d[1]))
    finial(at(MID, end, RIDGE + 0.6), 1.2)
    # the choir's aisles, lean-to
    for side, s0, s1, a, b, hi, low in ((-1, -9.1, -17.1, 38.5, 58.9, 25.6, 19.6), (1, 7.5, 16.2, 38.5, 57.8, 26.0, 19.9)):
        f = Face(s1, 0, side, 0)
        sign = -f.u.x
        mids = [a + (b - a) * (i + 0.5) / 3 for i in range(3)]
        o = [hole(m * sign, 2.0, 4.5, 16.5, deep=0.7, splay=0.12) for m in mids]
        wall(f, *sorted((a * sign, b * sign)), FOOT, low, o)
        for q in o:
            lights(f, q)
        course(f, *sorted((a * sign, b * sign)), low, 0.5, 0.3)
        roof((s0, a, hi), (s0, b, hi), (s1 + side * 0.35, b, low), (s1 + side * 0.35, a, low))
        for e, dr in ((a, -1), (b, 1)):
            v = [at(s1, e, FOOT), at(s0, e, FOOT), at(s0, e, hi), at(s1, e, low)]
            put(STONE, v if side * dr < 0 else v[::-1], [(0, 1, 2, 3)])
        if side > 0:
            for i in (0, 1, 2):
                corner((s1, a + (b - a) * (i + 0.02 if i else 0.04) / 3 + (0.4 if i else 0.0)), 1.5, 2.7, (side, 0), FOOT, [(5.0, 0.5), (14.8, 1.0)], False)
    ring = [(16.2, 57.8), (14.8, 61.0), (11.0, 62.4), (7.5, 62.6)]     # the south aisle's own little apse
    for a, b in zip(ring, ring[1:], strict=False):
        f = Face.between(a, b)
        o = hole(f.long / 2, 1.5, 5, 16, deep=0.6, splay=0.1)
        wall(f, 0, f.long, FOOT, 19.9, [o])
        lights(f, o)
        course(f, 0, f.long, 19.9, 0.5, 0.3)
        roof((*a, 19.9), (*b, 19.9), (7.5, 58.0, 26.0))
    # stair turrets where the choir's aisles end
    for s0, s1, e0, e1, h in ((-12.2, -9.1, 58.9, 62.0, 33.0), (7.5, 10.2, 59.6, 62.4, 32.0)):
        ring = [(s0, e0), (s1, e0), (s1, e1), (s0, e1)]
        for a, b in zip(ring, ring[1:] + ring[:1], strict=True):
            f = Face.between(a, b)
            wall(f, 0, f.long, 15, h)
            course(f, 0, f.long, h, 0.4, 0.25)
            roof((*a, h), (*b, h), ((s0 + s1) / 2, (e0 + e1) / 2, h + 4.6))
    # the sacristy on the north, and its chapel
    f = Face(-25.8, 0, -1, 0)
    sign = -f.u.x
    o = [hole(e * sign, 1.4, 3.5, 9.5, deep=0.5) for e in (41.5, 46.0, 50.5, 55.0)]
    wall(f, *sorted((38.3 * sign, 57.9 * sign)), FOOT, 13.8, o)
    course(f, *sorted((38.3 * sign, 57.9 * sign)), 13.8, 0.4, 0.25)
    roof((-17.1, 38.3, 18.5), (-17.1, 57.9, 18.5), (-26.0, 57.9, 13.7), (-26.0, 38.3, 13.7))
    for e, dr in ((38.3, -1), (57.9, 1)):
        v = [at(-25.8, e, FOOT), at(-17.1, e, FOOT), at(-17.1, e, 18.5), at(-25.8, e, 13.8)]
        put(STONE, v if dr < 0 else v[::-1], [(0, 1, 2, 3)])
    ring = [(-17.8, 57.9), (-18.0, 68.0), (-19.6, 69.7), (-22.4, 70.1), (-24.6, 68.4), (-24.9, 57.9)]
    for a, b in zip(ring, ring[1:], strict=False):
        f = Face.between(a, b)
        o = [hole(f.long / 2, 1.0, 2.0, 7.0, deep=0.4)] if f.long > 2.2 else []
        wall(f, 0, f.long, FOOT, 9.4, o)
        course(f, 0, f.long, 9.4, 0.36, 0.25)
        start = (-21.4, 57.9, 15.8)
        roof((*a, 9.4), (*b, 9.4), *([start] if b[1] < 60 else []), (-21.4, 65.5, 15.8), *([start] if a[1] < 60 else []))


# ---------- the sky each corner sees, and the file ----------
def corners(parts, unit=UNIT, bend=lambda k: 38 if k == CARVED else 12):
    """Every corner of {kind: Mesh} once for each way its faces turn: positions, normals, kinds, triangles."""
    pos, nor, kind, tri = [], [], [], []
    for k, m in sorted(parts.items()):
        o = from_mesh(m, "part")
        me = o.data
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        me.set_sharp_from_angle(angle=math.radians(bend(k)))
        me.calc_loop_triangles()
        seen = {}
        co = [tuple(v.co) for v in me.vertices]
        normals = [tuple(n.vector) for n in me.corner_normals]
        for t in me.loop_triangles:
            q = []
            for li in t.loops:
                n = normals[li]
                p = co[me.loops[li].vertex_index]
                key = (*(round(c / unit) for c in p), *(round(c * 20) for c in n))
                if key not in seen:
                    seen[key] = len(pos)
                    pos.append(p)
                    nor.append(n)
                    kind.append(k)
                q.append(seen[key])
            if len(set(q)) == 3:
                tri.append(q)
        bpy.data.objects.remove(o)
    p, n, tri = np.array(pos), np.array(nor), np.array(tri)
    n /= np.maximum(1e-6, np.linalg.norm(n, axis=1))[:, None]
    return p, n, np.array(kind), tri


def open_sky(p, n, tri, samples, reach, off=0.03):
    """How much of the sky over its own face each corner sees."""
    tree = BVHTree.FromPolygons([tuple(q) for q in p], [tuple(t) for t in tri])
    dirs, sky = rays(samples), np.zeros(len(p))
    for i in range(len(p)):
        v = Vector(n[i])
        a = v.orthogonal().normalized()
        b = v.cross(a)
        o, free = Vector(p[i]) + v * off, 0.0
        for x, y, z in dirs:
            hit = tree.ray_cast(o, a * x + b * y + v * z, reach)
            free += 1 if hit[0] is None else (hit[3] / reach) ** 0.6 * 0.6
        sky[i] = free / samples
    return sky


def split(mesh, most=65000):
    """Into pieces whose corners sixteen bits can number."""
    p, n, sky, kind, tri = mesh
    out, start = [], 0
    while start < len(tri):
        stop = len(tri)
        while len(np.unique(tri[start:stop])) > most:
            stop = start + (stop - start) * 3 // 4
        used, idx = np.unique(tri[start:stop], return_inverse=True)
        out.append((p[used], n[used], sky[used], kind[used], idx.reshape(-1, 3)))
        start = stop
    return out


def write(path, meshes, unit=UNIT):
    """web/trg.js reads the pieces, web/cathedral.js joins them."""
    flat = meshes
    blob, body_ = MAGIC + struct.pack("<I", len(flat)), b""
    for p, n, sky, kind, tri in flat:
        order, normal = np.c_[p[:, 0], p[:, 2], -p[:, 1]], np.c_[n[:, 0], n[:, 2], -n[:, 1]]
        assert np.abs(order).max() < 32767 * unit
        blob += struct.pack("<II", len(p), tri.size)
        body_ += np.c_[np.round(order / unit), kind].astype("<i2").tobytes()
        body_ += np.c_[np.round(normal * 127), np.round(np.clip(sky, 0, 1) * 127)].astype("<i1").tobytes()
        idx = tri.astype("<u2").tobytes()
        body_ += idx + b"\0" * (-len(idx) % 4)
    data = gzip.compress(blob + body_, 9, mtime=0)
    path.write_bytes(data)
    return len(data)


LOOK = {STONE: (0.70, 0.60, 0.42), SLATE: (0.10, 0.10, 0.11), GLASS: (0.03, 0.035, 0.045), LOUVRE: (0.05, 0.05, 0.05), GILT: (0.8, 0.5, 0.1), CLOCK: (0.02, 0.02, 0.02), DOOR: (0.10, 0.05, 0.03), CARVED: (0.74, 0.66, 0.50)}


def preview(folder, meshes, only=None):
    for i, (p, n, _, kind, tri) in enumerate(meshes):
        me = bpy.data.meshes.new("shown")
        me.from_pydata([tuple(q) for q in p], [], [tuple(t) for t in tri])
        for k, c in LOOK.items():
            mat = bpy.data.materials.new(f"look{k}")
            mat.use_nodes = True
            b = mat.node_tree.nodes["Principled BSDF"]
            b.inputs["Base Color"].default_value = (*c, 1)
            b.inputs["Roughness"].default_value = 0.8
            me.materials.append(mat)
        me.polygons.foreach_set("material_index", [int(kind[t[0]]) for t in tri])
        o = bpy.data.objects.new("shown", me)
        o.location.y = 90 * i
        bpy.context.collection.objects.link(o)
    ground = bpy.data.meshes.new("ground")
    ground.from_pydata([(-400, -400, -3.8), (400, -400, -3.8), (400, 400, -3.8), (-400, 400, -3.8)], [], [(0, 1, 2, 3)])
    bpy.context.collection.objects.link(bpy.data.objects.new("ground", ground))
    scene = bpy.context.scene
    world = bpy.data.worlds.new("sky")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.35, 0.5, 0.8, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.8
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle = 4.0, 0.01
    sun.rotation_euler = (0.9, 0.0, 0.6)
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.clip_end = 2000
    scene.collection.objects.link(cam)
    scene.camera, scene.render.engine = cam, "CYCLES"
    scene.cycles.samples, scene.cycles.use_denoising = 12, False
    scene.view_settings.view_transform = "Standard"
    for name, eye, to, lens, size in (("front", (92, 4, -2), (0, 0, 44), 24, (900, 1240)), ("spire", (60, 30, 60), (-6, 11, 80), 60, (800, 1200)), ("portal", (22, 6, -1.5), (0, 0, 8), 24, (1000, 1000)),
                                      ("south", (-10, 120, 55), (-34, 0, 22), 32, (1400, 900)), ("north", (-110, -80, 50), (-40, 0, 20), 32, (1400, 900)), ("mid", (30, 8, 46), (0, 0, 48), 30, (1200, 1000))):
        if only and name not in only.split(","):
            continue
        cam.location = eye
        cam.rotation_euler = (Vector(to) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = lens
        scene.render.resolution_x, scene.render.resolution_y = size
        scene.render.filepath = str(folder / f"kat-{name}.png")
        bpy.ops.render.render(write_still=True)


def build(fine):
    global FINE
    FINE = fine
    M.clear()
    count = lambda: sum(len(f) - 2 for m in M.values() for f in m.f)  # noqa: E731
    for part in (front, portal, gable, lambda: tower(-11.05), lambda: tower(11.05), body):
        n = count()
        part()
        print("  ", count() - n, end="")
    p, n, kind, tri = corners(M)
    mesh = p, n, open_sky(p, n, tri, 40 if fine else 24, 4.0), kind, tri
    print("near" if fine else "far", len(mesh[0]), "corners", len(mesh[4]), "triangles, top", round(mesh[0][:, 2].max(), 1),
          {k: len(m.f) for k, m in sorted(M.items())})
    return mesh


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=Path("web/models"))
    ap.add_argument("--preview", type=Path)
    ap.add_argument("--only")
    a = ap.parse_args(sys.argv[1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="cycles")
    t = time.time()
    near, far = build(True), build(False)
    for name, mesh in (("cathedral-near", near), ("cathedral", far)):
        parts = split(mesh)
        print(f"{name} {write(a.out / f'{name}.bin.gz', parts) / 1024:.0f} KB in {len(parts)} pieces, {time.time() - t:.0f} s")
    if a.preview:
        a.preview.mkdir(parents=True, exist_ok=True)
        preview(a.preview, [near], a.only)


if __name__ == "__main__":
    main()
