"""The middle of Zagreb as a model for a table: one file for the browser and Android's AR, one for the iPhone's.

    python -m pipeline.s33_table [--out web/models]

A round piece of the city, 1.7 km across: Gornji grad, Kaptol, the square, the parks down to the main station. The houses
are the City's own roof model, each made of fewer triangles; where the map has a model of its own (the cathedral, St Mark's,
the station, the Esplanade, the Ban) that one stands there. Roofs, streets and crowns wear the true orthophoto
(pipeline/true_ortho.py) with soft shadows laid in. The walls are typical ones: at this scale a window is half a millimetre.

Written: table.glb.gz (whole decimetres, KHR_mesh_quantization, web/table.js) and table.usdz (the same geometry for Apple's
Quick Look, 1 : 2400, so that it is 70 cm wide). Needs fast-simplification and usd-core besides the pipeline's packages.
"""
import argparse
import gzip
import io
import json
import struct
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates

from . import dense, terrain
from . import true_ortho as true
from .tiles_decode import parse

DATA, MODELS = Path("web/data"), Path("web/models")
MIDDLE, RADIUS = (-60.0, 140.0), 850.0      # metres on the map
SCALE = 1 / 2400
DEEP = 34.0                                 # metres from the lowest ground down to the model's foot
PICTURE = 4096
SUN = (0.72, -0.55)                         # metres a shadow falls for one of height: a summer's afternoon
WALLS = [(222, 205, 170), (214, 190, 150), (232, 224, 208), (205, 178, 160), (196, 196, 188), (226, 212, 150)]
UNIT = {"cathedral": 0.004, "marko": 0.004, "landmarks": 1 / 300, "trg": 0.001}


def welded(p: np.ndarray, tri: np.ndarray, grid: float):
    """Corners closer than `grid` are one; triangles that lose their area by it go."""
    q, back = np.unique(np.round(p / grid).astype(np.int64), axis=0, return_inverse=True)
    t = back.ravel()[tri]
    return q * grid, t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]


def fewer(p: np.ndarray, tri: np.ndarray, share: float):
    import fast_simplification
    p, tri = welded(p, tri, 0.25)
    if len(tri) < 12 or share >= 1:
        return p, tri
    q, t = fast_simplification.simplify(p.astype(np.float32), tri.astype(np.int32), target_reduction=1 - share, agg=3)
    lo, hi = p.min(0) - 0.5, p.max(0) + 0.5
    good = ((q >= lo) & (q <= hi)).all(1)[t].all(1)              # a collapse now and then throws a corner far away
    return q.astype(float), t[good]


def rim(tri: np.ndarray) -> np.ndarray:
    """The edges that one triangle alone has."""
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
    _, at, n = np.unique(np.sort(e, 1), axis=0, return_index=True, return_counts=True)
    return e[at[n == 1]]


class City:
    def __init__(self):
        now = json.loads((DATA / "current.json").read_text(encoding="utf-8"))
        self.version, self.streets = DATA / now["version"], DATA / now["streets_version"]
        t = terrain.unpack(gzip.decompress((self.streets / "terrain.bin.gz").read_bytes()))
        self.g, self.h = t["grid"], np.nan_to_num(np.asarray(t["h"], float), nan=0)
        # metres over the ground every half metre, and the block they start from
        true.at(0.5)
        n = round(true.BLOCK / true.RES)
        self.high = np.zeros((2 * n, 2 * n), np.float32)
        for bz in (-1, 0):
            for bx in (-1, 0):
                m = true.MARGIN
                self.high[(bz + 1) * n:(bz + 2) * n, (bx + 1) * n:(bx + 2) * n] = true.roofs(self.version, bx, bz)[0][m:-m, m:-m]

    def ground(self, x, z):
        g, x, z = self.g, np.asarray(x, float), np.asarray(z, float)
        at = [np.atleast_1d((z - g.z0) / g.cell), np.atleast_1d((x - g.x0) / g.cell)]
        return map_coordinates(self.h, at, order=1, mode="nearest").reshape(x.shape)

    def over(self, x, z):
        """Metres that what stands at a point rises over the ground."""
        i, j = ((np.asarray(z) + 1024) / 0.5).astype(int), ((np.asarray(x) + 1024) / 0.5).astype(int)
        return self.high[np.clip(i, 0, 4095), np.clip(j, 0, 4095)]

    def houses(self, without: set[int], bare: list[tuple]):
        """(corners in metres, triangles, building) of every roof on the table."""
        cfg = json.loads((self.version / "zagreb.json").read_text(encoding="utf-8"))
        s = cfg["tileSize"]
        for t in cfg["tiles"]:
            if any(not (-RADIUS < (t[k] + 0.5) * s - c < RADIUS) and abs((t[k] + 0.5) * s - c) > RADIUS + s / 2 for k, c in zip(("tx", "tz"), MIDDLE, strict=True)):
                continue
            tile = parse(true._pack(self.version / t["pack"])[t["offset"]:t["offset"] + t["length"]])
            for b, roof in enumerate(tile.get("roofs") or []):
                g = int(tile["gid"][b])
                if roof is None or not len(roof["tri"]) or g in without:
                    continue
                xz = roof["xz"] / 10 + np.array(tile["origin"])
                mid = xz.mean(0)
                if np.hypot(*(xz - MIDDLE).T).max() > RADIUS - 3 or any(np.hypot(*(mid - (x, z))) < r for x, z, r in bare):
                    continue
                y = roof["y"] / 10
                foot = max(sum(-true._area(r) if hole else true._area(r) for r, hole in rings) for _, rings in true.parts(tile, b))
                tri = true.without_lid(roof, foot, true.SLIP - tile["ground"][b] / 10)
                yield np.c_[xz[:, 0], y + tile["ground"][b] / 10, xz[:, 1]], np.asarray(tri).reshape(-1, 3).astype(np.int64), g


def baked(name: str, piece: int, at: tuple, turn: float, foot: float, share: float):
    """One of the map's own models (web/trg.js parseMeshes), stood where the map has it."""
    b = dense.read(MODELS / f"{name}.bin.gz")
    n, = struct.unpack_from("<I", b, 4)
    head, o = struct.unpack_from(f"<{2 * n}I", b, 8), 8 + 8 * n
    for i in range(n):
        nv, ni = head[2 * i:2 * i + 2]
        if i == piece:
            p = np.frombuffer(b, "<i2", 4 * nv, o).reshape(-1, 4)[:, :3] * UNIT[name]
            tri = np.frombuffer(b, "<u2", ni, o + 12 * nv).reshape(-1, 3).astype(np.int64)
        o += 12 * nv + (ni + 1) // 2 * 4
    c, s = np.cos(turn), np.sin(turn)
    p = np.c_[p[:, 0] * c + p[:, 2] * s + at[0], p[:, 1] + foot, -p[:, 0] * s + p[:, 2] * c + at[1]]
    return fewer(p, tri, share)


class Mesh:
    """Triangles with corners of their own, so that every face is flat: positions, normals, uv."""

    def __init__(self):
        self.p, self.n, self.uv, self.i, self.count = [], [], [], [], 0

    def add(self, p, n, uv, tri):
        self.p.append(np.asarray(p, float))
        self.n.append(np.asarray(n, float))
        self.uv.append(np.asarray(uv, float))
        self.i.append(np.asarray(tri) + self.count)
        self.count += len(p)

    def flat(self, p, tri, uv):
        """Faces that share a corner and a direction share the vertex too."""
        n = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]])
        long = np.linalg.norm(n, axis=1)
        tri, n = tri[long > 1e-3], n[long > 1e-3] / long[long > 1e-3, None]
        n[n[:, 1] < -0.02] *= -1
        key = np.c_[tri.ravel(), np.round(np.repeat(n, 3, 0) * 16).astype(int)]
        _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
        at = p[tri.ravel()[first]]
        self.add(at, np.repeat(n, 3, 0)[first], uv(at), back.reshape(-1, 3))

    def done(self):
        return tuple(np.concatenate(a) for a in (self.p, self.n, self.uv, self.i))


def on_picture(p: np.ndarray) -> np.ndarray:
    side = 2 * RADIUS + 8
    return np.c_[(p[:, 0] - MIDDLE[0]) / side + 0.5, (p[:, 2] - MIDDLE[1]) / side + 0.5]


def picture(city: City) -> Image.Image:
    """The true orthophoto under the disc, with the shadows of a summer's afternoon and the dimness between houses."""
    side, q = 2 * RADIUS + 8, 512 * 0.25
    x0, z0 = MIDDLE[0] - side / 2, MIDDLE[1] - side / 2
    tx, tz = range(int(np.floor(x0 / q)), int(np.floor((x0 + side) / q)) + 1), range(int(np.floor(z0 / q)), int(np.floor((z0 + side) / q)) + 1)
    sheet = Image.new("RGB", (256 * len(tx), 256 * len(tz)))
    for j, z in enumerate(tz):
        for i, x in enumerate(tx):
            sheet.paste(Image.open(DATA / "ortho" / "q" / f"{x}_{z}.avif").convert("RGB").resize((256, 256), Image.Resampling.BOX), (256 * i, 256 * j))
    a = true.linear(np.asarray(sheet))
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    i, j = yy + int((tz[0] * q + 1024) / 0.5), xx + int((tx[0] * q + 1024) / 0.5)
    h = city.high[np.clip(i, 0, 4095), np.clip(j, 0, 4095)]
    shade = np.zeros(h.shape, np.float32)
    for up in np.arange(1.0, 60.0, 1.0):
        dx, dy = round(SUN[0] * up / 0.5), round(SUN[1] * up / 0.5)
        shade = np.maximum(shade, np.clip((np.roll(h, (dy, dx), (0, 1)) - h - up) / 0.8 + 0.5, 0, 1))
    deep = np.clip((gaussian_filter(h, 9) - h) / 14, 0, 1)
    light = (1 - 0.42 * gaussian_filter(shade, 1.0)) * (1 - 0.45 * deep)
    im = Image.fromarray(true.srgb(np.clip(a * light[..., None] * 1.22, 0, 1)))
    k = 256 / q
    box = ((x0 - tx[0] * q) * k, (z0 - tz[0] * q) * k, (x0 - tx[0] * q + side) * k, (z0 - tz[0] * q + side) * k)
    return im.resize((PICTURE, PICTURE), Image.Resampling.LANCZOS, box=box)


def facade(tone: tuple) -> Image.Image:
    """Four bays and four storeys of a plain old front, 12 by 14 metres."""
    im = Image.new("RGB", (256, 256), tone)
    d = ImageDraw.Draw(im)
    dark, pale = tuple(int(v * 0.80) for v in tone), tuple(min(255, int(v * 1.10)) for v in tone)
    for s in range(4):
        y = 64 * s
        d.rectangle((0, y + 60, 255, y + 63), fill=dark)
        for b in range(4):
            x = 64 * b + 18
            d.rectangle((x - 5, y + 9, x + 32, y + 13), fill=pale)
            d.rectangle((x - 3, y + 14, x + 30, y + 52), fill=pale)
            d.rectangle((x, y + 17, x + 27, y + 50), fill=(62, 70, 80))
            d.line((x + 13, y + 17, x + 13, y + 50), fill=pale, width=2)
            d.line((x, y + 29, x + 27, y + 29), fill=pale, width=2)
    return im


def trees(city: City) -> np.ndarray:
    """x, z, radius: the crowns the City's picture shows round the centre, and the mapped trees beside the streets."""
    veg = json.loads((city.version / "veg.json").read_text(encoding="utf-8"))
    m = veg["green"]["mask"]
    b = dense.read(city.streets / "canopy.bin.gz")
    i0, j0, w, h = struct.unpack_from("<4i", b, 4)
    wide, where = np.frombuffer(b, "u1", w * h, 20).reshape(h, w), np.frombuffer(b, "u1", w * h, 20 + w * h).reshape(h, w)
    j, i = np.nonzero((wide > 0) & (wide < 255))
    k = where[j, i]
    a = np.c_[m["x0"] + (i + i0 - 0.5 + ((k & 15) + 0.5) / 16) * m["cell"], m["z0"] + (j + j0 - 0.5 + ((k >> 4) + 0.5) / 16) * m["cell"], wide[j, i] / 10]
    at = np.frombuffer(dense.read(city.version / "veg_trees.bin"), "<f4").reshape(-1, 3)[:, [0, 2]]
    r = np.frombuffer(dense.read(city.streets / "trees.bin.gz"), "u1") / 10
    a = np.concatenate([a, np.c_[at, r[:len(at)]]])
    a = a[(np.hypot(a[:, 0] - MIDDLE[0], a[:, 1] - MIDDLE[1]) < RADIUS - 6) & (a[:, 2] >= 2.2)]
    return a[city.over(a[:, 0], a[:, 1]) < 1]


def crowns(mesh: Mesh, city: City, a: np.ndarray) -> None:
    """A tree at this scale: a lump of eight sides, wider below its middle, that wears the photograph's own greens."""
    ring = np.arange(6) / 6 * 2 * np.pi
    unit = np.concatenate([[[0, 1, 0]], np.c_[0.72 * np.cos(ring), np.full(6, 0.68), 0.72 * np.sin(ring)],
                           np.c_[np.cos(ring + 0.52), np.full(6, 0.12), np.sin(ring + 0.52)], np.c_[0.35 * np.cos(ring), np.full(6, -0.55), 0.35 * np.sin(ring)]])
    tri = [[0, 1 + (k + 1) % 6, 1 + k] for k in range(6)]
    for lo, hi in ((1, 7), (7, 13)):
        for k in range(6):
            q, r = k, (k + 1) % 6
            tri += [[lo + q, lo + r, hi + q], [lo + r, hi + r, hi + q]]
    n = unit / np.linalg.norm(unit, axis=1, keepdims=True)
    y = city.ground(a[:, 0], a[:, 1])
    rng = np.random.default_rng(7)
    for (x, z, r), g, turn in zip(a, y, rng.random(len(a)) * 6.28, strict=True):
        tall, c, s = 3.2 + 2.35 * r, np.cos(turn), np.sin(turn)
        up, lump = 0.5 * tall, 1 + 0.12 * np.sin(turn * 7 + np.arange(len(unit)) * 2.3)
        q = unit * lump[:, None]
        p = np.c_[x + r * (q[:, 0] * c - q[:, 2] * s), g + up + 0.52 * tall * q[:, 1], z + r * (q[:, 0] * s + q[:, 2] * c)]
        flat = np.c_[x + 0.8 * (p[:, 0] - x), p[:, 1], z + 0.8 * (p[:, 2] - z)]
        mesh.add(p, np.c_[n[:, 0] * c - n[:, 2] * s, n[:, 1], n[:, 0] * s + n[:, 2] * c], on_picture(flat), tri)


def build(city: City) -> dict:
    top, walls, foot = Mesh(), [Mesh() for _ in WALLS], Mesh()
    away = {89286}                                               # St Mark's own block; the others by where they stand
    bare = [(204.4, -152.6, 9), (-104.5, 872.3, 30), (115.3, 937.4, 30)]
    pieces = [(p, t, g, 0.45) for p, t, g in city.houses(away, bare)]
    cathedral, church = np.arctan2(0.26841, -0.96330), np.arctan2(-0.9927, -0.1211)
    own = [baked("cathedral", 0, (169.671, -160.041), cathedral, 32.1, 0.3), baked("marko", 0, (-278, -357.3), church, 53.5, 0.8),
           baked("landmarks", 0, (-104.5, 871.45), 0, float(city.ground(-104.5, 871.45)), 0.2),
           baked("landmarks", 1, (115, 934), 0, float(city.ground(115, 934)), 0.5), baked("landmarks", 2, (115, 934), 0, float(city.ground(115, 934)), 0.2),
           baked("trg", 0, (7.7, -10.15), np.arctan2(-0.977, -0.213), float(city.ground(7.7, -10.15)), 0.12)]
    for p, t in own:
        n = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        up = np.abs(n[:, 1]) > 0.30
        top.flat(p, t[up], on_picture)
        walls[2].flat(p, t[~up], lambda q: np.full((len(q), 2), 0.004))
    for p, t, g, share in pieces:
        p, t = fewer(p, t, share)
        if not len(t):
            continue
        top.flat(p, t, on_picture)
        e = rim(t)
        a, b = p[e[:, 0]], p[e[:, 1]]
        d = b - a
        wide = np.hypot(d[:, 0], d[:, 2])
        a, b, d, wide = (v[wide > 0.3] for v in (a, b, d, wide))
        out = np.c_[d[:, 2], -d[:, 0]] / wide[:, None]
        mid = (a + b) / 2
        base = city.ground(mid[:, 0], mid[:, 2])
        beside = np.stack([city.over(mid[:, 0] + s * out[:, 0] * 0.9, mid[:, 2] + s * out[:, 1] * 0.9) for s in (1, -1)])
        s = np.where(beside[0] <= beside[1], 1, -1)
        low = np.where(beside.min(0) < 0.5, base - 1.5, base + beside.min(0) - 0.5)
        ok = np.minimum(a[:, 1], b[:, 1]) - low > 0.8            # a wall that a neighbour hides is not there
        a, b, low, wide, n, base = a[ok], b[ok], low[ok], wide[ok], (out * s[:, None])[ok], base[ok]
        k = len(a)
        if not k:
            continue
        q = np.stack([np.c_[a[:, 0], low, a[:, 2]], np.c_[b[:, 0], low, b[:, 2]], b, a], 1).reshape(-1, 3)
        u = np.stack([np.zeros(k), wide, wide, np.zeros(k)], 1).ravel() / 12
        v = 1 - (q[:, 1] - np.repeat(base, 4)) / 14
        walls[g % len(WALLS)].add(q, np.repeat(np.c_[n[:, 0], np.zeros(k), n[:, 1]], 4, 0), np.c_[u, v],
                                  (np.arange(k)[:, None, None] * 4 + np.array([[0, 1, 2], [0, 2, 3]])).reshape(-1, 3))
    # The ground: rings round the middle, and the round side it is cut by.
    rings, seg = 58, 168
    r, w = np.linspace(0, RADIUS, rings + 1), np.arange(seg) / seg * 2 * np.pi
    x, z = MIDDLE[0] + np.outer(r, np.cos(w)), MIDDLE[1] + np.outer(r, np.sin(w))
    y = city.ground(x, z)
    gz, gx = (city.ground(x, z + 5) - city.ground(x, z - 5)) / 10, (city.ground(x + 5, z) - city.ground(x - 5, z)) / 10
    n = np.stack([-gx, np.ones_like(gx), -gz], -1).reshape(-1, 3)
    p = np.stack([x, y, z], -1).reshape(-1, 3)
    i, j = np.meshgrid(np.arange(rings), np.arange(seg), indexing="ij")
    a, b, c, d = (i * seg + j).ravel(), (i * seg + (j + 1) % seg).ravel(), ((i + 1) * seg + j).ravel(), ((i + 1) * seg + (j + 1) % seg).ravel()
    top.add(p, n / np.linalg.norm(n, axis=1, keepdims=True), on_picture(p), np.concatenate([np.c_[a, b, d], np.c_[a, d, c]]))
    low = float(y.min()) - DEEP
    edge = p[-seg:]
    side = np.concatenate([edge, np.c_[edge[:, 0], np.full(seg, low), edge[:, 2]]])
    out = np.c_[np.cos(w), np.zeros(seg), np.sin(w)]
    q = np.arange(seg)
    foot.add(side, np.concatenate([out, out]), np.full((2 * seg, 2), 0.5), np.concatenate([np.c_[q, (q + 1) % seg, q + seg], np.c_[(q + 1) % seg, (q + 1) % seg + seg, q + seg]]))
    foot.add(np.concatenate([side[seg:], [[MIDDLE[0], low, MIDDLE[1]]]]), np.tile([0, -1.0, 0], (seg + 1, 1)), np.full((seg + 1, 2), 0.5), np.c_[q, (q + 1) % seg, np.full(seg, seg)])
    a = trees(city)
    crowns(top, city, a)
    meshes = {"city": top.done(), "foot": foot.done(), **{f"walls{i}": m.done() for i, m in enumerate(walls)}}
    # about its own middle, its foot at nought
    for p, *_ in meshes.values():
        p -= (MIDDLE[0], low, MIDDLE[1])
    for name, (p, n, _, i) in meshes.items():                    # every face to be seen from its normal's side
        f = np.cross(p[i[:, 1]] - p[i[:, 0]], p[i[:, 2]] - p[i[:, 0]])
        back = (f * n[i].mean(1)).sum(1) < 0
        i[back] = i[back][:, ::-1]
        print(f"{name}: {len(p)} corners, {len(i)} triangles")
    print(len(a), "trees")
    return meshes


def jpeg(im: Image.Image, quality: int) -> bytes:
    b = io.BytesIO()
    im.save(b, "JPEG", quality=quality, optimize=True, progressive=False)
    return b.getvalue()


def glb(meshes: dict, pictures: dict) -> bytes:
    views, accessors, nodes, prims, blob = [], [], [], [], b""
    names = list(pictures)

    def view(b: bytes) -> int:
        nonlocal blob
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(b)})
        blob += b + b"\0" * (-len(b) % 4)
        return len(views) - 1

    def accessor(a, kind, comp, **more) -> int:
        accessors.append({"bufferView": view(a.tobytes()), "componentType": comp, "count": len(a), "type": kind, **more})
        return len(accessors) - 1
    for m, (name, (p, n, uv, i)) in enumerate(meshes.items()):
        # in the order they are used: gzip and the graphics card both like it
        order, first = np.unique(i.ravel(), return_index=True)
        rank = np.empty(len(p), int)
        order = order[np.argsort(first)]
        rank[order] = np.arange(len(order))
        p, n, uv, i = p[order], n[order], uv[order], rank[i]
        q = np.zeros((len(p), 4), "<i2")
        q[:, :3] = np.round(p * 10)
        v = np.zeros((len(p), 4), "i1")
        v[:, :3] = np.round(n * 127)
        at = {"POSITION": accessor(q, "VEC3", 5122, min=q[:, :3].min(0).tolist(), max=q[:, :3].max(0).tolist()), "NORMAL": accessor(v, "VEC3", 5120, normalized=True),
              "TEXCOORD_0": accessor(np.round(uv * 65535).astype("<u2"), "VEC2", 5123, normalized=True) if name == "city" else accessor(uv.astype("<f4"), "VEC2", 5126)}
        prims.append({"primitives": [{"attributes": at, "indices": accessor(i.ravel().astype("<u4"), "SCALAR", 5125), "material": m}]})
        nodes.append({"name": name, "mesh": m, "scale": [0.1 * SCALE] * 3})
    for a in accessors:
        if a["type"] == "VEC3":
            views[a["bufferView"]]["byteStride"] = 8 if a["componentType"] == 5122 else 4
    images = [{"bufferView": view(b), "mimeType": "image/jpeg"} for b in pictures.values()]
    doc = {"asset": {"version": "2.0", "generator": "zagreb-map pipeline/s33_table.py", "copyright": "Grad Zagreb (3D model, Ortofoto 2022); OpenStreetMap contributors"},
           "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"], "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}],
           "nodes": nodes, "meshes": prims, "images": images, "samplers": [{"wrapS": 10497, "wrapT": 10497}], "textures": [{"sampler": 0, "source": i} for i in range(len(images))],
           "materials": [{"name": n, "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": 0.92, "baseColorTexture": {"index": names.index(n)}}} for n in meshes],
           "bufferViews": views, "accessors": accessors, "buffers": [{"byteLength": len(blob)}]}
    j = json.dumps(doc, separators=(",", ":")).encode()
    j += b" " * (-len(j) % 4)
    return struct.pack("<4sII", b"glTF", 2, 28 + len(j) + len(blob)) + struct.pack("<I4s", len(j), b"JSON") + j + struct.pack("<I4s", len(blob), b"BIN\0") + blob


def usdz(meshes: dict, pictures: dict, out: Path) -> None:
    """Corners are whole decimetres and the root is scaled. No normals: faces that look different ways share no corner, so those Quick
    Look works out are the same, and 7 MB stay away."""
    from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, UsdUtils, Vt
    with tempfile.TemporaryDirectory() as folder:
        d = Path(folder)
        for name, b in pictures.items():
            (d / f"{name}.jpg").write_bytes(b)
        stage = Usd.Stage.CreateNew(str(d / "table.usdc"))
        UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
        UsdGeom.SetStageMetersPerUnit(stage, 1.0)
        root = UsdGeom.Xform.Define(stage, "/Zagreb")
        stage.SetDefaultPrim(root.GetPrim())
        root.AddScaleOp().Set(Gf.Vec3f(0.1 * SCALE))
        for name, (p, _, uv, i) in meshes.items():
            m = UsdGeom.Mesh.Define(stage, f"/Zagreb/{name}")
            m.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(np.round(p * 10).astype(np.float32)))
            m.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full(len(i), 3, np.int32)))
            m.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(i.ravel().astype(np.int32)))
            m.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
            m.CreateExtentAttr([Gf.Vec3f(*(p.min(0) * 10).tolist()), Gf.Vec3f(*(p.max(0) * 10).tolist())])
            st = UsdGeom.PrimvarsAPI(m).CreatePrimvar("st", Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.vertex)
            st.Set(Vt.Vec2fArray.FromNumpy(np.c_[uv[:, 0], 1 - uv[:, 1]].astype(np.float32)))
            mat = UsdShade.Material.Define(stage, f"/Zagreb/Looks/{name}")
            shader, read, tex = (UsdShade.Shader.Define(stage, f"/Zagreb/Looks/{name}/{q}") for q in ("surface", "st", "picture"))
            read.CreateIdAttr("UsdPrimvarReader_float2")
            read.CreateInput("varname", Sdf.ValueTypeNames.String).Set("st")
            tex.CreateIdAttr("UsdUVTexture")
            tex.CreateInput("file", Sdf.ValueTypeNames.Asset).Set(f"./{name}.jpg")
            tex.CreateInput("wrapS", Sdf.ValueTypeNames.Token).Set("repeat")
            tex.CreateInput("wrapT", Sdf.ValueTypeNames.Token).Set("repeat")
            tex.CreateInput("sourceColorSpace", Sdf.ValueTypeNames.Token).Set("sRGB")
            tex.CreateInput("st", Sdf.ValueTypeNames.Float2).ConnectToSource(read.CreateOutput("result", Sdf.ValueTypeNames.Float2))
            shader.CreateIdAttr("UsdPreviewSurface")
            shader.CreateInput("diffuseColor", Sdf.ValueTypeNames.Color3f).ConnectToSource(tex.CreateOutput("rgb", Sdf.ValueTypeNames.Float3))
            shader.CreateInput("roughness", Sdf.ValueTypeNames.Float).Set(0.92)
            shader.CreateInput("metallic", Sdf.ValueTypeNames.Float).Set(0.0)
            mat.CreateSurfaceOutput().ConnectToSource(shader.CreateOutput("surface", Sdf.ValueTypeNames.Token))
            UsdShade.MaterialBindingAPI.Apply(m.GetPrim()).Bind(mat)
        stage.GetRootLayer().Save()
        if not UsdUtils.CreateNewARKitUsdzPackage(str(d / "table.usdc"), str(out)):
            raise RuntimeError("the usdz was not made")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="s33_table")
    ap.add_argument("--out", type=Path, default=MODELS)
    args = ap.parse_args(argv)
    city = City()
    meshes = build(city)
    pictures = {"city": jpeg(picture(city), 74), "foot": jpeg(Image.new("RGB", (16, 16), (46, 38, 32)), 90),
                **{f"walls{i}": jpeg(facade(c), 82) for i, c in enumerate(WALLS)}}
    b = glb(meshes, pictures)
    (args.out / "table.glb.gz").write_bytes(gzip.compress(b, 9, mtime=0))
    usdz(meshes, pictures, args.out / "table.usdz")
    for f in ("table.glb.gz", "table.usdz"):
        print(f"{f}: {(args.out / f).stat().st_size / 1e6:.2f} MB")
    print({k: len(v) for k, v in pictures.items()})
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
