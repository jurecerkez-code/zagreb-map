"""The bronze model of the city by Kaptol (Damir Mataušić's): the map's own houses, five hundred times smaller.

    python -m pipeline.s26_model

Its place is OpenStreetMap's (way/1063022539, 3.6 x 3.5 m), its look the photograph's on its card: brown bronze, every house
with a pitched roof, trees as balls, a low base of pale stone. What it shows is what this map knows: footprints and heights
of the houses that stand in the window (the sculptor's own cast is another thing, and nobody has measured it).

Out: model.bin.gz in the streets' version (web/data/current.json streets_version), in blender/trg.py's format but in tenths of
a millimetre of the bronze: x east, y up, z south, the origin in the middle of its flat ground (web/parks.js lifts it as the
hills stand). A normal of nought: the shader takes the face's own.
"""
from __future__ import annotations

import gzip
import json
import struct

import numpy as np
import shapely

from . import dense
from .s21_streets import DATA, houses

SCALE = 500                                # one metre of bronze is so many of city
WINDOW = (-930.0, -720.0, 830.0, 980.0)    # x0, z0, x1, z1 of what it shows: Gornji and Donji grad down to the station
SMALL, ROUGH = 70.0, 1.6                   # m²: sheds left out; metres: how far an outline may be straightened
PITCH, EAVE = 0.62, 5.5                    # a roof's rise to its run, and the widest run in metres
TALLER = 1.15                              # a relief reads better with its houses a little taller
APART = 13.0                               # metres between two trees that are cast
CAST = 14                                  # its kind in web/trg.js
CELL = 16.0                                # metres between two corners of its ground
MAGIC = b"TRG1"


def roofed(shape, top: float):
    """One house: its walls and a hipped roof. Corners (x, y, z) in city metres and triangles."""
    shape = shapely.simplify(shape, ROUGH)
    if shape.is_empty or shape.geom_type != "Polygon" or not shape.is_valid:
        return None
    ring = shapely.get_coordinates(shapely.orient_polygons(shape).exterior)[:-1]
    run, inner = 0.0, None
    for d in (EAVE, 4.0, 2.8, 1.8):
        cut = shapely.simplify(shape.buffer(-d, join_style="mitre"), 0.4)
        if cut.geom_type == "Polygon" and cut.area > 1.0 and not len(cut.interiors):
            run, inner = d, cut
            break
    rise = min(PITCH * run, 0.4 * top)
    eave = top - rise
    n = len(ring)
    v = [*((x, 0.0, z) for x, z in ring), *((x, eave, z) for x, z in ring)]
    f = [t for i in range(n) for t in ((i, (i + 1) % n, n + (i + 1) % n), (i, n + (i + 1) % n, n + i))]
    at = {(round(x, 3), round(z, 3)): n + i for i, (x, z) in enumerate(ring)}
    faces = [shape] if inner is None else [shapely.Polygon(shape.exterior, [inner.exterior.coords]), inner]
    for part in faces:
        for tri in shapely.get_parts(shapely.constrained_delaunay_triangles(part)):
            corner = []
            for x, z in shapely.get_coordinates(tri)[:3]:
                key = (round(x, 3), round(z, 3))
                if key not in at:
                    at[key] = len(v)
                    v.append((x, top if inner is not None else eave, z))
                corner.append(at[key])
            f.append(tuple(corner))
    return np.array(v), np.array(f)


def ball(x: float, z: float, r: float):
    """A tree: a ball on the ground, twelve corners."""
    g = (1 + 5 ** 0.5) / 2
    p = np.array([(-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g), (0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1)], float)
    n = p / np.hypot(1, g)
    f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8),
         (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    return n * r + (x, r * 1.25, z), np.array(f), n


def spread(xz: np.ndarray, r: np.ndarray, apart: float) -> np.ndarray:
    """Which trees are cast: the widest first, none nearer than `apart` to another."""
    taken, out = {}, []
    for i in np.argsort(-r, kind="stable"):
        x, z = xz[i]
        c = (int(x // apart), int(z // apart))
        near = [q for a in (-1, 0, 1) for b in (-1, 0, 1) for q in taken.get((c[0] + a, c[1] + b), ())]
        if all(np.hypot(*(xz[j] - xz[i])) >= apart for j in near):
            taken.setdefault(c, []).append(i)
            out.append(i)
    return np.array(sorted(out), int)


def floor(x0: float, z0: float, x1: float, z1: float, cell: float):
    """The ground under it: a flat grid, its corners' normals up."""
    x, z = np.linspace(x0, x1, round((x1 - x0) / cell) + 1), np.linspace(z0, z1, round((z1 - z0) / cell) + 1)
    gx, gz = np.meshgrid(x, z)
    w = len(x)
    a = (np.arange(len(z) - 1)[:, None] * w + np.arange(w - 1)).ravel()
    v = np.c_[gx.ravel(), np.zeros(gx.size), gz.ravel()]
    return v, np.r_[np.c_[a, a + w, a + 1], np.c_[a + 1, a + w, a + w + 1]], np.tile((0.0, 1.0, 0.0), (len(v), 1))


def shade(v: np.ndarray, tall: np.ndarray, x0: float, z0: float, step: float) -> np.ndarray:
    """How much sky each corner sees over the houses round it: sixteen ways out to 45 m over a grid of heights."""
    out = np.zeros(len(v))
    h, w = tall.shape
    for a in np.arange(16) * np.pi / 8:
        rise = np.zeros(len(v))
        for d in (3.0, 6.0, 11.0, 18.0, 28.0, 45.0):
            i = np.clip(((v[:, 2] + d * np.sin(a) - z0) / step).astype(int), 0, h - 1)
            j = np.clip(((v[:, 0] + d * np.cos(a) - x0) / step).astype(int), 0, w - 1)
            rise = np.maximum(rise, (tall[i, j] - v[:, 1]) / d)
        out += 1 - np.sin(np.arctan(np.maximum(rise, 0)))
    return out / 16


def pack(v: np.ndarray, n: np.ndarray, sky: np.ndarray, f: np.ndarray, kind: int = CAST) -> tuple[bytes, bytes]:
    """One mesh in blender/trg.py's format, tenths of a millimetre."""
    assert len(v) < 65536
    idx = f.astype("<u2").tobytes()
    body = np.c_[np.round(v * 10000), np.full(len(v), kind)].astype("<i2").tobytes()
    body += np.c_[np.round(n * 127), np.round(np.clip(sky, 0, 1) * 127)].astype("<i1").tobytes()
    return struct.pack("<II", len(v), f.size), body + idx + b"\0" * (-len(idx) % 4)


def build() -> tuple[bytes, dict]:
    cur = json.loads((DATA / "current.json").read_text(encoding="utf-8"))
    x0, z0, x1, z1 = WINDOW
    frame = shapely.box(x0, z0, x1, z1)
    parts, step = [], 2.0
    tall = np.zeros((int((z1 - z0) / step) + 1, int((x1 - x0) / step) + 1))
    count = 0
    for h in houses(DATA / cur["version"]):
        shape = shapely.intersection(h.shape, frame) if h.shape.intersects(frame) else None
        if shape is None or shape.area < SMALL or h.top < 3:
            continue
        got = roofed(shape, h.top * TALLER)
        if got is None:
            continue
        count += 1
        parts.append((*got, np.zeros((len(got[0]), 3))))
        bx = shape.bounds
        xs = np.arange(int((bx[0] - x0) / step), int((bx[2] - x0) / step) + 1)
        zs = np.arange(int((bx[1] - z0) / step), int((bx[3] - z0) / step) + 1)
        gx, gz = np.meshgrid(np.clip(xs, 0, tall.shape[1] - 1), np.clip(zs, 0, tall.shape[0] - 1))
        inside = shapely.contains_xy(shape, gx * step + x0, gz * step + z0)
        tall[gz[inside], gx[inside]] = np.maximum(tall[gz[inside], gx[inside]], h.top * TALLER)
    trees = np.frombuffer(dense.read(DATA / cur["version"] / "veg_trees.bin"), "<f4").reshape(-1, 3)[:, [0, 2]].astype(float)
    r = np.frombuffer(gzip.decompress((DATA / cur["streets_version"] / "trees.bin.gz").read_bytes()), "u1") / 10
    at = np.flatnonzero((trees[:, 0] > x0 + 6) & (trees[:, 0] < x1 - 6) & (trees[:, 1] > z0 + 6) & (trees[:, 1] < z1 - 6) & (r >= 2.4))
    for i in at[spread(trees[at], r[at], APART)]:
        v, f, n = ball(*trees[i], float(min(r[i], 6.0)))
        parts.append((v, f, n))
    trees_cast = len(parts) - count
    parts.append(floor(*WINDOW, CELL))
    meshes, v, f, n, base = [], [], [], [], 0
    for a, b, c in parts:
        if base + len(a) > 65000:
            meshes.append((np.vstack(v), np.vstack(f), np.vstack(n)))
            v, f, n, base = [], [], [], 0
        v.append(a), f.append(b + base), n.append(c)
        base += len(a)
    meshes.append((np.vstack(v), np.vstack(f), np.vstack(n)))
    middle = np.array(((x0 + x1) / 2, 0, (z0 + z1) / 2))
    head, body = MAGIC + struct.pack("<I", len(meshes)), b""
    for v, f, n in meshes:
        a, b = pack((v - middle) / SCALE, n, shade(v, tall, x0, z0, step), f)
        head, body = head + a, body + b
    told = {"houses": count, "trees": trees_cast, "corners": sum(len(m[0]) for m in meshes), "triangles": sum(len(m[1]) for m in meshes), "meshes": len(meshes)}
    return gzip.compress(head + body, 9, mtime=0), told


def main() -> None:
    cur = json.loads((DATA / "current.json").read_text(encoding="utf-8"))
    blob, told = build()
    (DATA / cur["streets_version"] / "model.bin.gz").write_bytes(blob)
    print(told, f"{len(blob) / 1024:.0f} KB")


if __name__ == "__main__":
    main()
