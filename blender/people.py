"""The people on Zagreb's streets and in its trams, from MakeHuman's CC0 body, clothes and hair.

    <bpy python> blender/people.py --data <ara3d-data/assets> --out web/models [--preview shots/people.png]

The source is the npm package ara3d-data 1.4.0, MakeHuman's own data (CC0 1.0, Data Collection AB, Joel Palmius, Jonas
Hauquier; the double-breasted suits by Margaret Toigo, CC0) in a compact form that this script reads itself. Nobody here
is a real person: every face is MakeHuman's average with an age, a sex and a skin.

Written: people.bin.gz (each person at three levels of detail, two bones to a vertex) and people.webp (the atlas of
faces, cloth and hair) in summer's clothes, as the trees of the City's photograph are in leaf; with --season winter
people-winter.* in coats, scarves and caps, for a day on which it snows. The gait and the poses are code, in web/people.js: here are only the joints they turn.
"""

import argparse
import gzip
import json
import math
import struct
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector, kdtree
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from pipeline import dense  # noqa: E402

UNIT = 2000                                 # half a millimetre
KINDS = {"Uint32Array": "<u4", "Float32Array": "<f4", "Uint8Array": "u1", "Uint16Array": "<u2"}
LODS = (4000, 850, 190)                     # triangles of a person at arm's length, across the street and down it
TILE, COLS, ROWS = 448, 5, 8
# The joints the gait turns: name, parent, MakeHuman's joint at its head.
BONES = [("hips", -1, "spine05____head"), ("spine", 0, "spine03____head"), ("chest", 1, "spine01____head"),
         ("neck", 2, "neck01____head"), ("head", 3, "head____head"),
         ("arm.L", 2, "upperarm01.L____head"), ("fore.L", 5, "lowerarm01.L____head"), ("hand.L", 6, "wrist.L____head"),
         ("arm.R", 2, "upperarm01.R____head"), ("fore.R", 8, "lowerarm01.R____head"), ("hand.R", 9, "wrist.R____head"),
         ("thigh.L", 0, "upperleg01.L____head"), ("shin.L", 11, "lowerleg01.L____head"), ("foot.L", 12, "foot.L____head"),
         ("toe.L", 13, "toe1-1.L____head"),
         ("thigh.R", 0, "upperleg01.R____head"), ("shin.R", 15, "lowerleg01.R____head"), ("foot.R", 16, "foot.R____head"),
         ("toe.R", 17, "toe1-1.R____head")]
SKIN, TOP, BOTTOM, HAIR, SHOE, KNIT = range(6)   # what a triangle is, so that an instance can wear its own colours

SUIT_M, SUIT_F = "outfit_toigo_male_double-breasted_suit", "outfit_toigo_female_double-breasted_suit"
JEANS_M, JEANS_F = "outfit_male_casualsuit03", "outfit_female_casualsuit01"
# sex, age 0 young .. 1 old, weight, muscle, height, skin, [(outfit, part, coat length, ease)], hair, shoes, hat
TEE_M, TEE_F, SHIRT, STRIPES, JACKET = JEANS_M[:-1] + "4", JEANS_F, JEANS_M[:-1] + "1", JEANS_M, JEANS_M[:-1] + "5"
SHORTS, BLOUSE, DRESS = "outfit_female_casualsuit02", "outfit_female_elegantsuit01", "outfit_toigo_halter_dress_midi"
ARMS, LIMBS = (3, 4), (3, 4, 7, 8, 9)       # MakeHuman's regions that summer leaves bare
# The print on a shirt's chest, in shares of its sheet from the bottom left: covered with the same piece of the shirt's back.
PRINTS = {f"{TEE_M}.jpg": (0.47, 0.74, 0.65, 0.92, -0.385), f"{TEE_F}.jpg": (0.70, 0.68, 0.88, 0.86, -0.50), f"{SHORTS}.jpg": (0.70, 0.68, 0.88, 0.86, -0.50)}
FAINT = (f"{STRIPES}.jpg", f"{BLOUSE}.jpg", f"{DRESS}.jpg")   # patterns that would shout in a light colour
SUMMER = [
    dict(name="m1", sex="male", age=0.02, weight=0.0, muscle=0.25, height=0.05, skin="young_caucasian_male", bare=ARMS,
         wear=[(TEE_M, "all", 0, 0.03)], hair="hair_short02", shoes="shoes_shoes02"),
    dict(name="f1", sex="female", age=0.0, weight=-0.1, muscle=0.0, height=0.2, skin="young_caucasian_female", bare=ARMS,
         wear=[(TEE_F, "all", 0, 0.03)], hair="hair_long01", shoes="shoes_shoes02"),
    dict(name="m2", sex="male", age=0.45, weight=0.35, muscle=0.1, height=0.1, skin="middleage_caucasian_male", bare=ARMS,
         wear=[(SHIRT, "all", 0, 0.03)], hair="hair_short01", shoes="shoes_shoes04"),
    dict(name="f2", sex="female", age=0.35, weight=0.1, muscle=0.0, height=0.12, skin="middleage_caucasian_female", bare=(2, *LIMBS),
         wear=[(DRESS, "dress", 0, 0.05)], hair="hair_ponytail01", shoes="shoes_shoes03"),
    dict(name="m3", sex="male", age=0.95, weight=0.4, muscle=-0.2, height=-0.1, skin="old_caucasian_male", old=1,
         wear=[(STRIPES, "top", 0, 0.05), (SUIT_M, "bottom", 0, 0)], hair="hair_short01", shoes="shoes_shoes01"),
    dict(name="f3", sex="female", age=0.95, weight=0.55, muscle=-0.2, height=0.25, skin="old_caucasian_female", bare=LIMBS, old=1,
         wear=[(BLOUSE, "all", 0, 0.05)], hair="hair_bob02", shoes="shoes_shoes04"),
    dict(name="m4", sex="male", age=0.1, weight=-0.15, muscle=0.1, height=0.2, skin="young_caucasian_male2", bare=ARMS,
         wear=[(JACKET, "all", 0, 0.04)], hair="hair_short04", shoes="shoes_shoes02"),
    dict(name="f4", sex="female", age=0.05, weight=0.0, muscle=0.0, height=0.05, skin="young_caucasian_female2", bare=LIMBS,
         wear=[(SHORTS, "all", 0, 0.03)], hair="hair_ponytail01", shoes="shoes_shoes02"),
    dict(name="m5", sex="male", age=0.3, weight=0.15, muscle=0.3, height=0.0, skin="young_caucasian_male2",
         wear=[(SUIT_M, "bottom", 0, 0), (SUIT_M, "top", 0, 0.05)], hair="hair_short02", shoes="shoes_shoes04"),
    dict(name="f5", sex="female", age=0.4, weight=0.25, muscle=0.0, height=0.1, skin="middleage_caucasian_female", bare=ARMS,
         wear=[(JEANS_F, "bottom", 0, 0), (BLOUSE, "top", 0, 0.05)], hair="hair_toigo_blunt_bob", shoes="shoes_shoes03"),
    dict(name="m6", sex="male", age=0.75, weight=0.6, muscle=0.0, height=0.0, skin="old_caucasian_male", bare=ARMS, old=1,
         wear=[(TEE_M, "all", 0, 0.04)], hair="hair_short01", shoes="shoes_shoes02"),
    dict(name="f6", sex="female", age=0.1, weight=-0.05, muscle=0.0, height=0.25, skin="young_caucasian_female2", bare=(2, *LIMBS),
         wear=[(DRESS, "dress", 0, 0.05)], hair="hair_long01", shoes="shoes_shoes03"),
]
WINTER = [
    dict(name="m1", sex="male", age=0.05, weight=0.05, muscle=0.2, height=0.0, skin="young_caucasian_male",
         wear=[(JEANS_M, "bottom", 0, 0), (SUIT_M, "top", 1.35, 0.10)], hair="hair_short02", shoes="shoes_shoes02", scarf=1),
    dict(name="f1", sex="female", age=0.0, weight=-0.1, muscle=0.0, height=0.2, skin="young_caucasian_female",
         wear=[(JEANS_F, "bottom", 0, 0), (SUIT_F, "top", 1.9, 0.09)], hair="hair_long01", shoes="shoes_shoes03", scarf=1),
    dict(name="m2", sex="male", age=0.45, weight=0.35, muscle=0.1, height=0.1, skin="middleage_caucasian_male",
         wear=[(SUIT_M, "bottom", 0, 0), (SUIT_M, "top", 2.1, 0.12)], hair="hair_short04", shoes="shoes_shoes04", cap=1),
    dict(name="f2", sex="female", age=0.45, weight=0.25, muscle=0.0, height=0.12, skin="middleage_caucasian_female",
         wear=[(SUIT_F, "bottom", 0, 0), (SUIT_F, "top", 1.55, 0.11)], hair="hair_bob01", shoes="shoes_shoes03"),
    dict(name="m3", sex="male", age=0.95, weight=0.4, muscle=-0.2, height=-0.1, skin="old_caucasian_male",
         wear=[(SUIT_M, "bottom", 0, 0), (SUIT_M, "top", 1.8, 0.13)], hair="hair_short01", shoes="shoes_shoes01", old=1,
         hat="hat_fedora01"),
    dict(name="f3", sex="female", age=0.95, weight=0.55, muscle=-0.2, height=0.25, skin="old_caucasian_female",
         wear=[(SUIT_F, "bottom", 0, 0), (SUIT_F, "top", 2.2, 0.14)], hair="hair_bob02", shoes="shoes_shoes04", scarf=1, old=1),
    dict(name="m4", sex="male", age=0.1, weight=0.1, muscle=0.2, height=0.12, skin="young_caucasian_male2",
         wear=[("outfit_male_casualsuit01", "all", 0, 0.05)], hair="hair_short01", shoes=None),
    dict(name="f4", sex="female", age=0.1, weight=0.0, muscle=0.0, height=0.05, skin="young_caucasian_female2",
         wear=[(JEANS_F, "bottom", 0, 0), (SUIT_F, "top", 1.3, 0.10)], hair="hair_ponytail01", shoes="shoes_shoes02", cap=1, scarf=1),
]


class Data:
    def __init__(self, root: Path):
        self.root = root
        self.meta, self.base = self.pack("base.pack")
        self.targets, self.moves = self.pack("targets.pack")
        self.catalog = json.loads((root / "catalog.json").read_text())

    def pack(self, name):
        b = gzip.decompress((self.root / name).read_bytes())
        n = struct.unpack("<I", b[4:8])[0]
        h = json.loads(b[8:8 + n])
        arrays = {a["name"]: np.frombuffer(b, KINDS[a["type"]], a["length"], 8 + n + a["offset"]) for a in h["arrays"]}
        return h["meta"], arrays

    def morph(self, verts, name, weight):
        at = self.targets["targets"].get(name)
        if at is None or abs(weight) < 1e-3:
            return
        s, n, q = at
        m, k = self.moves, slice(s, s + n)
        # every column is stored as steps from the row before, the vertex number too
        step = [(m[a + "lo"][k].astype(np.uint16) | (m[a + "hi"][k].astype(np.uint16) << 8)).view(np.int16) for a in "xyz"]
        move = [np.cumsum(a.astype(np.int64)).astype(np.int16) for a in step]
        verts[np.cumsum(m["idx"][k].astype(np.int64))] += np.stack(move, 1) * q * weight


def body(d: Data, p: dict) -> np.ndarray:
    """MakeHuman's macro targets for one person, in decimetres, y up, facing +z."""
    v = d.base["positions"].reshape(-1, 3).astype(np.float64).copy()
    sex, old = p["sex"], p["age"]
    w, m = p["weight"], p["muscle"]
    ages = {"young": 1 - old, "old": old}
    weights = {"averageweight": 1 - abs(w), "maxweight" if w > 0 else "minweight": abs(w)}
    muscles = {"averagemuscle": 1 - abs(m), "maxmuscle" if m > 0 else "minmuscle": abs(m)}
    for age, a in ages.items():
        d.morph(v, f"macrodetails/caucasian-{sex}-{age}", a)
        for mu, b in muscles.items():
            for we, c in weights.items():
                key = f"{sex}-{age}-{mu}-{we}"
                d.morph(v, f"macrodetails/universal-{key}", a * b * c)
                h = p["height"]
                d.morph(v, f"macrodetails/height/{key}-{'max' if h > 0 else 'min'}height", a * b * c * abs(h))
                d.morph(v, f"macrodetails/proportions/{key}-idealproportions", a * b * c * 0.4)
                if sex == "female":
                    d.morph(v, f"breast/{key}-averagecup-averagefirmness", a * b * c)
    return v


def fit(d: Data, v: np.ndarray, name: str):
    """A proxy (clothes, hair, eyes) on this body: MakeHuman's own three-point binding."""
    meta, a = d.pack(f"proxies/{name}.pack")
    ref, w = a["refs"].reshape(-1, 3), a["weights"].reshape(-1, 3)
    scale = np.array([abs(v[p, k] - v[q, k]) / s for k, (p, q, s) in enumerate(meta["scale"])])
    pos = (v[ref] * w[..., None]).sum(1) + a["offsets"].reshape(-1, 3) * scale
    faces, uvf, k = [], [], 0
    for n in a["faceSizes"]:
        n = int(n)
        faces.append(a["faceVerts"][k:k + n].astype(int))
        uvf.append(a["faceUVs"][k:k + n].astype(int))
        k += n
    return dict(meta=meta, pos=pos, faces=faces, uvf=uvf, uv=a["uvs"].reshape(-1, 2), ref=ref, w=w, hide=a["deleteVerts"])


def bone_weights(d: Data) -> np.ndarray:
    """MakeHuman's 163 bones folded into ours: a bone's weight goes to the nearest of its ancestors that we keep."""
    names = [b["name"] for b in d.meta["bones"]]
    parent = {b["name"]: b["parent"] for b in d.meta["bones"]}
    keep = {"spine05": 0, "spine04": 0, "pelvis.L": 0, "pelvis.R": 0, "root": 0, "spine03": 1, "spine02": 1, "spine01": 2, "neck01": 3,
            "neck02": 3, "neck03": 3, "head": 4}
    for i, s in enumerate("LR"):
        keep |= {f"clavicle.{s}": 2, f"shoulder01.{s}": 2, f"upperarm01.{s}": 5 + 3 * i, f"upperarm02.{s}": 5 + 3 * i, f"lowerarm01.{s}": 6 + 3 * i,
                 f"lowerarm02.{s}": 6 + 3 * i, f"wrist.{s}": 7 + 3 * i, f"upperleg01.{s}": 11 + 4 * i, f"upperleg02.{s}": 11 + 4 * i,
                 f"lowerleg01.{s}": 12 + 4 * i, f"lowerleg02.{s}": 12 + 4 * i, f"foot.{s}": 13 + 4 * i}
        keep |= {n: 14 + 4 * i for n in names if n.startswith("toe") and n.endswith(s)}

    def ours(n):
        while n and n not in keep:
            n = parent[n]
        return keep[n] if n else 0
    to = np.array([ours(n) for n in names])
    out = np.zeros((d.meta["vertexCount"], len(BONES)))
    off, wb, wv = d.base["wOff"], d.base["wBone"], d.base["wVal"]
    for i in range(len(out)):
        for k in range(off[i], off[i + 1]):
            out[i, to[wb[k]]] += wv[k]
    s = out.sum(1, keepdims=True)
    return np.where(s > 0, out / np.maximum(s, 1e-9), np.eye(len(BONES))[0])


def islands(n, faces):
    par = list(range(n))

    def root(x):
        while par[x] != x:
            par[x] = par[par[x]]
            x = par[x]
        return x
    for f in faces:
        for j in f[1:]:
            a, b = root(int(f[0])), root(int(j))
            if a != b:
                par[b] = a
    return np.array([root(i) for i in range(n)])


class Atlas:
    """Faces, cloth and hair, one tile each. What an instance tints is kept as its own shading round a mean of a half."""

    def __init__(self, d: Data):
        self.d, self.tiles, self.used = d, {}, {}
        self.img = np.zeros((ROWS * TILE, COLS * TILE, 4), np.float32)

    def load(self, name):
        im = bpy.data.images.load(str(self.d.root / "textures" / name))
        w, h = im.size
        a = np.empty(w * h * 4, np.float32)
        im.pixels.foreach_get(a)
        bpy.data.images.remove(im)
        return a.reshape(h, w, 4)                               # row 0 at the bottom, as uv's v counts

    def tile(self, name, box, grey, uvs=None):
        key = (name, tuple(round(b, 3) for b in box), grey)
        if key not in self.tiles:
            a = self.load(name)
            h, w = a.shape[:2]
            if name in PRINTS:
                x0, y0, x1, y1, dx = PRINTS[name]
                rows, cols = slice(int(y0 * h), int(y1 * h)), np.arange(int(x0 * w), int(x1 * w))
                a[rows, cols[0]:cols[-1] + 1] = a[rows][:, cols + round(dx * w)]
            x0, y0, x1, y1 = box
            n = TILE - 8                                         # a gutter of four texels, filled by the border itself
            # an area average, on a grid fine enough for the largest source
            ss = max(1, round(max((x1 - x0) * w, (y1 - y0) * h) / n))
            t = (np.arange(TILE * ss) / ss - 4 + 0.5 / ss) / n
            u = np.clip((x0 + t * (x1 - x0)) * w, 0, w - 1).astype(int)
            v = np.clip((y0 + t * (y1 - y0)) * h, 0, h - 1).astype(int)
            s = a[np.ix_(v, u)].reshape(TILE, ss, TILE, ss, 4)
            al = s[..., 3:4].sum((1, 3))
            rgb = np.where(al > 1e-3, (s[..., :3] * s[..., 3:4]).sum((1, 3)) / np.maximum(al, 1e-3), s[..., :3].mean((1, 3)))
            out = np.concatenate([rgb, al / ss / ss], 2)
            if grey:
                lum = out[..., :3] @ np.array([0.2126, 0.7152, 0.0722])
                solid = out[..., 3] > 0.5
                mean = float(np.median(lum[solid])) if solid.any() else 0.5
                if uvs is not None:                              # the cloth's own middle, not that of the sheet it lies on
                    at = a[np.clip(uvs[:, 1] * h, 0, h - 1).astype(int), np.clip(uvs[:, 0] * w, 0, w - 1).astype(int), :3]
                    mean = float(np.median(at @ np.array([0.2126, 0.7152, 0.0722])))
                out[..., :3] = np.clip(0.5 * (lum / max(mean, 0.02)) ** (0.22 if name in FAINT else 0.8 if mean > 0.12 else 0.45), 0, 1)[..., None]
            k = len(self.tiles)
            r, c = divmod(k, COLS)
            assert r < ROWS, "the atlas is full"
            self.img[r * TILE:(r + 1) * TILE, c * TILE:(c + 1) * TILE] = out
            self.tiles[key] = k
        k = self.tiles[key]
        r, c = divmod(k, COLS)
        n = TILE - 8

        self.used.setdefault(k, [])

        def place(uv):
            self.used[k].append(uv)
            q = (uv - np.array(box[:2])) / (np.array(box[2:]) - np.array(box[:2]))
            q = np.clip(q, 0, 1)
            self.used[k][-1] = q
            return np.stack([(c * TILE + 4 + q[:, 0] * n) / (COLS * TILE), (r * TILE + 4 + q[:, 1] * n) / (ROWS * TILE)], 1)
        return place

    def bleed(self):
        """What no triangle uses takes the colour next to it, so that no seam draws the pattern sheet's background."""
        n = TILE - 8
        for k, polys in self.used.items():
            mask = np.zeros((TILE, TILE), bool)
            for q in polys:
                p = 4 + q * n - 0.5
                lo, hi = np.floor(p.min(0)).astype(int), np.ceil(p.max(0)).astype(int)
                if (hi - lo).max() > TILE * 0.7:
                    continue
                xs, ys = np.meshgrid(np.arange(max(lo[0], 0), min(hi[0], TILE - 1) + 1), np.arange(max(lo[1], 0), min(hi[1], TILE - 1) + 1))
                c = np.roll(p, -1, 0) - p
                side = np.stack([c[i, 0] * (ys - p[i, 1]) - c[i, 1] * (xs - p[i, 0]) for i in range(len(p))])
                mask[ys, xs] |= (side >= -0.2).all(0) | (side <= 0.2).all(0)
            r, c = divmod(k, COLS)
            t = self.img[r * TILE:(r + 1) * TILE, c * TILE:(c + 1) * TILE]
            if (t[..., 3] < 0.5).mean() > 0.02:                   # hair: its own alpha says what is there
                mask = t[..., 3] > 0.5
            alpha = t[..., 3].copy()
            for _ in range(40):
                if mask.all():
                    break
                acc, num = np.zeros_like(t), np.zeros(mask.shape)
                for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                    m = np.roll(mask, (dy, dx), (0, 1))
                    acc += np.roll(t, (dy, dx), (0, 1)) * m[..., None]
                    num += m
                new = ~mask & (num > 0)
                t[new] = acc[new] / num[new][:, None]
                mask |= new
            t[..., 3] = alpha

    def save(self, path, quality):
        self.bleed()
        im = bpy.data.images.new("atlas", COLS * TILE, ROWS * TILE, alpha=True)
        im.alpha_mode = "STRAIGHT"
        im.pixels.foreach_set(self.img.ravel())
        sc = bpy.context.scene
        sc.render.image_settings.file_format, sc.render.image_settings.color_mode = "WEBP", "RGBA"
        sc.render.image_settings.quality = quality
        sc.view_settings.view_transform = "Standard"
        im.save_render(str(path), scene=sc)


def vertex_normals(pos, faces):
    n = np.zeros_like(pos)
    for f in faces:
        a = pos[f]
        c = np.cross(a[1] - a[0], a[2] - a[0]) if len(f) == 3 else np.cross(a[2] - a[0], a[3] - a[1])
        n[f] += c
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def covered(d: Data, v: np.ndarray, at: np.ndarray, clothes, deep: float = 0.28) -> np.ndarray:
    """Which of the body's corners `at` lie under a collar, a sleeve or a skirt, further in from the hem than `deep`
    decimetres. Kept, their skin came through the cloth at the shoulders once both were thinned out and bent."""
    fv = d.base["faceVerts"].reshape(-1, 4)
    n = vertex_normals(v, [f.astype(int) for f in fv[(fv < 13380).all(1)]])
    trees = [BVHTree.FromPolygons([Vector(q) for q in o["pos"] * 10], [[int(i) for i in f] for f in o["faces"]]) for o in clothes]
    under = np.zeros(len(at), bool)
    for k, i in enumerate(at):
        q, out = Vector(v[i]), Vector(n[i])
        # Cloth over it, or cloth it has already come through by a little.
        under[k] = any(t.ray_cast(q, out, 0.8)[0] is not None or t.ray_cast(q, -out, 0.12)[0] is not None for t in trees)
    if under.all() or not under.any():
        return at[under]
    tree = kdtree.KDTree(int((~under).sum()))
    for j, i in enumerate(at[~under]):
        tree.insert(Vector(v[i]), j)
    tree.balance()
    return np.array([i for i, u in zip(at, under, strict=True) if u and tree.find(Vector(v[i]))[2] > deep], int)


def pieces(d: Data, p: dict, atlas: Atlas, wbase: np.ndarray):
    """Everything one person wears and is: dicts of positions (metres), faces, uv per corner, kind, weights, normals."""
    v = body(d, p)
    tex = {s["id"]: s["material"] for k in ("skins", "outfits", "hair", "shoes", "hats", "eyes") for s in d.catalog[k]}
    out, hidden = [], np.zeros(len(v), bool)
    region = d.base["regions"]

    def add(kind, pos, faces, uvc, w, share, ball=None, flat=False):
        used = np.unique(np.concatenate(faces))
        back = np.full(len(pos), -1)
        back[used] = np.arange(len(used))
        fs = [back[f] for f in faces]
        n = vertex_normals(pos[used], fs)
        if ball is not None:                                     # hair is lit as the volume it is, not card by card
            b = pos[used] - ball
            b /= np.linalg.norm(b, axis=1, keepdims=True)
            n = b * 0.8 + n * np.sign((n * b).sum(1, keepdims=True)) * 0.35
            n /= np.linalg.norm(n, axis=1, keepdims=True)
        out.append(dict(kind=kind, pos=pos[used] * 0.1, faces=fs, uvc=uvc, w=w[used], share=share, n=n))

    # --- clothes
    crotch, waist = v[region == 7][:, 1].max(), None
    waist = v[(region == 2)][:, 1].min() * 0.35 + v[(region == 2)][:, 1].max() * 0.65 - 1.9
    hem = np.inf                                                 # where the top or the coat ends
    for name, part, coat, ease in p["wear"]:
        g = fit(d, v, name)
        pos, faces = g["pos"], g["faces"]
        isl = islands(len(pos), faces)
        low = {i: pos[isl == i][:, 1].min() for i in np.unique(isl)}
        high = {i: pos[isl == i][:, 1].max() for i in np.unique(isl)}
        # trousers reach the ankles and stop at the waist; whatever reaches the shoulders, or sits on it, is the top
        leg = {i for i in low if low[i] < crotch - 3.0 and high[i] < waist + 2.2}
        sel = [k for k, f in enumerate(faces) if part in ("all", "dress") or ((isl[f[0]] in leg) == (part == "bottom"))]
        w = np.clip((wbase[g["ref"]] * g["w"][..., None]).sum(1), 0, None)
        n = vertex_normals(pos, faces)
        pos = pos + n * ease
        if coat:
            # A coat out of a jacket: what hangs below the waist hangs further, straight down, and swings with the thighs.
            y = pos[:, 1]
            skirt = y < waist
            drop = np.where(skirt, (waist - y) * (coat - 1), 0)
            arm = w[:, 5:11].sum(1) > 0.5
            drop[arm] = 0
            pos[:, 1] -= drop
            t = np.clip((waist - pos[:, 1]) / 5.0, 0, 1)
            t[arm] = 0
            c = pos[skirt & ~arm].mean(0) if (skirt & ~arm).any() else np.zeros(3)
            pos[:, 0] = np.where(t > 0, c[0] + (pos[:, 0] - c[0]) * (1 + 0.10 * t), pos[:, 0])
            pos[:, 2] = np.where(t > 0, c[2] + (pos[:, 2] - c[2]) * (1 + 0.22 * t), pos[:, 2])
            side = np.clip(0.5 + pos[:, 0] / 1.6, 0, 1)
            swing = np.zeros_like(w)
            swing[:, 0], swing[:, 11], swing[:, 15] = 1 - 0.75 * t, 0.75 * t * side, 0.75 * t * (1 - side)
            w = np.where((t > 0)[:, None], swing, w)
        m = tex[name.split("_", 1)[1]]
        lower = [part != "dress" and isl[f[0]] in leg for f in faces]
        if part == "all":                                        # shirt and trousers in one piece: the cut of the cloth tells them apart
            cut = islands(len(g["uv"]), g["uvf"])
            cut = np.array([cut[u[0]] for u in g["uvf"]])
            mid = np.array([pos[f][:, 1].mean() for f in faces])
            legs = {c for c in np.unique(cut) if mid[cut == c].min() < crotch - 2.0}
            lower = [c in legs for c in cut]

        def sheet(k, g=g, m=m):
            """The faces' places on a tile of their own: only the part of the sheet that they use, so that it is sharp."""
            c = np.concatenate([g["uv"][g["uvf"][i]] for i in k])
            lo, hi = np.floor(np.maximum(c.min(0) - 0.01, 0) * 20) / 20, np.ceil(np.minimum(c.max(0) + 0.01, 1) * 20) / 20
            place = atlas.tile(m["diffuse"], (*lo, *hi), True, c)
            return [place(g["uv"][g["uvf"][i]]) for i in k]
        if part != "bottom":
            loose = [f for f, b in zip(faces, lower, strict=True) if not b and np.ptp(pos[isl == isl[f[0]], 1]) > 2.0]
            at = np.unique(np.concatenate(loose))
            at = at[w[at, 5:11].sum(1) < 0.5]
            hem = min(hem, np.percentile(pos[at, 1], 2) + (1.5 if coat else 0.35))
        if part == "all":
            for kind in (TOP, BOTTOM):
                k = [i for i in sel if lower[i] == (kind == BOTTOM)]
                add(kind, pos, [faces[i] for i in k], sheet(k), w, 0.24 if kind == TOP else 0.20)
        else:
            add(BOTTOM if part == "bottom" else TOP, pos, [faces[i] for i in sel], sheet(sel), w, 0.14 if part == "bottom" else 0.30)
        hidden[g["hide"]] = True
    # Trousers under a coat are never seen, and in a stride or on a seat they came through it.
    for o in out:
        if o["kind"] == BOTTOM:
            k = [i for i, f in enumerate(o["faces"]) if o["pos"][f][:, 1].min() * 10 < hem]
            o["faces"], o["uvc"] = [o["faces"][i] for i in k], [o["uvc"][i] for i in k]
    shod = []
    if p["shoes"]:
        g = fit(d, v, p["shoes"])
        place = atlas.tile(tex[p["shoes"].split("_", 1)[1]]["diffuse"], (0, 0, 1, 1), False)
        w = np.clip((wbase[g["ref"]] * g["w"][..., None]).sum(1), 0, None)
        shod = g["hide"]
        add(SHOE, g["pos"], g["faces"], [place(g["uv"][u]) for u in g["uvf"]], w, 0.08)
    bare = p.get("bare", ())                                     # arms and legs that a summer's clothes leave open
    hidden[np.isin(region, [r for r in (2, 3, 4, 7, 8, 9) if r not in bare])] = True

    # --- the skin that shows: the head with the neck, and the hands
    m, fv, fu, uv = tex[p["skin"]], d.base["faceVerts"].reshape(-1, 4), d.base["faceUVs"].reshape(-1, 4), d.base["uvs"].reshape(-1, 2)
    hidden[(region == 1) | ((region == 2) & (v[:, 1] > v[region == 1][:, 1].min() - 0.25))] = False   # the neck runs on into the collar
    hidden[shod] = True
    hidden[v[:, 1] < v[:, 1].min() + 0.95] = True                # the foot is in its shoe
    hidden[covered(d, v, np.where(~hidden & np.isin(region, (1, 2, 3, 4, 7, 8, 9)))[0], out)] = True
    show = (~hidden[fv]).any(1) & (fv < 13380).all(1)
    head = face = None                                           # the first round sets them, the hands borrow them
    for parts, share in (((0, 1, 2), 0.24), ((5, 6, *bare), 0.22 if bare else 0.07)):
        k = np.where(show & np.isin(region[fv[:, 0]], parts))[0]
        c = uv[fu[k]].reshape(-1, 2)
        place = atlas.tile(m["diffuse"], (*np.maximum(c.min(0) - 0.004, 0), *np.minimum(c.max(0) + 0.004, 1)), False) if 0 in parts else None
        if place is None:                                        # the hands: one patch of the forehead does for them
            at = v[d.meta["joints"]["eye.L____head"]].mean(0)
            brow = v[fv[head]].mean(1) - np.array([0.10, at[1] + 0.48, 1.6])
            mid = head[np.argmin(np.linalg.norm(brow, axis=1))]
            spot = face(uv[fu[mid]]).mean(0, keepdims=True)
            uvc = [np.repeat(spot, 4, 0) for _ in k]
        else:
            head, face = k, place
            uvc = [place(uv[fu[i]]) for i in k]
        add(SKIN, v, [fv[i].astype(int) for i in k], uvc, wbase, share)
    g = fit(d, v, "eyes_low-poly")
    place = atlas.tile("eyes_brown.png", (0, 0, 1, 1), False)
    w = np.zeros((len(g["pos"]), len(BONES)))
    w[:, 4] = 1
    add(SKIN, g["pos"], g["faces"], [place(g["uv"][u]) for u in g["uvf"]], w, 0.03)

    # --- hair, and a hat: what a hat or a cap covers of the hair goes, or it stands out through the cloth
    ball = v[region == 0].mean(0)
    under = np.inf
    if p.get("cap"):
        under = v[d.meta["joints"]["eye.L____head"]].mean(0)[1] + 0.42 + 0.20
    elif p.get("hat"):
        under = fit(d, v, p["hat"])["pos"][:, 1].min() + 0.55
    for name, share, kind in ((p["hair"], 0.24, HAIR), (p.get("hat"), 0.07, TOP)):
        if not name:
            continue
        g = fit(d, v, name)
        place = atlas.tile(tex[name.split("_", 1)[1]]["diffuse"], (0, 0, 1, 1), True)
        w = np.zeros((len(g["pos"]), len(BONES)))
        w[:, 4] = 1
        if kind == HAIR:                                         # long hair lies on the shoulders
            down = np.clip((v[region == 1][:, 1].mean() - g["pos"][:, 1]) / 1.0, 0, 1)
            w[:, 4], w[:, 2] = 1 - down, down
        k = [i for i, f in enumerate(g["faces"]) if kind != HAIR or g["pos"][f][:, 1].min() < under]
        add(kind, g["pos"], [g["faces"][i] for i in k], [place(g["uv"][g["uvf"][i]]) for i in k], w, share, ball if kind == HAIR else None)
    # --- knitted things, made here: a scarf wound round the neck and a cap pulled over the hair
    neck, plain = v[region == 1], atlas.tile("outfit_male_casualsuit01.jpg", (0.02, 0.30, 0.30, 0.55), True)

    def lathe(rings, seg, close):
        pos = np.array([[c[0] + rx * math.sin(2 * math.pi * j / seg), c[1] + dy * math.cos(2 * math.pi * j / seg), c[2] + rz * math.cos(2 * math.pi * j / seg)]
                        for c, rx, rz, dy in rings for j in range(seg)])
        m = len(rings)
        faces, uvc = [], []
        for i in range(m if close else m - 1):
            for j in range(seg):
                a, b = i * seg + j, i * seg + (j + 1) % seg
                e, f = ((i + 1) % m) * seg + j, ((i + 1) % m) * seg + (j + 1) % seg
                faces.append(np.array([a, b, f, e]))
                q = np.array([[j / seg, i / m], [(j + 1) / seg, i / m], [(j + 1) / seg, (i + 1) / m], [j / seg, (i + 1) / m]])
                uvc.append(plain(np.array([0.02, 0.30]) + q * np.array([0.28, 0.25])))
        return pos, faces, uvc
    if p.get("scarf"):
        c = np.array([0, neck[:, 1].min() * 0.45 + neck[:, 1].mean() * 0.55, neck[:, 2].mean() + 0.10])
        rings = []
        for i in range(10):
            t = 2 * math.pi * i / 10
            r = 0.86 + 0.20 * math.cos(t) + 0.03 * math.sin(5 * t)
            rings.append((c + [0, 0.42 * math.sin(t), 0], r, r * 1.02, -0.22))
        pos, faces, uvc = lathe(rings, 18, True)
        w = np.zeros((len(pos), len(BONES)))
        w[:, 2], w[:, 3] = 0.6, 0.4
        add(KNIT, pos, [f[::-1] for f in faces], [u[::-1] for u in uvc], w, 0.05)
    if p.get("cap"):
        h = v[(region == 0) & (v[:, 1] > v[region == 0][:, 1].max() - 1.25)]
        lo, hi = h.min(0), h.max(0)
        c, rx, rz = (lo + hi) / 2, (hi[0] - lo[0]) / 2 + 0.16, (hi[2] - lo[2]) / 2 + 0.17
        y0 = v[d.meta["joints"]["eye.L____head"]].mean(0)[1] + 0.42     # over the brows, not over the eyes
        tall = hi[1] - y0 + 0.34
        rings = [(np.array([c[0], y0 + 0.02, c[2]]), rx * 0.95, rz * 0.95, -0.12), (np.array([c[0], y0, c[2]]), rx * 1.03, rz * 1.03, -0.12),
                 (np.array([c[0], y0 + 0.34, c[2]]), rx * 1.04, rz * 1.04, -0.10), (np.array([c[0], y0 + 0.36, c[2]]), rx * 0.99, rz * 0.99, -0.10)]
        rings += [(np.array([c[0], y0 + tall * math.sin(t) * 0.96 + 0.06, c[2] - 0.12 * math.sin(t)]), rx * math.cos(t) ** 0.72, rz * math.cos(t) ** 0.72, -0.10 * math.cos(t))
                  for t in (0.45, 0.75, 1.0, 1.25, 1.45, 1.56)]
        pos, faces, uvc = lathe(rings, 18, False)
        w = np.zeros((len(pos), len(BONES)))
        w[:, 4] = 1
        add(KNIT, pos, faces, uvc, w, 0.05)
    joints = np.array([v[d.meta["joints"][j]].mean(0) for *_, j in BONES]) * 0.1
    floor = min(q["pos"][:, 1].min() for q in out)
    for q in out:
        q["pos"][:, 1] -= floor
    joints[:, 1] -= floor
    return out, joints


def reduce(piece: dict, target: int):
    """One piece at about `target` triangles: vertices, corner uv and weights go with Blender's edge collapse."""
    me = bpy.data.meshes.new("p")
    me.from_pydata(piece["pos"].tolist(), [], [f.tolist() for f in piece["faces"]])
    uv = me.uv_layers.new(name="uv")
    uv.data.foreach_set("uv", np.concatenate(piece["uvc"]).astype(np.float32).ravel())
    ob = bpy.data.objects.new("p", me)
    bpy.context.collection.objects.link(ob)
    for b in range(len(BONES)):
        g = ob.vertex_groups.new(name=str(b))
        for i in np.where(piece["w"][:, b] > 0.01)[0]:
            g.add([int(i)], float(piece["w"][i, b]), "REPLACE")
    tris = sum(len(f) - 2 for f in piece["faces"])
    if target < tris:
        m = ob.modifiers.new("d", "DECIMATE")
        m.ratio, m.use_collapse_triangulate = max(0.004, target / tris), True
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    r = ev.to_mesh()
    r.calc_loop_triangles()
    co = np.array([v.co[:] for v in r.vertices]).reshape(-1, 3)
    w = np.zeros((len(co), len(BONES)))
    for i, vert in enumerate(r.vertices):
        for g in vert.groups:
            w[i, g.group] = g.weight
    tri = np.array([t.vertices[:] for t in r.loop_triangles]).reshape(-1, 3)
    lo = np.array([t.loops[:] for t in r.loop_triangles]).reshape(-1, 3)
    # an edge collapse can throw a corner of an open card metres away: such a triangle is dropped
    good = ((co >= piece["pos"].min(0) - 0.004) & (co <= piece["pos"].max(0) + 0.004)).all(1)[tri].all(1)
    tri, lo = tri[good], lo[good]
    uvs = np.empty(len(r.loops) * 2, np.float32)
    r.uv_layers["uv"].data.foreach_get("uv", uvs)
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    # the normals of the full piece, so that the few triangles left are shaded as all of them were
    kd = kdtree.KDTree(len(piece["pos"]))
    for i, q in enumerate(piece["pos"]):
        kd.insert(q, i)
    kd.balance()
    n = np.empty_like(co)
    for i, q in enumerate(co):
        near = [piece["n"][k] for _, k, _ in kd.find_n(q, 3)]
        s = sum(near)
        n[i] = s / (np.linalg.norm(s) + 1e-9)
    return co, n, w, tri, uvs.reshape(-1, 2)[lo]


def assemble(ps, budget, far=False):
    """One person at one level: unique corners, their two bones, and the triangles."""
    seen, verts, index = {}, [], []
    if far:                                                      # a cap of nine triangles is no cap
        ps = [p | dict(share=0.14) if p["kind"] == KNIT else p for p in ps]
    total = sum(p["share"] for p in ps)
    for p in ps:
        if far:                                                  # down the street: no eyes to poke through, and hair that covers
            if p["share"] < 0.04:
                continue
            if p["kind"] == HAIR:
                p = p | dict(pos=p["pos"] + p["n"] * 0.012)
        co, n, w, tri, uv = reduce(p, max(8, int(budget * p["share"] / total)))
        top = np.argsort(-w, 1)[:, :2]
        for t, u in zip(tri, uv, strict=True):
            for v, c in zip(t, u, strict=True):
                b0, b1 = top[v]
                a, b = w[v, b0], w[v, b1]
                share = a / (a + b) if a + b > 0 else 1.0
                key = (*np.round(co[v] * UNIT).astype(int), *np.round(n[v] * 127).astype(int), *np.minimum(np.round(np.clip(c, 0, 1) * 8192).astype(int) * 8, 65535),
                       int(b0), int(b1), int(round(share * 255)), p["kind"])
                if key not in seen:
                    seen[key] = len(verts)
                    verts.append(key)
                index.append(seen[key])
    return np.array(verts, np.int32), np.array(index, np.uint16)


def preview(people, atlas_path, path):
    sc = bpy.context.scene
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    img = bpy.data.images.load(str(atlas_path))
    tints = [(0.05, 0.07, 0.12), (0.30, 0.19, 0.10), (0.06, 0.06, 0.07), (0.22, 0.04, 0.06), (0.10, 0.10, 0.09), (0.12, 0.14, 0.20), (0.16, 0.17, 0.18), (0.10, 0.16, 0.12)]
    for lod in range(3):
        for k, (_, _, _, levels) in enumerate(people):
            v, idx = levels[lod]
            me = bpy.data.meshes.new("x")
            me.from_pydata([(x / UNIT, -z / UNIT, y / UNIT) for x, y, z in v[:, :3]], [], idx.reshape(-1, 3).tolist())
            uv = me.uv_layers.new(name="uv")
            uv.data.foreach_set("uv", (v[idx][:, 6:8] / 65535).astype(np.float32).ravel())
            col = me.color_attributes.new("t", "FLOAT_COLOR", "CORNER")
            table = np.ones((6, 4), np.float32) * 0.5
            table[KNIT, :3] = tints[(k + 3) % 8]
            table[TOP, :3], table[BOTTOM, :3], table[HAIR, :3] = tints[k % 8], (0.045, 0.06, 0.10), ((0.05, 0.03, 0.02), (0.35, 0.33, 0.31))[people[k][1]]
            col.data.foreach_set("color", table[v[idx][:, 11]].ravel())
            me.normals_split_custom_set([(n[0] / 127, -n[2] / 127, n[1] / 127) for n in v[idx][:, 3:6]])
            mat = bpy.data.materials.new("m")
            mat.use_nodes = True
            nt = mat.node_tree
            b = nt.nodes["Principled BSDF"]
            b.inputs["Roughness"].default_value = 0.8
            t, a, mul = nt.nodes.new("ShaderNodeTexImage"), nt.nodes.new("ShaderNodeVertexColor"), nt.nodes.new("ShaderNodeVectorMath")
            t.image, a.layer_name, mul.operation = img, "t", "MULTIPLY"
            two = nt.nodes.new("ShaderNodeVectorMath")
            two.operation, two.inputs["Scale"].default_value = "SCALE", 2.0
            nt.links.new(t.outputs[0], mul.inputs[0])
            nt.links.new(a.outputs[0], mul.inputs[1])
            nt.links.new(mul.outputs[0], two.inputs[0])
            nt.links.new(two.outputs[0], b.inputs["Base Color"])
            nt.links.new(t.outputs[1], b.inputs["Alpha"])
            me.materials.append(mat)
            ob = bpy.data.objects.new("x", me)
            ob.location = (k * 0.95 + lod * 0.0, lod * 2.6, 0)
            bpy.context.collection.objects.link(ob)
    bpy.ops.mesh.primitive_plane_add(size=60)
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 3.0, 0.02, (0.8, 0.3, 0.4)
    bpy.context.collection.objects.link(sun)
    sc.world = bpy.data.worlds.new("w")
    sc.world.use_nodes = True
    sc.world.node_tree.nodes["Background"].inputs[0].default_value = (0.5, 0.6, 0.75, 1)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    cam.location, cam.rotation_euler, cam.data.lens = (3.3, -8.4, 2.1), (math.radians(82), 0, 0), 38
    bpy.context.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine, sc.cycles.samples, sc.cycles.use_denoising = "CYCLES", 24, False
    sc.render.resolution_x, sc.render.resolution_y = 1800, 760
    sc.render.image_settings.file_format, sc.render.filepath = "PNG", str(path)
    sc.view_settings.view_transform = "AgX"
    bpy.ops.render.render(write_still=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--data", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--preview", type=Path)
    ap.add_argument("--quality", type=int, default=68)
    ap.add_argument("--season", choices=("summer", "winter"), default="summer")
    a = ap.parse_args()
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    d = Data(a.data)
    atlas, w = Atlas(d), bone_weights(d)
    people = []
    for p in SUMMER if a.season == "summer" else WINTER:
        ps, joints = pieces(d, p, atlas, w)
        people.append((p["name"], bool(p.get("old")), joints, [assemble(ps, n, n < 300) for n in LODS]))
        print(p["name"], "tall %.2f m" % max(q["pos"][:, 1].max() for q in ps), [(len(v), len(i) // 3) for v, i in people[-1][3]], flush=True)
    a.out.mkdir(parents=True, exist_ok=True)
    file = "people" if a.season == "summer" else "people-winter"
    atlas.save(a.out / f"{file}.webp", a.quality)
    # The file: a JSON head, then for each person and level the corners (16 bytes) and the triangles (uint16).
    blob, head = b"", {"unit": UNIT, "bones": [[n, p] for n, p, _ in BONES], "people": []}
    for name, old, joints, levels in people:
        row = {"name": name, "old": int(old), "joints": np.round(joints, 4).ravel().tolist(), "lods": []}
        for v, idx in levels:
            b = np.zeros((len(v), 8), np.int16)
            b[:, 0:3] = v[:, 0:3]
            b[:, 3] = ((v[:, 3] & 255) | ((v[:, 4] & 255) << 8)).astype(np.uint16).astype(np.int16)
            b[:, 4] = v[:, 6].astype(np.uint16).astype(np.int16)
            b[:, 5] = v[:, 7].astype(np.uint16).astype(np.int16)
            b[:, 6] = (v[:, 8] | (v[:, 9] << 5) | (v[:, 11] << 10) | ((v[:, 5] < 0).astype(int) << 13)).astype(np.int16)
            b[:, 7] = v[:, 10]
            row["lods"].append([len(blob), len(v), len(idx)])
            # columns together: the same bytes, and a third less of them once gzipped
            blob += b.T.tobytes() + np.diff(idx.astype(np.int32), prepend=0).astype(np.int16).tobytes()
        head["people"].append(row)
    j = json.dumps(head, separators=(",", ":")).encode()
    j += b" " * (-len(j) % 4)
    raw = struct.pack("<I", len(j)) + j + blob
    p = dense.Packer(raw)                                        # packed as the city's own files are: web/gz.js undoes it
    p.raw(4 + len(j))
    for row in head["people"]:
        for _, nv, ni in row["lods"]:
            for c in range(8):
                p.rows(2, 1, nv, int(c in (0, 1, 2, 4, 5)))
            p.rows(2, 1, ni, 2)
    (a.out / f"{file}.bin.gz").write_bytes(gzip.compress(p.done(), 9, mtime=0))
    print("tiles", len(atlas.tiles), "bin %d KB" % ((a.out / f"{file}.bin.gz").stat().st_size // 1024), "atlas %d KB" % ((a.out / f"{file}.webp").stat().st_size // 1024))
    if a.preview:
        preview(people, a.out / f"{file}.webp", a.preview)


if __name__ == "__main__":
    main()
