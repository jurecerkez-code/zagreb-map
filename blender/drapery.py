"""Robed bronze figures: a MakeHuman body put into a pose, its gown and mantle let fall on it by Blender's own cloth.

Used by blender/maria.py. Bodies come from MakeHuman's CC0 data as in blender/people.py. Life size, metres: x to the
figure's front, y to its left, z up, the origin on the ground between its feet.
"""
from __future__ import annotations

import math
import sys
import time
from pathlib import Path

import bpy  # isort: skip
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
from people import BONES, Data, body, bone_weights, fit  # noqa: E402
from trg import Mesh, from_mesh, modify, spline  # noqa: E402

NAMES = [b[0] for b in BONES]
PARENT = {b[0]: (NAMES[b[1]] if b[1] >= 0 else None) for b in BONES}
CHILD = {"arm": "fore", "fore": "hand", "thigh": "shin", "shin": "foot", "foot": "toe"}


def turn(yaw=0, lean=0, tilt=0):
    """Degrees: yaw to the figure's left, lean forward, tilt towards its left shoulder."""
    r = math.radians
    return Matrix.Rotation(r(yaw), 3, "Z") @ Matrix.Rotation(r(lean), 3, "Y") @ Matrix.Rotation(r(-tilt), 3, "X")


class Posed:
    """spec: a person as in people.py; pose: bone -> a turn of its own (spine, neck, head) or a direction to point (limbs)."""
    def __init__(self, d: Data, spec, pose, hair=None):
        v = body(d, spec) * 0.1
        self.d = d
        swap = lambda a: np.c_[a[:, 2], a[:, 0], a[:, 1]]  # noqa: E731
        w = bone_weights(d)
        head = {n: swap(v[d.meta["joints"][j]].mean(0)[None])[0] for n, _, j in BONES}
        turns, at = {}, {}
        for n in NAMES:
            up = PARENT[n]
            base = turns[up] if up else Matrix.Identity(3)
            at[n] = Vector(at[up]) + turns[up] @ Vector(head[n] - head[up]) if up else Vector(head[n])
            p = pose.get(n)
            kin = CHILD.get(n.split(".")[0])
            if p is None:
                turns[n] = base
            elif isinstance(p, Matrix):
                turns[n] = p @ base if n not in ("hand.L", "hand.R") else base @ p
            else:
                rest = base @ Vector(head[f"{kin}.{n[-1]}"] - head[n])
                turns[n] = rest.rotation_difference(Vector(p)).to_matrix() @ base
        self.at, self.w, self.turned = at, w, turns

        def bend(pos, ww):
            out = np.zeros_like(pos)
            for i, n in enumerate(NAMES):
                r = np.array(turns[n])
                out += ww[:, i:i + 1] * ((pos - head[n]) @ r.T + np.array(at[n]))
            return out
        self.v = bend(swap(v), w)
        fv = d.base["faceVerts"].reshape(-1, 4)
        skin = (fv < 13380).all(1)
        self.floor = self.v[np.unique(fv[skin]), 2].min()
        self.v[:, 2] -= self.floor
        for n in at:
            at[n] = at[n] - Vector((0, 0, self.floor))
        self.faces, self.region = fv[skin].astype(int), d.base["regions"]
        self.arm = w[:, 5:11].sum(1)
        self.hair = None
        if hair:
            g = fit(d, body(d, spec), hair)
            ww = np.zeros((len(g["pos"]), len(BONES)))
            ww[:, 4] = 1
            pos = bend(swap(g["pos"] * 0.1), ww)
            pos[:, 2] -= self.floor
            self.hair = (pos, g["faces"])

    def part(self, keep):
        """The body's own surface where keep(vertex mask) holds."""
        m = Mesh()
        f = self.faces[keep[self.faces].all(1)]
        used, idx = np.unique(f, return_inverse=True)
        m.add(self.v[used], [tuple(q) for q in idx.reshape(-1, 4)])
        return m


def collider(o, thick=0.004, rough=8):
    o.modifiers.new("hit", "COLLISION")
    o.collision.thickness_outer, o.collision.thickness_inner = thick, 0.02
    o.collision.cloth_friction = rough
    return o


def fall(m, pins, name, frames=70, quality=5, mass=0.25, stiff=12, bend=0.4, shrink=0.0, gap=0.004, own=True):
    """Lets a sheet fall; pins: a weight for each corner. Returns the settled object, its modifiers applied."""
    o = from_mesh(m, name)
    g = o.vertex_groups.new(name="pin")
    for i, p in enumerate(pins):
        if p > 0:
            g.add([i], float(p), "REPLACE")
    c = o.modifiers.new("cloth", "CLOTH")
    s, k = c.settings, c.collision_settings
    s.quality, s.mass, s.air_damping = quality, mass, 2.0
    s.tension_stiffness = s.compression_stiffness = stiff
    s.shear_stiffness, s.bending_stiffness = stiff / 2, bend
    s.tension_damping = s.compression_damping = s.shear_damping = 8
    s.vertex_group_mass, s.pin_stiffness, s.shrink_min = "pin", 1.0, shrink
    k.collision_quality, k.distance_min, k.use_self_collision, k.self_distance_min = 2, gap, own, gap
    scene = bpy.context.scene
    c.point_cache.frame_start, c.point_cache.frame_end = 1, frames
    scene.frame_start, scene.frame_end = 1, frames
    t = time.time()
    for f in range(1, frames + 1):
        scene.frame_set(f)
    print(f"  {name}: {len(m.v)} corners, {time.time() - t:.0f} s", flush=True)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    out = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(out)
    return out


def ripples(rng, waves):
    """An uneven run of folds round a hem: the sum of a few waves, between -1 and 1."""
    w = [(k, rng.uniform(0, math.tau), a) for k, a in waves]
    s = sum(a for *_, a in w)
    return lambda q: sum(a * math.sin(k * q + p) for k, p, a in w) / s


def tube(rows, around, seed, waves, sway=0.0, clear=None):
    """rows: (z, centre x, centre y, half depth, half width, depth of the folds); clear: points it must start outside of."""
    rng = np.random.default_rng(seed)
    fold = ripples(rng, waves)
    m, rings, above = Mesh(), [], np.zeros(around)
    q = math.tau * np.arange(around) / around
    c, s = np.cos(q), np.sin(q)
    for i, (z, cx, cy, a, b, f) in enumerate(rows):
        r = (1 + f * np.array([fold(x + sway * i / len(rows)) for x in q])) / np.hypot(c / a, s / b)
        if clear is not None:                                    # a knee put forward carries the cloth, and it hangs from there
            near = clear[np.abs(clear[:, 2] - z) < 0.05][:, :2] - (cx, cy)
            if len(near):
                r = np.maximum(r, (near @ np.array([c, s])).max(0) + 0.02)
            r = np.maximum(r, above * 0.988)
            above = r if len(near) else above
        rings.append([(cx + d * x, cy + d * y, z) for d, x, y in zip(r, c, s, strict=True)])
    m.grid(rings, cap=False)
    return m


def profile(knots, n):
    """Rows for tube(), smoothly through the knots, evenly spaced along the drop."""
    k = spline(knots, 24)
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(k[:, [0, 3]], axis=0), axis=1))]
    t = np.linspace(0, along[-1], n)
    return np.c_[tuple(np.interp(t, along, k[:, i]) for i in range(k.shape[1]))]


def solid(o, around):
    """A settled tube with its two ends shut, so that it pours as one body."""
    v = [v.co.copy() for v in o.data.vertices]
    m = Mesh()
    f = [tuple(p.vertices) for p in o.data.polygons]
    n = len(v)
    for k, ring in enumerate((range(around), range(n - around, n))):
        ring = list(ring)
        v.append(sum((v[i] for i in ring), Vector()) / around)
        f += [(ring[i], ring[(i + 1) % around], n + k) if k else (ring[(i + 1) % around], ring[i], n + k) for i in range(around)]
    m.add(v, f)
    bpy.data.objects.remove(o)
    return from_mesh(m, "solid")


def shawl(rows, across, down, seed, folds, waves=((2, .4), (3.5, 1.0), (5.5, .9), (8, .5))):
    """An open cloak in horseshoe rows: (ox, oy, oz, turned back in degrees, half width, depth behind, reach of the ends, fold)."""
    fold = ripples(np.random.default_rng(seed), waves)
    k = spline(rows, 24)
    t = np.linspace(0, 1, len(k))
    k = np.c_[tuple(np.interp(np.linspace(0, 1, down), t, k[:, i]) for i in range(k.shape[1]))]
    m, rings = Mesh(), []
    for ox, oy, oz, back, w, b, a, f in k:
        back = math.radians(back)
        up, ring = Vector((-math.sin(back), 0, math.cos(back))), []
        for s in np.linspace(-1, 1, across):
            q = max(-1, min(1, s / 0.62)) * math.pi / 2
            r = 1 + folds * f * fold(s * math.pi)
            ring.append(Vector((ox, oy + w * math.sin(q) * r, oz)) + up * (b * math.cos(q) * r - a * max(0, abs(s) - 0.62) / 0.38))
        rings.append(ring)
    m.grid(rings, closed=False, cap=False)
    return m, k


def thick(o, t):
    modify(o, "SOLIDIFY", thickness=t, offset=0.0)
    return o


def pour(objects, name, voxel, smooth, tris):
    """All of it cast as one skin: the cloth, the flesh and the hair."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    modify(o, "REMESH", mode="VOXEL", voxel_size=voxel)
    if smooth:
        modify(o, "SMOOTH", factor=0.5, iterations=smooth)
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > tris:
        modify(o, "DECIMATE", ratio=tris / n)
    return o
