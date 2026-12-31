"""The TMK 2200 as its passenger sees it: the car of blender/tmk2200.py with a finer inside, for the one tram the visitor rides.

    python blender/tmk_inside.py --out web/models

The body, the bogies and the plan of the seats are that script's own (web/tram-plan.js). What is finer here: seats with a
cushion and round shoulders, bent tubes, panes with round corners in a rubber seal, the door gear's cover with the line's
map, validators, buttons, the ceiling's grooves and slots, pleated joints, a driver's desk with a seat. And light: where the
plain car has one number a texel, how much a corner is shut in, this one has three, baked with the sky and the lamps in
their places: that number, the daylight that comes in by the panes, and what the ceiling's strips give at night.

Output: tmk2200-in.glb.gz, read by web/glb.js as the plain one is, its light in an AVIF atlas.
"""
from __future__ import annotations

import argparse
import io
import math
import sys
import time
from pathlib import Path

import bpy  # noqa: I001  (bmesh and mathutils exist only once bpy is in)
import bmesh
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import tmk2200 as T  # noqa: E402
from tmk2200 import BOGIES, BOX_IN, BOX_TOP, CENTRE, END, FLOOR, GAP, HEAD, MID, NOSE, PLAN, RAIL, SILL, SUSP, Part, half_width, turned  # noqa: E402

PICTURES = T.table("PICTURES")       # where on the page's sheet each picture is
SHEET = (1024, 512)


# ---------- shapes ----------
def fillet(pts, r: float, n: int = 5) -> list[Vector]:
    """A bent tube's middle line: the corners of a polyline rounded."""
    pts = [Vector(q) for q in pts]
    out = [pts[0]]
    for a, b, c in zip(pts, pts[1:], pts[2:], strict=False):
        u, v = a - b, c - b
        reach = min(r, u.length * 0.49, v.length * 0.49)
        p0, p1 = b + u.normalized() * reach, b + v.normalized() * reach
        out += [p0 * (1 - t) ** 2 + b * 2 * t * (1 - t) + p1 * t * t for t in (k / n for k in range(n + 1))]
    out.append(pts[-1])
    return [q for k, q in enumerate(out) if k == 0 or (q - out[k - 1]).length > 1e-5]


def tube(p: Part, pts, r: float, mat: str, seg: int = 12, bend: float = 0.05, closed: bool = False, caps: bool = True) -> None:
    path = fillet(pts, bend) if bend and len(pts) > 2 else [Vector(q) for q in pts]
    if closed:
        path = path[:-1] if (path[0] - path[-1]).length < 1e-5 else path
    n = len(path)
    ahead = [((path[(k + 1) % n] - path[k - 1]) if closed or 0 < k < n - 1 else (path[1] - path[0]) if k == 0 else (path[-1] - path[-2])).normalized() for k in range(n)]
    side = ahead[0].orthogonal().normalized()
    rings = []
    for k in range(n):
        if k:                                                # carried along the line without a twist
            side = (ahead[k - 1].rotation_difference(ahead[k]) @ side).normalized()
        up = ahead[k].cross(side)
        rings.append([path[k] + (side * math.cos(t) + up * math.sin(t)) * r for t in (2 * math.pi * j / seg for j in range(seg))])
    pairs = list(zip(rings, rings[1:] + ([rings[0]] if closed else []), strict=False))
    for a, b in pairs:
        for j in range(seg):
            i = (j + 1) % seg
            p.face([a[j], a[i], b[i], b[j]], mat, True)
    if caps and not closed:
        p.face(rings[0][::-1], mat)
        p.face(rings[-1], mat)


def rbox(p: Part, c, s, mat: str, r: float = 0.01, seg: int = 3, rot: Matrix | None = None) -> None:
    """A box with round edges."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2]))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(r, 0.49 * min(s)), segments=seg, affect="EDGES", profile=0.5)
    p._merge(bm, c, mat, rot, smooth=True)


def quad(p: Part, c, u, v, mat: str, uvs=None) -> None:
    """A flat plate round c, half of it along u and half along v; it looks along u x v."""
    c, u, v = Vector(c), Vector(u), Vector(v)
    p.face([c - u - v, c + u - v, c + u + v, c - u + v], mat, uvs=uvs)


def picture(p: Part, c, u, v, name: str) -> None:
    """One of the page's pictures (web/tram-panels.js draws them): u to its right, v up."""
    x, y, w, h = PICTURES[name]
    a, b, lo, hi = x / SHEET[0], (x + w) / SHEET[0], y / SHEET[1], (y + h) / SHEET[1]
    quad(p, c, u, v, "panel", [(a, 1 - hi), (b, 1 - hi), (b, 1 - lo), (a, 1 - lo)])


def outline(a0: float, a1: float, b0: float, b1: float, r: float, n: int = 5, m: int = 4) -> list[tuple[float, float]]:
    """A rounded rectangle, anticlockwise from its lower right corner: n steps a corner, m up each side, for the wall bends."""
    pts = []
    for k, ((cx, cz), start) in enumerate((((a1 - r, b0 + r), -90), ((a1 - r, b1 - r), 0), ((a0 + r, b1 - r), 90), ((a0 + r, b0 + r), 180))):
        pts += [(cx + r * math.cos(t), cz + r * math.sin(t)) for t in (math.radians(start + 90 * i / n) for i in range(n + 1))]
        if k in (0, 2):
            z0, z1 = pts[-1][1], (b1 - r if k == 0 else b0 + r)
            pts += [(pts[-1][0], z0 + (z1 - z0) * i / m) for i in range(1, m)]
    return pts


def ring(p: Part, side: int, outer, inner, d0: float, d1: float, mat: str, smooth: bool = False) -> None:
    """The wall between two outlines, d0 and d1 behind its outer face, seen from inside."""
    def at(q, d):
        return (q[0], side * (half_width(q[1]) - d), q[1])
    for i in range(len(outer)):
        j = (i + 1) % len(outer)
        q = [at(outer[i], d0), at(outer[j], d0), at(inner[j], d1), at(inner[i], d1)]
        p.face(q if side > 0 else q[::-1], mat, smooth)


def along(p: Part, line, x0: float, x1: float, side: int, mat: str, smooth: bool = True) -> None:
    """A moulding: the line (y, z) drawn along the car, y from the middle towards `side`; it looks up and in."""
    for (y0, z0), (y1, z1) in zip(line[:-1], line[1:], strict=True):
        q = [(x0, side * y0, z0), (x1, side * y0, z0), (x1, side * y1, z1), (x0, side * y1, z1)]
        p.face(q if side > 0 else q[::-1], mat, smooth)


# ---------- the walls ----------
def lining(p: Part, side: int, x0: float, x1: float, solid) -> None:
    def deep(z: float, d: float) -> float:
        return half_width(z) - d
    boxes = PLAN[p.name]["wheels"] if p.name in PLAN else []
    for edges in solid:
        a, b = edges[0], edges[-1]
        p.wall(side, a, b, FLOOR + 0.07, SILL - 0.03, "lining", 0.06, inner=True)
        along(p, [(1.03, FLOOR + 0.001), (deep(FLOOR + 0.02, 0.066), FLOOR + 0.02), (deep(FLOOR + 0.07, 0.066), FLOOR + 0.07), (deep(FLOOR + 0.075, 0.06), FLOOR + 0.075)], a, b, side, "rubber")
        # the ledge under the panes, with a round nose
        w = half_width(SILL)
        along(p, [(w - 0.012, SILL + 0.046), (w - 0.060, SILL + 0.040), (w - 0.098, SILL + 0.034), (w - 0.108, SILL + 0.024), (w - 0.108, SILL + 0.008),
                  (w - 0.098, SILL - 0.004), (w - 0.070, SILL - 0.014), (w - 0.060, SILL - 0.030)][::-1], a, b, side, "shell")
        # the heater along the foot of the wall, but where the wheels are
        free = [(a, b)]
        for c0, c1 in boxes:
            free = [q for u, v in free for q in ((u, min(v, c0)), (max(u, c1), v)) if q[1] - q[0] > 0.5]
        for u, v in free:
            rbox(p, ((u + v) / 2, side * 1.035, FLOOR + 0.135), (v - u - 0.10, 0.075, 0.13), "shell", 0.016)
            k = u + 0.12
            while k < v - 0.12:
                quad(p, (k, side * (1.035 - 0.0382), FLOOR + 0.135), (0.012 * -side, 0, 0), (0, 0, 0.040), "rubber")
                k += 0.055
        for e0, e1 in zip(edges[:-1], edges[1:], strict=True):
            m = min(0.075, (e1 - e0) * 0.2)
            edge, hole = outline(e0, e1, SILL + 0.030, HEAD, 0.002), outline(e0 + m, e1 - m, SILL + 0.055, HEAD - 0.062, 0.070)
            lip, seal = outline(e0 + m + 0.010, e1 - m - 0.010, SILL + 0.062, HEAD - 0.070, 0.062), outline(e0 + m + 0.032, e1 - m - 0.032, SILL + 0.080, HEAD - 0.090, 0.045)
            ring(p, side, edge, hole, 0.060, 0.060, "lining")
            ring(p, side, hole, lip, 0.060, 0.040, "lining", True)
            ring(p, side, lip, seal, 0.040, 0.0165, "rubber")
            if e1 - e0 > 1.1:                                # the hinged upper light: its bar and its two latches
                y = side * (half_width(2.16) - 0.030)
                rbox(p, ((e0 + e1) / 2, y, 2.16), (e1 - e0 - 0.21, 0.034, 0.040), "black", 0.008)
                for u in (-0.28, 0.28):
                    rbox(p, ((e0 + e1) / 2 + u * (e1 - e0) / 1.6, y - side * 0.024, 2.175), (0.075, 0.020, 0.022), "black", 0.006)
    p.wall(side, x0, x1, HEAD - 0.005, HEAD + 0.05, "lining", 0.06, inner=True)


def leaf(p: Part, side: int, rim, hole, e: float, glass: float, k: int) -> None:
    """A door's leaf from inside: a frame with a round-cornered pane in its seal, the grab rail, the button that opens it."""
    a, b, z0, z1 = rim
    g0, g1, h0, h1 = hole
    edge, open_ = outline(a, b, z0, z1, 0.002), outline(g0, g1, h0, h1, 0.060)
    ring(p, side, edge, open_, e, e, "shell")
    ring(p, side, open_, outline(g0 + 0.020, g1 - 0.020, h0 + 0.020, h1 - 0.020, 0.045), e, glass + 0.003, "rubber")
    x = b - 0.038 if k % 2 == 0 else a + 0.038
    y = [side * (half_width(z) - e) for z in (0.92, 1.72)]
    tube(p, [(x, y[0], 0.92), (x, side * 0.995, 0.92), (x, side * 0.995, 1.72), (x, y[1], 1.72)], 0.0145, "pole", 12, 0.045)
    if k == 0:
        q = side * (half_width(1.30) - e)
        x = a + 0.038 if k % 2 == 0 else b - 0.038
        rbox(p, (x, q - side * 0.006, 1.30), (0.060, 0.022, 0.060), "dash", 0.008)
        p.cyl((x, q - side * 0.0175, 1.30), 0.021, 0.006, "go", "y", 16)
        p.cyl((x, q - side * 0.0190, 1.30), 0.015, 0.008, "steel", "y", 16)


# ---------- the seats ----------
def curve(keys, shares) -> list[tuple[float, float]]:
    """Points at these shares of a smooth line through the keys (Catmull and Rom's)."""
    k = [keys[0], *keys, keys[-1]]
    fine = []
    for a, b, c, d in zip(k, k[1:], k[2:], k[3:], strict=False):
        for i in range(12):
            t = i / 12
            fine.append(tuple(0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in (0, 1)))
    fine.append(tuple(keys[-1]))
    s = np.r_[0, np.cumsum([math.dist(p, q) for p, q in zip(fine, fine[1:], strict=False)])]
    at = np.asarray(shares) * s[-1]
    return [(float(np.interp(v, s, [f[0] for f in fine])), float(np.interp(v, s, [f[1] for f in fine]))) for v in at]


KEYS = [(0.212, 0.770), (0.230, 0.800), (0.214, 0.832), (0.16, 0.838), (0.05, 0.828), (-0.07, 0.822), (-0.150, 0.834), (-0.190, 0.880),
        (-0.206, 0.96), (-0.222, 1.08), (-0.243, 1.21), (-0.266, 1.34), (-0.286, 1.44), (-0.299, 1.492), (-0.312, 1.500)]
ACROSS = [-1, -0.955, -0.86, -0.80, -0.62, -0.32, 0, 0.32, 0.62, 0.80, 0.86, 0.955, 1]
# Closer together at the pan's front lip and at the shoulders, where the outline turns.
SHARES = [*np.linspace(0, 0.075, 7)[:-1], *np.linspace(0.075, 0.88, 17)[:-1], *(1 - 0.12 * np.cos(np.linspace(0, math.pi / 2, 11)))]
ROWS, WIDE = len(SHARES), 0.218


def seat(p: Part, x: float, y: float, face: float, hold: int = 0) -> None:
    """One seat: a moulded shell with round shoulders and a cushion a centimetre proud of it. hold: the side (1 left) with a hand hold."""
    to, line = turned(x, y, face), curve(KEYS, SHARES)
    run = np.r_[0, np.cumsum([math.dist(a, b) for a, b in zip(line, line[1:], strict=False)])]
    total = run[-1]

    def wide(s: float) -> float:
        w = WIDE
        for d, r in ((s - 0.05, 0.045), (total - 0.018 - s, 0.085)):
            if d < r:
                w = min(w, WIDE - r + math.sqrt(max(0.0, r * r - (r - max(d, 0.0)) ** 2)))
        return w
    front, back = [], []
    for k, (u, z) in enumerate(line):
        a, b = line[max(0, k - 1)], line[min(ROWS - 1, k + 1)]
        n = math.dist(a, b)
        nu, nz = (b[1] - a[1]) / n, -(b[0] - a[0]) / n                       # out of the seat, towards who sits in it
        w = wide(run[k])
        soft = min(1.0, max(0.0, min(run[k] - 0.075, total - 0.075 - run[k]) / 0.022))
        rim = min(1.0, max(0.0, (total - 0.02 - run[k]) / 0.14)) * min(1.0, run[k] / 0.06)       # the dish runs out towards the shoulders and the lip
        row = []
        for f in ACROSS:
            lift = 0.030 * abs(f) ** 3 * rim + (0.011 * soft if abs(f) < 0.83 else 0.0)
            row.append(to(u + nu * lift, f * w, z + nz * lift))
        front.append(row)
        thick = 0.020 * min(1.0, 8 * run[k] / total + 0.35, 10 * (total - run[k]) / total + 0.25)
        back.append([to(u - nu * thick + nu * 0.026 * rim * abs(f) ** 3, f * w * 0.992, z - nz * thick + nz * 0.026 * rim * abs(f) ** 3) for f in (-1, -0.86, 0, 0.86, 1)])
    for k in range(ROWS - 1):
        cloth = run[k] > 0.070 and run[k + 1] < total - 0.070
        for j in range(len(ACROSS) - 1):
            p.face([front[k][j], front[k][j + 1], front[k + 1][j + 1], front[k + 1][j]], "seat" if cloth and 3 <= j <= 8 else "shell", True)
        for j in range(4):
            p.face([back[k][j + 1], back[k][j], back[k + 1][j], back[k + 1][j + 1]], "shell", True)
        p.face([back[k][0], front[k][0], front[k + 1][0], back[k + 1][0]], "shell", True)
        p.face([front[k][-1], back[k][-1], back[k + 1][-1], front[k + 1][-1]], "shell", True)
    if hold:
        v = hold * 0.232
        tube(p, [to(-0.236, hold * 0.208, 1.150), to(-0.262, v + hold * 0.024, 1.180), to(-0.318, v + hold * 0.024, 1.470), to(-0.330, v - hold * 0.02, 1.553),
                 to(-0.330, hold * 0.06, 1.553), to(-0.312, hold * 0.045, 1.490)], 0.0125, "pole", 12, 0.045)


def seats(p: Part, name: str) -> None:
    plan = PLAN[name]
    over = plan["wheels"]
    for x, y, face in plan["seats"]:
        to, wall = turned(x, y, face), math.copysign(1.0, y)
        if any(a < x < b for a, b in over):
            seat(p, x, y, face)
            continue
        mate = any(abs(o[0] - x) < 0.01 and o[1] * y > 0 and abs(o[1]) < abs(y) for o in plan["seats"])
        seat(p, x, y, face, 0 if mate else int(-wall * math.copysign(1, math.cos(math.radians(face)))))
        # hung from the wall: a tray under the shell, two beams, and one leg on the aisle's side
        rbox(p, to(-0.02, 0, 0.752), (0.30, 0.35, 0.026), "dash", 0.010)
        for u in (-0.09, 0.09):
            q = to(u, 0, 0)
            rbox(p, (q[0], (wall * 1.075 + y - wall * 0.19) / 2, 0.722), (0.034, abs(1.075 - abs(y) + 0.19), 0.042), "steel", 0.007)
        if not mate:
            q = to(0.0, 0, 0)
            tube(p, [(q[0], y, FLOOR), (q[0], y, 0.712)], 0.0205, "steel", 14)
            p.cyl((q[0], y, FLOOR + 0.007), 0.050, 0.014, "steel", seg=18)
    for a, b in over:                                        # the housings over the wheels: a bench with a back, its lids and its vents
        for s in (-1, 1):
            rbox(p, ((a + b) / 2, s * (BOX_IN + 1.10) / 2, (FLOOR + 0.05 + BOX_TOP) / 2), (b - a, 1.10 - BOX_IN, BOX_TOP - FLOOR - 0.05), "shell", 0.040, 4)
            rbox(p, ((a + b) / 2, s * (BOX_IN + 1.10) / 2 + s * 0.012, FLOOR + 0.040), (b - a - 0.03, 1.08 - BOX_IN, 0.080), "rubber", 0.006, 1)
            rbox(p, ((a + b) / 2, s * 1.030, (BOX_TOP + SILL - 0.02) / 2), (b - a - 0.02, 0.120, SILL - BOX_TOP + 0.03), "shell", 0.030, 4)
            for c in (a + (b - a) * 0.25, (a + b) / 2, a + (b - a) * 0.75):
                quad(p, (c, s * (BOX_IN - 0.0006), (FLOOR + BOX_TOP) / 2 + 0.03), (0.0025 * -s, 0, 0), (0, 0, 0.150), "rubber")
            for c in (a + (b - a) * 0.125, a + (b - a) * 0.875):
                for k in range(6):
                    quad(p, (c, s * (BOX_IN - 0.0006), 0.500 + 0.026 * k), (0.110 * -s, 0, 0), (0, 0, 0.006), "rubber")


# ---------- the ceiling, the rails, the doors' gear ----------
CEILING = [("lining", [(0.0, 2.935), (0.290, 2.935)]), ("rubber", [(0.290, 2.935), (0.296, 2.944), (0.310, 2.944), (0.316, 2.934)]),
           ("strip", [(0.316, 2.934), (0.360, 2.928), (0.420, 2.920), (0.462, 2.914)]), ("rubber", [(0.462, 2.914), (0.466, 2.922), (0.478, 2.920), (0.484, 2.910)]),
           ("lining", [(0.484, 2.910), (0.58, 2.895), (0.67, 2.872), (0.75, 2.843), (0.82, 2.808), (0.885, 2.765), (0.94, 2.714), (0.985, 2.655), (1.018, 2.600), (1.042, 2.545)])]


def ceiling(p: Part, x0: float, x1: float) -> None:
    for s in (-1, 1):
        for mat, line in CEILING:
            for (y0, z0), (y1, z1) in zip(line[:-1], line[1:], strict=True):
                q = [(x0, s * y0, z0), (x1, s * y0, z0), (x1, s * y1, z1), (x0, s * y1, z1)]
                p.face(q[::-1] if s > 0 else q, mat, True)
    n = max(2, round((x1 - x0) / 1.15))
    for k in range(1, n):                                    # the joints between the panels: a hair of dark
        x = x0 + k * (x1 - x0) / n
        for s in (-1, 1):
            line = CEILING[-1][1]
            for (y0, z0), (y1, z1) in zip(line[:-1], line[1:], strict=True):
                q = [(x - 0.002, s * y0, z0 - 0.0012), (x + 0.002, s * y0, z0 - 0.0012), (x + 0.002, s * y1, z1 - 0.0012), (x - 0.002, s * y1, z1 - 0.0012)]
                p.face(q[::-1] if s > 0 else q, "rubber")
        quad(p, (x, 0, 2.9338), (0.002, 0, 0), (0, -0.290, 0), "rubber")
    m = int((x1 - x0 - 0.3) / 0.115)                         # the air comes down through slots in the middle panel
    for k in range(m):
        x = (x0 + x1) / 2 + (k - (m - 1) / 2) * 0.115
        for s in (-1, 1):
            quad(p, (x, s * 0.165, 2.9336), (0.047, 0, 0), (0, -0.0065, 0), "rubber")
            quad(p, (x, s * 0.125, 2.9336), (0.047, 0, 0), (0, -0.0065, 0), "rubber")
    x = x0 + (x1 - x0) * 0.72                                # an eye that watches, a voice that calls the stops
    p.cyl((x, 0, 2.927), 0.058, 0.018, "white", seg=24)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=10, radius=0.043)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > 0.002], context="VERTS")
    p._merge(bm, (x, 0, 2.918), "black", None, smooth=True)
    x = x0 + (x1 - x0) * 0.27
    p.cyl((x, 0, 2.930), 0.075, 0.012, "shell", seg=28)
    for r, count in ((0.0, 1), (0.018, 6), (0.036, 12), (0.054, 18)):
        for k in range(count):
            t = 2 * math.pi * k / count
            quad(p, (x + r * math.cos(t), r * math.sin(t), 2.9236), (0.0042, 0, 0), (0, -0.0042, 0), "rubber")


def strap(p: Part, x: float, y: float, z: float) -> None:
    """A strap round the rail and the loop to hold."""
    for u in (-0.0205, 0.0205):
        quad(p, (x, y + u, z - 0.045), (0.014 * (1 if u < 0 else -1), 0, 0), (0, 0, 0.055), "rubber")
    arc = [(y + 0.0205 * math.cos(t), z + 0.010 + 0.0205 * math.sin(t)) for t in (math.pi * k / 6 for k in range(7))]
    for (y0, z0), (y1, z1) in zip(arc[:-1], arc[1:], strict=True):
        p.face([(x - 0.014, y1, z1), (x + 0.014, y1, z1), (x + 0.014, y0, z0), (x - 0.014, y0, z0)][::-1], "rubber", True)
    rbox(p, (x, y, z - 0.118), (0.036, 0.046, 0.050), "rubber", 0.008)
    c = z - 0.142
    tube(p, [(x, y, c), (x + 0.040, y, c - 0.012), (x + 0.064, y, c - 0.112), (x - 0.064, y, c - 0.112), (x - 0.040, y, c - 0.012), (x, y, c)], 0.0092, "dash", 10, 0.022, closed=True)


def stop_button(p: Part, x: float, y: float, s: float) -> None:
    rbox(p, (x + s * 0.004, y, 1.500), (0.062, 0.062, 0.120), "dash", 0.014)
    p.cyl((x + s * 0.037, y, 1.485), 0.0185, 0.010, "button", "x", 18)
    picture(p, (x + s * 0.0358, y, 1.532), (0, s * 0.024, 0), (0, 0, 0.011), "stop")


def validator(p: Part, x: float, y: float, s: float) -> None:
    rbox(p, (x + s * 0.030, y, 1.740), (0.085, 0.125, 0.230), "dash", 0.018, 4)
    rbox(p, (x - s * 0.012, y, 1.740), (0.060, 0.060, 0.120), "rubber", 0.010)
    picture(p, (x + s * 0.0732, y, 1.752), (0, s * 0.050, 0), (0, 0, 0.082), "card")


def gear(p: Part, c: float, w: float) -> None:
    """The cover of the door's gear over the opening: the line's map on it, a lamp at each end that warns."""
    x0, x1 = c - w / 2 - 0.06, c + w / 2 + 0.06
    line = [(1.050, 2.470), (0.960, 2.470), (0.936, 2.478), (0.924, 2.500), (0.898, 2.642), (0.888, 2.668), (0.900, 2.752)]
    for (y0, z0), (y1, z1) in zip(line[:-1], line[1:], strict=True):
        p.face([(x0, -y0, z0), (x1, -y0, z0), (x1, -y1, z1), (x0, -y1, z1)][::-1], "lining", True)
    for x, s in ((x0, -1), (x1, 1)):
        q = [(x, -y, z) for y, z in line] + [(x, -1.050, 2.752)]
        p.face(q if s < 0 else q[::-1], "lining")
    n = Vector((0, 0.9838, -0.1801))                         # the slope the map lies on
    up = Vector((0, 0.1801, 0.9838))
    m = Vector((c, -0.911, 2.571)) + n * 0.0012
    wide = min(0.62, w / 2 - 0.02)
    picture(p, m, (-wide, 0, 0), up * (wide / 12.8), "line")
    for x in (x0 + 0.05, x1 - 0.05):
        q = Vector((x, -0.948, 2.4694))
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=8, radius=0.017)
        p._merge(bm, q, "button", None, smooth=True)


def interior(p: Part, name: str, x0: float, x1: float, doors=(), signs=()) -> None:
    plan = PLAN[name]
    p.face([(x0, -1.08, FLOOR), (x1, -1.08, FLOOR), (x1, 1.08, FLOOR), (x0, 1.08, FLOOR)], "floor")
    ceiling(p, x0, x1)
    seats(p, name)
    low = 2.90
    for s in (-1, 1):                                        # the rails overhead bend up into the ceiling at both ends of the section
        y, h = s * RAIL["y"], RAIL["h"]
        tube(p, [(x0 + 0.10, y, low + 0.01), (x0 + 0.10, y, h), (x1 - 0.10, y, h), (x1 - 0.10, y, low + 0.01)], 0.0170, "pole", 14, 0.11)
        m = max(1, round((x1 - x0) / 1.7))
        for k in range(1, m):
            hx = x0 + 0.10 + k * (x1 - x0 - 0.20) / m
            if any(abs(q[0] - hx) < 0.3 and abs(abs(q[1]) - RAIL["y"]) < 0.13 and q[1] * s > 0 for q in plan["poles"]):
                continue
            tube(p, [(hx, y, h), (hx, y, low + 0.01)], 0.0125, "pole", 12)
            p.cyl((hx, y, h), 0.0235, 0.050, "dash", "x", 14)
            p.cyl((hx, y, low + 0.002), 0.030, 0.012, "dash", seg=16)
        k = x0 + 0.62
        while k < x1 - 0.4:
            if not any(abs(q[0] - k) < 0.09 and abs(q[1] - y) < 0.13 for q in plan["poles"]):
                strap(p, k, y, h)
            k += RAIL["step"]
    for x, y in plan["poles"]:
        top = 2.90
        tube(p, [(x, y, FLOOR), (x, y, top)], 0.0172, "pole", 16)
        for z, r in ((FLOOR + 0.006, 0.042), (top - 0.004, 0.036)):
            p.cyl((x, y, z), r, 0.012, "dash", seg=20)
        s = math.copysign(1.0, y)
        if abs(abs(y) - RAIL["y"]) > 0.004:                  # a short arm to the rail beside it
            tube(p, [(x, y, RAIL["h"]), (x, s * RAIL["y"], RAIL["h"])], 0.0135, "pole", 12)
        p.cyl((x, y, RAIL["h"]), 0.0235, 0.062, "dash", seg=16)
    for c, w in doors:
        # the step's edge: a yellow strip with ribs, the cover over the door
        quad(p, (c, -1.030, FLOOR + 0.0022), (w / 2, 0, 0), (0, 0.040, 0), "pole")
        for k in range(4):
            quad(p, (c, -1.054 + 0.016 * k, FLOOR + 0.0030), (w / 2 - 0.02, 0, 0), (0, 0.0024, 0), "rubber")
        gear(p, c, w)
        for x, y in plan["poles"]:
            if y > -0.48 or not 0 < abs(x - c) - w / 2 < 0.13:
                continue
            s = math.copysign(1.0, c - x)
            stop_button(p, x, y, s)
            pane = any(abs(o[0] - x) < 1.0 and o[1] < 0 and (o[0] - x) * s < 0 for o in plan["seats"])
            if pane:                                         # a pane that keeps the draught off the seats, in a bent tube
                p.face([(x, -1.060, 0.66), (x, y - 0.026, 0.66), (x, y - 0.026, 1.80), (x, -1.060, 1.80)], "glass")
                for z in (0.645, 1.815):
                    tube(p, [(x, -1.075, z), (x, y, z)], 0.0135, "pole", 12)
                    p.cyl((x, y, z), 0.0235, 0.052, "dash", seg=16)
                for z in (0.80, 1.66):
                    rbox(p, (x, y - 0.030, z), (0.022, 0.030, 0.044), "dash", 0.006)
            if pane or len(doors) == 1:
                validator(p, x, y, s)
    if name == "second":                                     # opposite the doors: a rest to lean on, and the place for a chair or a pram
        for x, what in ((1.72, "chair"), (-1.72, "pram")):
            tilt = Matrix.Rotation(0.30, 4, "X")
            rbox(p, (x, 1.000, 1.165), (1.02, 0.060, 0.170), "seat", 0.026, 4, tilt)
            for u in (-0.40, 0.40):
                rbox(p, (x + u, 1.045, 1.130), (0.036, 0.080, 0.036), "steel", 0.006)
            picture(p, (x + 0.42, half_width(1.95) - 0.0170, 1.90), (0.085, 0, 0), (0, 0, 0.085), what)
        rbox(p, (0.985, 0.845, 1.20), (0.045, 0.34, 0.86), "dash", 0.020, 4)
    if name in ("front", "rear"):
        x = 0.55 if name == "front" else -0.62
        picture(p, (x, half_width(2.30) - 0.0170, 2.32), (0.075, 0, 0), (0, 0, 0.075), "camera")
    for x in {"front": (-1.70,), "second": (0.0,), "middle": (), "rear": (0.30,)}[name]:   # a hammer on the post, to break the pane with
        y = half_width(1.72) - 0.060
        rbox(p, (x, y - 0.012, 1.72), (0.062, 0.024, 0.170), "button", 0.008)
        tube(p, [(x, y - 0.030, 1.655), (x, y - 0.030, 1.775)], 0.0075, "dash", 10)
        p.cyl((x, y - 0.030, 1.775), 0.011, 0.056, "steel", "x", 12)
    for x in signs:                                          # what comes next, across the aisle, read from both ends
        rbox(p, (x, 0, 2.782), (0.075, 0.90, 0.176), "black", 0.012)
        for u in (-0.30, 0.30):
            tube(p, [(x, u, 2.86), (x, u, 2.94)], 0.010, "dash", 10)
        for s in (-1, 1):
            quad(p, (x + s * 0.0382, 0, 2.782), (0, s * 0.425, 0), (0, 0, 0.0665), "sign_in", [(0, 0), (1, 0), (1, 1), (0, 1)])


def back_wall(p: Part, xb: float) -> None:
    """Behind the last seats: the desk for driving backwards in the depot, shut in a cabinet, and the end's own lining."""
    T.nose(p, xb, -1, True, liner=True)
    ths = list(range(-90, 91, 10))
    for t0, t1 in zip(ths[:-1], ths[1:], strict=True):
        a, b = T.nose_point(xb, -1, 1.10, 1.17, t0, 0.05), T.nose_point(xb, -1, 1.10, 1.17, t1, 0.05)
        ia, ib = (max(a[0], xb - 0.18), a[1] * 0.985, 1.115), (max(b[0], xb - 0.18), b[1] * 0.985, 1.115)
        p.face([ia, (a[0], a[1], 1.115), (b[0], b[1], 1.115), ib][::-1], "dash_top")
    rbox(p, (xb - 0.20, 0, 0.735), (0.10, 2.12, 0.78), "lining", 0.030, 4)
    for y in (-0.53, 0.0, 0.53):
        quad(p, (xb - 0.1494, y, 0.72), (0, 0.002, 0), (0, 0, 0.34), "rubber")
    for y in (-0.10, 0.10):
        rbox(p, (xb - 0.144, y, 0.86), (0.014, 0.050, 0.090), "dash", 0.006)
    tube(p, [(xb - 0.16, -0.90, 1.150), (xb - 0.10, -0.90, 1.205), (xb - 0.10, 0.90, 1.205), (xb - 0.16, 0.90, 1.150)], 0.0165, "pole", 14, 0.06)
    x = xb - 0.02
    p.face([(xb + 0.02, 1.05, 2.905), (xb - 0.40, 0.95, 2.905), (xb - 0.40, -0.95, 2.905), (xb + 0.02, -1.05, 2.905)], "lining")
    p.face([(x + 0.06, -1.05, FLOOR), (xb - 0.6, -1.0, FLOOR), (xb - 0.6, 1.0, FLOOR), (x + 0.06, 1.05, FLOOR)][::-1], "floor")


def bellows() -> Part:
    """The joint from inside: round pleats, the turntable's ring in the floor; the outer ribs as they are."""
    p = T.bellows(plain=False)
    w, folds = 0.62, 14
    half = [(1.005, FLOOR), (1.030, 0.70), (1.040, 1.02), (1.038, 1.80), (1.022, 2.40), (0.998, 2.58), (0.950, 2.70), (0.870, 2.785), (0.76, 2.838), (0.60, 2.876), (0.40, 2.900), (0.20, 2.910), (0.0, 2.912)]
    arch = [(-y, z) for y, z in half] + [(y, z) for y, z in half[-2::-1]]
    steps = folds * 4

    def at(k, y, z):
        t = 0.978 + 0.022 * math.cos(2 * math.pi * k / 4)
        return (-w / 2 + k * w / steps, y * t, z if z < 2.55 else z - (1 - t) * 1.1)
    for k in range(steps):
        for (y0, z0), (y1, z1) in zip(arch[:-1], arch[1:], strict=True):
            p.face([at(k, y0, z0), at(k, y1, z1), at(k + 1, y1, z1), at(k + 1, y0, z0)], "grille", True)
    for x in (-w / 2 + 0.012, w / 2 - 0.012):                # the frame each half of the car ends in
        for (y0, z0), (y1, z1) in zip(arch[:-1], arch[1:], strict=True):
            for (a, da), (b, db) in (((x - 0.022, 1.0), (x - 0.022, 0.972)), ((x - 0.022, 0.972), (x + 0.022, 0.972)), ((x + 0.022, 0.972), (x + 0.022, 1.0))):
                def lie(u, y, z, t):
                    return (u, y * t, z if z < 2.55 else z - (1 - t) * 1.6)
                p.face([lie(a, y0, z0, da), lie(a, y1, z1, da), lie(b, y1, z1, db), lie(b, y0, z0, db)], "dash", True)
    # the plate one walks over, and its ring
    n, r = 48, 0.93
    for k in range(n):
        t0, t1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
        a = [(q * math.cos(t), q * math.sin(t)) for t in (t0, t1) for q in (r, r - 0.016)]
        if max(abs(q[0]) for q in a) > w / 2:
            continue
        p.face([(a[0][0], a[0][1], FLOOR + 0.003), (a[2][0], a[2][1], FLOOR + 0.003), (a[3][0], a[3][1], FLOOR + 0.003), (a[1][0], a[1][1], FLOOR + 0.003)], "steel")
    for x in (-w / 2 + 0.03, w / 2 - 0.03):
        quad(p, (x, 0, FLOOR + 0.0032), (0.022, 0, 0), (0, 0.98, 0), "steel")
    return p


def cab() -> Part:
    """The driver's place: the plain one's desk and glass, with a seat one could sit in and what lies about on a desk."""
    p, xb = T.cab(plain=False), END / 2 - NOSE
    x = xb - 0.62
    rbox(p, (x + 0.02, 0, 0.930), (0.50, 0.50, 0.110), "dash", 0.045, 4)
    rbox(p, (x - 0.235, 0, 1.300), (0.105, 0.47, 0.680), "dash", 0.045, 4, Matrix.Rotation(-0.10, 4, "Y"))
    rbox(p, (x - 0.285, 0, 1.735), (0.080, 0.27, 0.180), "dash", 0.035, 4, Matrix.Rotation(-0.10, 4, "Y"))
    for s in (-1, 1):
        tube(p, [(x - 0.20, s * 0.275, 1.150), (x + 0.12, s * 0.275, 1.150)], 0.026, "dash", 12)
    p.box((x, 0, 0.62), (0.20, 0.20, 0.52), "under")
    x = xb - 1.00
    for y0, y1, z0, z1 in ((-1.075, 1.075, FLOOR, 1.12), (-1.04, 1.04, 2.42, 2.92), (-1.07, -0.99, 1.12, 2.42), (0.99, 1.07, 1.12, 2.42), (-0.20, -0.14, 1.12, 2.42)):
        rbox(p, (x, (y0 + y1) / 2, (z0 + z1) / 2), (0.034, y1 - y0, z1 - z0), "lining", 0.008)
    for y in (-0.655, -0.165):                               # the door to the driver, its handle and its lock
        quad(p, (x - 0.0176, y, 0.74), (0, -0.0022, 0), (0, 0, 0.36), "rubber")
    tube(p, [(x - 0.018, -0.225, 1.02), (x - 0.055, -0.225, 1.02), (x - 0.055, -0.335, 1.02)], 0.0085, "steel", 12, 0.015)
    p.cyl((x - 0.020, -0.225, 0.955), 0.012, 0.008, "steel", "x", 14)
    tube(p, [(x - 0.018, 0.16, 1.175), (x - 0.070, 0.16, 1.175), (x - 0.070, 0.92, 1.175), (x - 0.018, 0.92, 1.175)], 0.0145, "pole", 14, 0.035)
    picture(p, (x - 0.0186, 0.54, 2.68), (0, -0.21, 0), (0, 0, 0.150), "driver")
    p.cyl((x - 0.075, 0.985, 0.60), 0.062, 0.36, "button", seg=20)                    # the extinguisher
    p.cyl((x - 0.075, 0.985, 0.805), 0.020, 0.06, "dash", seg=12)
    # what the right hand reaches: two rows of keys in collars, the emergency button in its yellow ring, the voice to the car
    slope = Matrix.Rotation(-0.39, 4, "Y")
    for row in range(2):
        for k in range(7):
            c = Vector((xb + 0.415 - 0.085 * row, -0.50 - 0.068 * k, 1.062 - 0.035 * row))
            rbox(p, c, (0.040, 0.040, 0.010), "rubber", 0.004, 2, slope)
            rbox(p, c + Vector((0, 0, 0.007)), (0.028, 0.028, 0.012), ("white", "white", "go", "white", "pole", "white", "button")[(k + 3 * row) % 7], 0.005, 2, slope)
    p.cyl((xb + 0.24, -0.93, 1.022), 0.036, 0.012, "pole", seg=24)
    p.cyl((xb + 0.24, -0.93, 1.042), 0.012, 0.04, "dash", seg=12)
    p.cyl((xb + 0.24, -0.93, 1.064), 0.026, 0.018, "button", seg=24)
    tube(p, [(xb + 0.50, 0.52, 1.10), (xb + 0.46, 0.52, 1.24), (xb + 0.30, 0.44, 1.34)], 0.0055, "rubber", 8, 0.06)
    p.cyl((xb + 0.292, 0.436, 1.344), 0.011, 0.045, "rubber", "x", 12)
    for k in range(26):                                       # the air for the windscreen
        t = math.radians(-62 + 124 * k / 25)
        a = T.nose_point(xb, 1, 1.10, 1.17, math.degrees(t), 0.13)
        quad(p, (a[0], a[1], 1.1025), (0.030 * math.cos(t), 0.030 * math.sin(t) * 0.8, 0), (-0.004 * math.sin(t), 0.004 * math.cos(t), 0), "rubber")
    rbox(p, (xb + 0.46, -0.50, 1.120), (0.150, 0.090, 0.018), "rubber", 0.006)        # a radio, a pad with the day's runs
    rbox(p, (xb + 0.55, 0.55, 1.108), (0.200, 0.140, 0.010), "white", 0.003)
    return p


# ---------- the light ----------
def weigh(ob) -> np.ndarray:
    """What the passenger looks at gets the picture's texels: the outside a third along a side, the thin tubes as little."""
    me = ob.data
    names = [m.name for m in me.materials]
    if ob.name in ("bogie", "pantograph", "handle"):
        return np.full(len(me.polygons), 0.25)
    share = {"pole": 0.34, "steel": 0.4, "rubber": 0.5, "dash": 0.55, "under": 0.25, "unit": 0.25, "roof": 0.25, "blue": 0.3, "blue_deep": 0.3,
             "silver": 0.3, "black": 0.4, "glass": 0.1, "wind": 0.1, "sign": 0.1, "sign_in": 0.1, "strip": 0.1, "head": 0.2, "tail": 0.2, "amber": 0.2, "screen": 0.2, "go": 0.2}
    out = np.array([share.get(names[p.material_index], 1.0) for p in me.polygons])
    for k, p in enumerate(me.polygons):
        x, y, z = p.center
        if z > 2.97 or z < 0.33 or abs(y) > half_width(z) - 0.005:
            out[k] = min(out[k], 0.3)
    return out


def bake(obs, size: int, samples: int, lamp_samples: int, keep: Path | None):
    """Three pictures on one unwrapping: how shut in each spot is, the day that reaches it, and the lamps."""
    if keep and keep.exists():
        light = np.load(keep).astype(np.float32)
        T.unwrap(obs, light.shape[0], weigh)
        return [light[..., k] for k in range(3)]
    sc = bpy.context.scene
    ao = T.bake_ao(obs, size, samples, weigh)
    out = [channel(ao, size)]
    clear = [bpy.data.materials[n] for n in ("glass", "wind") if n in bpy.data.materials]
    for m in clear:
        m.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.06
    lamps = [(m, m.node_tree.nodes["Principled BSDF"]) for m in bpy.data.materials if T.MATS.get(m.name, ("", 0, 0, ""))[3] == "lamp"]
    world = bpy.data.worlds.new("day")
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes["Background"]
    geo, sep, ramp = nt.nodes.new("ShaderNodeTexCoord"), nt.nodes.new("ShaderNodeSeparateXYZ"), nt.nodes.new("ShaderNodeValToRGB")
    # The street as a car stands in it: the ground a fifth as bright as the sky, the houses to twenty degrees up, then the sky.
    nt.links.new(geo.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.0, (0.20, 0.20, 0.20, 1)
    e[1].position, e[1].color = 1.0, (1, 1, 1, 1)
    for at, v in ((0.03, 0.24), (0.12, 0.36), (0.30, 0.42), (0.42, 0.85)):
        q = e.new(at)
        q.color = (v, v, v, 1)
    sc.cycles.max_bounces, sc.cycles.diffuse_bounces, sc.cycles.transparent_max_bounces = 6, 5, 12
    sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False
    sc.cycles.sample_clamp_indirect = 4.0
    img = bpy.data.images["tmk_ao"]
    for what, n in (("day", samples), ("lamps", lamp_samples)):
        t = time.time()
        sc.world = world if what == "day" else None
        for m, node in lamps:
            node.inputs["Emission Strength"].default_value = (4.0 if m.name == "strip" else 0.0) if what == "lamps" else 0.0
        sc.cycles.samples = n
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=5, use_clear=True)
        out.append(channel(img, size))
        print(what, f"{time.time() - t:.0f} s, most {np.percentile(out[-1], 99.5):.3f}, middle {np.median(out[-1][out[-1] > 0]):.3f}", flush=True)
    if keep:
        np.save(keep, np.stack(out, -1).astype(np.float16))
    return out


def channel(img, size: int) -> np.ndarray:
    a = np.empty(size * size * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(size, size, 4)[..., 0].copy()


def smooth(v: np.ndarray, times: int) -> np.ndarray:
    """The sampler's grain, off: medians keep the corners, one mean evens what is left."""
    around = [(dy, dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1)]
    for how in [np.median] * times + [np.mean]:
        v = how(np.stack([np.roll(v, s, (0, 1)) for s in around]), 0)
    return v


def atlas(light) -> bytes:
    """The three as one picture, each through a square root (the page squares them): R shut in, G the day, B the lamps."""
    from PIL import Image
    ao, day, lamp = light
    px = [ao, np.sqrt(np.clip(smooth(day, 2) / DAY, 0, 1)), np.sqrt(np.clip(smooth(lamp, 2) / LAMP, 0, 1))]
    im = Image.fromarray((np.clip(np.stack(px, -1), 0, 1) * 255 + 0.5).astype(np.uint8)[::-1], "RGB")
    out = io.BytesIO()
    im.save(out, "AVIF", quality=62, subsampling="4:4:4", speed=4)
    return out.getvalue()


DAY, LAMP = 0.62, 0.62          # what the brightest matters come to; web/tram-model.js multiplies by them


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=Path("web/models"))
    ap.add_argument("--size", type=int, default=2048)
    ap.add_argument("--samples", type=int, default=96)
    ap.add_argument("--lamp-samples", type=int, default=160)
    ap.add_argument("--keep", type=Path, help="write the raw light here, or read it from here when it is there")
    ap.add_argument("--plain", action="store_true", help="no light: a quick look at the shapes")
    args = ap.parse_args(sys.argv[1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="cycles")
    bpy.ops.preferences.addon_enable(module="io_scene_gltf2")
    T.KIT.update(lining=lining, leaf=leaf, interior=interior, back_wall=back_wall)

    obs = [T.front().done(CENTRE["front"]), T.suspended("second").done(CENTRE["second"]), T.middle().done(0), T.rear().done(CENTRE["rear"])]
    joints = bellows().done(CENTRE["second"] + SUSP / 2 + GAP / 2)
    desk = cab().done(CENTRE["front"])
    truck, panto, lever = T.bogie().done(BOGIES[0]), T.pantograph().done(0), T.handle().done(0)
    lever.location = (CENTRE["front"] + END / 2 - NOSE + 0.30, 0.66, 1.075)
    near = [*obs, joints, truck, panto, desk, lever]
    for o in near:
        T.shade(o, 40.0 if o in (*obs, joints, desk) else 61.0)
    print("triangles", {o.name: sum(len(f.vertices) - 2 for f in o.data.polygons) for o in near}, flush=True)

    # The other half of the car stands there while the light is baked: the joints are open at both ends.
    copies = []
    for src, xs in ((obs[1], [CENTRE["fourth"]]), (joints, [-(CENTRE["second"] + SUSP / 2 + GAP / 2), MID / 2 + GAP / 2, -MID / 2 - GAP / 2])):
        for x in xs:
            o = src.copy()
            o.location.x = x
            bpy.context.collection.objects.link(o)
            copies.append(o)
    if args.plain:
        light = [np.ones((64, 64), np.float32)] * 3
        img = bpy.data.images.new("tmk_ao", 64, 64)
        for ob in near:
            ob.data.uv_layers.new(name="ao")
    else:
        light = bake(near, args.size, args.samples, args.lamp_samples, args.keep)
        img = bpy.data.images["tmk_ao"]
    for o in copies:
        bpy.data.objects.remove(o)
    mats = {f: T.final_material(f, img) for f in T.FINAL}
    for o in near:
        T.to_vertex_colours(o, mats)
    args.out.mkdir(parents=True, exist_ok=True)
    T.export(args.out / "tmk2200-in.glb", near, ("image/avif", atlas(light)))


if __name__ == "__main__":
    main()
