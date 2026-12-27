"""Two houses everybody who comes to Zagreb sees first: the main station (Ferenc Pfaff, 1892) and the Hotel Esplanade
(Dionis Sunko, 1925), for the real look, in place of the city model's boxes.

    $S/bin/python blender/landmarks.py --out web/models [--preview DIR]

Measured: every outline, the station's three heights and its lower ends, the hotel's height, its four lower corners and
the hall in its yard come from the city's own 3D model. The rest is read off the photographs on their cards (Palauenc05,
CC BY-SA 4.0, for the hotel, taken square on from the garden: its 43.5 m are 767 pixels, and the corners' ten metres come
out right by the same measure; the station's by the pavilions' and the middle's known heights). Neither picture shows the
hotel's other three sides or the platforms: those carry the same rows of windows, plainer.

The axes are the map's: x east, y north, z up, the origin in ORIGINS on the pavement; the file is blender/trg.py's, in
steps of 1/UNIT metre.
"""
from __future__ import annotations

import argparse
import itertools
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import bpy  # isort: skip
import numpy as np
from mathutils import Vector
from trg import BRONZE, IRON, SLATE, Mesh, assemble, preview, write

CREAM_LETTERS, PLASTER, ROSE, TRIM, TILE, SLATES, WINDOW = 13, 16, 17, 18, 19, 20, 21   # the kinds of web/trg.js; a window's is told apart below
OWN = {PLASTER, ROSE, TRIM, TILE, SLATES, WINDOW, SLATE, IRON, CREAM_LETTERS, BRONZE}
UNIT = 300
ORIGINS = {"hotel": (-104.5, 871.45), "station": (115.0, 934.0)}
FOOT = -1.5                                                                # walls go on into the ground, which is not level


class Build:
    """Meshes by kind, and the ways to put faces into them that look outward."""
    def __init__(self, origin):
        self.o, self.m = origin, {}

    def mesh(self, kind):
        return self.m.setdefault(kind, Mesh())

    def face(self, kind, pts, to):
        """A flat face turned towards `to` (a direction)."""
        p = [Vector(q) for q in pts]
        n = sum(((p[k] - p[0]).cross(p[k + 1] - p[0]) for k in range(1, len(p) - 1)), Vector())
        if n.length < 1e-9:
            return
        self.mesh(kind).add(p if n.dot(Vector(to)) > 0 else p[::-1], [tuple(range(len(p)))])

    def solid(self, kind, verts, faces):
        """A convex body: every face away from its middle."""
        v = [Vector(q) for q in verts]
        c = sum(v, Vector()) / len(v)
        for f in faces:
            p = [v[i] for i in f]
            self.face(kind, p, sum(p, Vector()) / len(p) - c)


class Side:
    """One side of a house from a to b (the map's x and z), left to right as one stands before it: s metres along it, out
    metres towards whoever looks, z up."""
    def __init__(self, b, a, c):
        self.b = b
        self.a, d = Vector((*a, 0)), Vector((*c, 0)) - Vector((*a, 0))
        self.long, self.d = d.length, d.normalized()
        self.mid = self.long / 2
        self.front = Vector((-self.d.y, -self.d.x, 0))                     # in the file's axes: x east, y north

    def at(self, s, out, z):
        x, y = self.a.x + s * self.d.x - out * self.d.y, self.a.y + s * self.d.y + out * self.d.x
        return Vector((x - self.b.o[0], -(y - self.b.o[1]), z))

    def along(self):
        return Vector((self.d.x, -self.d.y, 0))

    def quad(self, kind, s0, s1, z0, z1, out):
        self.b.face(kind, [self.at(s0, out, z0), self.at(s1, out, z0), self.at(s1, out, z1), self.at(s0, out, z1)], self.front)

    def box(self, kind, s0, s1, o0, o1, z0, z1, back=False):
        """A block on the wall; its back, which nobody sees, is left out."""
        v = [self.at(s, o, z) for z in (z0, z1) for s, o in ((s0, o0), (s1, o0), (s1, o1), (s0, o1))]
        self.b.solid(kind, v, [(0, 1, 2, 3), (4, 5, 6, 7), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), *([(0, 1, 5, 4)] if back else [])])

    def slab(self, kind, outline, o0, o1):
        """An outline (s, z), going round either way, as a slab whose front is at o1."""
        area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(outline, outline[1:] + outline[:1], strict=True))
        p = outline if area > 0 else outline[::-1]
        self.b.face(kind, [self.at(s, o1, z) for s, z in p], self.front)
        for (s0, z0), (s1, z1) in zip(p, p[1:] + p[:1], strict=True):
            to = self.along() * (z1 - z0) + Vector((0, 0, -(s1 - s0)))
            self.b.face(kind, [self.at(s0, o0, z0), self.at(s1, o0, z1), self.at(s1, o1, z1), self.at(s0, o1, z0)], to)

    def run(self, kind, profile, s0, s1, ends=(1, 1), base=0.0):
        """A moulding: a profile (out, z) from below upward, run along the wall. ends: 1 where it turns a corner outward, -1
        inward, 0 where it is cut off."""
        k = lambda o, e, s, way: s + way * e * (o - base)  # noqa: E731
        for (o0, z0), (o1, z1) in itertools.pairwise(profile):
            to = self.front * (z1 - z0) + Vector((0, 0, -(o1 - o0)))
            self.b.face(kind, [self.at(k(o0, ends[0], s0, -1), o0, z0), self.at(k(o0, ends[1], s1, 1), o0, z0), self.at(k(o1, ends[1], s1, 1), o1, z1), self.at(k(o1, ends[0], s0, -1), o1, z1)], to)
        for e, s, way in ((ends[0], s0, -1), (ends[1], s1, 1)):
            if e == 0:
                self.b.face(kind, [self.at(s, o, z) for o, z in profile] + [self.at(s, base - 0.02, profile[-1][1]), self.at(s, base - 0.02, profile[0][1])], self.along() * way)

    def turned(self, kind, s, out, profile, n=14):
        """A profile (radius, z) turned about an upright axis."""
        c = self.at(s, out, 0)
        ring = [(math.cos(math.tau * j / n), math.sin(math.tau * j / n)) for j in range(n)]
        for (r0, z0), (r1, z1) in itertools.pairwise(profile):
            for j in range(n):
                (ax, ay), (bx, by) = ring[j], ring[(j + 1) % n]
                pts = [c + Vector((ax * r0, ay * r0, z0)), c + Vector((bx * r0, by * r0, z0)), c + Vector((bx * r1, by * r1, z1)), c + Vector((ax * r1, ay * r1, z1))]
                if min(r0, r1) < 1e-6:
                    pts = pts[:3] if r1 < 1e-6 else [pts[0], pts[2], pts[3]]
                self.b.face(kind, pts, Vector((ax + bx, ay + by, 0)) * (z1 - z0) + Vector((0, 0, 2 * (r0 - r1))))

    # ---- walls with holes, and what is in the holes
    def wall(self, kind, s0, s1, z0, z1, holes=(), out=0.0, frame=TRIM):
        """holes: dicts of s (the middle), w, z, h, and what window() takes."""
        cut = [(h["s"] - h["w"] / 2, h["s"] + h["w"] / 2, h["z"], h["z"] + h["h"]) for h in holes]
        S = sorted({s0, s1, *(round(v, 4) for c in cut for v in c[:2])})
        Z = sorted({z0, z1, *(round(v, 4) for c in cut for v in c[2:])})
        for a, b in itertools.pairwise(S):
            for c, d in itertools.pairwise(Z):
                if not any(h[0] - 1e-3 < (a + b) / 2 < h[1] and h[2] < (c + d) / 2 < h[3] for h in cut):
                    self.quad(kind, a, b, c, d, out)
        for h in holes:
            self.window(kind, frame, out=out, **h)

    def window(self, kind, frame, s, w, z, h, out=0.0, deep=0.24, arch=False, bars=(1, 1), light=0.09, sill=True, hood=None):
        """A hole's sides, the glass at its back and the wooden bars before it. bars: how many upright and how many across."""
        r, a, b, up = w / 2, s - w / 2, s + w / 2, Vector((0, 0, 1))
        spring = z + h - r if arch else z + h
        curve = [(s + r * math.cos(q), spring + r * math.sin(q)) for q in np.linspace(0, math.pi, 11)] if arch else [(b, z + h), (a, z + h)]
        back = out - deep
        ring = [(a, z), (b, z), *curve]
        if arch:                                                            # what the round top leaves of the square hole
            for k, corner in ((1, (b, z + h)), (-1, (a, z + h))):
                half = curve[:6] if k > 0 else curve[5:]
                for p, q in itertools.pairwise(half):
                    self.b.face(kind, [self.at(*p[:1], out, p[1]), self.at(q[0], out, q[1]), self.at(corner[0], out, corner[1])], self.front)
        for (p0, q0), (p1, q1) in zip(ring, ring[1:] + ring[:1], strict=True):
            to = -(self.along() * (q1 - q0) + up * -(p1 - p0))
            self.b.face(kind, [self.at(p0, out, q0), self.at(p1, out, q1), self.at(p1, back, q1), self.at(p0, back, q0)], to)
        self.b.face(WINDOW, [self.at(p, back, q) for p, q in ring], self.front)
        f = back + 0.05
        top = lambda x: spring + math.sqrt(max(0.0, r * r - (x - s) ** 2)) if arch else z + h  # noqa: E731
        for x in (a + light / 2, b - light / 2, *(a + w * (i + 1) / (bars[0] + 1) for i in range(bars[0]))):
            self.quad(frame, x - light / 2, x + light / 2, z, min(top(x - light / 2), top(x + light / 2)) if arch else z + h, f)
        rows = [z + light / 2] + ([spring] if arch else [z + h - light / 2]) + [z + (spring - z if arch else h) * (0.66 if bars[1] == 1 else (i + 1) / (bars[1] + 1)) for i in range(bars[1])]
        for y in rows:
            self.quad(frame, a, b, y - light / 2, y + light / 2, f + 0.01)
        if arch:                                                            # the bow's own bar
            for (p0, q0), (p1, q1) in itertools.pairwise(curve):
                k = 1 - 2 * light / w
                self.b.face(frame, [self.at(p0, f, q0), self.at(p1, f, q1), self.at(s + (p1 - s) * k, f, spring + (q1 - spring) * k), self.at(s + (p0 - s) * k, f, spring + (q0 - spring) * k)], self.front)
        if sill:
            self.box(frame, a - 0.12, b + 0.12, out, out + 0.14, z - 0.14, z)
        if hood == "flat":
            self.box(frame, a - 0.22, b + 0.22, out, out + 0.24, z + h + 0.20, z + h + 0.36)
            self.box(frame, a - 0.10, b + 0.10, out, out + 0.08, z + h, z + h + 0.20)
        elif hood == "gable":
            self.box(frame, a - 0.22, b + 0.22, out, out + 0.22, z + h + 0.20, z + h + 0.32)
            self.slab(frame, [(a - 0.26, z + h + 0.32), (b + 0.26, z + h + 0.32), (s, z + h + 0.78)], out, out + 0.20)

    def rail(self, kind, s0, s1, out, z, tall=0.95, apart=0.34, posts=None):
        """A balustrade: turned balusters between a plinth and a coping, a pier every few metres."""
        self.box(kind, s0, s1, out - 0.14, out + 0.14, z, z + 0.14, back=True)
        self.box(kind, s0, s1, out - 0.17, out + 0.17, z + tall - 0.13, z + tall, back=True)
        posts = posts or [s0 + 0.2 + (s1 - s0 - 0.4) * i / max(1, round((s1 - s0) / 3)) for i in range(max(1, round((s1 - s0) / 3)) + 1)]
        for p in posts:
            self.box(kind, p - 0.2, p + 0.2, out - 0.18, out + 0.18, z, z + tall + 0.03, back=True)
        for a, b in itertools.pairwise(posts):
            n = max(1, int((b - a - 0.4) / apart))
            for i in range(n):
                s = a + 0.2 + (b - a - 0.4) * (i + 0.5) / n
                self.turned(kind, s, out, [(0.055, z + 0.14), (0.10, z + 0.36), (0.05, z + tall - 0.13)], 5)

    def column(self, kind, s, out, z0, z1, r, ionic=True):
        h = z1 - z0
        self.box(kind, s - 1.35 * r, s + 1.35 * r, out - 1.35 * r, out + 1.35 * r, z0, z0 + 0.35 * r)
        self.turned(kind, s, out, [(1.3 * r, z0 + 0.35 * r), (1.3 * r, z0 + 0.6 * r), (1.08 * r, z0 + 0.75 * r), (1.15 * r, z0 + 0.95 * r), (r, z0 + 1.1 * r), (0.99 * r, z0 + 0.35 * h), (0.85 * r, z1 - 1.25 * r), (0.98 * r, z1 - 1.05 * r)], 18)
        if ionic:
            for k in (-1, 1):                                              # the volutes, and the cushion between them
                q = [(s + k * 0.92 * r + 0.42 * r * math.cos(t), z1 - 0.72 * r + 0.42 * r * math.sin(t)) for t in np.linspace(0, math.tau, 12, endpoint=False)]
                self.slab(kind, q, out - 0.9 * r, out + 1.02 * r)
            self.box(kind, s - 0.95 * r, s + 0.95 * r, out - 0.92 * r, out + 0.95 * r, z1 - 0.82 * r, z1 - 0.32 * r)
        else:
            self.turned(kind, s, out, [(0.98 * r, z1 - 1.3 * r), (1.02 * r, z1 - 0.9 * r), (1.32 * r, z1 - 0.34 * r)], 18)
        self.box(kind, s - 1.32 * r, s + 1.32 * r, out - 1.32 * r, out + 1.32 * r, z1 - 0.34 * r, z1)

    def gable(self, kind, s0, s1, z, rise, out, deep, edge=0.42, step=0.34):
        """A pediment: the field, set back, and a cornice up both slopes and along its foot."""
        c = (s0 + s1) / 2
        self.b.face(kind, [self.at(s0, out, z), self.at(s1, out, z), self.at(c, out, z + rise)], self.front)
        k = rise / (c - s0)
        for way in (1, -1):
            a = s0 if way > 0 else s1
            low, high = (a - way * step, z - step * k), (c, z + rise)
            p = [low, high, (high[0], high[1] + edge), (low[0], low[1] + edge)]
            self.slab(kind, p, out - deep, out + step)
            q = [(low[0], low[1] + edge), (high[0], high[1] + edge), (high[0], high[1] + edge + 0.10), (low[0] - way * 0.05, low[1] + edge + 0.10)]
            self.slab(SLATE, q, out - deep, out + step + 0.06)


def words(side, text, s, z, tall, out, kind):
    """Letters set on a wall, their middle at s."""
    c = bpy.data.curves.new("words", "FONT")
    c.body, c.size, c.extrude, c.align_x = text, tall / 0.70, 0.05, "CENTER"
    c.resolution_u, c.space_character = 2, 1.35
    o = bpy.data.objects.new("words", c)
    bpy.context.collection.objects.link(o)
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    for f in me.polygons:
        p = [side.at(s + me.vertices[i].co.x, out + me.vertices[i].co.z, z + me.vertices[i].co.y) for i in f.vertices]
        n = f.normal
        if n.z < -0.5:
            continue
        side.b.face(kind, p, side.along() * n.x + side.front * n.z + Vector((0, 0, n.y)))
    bpy.data.objects.remove(o)


def ring_roof(b, kind, outer, inner, z0, z1):
    """Slopes from an outer outline up to an inner one with as many corners (file axes, x and y)."""
    c = sum((Vector((*p, 0)) for p in outer), Vector()) / len(outer)
    for i in range(len(outer)):
        j = (i + 1) % len(outer)
        p = [Vector((*outer[i], z0)), Vector((*outer[j], z0)), Vector((*inner[j], z1)), Vector((*inner[i], z1))]
        b.face(kind, p, (p[0] + p[1]) / 2 - c + Vector((0, 0, 20)))


def shrunk(corners, by):
    """The outline of a convex house moved inward by so many metres (or, below nought, outward)."""
    n, out = len(corners), []
    c = sum((Vector(p) for p in corners), Vector((0, 0))) / n
    lines = []
    for i in range(n):
        a, d = Vector(corners[i]), (Vector(corners[(i + 1) % n]) - Vector(corners[i])).normalized()
        k = Vector((-d.y, d.x))
        lines.append((a + k * by * (1 if k.dot(c - a) > 0 else -1), d))
    for i in range(n):
        (p, d), (q, e) = lines[i - 1], lines[i]
        t = ((q - p).x * e.y - (q - p).y * e.x) / (d.x * e.y - d.y * e.x)
        out.append(tuple(p + d * t))
    return out


# ---------- the hotel ----------
FORWARD = 1.9                                                               # how far the two long fronts' middles stand out
BOW = [(23.4, 1.9), (25.3, 2.55), (27.35, 2.88), (29.6, 2.85), (31.7, 2.5), (33.9, 1.9)]      # along the north front, and out from it


def hotel():
    b = Build(ORIGINS["hotel"])
    ne, nw, sw, se = (-76.9, 849.7), (-133.8, 851.5), (-132.45, 895.05), (-75.4, 893.15)
    east, north, west, south = Side(b, se, ne), Side(b, ne, nw), Side(b, nw, sw), Side(b, sw, se)
    P, T = PLASTER, PLASTER
    cornice = [(0.0, 20.95), (0.18, 21.0), (0.24, 21.12), (0.62, 21.2), (0.66, 21.42), (0.86, 21.55), (0.88, 21.64), (0.02, 21.72)]
    ledge = [(0.0, 9.35), (0.14, 9.42), (0.20, 9.55), (0.46, 9.64), (0.48, 9.88), (0.0, 9.95)]
    belt = [(0.0, 6.0), (0.10, 6.05), (0.16, 6.15), (0.30, 6.22), (0.32, 6.38), (0.0, 6.44)]
    eave = [(0.0, 23.7), (0.16, 23.78), (0.42, 23.92), (0.46, 24.1), (0.0, 24.14)]

    def front(side, s0, s1, axes, out=0.0, ends=(1, 1), doors=(), giant=False, low=True, narrow=False):
        """One stretch of wall with its six rows of windows over the axes."""
        w = 1.36
        rows = [dict(s=a, w=1.6 if narrow else 1.95, z=0.1 if narrow else 0.35, h=4.4 if narrow else 4.85, arch=True, bars=(1, 2), sill=False, deep=0.45) for a in axes] if low else []
        rows += [dict(s=a, w=w, z=6.9, h=1.45, bars=(1, 0)) for a in axes] if low else []
        if not giant:
            rows += [dict(s=a, w=w, z=10.15, h=2.0) for a in axes] + [dict(s=a, w=w, z=14.0, h=1.95) for a in axes] + [dict(s=a, w=w, z=17.75, h=1.95) for a in axes]
        rows += [dict(s=a, w=1.25, z=21.95, h=1.15, bars=(1, 0), sill=False) for a in axes]
        side.wall(P, s0, s1, FOOT, 24.0, rows, out, T)
        for x, way in ((s0, -1), (s1, 1)):
            if out:
                side.b.face(P, [side.at(x, -0.1, FOOT), side.at(x, out, FOOT), side.at(x, out, 24.3), side.at(x, -0.1, 24.3)], side.along() * way)
        shift = lambda p: [(o + out, z) for o, z in p]  # noqa: E731
        side.run(P, shift(belt), s0, s1, ends, out)
        side.run(P, shift(cornice), s0, s1, ends, out)
        side.run(P, shift(eave), s0, s1, ends, out)
        side.run(SLATE, shift([(0.46, 24.1), (0.52, 24.14), (0.52, 24.24), (0.0, 24.3)]), s0, s1, ends, out)
        if not giant:
            side.run(P, shift(ledge), s0, s1, ends, out)
            for a in axes:                                                  # the modelled fields under the upper windows
                side.box(P, a - 0.62, a + 0.62, out, out + 0.05, 12.75, 13.65)
                side.box(TRIM, a - 0.50, a + 0.50, out, out + 0.09, 12.87, 13.53)
                side.box(P, a - 0.62, a + 0.62, out, out + 0.05, 16.45, 17.4)
                side.box(TRIM, a - 0.50, a + 0.50, out, out + 0.09, 16.57, 17.28)
        for x in sorted({round((p + q) / 2, 3) for p, q in itertools.pairwise(axes) if q - p < 4}):
            side.box(P, x - 0.24, x + 0.24, out, out + 0.12, 21.72, 23.72)        # short pilasters between the attic's windows
        n = int((s1 - s0) / 1.02)
        for i in range(n):
            x = s0 + (s1 - s0) * (i + 0.5) / n
            side.box(P, x - 0.13, x + 0.13, out, out + 0.56, 20.98, 21.2)

    # The garden front: four axes, the middle part a step forward with its columns, four axes.
    c = east.mid
    wing = [c + s for s in (-19.4, -16.3, -13.4, -10.5)]
    front(east, 0, c - 8.95, wing, ends=(1, 0))
    front(east, c + 8.95, east.long, [2 * c - s for s in wing[::-1]], ends=(0, 1))
    middle, step = [c + s for s in (-5.8, -2.9, 0, 2.9, 5.8)], 0.55
    front(east, c - 8.95, c + 8.95, middle, step, ends=(1, 1), giant=True)
    east.run(P, [(o + step, z) for o, z in ledge], c - 8.95, c + 8.95, (1, 1), step)
    # The columns stand before a wall set back between two piers. The wall() above has closed this field: the recess is
    # built in front of it instead, the piers and the beam standing out from it.
    for a in middle:
        for z in (10.15, 14.0, 17.55):
            hi = 2.0
            east.window(P, T, s=a, w=1.36, z=z, h=hi, out=step + 0.30, deep=0.22, sill=False)
        for z in (12.6, 16.25):
            east.box(TRIM, a - 0.72, a + 0.72, step, step + 0.36, z, z + 1.0)
    S = sorted([c - 6.9, c + 6.9, *(a + k * 0.68 for a in middle for k in (-1, 1))])
    for i, (p, q) in enumerate(itertools.pairwise(S)):                       # the recess's wall round its windows
        if i % 2 == 0:
            east.quad(P, p, q, 9.95, 19.7, step + 0.30)
        else:
            for z0, z1 in ((9.95, 10.15), (12.15, 14.0), (16.0, 17.55), (19.55, 19.7)):
                east.quad(P, p, q, z0, z1, step + 0.30)
    for a, z in ((x, y) for x in (c - 8.95, c + 6.9) for y in (9.95,)):
        east.box(P, a, a + 2.05, step, step + 1.45, z, 19.7)
        east.box(P, a - 0.06, a + 2.11, step, step + 1.52, 19.05, 19.3)
        east.box(P, a - 0.06, a + 2.11, step, step + 1.52, 9.95, 10.35)
    for s in (-4.35, -1.45, 1.45, 4.35):
        east.column(P, c + s, step + 0.92, 9.95, 19.7, 0.47)
    east.box(P, c - 9.0, c + 9.0, step, step + 1.55, 19.7, 21.0)
    east.run(P, [(o + step + 1.55, z) for o, z in cornice], c - 9.0, c + 9.0, (1, 1), step + 1.55)
    east.b.face(P, [east.at(c - 9.0, step, 21.7), east.at(c + 9.0, step, 21.7), east.at(c + 9.0, step + 1.55, 21.7), east.at(c - 9.0, step + 1.55, 21.7)], (0, 0, 1))
    east.box(P, c - 9.0, c + 9.0, step - 0.02, step + 1.75, 9.35, 9.95)
    for s in (-5.8, -2.9, 0, 2.9, 5.8):
        east.box(P, c + s - 1.25, c + s - 1.0, step, step + 1.4, 8.75, 9.35)
        east.box(P, c + s + 1.0, c + s + 1.25, step, step + 1.4, 8.75, 9.35)
    for s in (-4.35, -1.45, 1.45, 4.35):                                    # a carved figure over each column
        east.turned(TRIM, c + s, step + 0.9, [(0.30, 21.7), (0.26, 22.0), (0.34, 22.4), (0.24, 22.75), (0.30, 23.0), (0.17, 23.2), (0.19, 23.42), (0.0, 23.6)], 10)
    words(east, "HOTEL ESPLANADE", c, 20.15, 0.52, step + 1.56, BRONZE)
    east.box(P, c - 9.0, c + 9.0, step, step + 0.62, 23.7, 24.3)
    east.gable(P, c - 8.7, c + 8.7, 24.3, 2.95, step + 0.45, 3.6)
    oval = [(c + 0.95 * math.cos(q), 25.75 + 0.68 * math.sin(q)) for q in np.linspace(0, math.tau, 20, endpoint=False)]
    east.slab(TRIM, [(c + (s - c) * 1.28, 25.75 + (z - 25.75) * 1.32) for s, z in oval], step + 0.45, step + 0.58)
    east.b.face(WINDOW, [east.at(s, step + 0.60, z) for s, z in oval], east.front)
    for k in (0, 1, 2, 3):
        q = math.pi * k / 4 + 0.39
        a, u = (0.95 * math.cos(q), 0.68 * math.sin(q)), Vector((-math.sin(q), math.cos(q))) * 0.045
        b.face(T, [east.at(c + x, step + 0.63, 25.75 + z) for x, z in ((a[0] + u.x, a[1] + u.y), (a[0] - u.x, a[1] - u.y), (-a[0] - u.x, -a[1] - u.y), (-a[0] + u.x, -a[1] + u.y))], east.front)
    for way in (1, -1):                                                     # the garlands on either side
        pts = [(c + way * (1.5 + 0.55 * t * 4), 25.55 - 0.42 * math.sin(math.pi * ((t * 2) % 1)) + 0.12 * (1 - t)) for t in np.linspace(0, 1, 13)]
        for (s0, z0), (s1, z1) in itertools.pairwise(pts):
            east.slab(TRIM, [(s0, z0 - 0.13), (s1, z1 - 0.13), (s1, z1 + 0.13), (s0, z0 + 0.13)], step + 0.45, step + 0.60)
        for s in (1.5, 2.6, 3.7):
            east.turned(TRIM, c + way * s, step + 0.46, [(0.0, 25.28), (0.17, 25.5), (0.20, 25.72), (0.0, 25.95)], 8)
    east.turned(IRON, c, -1.6, [(0.06, 27.4), (0.05, 31.0), (0.10, 31.05), (0.0, 31.15)], 8)

    # The street front with the entrance, and the one across the yard: all but the ends stands two metres forward, and over
    # the door a bow comes out another metre, five windows round (the city's model has its outline).
    m, step = BOW[2][0] + 0.68, FORWARD
    x0, x1 = 8.3, 48.9
    for side, long in ((north, north.long), (south, south.long)):
        front(side, 0, x0, [2.55, 5.75], ends=(1, 0), low=False)
        front(side, x1, long, [long - 5.75, long - 2.55], ends=(0, 1), low=False)
    front(north, x0, BOW[0][0], [x0 + 1.5 + 3.02 * i for i in range(5)], step, ends=(1, -0.17))
    front(north, BOW[-1][0], x1, [x1 - 1.5 - 3.02 * i for i in range(5)][::-1], step, ends=(-0.17, 1))
    front(south, x0, x1, [(x0 + x1) / 2 + 3.05 * (k - 6) for k in range(13)], step)
    face = [north.at(s, o, 0) for s, o in BOW]
    plan = [(p.x + b.o[0], -p.y + b.o[1]) for p in face]
    for i, (p, q) in enumerate(itertools.pairwise(plan)):
        side = Side(b, p, q)
        turn = [0.10 if 0 < k < len(plan) - 1 else -0.17 for k in (i, i + 1)]
        front(side, 0, side.long, [side.mid], ends=turn, narrow=True)
    # its glass roof over the drive
    rim = [(m + 8.5 * math.cos(q), step + 4.1 * math.sin(q)) for q in np.linspace(0, math.pi, 19)]
    for z, to in ((4.72, -1), (4.98, 1)):
        for (s0, o0), (s1, o1) in itertools.pairwise(rim):
            b.face(SLATE if to < 0 else WINDOW, [north.at(m, step, z + (0.35 if to > 0 else 0)), north.at(s0, o0, z), north.at(s1, o1, z)], (0, 0, to))
    for (s0, o0), (s1, o1) in itertools.pairwise(rim):
        p = [north.at(s0, o0, 4.62), north.at(s1, o1, 4.62), north.at(s1, o1, 5.12), north.at(s0, o0, 5.12)]
        b.face(IRON, p, (p[0] + p[1]) / 2 - north.at(m, 0, 4.62))
    n = round((west.long - 4) / 3.05)
    front(west, 0, west.long, [west.mid + 3.05 * (k - (n - 1) / 2) for k in range(n)])
    # The four corners fill the step, two storeys high.
    for side, s0, s1 in ((north, 0.1, x0), (north, x1, north.long - 0.1), (south, 0.1, x0), (south, x1, south.long - 0.1)):
        corner_block(side, s0, s1, FORWARD, P, T, belt, ledge)
    roofs(b, [ne, nw, sw, se], east, north, west, south)
    return (b,)


def corner_block(side, s0, s1, deep, wall, frame, belt, ledge):
    holes = [dict(s=(s0 + s1) / 2 + k * 2.0, w=1.36, z=6.9, h=1.45, bars=(1, 0)) for k in (-1, 1)] + [dict(s=(s0 + s1) / 2, w=2.3, z=0.35, h=4.3, bars=(1, 2), sill=False)]
    side.wall(wall, s0, s1, FOOT, 9.4, holes, deep, frame)
    for s, way in ((s0, -1), (s1, 1)):
        side.b.face(wall, [side.at(s, 0, FOOT), side.at(s, deep, FOOT), side.at(s, deep, 9.4), side.at(s, 0, 9.4)], side.along() * way)
    for p in (belt, ledge):
        side.run(wall, [(o + deep, z) for o, z in p], s0, s1, (1, 1), deep)
        for s, way in ((s0, -1), (s1, 1)):                                 # and back along its sides
            for (o0, z0), (o1, z1) in itertools.pairwise(p):
                side.b.face(wall, [side.at(s + way * o0, 0, z0), side.at(s + way * o0, deep + o0, z0), side.at(s + way * o1, deep + o1, z1), side.at(s + way * o1, 0, z1)], side.along() * way * (z1 - z0) + Vector((0, 0, o0 - o1)))
    side.b.face(SLATE, [side.at(s0, 0, 9.95), side.at(s1, 0, 9.95), side.at(s1, deep, 9.95), side.at(s0, deep, 9.95)], (0, 0, 1))


def roofs(b, plan, east, north, west, south):
    """Slates up to a flat ring round the yard, dormers with round tops, and the round hall down in the yard."""
    o = b.o
    xy = [(x - o[0], -(z - o[1])) for x, z in plan]
    outer, inner = shrunk(xy, -0.5), shrunk(xy, 5.6)
    ring_roof(b, SLATES, outer, inner, 24.28, 30.2)
    # The long fronts' middles have the same slope of their own, as far forward as they are; the bow's follows it round.
    up, back = (24.28, 30.2), 6.1
    for side in (north, south):
        s0, s1, f = 8.3, 48.9, FORWARD + 0.5
        side.b.face(SLATES, [side.at(s0 - 0.5, f, up[0]), side.at(s1 + 0.5, f, up[0]), side.at(s1 - 5.6, f - back, up[1]), side.at(s0 + 5.6, f - back, up[1])], side.front + Vector((0, 0, 1)))
        side.b.face(SLATE, [side.at(s0 + 5.6, f - back, up[1]), side.at(s1 - 5.6, f - back, up[1]), side.at(s1 - 5.6, -5.6, up[1]), side.at(s0 + 5.6, -5.6, up[1])], (0, 0, 1))
        for s, way in ((s0, 1), (s1, -1)):
            side.b.face(SLATES, [side.at(s - way * 0.5, f, up[0]), side.at(s + way * 5.6, f - back, up[1]), side.at(s + way * 5.6, -5.6, up[1]), side.at(s - way * 0.5, 0.5, up[0])], side.along() * -way + Vector((0, 0, 1)))
    for (s0, a), (s1, c) in itertools.pairwise(BOW):
        b.face(SLATES, [north.at(s0, a + 0.5, up[0]), north.at(s1, c + 0.5, up[0]), north.at(s1, c + 0.5 - back, up[1]), north.at(s0, a + 0.5 - back, up[1])], north.front + Vector((0, 0, 1)))
        b.face(SLATE, [north.at(s0, a + 0.5 - back, up[1] + 0.01), north.at(s1, c + 0.5 - back, up[1] + 0.01), north.at(s1, -5.0, up[1] + 0.01), north.at(s0, -5.0, up[1] + 0.01)], (0, 0, 1))
    yard = [(x - o[0], -(z - o[1])) for x, z in ((-90.9, 864.1), (-118.7, 865.2), (-118.2, 887.3), (-90.1, 886.5))]
    ring_roof(b, SLATE, inner, yard, 30.2, 30.35)
    mid = sum((Vector((*p, 0)) for p in yard), Vector()) / 4
    for i in range(4):
        p, q = Vector((*yard[i], 0)), Vector((*yard[(i + 1) % 4], 0))
        to = mid - (p + q) / 2
        b.face(PLASTER, [p + Vector((0, 0, 8.9)), q + Vector((0, 0, 8.9)), q + Vector((0, 0, 30.35)), p + Vector((0, 0, 30.35))], to)
        n = int((q - p).length / 3.2)
        for k in range(n):
            for z in (10.4, 14.0, 17.7, 21.6, 25.6):
                a, e = p.lerp(q, (k + 0.5) / n), (q - p).normalized() * 0.65
                h = to.normalized() * 0.03
                b.face(WINDOW, [a - e + h + Vector((0, 0, z)), a + e + h + Vector((0, 0, z)), a + e + h + Vector((0, 0, z + 1.9)), a - e + h + Vector((0, 0, z + 1.9))], to)
    b.face(SLATE, [(*p, 8.9) for p in yard], (0, 0, 1))
    c = Vector((-104.4 - o[0], -(875.4 - o[1]), 0))                         # the hall under its flat dome
    rows = [(1.0, 8.9), (1.0, 12.3), (1.03, 12.35), (1.03, 12.75), (0.98, 12.8), (0.80, 14.2), (0.55, 15.2), (0.28, 15.75), (0.0, 15.9)]
    for (r0, z0), (r1, z1) in itertools.pairwise(rows):
        for j in range(28):
            f = lambda k, r, z: c + Vector((11.7 * r * math.cos(math.tau * k / 28), 9.2 * r * math.sin(math.tau * k / 28), z))  # noqa: E731
            p = [f(j, r0, z0), f(j + 1, r0, z0), f(j + 1, r1, z1)] + ([f(j, r1, z1)] if r1 > 0 else [])
            b.face(PLASTER if z1 < 12.8 else TILE, p, (p[0] + p[1]) / 2 - c - Vector((0, 0, 8)))
    north.box(SLATE, 23.2, 39.6, -14.4, -8.9, 30.2, 31.3, back=True)        # the machine rooms the city's model has up there
    north.box(SLATE, 16.6, 23.2, -14.0, -8.6, 30.2, 30.9, back=True)
    d = [(east, [east.mid + s for s in (-16.0, -13.4, -9.9, 9.9, 13.4, 16.0)], 0), (north, [14.0, 18.6, 38.6, 43.2], FORWARD), (north, [28.6], 2.88), (west, [6 + 6.2 * i for i in range(6)], 0), (south, [14.0 + 5.84 * i for i in range(6)], FORWARD)]
    for side, at, out in d:
        for s in at:
            dormer(side, s, out - 0.25, out)


def dormer(side, s, out=-0.25, wall=0.0, z=24.75, w=1.5, h=1.75):
    """A round-topped window in the slates, its little barrel roof running back into them."""
    r = w / 2
    arc = [(s + r * math.cos(q), z + h - r + r * math.sin(q)) for q in np.linspace(0, math.pi, 9)]
    ring = [(s - r, z - 0.6), (s + r, z - 0.6), *arc]
    back = lambda q: wall + 0.35 - (q - 24.28) / (30.2 - 24.28) * 6.1 - 0.15  # noqa: E731
    side.b.face(PLASTER, [side.at(p, out, q) for p, q in ring], side.front)
    k = 0.72
    side.b.face(WINDOW, [side.at(s + (p - s) * k, out + 0.03, z + 0.12 + (max(q, z) - z) * 0.80) for p, q in ring], side.front)
    side.quad(PLASTER, s - 0.035, s + 0.035, z + 0.1, z + 0.12 + h * 0.8, out + 0.05)
    for (p0, q0), (p1, q1) in itertools.pairwise(ring[1:] + ring[:1]):
        to = side.along() * ((p0 + p1) / 2 - s) + Vector((0, 0, (q0 + q1) / 2 - (z + h - r) if q0 > z else 0.0))
        side.b.face(SLATE, [side.at(p0, out + 0.10, q0), side.at(p1, out + 0.10, q1), side.at(p1, back(q1), q1), side.at(p0, back(q0), q0)], to)


# ---------- the station ----------
U, V = Vector((0.99744, -0.07150)), Vector((0.07150, 0.99744))              # along its front to the east, and back from it


def station():
    b = Build(ORIGINS["station"])
    spot = lambda s, d: (114.3 + s * U.x + d * V.x, 920.2 + s * U.y + d * V.y)  # noqa: E731
    R, T = ROSE, TRIM

    def block(s0, s1, d0, d1):
        """A block's four sides: front (to the square), its right as one looks at it (the west), back, left."""
        nw, ne, se, sw = spot(s0, d0), spot(s1, d0), spot(s1, d1), spot(s0, d1)
        return Side(b, ne, nw), Side(b, nw, sw), Side(b, sw, se), Side(b, se, ne)

    big = [(0.0, 16.0), (0.14, 16.05), (0.20, 16.2), (0.55, 16.3), (0.60, 16.6), (0.86, 16.75), (0.88, 16.9), (0.0, 17.0)]
    band = [(0.0, 7.1), (0.12, 7.16), (0.18, 7.3), (0.40, 7.38), (0.42, 7.62), (0.0, 7.68)]
    at = lambda p, dz=0.0, k=1.0, out=0.0: [(out + o * k, z + dz) for o, z in p]  # noqa: E731

    def basement(side, s0, s1, out=0.0, top=7.1):
        """The ground floor's courses: shallow bands with a groove between, cut by the wall's own holes, so only at the ends."""
        for s in (s0, s1 - 0.85):
            for i in range(9):
                side.box(T, s, s + 0.85, out, out + 0.07, 0.9 + 0.68 * i, min(top, 0.9 + 0.68 * i + 0.58))
        side.box(T, s0, s1, out, out + 0.12, FOOT, 0.75)

    # ---- the middle
    main = block(-10.55, 10.55, 0.0, 27.6)
    n, w, s_, e = main
    c = n.mid
    niches = [c - 8.95, c + 8.95]
    n.wall(R, 0, c - 7.4, FOOT, 19.0, [dict(s=niches[0], w=1.3, z=1.6, h=3.6, arch=True), dict(s=niches[0], w=1.5, z=9.6, h=3.5, arch=True, deep=0.7)], 0, T)
    n.wall(R, c + 7.4, n.long, FOOT, 19.0, [dict(s=niches[1], w=1.3, z=1.6, h=3.6, arch=True), dict(s=niches[1], w=1.5, z=9.6, h=3.5, arch=True, deep=0.7)], 0, T)
    step, bays = 1.6, [c - 4.45, c, c + 4.45]
    n.wall(R, c - 7.4, c + 7.4, FOOT, 7.4, [dict(s=a, w=2.7, z=0.1, h=5.6, arch=True, bars=(2, 1), sill=False, deep=0.6) for a in bays], step, T)
    n.wall(R, c - 7.4, c + 7.4, 7.4, 16.0, [dict(s=a, w=2.75, z=8.6, h=6.3, arch=True, bars=(2, 2), sill=False, deep=0.4) for a in bays], step - 0.9, T)
    b.face(T, [n.at(c - 7.4, step, 7.66), n.at(c + 7.4, step, 7.66), n.at(c + 7.4, step - 0.9, 7.66), n.at(c - 7.4, step - 0.9, 7.66)], (0, 0, 1))
    for a, way in ((c - 7.4, -1), (c + 7.4, 1)):
        b.face(R, [n.at(a, 0, FOOT), n.at(a, step, FOOT), n.at(a, step, 7.4), n.at(a, 0, 7.4)], n.along() * way)
        b.face(R, [n.at(a, 0, 7.4), n.at(a, step - 0.9, 7.4), n.at(a, step - 0.9, 16.0), n.at(a, 0, 16.0)], n.along() * way)
    for a in bays:                                                          # a moulded arch and its keystone round each light
        bow = [(math.cos(q), math.sin(q)) for q in np.linspace(0, math.pi, 13)]
        for z, out, r in ((8.6 + 6.3 - 1.375, step - 0.9, 1.375), (0.1 + 5.6 - 1.35, step, 1.35)):
            for (x0, y0), (x1, y1) in itertools.pairwise(bow):
                n.slab(T, [(a + r * x0, z + r * y0), (a + (r + 0.3) * x0, z + (r + 0.3) * y0), (a + (r + 0.3) * x1, z + (r + 0.3) * y1), (a + r * x1, z + r * y1)], out, out + 0.11)
            n.box(T, a - 0.22, a + 0.22, out, out + 0.26, z + r - 0.08, z + r + 0.62)
        n.box(T, a - 1.68, a - 1.375, step - 0.9, step - 0.75, 8.6, 13.52)
        n.box(T, a + 1.375, a + 1.68, step - 0.9, step - 0.75, 8.6, 13.52)
        n.rail(T, a - 1.55, a + 1.55, step - 0.2, 7.66, 0.95, posts=[a - 1.5, a + 1.5])
    for s in (-6.68, -2.22, 2.22, 6.68):
        n.box(T, c + s - 0.62, c + s + 0.62, step - 0.9, step + 0.32, 7.4, 8.65)
        n.column(T, c + s, step - 0.28, 8.65, 15.6, 0.46, ionic=False)
    n.box(R, c - 7.4, c + 7.4, 0.0, step + 0.12, 15.6, 16.1)
    n.box(R, c - 7.4, c + 7.4, 0.0, step + 0.06, 16.1, 17.0)
    words(n, "GLAVNI KOLODVOR", c, 16.12, 0.62, step + 0.08, CREAM_LETTERS)
    n.run(T, [(step + 0.06 + o, z + 0.95) for o, z in big], c - 7.4, c + 7.4, (1, 1), step + 0.06)
    b.face(T, [n.at(c - 8.0, 0, 17.95), n.at(c + 8.0, 0, 17.95), n.at(c + 8.0, step + 0.4, 17.95), n.at(c - 8.0, step + 0.4, 17.95)], (0, 0, 1))
    n.gable(R, c - 7.3, c + 7.3, 17.98, 2.15, step - 0.15, 2.6, 0.36, 0.45)
    rng = np.random.default_rng(3)                                          # the carved company in the field
    for i in range(21):
        x = (i - 10) / 10
        tall = (1 - abs(x)) * 1.55 + 0.12
        lean = 0.35 * x + rng.normal(0, 0.12)
        n.slab(T, [(c + 5.9 * x + 0.30 * math.cos(q) * (1.15 if q > math.pi else 0.8) + lean * 0.4 * math.sin(q), 18.08 + tall / 2 + tall / 2 * math.sin(q)) for q in np.linspace(0, math.tau, 10, endpoint=False)], step - 0.15, step + 0.02 + 0.09 * (i % 3))
    for x, z, r in ((0, 20.75, 0.62), (0, 21.55, 0.36), (-0.95, 20.55, 0.42), (0.95, 20.55, 0.42)):                 # the arms on its top
        n.turned(T, c + x, step - 0.3, [(r * 0.7, z - r), (r, z - 0.3 * r), (r * 0.9, z + 0.4 * r), (0.0, z + r)], 10)
    for a in niches:                                                        # a figure in either niche, the frame round it
        n.box(T, a - 1.05, a - 0.75, 0, 0.12, 9.4, 13.4)
        n.box(T, a + 0.75, a + 1.05, 0, 0.12, 9.4, 13.4)
        n.slab(T, [(a - 1.2, 13.4), (a + 1.2, 13.4), (a + 1.2, 13.65), (a, 14.3), (a - 1.2, 13.65)], 0, 0.25)
        n.box(T, a - 0.6, a + 0.6, -0.5, 0.2, 9.35, 9.75)
        n.turned(T, a, -0.12, [(0.34, 9.75), (0.36, 10.3), (0.26, 11.0), (0.36, 11.5), (0.33, 11.9), (0.12, 12.1), (0.17, 12.35), (0.0, 12.58)], 12)
        n.box(T, a - 1.1, a + 1.1, 0, 0.05, 14.55, 15.5)
    basement(n, 0, c - 7.4)
    basement(n, c + 7.4, n.long)
    n.run(T, band, 0, c - 7.4, (1, 0))
    n.run(T, band, c + 7.4, n.long, (0, 1))
    n.run(T, [(step + o, z) for o, z in band], c - 7.4, c + 7.4, (1, 1), step)
    n.run(T, big, 0, c - 7.4, (1, 0))
    n.run(T, big, c + 7.4, n.long, (0, 1))
    for side in (w, e):
        near = (lambda x: x) if side is w else (lambda x, long=side.long: long - x)
        axes = [near(2.4), near(6.0)]
        rows = [dict(s=a, w=1.5, z=9.0, h=4.2, arch=True) for a in axes] + [dict(s=a, w=1.3, z=1.4, h=3.7, arch=True) for a in axes]
        side.wall(R, 0, side.long, FOOT, 19.0, rows, 0, T)
        side.run(T, big, 0, side.long)
        side.run(T, band, *((0, 9.0) if side is w else (side.long - 9.0, side.long)), (1, 0) if side is w else (0, 1))
    s_.wall(R, 0, s_.long, FOOT, 19.0, [dict(s=s_.mid + 4.45 * k, w=2.4, z=9.6, h=4.6, arch=True, bars=(2, 1)) for k in (-1, 0, 1)], 0, T)
    s_.run(T, big, 0, s_.long)
    top = [(0.0, 18.55), (0.14, 18.62), (0.34, 18.75), (0.36, 18.95), (0.0, 19.02)]
    for side in main:
        side.run(T, top, 0, side.long)
        for i in range(int(side.long / 0.95)):
            x = side.long * (i + 0.5) / int(side.long / 0.95)
            if side is not n or abs(x - c) > 7.8:
                side.box(T, x - 0.14, x + 0.14, 0, 0.55, 16.02, 16.3)
    hip(b, main, 19.0, 23.3, 6.2, 0.35, 25.2)

    # ---- the wings and the pavilions at their ends: a file's piece of their own, a piece holds 65,535 corners
    middle, b = b, Build(ORIGINS["station"])
    for way, ridge in ((-1, 15.3), (1, 14.7)):
        a0, a1 = (10.55, 65.35) if way > 0 else (-65.35, -10.55)
        low, up = block(a0, a1, 9.1, 26.7), block(a0, a1, 11.4, 26.7)
        many = 18
        axes = [low[0].long * (i + 0.5) / many for i in range(many)]
        low[0].wall(R, 0, low[0].long, FOOT, 7.1, [dict(s=a, w=1.75, z=0.9, h=4.75, arch=True, bars=(1, 1), sill=False) for a in axes], 0, T)
        low[0].run(T, band, 0, low[0].long, (0, 0))
        low[0].box(T, 0, low[0].long, 0, 0.12, FOOT, 0.75)
        for a in axes:
            low[0].box(T, a - 0.18, a + 0.18, 0, 0.14, 5.55, 6.15)
        b.face(T, [low[0].at(0, 0.1, 7.66), low[0].at(low[0].long, 0.1, 7.66), low[0].at(low[0].long, -2.3, 7.66), low[0].at(0, -2.3, 7.66)], (0, 0, 1))
        low[0].rail(T, 0.1, low[0].long - 0.1, 0.12, 7.66, 0.95, 0.42)
        pairs = [dict(s=a + k * 0.62, w=0.92, z=7.95, h=2.45, bars=(1, 1), sill=False) for a in axes for k in (-1, 1)]
        up[0].wall(R, 0, up[0].long, 7.6, 11.6, pairs, 0, T)
        for a in axes:
            up[0].box(T, a - 1.25, a + 1.25, 0, 0.16, 10.52, 10.72)
        eaves = [(0.0, 11.1), (0.12, 11.16), (0.40, 11.3), (0.46, 11.55), (0.0, 11.62)]
        back = low[2]
        back.wall(R, 0, back.long, FOOT, 11.6, [dict(s=back.long * (i + 0.5) / many, w=1.5, z=0.3, h=4.6, arch=True, sill=False) for i in range(many)] + [dict(s=back.long * (i + 0.5) / many, w=1.3, z=7.9, h=2.4) for i in range(many)], 0, T)
        for side in (up[0], back):
            side.run(T, eaves, 0, side.long, (0, 0))
        f, g, m = up[0], back, 7.65                                         # tiles to a ridge between the two eaves
        b.face(TILE, [f.at(-0.2, 0.5, 11.55), f.at(f.long + 0.2, 0.5, 11.55), f.at(f.long + 0.2, -m, ridge), f.at(-0.2, -m, ridge)], f.front + Vector((0, 0, 2)))
        b.face(TILE, [g.at(-0.2, 0.5, 11.55), g.at(g.long + 0.2, 0.5, 11.55), g.at(g.long + 0.2, -m, ridge), g.at(-0.2, -m, ridge)], g.front + Vector((0, 0, 2)))
        p0, p1 = (65.35, 80.0) if way > 0 else (-80.0, -65.35)
        end = block(p0, p1, 6.3, 27.2)
        high = at(big, -1.75, 0.8)
        for i, side in enumerate(end):
            k = 3 if i in (0, 2) else 5
            axes = [side.long * (j + 0.5) / k for j in range(k)]
            rows = [dict(s=a, w=1.6, z=1.1, h=4.3, arch=True) for a in axes] + [dict(s=a, w=1.35, z=8.6, h=2.7, hood="gable") for a in axes]
            side.wall(R, 0, side.long, FOOT, 15.3, rows, 0, T)
            side.run(T, band, 0, side.long)
            side.run(T, high, 0, side.long)
            for s in (0.45, side.long - 0.45):
                side.box(T, s - 0.45, s + 0.45, 0, 0.14, 7.7, 14.2)
            basement(side, 0, side.long)
        hip(b, end, 15.25, 19.3, 5.3, 0.55, 20.5)
        # the low rooms past them
        q0, q1 = (80.0, 88.8) if way > 0 else (-91.4, -80.0)
        tail = block(q0, q1, 20.0, 26.6)
        for side in tail:
            k = max(1, round(side.long / 3))
            side.wall(R, 0, side.long, FOOT, 9.0, [dict(s=side.long * (j + 0.5) / k, w=1.4, z=1.1, h=4.2, arch=True) for j in range(k)], 0, T)
            side.run(T, at(top, -9.6), 0, side.long)
        b.face(SLATE, [side.at(s, o, 9.35) for s, o in ((0, 0), (tail[3].long, 0), (tail[3].long, -tail[0].long), (0, -tail[0].long))], (0, 0, 1))
    return middle, b


def hip(b, sides, z0, z1, inset, over, crest):
    """A tiled roof up to a small flat, the iron cresting round it."""
    xy = [tuple(s.at(0, 0, 0))[:2] for s in sides]
    outer, inner = shrunk(xy, -over), shrunk(xy, inset)
    ring_roof(b, TILE, outer, inner, z0, z1)
    c = sum((Vector((*p, 0)) for p in inner), Vector()) / 4
    drum = shrunk(inner, 0.12)
    for i in range(4):
        p, q = Vector((*drum[i], 0)), Vector((*drum[(i + 1) % 4], 0))
        to = (p + q) / 2 - c
        b.face(SLATE, [p + Vector((0, 0, z1 - 0.1)), q + Vector((0, 0, z1 - 0.1)), q + Vector((0, 0, z1 + 0.55)), p + Vector((0, 0, z1 + 0.55))], to)
        d, out = (q - p).normalized(), to.normalized()
        low, high = z1 + 0.55, crest
        n = max(2, int((q - p).length / 0.42))
        rod = lambda x0, x1, y0, y1: [b.face(IRON, [p + d * x0 + out * k * 0.02 + Vector((0, 0, y0)), p + d * x1 + out * k * 0.02 + Vector((0, 0, y0)), p + d * x1 + out * k * 0.02 + Vector((0, 0, y1)), p + d * x0 + out * k * 0.02 + Vector((0, 0, y1))], out * k) for k in (1, -1)]  # noqa: B023, E731
        rod(0, (q - p).length, low + 0.08, low + 0.15)
        rod(0, (q - p).length, low + (high - low) * 0.62, low + (high - low) * 0.62 + 0.06)
        for k in range(n + 1):
            x = (q - p).length * k / n
            rod(x - 0.025, x + 0.025, low, high if k % 4 == 0 else low + (high - low) * 0.86)
            if k < n:                                                       # the scrolls between, as a slanting pair
                y = (q - p).length / n
                rod(x + y * 0.42, x + y * 0.58, low + (high - low) * 0.22, low + (high - low) * 0.56)
    b.face(SLATE, [(*p, z1 + 0.55) for p in drum], (0, 0, 1))


# ---------- each window by its number, and the file ----------
def welded(q):
    """Corners that meet with one normal in one material, once: their open sky is the mean of what they had."""
    p, n, sky, kind, tri = q
    key = np.c_[np.round(p * UNIT), np.round(n * 60), kind].astype(np.int32)
    _, first, to, many = np.unique(key, axis=0, return_index=True, return_inverse=True, return_counts=True)
    to = to.reshape(-1)
    t = to[tri]
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    order = np.full(len(first), -1)                                        # in the order they are used: a smaller file, a better cache
    _, at = np.unique(t.ravel(), return_index=True)
    used = t.ravel()[np.sort(at)]
    order[used] = np.arange(len(used))
    return p[first][used], n[first][used], (np.bincount(to, sky) / many)[used], kind[first][used], order[t]


def numbered(q):
    """The kind of a window's corners says which window it is, so that each is lit and curtained by itself."""
    p, n, sky, kind, tri = q
    own = np.flatnonzero(kind == WINDOW)
    up = {int(i): int(i) for i in own}

    def top(i):
        while up[i] != i:
            up[i] = up[up[i]]
            i = up[i]
        return i
    for t in tri[np.isin(tri[:, 0], own)]:
        a, b, c = (top(int(i)) for i in t)
        up[b] = up[c] = a
        up[top(b)] = up[top(c)] = a
    first = {}
    kind = kind.copy()
    for i in own:
        kind[i] = WINDOW + 100 * (1 + first.setdefault(top(int(i)), len(first)) % 300)
    return p, n, sky, kind, tri


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=Path("web/models"))
    ap.add_argument("--preview", type=Path)
    a = ap.parse_args(sys.argv[1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="cycles")
    done = []
    for name, build in (("hotel", hotel), ("station", station)):
        for b in build():
            q = numbered(welded(assemble([(m, k) for k, m in sorted(b.m.items())], {k: 30 for k in range(32)}, reach=4.0, samples=40, ground=False, turned=OWN, out=0.25)))
            print(name, len(q[0]), "corners", len(q[4]), "triangles, tallest", round(q[0][:, 2].max(), 2))
            done.append(q)
    a.out.mkdir(parents=True, exist_ok=True)
    print(f"landmarks {write(a.out / 'landmarks.bin.gz', done, UNIT) / 1024:.0f} KB")
    if a.preview:
        a.preview.mkdir(parents=True, exist_ok=True)
        import trg
        trg.LOOK |= {PLASTER: ((0.78, 0.74, 0.65), 0.8, 0.0), ROSE: ((0.62, 0.42, 0.35), 0.8, 0.0), TRIM: ((0.62, 0.55, 0.48), 0.8, 0.0), TILE: ((0.42, 0.10, 0.05), 0.8, 0.0),
                     SLATES: ((0.14, 0.14, 0.13), 0.7, 0.0), WINDOW: ((0.03, 0.035, 0.04), 0.1, 0.0), CREAM_LETTERS: ((0.8, 0.78, 0.7), 0.5, 0.0)}
        plain = [(p, n, s, np.where(k > 99, WINDOW, k), t) for p, n, s, k, t in done]
        preview(a.preview, plain[:1], (("hotel-garden", (95, 0, 3), (28, 0, 13.5), 35, (1280, 800)), ("hotel-street", (75, 62, 9), (5, 10, 13), 28, (1280, 800)),))
        p, n, sky, kind, tri = (list(x) for x in zip(*plain[1:], strict=True))
        whole = np.vstack(p), np.vstack(n), np.concatenate(sky), np.concatenate(kind), np.vstack([tri[0], tri[1] + len(p[0])])
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.preferences.addon_enable(module="cycles")
        preview(a.preview, [whole], (("station", (-20, 95, 6), (5, 0, 9), 24, (1500, 800)), ("station-middle", (-14, 62, 2), (0, 10, 11), 35, (1200, 900)), ("station-air", (-110, 110, 70), (0, 0, 5), 28, (1500, 900))))


if __name__ == "__main__":
    main()
