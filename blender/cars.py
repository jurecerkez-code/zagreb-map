"""The cars parked and driving in the streets: five ordinary body shapes, no maker's design, no maker's badge.

    <bpy python> blender/cars.py --out web/models [--preview shots/cars.png]

A body is one smooth surface: a side profile, a plan outline and a cross-section, each a curve of a few knots, sampled
where the shape needs it. What is drawn on it (glass, shut lines, lamps, grille, number plates) is not geometry but four
sharp drawings a car, projected from the side, the front, the back and above, so that a car of three thousand triangles
keeps crisp edges a metre from the window of a tram.

Written: cars.bin.gz (each car at three levels of detail, wheels with their own centres so that they can turn) and
cars.png (the drawings: red glass, green dark trim, blue head lamps, blue and green the number plate, alpha tail lamps).
Frame of the file: x forward, y up, z to the right, metres, the origin under the car's middle.
"""

import argparse
import gzip
import json
import math
import struct
from pathlib import Path

import numpy as np

PAINT, BLACK, TYRE, RIM = range(4)
LEVELS = ((46, 15, 28), (22, 8, 12), (11, 5, 6))      # stations along, points across half a section, sides of a wheel
SHEET, TALL, PX = 1024, 1600, 110                      # the drawings' sheet, pixels to a metre


def curve(knots, x):
    """Monotone-ish cubic through (x, y) knots: the profiles are drawn with these."""
    k = np.array(knots, float)
    x = np.clip(np.asarray(x, float), k[0, 0], k[-1, 0])
    d = np.diff(k[:, 1]) / np.diff(k[:, 0])
    m = np.concatenate([[d[0]], np.where(d[:-1] * d[1:] > 0, 2 * d[:-1] * d[1:] / (d[:-1] + d[1:] + 1e-12), 0), [d[-1]]])
    i = np.clip(np.searchsorted(k[:, 0], x, "right") - 1, 0, len(k) - 2)
    h = k[i + 1, 0] - k[i, 0]
    t = (x - k[i, 0]) / h
    return ((2 * t - 3) * t * t + 1) * k[i, 1] + ((t - 2) * t + 1) * t * h * m[i] + (3 - 2 * t) * t * t * k[i + 1, 1] + (t - 1) * t * t * h * m[i + 1]


# x from the front (0) to the back (L). top: the car's outline seen from the side; belt: the lower edge of the windows;
# axles; r: wheel radius; glass: the windows' own outline from the side, as [x, z] lists; shut: door lines.
CARS = [
    dict(name="hatch", L=4.26, W=1.79, axles=(0.86, 3.48), r=0.316, sill=0.20,
         top=[(0, 0.60), (0.10, 0.70), (0.45, 0.83), (1.00, 0.93), (1.18, 0.97), (1.60, 1.19), (2.02, 1.38), (2.45, 1.455), (3.0, 1.45), (3.55, 1.385), (3.80, 1.30),
              (4.02, 1.06), (4.16, 0.92), (4.24, 0.74), (4.26, 0.60)],
         belt=[(0, 0.58), (0.5, 0.79), (1.2, 0.915), (2.4, 0.945), (3.4, 0.985), (4.0, 0.99), (4.26, 0.60)],
         side=[[(1.34, 0.965), (2.02, 1.335), (2.36, 1.385), (2.36, 0.985)], [(2.44, 0.985), (2.44, 1.388), (3.02, 1.372), (3.20, 1.335), (3.28, 1.015)],
               [(3.35, 1.02), (3.29, 1.318), (3.56, 1.25), (3.72, 1.065)]],
         wind=(1.26, 2.04, 0.70, 0.54), back=(3.74, 4.03, 0.56, 0.64), doors=(1.22, 2.40, 3.36), tail="tall"),
    dict(name="city", L=3.62, W=1.64, axles=(0.68, 3.02), r=0.292, sill=0.20,
         top=[(0, 0.62), (0.08, 0.74), (0.40, 0.90), (0.78, 0.98), (0.95, 1.02), (1.38, 1.30), (1.72, 1.46), (2.1, 1.51), (2.6, 1.50), (3.05, 1.44), (3.28, 1.34), (3.46, 1.06),
              (3.56, 0.90), (3.61, 0.74), (3.62, 0.62)],
         belt=[(0, 0.60), (0.4, 0.86), (1.0, 0.96), (2.2, 0.985), (3.1, 1.02), (3.42, 1.02), (3.62, 0.62)],
         side=[[(1.10, 1.01), (1.70, 1.40), (2.02, 1.435), (2.02, 1.02)], [(2.10, 1.02), (2.10, 1.438), (2.62, 1.425), (2.80, 1.38), (2.88, 1.05)],
               [(2.95, 1.055), (2.89, 1.36), (3.10, 1.29), (3.20, 1.09)]],
         wind=(1.02, 1.74, 0.62, 0.50), back=(3.22, 3.48, 0.50, 0.58), doors=(0.98, 2.06, 2.96), tail="tall"),
    dict(name="estate", L=4.68, W=1.82, axles=(0.92, 3.72), r=0.325, sill=0.19,
         top=[(0, 0.58), (0.12, 0.69), (0.5, 0.82), (1.12, 0.92), (1.32, 0.955), (1.76, 1.17), (2.20, 1.36), (2.65, 1.445), (3.3, 1.45), (3.95, 1.40), (4.22, 1.33),
              (4.44, 1.06), (4.58, 0.92), (4.66, 0.74), (4.68, 0.58)],
         belt=[(0, 0.56), (0.5, 0.78), (1.3, 0.905), (2.6, 0.93), (3.8, 0.965), (4.4, 0.98), (4.68, 0.58)],
         side=[[(1.48, 0.95), (2.20, 1.32), (2.52, 1.37), (2.52, 0.965)], [(2.60, 0.965), (2.60, 1.375), (3.20, 1.375), (3.42, 0.995)],
               [(3.50, 0.998), (3.30, 1.37), (3.94, 1.325), (4.12, 1.235), (4.20, 1.03)]],
         wind=(1.40, 2.22, 0.71, 0.55), back=(4.18, 4.46, 0.57, 0.65), doors=(1.36, 2.56, 3.50), tail="wide"),
    dict(name="suv", L=4.42, W=1.86, axles=(0.86, 3.52), r=0.352, sill=0.27,
         top=[(0, 0.74), (0.10, 0.86), (0.42, 1.00), (0.98, 1.07), (1.16, 1.11), (1.56, 1.34), (1.96, 1.55), (2.4, 1.635), (3.1, 1.63), (3.72, 1.555), (3.96, 1.46),
              (4.18, 1.16), (4.32, 1.02), (4.40, 0.86), (4.42, 0.74)],
         belt=[(0, 0.72), (0.5, 0.96), (1.2, 1.055), (2.4, 1.085), (3.5, 1.12), (4.12, 1.12), (4.42, 0.74)],
         side=[[(1.32, 1.10), (1.96, 1.505), (2.30, 1.56), (2.30, 1.12)], [(2.38, 1.12), (2.38, 1.563), (3.02, 1.55), (3.20, 1.15)],
               [(3.28, 1.155), (3.12, 1.545), (3.56, 1.46), (3.78, 1.36), (3.86, 1.19)]],
         wind=(1.24, 1.98, 0.71, 0.56), back=(3.90, 4.20, 0.56, 0.65), doors=(1.20, 2.34, 3.30), tail="tall"),
    dict(name="van", L=5.30, W=1.96, axles=(0.92, 4.22), r=0.345, sill=0.25,
         top=[(0, 0.78), (0.08, 0.92), (0.38, 1.08), (0.72, 1.18), (0.86, 1.24), (1.30, 1.66), (1.62, 1.90), (2.0, 2.005), (3.0, 2.02), (4.6, 2.01), (5.05, 1.97), (5.20, 1.70),
              (5.27, 1.2), (5.29, 0.90), (5.30, 0.78)],
         belt=[(0, 0.76), (0.4, 1.02), (0.9, 1.14), (2.2, 1.16), (4.4, 1.17), (5.15, 1.17), (5.30, 0.78)],
         side=[[(1.02, 1.17), (1.62, 1.72), (1.98, 1.76), (1.98, 1.19)]],
         wind=(0.92, 1.64, 0.76, 0.66), back=None, doors=(0.96, 2.08, 3.35), tail="tall"),
]


def body(c, ns, nh):
    """The body's half (z >= 0) as a grid: stations along x, points from the sill over the shoulder to the roof's middle."""
    L, half = c["L"], c["W"] / 2
    # stations crowd at both ends and over the wheels' arches
    u = np.linspace(0, 1, ns)
    x = L * (0.5 - 0.5 * np.cos(math.pi * (0.10 + 0.80 * u))) if ns > 12 else L * u
    x = (x - x[0]) / (x[-1] - x[0]) * L
    r = c["r"] + 0.065
    if ns > 20:
        extra = [a + r * math.sin(t) for a in c["axles"] for t in np.linspace(-1.57, 1.57, 11 if ns > 40 else 5)]
        x = np.unique(np.concatenate([x, extra]).round(4))
        x = x[np.concatenate([[True], np.diff(x) > 0.012])]
        x[-1] = L
    top, belt = curve(c["top"], x), curve(c["belt"], x)
    belt = np.minimum(belt, top - 0.015)
    # the plan: full width amidships, rounded corners
    def plan(q):
        a, b = 0.62, 0.50
        t = np.where(q < a, 1 - q / a, np.where(q > L - b, 1 - (L - q) / b, 0))
        return half * (1 - np.clip(t, 0, 1) ** 3.1) ** (1 / 2.0) * (1 - 0.03 * np.clip((q - 0.6 * L) / (0.4 * L), 0, 1))
    w = np.maximum(plan(x), 0.02)
    tall = np.clip((top - belt) / 0.42, 0, 1)
    rows = []
    s = np.linspace(0, 1, nh)
    for i in range(len(x)):
        z0 = c["sill"]
        b, t, h = belt[i], top[i], tall[i]
        crease = z0 + (b - z0) * 0.80
        # height, half width: sill, tuck, door, crease, shoulder, cant rail, roof edge, roof middle
        pts = np.array([(z0, 0.90), (z0 + 0.06, 0.955), (z0 + (b - z0) * 0.36, 0.995), (crease, 1.0), (b, 0.955 - 0.015 * h),
                        (b + (t - b) * (0.50 + 0.34 * h), 0.84 - 0.10 * h), (t - 0.012 - 0.018 * h, 0.52), (t, 0.0)])
        d = np.concatenate([[0], np.cumsum(np.hypot(np.diff(pts[:, 0]) * 1.0, np.diff(pts[:, 1]) * half))])
        q = s * d[-1]
        zz, ww = curve(np.c_[d, pts[:, 0]], q), curve(np.c_[d, pts[:, 1]], q) * w[i]
        for a in c["axles"]:                                     # the arch: everything below it moves up to its edge
            if abs(x[i] - a) < r:
                arch = c["r"] + math.sqrt(max(0, r * r - (x[i] - a) ** 2)) * 0.98
                zz = np.where(zz < arch, arch + (zz - z0) * 0.02, zz)
        rows.append(np.c_[np.full(nh, x[i]), zz, ww])
    g = np.array(rows)
    # the ends lean: the bumper is the foremost point, the bonnet's edge and the sill stand back from it
    for i in range(len(x)):
        for end, sgn in ((x[i], 1), (L - x[i], -1)):
            k = np.clip(1 - end / 0.45, 0, 1) ** 2
            bump = c["sill"] + 0.26
            g[i, :, 0] += sgn * k * np.clip(np.abs(g[i, :, 1] - bump) - 0.10, 0, 1) ** 1.3 * 0.42
    return g


def normals(p, tri):
    n = np.zeros_like(p)
    f = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]])
    for k in range(3):
        np.add.at(n, tri[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def build(c, level):
    ns, nh, seg = LEVELS[level]
    L, half = c["L"], c["W"] / 2
    V, N, K, WH, AO, T = [], [], [], [], [], []

    def add(p, tri, kind, wheel=0, n=None, ao=1.0):
        p, tri = np.asarray(p, float), np.asarray(tri, int)
        base = sum(len(v) for v in V)
        V.append(p)
        N.append(normals(p, tri) if n is None else n)
        K.append(np.full(len(p), kind))
        WH.append(np.full(len(p), wheel))
        AO.append(np.broadcast_to(np.asarray(ao, float), (len(p),)).copy())
        T.append(tri + base)

    g = body(c, ns, nh)
    m, k = g.shape[:2]
    full = np.concatenate([g, g[:, -2::-1] * [1, 1, -1]], 1)     # both halves, over the roof's middle
    kk = full.shape[1]
    q = full.reshape(-1, 3)
    tri = []
    for i in range(m - 1):
        for j in range(kk - 1):
            a, b, e, f = i * kk + j, i * kk + j + 1, (i + 1) * kk + j, (i + 1) * kk + j + 1
            tri += [(a, e, b), (b, e, f)]
    tri = np.array(tri)
    n = normals(q, tri)
    side = np.sign((n * (q - [L / 2, 0.7, 0])).sum())
    if side < 0:
        tri, n = tri[:, ::-1], -n
    low = np.clip((q[:, 1] - c["sill"]) / 0.35, 0, 1)
    add(q, tri, PAINT, 0, n, 0.55 + 0.45 * low)
    for i in (0, m - 1):                                          # both noses closed: a strip between the halves
        ring = full[i]
        mid = ring * [1, 1, 0]
        p = np.concatenate([ring, mid])
        t = []
        for j in range(kk - 1):
            t += [(j, j + 1, kk + j), (j + 1, kk + j + 1, kk + j)]
        nn = np.tile([-1.0 if i == 0 else 1.0, 0, 0], (len(p), 1))
        t = np.array(t)
        f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])[:, 0].sum()
        add(p, t if f * nn[0, 0] > 0 else t[:, ::-1], PAINT, 0, nn, 0.8)
    # underneath and in the arches: dark
    y = c["sill"] + 0.03
    xs = [0.25, *[a + s * (c["r"] + 0.07) for a in c["axles"] for s in (-1, 1)], L - 0.25]
    under = []
    for a, b in ((xs[0], xs[1]), (xs[2], xs[3]), (xs[4], xs[5])):
        under.append([(a, y, -half * 0.88), (b, y, -half * 0.88), (b, y, half * 0.88), (a, y, half * 0.88)])
    for a in c["axles"]:
        r = c["r"] + 0.05
        ang = np.linspace(0, math.pi, 9 if level == 0 else 5)
        for s in (-1, 1):
            for t0, t1 in zip(ang[:-1], ang[1:], strict=True):
                p0, p1 = (a + r * math.cos(t0), c["r"] + r * math.sin(t0)), (a + r * math.cos(t1), c["r"] + r * math.sin(t1))
                under.append([(*p0, s * half * 0.93), (*p1, s * half * 0.93), (*p1, s * half * 0.55), (*p0, s * half * 0.55)])
    for f in under:
        add(f, [(0, 1, 2), (0, 2, 3)], BLACK, 0, np.tile([0, -1.0, 0], (4, 1)), 0.2)
    if level == 0:                                               # the mirrors
        for s in (-1, 1):
            cx, cy, cz = c["wind"][0] + 0.30, curve(c["belt"], [c["wind"][0] + 0.3])[0] + 0.085, s * (half + 0.055)
            ang = np.linspace(0, 2 * math.pi, 9)[:-1]
            ring = [(cx + dx, cy + 0.062 * rr * math.sin(t), cz + 0.095 * rr * math.cos(t)) for dx, rr in ((-0.085, 0.45), (-0.04, 0.95), (0.03, 1.0)) for t in ang]
            t = []
            for i in range(2):
                for j in range(8):
                    a, b, e, f = i * 8 + j, i * 8 + (j + 1) % 8, (i + 1) * 8 + j, (i + 1) * 8 + (j + 1) % 8
                    t += [(a, e, b), (b, e, f)]
            ring += [(cx - 0.10, cy, cz), (cx + 0.03, cy, cz)]
            t += [(24, (j + 1) % 8, j) for j in range(8)] + [(25, 16 + j, 16 + (j + 1) % 8) for j in range(8)]
            p = np.array(ring)
            nn = p - p.mean(0)
            add(p, t, PAINT if s else BLACK, 0, nn / np.linalg.norm(nn, axis=1, keepdims=True), 0.9)
    # wheels: tyre, its shoulder, a dished rim with ten spokes drawn by the shader from the wheel's own angle
    wide = 0.205
    for i, a in enumerate(c["axles"]):
        for s in (-1, 1):
            cz, out, r = s * (half - wide / 2 - 0.015), s, c["r"]
            ang = np.linspace(0, 2 * math.pi, seg + 1)
            rings = [(r * 0.55, -0.5 * wide, TYRE), (r * 0.95, -0.5 * wide, TYRE), (r, -0.30 * wide, TYRE), (r, 0.30 * wide, TYRE), (r * 0.95, 0.5 * wide, TYRE),
                     (r * 0.70, 0.5 * wide, TYRE), (r * 0.68, 0.40 * wide, RIM), (r * 0.60, 0.30 * wide, RIM), (r * 0.02, 0.36 * wide, RIM)]
            if level == 2:
                rings = [(r, -0.5 * wide, TYRE), (r, 0.5 * wide, TYRE), (r * 0.68, 0.45 * wide, TYRE), (r * 0.02, 0.36 * wide, RIM)]
            for (r0, z0, _), (r1, z1, k1) in zip(rings[:-1], rings[1:], strict=True):
                p = [(a + rr * math.cos(t), r + rr * math.sin(t), cz + out * zz) for rr, zz in ((r0, z0), (r1, z1)) for t in ang]
                t = []
                nseg = len(ang)
                for j in range(nseg - 1):
                    q4 = (j, j + 1, nseg + j, nseg + j + 1)
                    t += [(q4[0], q4[1], q4[2]), (q4[1], q4[3], q4[2])]
                p, t = np.array(p), np.array(t)
                dr, dz = r1 - r0, (z1 - z0) * out
                nn = np.array([(-dz * out * math.cos(t0), -dz * out * math.sin(t0), dr * out) for _ in (0, 1) for t0 in ang]) * -1.0
                nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
                if r1 <= r0 and z1 >= 0.3 * wide or k1 == RIM:
                    nn[:, 2] = np.abs(nn[:, 2]) * out
                f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
                if (f * nn[t[:, 0]]).sum() < 0:
                    t = t[:, ::-1]
                add(p, t, k1, 1 + i * 2 + (s > 0), nn, 0.75 if k1 == TYRE else 0.9)
    v, n, kind, wh, ao = np.concatenate(V), np.concatenate(N), np.concatenate(K), np.concatenate(WH), np.concatenate(AO)
    t = np.concatenate(T)
    v = np.c_[L / 2 - v[:, 0], v[:, 1], v[:, 2]]                 # forward is +x, and z the right-hand side
    n = np.c_[-n[:, 0], n[:, 1], n[:, 2]]
    return v, n, kind, wh, ao, t[:, ::-1]


# ---------- the drawings ----------
class Sheet:
    def __init__(self):
        self.ss = 4
        self.a = np.zeros((TALL, SHEET, 4), np.float32)
        self.x = self.y = self.row = 0
        self.boxes = []

    def room(self, w, h):
        if self.x + w + 2 > SHEET:
            self.x, self.y, self.row = 0, self.y + self.row + 2, 0
        at = (self.x, self.y)
        self.x += w + 2
        self.row = max(self.row, h)
        assert self.y + h <= TALL, "the sheet is full"
        return at

    def draw(self, w_m, h_m, shapes):
        """shapes: (channel(s), polygon in metres, value) drawn in order; an antialiased box w_m by h_m."""
        w, h = math.ceil(w_m * PX), math.ceil(h_m * PX)
        ss = self.ss
        im = np.zeros((h * ss, w * ss, 4), np.float32)
        ys, xs = np.mgrid[0:h * ss, 0:w * ss]
        px, py = (xs + 0.5) / ss / PX, (ys + 0.5) / ss / PX
        for ch, poly, val in shapes:
            poly = np.array(poly, float)
            lo, hi = poly.min(0), poly.max(0)
            i0, i1 = max(0, int(lo[1] * PX * ss) - 1), min(h * ss, int(hi[1] * PX * ss) + 2)
            j0, j1 = max(0, int(lo[0] * PX * ss) - 1), min(w * ss, int(hi[0] * PX * ss) + 2)
            if i1 <= i0 or j1 <= j0:
                continue
            X, Y = px[i0:i1, j0:j1], py[i0:i1, j0:j1]
            inside = np.zeros(X.shape, bool)
            for a, b in zip(poly, np.roll(poly, -1, 0), strict=True):
                c = (a[1] > Y) != (b[1] > Y)
                with np.errstate(divide="ignore", invalid="ignore"):
                    inside ^= c & (X < (b[0] - a[0]) * (Y - a[1]) / (b[1] - a[1]) + a[0])
            sub = im[i0:i1, j0:j1]
            sub[inside] = 0
            for k in ch:
                sub[inside, k] = val
        im = im.reshape(h, ss, w, ss, 4).mean((1, 3))
        x, y = self.room(w, h)
        self.a[y:y + h, x:x + w] = im
        return [x / SHEET, y / TALL, w_m * PX / SHEET, h_m * PX / TALL]


GLASS, TRIM, HEAD, TAIL = (0,), (1,), (2,), (3,)
PLATE = (1, 2)


def line(x0, z0, x1, z1, w=0.009):
    d = math.hypot(x1 - x0, z1 - z0) or 1
    nx, nz = -(z1 - z0) / d * w / 2, (x1 - x0) / d * w / 2
    return [(x0 + nx, z0 + nz), (x1 + nx, z1 + nz), (x1 - nx, z1 - nz), (x0 - nx, z0 - nz)]


def grow(poly, m):
    p = np.array(poly, float)
    c = p.mean(0)
    out = []
    for i in range(len(p)):
        a, b, e = p[i - 1], p[i], p[(i + 1) % len(p)]
        n = [np.array([d[1], -d[0]]) / (np.hypot(*d) or 1) for d in (b - a, e - b)]
        v = n[0] + n[1]
        v /= max(0.35, (v @ n[0]))
        if v @ (b - c) < 0:
            v = -v
        out.append(b + v * m)
    return out


def drawings(c, sheet):
    L, W, sill = c["L"], c["W"], c["sill"]
    H = max(z for _, z in c["top"])

    def belt(x):
        return float(curve(c["belt"], [x])[0])

    def top(x):
        return float(curve(c["top"], [x])[0])

    side = []
    side.append((TRIM, [(0.02, 0), (L - 0.02, 0), (L - 0.02, sill + 0.05), (0.02, sill + 0.05)], 0.85))
    for a in c["axles"]:                                         # the arch's own lip
        t = np.linspace(-0.12, math.pi + 0.12, 20)
        ro, ri = c["r"] + 0.095, c["r"] + 0.05
        side.append((TRIM, [(a + ro * math.cos(q), c["r"] + ro * math.sin(q)) for q in t] + [(a + ri * math.cos(q), c["r"] + ri * math.sin(q)) for q in t[::-1]],
                     1.0 if c["name"] in ("suv", "van") else 0.35))
    if c["side"]:
        for g in c["side"]:
            side.append((TRIM, grow(g, 0.022), 1.0))
        for g in c["side"]:
            side.append((GLASS, g, 1.0))
    d = c["doors"]
    for k, x in enumerate(d):
        z1 = belt(x) + 0.01 if k != 1 else belt(x)
        side.append((TRIM, line(x + (0.05 if k == 0 else 0), sill + 0.10, x, z1), 0.9))
        if c["name"] == "van" and k:
            side.append((TRIM, line(x, belt(x), x, top(x) - 0.16), 0.8))
    side.append((TRIM, line(d[0] + 0.05, sill + 0.10, d[-1] - (0.30 if c["name"] != "van" else 0), sill + 0.10), 0.8))
    for x in d[1:]:                                              # handles
        side.append((TRIM, [(x - 0.24, belt(x) - 0.135), (x - 0.06, belt(x) - 0.130), (x - 0.06, belt(x) - 0.105), (x - 0.24, belt(x) - 0.110)], 0.45))
    side.append((TRIM, line(0.42, belt(0.42) + 0.02, d[0] - 0.02, belt(d[0]) + 0.015), 0.5))      # bonnet and wing
    hz = c["top"][0][1] + 0.05
    side.append((HEAD, [(0.05, hz - 0.03), (0.13, hz + 0.075), (0.52, hz + 0.145), (0.40, hz + 0.03)], 1.0))
    bz = belt(L - 0.42)
    side.append((TAIL, [(L - 0.30, bz - 0.05), (L - 0.02, bz - 0.09), (L, bz - 0.30), (L - 0.16, bz - 0.27)] if c["tail"] == "wide" else
                 [(L - 0.24, bz + 0.05), (L - 0.02, bz + 0.03), (L, bz - 0.33), (L - 0.13, bz - 0.30)], 1.0))
    side.append((TRIM, line(0.0, sill + 0.21, 0.40, sill + 0.25), 0.6))
    side.append((TRIM, line(L - 0.42, sill + 0.29, L, sill + 0.27), 0.6))

    def mirrored(ch, poly, v):
        return [(ch, poly, v), (ch, [(W - x, z) for x, z in poly], v)]
    front = [(TRIM, [(0, 0), (W, 0), (W, sill + 0.05), (0, sill + 0.05)], 0.9)]
    front.append((TRIM, [(W * 0.24, sill + 0.07), (W * 0.76, sill + 0.07), (W * 0.80, sill + 0.20), (W * 0.20, sill + 0.20)], 1.0))
    front.append((TRIM, [(W * 0.27, hz - 0.055), (W * 0.73, hz - 0.055), (W * 0.755, hz + 0.055), (W * 0.245, hz + 0.055)], 1.0))
    front += mirrored(TRIM, [(W * 0.05, hz - 0.07), (W * 0.235, hz - 0.055), (W * 0.265, hz + 0.065), (W * 0.055, hz + 0.115)], 0.9)
    front += mirrored(HEAD, [(W * 0.058, hz - 0.045), (W * 0.225, hz - 0.035), (W * 0.250, hz + 0.052), (W * 0.062, hz + 0.095)], 1.0)
    front += mirrored(TRIM, [(W * 0.06, sill + 0.09), (W * 0.17, sill + 0.09), (W * 0.16, sill + 0.17), (W * 0.06, sill + 0.19)], 0.8)
    front.append((PLATE, [(W / 2 - 0.26, sill + 0.215), (W / 2 + 0.26, sill + 0.215), (W / 2 + 0.26, sill + 0.325), (W / 2 - 0.26, sill + 0.325)], 1.0))
    rear = [(TRIM, [(0, 0), (W, 0), (W, sill + 0.13), (0, sill + 0.13)], 0.95)]
    if c["back"]:
        x0, x1, w1, w0 = c["back"]
        rear.append((TRIM, grow([(W / 2 - w0, top(x1) - 0.02), (W / 2 + w0, top(x1) - 0.02), (W / 2 + w1, top(x0) - 0.05), (W / 2 - w1, top(x0) - 0.05)], 0.02), 1.0))
        rear.append((GLASS, [(W / 2 - w0, top(x1) - 0.02), (W / 2 + w0, top(x1) - 0.02), (W / 2 + w1, top(x0) - 0.05), (W / 2 - w1, top(x0) - 0.05)], 1.0))
    else:                                                        # a van: two leaves, each with its pane
        rear += mirrored(TRIM, [(W * 0.10, 1.20), (W * 0.47, 1.20), (W * 0.47, 1.76), (W * 0.13, 1.76)], 1.0)
        rear += mirrored(GLASS, [(W * 0.12, 1.22), (W * 0.45, 1.22), (W * 0.45, 1.74), (W * 0.15, 1.74)], 1.0)
        rear.append((TRIM, line(W / 2, sill + 0.25, W / 2, H - 0.12), 0.9))
    if c["tail"] == "wide":
        rear += mirrored(TAIL, [(W * 0.03, bz - 0.28), (W * 0.27, bz - 0.24), (W * 0.29, bz - 0.12), (W * 0.03, bz - 0.08)], 1.0)
    else:
        rear += mirrored(TAIL, [(W * 0.02, bz - 0.33), (W * 0.19, bz - 0.28), (W * 0.15, bz - 0.02), (W * 0.02, bz + 0.05)], 1.0)
    pz = bz - 0.30
    rear.append((PLATE, [(W / 2 - 0.26, pz), (W / 2 + 0.26, pz), (W / 2 + 0.26, pz + 0.11), (W / 2 - 0.26, pz + 0.11)], 1.0))
    rear.append((TRIM, line(W * 0.06, sill + 0.30, W * 0.94, sill + 0.30), 0.7))
    over = []
    x0, x1, w0, w1 = c["wind"]
    over.append((TRIM, grow([(x0, W / 2 - w0), (x1, W / 2 - w1), (x1, W / 2 + w1), (x0, W / 2 + w0)], 0.03), 1.0))
    over.append((GLASS, [(x0, W / 2 - w0), (x1, W / 2 - w1), (x1, W / 2 + w1), (x0, W / 2 + w0)], 1.0))
    if c["back"]:
        x0, x1, w1, w0 = c["back"]
        q = [(x0, W / 2 - w1), (x1, W / 2 - w0), (x1, W / 2 + w0), (x0, W / 2 + w1)]
        over += [(TRIM, grow(q, 0.02), 1.0), (GLASS, q, 1.0)]
    for s in (0.10, 0.90):
        over.append((TRIM, line(0.30, W * s, c["wind"][0] - 0.03, W * (0.055 if s < 0.5 else 0.945)), 0.6))
    return [sheet.draw(L, H + 0.02, side), sheet.draw(W, H + 0.02, front), sheet.draw(W, H + 0.02, rear), sheet.draw(L, W, over)]


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, required=True)
    a = ap.parse_args()
    sheet = Sheet()
    head, blob = {"unit": 5000, "cars": []}, b""
    for c in CARS:
        row = {"name": c["name"], "l": c["L"], "w": c["W"], "h": round(max(z for _, z in c["top"]) + 0.02, 3), "r": c["r"],
               "axles": [round(c["L"] / 2 - x, 3) for x in c["axles"]], "views": np.round(drawings(c, sheet), 5).tolist(), "lods": []}
        for lv in range(3):
            v, n, kind, wh, ao, tri = build(c, lv)
            keys, index = {}, []
            rows = np.c_[np.round(v * 5000), np.round(n * 127), kind, wh, np.round(ao * 255)].astype(np.int32)
            area = np.linalg.norm(np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]]), axis=1) > 1e-7
            for i in tri[area].ravel():
                index.append(keys.setdefault(tuple(rows[i]), len(keys)))
            u, idx = np.array(list(keys)), np.array(index, np.int32)
            b = np.zeros((len(u), 6), np.uint16)
            b[:, 0:3] = u[:, 0:3].astype(np.int16).view(np.uint16)
            b[:, 3] = (u[:, 3] & 255) | ((u[:, 4] & 255) << 8)
            b[:, 4] = (u[:, 5] & 255) | (u[:, 8] << 8)
            b[:, 5] = u[:, 6] | (u[:, 7] << 4)
            row["lods"].append([len(blob), len(u), len(idx)])
            blob += b.T.tobytes() + np.diff(idx, prepend=0).astype(np.int16).tobytes()
        head["cars"].append(row)
        print(c["name"], [(q[1], q[2] // 3) for q in row["lods"]])
    j = json.dumps(head, separators=(",", ":")).encode()
    j += b" " * (-len(j) % 4)
    a.out.mkdir(parents=True, exist_ok=True)
    (a.out / "cars.bin.gz").write_bytes(gzip.compress(struct.pack("<I", len(j)) + j + blob, 9, mtime=0))
    import zlib
    im = np.clip(np.round(sheet.a * 255), 0, 255).astype(np.uint8)
    used = sheet.y + sheet.row
    raw = b"".join(b"\0" + im[y].tobytes() for y in range(TALL))

    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    (a.out / "cars.png").write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", SHEET, TALL, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))
    print("sheet used", used, "bin %d KB" % ((a.out / "cars.bin.gz").stat().st_size // 1024), "png %d KB" % ((a.out / "cars.png").stat().st_size // 1024))


if __name__ == "__main__":
    main()
