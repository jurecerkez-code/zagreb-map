"""St Mark's Church on Gradec for the real look.

    $S/bin/python blender/marko.py --out web/models [--preview DIR]

What is measured: the plan, and how the eaves, ridges and tower stand to one another, come from the city's own 3D model
(building 89286), which has them as blank blocks. The south side, the choir, the chapel and the tower are modelled by eye
to the photograph on the church's own card (Jorge Franganillo, CC BY 2.0), read off in metres against that plan; it
also says how high the whole stands over the square. No photograph of the west front and the north side was at hand:
their openings are typical. The apostles of the portal are figures of the right size and number, not portraits.

The plan's own frame, metres: s to the east along the nave, e to the north into the church, the origin below the middle
of the south portal; h as the city's model counts it, the square lying near 1.8. The builders are blender/cathedral.py's.
"""
from __future__ import annotations

import argparse
import math
import sys
import time
from pathlib import Path

import bpy  # isort: skip
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import cathedral as K  # noqa: E402
from cathedral import CARVED, DOOR, GILT, LOUVRE, SLATE, STONE, CLOCK, Face, at, box, course, hole, lights, put, quad, ribbon, slab, wall  # noqa: E402, I001

COPPER, PLASTER, ARMS, CHOIR, CHAPEL, NORTH, HIP = 11, 14, 15, 16, 17, 18, 19    # as web/cathedral.js counts them
LOW, BASE, EAVE, RIDGE = -1.6, 3.2, 12.2, 25.4
W0, W1, S0, N0, TOP = -12.6, 12.1, -1.6, 17.0, 7.7                               # the nave: west, east, south, north, its ridge
TOWER, HALF, HEAD, DIAL = (16.4, 21.1), 4.3, 38.4, 32.15


def tiles(kind, *p):
    """A roof's plane, wound so that it looks up."""
    v = [at(*q) for q in p]
    n = sum((v[i].cross(v[(i + 1) % len(v)]) for i in range(len(v))), Vector())
    put(kind, v if n.z > 0 else v[::-1], [tuple(range(len(v)))])


def plate(f, kind, poly, o0, o1):
    """A slab with a back, its outline turned the right way round."""
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(poly, poly[1:] + poly[:1], strict=True))
    slab(f, kind, poly if area > 0 else poly[::-1], o0, o1, back=True)


def beam(kind, a, b, w):
    """A square bar from a to b: a hip's or a ridge's own row of tiles."""
    a, b = at(*a), at(*b)
    t = (b - a).normalized()
    x = t.cross(Vector((0, 0, 1))).normalized() * w
    y = x.cross(t).normalized() * w
    v = [p + q for p in (a, b) for q in (x, y, -x, -y)]
    put(kind, v, [(i + 4, (i + 1) % 4 + 4, (i + 1) % 4, i) for i in range(4)] + [(0, 1, 2, 3), (7, 6, 5, 4)])


def quoins(f, u, h0, h1, side=1, long=0.95, short=0.55, tall=0.42, out=0.05):
    """Dressed stones up a corner, long and short in turn. side: 1 where they run to the right from u."""
    if not K.FINE:
        return
    k = max(1, round((h1 - h0) / tall))
    t = (h1 - h0) / k
    for i in range(k):
        w = long if i % 2 else short
        a, b = sorted((u, u + side * w))
        box(f, STONE, a, b, -0.05, out, h0 + i * t + 0.012, h0 + (i + 1) * t - 0.012)


def surround(f, o, w=0.36, out=0.06):
    """The dressed stone round a window, its jambs toothed into the plaster, and its sloping sill."""
    ring = [(o["u"] + x, y) for x, y in K.head(o["w"] + w, o["h0"], o["h1"] + w * 0.62, o["top"], o["n"])]
    ribbon(f, STONE, [*ring[1:], ring[0]], w, -0.05, out)
    if not K.FINE:
        return
    k = max(2, round((o["h1"] - o["h0"]) * 0.62 / 0.42))
    for i in range(0, k, 2):
        for s in (-1, 1):
            a, b = sorted((o["u"] + s * (o["w"] / 2 + w), o["u"] + s * (o["w"] / 2 + w * 1.55)))
            box(f, STONE, a, b, -0.05, out, o["h0"] + i * 0.42, o["h0"] + (i + 1) * 0.42)
    a, b = o["u"] - o["w"] / 2 - w, o["u"] + o["w"] / 2 + w
    y = o["h0"]
    put(STONE, [f.p(a, 0.20, y - 0.22), f.p(b, 0.20, y - 0.22), f.p(b, 0.20, y - 0.12), f.p(a, 0.20, y - 0.12), f.p(b, -0.3, y + 0.16), f.p(a, -0.3, y + 0.16), f.p(a, 0, y - 0.3), f.p(b, 0, y - 0.3)],
        [(0, 1, 2, 3), (3, 2, 4, 5), (6, 7, 1, 0)])


def side(f, a, b, top=EAVE, windows=(), low=True, n=3):
    """A plastered wall on its stone foot, a drip half way, its gutter above."""
    wall(f, a, b, BASE if low else LOW, top, windows, kind=PLASTER)
    for o in windows:
        lights(f, o, n)
        surround(f, o)
    if low:
        wall(f, a, b, LOW, BASE, out=0.14)
        quad(STONE, f.p(a, 0.14, BASE), f.p(b, 0.14, BASE), f.p(b, 0, BASE + 0.14), f.p(a, 0, BASE + 0.14))
        course(f, a, b, 5.25, 0.16, 0.09, wrap=False)
    course(f, a, b, top, 0.40, 0.30, wrap=False)
    box(f, SLATE, a, b, 0.16, 0.36, top - 0.02, top + 0.14, bottom=True)


def coping(s, face):
    """A gable of the nave: its wall, and the stone rail that stands above the tiles with a flower on its point."""
    f = Face(s, 0, face, 0)
    sign = -f.u.x                                             # d(e)/d(u)
    U = lambda e: e * sign  # noqa: E731, N806
    # the rail's upper edge, its foot, and the way between them, once for either slope
    for e0, h0, e1, h1 in ((S0 - 0.45, EAVE - 0.35, TOP, RIDGE + 0.85), (TOP, RIDGE + 0.85, N0 + 0.35, 10.9)):
        q = [(U(e0), h0), (U(e1), h1), (U(e1), h1 - 1.35), (U(e0), h0 - 1.0)]
        plate(f, STONE, q, -0.62, 0.10)
        if K.FINE:
            ribbon(f, STONE, [(U(e0), h0), (U(e1), h1)] if U(e1) < U(e0) else [(U(e1), h1), (U(e0), h0)], 0.16, -0.70, 0.18)
    p = f.p(U(TOP), -0.26, RIDGE + 0.8)
    K.pinnacle((p.y, -p.x), RIDGE + 0.55, 0.46, 0.35, 0.95, buds=2, gables=False)
    for e, h in ((S0 - 0.15, EAVE - 0.5), (N0 + 0.05, 10.4)):
        p = f.p(U(e), -0.26, 0)
        K.pinnacle((p.y, -p.x), h, 0.62, 0.9, 1.5, buds=2, gables=False)
    return f, U


# ---------- the nave ----------
def nave():
    f = Face(0, S0, 0, -1)
    win = lambda u: hole(u, 1.85, 5.75, 10.25, deep=0.55, splay=0.12, n=6)  # noqa: E731
    side(f, W0, -3.0, windows=[win(-6.9)])
    side(f, 3.0, W1, windows=[win(7.9)])
    if K.FINE:                                                # the walled-up door's niche and the bare stone by the portal
        box(f, STONE, -4.9, -3.0, -0.05, 0.03, 5.6, 8.3)
        ribbon(f, CARVED, [(-5.05 + x, y) for x, y in [*K.head(0.8, 5.55, 7.6, "round", 3)[1:], (-0.4, 5.55)]], 0.16, 0, 0.08)
        slab(f, DOOR, [(-5.05 + x, y) for x, y in K.head(0.62, 5.6, 7.5, "round", 3)], -0.02, 0.012)
    K.corner((W0 + 0.25, S0 + 0.25), 1.05, 1.5, (-0.70, -0.72), LOW, [(5.3, 0.30), (10.6, 0.5)], False)
    K.corner((W1 + 0.1, S0 + 0.2), 0.95, 1.35, (0.10, -1), LOW, [(5.3, 0.30), (10.4, 0.5)], False)
    # the roof: the slope with the arms, the plain one behind, the comb between
    y = EAVE + 0.2
    tiles(ARMS, (W0 + 0.5, S0 - 0.35, y), (W1 - 0.5, S0 - 0.35, y), (W1 - 0.5, TOP, RIDGE), (W0 + 0.5, TOP, RIDGE))
    tiles(NORTH, (W0 + 0.5, TOP, RIDGE), (W1 - 0.5, TOP, RIDGE), (W1 - 0.5, N0 + 0.25, 10.6), (W0 + 0.5, N0 + 0.25, 10.6))
    beam(HIP, (W0 + 0.4, TOP, RIDGE), (W1 - 0.4, TOP, RIDGE), 0.16)
    if K.FINE:
        for u in (-9.9, -5.3, 5.5, 9.9):
            dormer(u, -0.2, 14.35)
    # the west front: a gable, a tall window, a low porch with its door
    f, U = coping(W0, -1)
    edge = lambda h: float(np.interp(h, [EAVE - 1.2, RIDGE], [9.3, 0.0]))  # noqa: E731
    tall, eye = hole(U(TOP), 2.3, 8.6, 15.0, deep=0.6, splay=0.12, n=6), hole(U(TOP), 1.7, 17.6, 19.3, "circle", deep=0.5, splay=0.1, n=4)
    a, b = sorted((U(S0), U(N0)))
    wall(f, a, b, BASE, 10.6, [hole(U(TOP), 2.3, 8.6, 10.6, "flat", deep=0, back=None)], kind=PLASTER)
    wall(f, a, b, LOW, BASE, out=0.14)
    gable(f, U(TOP), 10.6, edge, [tall, eye])
    lights(f, tall, 3)
    surround(f, tall)
    ribbon(f, STONE, [(U(TOP) + 1.02 * math.cos(q), 18.45 + 1.02 * math.sin(q)) for q in np.linspace(0, math.tau, 16, endpoint=False)], 0.3, -0.05, 0.08, closed=True)
    course(f, a, b, 5.25, 0.16, 0.09, wrap=False)
    g = Face(W0 - 0.75, TOP, -1, 0)
    door = hole(0, 2.7, 2.2, 6.0, deep=0.7, back=DOOR, splay=0.2, n=6)
    wall(g, -2.3, 2.3, LOW, 6.6, [door])
    put(STONE, [g.p(-2.3, 0, 6.6), g.p(2.3, 0, 6.6), g.p(0, 0, 8.4)], [(0, 1, 2)])
    for s in (-1, 1):
        q = [g.p(s * 2.3, 0, LOW), g.p(s * 2.3, -0.75, LOW), g.p(s * 2.3, -0.75, 6.6), g.p(s * 2.3, 0, 6.6)]
        put(STONE, q if s > 0 else q[::-1], [(0, 1, 2, 3)])
        q = [g.p(0, 0.12, 8.55), g.p(s * 2.5, 0.12, 6.55), g.p(s * 2.5, -0.75, 6.55), g.p(0, -0.75, 8.55)]
        put(STONE, q if s < 0 else q[::-1], [(0, 1, 2, 3)])
    for w in (3.0, 3.4):
        ribbon(g, CARVED, [(x, y) for x, y in [*K.head(w, 2.2, 6.0 + (w - 2.7) * 0.6, "pointed", 6)[1:], (-w / 2, 2.2)]], 0.14, 0, 0.08)
    # the east gable stands over the choir
    f, U = coping(W1, 1)
    a, b = sorted((U(S0), U(N0)))
    wall(f, a, b, LOW, 10.6, kind=PLASTER)
    gable(f, U(TOP), 10.6, edge, [])


def gable(f, mid, h0, edge, holes):
    """The wall above the eaves, cut in floors so that the holes fit; edge(h) is half its width."""
    marks = sorted({h0, RIDGE, *(h for o in holes for h in (o["h0"], o["h1"]) if h > h0), *(np.linspace(h0, RIDGE, 6) if K.FINE else [])})
    for a, b in zip(marks, marks[1:], strict=False):
        cut = max((o["w"] / 2 for o in holes if o["h0"] < (a + b) / 2 < o["h1"]), default=0)
        if cut:
            for s in (-1, 1):
                q = [f.p(mid + s * cut, 0, a), f.p(mid + s * edge(a), 0, a), f.p(mid + s * edge(b), 0, b), f.p(mid + s * cut, 0, b)]
                put(PLASTER, q if s > 0 else q[::-1], [(0, 1, 2, 3)])
        else:
            put(PLASTER, [f.p(mid - edge(a), 0, a), f.p(mid + edge(a), 0, a), f.p(mid + edge(b), 0, b), f.p(mid - edge(b), 0, b)], [(0, 1, 2, 3)])
    for o in holes:                                            # the jambs, the panes and the spandrels, in a panel of their own
        wall(f, o["u"] - o["w"] / 2, o["u"] + o["w"] / 2, o["h0"], o["h1"], [o], kind=PLASTER)


def dormer(s, e, h, w=0.42):
    """One of the little dark vents along the foot of the tiles."""
    f = Face(s, e, 0, -1)
    put(SLATE, [f.p(-w, 0.45, h - 0.25), f.p(w, 0.45, h - 0.25), f.p(0, 0.45, h + 0.75), f.p(-w, -0.9, h - 0.1), f.p(w, -0.9, h - 0.1), f.p(0, -0.9, h + 1.0)],
        [(0, 1, 2), (1, 4, 5, 2), (3, 0, 2, 5)])
    put(LOUVRE, [f.p(-w * 0.6, 0.47, h - 0.18), f.p(w * 0.6, 0.47, h - 0.18), f.p(0, 0.47, h + 0.5)], [(0, 1, 2)])


# ---------- the south portal ----------
def apostle(f, u, h, o, tall=1.0, sway=0.0):
    """A figure on its bracket, under a little gabled roof."""
    if not K.FINE:
        return box(f, CARVED, u - 0.16, u + 0.16, o, o + 0.3, h, h + tall)
    put(CARVED, [f.p(u - 0.24, o + 0.40, h), f.p(u + 0.24, o + 0.40, h), f.p(u + 0.24, o, h), f.p(u - 0.24, o, h), f.p(u, o, h - 0.34)], [(0, 1, 2, 3), (1, 0, 4), (2, 1, 4), (0, 3, 4)])
    K.robed(f, u, o + 0.19, h, tall, sway)
    y = h + tall * 1.10
    slab(f, CARVED, [(u - 0.27, y), (u + 0.27, y), (u + 0.27, y + 0.10), (u, y + 0.40), (u - 0.27, y + 0.10)], o, o + 0.42, back=True)
    for s in (-1, 1):
        box(f, CARVED, u + s * 0.27 - 0.035, u + s * 0.27 + 0.035, o, o + 0.10, h - 0.1, y)


def portal():
    f = Face(0, -3.0, 0, -1)
    r, deep = 3.05, 1.55
    o = hole(0, 4.7, 2.3, 10.75, deep=deep, splay=0.24, back=None, n=8)
    wall(f, -r, r, LOW, 12.3, [o], kind=PLASTER)
    for s in (-1, 1):
        g = Face(s * r, 0, s, 0)
        sign = -g.u.x
        wall(g, *sorted((-3.0 * sign, S0 * sign)), LOW, 12.3, kind=PLASTER)
        box(f, STONE, *sorted((s * r, s * 2.36)), -0.05, 0.05, LOW, 8.6)          # the dressed piers
        box(f, STONE, *sorted((s * (r + 0.12), s * 2.30)), -0.05, 0.16, LOW, 3.1)
        quoins(f, s * r, 8.6, 12.1, -s)
    k = 1 - 0.24                                               # the niche's back, the door in it
    back = [(x * k, 2.3 + (y - 2.3) * (1 - 0.24 * 4.7 / 2 / (10.75 - 2.3))) for x, y in K.head(4.7, 2.3, 10.75, "pointed", 8)]
    b = Face(0, -3.0 + deep, 0, -1)
    slab(b, STONE, back, -0.2, 0.0)
    slab(b, DOOR, K.head(2.25, 2.3, 5.55, "round", 6), -0.1, 0.03)
    ribbon(b, STONE, [*K.head(2.55, 2.3, 5.70, "round", 6)[1:], (-1.275, 2.3)], 0.30, 0.0, 0.14)
    for w, d in ((4.86, -0.02), (4.40, -0.40), (4.05, -0.80), (3.74, -1.18)):                # the mouldings that step in
        top = 2.3 + (10.75 - 2.3) * (1 + (w - 4.7) * 0.07)
        ribbon(f, CARVED if w < 4.8 else STONE, [*K.head(w, 2.3, top, "pointed", 8)[1:], (-w / 2, 2.3)], 0.15 if w < 4.8 else 0.30, d - 0.12, d + 0.10)
    for h, us, tall in ((2.95, (-1.42, 1.42), 0.98), (4.55, (-1.42, 1.42), 0.98), (6.25, (-1.36, -0.68, 0.0, 0.68, 1.36), 0.92),
                        (7.82, (-0.90, -0.30, 0.30, 0.90), 0.86), (9.18, (-0.30, 0.30), 0.62)):
        for i, u in enumerate(us):
            apostle(b, u, h, 0.02, tall, 0.04 * (-1) ** i)
        if len(us) > 2:
            box(b, CARVED, us[0] - 0.42, us[-1] + 0.42, 0, 0.16, h - 0.20, h - 0.06, bottom=True)
    if K.FINE:
        for s in (-1, 1):                                     # two small shields over the arch
            slab(f, CARVED, [(s * 1.62 + x, 11.15 + y) for x, y in ((0, -0.36), (0.24, -0.12), (0.26, 0.24), (-0.26, 0.24), (-0.24, -0.12))], 0, 0.09)
    # its own gable, with a small pair of lights, and a saddle of tiles running back into the great roof
    pair = hole(0, 0.86, 12.6, 14.95, deep=0.4, splay=0.05, n=4)
    peak = 17.0
    edge = lambda h: float(np.interp(h, [12.3, peak], [r, 0.0]))  # noqa: E731
    marks = [12.3, 12.6, 14.95, peak]
    for a, c in zip(marks, marks[1:], strict=False):
        cut = 0.43 if a == 12.6 else 0
        if cut:
            for s in (-1, 1):
                q = [f.p(s * cut, 0, a), f.p(s * edge(a), 0, a), f.p(s * edge(c), 0, c), f.p(s * cut, 0, c)]
                put(PLASTER, q if s > 0 else q[::-1], [(0, 1, 2, 3)])
        else:
            put(PLASTER, [f.p(-edge(a), 0, a), f.p(edge(a), 0, a), f.p(edge(c), 0, c), f.p(-edge(c), 0, c)], [(0, 1, 2, 3)])
    wall(f, -0.43, 0.43, 12.6, 14.95, [pair], kind=PLASTER)
    lights(f, pair, 2, bar=0.10)
    surround(f, pair, 0.30)
    for s in (-1, 1):
        q = [(s * (r + 0.28), 12.15), (0, peak + 0.42), (0, peak - 0.30), (s * (r + 0.02), 11.95)]
        plate(f, STONE, q, -0.40, 0.14)
        for i in range(4 if K.FINE else 0):
            t = (i + 0.7) / 4.4
            K.leaf(f.p(s * (r + 0.28) * (1 - t), -0.1, 12.15 + (peak + 0.42 - 12.15) * t), f.u * s + Vector((0, 0, 0.8)), 0.24)
        box(f, STONE, *sorted((s * (r + 0.30), s * (r - 0.25))), -0.45, 0.20, 11.75, 12.2, bottom=True)
        tiles(CHAPEL, (0, -2.7, peak), (0, 1.9, peak), (s * 3.2, -1.7, 12.3), (s * 3.2, -2.7, 12.3))
    K.finial(f.p(0, -0.13, peak + 0.6), 0.55)
    for i, w in enumerate((3.0, 3.35, 3.7)):                  # three steps
        box(f, STONE, -w, w, -1.4, 0.45 + 0.36 * i, LOW, 2.28 - 0.15 * i)


# ---------- the choir, its chapel, and the corner by the tower ----------
APSE = [(12.1, 3.5), (21.6, 3.4), (24.4, 6.1), (24.1, 9.5), (21.5, 11.9), (12.1, 11.9)]


def choir():
    for i, (a, b) in enumerate(zip(APSE, APSE[1:], strict=False)):
        f = Face.between(a, b)
        m = f.long / 2 if f.long < 6 else f.long * 0.62
        o = [hole(m, 1.55, 6.4, 13.4, deep=0.55, splay=0.12, n=6)] if i < 4 else []
        side(f, 0, f.long, 16.0, o, n=2)
        if K.FINE and i < 4:                                  # the pierced stones under its eaves
            for u in np.arange(f.long * 0.2, f.long, 2.2):
                slab(f, LOUVRE, [(u + 0.26 * math.cos(q), 14.9 + 0.26 * math.sin(q)) for q in np.linspace(0, math.tau, 8, endpoint=False)], -0.02, 0.015)
    for c, d in (((21.7, 3.3), (0.38, -1)), ((24.5, 6.0), (1, -0.42)), ((24.2, 9.6), (1, 0.40)), ((21.6, 12.0), (0.40, 1))):
        n = Vector(d).normalized()
        K.corner((c[0] - 0.2 * n.x, c[1] - 0.2 * n.y), 0.95, 1.95, tuple(n), LOW, [(5.3, 0.35), (13.2, 0.7)], False)
        f = Face(c[0] + 0.35 * n.x, c[1] + 0.35 * n.y, *n)
        p = f.p(0, 0, 0)
        if K.FINE:
            K.pinnacle((p.y, -p.x), 15.4, 0.62, 1.1, 1.7, math.atan2(f.n.y, f.n.x), buds=2)
    y, r = 16.1, 0.4
    eaves = [(12.0, 3.5 - r), (21.6 + 0.2, 3.4 - r), (24.4 + r, 6.0), (24.1 + r, 9.6), (21.5 + 0.2, 11.9 + r), (12.0, 11.9 + r)]
    tip, back = (19.4, 7.65, 24.0), (12.0, 7.65, 22.1)
    g = (18.92, 7.65, 22.1)                                   # where the ridge runs into the tent over the choir's end
    tiles(CHOIR, (*eaves[0], y), (17.4, eaves[0][1], y), g, back)
    tiles(CHOIR, (*eaves[5], y), (17.4, eaves[5][1], y), g, back)
    ring = [(17.4, eaves[0][1]), *eaves[1:5], (17.4, eaves[5][1])]
    for a, b in zip(ring, ring[1:], strict=False):
        tiles(CHOIR, (*a, y), (*b, y), tip)
    for q in (ring[0], ring[-1]):
        tiles(CHOIR, (*q, y), tip, g)
    beam(HIP, back, g, 0.15)
    for q in ring:
        beam(HIP, (*q, y + 0.05), (tip[0], tip[1], tip[2] + 0.05), 0.12)
    p = at(tip[0], tip[1], tip[2])
    K.finial(p + Vector((0, 0, 0.2)), 0.5, SLATE)
    K.cross(p + Vector((0, 0, 0.7)), 1.5, SLATE, 0.045)
    if K.FINE:
        dormer(19.6, 4.1, 17.3)
    # the south chapel, three sides of an eight, its roof a tent against the nave
    ring = [(12.1, -1.2), (14.9, -1.2), (16.9, 0.7), (16.9, 3.5)]
    peak = (12.2, 3.5, 16.2)
    for i, (a, b) in enumerate(zip(ring, ring[1:], strict=False)):
        f = Face.between(a, b)
        o = [hole(f.long * (0.62 if i == 0 else 0.5), 0.95, 6.0, 9.6, deep=0.45, splay=0.1, n=5)]
        side(f, 0, f.long, 11.2, o, n=2)
        A, B = [(q[0] + (0.25 if j else 0), q[1] - (0.35 if j < 2 else 0.1)) for j, q in ((i, a), (i + 1, b))]  # noqa: N806
        tiles(CHAPEL, (*A, 11.3), (*B, 11.3), peak)
        if i:
            beam(HIP, (*A, 11.35), peak, 0.10)
    tiles(CHAPEL, (17.15, 3.4, 11.3), (17.15, 3.5, 11.3), peak)
    # and the lean-to that fills the corner between choir and tower
    f = Face(17.0, 0, 1, 0)
    sign = -f.u.x
    side(f, *sorted((11.9 * sign, 16.9 * sign)), 11.5)
    tiles(CHAPEL, (12.1, 11.9, 16.0), (17.2, 11.9, 16.0), (17.2, 16.9, 11.6), (12.1, 16.9, 11.6))
    put(PLASTER, [at(17.0, 11.9, 11.5), at(17.0, 16.9, 11.5), at(17.0, 11.9, 15.9)], [(0, 1, 2), (2, 1, 0)])


# ---------- the north side ----------
def north():
    f = Face(0, 23.6, 0, 1)                                   # looking south: u runs to the west
    o = [hole(-s, 1.1, 5.2, 8.2, deep=0.45, splay=0.1, n=5) for s in (-3.9, 2.6, 8.8)]
    side(f, -12.0, 7.6, 10.1, o, n=2)
    w = Face(-7.6, 0, -1, 0)
    sign = -w.u.x
    side(w, *sorted((N0 * sign, 23.6 * sign)), 10.1, [hole(20.3 * sign, 1.1, 5.2, 8.2, deep=0.45, splay=0.1, n=5)], n=2)
    side(Face(0, N0, 0, 1), 7.6, -W0, 10.4)
    y = 10.25
    for a, b in ((-7.9, -0.65), (-0.65, 5.9)):
        m = (a + b) / 2
        i, j = (m, 14.8, 15.5), (m, 20.3, 15.5)
        for s in (a, b):
            tiles(NORTH, (s, N0 - 0.2, 11.4), (s, 24.0, y), j, i)
        tiles(NORTH, (a, 24.0, y), (b, 24.0, y), j)
        beam(HIP, i, j, 0.12)
        for s in (a, b):
            beam(HIP, j, (s, 24.0, y + 0.05), 0.09)
    tiles(NORTH, (5.9, N0 - 0.4, 12.4), (12.1, N0 - 0.4, 12.4), (12.1, 24.0, y), (5.9, 24.0, y))
    for c, d in (((-7.6, 23.6), (-0.7, 0.7)), ((-0.6, 23.5), (0, 1)), ((6.2, 23.5), (0, 1))):
        K.corner(c, 0.9, 1.0, d, LOW, [(5.2, 0.3), (8.6, 0.5)], False)


# ---------- the tower ----------
def tower():
    s0, e0 = TOWER
    for ds, de in ((0, -1), (1, 0), (0, 1), (-1, 0)):
        f = Face(s0 + ds * HALF, e0 + de * HALF, ds, de)
        up = [hole(u, 0.52, 33.35, 34.75, "round", deep=0.45, back=LOUVRE, n=4) for u in (-0.36, 0.36)]
        low = [hole(u, 0.52, 27.5, 28.95, "round", deep=0.45, back=LOUVRE, n=4) for u in (-0.36, 0.36)]
        slit = [hole(0, 0.42, 19.0, 20.4, "round", deep=0.4, back=LOUVRE, n=3)]
        wall(f, -HALF, HALF, BASE, HEAD, [*up, *low, *slit], kind=PLASTER)
        wall(f, -HALF, HALF, LOW, BASE, out=0.14)
        quad(STONE, f.p(-HALF, 0.14, BASE), f.p(HALF, 0.14, BASE), f.p(HALF, 0, BASE + 0.14), f.p(-HALF, 0, BASE + 0.14))
        for s in (-1, 1):
            quoins(f, s * HALF, BASE + 0.2, HEAD - 0.75, -s, 0.98, 0.58, 0.46)
        for h in (31.15, 22.6, 12.9):
            course(f, -HALF, HALF, h, 0.26, 0.16)
        course(f, -HALF, HALF, HEAD - 0.42, 0.30, 0.20)
        course(f, -HALF, HALF, HEAD, 0.55, 0.52)
        for a, b in ((33.2, 34.9), (27.35, 29.1)):            # each pair of lights in its frame, under a pediment
            for u in (-0.80, 0.0, 0.80):
                box(f, STONE, u - 0.10, u + 0.10, -0.05, 0.07, a, b)
            box(f, STONE, -1.05, 1.05, -0.05, 0.12, b, b + 0.14, bottom=True)
            box(f, STONE, -1.0, 1.0, -0.05, 0.14, a - 0.15, a, bottom=True)
            for s in (-1, 1):
                q = [(s * 1.02, b + 0.14), (0, b + 1.42), (0, b + 1.18), (s * 0.80, b + 0.14)]
                plate(f, STONE, q, -0.05, 0.13)
        for u in (-2.0, 0.0, 2.0) if K.FINE else ():
            slab(f, LOUVRE, [(u - 0.16, 36.9), (u + 0.16, 36.9), (u + 0.16, 37.2), (u - 0.16, 37.2)], -0.02, 0.012)
        box(f, STONE, -1.02, 1.02, -0.05, 0.07, DIAL - 1.0, DIAL + 1.0, bottom=True)
        quad(CLOCK, *(f.p(u, 0.085, DIAL + h) for u, h in ((-0.90, -0.90), (0.90, -0.90), (0.90, 0.90), (-0.90, 0.90))))
    helm()


def helm():
    """The copper: a skirt from square to eight sides, the great onion with its year, a lantern, a small onion, the cross."""
    s0, e0 = TOWER
    c = at(s0, e0, 0)
    m = K.M.setdefault(COPPER, K.Mesh())
    n = 16
    turn = [math.tau * i / n for i in range(n)]
    square = [1 / max(abs(math.cos(a)), abs(math.sin(a))) for a in turn]
    eight = [1 / math.cos((a + math.pi / 8) % (math.pi / 4) - math.pi / 8) for a in turn]

    def rows(profile):
        return [[c + Vector((math.cos(a) * r * (q + (o - q) * t), math.sin(a) * r * (q + (o - q) * t), h)) for a, q, o in zip(turn, square, eight, strict=True)] for r, h, t in profile]
    skirt = [(4.84, 38.42, 0), (4.84, 38.62, 0), (4.45, 39.05, 0.1), (3.98, 39.75, 0.55), (3.66, 40.6, 1), (3.56, 41.3, 1), (3.70, 41.42, 1), (3.70, 41.60, 1), (3.50, 41.66, 1)]
    onion = [(3.50, 41.66, 1), (3.82, 41.95, 1), (4.02, 42.45, 1), (4.06, 42.95, 1), (3.92, 43.55, 1), (3.55, 44.15, 1), (2.95, 44.70, 1), (2.32, 45.15, 1), (1.98, 45.55, 1), (1.82, 45.95, 1)]
    if not K.FINE:
        skirt, onion = skirt[::2], onion[::3]
    m.grid(rows(skirt), cap=False)
    m.grid(rows(onion), cap=False)
    top = [(1.95, 45.95, 1), (1.95, 46.15, 1), (1.62, 46.35, 1), (1.62, 46.7, 1)]
    m.grid(rows(top), cap=False)
    r = 1.55
    for k in range(8):                                        # the lantern: eight sides, a louvred light in each
        a = k * math.pi / 4
        f = Face(0, 0, math.sin(a), -math.cos(a))
        f.o = c + f.n * r
        half = r * math.tan(math.pi / 8)
        o = [hole(0, 0.66, 46.95, 48.75, "round", deep=0.22, back=LOUVRE, n=4)]
        wall(f, -half, half, 46.6, 49.2, o, kind=COPPER)
        if K.FINE:
            box(f, COPPER, -half - 0.05, -half + 0.10, -0.1, 0.08, 46.6, 49.2)
            ribbon(f, COPPER, [*K.head(0.80, 46.95, 48.85, "round", 4)[1:], (-0.40, 46.95)], 0.10, 0, 0.07)
    m.grid(rows([(1.55, 49.15, 1), (1.92, 49.35, 1), (1.98, 49.55, 1), (1.55, 49.72, 1), (1.42, 49.95, 1), (1.62, 50.30, 1), (1.66, 50.65, 1), (1.42, 51.15, 1), (0.95, 51.65, 1), (0.52, 52.10, 1), (0.34, 52.50, 1),
                 (0.50, 52.66, 1), (0.50, 52.80, 1), (0.26, 52.98, 1), (0.17, 53.8, 1), (0.10, 54.75, 1)][:: 1 if K.FINE else 2]), cap=False)
    g = K.M.setdefault(GILT, K.Mesh())
    k = 10 if K.FINE else 5
    g.grid([[c + Vector((0.36 * math.sin(p) * math.cos(q), 0.36 * math.sin(p) * math.sin(q), 55.05 - 0.36 * math.cos(p))) for q in (math.tau * i / k for i in range(k))] for p in np.linspace(0.1, math.pi - 0.1, 7 if K.FINE else 4)])
    K.cross(c + Vector((0, 0, 55.35)), 1.9, SLATE, 0.05)
    if K.FINE:                                                # the year on its south side
        f = Face(0, 0, 0, -1)
        f.o = c
        put_year(f, 4.02, 42.48)


def put_year(f, o, h, tall=0.78):
    """1841, the year this helm went up, as the photograph shows it."""
    figure = {"1": [[(0.10, 0.78), (0.24, 1.0), (0.24, 0.0)]], "8": [[(0.25 + 0.19 * math.cos(q), 0.76 + 0.22 * math.sin(q)) for q in np.linspace(0, math.tau, 9)], [(0.25 + 0.23 * math.cos(q), 0.27 + 0.26 * math.sin(q)) for q in np.linspace(0, math.tau, 9)]],
              "4": [[(0.36, 0.0), (0.36, 1.0), (0.02, 0.30), (0.52, 0.30)]]}
    x = -1.02 * tall
    for d in "1841":
        for line in figure[d]:
            ribbon(f, PLASTER, [(x + u * tall, h + v * tall) for u, v in line], 0.105, o - 0.1, o + 0.10)
        x += 0.52 * tall


LOOK = {PLASTER: (0.78, 0.76, 0.70), COPPER: (0.10, 0.16, 0.13), ARMS: (0.45, 0.35, 0.45), CHOIR: (0.35, 0.25, 0.35), CHAPEL: (0.4, 0.2, 0.15), NORTH: (0.35, 0.25, 0.35), HIP: (0.6, 0.38, 0.08)}


def preview(folder, mesh):
    from cathedral import LOOK as STONES
    STONES.update(LOOK)
    p, _, _, kind, tri = mesh
    me = bpy.data.meshes.new("shown")
    me.from_pydata([tuple(q) for q in p], [], [tuple(t) for t in tri])
    order = sorted(STONES)
    for k in order:
        mat = bpy.data.materials.new(f"look{k}")
        mat.use_nodes = True
        mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*STONES[k], 1)
        me.materials.append(mat)
    me.polygons.foreach_set("material_index", [order.index(int(kind[t[0]])) for t in tri])
    bpy.context.collection.objects.link(bpy.data.objects.new("shown", me))
    ground = bpy.data.meshes.new("ground")
    ground.from_pydata([(-400, -400, 1.8), (400, -400, 1.8), (400, 400, 1.8), (-400, 400, 1.8)], [], [(0, 1, 2, 3)])
    bpy.context.collection.objects.link(bpy.data.objects.new("ground", ground))
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("sky")
    scene.world.use_nodes = True
    back = scene.world.node_tree.nodes["Background"].inputs
    back["Color"].default_value, back["Strength"].default_value = (0.35, 0.5, 0.8, 1), 0.8
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4.0, 0.01, (0.35, 0.75, 0.3)
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera, scene.render.engine = cam, "CYCLES"
    scene.cycles.samples, scene.cycles.use_denoising = 12, False
    scene.view_settings.view_transform = "Standard"
    for name, eye, to, lens, size in (("south", (42, 2, 9), (0, 3, 21), 26, (1000, 1000)), ("portal", (13, 1.5, 5), (0, 0, 8), 26, (900, 900)), ("helm", (22, 4, 52), (-21, 16.4, 44), 40, (800, 1000)),
                                      ("north", (-62, -40, 42), (-10, 3, 14), 32, (1200, 900)), ("east", (18, 58, 30), (-8, 12, 14), 32, (1200, 900))):
        cam.location = eye
        cam.rotation_euler = (Vector(to) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = lens
        scene.render.resolution_x, scene.render.resolution_y = size
        scene.render.filepath = str(folder / f"marko-{name}.png")
        bpy.ops.render.render(write_still=True)


def build(fine):
    K.FINE = fine
    K.M.clear()
    for part in (nave, portal, choir, north, tower):
        part()
    p, n, kind, tri = K.corners(K.M)
    sky = K.open_sky(p, n, tri, 40 if fine else 24, 4.0)
    print("near" if fine else "far", len(p), "corners", len(tri), "triangles, top", round(p[:, 2].max(), 1), {k: len(m.f) for k, m in sorted(K.M.items())})
    return p, n, sky, kind, tri


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=Path("web/models"))
    ap.add_argument("--preview", type=Path)
    a = ap.parse_args(sys.argv[1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="cycles")
    t = time.time()
    near, far = build(True), build(False)
    for name, mesh in (("marko-near", near), ("marko", far)):
        parts = K.split(mesh)
        print(f"{name} {K.write(a.out / f'{name}.bin.gz', parts) / 1024:.0f} KB in {len(parts)} pieces, {time.time() - t:.0f} s")
    if a.preview:
        a.preview.mkdir(parents=True, exist_ok=True)
        preview(a.preview, near)


if __name__ == "__main__":
    main()
