"""The city's statues for the real look: each in the pose, the clothes and on the plinth that the photograph on its own card
shows, and a few plain figures for those nobody has photographed.

    python blender/statues.py --data DIR --out web/models [--preview FILE.png] [--only NAME,NAME]

DIR: MakeHuman's data as in blender/people.py (CC0). A figure is one of its bodies, dressed, turned at the joints and
poured as one skin of bronze or stone, with what the photograph gives it: a hat, a beard, a robe, an umbrella, a ball.
Everything is judged by eye from the photographs in the map's own cards; sizes too, against what stands beside them. No
statue was measured or scanned, and no face is a portrait.

Frame as in blender/trg.py: metres, x to the front, y to the left, z up, the origin on the ground. The file: a line of
JSON (web/statues.js reads it: the monument each model stands for), then the meshes as blender/trg.py writes them.
"""
from __future__ import annotations

import argparse
import gzip
import json
import math
import sys
from pathlib import Path

import bpy  # isort: skip
import numpy as np
from mathutils import Matrix, Vector

sys.path[:0] = [str(Path(__file__).parent), str(Path(__file__).resolve().parents[1])]
import people as pp  # noqa: E402
import trg  # noqa: E402
from pipeline import dense  # noqa: E402
from trg import BRONZE, GILT, GRANITE, IRON, STONE, WATER, Mesh, assemble, box, from_mesh, limb, modify  # noqa: E402

RED, MARBLE, BLACK, SILVER, PAINT, RUST, HEDGE, PINK = 12, 20, 21, 22, 23, 24, 25, 26      # web/trg.js: polished red, pale stone, polished black, aluminium, red paint, rust, barberry, pink stone
VOXEL = 0.013
PX = 260                                                # a figure's width in the preview
BONE = {n: i for i, (n, *_) in enumerate(pp.BONES)}
SUIT, COAT, LONG = "suit", "coat", "long"


class Plain:
    """Stands in for the atlas of blender/people.py: bronze has no pictures."""

    def tile(self, *_):
        return lambda uv: np.zeros((len(uv), 2))


def between(a, b):
    a, b = Vector(a).normalized(), Vector(b).normalized()
    return np.array(a.rotation_difference(b).to_matrix())


def turn(yaw=0.0, lean=0.0, tilt=0.0):
    r = math.radians
    return np.array(Matrix.Rotation(r(yaw), 3, "Z") @ Matrix.Rotation(r(lean), 3, "Y") @ Matrix.Rotation(r(tilt), 3, "X"))


class Body:
    """One dressed body at its joints. Directions are (forward, outward, up); outward is away from the middle on either side."""

    def __init__(self, d, w, look, pose):
        wear = {SUIT: [(pp.SUIT_M, "bottom", 0, 0), (pp.SUIT_M, "top", 0, 0.05)], COAT: [(pp.SUIT_M, "bottom", 0, 0), (pp.SUIT_M, "top", 1.75, 0.12)],
                LONG: [(pp.SUIT_M, "bottom", 0, 0), (pp.SUIT_M, "top", 2.35, 0.14)], "shirt": [(pp.SHIRT, "all", 0, 0.04)], "dress": [(pp.DRESS, "dress", 0, 0.05)],
                "work": [("outfit_male_worksuit01", "all", 0, 0.03)], "blouse": [(pp.BLOUSE, "all", 0, 0.05)], None: []}[look.get("wear")]
        nude = look.get("wear") is None
        p = dict(sex=look.get("sex", "male"), age=look.get("age", 0.4), weight=look.get("weight", 0.1), muscle=look.get("muscle", 0.2), height=0.05, skin="young_caucasian_male",
                 bare=tuple(range(2, 12)) if nude else pp.LIMBS if look.get("wear") in ("dress", "blouse") else (), wear=wear, hair=look.get("hair", "hair_short01"),
                 shoes=None if nude or look.get("barefoot") else "shoes_shoes04", hat=look.get("hat"))
        v = pp.body(d, p)
        fv = d.base["faceVerts"].reshape(-1, 4)
        if nude:
            ps, joints = [], np.array([v[d.meta["joints"][j]].mean(0) for *_, j in pp.BONES]) * 0.1
            floor = v[np.unique(fv[(fv < 13380).all(1)])][:, 1].min() * 0.1
            joints[:, 1] -= floor
            if p["hair"]:
                g = pp.fit(d, v, p["hair"])
                hw = np.zeros((len(g["pos"]), len(pp.BONES)))
                hw[:, 4] = 1
                ps = [dict(kind=pp.HAIR, pos=g["pos"] * 0.1 - [0, floor, 0], faces=g["faces"], w=hw, n=pp.vertex_normals(g["pos"], g["faces"]))]
        else:
            ps, joints = pp.pieces(d, p, Plain(), w)
            floor = v[d.meta["joints"][pp.BONES[0][2]]].mean(0)[1] * 0.1 - joints[0][1]
        turned = lambda q: np.c_[q[:, 2], q[:, 0], q[:, 1]]  # noqa: E731
        inner = [f for f in fv[(fv < 13380).all(1)]]
        shrink = v * 0.1 - pp.vertex_normals(v, inner) * (0 if nude else 0.012) - [0, floor, 0]
        self.parts = [(turned(shrink), inner, w, False)]
        self.parts += [(turned(q["pos"]), q["faces"], q["w"], True) for q in ps if q["kind"] != pp.SKIN]
        self.rest = turned(joints)
        self.eyes = turned(v[d.meta["joints"]["eye.L____head"]].mean(0)[None] * 0.1 - [0, floor, 0])[0] * [1, 0, 1]
        self.at(pose)

    def at(self, pose):
        rest, n = self.rest, len(pp.BONES)
        R, J = np.repeat(np.eye(3)[None], n, 0), rest.copy()

        def put(b, rot):
            parent = pp.BONES[b][1]
            if parent >= 0:
                J[b] = J[parent] + R[parent] @ (rest[b] - rest[parent])
            R[b] = rot
        put(0, turn(*pose.get("hips", ())))
        lean = pose.get("back", (0, 0, 0))
        for b, share in ((1, 0.45), (2, 1.0)):
            put(b, turn(*(share * q for q in lean)) @ R[0])
        head = pose.get("head", (0, 0, 0))
        put(3, turn(*(0.4 * q for q in head)) @ R[2])
        put(4, turn(*head) @ R[2])
        for i, s in enumerate((1, -1)):
            side = "LR"[i]
            for first, names, base in ((5 + 3 * i, ("arm", "fore", "hand"), 2), (11 + 4 * i, ("thigh", "shin", "foot", "toe"), 0)):
                up = R[base]
                for k, name in enumerate(names):
                    b = first + k
                    want = pose.get(f"{name}.{side}", pose.get(name))
                    if name in ("foot", "toe") and want is None:
                        put(b, R[first + 1] if pose.get("hang") else turn(yaw=(pose.get("splay", 12)) * s) @ R[0] if k == 2 else R[b - 1])
                        continue
                    end = b + 1 if k < len(names) - 1 else None
                    if want is None or end is None:
                        put(b, up)
                    else:
                        way = up @ (rest[end] - rest[b])
                        put(b, between(way, (want[0], want[1] * s, want[2])) @ up)
                    up = R[b]
        self.R, self.J = R, J

    def meshes(self):
        out = []
        for pos, faces, w, sheet in self.parts:
            q = np.zeros_like(pos)
            for b in range(len(pp.BONES)):
                k = w[:, b] > 1e-4
                if k.any():
                    q[k] += w[k, b, None] * ((pos[k] - self.rest[b]) @ self.R[b].T + self.J[b])
            used = np.unique(np.concatenate(faces))
            back = np.full(len(q), -1)
            back[used] = np.arange(len(used))
            m = Mesh()
            m.add(q[used].tolist(), [tuple(int(i) for i in back[f]) for f in faces])
            out.append((m, sheet))
        return out

    def j(self, name):
        return self.J[BONE[name]]

    def tip(self, side):
        """The middle of the closed hand."""
        h = self.J[BONE[f"hand.{side}"]]
        f = self.J[BONE[f"fore.{side}"]]
        return h + (h - f) / np.linalg.norm(h - f) * 0.09

    def face(self, f, o, u):
        """A point by the face: metres forward of, beside and over the middle of the eyes."""
        return self.J[4] + self.R[4] @ (self.eyes + [f, o, u] - self.rest[4])


def tube(m, knots, steps=5, n=18, ripple=None):
    """As blender/trg.py's limb, across the figure and cut flat at both ends: cloth and hats have no round tips."""
    k, rows = trg.spline(knots, steps), []
    for i, (x, y, z, a, b) in enumerate(k):
        t = Vector(k[min(i + 1, len(k) - 1), :3] - k[max(i - 1, 0), :3]).normalized()
        s = Vector((0, 1, 0)) - t * t.y
        s.normalize()
        u = t.cross(s)
        rows.append([Vector((x, y, z)) + (s * a * math.cos(q) + u * b * math.sin(q)) * (1 + (ripple(q, i / (len(k) - 1)) if ripple else 0)) for q in (math.tau * j / n for j in range(n))])
    m.grid(rows)


# ---------- what they wear and hold; every one gets the body and a mesh to add to
def beard(long=0.10, wide=0.055):
    def make(b, m):
        q = [(0.008, 0.0, -0.066, wide * 0.95, 0.030), (0.008, 0.0, -0.098, wide * 1.1, 0.042), (0.008, 0.0, -0.105 - long * 0.5, wide * 0.95, 0.040), (0.004, 0.0, -0.115 - long, wide * 0.35, 0.016)]
        limb(m, [(*b.face(*p[:3]), *p[3:]) for p in q], 4, 12, ripple=lambda q, t: 0.10 * math.sin(6 * q + 3 * t))
        limb(m, [(*b.face(0.022, 0.032 * s, -0.060), 0.016, 0.010) for s in (1, 0.3, -0.3, -1)], 3, 8, side=(1, 0, 0))
    return make


def brim(r=0.17, tall=0.12, up=0.075, flat=0.9, droop=0.0):
    """A hat: brim and crown."""
    def make(b, m):
        top = up + tall
        for q in ([(-0.075, 0, up - 0.010 - droop, r, r * 1.08), (-0.075, 0, up + 0.012, r * 0.97, r * 1.05)],
                  [(-0.075, 0, up, 0.090, 0.108), (-0.075, 0, up + tall * 0.6, 0.088, 0.105), (-0.078, 0, top - 0.012, 0.086 * flat, 0.102 * flat), (-0.078, 0, top, 0.070 * flat, 0.085 * flat)]):
            tube(m, [(*b.face(*p[:3]), *p[3:]) for p in q], 3, 20)
    return make


def mitre(b, m):
    tube(m, [(*b.face(-0.075, 0, 0.055), 0.090, 0.108), (*b.face(-0.075, 0, 0.17), 0.108, 0.105), (*b.face(-0.075, 0, 0.30), 0.075, 0.050), (*b.face(-0.075, 0, 0.39), 0.012, 0.015)], 5, 20)


def cowl(b, m):
    """A head scarf, its ends down the back."""
    limb(m, [(*b.face(-0.085, 0, 0.115), 0.075, 0.085), (*b.face(-0.092, 0, 0.03), 0.100, 0.105), (*b.face(-0.105, 0, -0.08), 0.095, 0.085), (*b.face(-0.13, 0, -0.20), 0.12, 0.060), (*b.face(-0.17, 0, -0.36), 0.11, 0.030)], 5, 20)


def robe(top=0.95, hem=0.03, wide=0.30, deep=0.24, folds=0.05, waist=0.20, n=9, seated=False):
    """A cassock, a habit or a skirt: one tube from the waist (or the shoulders) to the feet, in folds. Seated it goes over the knees."""
    def make(b, m):
        hip = (b.j("thigh.L") + b.j("thigh.R")) / 2
        foot = (b.j("foot.L") + b.j("foot.R")) / 2
        if seated:
            knee = (b.j("shin.L") + b.j("shin.R")) / 2
            k = [(*(hip + [-0.03, 0, 0.16]), waist, 0.15), (*(hip + [0.02, 0, 0.02]), wide * 0.86, 0.17), (*((hip + knee) / 2 + [0, 0, -0.01]), wide * 0.95, 0.14),
                 (*(knee + [0.02, 0, -0.03]), wide, 0.14), (*((knee + foot) / 2 + [0.03, 0, 0]), wide * 0.98, 0.16), (*(foot + [0.02, 0, -0.06 + hem]), wide * 1.06, 0.20)]
        else:
            z = np.linspace(0, 1, 5)
            up = hip + [0, 0, top - hip[2]]
            low = np.array([foot[0] + 0.03, foot[1], hem])
            k = [(*(up * (1 - t) + low * t), waist + (wide - waist) * t ** 0.7, waist * 0.80 + (deep - waist * 0.80) * t ** 0.8) for t in z]
        tube(m, k, 6, 54, ripple=lambda q, t: folds * 1.7 * min(1, 0.25 + t * 1.6) * (math.sin(n * q + 2.0 * t) + 0.5 * math.sin((2 * n + 1) * q - t)))
    return make


def cape(hem=0.12, wide=0.36, start=0.02, folds=0.10, round_=0.0, front=0.0):
    """A cloak down the back from the shoulders; round_: how far it comes about the arms, front: how far forward it hangs."""
    def make(b, m):
        a = (b.j("arm.L") + b.j("arm.R")) / 2
        rows, thick = [], 0.026
        for t in np.linspace(0, 1, 14):
            z = (a[2] + 0.06 + start) * (1 - t) + hem * t
            w = 0.13 + (wide - 0.13) * min(1, t * 5) ** 0.6 * (0.80 + 0.20 * t)
            out, back = [], []
            for q in np.linspace(-1, 1, 41):
                e = q * (1.45 + round_ * 0.8)
                fold = folds * (0.15 + t) * 0.35 * math.cos(q * 15 + 1.3 * t)
                deep = 0.10 + 0.08 * t + 0.10 * min(1, 4 * t)
                x, y = a[0] - 0.02 + front * abs(q) * t - deep * math.cos(e) * (1 + fold * 3), a[1] + w * math.sin(e) * (1 + fold)
                nx, ny = -math.cos(e) * w, math.sin(e) * deep               # outward, so that the cloth is as thick at the sides
                n = thick / math.hypot(nx, ny)
                out.append((x + nx * n, y + ny * n, z))
                back.append((x - nx * n, y - ny * n, z))
            rows.append(out + back[::-1])
        m.grid(rows)
    return make


def collar(r=0.15, drop=0.17):
    """The short shoulder cape of a friar or a cardinal."""
    def make(b, m):
        a = (b.j("arm.L") + b.j("arm.R")) / 2
        tube(m, [(*(a + [-0.01, 0, 0.11]), 0.075, 0.08), (*(a + [0, 0, 0.055]), 0.17, 0.12), (*(a + [0.01, 0, -0.03]), 0.245, r), (*(a + [0.01, 0, -drop]), 0.275, r + 0.02)], 5, 30, ripple=lambda q, t: 0.012 * math.sin(11 * q) * t)
    return make


def book(b, m):
    c = (b.tip("L") + b.tip("R")) / 2
    for s in (1, -1):
        box(m, tuple(c + [0.02, 0.075 * s, 0.03]), (0.21, 0.15, 0.030), Matrix.Rotation(math.radians(14 * s), 3, "X") @ Matrix.Rotation(math.radians(-22), 3, "Y"))


def stick(side="R", low=0.0, r=0.014, up=0.02, forward=0.03, knob=0.024):
    def make(b, m):
        h = b.tip(side)
        limb(m, [(*(h + [forward, 0, low - h[2] + 0.01]), r, r), (*(h + [0, 0, up]), r, r)], 2, 8)
        limb(m, [(*(h + [0, 0, up - 0.01]), knob, knob), (*(h + [0, 0, up + 0.03]), knob, knob)], 2, 8)
    return make


def beret(b, m):
    """Zagorka's hat: a low crown, its soft brim turned up."""
    tube(m, [(*b.face(-0.075, 0, up), w, d) for up, w, d in ((0.062, 0.095, 0.112), (0.078, 0.150, 0.158), (0.112, 0.162, 0.170), (0.125, 0.120, 0.128), (0.175, 0.098, 0.108), (0.205, 0.060, 0.066))], 4, 22, ripple=lambda q, t: 0.05 * math.sin(3 * q + 1.0) * (1 - t))


def puffs(b, m):
    """Sleeves gathered at the shoulder."""
    for s in "LR":
        a, e = b.j(f"arm.{s}"), b.j(f"fore.{s}")
        limb(m, [(*(a + [0, 0, 0.035]), 0.050, 0.050), (*(a * 0.88 + e * 0.12), 0.092, 0.092), (*(a * 0.6 + e * 0.4), 0.078, 0.078), (*(a * 0.2 + e * 0.8), 0.052, 0.052)], 4, 16, ripple=lambda q, t: 0.06 * math.sin(7 * q))


def flounce(b, m):
    """The skirt's hem, wider and pleated from the calf down."""
    f = (b.j("foot.L") + b.j("foot.R")) / 2
    tube(m, [(f[0] + 0.02, f[1], z, w, w * 1.02) for z, w in ((0.50, 0.255), (0.44, 0.285), (0.22, 0.345), (0.03, 0.410))], 5, 60, ripple=lambda q, t: 0.055 * (0.3 + t) * math.sin(15 * q + 0.6 * math.sin(3 * q)))


def umbrella(b, m):
    h = b.tip("R")
    limb(m, [(h[0] + 0.05, h[1] - 0.02, 0.02, 0.010, 0.010), (h[0] + 0.04, h[1] - 0.02, 0.10, 0.030, 0.030), (h[0] + 0.02, h[1], h[2] - 0.20, 0.080, 0.075), (h[0] + 0.01, h[1], h[2] - 0.07, 0.045, 0.045), (*h, 0.014, 0.014)], 5, 16,
         ripple=lambda q, t: 0.16 * math.sin(6 * q))


def ball(b, m, r=0.125):
    c = (b.tip("L") * 0.35 + b.tip("R") * 0.65) + [0.02, 0, 0.13]
    limb(m, [(*(c + [0, 0, r * math.sin(a)]), r * math.cos(a), r * math.cos(a)) for a in np.linspace(-1.35, 1.35, 7)], 2, 16)


def basket(b, m):
    """Dolac's market woman carries it on her head."""
    q = [(-0.08, 0, 0.115, 0.20, 0.20), (-0.08, 0, 0.17, 0.26, 0.26), (-0.08, 0, 0.27, 0.29, 0.29), (-0.08, 0, 0.30, 0.27, 0.27), (-0.08, 0, 0.36, 0.17, 0.17)]
    tube(m, [(*b.face(*p[:3]), *p[3:]) for p in q], 4, 28, ripple=lambda q, t: 0.02 * math.sin(14 * q))


def cello(b, m):
    """Petrica's tambura: a round belly and a long neck across his chest."""
    a, c = b.tip("L"), b.tip("R") + [0.05, 0.02, 0]
    way = (a - c) / np.linalg.norm(a - c)
    limb(m, [(*(c - way * 0.12), 0.09, 0.03), (*c, 0.15, 0.045), (*(c + way * 0.16), 0.075, 0.035), (*(c + way * 0.20), 0.022, 0.018), (*(a + way * 0.12), 0.020, 0.016), (*(a + way * 0.20), 0.030, 0.016)], 5, 14, side=(0, 0.3, 1))


def flute(b, m):
    limb(m, [(*b.face(0.03, 0, -0.045), 0.010, 0.010), (*((b.tip("L") + b.tip("R")) / 2 + [0.03, 0, -0.08]), 0.016, 0.016)], 2, 8)


def child(b, m):
    c = (b.tip("L") + b.tip("R")) / 2
    limb(m, [(*(c + [0, 0, -0.02]), 0.085, 0.080), (*(c + [0.01, 0, 0.12]), 0.090, 0.075), (*(c + [0.0, 0, 0.23]), 0.072, 0.060), (*(c + [0, 0, 0.27]), 0.03, 0.03)], 4, 14)
    limb(m, [(*(c + [0, 0, 0.27]), 0.04, 0.045), (*(c + [0.005, 0, 0.35]), 0.075, 0.082), (*(c + [0, 0, 0.42]), 0.045, 0.05)], 4, 14)
    for s in (1, -1):
        limb(m, [(*(c + [0.0, 0.05 * s, 0.01]), 0.045, 0.045), (*(c + [0.13, 0.08 * s, -0.03]), 0.036, 0.036), (*(c + [0.17, 0.08 * s, -0.16]), 0.022, 0.024)], 4, 10)
        limb(m, [(*(c + [0.0, 0.08 * s, 0.20]), 0.030, 0.030), (*(c + [0.02, 0.17 * s, 0.24]), 0.022, 0.022), (*(c + [0.05, 0.22 * s, 0.32]), 0.018, 0.018)], 4, 10)


def cross(b, m):
    a = (b.j("arm.L") + b.j("arm.R")) / 2
    for s in ((0.02, 0.022, 0.13), (0.02, 0.085, 0.022)):
        box(m, tuple(a + [0.155, 0, -0.17 + (0.02 if s[1] > 0.05 else 0)]), s)


def tablet(b, m):
    c = b.tip("L")
    box(m, tuple(c + [0.03, -0.02, 0.05]), (0.16, 0.20, 0.13))


# ---------- poses
STAND = {"arm": (0.03, 0.24, -1), "fore": (0.22, 0.12, -1), "thigh.L": (0.10, 0.10, -1), "shin.L": (0.0, 0.03, -1), "thigh.R": (-0.02, 0.09, -1), "shin.R": (-0.05, 0.05, -1)}
SIT = {"arm": (0.35, 0.25, -1), "fore": (1, -0.12, -0.12), "thigh": (1, 0.13, -0.10), "shin": (0.03, 0.02, -1), "back": (0, 6, 0)}
READ = STAND | {"arm": (0.30, 0.22, -1), "fore": (1, -0.42, 0.30), "head": (0, 24, 0)}
BLESS = STAND | {"arm.R": (0.35, 0.32, -0.9), "fore.R": (0.55, 0.05, 1), "arm.L": (0.18, 0.24, -1), "fore.L": (0.85, -0.75, 0.15)}
CLASP = STAND | {"arm": (0.18, 0.30, -1), "fore": (0.85, -0.85, 0.35)}
FOLD = STAND | {"arm": (0.42, 0.28, -1), "fore.L": (0.32, -1, 0.16), "fore.R": (0.42, -1, 0.02)}
POCKETS = STAND | {"arm": (-0.12, 0.42, -1), "fore": (0.42, -0.25, -1)}
RUN = {"back": (0, 20, 0), "arm.L": (-0.75, 0.25, -0.7), "fore.L": (0.55, 0.0, -0.75), "arm.R": (0.55, 0.2, -0.75), "fore.R": (0.9, -0.2, 0.45), "thigh.L": (0.60, 0.05, -0.8), "shin.L": (-0.25, 0, -1),
       "thigh.R": (-0.45, 0.05, -0.9), "shin.R": (-1, 0, 0.10), "hang": 1}
KNEES = {"back": (0, 26, 0), "arm": (0.85, 0.20, 0.15), "fore": (0.55, -0.75, 0.05), "thigh": (0.42, 0.10, -1), "shin": (-1, 0.0, -0.32), "head": (0, 30, 0), "hang": 1}
CROUCH = {"back": (0, 30, 0), "arm": (0.7, 0.25, -0.2), "fore": (0.5, -0.7, 0.35), "thigh": (1, 0.25, 0.25), "shin": (-0.45, 0, -1), "head": (10, 24, 0)}


def spec(name, ids, tall, plinth=(), at=(), pose=STAND, extra=(), kind=BRONZE, tris=3200, **look):
    return dict(name=name, ids=[ids] if isinstance(ids, str) else ids, tall=tall, plinth=plinth, at=at, pose=pose, extra=extra, kind=kind, tris=tris, look=look)


# plinth: tiers from the ground up, (height, length along the front view's depth, width, kind); one number for a side makes it round.
# tall: the figure alone, crown to soles as if it stood upright, in metres.
FRIAR = dict(wear=None, hair="hair_short03", age=0.6)
CLERIC = dict(wear=None, hair="hair_short03", age=0.5, weight=0.0)
FIGURES = [
    spec("barica", "Kumica Barica", 1.95, pose=STAND | {"arm.L": (0.1, 0.42, -1), "fore.L": (0.5, -0.5, -0.6), "back": (0, 2, 0)}, extra=(cowl, basket, robe(1.02, 0.10, 0.30, 0.27, 0.06, 0.17)), sex="female", age=0.5, weight=0.2, wear="blouse", hair=None),
    spec("radic", "Stjepan Radi", 2.75, ((0.35, 2.3, 2.3, GRANITE), (1.0, 1.35, 1.35, GRANITE)), pose=FOLD, extra=(brim(0.150, 0.10, 0.07), beard(0.03, 0.045), robe(0.95, 0.02, 0.35, 0.30, 0.03, 0.26)), wear=LONG, weight=0.95, age=0.7),
    spec("kerempuh", "Petrica Kerempuh", 2.35, ((0.85, 2.3, 2.3, GRANITE),), pose=SIT | {"arm.L": (0.5, 0.35, -0.7), "fore.L": (0.7, 0.35, 0.55), "arm.R": (0.1, 0.45, -1), "fore.R": (0.9, -0.55, 0.05), "head": (18, 6, -8)}, extra=(cello, brim(0.13, 0.09, 0.08)), wear="shirt", weight=-0.4),
    spec("zagorka", "Marija Jurić Zagorka", 1.95, pose=STAND | {"arm.R": (0.10, 0.34, -1), "fore.R": (0.18, 0.12, -1)}, extra=(beret, puffs, umbrella, robe(1.02, 0.02, 0.33, 0.34, 0.045, 0.155, 7), flounce), sex="female", age=0.55, wear="blouse", hair="hair_rehmanpolanski_hair_bun_brown"),
    spec("preradovic", "way/587746675", 2.9, ((0.35, 3.4, 0, GRANITE), (0.35, 2.7, 0, GRANITE), (2.1, 1.75, 0, GRANITE), (0.30, 2.0, 0, STONE), (0.18, 1.6, 0, STONE)), pose=STAND | {"arm.R": (0.25, 0.24, -1), "fore.R": (0.75, -0.8, 0.05), "arm.L": (0.1, 0.25, -1), "fore.L": (0.8, -0.7, -0.25), "head": (12, 0, 0)},
         extra=(beard(0.05), cape(0.10, 0.37, folds=0.12)), wear=COAT, age=0.7),
    spec("matos", "Antun Gustav Matoš", 1.95, pose={"hips": (0, -10, 0), "back": (0, -6, 0), "arm.L": (-0.55, 0.30, -0.75), "fore.L": (-0.55, 0.20, -0.10), "arm.R": (0.20, 0.30, -0.95), "fore.R": (0.55, -0.70, 0.55), "thigh.L": (1, 0.02, 0.02), "shin.L": (0.22, -0.02, -1), "thigh.R": (1, -0.10, 0.20), "shin.R": (0.42, -0.12, -1), "head": (0, 2, 0)},
         extra=("bench",), kind=SILVER, wear="shirt", weight=-0.85, muscle=-0.2, age=0.3, hair="hair_short03"),
    spec("tesla", "way/581658851", 2.75, ((0.18, 2.5, 2.5, STONE), (1.05, 1.55, 1.9, STONE)), pose={"back": (0, 30, 0), "arm": (0.62, 0.22, -0.75), "fore.L": (0.55, -0.65, 0.25), "fore.R": (0.55, -0.6, 0.20), "thigh.L": (1, 0.25, 0.30), "shin.L": (-0.15, -0.05, -1), "thigh.R": (0.85, 0.65, -0.12), "shin.R": (0.35, -1, -0.45), "head": (0, 26, 0)}, extra=("rock",), wear=SUIT, weight=-0.4, muscle=0.5),
    spec("tin", "Tin Ujević 1891", 2.45, ((0.42, 2.6, 2.6, BLACK), (0.34, 1.35, 1.25, STONE)), pose=POCKETS | {"back": (0, 6, 0), "head": (0, 12, 0)}, extra=(brim(0.155, 0.11, 0.07, droop=0.01),), wear=LONG, weight=0.1, age=0.7),
    spec("dora", ["Zlatarevo zlato", "Dora Krupićeva"], 1.75, ((0.45, 0.5, 0.6, GRANITE),), pose=STAND | {"arm.L": (0.2, 0.28, -1), "fore.L": (1, -0.15, 0.05), "arm.R": (0.1, 0.35, -1), "fore.R": (0.7, 0.1, 0.65)}, extra=(tablet, robe(1.15, 0.02, 0.24, 0.20, 0.05, 0.13)), sex="female", age=0.1, weight=-0.4, wear="blouse", hair="hair_rehmanpolanski_hair_bun_brown"),
    spec("senoa", "way/753634242", 2.0, pose=STAND | {"arm.L": (-0.15, 0.35, -1), "fore.L": (-0.45, -0.75, -0.6), "arm.R": (-0.15, 0.4, -1), "fore.R": (0.2, -0.65, -0.8), "thigh.L": (0.14, -0.02, -1), "shin.L": (-0.04, -0.12, -1), "thigh.R": (0.0, -0.02, -1), "shin.R": (0.0, -0.10, -1)}, extra=(beard(0.05), cape(0.62, 0.36, folds=0.05, round_=1.0), "pillar"), wear=LONG, weight=0.1),
    spec("strossmayer", "way/580203365", 3.6, ((0.30, 5.0, 4.4, GRANITE), (0.45, 3.9, 3.4, GRANITE), (0.35, 2.7, 2.4, GRANITE), (2.90, 1.9, 1.75, GRANITE), (0.22, 2.2, 2.05, GRANITE)), pose=SIT | {"arm.L": (0.35, 0.35, -0.9), "fore.L": (0.9, -0.6, 0.1), "arm.R": (0.45, 0.30, -0.8), "fore.R": (0.8, -0.6, 0.85), "head": (0, 12, 0), "back": (0, 12, 0)},
         extra=(robe(seated=True, wide=0.31), cape(0.36, 0.33, folds=0.08), "throne"), **CLERIC),
    spec("kacic", "way/779171589", 2.7, ((0.55, 2.5, 2.5, MARBLE), (0.35, 1.9, 1.9, MARBLE), (2.35, 1.30, 1.30, MARBLE), (0.28, 1.65, 1.65, MARBLE), (0.35, 1.15, 1.15, MARBLE)), pose=READ | {"fore.L": (0.8, -0.6, 0.05), "fore.R": (0.8, -0.7, 0.45)}, extra=(robe(1.42, 0.02, 0.28, 0.25, 0.06, 0.21), collar(0.13, 0.12), tablet, "fence"), **FRIAR),
    spec("talaca", "Strijeljanje talaca", 2.2, ((0.55, 1.6, 5.4, GRANITE),), pose=FOLD, extra=("wall",), at=((0.0, 0.0, 0), (0.1, 0.62, 12), (0.05, -0.66, -14), (0.30, 1.35, 30), (0.28, -1.40, -30), (0.45, 2.0, 40)), poses=6, wear="shirt", tris=9500),
    spec("medulic", "Andrija Meduli", 2.3, ((0.18, 1.7, 1.7, GRANITE), (1.75, 0.80, 0.80, GRANITE)), pose=STAND | {"arm.L": (0.25, 0.35, 0.8), "fore.L": (0.1, -0.9, 0.2), "arm.R": (0.15, 0.2, -1), "fore.R": (0.6, -0.7, 0.4), "back": (8, 0, 8), "head": (20, -6, 0)}, extra=(robe(0.98, 0.02, 0.23, 0.21, 0.06, 0.17),), muscle=0.8, wear=None, weight=-0.2),
    spec("chaplin", "node/3043782033", 1.55, ((0.10, 0.8, 0.8, GRANITE),), pose=STAND | {"arm.R": (-0.05, 0.42, -1), "fore.R": (0.2, 0.05, -1), "arm.L": (-0.1, 0.5, -0.9), "fore.L": (0.4, -0.5, -0.6), "splay": 50, "thigh": (0.0, 0.16, -1)}, extra=(brim(0.135, 0.12, 0.08), stick("R")), wear=SUIT, weight=-0.5, age=0.1),
    spec("krleza", "node/2781375783", 2.5, ((0.30, 1.0, 1.35, GRANITE),), pose=STAND | {"arm": (-0.2, 0.30, -1), "fore": (-0.4, -0.7, -0.7), "head": (18, 6, 0)}, extra=(cape(0.62, 0.42, folds=0.05, round_=1.0), robe(1.35, 0.52, 0.40, 0.33, 0.02, 0.27)), wear=LONG, weight=1.0, age=1.0, hair="hair_short03"),
    spec("elegija", "Elegija", 1.8, ((0.06, 3.9, 0, GRANITE), (0.18, 2.1, 0, GRANITE)), at=((-0.15, 0.95, -150),), pose=STAND | {"back": (0, 22, 0), "arm": (0.75, 0.15, 0.2), "fore": (-0.35, -0.5, 0.75), "head": (0, 38, 0)}, extra=("well",), sex="female", wear=None, hair="hair_rehmanpolanski_hair_bun_brown", weight=-0.2),
    spec("pan", "Frulaš Pan", 1.35, ((0.28, 0.7, 0.7, GRANITE),), pose={"back": (0, 26, 0), "arm": (0.75, 0.3, -0.35), "fore": (0.35, -0.8, 0.75), "thigh.L": (0.8, 0.2, -0.75), "shin.L": (-0.65, 0, -0.9), "thigh.R": (0.35, 0.1, -1), "shin.R": (-0.55, 0, -1), "head": (0, 14, 0)}, extra=(flute,), wear=None, hair="hair_afro01", weight=-0.5),
    spec("kotruljevic", "Benedikt Kotrulj", 2.0, ((0.16, 0.7, 0.9, STONE),), pose=CLASP | {"fore": (0.9, -0.55, 0.0)}, extra=(brim(0.135, 0.06, 0.08), beard(0.08), tablet, robe(0.98, 0.55, 0.26, 0.22, 0.05, 0.20)), wear="shirt", hair="hair_bob02", weight=0.2),
    spec("starcevic", "node/2779649996", 2.6, ((0.30, 1.5, 1.7, MARBLE), (0.95, 1.05, 1.25, MARBLE), (0.22, 0.95, 1.05, STONE)), pose=STAND | {"arm.L": (0.2, 0.35, -1), "fore.L": (0.75, -0.2, 0.85), "arm.R": (0.2, 0.35, -1), "fore.R": (0.8, -0.7, 0.4)}, extra=(beard(0.09, 0.062), cape(0.30, 0.36, folds=0.05, round_=0.6)), wear=COAT, weight=0.35, age=0.8, hair="hair_short03"),
    spec("marulic", "node/419216716", 2.7, ((0.16, 3.2, 3.2, MARBLE), (0.30, 1.9, 1.9, MARBLE)), pose=SIT | {"arm": (0.42, 0.25, -0.85), "fore": (1, -0.5, 0.3), "back": (0, 14, 0), "head": (0, 24, 0), "thigh": (1, 0.22, 0.12)}, extra=(robe(seated=True, wide=0.40, folds=0.05), collar(0.16, 0.26), book, cowl, "stool"), **CLERIC),
    spec("martic", "Grga Marti", 1.9, ((0.10, 3.4, 2.6, STONE), (0.72, 1.3, 1.9, BLACK)), pose=SIT | {"arm": (0.2, 0.32, -0.95), "fore": (1, -0.15, 0.0)}, extra=(robe(seated=True, wide=0.32, folds=0.03), collar(0.14, 0.2), beard(0.05), brim(0.10, 0.06, 0.08), "throne"), kind=GRANITE, **FRIAR),
    spec("ranjenik", "Nošenje ranjenika", 2.0, ((1.5, 1.2, 1.2, GRANITE), (0.35, 1.05, 1.0, STONE)), at=((0.0, 0.30, 20), (0.0, -0.30, -14)), pose=STAND | {"back": (0, 14, 0), "arm": (0.2, -0.3, -0.7), "fore": (0.4, -0.8, 0.2), "thigh.L": (0.3, 0.08, -1), "thigh.R": (-0.3, 0.08, -1), "head": (0, 25, 0)}, wear="shirt", tris=5200),
    spec("bulic", "Don Frane Buli", 2.6, ((0.16, 3.6, 3.6, BLACK), (0.10, 2.7, 2.7, BLACK), (2.0, 1.35, 1.35, BLACK), (0.14, 1.1, 1.1, STONE)), pose=READ, extra=(robe(1.42, 0.02, 0.27, 0.24, 0.045, 0.21), collar(0.13, 0.13), book, beard(0.02, 0.04)), **CLERIC),
    spec("nazor", "Vladimir Nazor", 2.5, ((0.06, 1.4, 0.9, GRANITE),), pose=STAND | {"back": (0, 5, 0), "thigh.L": (0.36, 0.05, -1), "shin.L": (0.02, 0, -1), "thigh.R": (-0.25, 0.05, -1), "shin.R": (-0.42, 0, -1)}, extra=(cape(0.55, 0.36, folds=0.06, round_=1.0), brim(0.14, 0.12, 0.07)), wear=LONG, weight=-0.4, age=0.9),
    spec("drazen", "Dražen Petrović 1964", 2.9, ((2.2, 1.5, 1.5, STONE),), pose={"arm.L": (0.35, 0.1, 1), "fore.L": (0.3, -0.2, 1), "arm.R": (0.2, 0.1, 1), "fore.R": (0.15, -0.12, 1), "thigh.L": (0.75, 0.08, -0.65), "shin.L": (-0.7, 0, -0.7), "thigh.R": (0.05, 0.05, -1), "shin.R": (-0.12, 0, -1), "head": (0, -28, 0), "hang": 1}, extra=(ball,), wear="shirt", muscle=0.6, weight=-0.3),
    spec("vesna", "Vesna", 2.6, ((0.35, 1.4, 3.0, MARBLE),), at=((0.0, -0.85, 90),), pose={"hips": (0, -78, 0), "back": (0, 34, 10), "arm.L": (-0.55, 0.45, 0.35), "fore.L": (0.7, -0.6, 0.2), "arm.R": (-0.2, 0.55, -0.8), "fore.R": (1, 0.1, -0.05), "thigh.L": (1, 0.0, 0.42), "shin.L": (0.72, 0, -0.75), "thigh.R": (1, 0.1, 0.05), "shin.R": (0.95, -0.1, -0.1), "head": (0, 30, 0), "hang": 1}, kind=MARBLE, sex="female", wear=None, hair="hair_rehmanpolanski_hair_bun_brown", weight=0.3),
    spec("kosarkasi", "Košarkaši", 2.4, ((1.0, 0.95, 0.95, GRANITE),), at=((0.0, 0.0, 0, 0.45), (0.10, 0.30, 35), (-0.10, -0.30, -40)), pose=STAND | {"arm.L": (0.2, 0.25, 1), "fore.L": (0.15, 0.1, 1), "arm.R": (0.2, 0.8, 0.45), "fore.R": (0.3, 0.8, 0.6), "head": (0, -22, 0)}, wear=None, weight=-0.7, muscle=0.6, tris=5600),
    spec("kupacica", "Kupačica", 1.7, ((0.18, 3.0, 0, GRANITE), (1.15, 0.85, 0.85, MARBLE)), pose={"back": (0, 30, 12), "arm.L": (0.5, 0.2, 0.7), "fore.L": (-0.4, -0.7, 0.4), "arm.R": (0.5, 0.1, -0.7), "fore.R": (0.3, -0.7, -0.3), "thigh": (0.85, 0.12, -0.35), "shin": (-0.75, 0, -0.65), "head": (0, 30, 0)}, kind=MARBLE, sex="female", wear=None, weight=0.2),
    spec("bucar", "Dr. Franjo Bučar", 2.0, ((0.62, 1.0, 1.35, GRANITE),), pose=STAND | {"arm.R": (-0.1, 0.65, -0.8), "fore.R": (0.35, -0.75, -0.35)}, extra=(brim(0.165, 0.11, 0.075), cape(0.72, 0.34, folds=0.05)), wear=SUIT, age=0.6),
    spec("majcina", "Majčina igra", 2.1, ((0.62, 1.35, 0, GRANITE),), pose=SIT | {"arm": (0.75, 0.15, -0.6), "fore": (1, -0.25, 0.25), "head": (0, 26, 0), "back": (0, 10, 0)}, extra=(child, "stool", cowl), sex="female", wear=None, weight=0.3, hair=None),
    spec("holjevac", "Većeslav Holjevac", 3.0, ((0.45, 3.2, 5.0, GRANITE),), pose=STAND | {"arm": (0.02, 0.18, -1), "fore": (0.12, 0.02, -1)}, extra=(robe(1.2, 0.10, 0.27, 0.21, 0.01, 0.22), "frame"), wear=LONG, weight=0.2, age=0.6),
    spec("lav", "Spomenik srpanjskim", 0, ((0.35, 1.7, 3.1, BLACK), (1.75, 1.15, 2.5, BLACK), (0.22, 1.5, 2.9, BLACK)), extra=("lion",)),
    spec("srebro", "Igra srebra", 2.2, ((0.45, 1.3, 1.3, GRANITE),), pose={"arm": (0.42, 0.12, 1), "fore": (0.3, -0.15, 1), "thigh": (1, 0.15, 0.15), "shin": (-0.45, 0, -0.9), "head": (0, -28, 0), "back": (0, -6, 0)}, extra=(child, "stool"), sex="female", wear=None, weight=0.6),
    spec("pieta", "Spomenik palim hrvatskim", 2.6, ((0.35, 3.4, 3.4, GRANITE), (1.6, 2.1, 2.2, GRANITE), (0.25, 1.9, 2.0, STONE)), at=((-0.10, 0.25, 6), (0.32, -0.45, 95, -0.02, "fallen")), pose=SIT | {"back": (0, 24, 0), "head": (0, 30, 0), "arm": (0.6, 0.15, -0.6), "fore": (0.75, -0.6, -0.1)}, extra=(cowl, robe(seated=True, wide=0.36), "stool"), sex="female", wear="blouse", hair=None, weight=0.4, tris=5200),
    spec("pijade", "Moša Pijade", 2.1, ((0.10, 1.5, 1.5, GRANITE),), pose=SIT | {"back": (0, 34, 0), "thigh": (1, 0.08, 0.22), "shin": (-0.12, 0, -1), "arm": (0.45, 0.25, -0.8), "fore": (0.8, -0.65, 0.05), "head": (0, 34, 0)}, extra=(book, beard(0.02, 0.04), "stool"), wear="shirt", age=0.9, weight=0.3, hair="hair_short03"),
    spec("disk", "Bacač diska", 3.0, ((0.60, 1.05, 1.05, MARBLE),), pose=STAND | {"arm.R": (-0.05, 0.26, -1), "fore.R": (0.10, 0.02, -1)}, extra=("disc",), wear=None, muscle=0.7, weight=-0.3),
    spec("trkac", "Trkač", 1.9, pose=RUN, extra=("stump",), wear=None, muscle=0.4, weight=-0.4, hair=None),
    spec("balerina", "Balerina", 1.6, ((0.55, 0.65, 0.65, GRANITE),), pose={"back": (0, 40, 0), "arm": (-0.25, 0.9, 0.05), "fore": (-0.2, 0.75, -0.45), "thigh.L": (0.9, 0.1, -0.35), "shin.L": (-0.7, 0, -0.7), "thigh.R": (0.75, 0.25, 0.05), "shin.R": (0.0, -0.7, -0.6), "head": (0, 10, 0)}, sex="female", wear=None, hair="hair_rehmanpolanski_hair_bun_brown", weight=-0.4),
    spec("koncar", "Rade Kon", 2.7, ((0.35, 1.7, 1.7, GRANITE), (0.16, 0.95, 0.95, STONE)), pose=STAND | {"arm.L": (0.35, 0.75, -0.1), "fore.L": (0.5, 0.5, 0.45), "arm.R": (-0.15, 0.4, -1), "fore.R": (0.1, 0.1, -1)}, wear="work", muscle=0.6),
    spec("egipcani", "Egip", 1.9, ((0.10, 1.4, 0.8, MARBLE),), pose=SIT | {"arm": (0.15, 0.12, -1), "fore": (1, -0.06, -0.08), "back": (0, 0, 0), "thigh": (1, 0.05, 0.0)}, extra=(cowl, "throne"), kind=MARBLE, wear=None, hair=None, muscle=0.5),
    spec("leopold", "Sv. Leopold", 1.75, ((0.22, 0.85, 0.85, BLACK),), pose=BLESS, extra=(robe(1.42, 0.02, 0.26, 0.24, 0.05, 0.21), collar(0.12, 0.12), beard(0.12, 0.06)), **(FRIAR | dict(age=1.0))),
    spec("stepinac-mitra", "node/324634121", 2.3, ((0.45, 1.6, 1.6, GRANITE),), pose=CLASP, extra=(mitre, cape(0.05, 0.36, folds=0.02, round_=1.0), robe(1.42, 0.02, 0.31, 0.27, 0.01, 0.24)), **CLERIC),
    spec("stepinac", "Kardinal Alojzije Stepinac", 2.1, ((0.95, 0.95, 0.95, MARBLE), (0.10, 0.75, 0.75, STONE)), pose=BLESS, extra=(robe(1.42, 0.02, 0.27, 0.25, 0.045, 0.20), collar(0.14, 0.15), cross), **CLERIC),
    spec("ribar", "Ribar s zmijom", 1.75, ((0.35, 2.9, 0, MARBLE), (0.95, 1.05, 1.05, MARBLE)), pose=SIT | {"back": (0, 26, 0), "arm": (0.8, 0.12, -0.45), "fore": (0.9, -0.35, 0.15), "thigh": (1, 0.3, 0.1), "shin": (-0.35, -0.1, -0.9), "head": (0, 12, 0)}, extra=("rock", "pool"), wear=None, muscle=0.8, hair=None),
    spec("zivota", "Zdenac života", 1.75, ((0.16, 10.0, 0, MARBLE), (0.24, 2.75, 0, MARBLE)), at=tuple((0.86 * math.cos(math.tau * i / 9), 0.86 * math.sin(math.tau * i / 9), 360 * i / 9 + 180 + 24 * math.sin(2.7 * i)) for i in range(9)), pose=KNEES, extra=("rim", "ring"), wear=None, muscle=0.4, weight=-0.2, tris=13000),
    spec("tudman", "Franjo Tuđman", 4.2, ((0.45, 4.5, 4.5, MARBLE), (0.45, 2.2, 2.2, MARBLE)), pose=STAND | {"fore.L": (0.8, -0.45, -0.2)}, wear=COAT, age=0.8),
    # and for everybody else
    spec("man", "*man", 2.1, ((0.18, 1.35, 1.35, GRANITE), (1.0, 0.85, 0.85, GRANITE), (0.08, 0.95, 0.95, GRANITE)), pose=STAND | {"fore.L": (0.7, -0.6, 0.0)}, wear=COAT, age=0.6, tris=2600),
    spec("woman", "*woman", 1.95, ((0.18, 1.2, 1.2, GRANITE), (0.8, 0.75, 0.75, GRANITE)), pose=CLASP, extra=(robe(1.05, 0.02, 0.27, 0.24, 0.05, 0.15),), sex="female", wear="blouse", hair="hair_rehmanpolanski_hair_bun_brown", tris=2600),
    spec("saint", "*saint", 2.0, ((0.18, 1.2, 1.2, GRANITE), (0.95, 0.75, 0.75, GRANITE)), pose=BLESS, extra=(robe(1.42, 0.02, 0.27, 0.24, 0.055, 0.21), collar(0.13, 0.13), beard(0.06)), tris=2600, **FRIAR),
    spec("sitting", "*seated", 2.0, ((0.18, 1.5, 1.2, GRANITE), (0.55, 1.2, 0.95, GRANITE)), pose=SIT, extra=("stool",), wear=SUIT, age=0.6, tris=2600),
    spec("bust-man", ["*bust", "way/753684605"], 2.5, ((0.12, 0.85, 0.85, GRANITE), (1.28, 0.50, 0.50, GRANITE), (0.06, 0.58, 0.58, GRANITE)), extra=("bust",), wear=SUIT, age=0.6, tris=1500),
    spec("bust-beard", ["*bust:beard", "way/779172393"], 2.5, ((0.12, 0.85, 0.85, GRANITE), (1.28, 0.50, 0.50, GRANITE), (0.06, 0.58, 0.58, GRANITE)), extra=(beard(0.07), "bust"), wear=SUIT, age=0.9, tris=1500),
    spec("bust-woman", "*bust:woman", 2.4, ((0.12, 0.85, 0.85, GRANITE), (1.28, 0.50, 0.50, GRANITE), (0.06, 0.58, 0.58, GRANITE)), extra=("bust",), sex="female", wear="blouse", hair="hair_bob02", age=0.5, tris=1500),
]


# ---------- casting
def cast(objects, voxel, tris):
    """One skin of everything; what the skin shuts in goes, then as few triangles as it needs."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    modify(o, "REMESH", mode="VOXEL", voxel_size=voxel)
    modify(o, "SMOOTH", factor=0.5, iterations=1)
    me = o.data
    v = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", v)
    v = v.reshape(-1, 3).astype(float)
    me.calc_loop_triangles()
    t = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get("vertices", t)
    t = t.reshape(-1, 3)
    lab = np.arange(len(v))                               # which corners hang together
    while True:
        low = lab[t].min(1)
        new = lab.copy()
        for c in range(3):
            np.minimum.at(new, t[:, c], low)
        new = new[new]
        if (new == lab).all():
            break
        lab = new
    vol = np.bincount(lab[t[:, 0]], np.einsum("ij,ij->i", v[t[:, 0]], np.cross(v[t[:, 1]], v[t[:, 2]])) / 6)
    keep = vol[lab[t[:, 0]]] > 2e-5                       # a hollow counts below nothing, a crumb next to nothing
    m = Mesh()
    used = np.unique(t[keep])
    back = np.full(len(v), -1)
    back[used] = np.arange(len(used))
    m.add(v[used].tolist(), back[t[keep]].tolist())
    bpy.data.objects.remove(o)
    o = from_mesh(m, "figure")
    if len(m.f) > tris:
        modify(o, "DECIMATE", ratio=tris / len(m.f))
    return o


def tiers(plinth):
    out, z = [], -0.35                                    # the first one goes into the ground, for a slope
    for i, (h, a, b, kind) in enumerate(plinth):
        m, top = Mesh(), max(z, 0) + h
        e = min(0.03, h * 0.2)
        rows = ((z, a, b), (top - e, a, b), (top, a - 2 * e, b - 2 * e if b else 0))
        if b:
            m.grid([[(sx * p / 2, sy * q / 2, y) for sx, sy in ((1, -1), (1, 1), (-1, 1), (-1, -1))] for y, p, q in rows])
        else:
            m.grid([[(p / 2 * math.cos(c), p / 2 * math.sin(c), y) for c in (math.tau * k / 32 for k in range(32))] for y, p, _ in rows])
        out.append((m, kind))
        z = top
    return out, max(z, 0)


def lathe(m, rings, n=32, at=(0, 0)):
    m.grid([[(at[0] + r * math.cos(a), at[1] + r * math.sin(a), z) for a in (math.tau * k / n for k in range(n))] for z, r in rings])


def furniture(what, z, bodies, spec_, more, bronze):
    """What is not worn: seats go into the bronze, walls and pools beside it (their own kinds)."""
    b, f = bodies[0]
    hip = f((b.j("thigh.L") + b.j("thigh.R")) / 2)
    foot = f((b.j("foot.L") + b.j("foot.R")) / 2)
    s = spec_["tall"] / 1.8
    m = Mesh()
    if what == "stool" or what == "throne" or what == "rock":
        top = hip[2] - 0.075 * s
        w = (0.27 if what == "stool" else 0.33) * s
        if what == "rock":
            limb(m, [(hip[0], hip[1], z, w * 1.35, w * 1.35), (hip[0], hip[1], (z + top) / 2, w * 1.15, w * 1.1), (hip[0], hip[1], top - 0.04, w * 0.85, w * 0.8)], 4, 20, ripple=lambda q, t: 0.10 * math.sin(3 * q + 4 * t) + 0.05 * math.sin(7 * q))
        else:
            box(m, (hip[0] - 0.02 * s, hip[1], (z - 0.02 + top) / 2), (w * 1.5, w * 1.9, top - z + 0.02))
        if what == "throne" and spec_["name"] != "martic":
            box(m, (hip[0] - 0.25 * s, hip[1], (z + top + 0.45 * s) / 2), (0.08 * s, w * 1.9, top - z + 0.45 * s))
        bronze.append(m)
    elif what == "bench":
        # a rough slab on one wedge of a leg, a crooked post at his back for the arm to lie on, all of one cast
        z0 = hip[2] - 0.10
        limb(m, [(hip[0] + 0.24, 0, z0 - 0.02, 0.17, 0.035), (hip[0] - 0.10, 0, z0 - 0.05, 0.21, 0.055), (hip[0] - 0.45, 0.02, z0 - 0.10, 0.23, 0.055), (hip[0] - 0.62, 0.04, z0 - 0.12, 0.17, 0.035)], 5, 14)
        limb(m, [(hip[0] - 0.36, 0, -0.10, 0.13, 0.17), (hip[0] - 0.28, 0, z0 * 0.5, 0.12, 0.15), (hip[0] - 0.14, 0, z0 - 0.05, 0.16, 0.24)], 5, 12)
        limb(m, [(hip[0] - 0.46, 0.16, z0 - 0.08, 0.035, 0.035), (hip[0] - 0.50, 0.17, z0 + 0.30, 0.028, 0.030), (hip[0] - 0.60, 0.20, z0 + 0.72, 0.022, 0.024)], 5, 10)
        lamp = Mesh()
        lathe(lamp, [(-0.1, 0.15), (0.55, 0.15), (0.60, 0.11), (0.95, 0.085), (1.00, 0.11), (1.05, 0.075), (1.9, 0.060), (1.95, 0.085), (2.0, 0.055), (3.3, 0.045), (3.35, 0.09), (3.40, 0.05)], 12)
        lathe(lamp, [(3.40, 0.10), (3.78, 0.17), (3.80, 0.20), (3.92, 0.10), (4.02, 0.02)], 6)
        lamp.v = [(x - 1.15, y + 0.85, z) for x, y, z in lamp.v]
        more.append((lamp, BLACK))
        limb(m, [(hip[0] - 0.34, 0.15, z0 + 0.46, 0.05, 0.022), (hip[0] - 0.66, 0.22, z0 + 0.40, 0.07, 0.028)], 4, 10)
        bronze.append(m)
    elif what == "pillar":
        lathe(m, [(-0.3, 0.42), (2.35, 0.42), (2.36, 0.50), (2.44, 0.50), (2.62, 0.34), (2.72, 0.05)], 24, (-0.58, 0.32))
        more.append((m, STONE))
    elif what == "fence":
        for a, c in (((1.75, -1.75), (1.75, 1.75)), ((1.75, 1.75), (-1.75, 1.75)), ((-1.75, 1.75), (-1.75, -1.75)), ((-1.75, -1.75), (1.75, -1.75))):
            for h in (0.35, 1.0):
                box(m, ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, h), (abs(a[0] - c[0]) + 0.03, abs(a[1] - c[1]) + 0.03, 0.035))
            for t in np.linspace(0, 1, 17)[:-1]:
                box(m, (a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, 0.55), (0.022, 0.022, 1.2))
        more.append((m, IRON))
        posts = Mesh()
        for x in (1.75, -1.75):
            for y in (1.75, -1.75):
                box(posts, (x, y, 0.45), (0.34, 0.34, 1.6))
        more.append((posts, MARBLE))
    elif what == "wall":
        box(m, (-0.75, 0, 1.55), (0.45, 7.6, 3.7))
        more.append((m, MARBLE))
    elif what == "well":
        lathe(m, [(0.2, 0.62), (0.9, 0.66), (0.98, 0.72), (1.04, 0.70), (1.03, 0.50), (0.90, 0.46), (0.90, 0.02)], 20)
        more.append((m, STONE))
    elif what == "frame":
        for y in (-1.45, 1.45):
            box(m, (-0.35, y, z + 2.2), (0.18, 0.18, 4.4))
        box(m, (-0.35, 0, z + 4.4), (0.18, 3.08, 0.18))
        more.append((m, BLACK))
    elif what == "disc":
        h = f(b.tip("R"))
        limb(m, [(h[0] - 0.05, h[1] - 0.03, h[2] - 0.02, 0.17, 0.17), (h[0] - 0.05, h[1] + 0.01, h[2] - 0.02, 0.17, 0.17)], 2, 20, side=(1, 0, 0))
        bronze.append(m)
    elif what == "stump":
        limb(m, [(foot[0] * 0 + f(b.j("foot.L"))[0], f(b.j("foot.L"))[1], -0.2, 0.13, 0.13), (f(b.j("shin.L"))[0], f(b.j("shin.L"))[1], f(b.j("shin.L"))[2] - 0.05, 0.075, 0.075)], 4, 14)
        bronze.append(m)
    elif what == "pool":
        w = Mesh()
        lathe(m, [(0.30, 1.42), (0.62, 1.45), (0.66, 1.40), (0.64, 1.20), (0.36, 1.16)], 40)
        lathe(w, [(0.50, 1.22), (0.52, 1.21)], 40)
        more.extend([(m, MARBLE), (w, WATER)])
    elif what == "ring":
        # The stone round about: a low wall in two bows with seats on the inside, open to the street and to the theatre; barberry behind it.
        bow = lambda o, mid, r0, r1, z0, z1, half, n=26: o.grid([[(r * math.cos(a), r * math.sin(a), y) for r, y in ((r0, z0), (r1, z0), (r1, z1), (r0, z1))]  # noqa: E731
                                                                 for a in (mid + half * (2 * i / n - 1) for i in range(n + 1))])
        hedge = Mesh()
        for mid in (math.pi / 2, -math.pi / 2):
            bow(m, mid, 5.0, 5.35, -0.3, 0.95, 1.12)
            bow(m, mid, 4.45, 5.02, -0.3, 0.45, 1.12)
            bow(m, mid, 3.95, 4.47, -0.3, 0.20, 1.12)
            bow(hedge, mid, 8.6, 11.2, -0.2, 0.55, 0.98)
        more += [(m, MARBLE), (hedge, HEDGE)]
    elif what == "rim":
        w = Mesh()
        lathe(m, [(z - 0.02, 0.62), (z + 0.80, 0.60), (z + 0.92, 0.66), (z + 1.00, 0.64), (z + 0.98, 0.50), (z + 0.80, 0.46)], 32)
        lathe(w, [(z + 0.84, 0.49), (z + 0.86, 0.48)], 32)
        bronze.append(m)
        more.append((w, WATER))


def lion(z):
    """Asleep along the top, its head on its paws."""
    m, s = Mesh(), 1.0
    limb(m, [(0, -0.95, z + 0.26, 0.20, 0.22), (0, -0.60, z + 0.34, 0.27, 0.31), (0, -0.10, z + 0.32, 0.25, 0.28), (0, 0.35, z + 0.37, 0.27, 0.33), (0, 0.62, z + 0.42, 0.22, 0.28)], 6, 20, side=(1, 0, 0))
    limb(m, [(0.05, 0.45, z + 0.50, 0.26, 0.24), (0.06, 0.66, z + 0.50, 0.33, 0.32), (0.08, 0.86, z + 0.45, 0.25, 0.26)], 5, 26, side=(1, 0, 0), ripple=lambda q, t: 0.09 * math.sin(9 * q + 5 * t))
    limb(m, [(0.09, 0.84, z + 0.44, 0.19, 0.19), (0.10, 1.00, z + 0.38, 0.14, 0.14), (0.10, 1.12, z + 0.31, 0.09, 0.09)], 5, 16, side=(1, 0, 0))
    for x in (0.24, -0.22):
        limb(m, [(x, 0.40, z + 0.22, 0.13, 0.15), (x * 1.1, 0.80, z + 0.10, 0.09, 0.09), (x * 0.8, 1.18, z + 0.08, 0.10, 0.07)], 5, 12, side=(1, 0, 0))
        limb(m, [(x * 1.1, -0.70, z + 0.26, 0.14, 0.22), (x * 1.5, -0.40, z + 0.13, 0.10, 0.12), (x * 1.5, -0.12, z + 0.07, 0.08, 0.06)], 5, 12, side=(1, 0, 0))
    limb(m, [(0.05, -1.08, z + 0.20, 0.04, 0.04), (0.28, -1.15, z + 0.06, 0.035, 0.035), (0.42, -0.85, z + 0.05, 0.035, 0.035), (0.42, -0.62, z + 0.06, 0.06, 0.05)], 5, 10, side=(1, 0, 0))
    return m, s


FALLEN = {"hips": (0, -70, 0), "back": (0, 26, 0), "arm": (-0.2, 0.55, -0.8), "fore": (0.1, 0.2, -1), "thigh": (1, 0.1, 0.05), "shin": (0.75, 0, -0.7), "head": (0, -30, 0), "hang": 1}


def horseman(d, w, name):
    """St George twice: Kompatscher's by the Stone Gate, the fight over, sits with folded hands on a horse that hangs its head, the
    lance before him, the dragon in pale stone at his feet; Fernkorn's by the theatre rides the beast down."""
    calm = name == "juraj"
    animal, man, staff, beast, rock = (Mesh() for _ in range(5))
    trg.horse(animal, not calm)
    k, top = (1.40, 1.15) if calm else (1.55, 1.55)
    place = Matrix.Translation((0, 0, top)) @ Matrix.Rotation(math.radians(0 if calm else -24), 4, "Y") @ Matrix.Scale(k, 4)
    objects = [from_mesh(animal, "horse")]
    if calm:
        b = Body(d, w, dict(wear="work", hair=None, muscle=0.5), {"thigh": (0.50, 0.62, -0.62), "shin": (0.02, 0.02, -1), "arm": (0.30, 0.26, -1), "fore": (0.85, -0.62, 0.22), "back": (0, 6, 0), "head": (0, 20, 0), "splay": 6})
        worn = Mesh()
        cowl(b, worn)
        hip = b.J[0]
        up = lambda p: tuple((np.asarray(p) - hip) * 1.12 + [-0.04, 0, 1.63])  # noqa: E731
        for m, sheet in [*b.meshes(), (worn, False)]:
            m.v = [up(p) for p in m.v]
            o = from_mesh(m, "man")
            if sheet:
                modify(o, "SOLIDIFY", thickness=0.024, offset=-0.6)
            objects.append(o)
        hand = up((b.tip("L") + b.tip("R")) / 2)
        limb(staff, [(hand[0] - 0.35, -0.20, hand[2] - 0.35, 0.020, 0.020), (hand[0], -0.03, hand[2] + 0.03, 0.022, 0.022), (hand[0] + 1.05, 0.42, hand[2] + 1.05, 0.024, 0.024)], 3, 8)
        limb(staff, [(-0.12, 0.42, 1.95, 0.030, 0.022), (-0.30, 0.52, 1.30, 0.028, 0.014), (-0.44, 0.56, 0.75, 0.012, 0.008)], 4, 8)        # the sword at his side
        tube(rock, [(0, 0, -0.3, 1.75, 2.70), (0, 0, 0.62, 1.75, 2.70)], 2, 8)                                                      # the clad base, eight-sided
        slab = Mesh()
        tube(slab, [(0, 0, 0.60, 0.95, 1.95), (0, 0, 0.85, 0.92, 1.95), (0, 0, top, 0.80, 1.80)], 4, 26, ripple=lambda q, t: 0.05 * math.sin(3 * q + 3 * t) + 0.035 * math.sin(9 * q + 2 * t))
        limb(beast, [(-1.7, 1.15, 0.70, 0.09, 0.09), (-1.1, 1.22, 0.86, 0.26, 0.20), (-0.2, 1.25, 0.96, 0.38, 0.30), (0.7, 1.22, 0.92, 0.34, 0.27), (1.3, 1.15, 0.86, 0.29, 0.22), (1.75, 1.05, 0.80, 0.22, 0.16), (2.15, 0.95, 0.72, 0.07, 0.06)], 7, 20, ripple=lambda q, t: 0.03 * math.sin(4 * q + 9 * t))
        limb(beast, [(0.9, 1.45, 0.72, 0.12, 0.06), (0.4, 1.62, 0.68, 0.16, 0.06), (0.0, 1.66, 0.66, 0.04, 0.03)], 4, 10)            # a fin
        limb(beast, [(0.2, 1.24, 1.24, 0.06, 0.10), (-0.6, 1.22, 1.20, 0.04, 0.12), (-1.2, 1.18, 1.02, 0.02, 0.05)], 4, 10)      # and the one along its back
        parts = [(rock, MARBLE), (cast([from_mesh(slab, "slab")], 0.04, 900), MARBLE), (cast([from_mesh(beast, "beast")], 0.03, 1500), PINK)]
    else:
        trg.rider(man)
        objects.append(from_mesh(man, "man"))
        limb(staff, [(1.30, -0.35, 0.75, 0.016, 0.016), (-0.05, -0.45, 2.75, 0.018, 0.018)], 2, 8)
        tube(rock, [(0, 0, -0.3, 1.25, 2.15), (0, 0, top * 0.5, 1.15, 2.05), (0, 0, top - 0.10, 1.02, 1.90), (0, 0, top, 0.90, 1.75)], 4, 28, ripple=lambda q, t: 0.05 * math.sin(3 * q + 3 * t) + 0.03 * math.sin(8 * q))
        limb(beast, [(-1.6, 0.55, top + 0.08, 0.10, 0.08), (-0.9, 0.80, top + 0.14, 0.22, 0.18), (0.0, 0.85, top + 0.18, 0.32, 0.25), (0.9, 0.70, top + 0.16, 0.28, 0.23), (1.5, 0.40, top + 0.14, 0.17, 0.16), (1.8, 0.0, top + 0.16, 0.20, 0.17), (1.9, -0.3, top + 0.12, 0.09, 0.08)], 6, 16,
             ripple=lambda q, t: 0.05 * math.sin(5 * q + 26 * t))
        parts = [(rock, GRANITE), (cast([from_mesh(beast, "beast")], 0.03, 1200), BRONZE)]
    objects.append(from_mesh(staff, "staff"))
    for o in objects:
        o.data.transform(place)
    return [(cast(objects, 0.024 if not calm else 0.020, 7500), BRONZE), *parts]


def make(d, w, q):
    plinth, z = tiers(q["plinth"])
    parts, bronze, bodies = list(plinth), [], []
    s = q["tall"] / 1.8
    look = {k: v for k, v in q["look"].items() if k != "poses"}
    solid = [e for e in q["extra"] if callable(e)]
    for i, spot in enumerate(q["at"] or ((0, 0, 0),) if q["tall"] else ()):
        x, y, yaw, *up = spot
        pose = dict(q["pose"])
        mine = look
        if len(up) > 1:
            pose, mine = dict(FALLEN), dict(wear=None, muscle=0.4, weight=-0.3)
        elif q["name"] == "talaca":                       # each of them stands his own way
            pose |= [{}, {"arm.L": (0.2, 0.3, -1), "fore.L": (0.5, -0.4, -0.7)}, {"back": (0, 16, 0)}, {"arm.L": (0.2, 0.9, 0.5), "fore.L": (0.2, 0.8, 0.8)}, {"back": (0, 34, 0), "thigh": (0.6, 0.1, -0.8), "shin": (-0.6, 0, -0.8)}, {"back": (0, 48, 0), "thigh": (0.8, 0.1, -0.5), "shin": (-0.7, 0, -0.7)}][i]
        elif q["name"] == "zivota":
            pose = dict([KNEES, CROUCH, KNEES | {"head": (30, 34, 8), "arm.L": (0.9, 0.5, 0.05)}][i % 3])
        elif len(q["at"]) > 1:
            for key in ("arm.L", "arm.R", "arm"):
                if key in pose:
                    a = pose[key]
                    pose[key] = (a[0] + 0.25 * math.sin(3 * i + 1), a[1] + 0.2 * math.sin(5 * i), a[2] + 0.2 * math.cos(4 * i))
        b = Body(d, w, mine, pose)
        meshes = b.meshes()
        low = min(p[2] for m, _ in meshes for p in m.v)
        a = math.radians(yaw)
        turned = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
        mid = np.array([(b.j("foot.L") + b.j("foot.R"))[0] / 2 * (0 if q["pose"].get("thigh", (0,))[0] > 0.7 or "hips" in pose else 1), 0, low])
        lift = z + (up[0] if up else 0)
        f = lambda p, t=turned, c=mid, o=(x, y, lift): t @ (np.asarray(p) - c) * s + o  # noqa: E731
        worn = Mesh()
        for e in solid if len(up) < 2 else ():
            e(b, worn)
        if worn.v:
            meshes.append((worn, False))
        for m, sheet in meshes:
            m.v = [tuple(f(p)) for p in m.v]
            o = from_mesh(m, "part")
            if sheet:
                modify(o, "SOLIDIFY", thickness=0.022 * s, offset=-0.6)
            bronze.append(o)
        bodies.append((b, f))
    more, seats = [], []
    for e in q["extra"]:
        if e == "lion":
            parts.append((cast([from_mesh(lion(z)[0], "lion")], 0.022, 3600), GILT))
        elif isinstance(e, str) and e != "bust":
            furniture(e, z, bodies, q, more, seats)
    if bronze:
        bronze += [from_mesh(m, "seat") for m in seats]
        voxel = VOXEL * s * (1.25 if len(bodies) > 2 else 1)
        o = cast(bronze, voxel, 10 ** 9 if "bust" in q["extra"] else q["tris"])
        if "bust" in q["extra"]:                          # head and shoulders only, let down on the pillar
            b, f = bodies[0]
            cut = f((b.j("arm.L") + b.j("arm.R")) / 2)[2] - 0.17 * s
            wide = 0.20 * s
            import bmesh
            bm = bmesh.new()
            bm.from_mesh(o.data)
            for co, no in (((0, 0, cut), (0, 0, -1)), ((0, wide, 0), (0, 1, 0.25)), ((0, -wide, 0), (0, -1, 0.25))):
                g = bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=co if no[2] == -1 else (0, co[1], cut), plane_no=no, clear_outer=True)
                bmesh.ops.contextual_create(bm, geom=[e for e in g["geom_cut"] if isinstance(e, bmesh.types.BMEdge)])
            bm.to_mesh(o.data)
            bm.free()
            o.data.transform(Matrix.Translation((0, 0, z - cut)))
            modify(o, "DECIMATE", ratio=min(1, q["tris"] / max(1, len(o.data.polygons) * 1.6)))
        parts.append((o, q["kind"]))
    return parts + more


def pour(parts):
    return assemble(parts, {BRONZE: 50, SILVER: 50, GILT: 50, MARBLE: 42, GRANITE: 32, STONE: 32, BLACK: 30, HEDGE: 40, WATER: 30, IRON: 40}, reach=2.5, samples=40, turned={BRONZE, SILVER, GILT, WATER})


def things():
    """The two everybody meets in Bogoviceva and by the Flower Square that are no figures at all."""
    sun = Mesh()
    lathe(sun, [(1.0 + 1.0 * math.sin(a), max(0.01, 1.0 * math.cos(a))) for a in np.linspace(-math.pi / 2, math.pi / 2, 17)], 32)
    red = Mesh()
    limb(red, [(0, 0, -0.3, 0.11, 0.11), (0, 0.10, 1.2, 0.11, 0.11), (0, -0.08, 2.6, 0.11, 0.11), (0, 0.12, 4.0, 0.11, 0.11), (0, 0.0, 5.4, 0.11, 0.11)], 5, 12)
    boxes = Mesh()
    rng = np.random.default_rng(4)
    for y in np.arange(-6.4, 6.4, 0.8):
        for k in range(8):
            box(boxes, (0.10 * rng.uniform(-1, 1), y + 0.4, 0.28 + 0.56 * k), (0.62 + 0.18 * rng.random(), 0.76, 0.52))
    return [("sunce", ["Prizemljeno sunce"], [(sun, GILT)]), ("vertikala", ["Crvena vertikala"], [(red, PAINT)]), ("kovcezi", ["Spomenik žrtvama holokausta"], [(boxes, RUST)])]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, required=True)
    ap.add_argument("--out", type=Path, default=Path("web/models"))
    ap.add_argument("--preview", type=Path)
    ap.add_argument("--only", default="")
    a = ap.parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    d = pp.Data(a.data)
    w = pp.bone_weights(d)
    only = set(filter(None, a.only.split(",")))
    head, meshes = [], []
    rows = [(q["name"], q["ids"], lambda q=q: make(d, w, q)) for q in FIGURES]
    rows += [("juraj", ["node/2781030166"], lambda: horseman(d, w, "juraj")), ("fernkorn", ["node/299374312"], lambda: horseman(d, w, "fernkorn"))]
    rows += [(n, ids, lambda p=p: p) for n, ids, p in things()]
    for name, ids, build in rows:
        if only and name not in only:
            continue
        m = pour(build())
        tall = float(m[0][:, 2].max())
        head.append(dict(name=name, of=ids, tall=round(tall, 2)))
        meshes.append(m)
        print(name, len(m[0]), "corners", len(m[4]), "triangles, tall", round(tall, 2), flush=True)
    if a.preview:
        look(a.preview, meshes)
    if not only:
        file = a.out / "statues.bin.gz"
        trg.write(file, meshes)
        file.write_bytes(gzip.compress(dense.meshes(gzip.decompress(file.read_bytes())), 9, mtime=0))     # web/gz.js undoes it
        size = file.stat().st_size
        (a.out / "statues.json").write_text(json.dumps(head, ensure_ascii=False, separators=(",", ":")) + "\n")
        print(f"statues {size / 1024:.0f} KB, {sum(len(m[4]) for m in meshes)} triangles")


def look(path, meshes):
    """All of them in rows, for the eye."""
    tint = trg.LOOK | {RED: ((0.17, 0.075, 0.055), 0.25, 0.0), MARBLE: ((0.60, 0.57, 0.51), 0.6, 0.0), BLACK: ((0.02, 0.02, 0.022), 0.15, 0.0), SILVER: ((0.55, 0.56, 0.57), 0.35, 0.9), PAINT: ((0.5, 0.02, 0.02), 0.3, 0.0), RUST: ((0.10, 0.045, 0.028), 0.8, 0.0), HEDGE: ((0.10, 0.05, 0.03), 0.9, 0.0), PINK: ((0.42, 0.24, 0.19), 0.8, 0.0)}
    tint[BRONZE] = ((0.06, 0.072, 0.064), 0.45, 0.5)
    mats = {}
    cols = min(7, len(meshes))
    for i, (p, n, _, kind, tri) in enumerate(meshes):
        me = bpy.data.meshes.new("s")
        me.from_pydata([tuple(q) for q in p], [], [tuple(t) for t in tri])
        me.normals_split_custom_set_from_vertices([tuple(q) for q in n])
        used = sorted(set(kind.tolist()))
        for k in used:
            if k not in mats:
                m = bpy.data.materials.new(str(k))
                m.use_nodes = True
                b = m.node_tree.nodes["Principled BSDF"]
                b.inputs["Base Color"].default_value, b.inputs["Roughness"].default_value, b.inputs["Metallic"].default_value = (*tint[k][0], 1), tint[k][1], tint[k][2]
                mats[k] = m
            me.materials.append(mats[k])
        me.polygons.foreach_set("material_index", [used.index(kind[t[0]]) for t in tri])
        o = bpy.data.objects.new("s", me)
        size = max(np.ptp(p[:, 2]), np.ptp(p[:, 1]), np.ptp(p[:, 0]) * 0.8)
        r, c = divmod(i, cols)
        o.scale = [2.2 / size] * 3
        o.rotation_euler = (0, 0, math.radians(-90 + 28))
        o.location = (c * 2.3, 0, -r * 2.7)
        bpy.context.collection.objects.link(o)
    lines = math.ceil(len(meshes) / cols)
    sc = bpy.context.scene
    for e, rot in ((3.0, (0.9, 0.1, 0.7)),):
        sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
        sun.data.energy, sun.rotation_euler = e, rot
        bpy.context.collection.objects.link(sun)
    sc.world = bpy.data.worlds.new("w")
    sc.world.use_nodes = True
    sc.world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.62, 0.72, 1)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    cam.data.type, cam.data.ortho_scale = "ORTHO", max(cols * 2.3, lines * 2.7)
    cam.location, cam.rotation_euler = ((cols - 1) * 1.15, -30, 1.1 - (lines - 1) * 1.35 + 2.6), (math.radians(85), 0, 0)
    bpy.context.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine, sc.cycles.samples, sc.cycles.use_denoising = "CYCLES", 16, False
    sc.render.resolution_x, sc.render.resolution_y = int(PX * cols), int(PX * lines * 2.7 / 2.3)
    sc.render.image_settings.file_format, sc.render.filepath = "PNG", str(path)
    sc.view_settings.view_transform = "Standard"
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
