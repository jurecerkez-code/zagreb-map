"""Nothing stands in the road: the mapped streets and the city's own houses, brought into agreement.

The houses are surveyed (the City's 3D model); the streets are OpenStreetMap's centre lines, drawn over aerial pictures and
given one width a class. Laid over each other a street ran into 27,000 houses. Four things were wrong, and each has its own cure:

  the line is a little off, or the street narrower than its class   relax(): the line moves to the middle of the room
      there is between the houses, at most FAR metres, and the asphalt is no wider than that room
  the house is a cafe's awning, a filling station's roof, a canopy  "open": drawn as a roof on posts, with no walls
  the way goes through the house: a passage to a yard, a garage     "arch": an opening is cut through its walls
  the house is gone, and a street runs where it stood               "gone": not drawn. Only where neither of today's two
      sources (OpenStreetMap, Microsoft's detections) has a building there, and the picture of 2022 shows none (GONE, by eye)

Trees and lamps mapped inside a house or on the asphalt step out to the kerb (at most NUDGE metres), or go.

In: a data version (tiles, roads2, veg_trees, lamps) and pipeline/overture.py's files. Out: a small version of its own that
data/current.json names as "streets_version": roads2.bin.gz, lamps.bin.gz and streets.json (web/openings.js reads it).

    uv run --with pyarrow python -m pipeline.s21_streets --src v20261110-roofs2 --dst v20261227-streets
"""
from __future__ import annotations

import argparse
import collections
import gzip
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import shapely
from shapely import STRtree

from . import city, compact, dense
from .s03_tiles import attribution
from .sources import load_sources
from .tiles_decode import parse, parts

DATA = Path("web/data")
OVERTURE = Path("data/raw/overture")
PHOTO = Path("data/raw/ortho2022")
CARS = ("motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "service")
STEP, FAR, MARGIN = 2.0, 6.0, 0.35          # metres: between samples, the most a line moves, kerb to wall
NARROW = {"service": 2.4, "pedestrian": 2.0}  # metres: no carriageway is drawn narrower than this
LANE = 2.8
NUDGE = 3.0
ROOFS = {"roof", "carport", "shelter"}      # Overture's classes for a building=* with no walls
CLOTH = {92588: "e6d8bd"}                 # the double awning before the houses at the square's north-west corner: seen in the photograph
AWNING_M2, AWNING_TOP = 160.0, 6.0          # an unmapped thing on a pedestrian street, no larger and no taller, is an awning
TODAY = 0.2                                 # share of a footprint that today's map still covers with a building
HALL_M = 30.0                               # a way that runs on longer than this inside is two gates, not a passage
GATE_M = 7.0
# A street runs through these and neither of today's sources knows them, so each was looked up in the picture of 2022
# (gids of the 2026-11-10 model). A car park, a yard or the road itself is there, or a slab no higher than a kerb's few:
GONE = {
    298077, 271565, 258506, 113936, 36588, 13065, 255789, 268689, 208540, 258505, 276301, 276229, 146885, 256530, 293556,
    13602, 35991, 121544, 148944, 256439, 115953, 148945, 294967, 159280, 122202, 115945, 295499, 14407, 256528, 158772,
    53613, 127909, 13116, 159893, 293867, 295126, 294968, 84794, 126313, 295524, 290276, 84780, 13610, 276294, 227725,
    92758, 52378, 54029, 127908,
    52098, 52099, 298298,                  # the roofs before the main square's two kiosks: web/furniture.js builds them
}
# A deck or a roof on posts over the way: a footbridge, a railway's viaduct, a filling station, a pipe bridge.
OVERHEAD = {256502, 139868, 52195, 277023, 257409, 217193, 163932, 295488, 168590, 210397, 66823, 67045, 123891, 136946, 148215, 243677}
# A house with the way going through it.
THROUGH = {118492, 118490, 165620, 146953, 146955, 268356, 28624, 290038, 136945, 89622, 168270, 254174, 153301, 117985}


# ---- what there is -------------------------------------------------------------------------------------------------

class House:
    __slots__ = ("gid", "shape", "top", "year", "flag")

    def __init__(self, gid, shape, top, year, flag):
        self.gid, self.shape, self.top, self.year, self.flag = gid, shape, top, year, flag


def houses(version: Path) -> list[House]:
    cfg = json.loads((version / "zagreb.json").read_text(encoding="utf-8"))
    packs, out = {}, []
    for t in cfg["tiles"]:
        if t["pack"] not in packs:
            packs[t["pack"]] = gzip.decompress((version / t["pack"]).read_bytes())
        tile = parse(packs[t["pack"]][t["offset"]:t["offset"] + t["length"]])
        for b in range(tile["nB"]):
            own = parts(tile, b)
            shape = outline(own[0][1]) if own else None
            if shape is not None and not shape.is_empty:
                out.append(House(int(tile["gid"][b]), shape, max(float(h) for h, _ in own), int(tile["year"][b]), int(tile["yflag"][b])))
    return out


def outline(rings):
    solid = [shapely.make_valid(shapely.Polygon(r)) for r, hole in rings if not hole and len(r) > 2]
    if not solid:
        return None
    yards = [shapely.make_valid(shapely.Polygon(r)) for r, hole in rings if hole and len(r) > 2]
    shape = shapely.union_all(solid)
    shape = shape.difference(shapely.union_all(yards)) if yards else shape
    faces = [g for g in shapely.get_parts(shape) if g.geom_type == "Polygon"]        # a sliver may leave a stray line behind
    return shape if len(faces) == shapely.get_num_geometries(shape) else shapely.multipolygons(faces) if faces else None


def local(geometries) -> np.ndarray:
    """WKB in degrees to shapes in the map's metres."""
    from pyproj import Transformer
    to = Transformer.from_crs(4326, 3765, always_xy=True)
    g = shapely.force_2d(shapely.from_wkb(np.array([bytes(b) for b in geometries], dtype=object)))

    def move(c):
        e, n = to.transform(c[:, 0], c[:, 1])
        return np.c_[e - city.ORIGIN[0], city.ORIGIN[1] - n]
    return shapely.transform(g, move)


class Today:
    """What Overture's release says now: buildings, roofs without walls, pedestrian squares, ways that pass under."""

    def __init__(self, folder: Path):
        import pyarrow.parquet as pq
        b = pq.read_table(folder / "building.parquet", columns=["geometry", "class"])
        self.built = shapely.make_valid(local(b["geometry"].to_pylist()))
        self.kind = np.array(b["class"].to_pylist(), dtype=object)
        self.tree = STRtree(self.built)
        u = pq.read_table(folder / "land_use.parquet", columns=["geometry", "class"])
        kinds = u["class"].to_pylist()
        squares = local([g for g, k in zip(u["geometry"].to_pylist(), kinds, strict=True) if k in ("pedestrian", "plaza")])
        self.squares = shapely.make_valid(squares[np.isin(shapely.get_type_id(squares), (3, 6))])
        self.square_tree = STRtree(self.squares)
        s = pq.read_table(folder / "segment.parquet", columns=["geometry", "subtype", "road_flags", "rail_flags"] if "rail_flags" in pq.read_schema(folder / "segment.parquet").names else ["geometry", "subtype", "road_flags"])
        self.ways = local(s["geometry"].to_pylist())
        self.flags = s["road_flags"].to_pylist()
        self.way_tree = STRtree(self.ways)

    def cover(self, shape) -> tuple[float, float]:
        """(share of the footprint under a building of today, share under a roof without walls)."""
        near = self.tree.query(shape, predicate="intersects")
        if not len(near):
            return 0.0, 0.0
        cut = shapely.intersection(self.built[near], shape)
        area = max(shape.area, 0.01)
        airy = np.isin(self.kind[near], list(ROOFS))
        return shapely.union_all(cut).area / area, (shapely.union_all(cut[airy]).area / area if airy.any() else 0.0)

    def named(self, shape) -> bool:
        """Does the map say what kind of a building stands here (a kiosk, a church), or only that something does?"""
        near = self.tree.query(shape, predicate="intersects")
        return any(self.kind[i] is not None and shapely.intersection(self.built[i], shape).area > (0.3 if self.kind[i] == "kiosk" else 0.5) * shape.area for i in near)

    def under(self, line) -> bool:
        """Is the way that runs along this line mapped as a tunnel, a building passage or covered there?"""
        mid = line.interpolate(0.5, normalized=True)
        a, c = (np.array(line.interpolate(t, normalized=True).coords[0]) for t in (0.4, 0.6))
        d = (c - a) / max(np.hypot(*(c - a)), 1e-9)
        best = None
        for i in self.way_tree.query(mid.buffer(4)):
            way = self.ways[i]
            off = way.distance(mid)
            if off > 4 or (best and off >= best[0]):
                continue
            t = way.project(mid)
            p, q = (np.array(way.interpolate(min(max(v, 0), way.length)).coords[0]) for v in (t - 1, t + 1))
            e = (q - p) / max(np.hypot(*(q - p)), 1e-9)
            if abs(e @ d) > 0.85:
                best = (off, i, t / max(way.length, 1e-9))
        if not best:
            return False
        for f in self.flags[best[1]] or []:
            span = f["between"] or (0, 1)
            if span[0] - 1e-6 <= best[2] <= span[1] + 1e-6 and {"is_tunnel", "is_covered", "is_indoor", "is_bridge"} & set(f["values"] or []):
                return True
        return False


# ---- the lines move to the room there is ---------------------------------------------------------------------------

class Net:
    """Every street sampled each STEP metres, a point that two ways share being one point."""

    def __init__(self, ways: list[dict]):
        at, xy, self.ways = {}, [], []

        def node(p):
            key = (round(p[0] * 20), round(p[1] * 20))
            if key not in at:
                at[key] = len(xy)
                xy.append(p)
            return at[key]
        for w in ways:
            p = w["points"][:, [0, 2]].astype(float)
            ids, own = [node(tuple(p[0]))], [True]
            for a, b in zip(p, p[1:], strict=False):
                n = max(1, int(np.ceil(np.hypot(*(b - a)) / STEP)))
                for k in range(1, n):
                    ids.append(node(tuple(a + (b - a) * k / n)))
                    own.append(False)
                ids.append(node(tuple(b)))
                own.append(True)
            self.ways.append((w, np.array(ids), np.array(own)))
        self.at, self.x = at, np.array(xy)
        n = len(self.x)
        self.half = np.zeros(n)
        for w, ids, _ in self.ways:
            self.half[ids] = np.maximum(self.half[ids], w["w"] / 2)
        e = np.concatenate([np.c_[ids[:-1], ids[1:]] for _, ids, _ in self.ways])
        e = np.unique(np.sort(e, axis=1), axis=0)
        self.edges = e[e[:, 0] != e[:, 1]]


def clearance(points: np.ndarray, shapes: np.ndarray, walls: np.ndarray, tree: STRtree, reach, but=None):
    """(point, house, metres to its wall with a minus inside, the way out) of every house within `reach`."""
    g = shapely.points(points)
    i, b = tree.query(g, predicate="dwithin", distance=reach)
    if but is not None and len(i):
        keep = ~but(i, b)
        i, b = i[keep], b[keep]
    cut = [slice(k, k + 50_000) for k in range(0, len(i), 50_000)]
    with ThreadPoolExecutor(4) as pool:
        c = list(pool.map(lambda k: shapely.get_coordinates(shapely.shortest_line(g[i[k]], walls[b[k]])).reshape(-1, 2, 2), cut))
        inside = list(pool.map(lambda k: shapely.contains(shapes[b[k]], g[i[k]]), cut))
    c = np.concatenate([np.empty((0, 2, 2)), *c])
    inside = np.concatenate([np.empty(0, bool), *inside])
    v = c[:, 0] - c[:, 1]
    d = np.hypot(v[:, 0], v[:, 1])
    out = v / np.maximum(d, 1e-6)[:, None]
    out[inside] *= -1
    return i, b, np.where(inside, -d, d), out


def relax(net: Net, shapes: np.ndarray, through: set[tuple[int, int]] = frozenset(), rounds: int = 24) -> tuple[np.ndarray, np.ndarray]:
    """(how far each sample moves, how far it is from the nearest wall then). A house pushes the line away as far as the
    asphalt would reach into it; two houses either side leave it in the middle; the moves are smoothed along the streets,
    so that a line keeps its shape and a junction stays one point. `through`: (sample, house) that pass under it."""
    walls, tree, n = shapely.boundary(shapes), STRtree(shapes), len(net.x)
    shapely.prepare(shapes)
    code = np.array(sorted(i * len(shapes) + b for i, b in through), dtype=np.int64)

    def but(i, b):
        return np.isin(i.astype(np.int64) * len(shapes) + b, code) if len(code) else np.zeros(len(i), bool)
    near = np.unique(tree.query(shapely.points(net.x), predicate="dwithin", distance=net.half + MARGIN)[0])
    i, _, d, _ = clearance(net.x[near], shapes, walls, tree, net.half[near] + MARGIN, lambda i, b: but(near[i], b))
    busy = np.zeros(n, bool)
    busy[near[i][d < net.half[near[i]] + MARGIN]] = True
    # What may move: the pushed samples and those within 12 steps of one.
    a, b = net.edges.T
    for _ in range(12):
        busy[b] |= busy[a]
        busy[a] |= busy[b]
    own = np.flatnonzero(busy)
    small = np.full(n, -1)
    small[own] = np.arange(len(own))
    e = small[net.edges]
    e = e[(e >= 0).all(1)]
    whole = np.bincount(net.edges.ravel(), minlength=n)[own]     # a neighbour that does not move holds this one back
    x, half, u = net.x[own], net.half[own], np.zeros((len(own), 2))
    for _ in range(rounds):
        i, b, d, out = clearance(x + u, shapes, walls, tree, half + MARGIN, lambda i, b: but(own[i], b))
        deep = half[i] + MARGIN - d
        k = deep > 0
        push = np.zeros_like(u)
        np.add.at(push, i[k], out[k] * deep[k, None])
        u += 0.6 * push / np.maximum(np.bincount(i[k], minlength=len(own)), 1)[:, None]
        for _ in range(3):
            s = np.zeros_like(u)
            np.add.at(s, e[:, 0], u[e[:, 1]])
            np.add.at(s, e[:, 1], u[e[:, 0]])
            u = 0.5 * u + 0.5 * s / np.maximum(whole, 1)[:, None]
        far = np.hypot(u[:, 0], u[:, 1])
        u *= np.minimum(1, FAR / np.maximum(far, 1e-9))[:, None]
    moved, room = np.zeros((n, 2)), np.full(n, 99.0)
    moved[own] = u
    i, b, d, _ = clearance(x + u, shapes, walls, tree, 8.0, lambda i, b: but(own[i], b))
    np.minimum.at(room, own[i], d)
    return moved, room


def straightened(p: np.ndarray, keep: np.ndarray, tol: float) -> np.ndarray:
    """Which points of a line are needed to stay within `tol` metres of it; those in `keep` always are."""
    need = keep.copy()
    need[[0, -1]] = True
    stack = [(a, b) for a, b in zip(np.flatnonzero(need), np.flatnonzero(need)[1:], strict=False)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        d = p[b] - p[a]
        long = np.hypot(*d)
        v = p[a + 1:b] - p[a]
        off = np.abs(v[:, 0] * d[1] - v[:, 1] * d[0]) / long if long > 1e-6 else np.hypot(v[:, 0], v[:, 1])
        k = int(np.argmax(off))
        if off[k] > tol:
            need[a + 1 + k] = True
            stack += [(a, a + 1 + k), (a + 1 + k, b)]
    return need


def widths(room: np.ndarray, full: float, cls: str) -> np.ndarray:
    """The asphalt's width at each sample of a way: its class's, or what the houses leave, in half metres and calm."""
    least = min(NARROW.get(cls, LANE), full)
    w = np.clip(2 * (room - 0.15), least, full)
    n = len(w)
    w = np.array([w[max(0, k - 4):k + 5].min() for k in range(n)])
    w = np.floor(w * 2) / 2
    # No stretch shorter than 16 m of its own: it takes the narrower of its neighbours, or stays the narrower itself.
    out = w.copy()
    k = 0
    while k < n:
        e = k
        while e < n and w[e] == w[k]:
            e += 1
        if e - k < 8 and n > 8:
            beside = [w[k - 1]] if k else []
            beside += [w[e]] if e < n else []
            lower = [v for v in beside if v < w[k]]
            if lower:
                out[k:e] = max(lower)
        k = e
    return np.maximum(out, least)


def redrawn(net: Net, moved: np.ndarray, room: np.ndarray, junction: np.ndarray) -> list[dict]:
    """The ways again: moved, only as many points as the shape takes, and cut where the width changes."""
    out = []
    for w, ids, own in net.ways:
        if not moved[ids].any() and (room[ids] >= w["w"] / 2 + 0.1).all():
            out.append({**w, "xz": net.x[ids[own]]})
            continue
        p = net.x[ids] + moved[ids]
        wide = widths(room[ids], w["w"], w["cls"])
        still = own & (np.hypot(*moved[ids].T) < 0.02)
        cuts = [0, *(np.flatnonzero(np.diff(wide)) + 1), len(ids) - 1]
        need = straightened(p, still | junction[ids], 0.08)
        for a, b in zip(cuts, cuts[1:], strict=False):
            if b <= a:
                continue
            pick = np.unique(np.r_[a, a + np.flatnonzero(need[a:b + 1]), b])
            out.append({**w, "w": float(wide[a]), "xz": p[pick]})
    return out


# ---- the houses that a way still goes through ----------------------------------------------------------------------

def runs_in(line, shape) -> list:
    """The stretches of a line inside a house, longer than a metre."""
    cut = shapely.intersection(line, shape)
    got = [g for g in shapely.get_parts(cut) if g.geom_type == "LineString"]
    if len(got) > 1:
        got = [g for g in shapely.get_parts(shapely.line_merge(shapely.MultiLineString(got))) if g.geom_type == "LineString"]
    return [g for g in got if g.length > 1.0]


def mouths(run, line, shape, old: bool, top: float, wide: float) -> list[dict]:
    """A run through a house as openings: {pts, w, h, old, shut}: one passage, or a gate at each end of a long hall."""
    walls = shape.boundary
    p = np.array(run.coords)
    ends = [walls.distance(shapely.Point(q)) < 0.06 for q in (p[0], p[-1])]
    if not any(ends):
        return []
    high = min(4.2 if wide > 3 else 3.4, top - 0.5)
    if high < 2.1:
        return []
    base = {"w": round(min(wide, 3.6), 1), "h": round(high, 1), "old": old}
    if all(ends) and run.length <= HALL_M:
        q = p[straightened(p, np.zeros(len(p), bool), 0.25)]
        return [{**base, "pts": q, "shut": False}]
    out = []
    for k, at_wall in enumerate(ends):
        if at_wall:
            deep = min(GATE_M, run.length * 0.45 if all(ends) else run.length)
            a, b = (run.interpolate(0), run.interpolate(deep)) if k == 0 else (run.interpolate(run.length), run.interpolate(run.length - deep))
            if deep > 1.5:
                out.append({**base, "pts": np.array([a.coords[0], b.coords[0]]), "shut": True})
    return out


def on_posts(cover: float, airy: float) -> bool:
    """Is what the map has there a roof on posts? A tram stop's is drawn smaller than the photograph measured it."""
    return airy > 0.5 or (airy > 0.3 and cover - airy < 0.1)


def judge(run, cls: str, house: House, cover: float, airy: float, under: bool, line) -> str:
    """What a house with a way through it is: "open", "arch", or "look" where only the picture can tell."""
    if house.gid in THROUGH:
        return "arch"
    area = house.shape.area
    ends = [house.shape.boundary.distance(shapely.Point(q)) < 0.06 for q in (run.coords[0], run.coords[-1])]
    if on_posts(cover, airy):
        return "open"
    if cls == "pedestrian" and cover < TODAY and house.top < AWNING_TOP and area < AWNING_M2:
        return "open"
    if under:
        return "arch"
    if cover > 0.6:
        return "arch" if house.top >= 3.2 or not all(ends) else "open"
    if all(ends) and house.top < 5.5 and area < AWNING_M2:
        return "open"
    if not all(ends):
        return "arch"                                          # a drive that ends in a garage
    return "look"


# ---- trees and lamps -----------------------------------------------------------------------------------------------

def stepped_out(xy: np.ndarray, shapes: np.ndarray, tree: STRtree, roads: np.ndarray, half: np.ndarray, road_tree: STRtree, gap: float):
    """Where each point stands once it is off the asphalt and out of the houses: (points, which cannot)."""
    out, walls = xy.astype(float).copy(), shapely.boundary(shapes)
    most = half.max() + gap
    # Only those that stand wrong are touched.
    todo = np.zeros(len(xy), bool)
    todo[tree.query(shapely.points(xy), predicate="within")[0]] = True
    i, r = road_tree.query(shapely.points(xy), predicate="dwithin", distance=most)
    todo[i[shapely.distance(shapely.points(xy[i]), roads[r]) < half[r] - 0.1]] = True
    own = np.flatnonzero(todo)
    p = out[own]
    for _ in range(14):
        i, b, d, away = clearance(p, shapes, walls, tree, 0.5)
        k = d < 0.4
        push, n = np.zeros_like(p), np.zeros(len(p))
        np.add.at(push, i[k], away[k] * (0.45 - d[k, None]))
        np.add.at(n, i[k], 1)
        g = shapely.points(p)
        i, r = road_tree.query(g, predicate="dwithin", distance=most)
        c = shapely.get_coordinates(shapely.shortest_line(g[i], roads[r])).reshape(-1, 2, 2)
        v = c[:, 0] - c[:, 1]
        d = np.hypot(v[:, 0], v[:, 1])
        k = (d < half[r] + gap - 0.05) & (d > 1e-3)
        np.add.at(push, i[k], v[k] / d[k, None] * (half[r[k]] + gap - d[k])[:, None])
        np.add.at(n, i[k], 1)
        if not n.any():
            break
        p += push / np.maximum(n, 1)[:, None]
    g = shapely.points(p)
    bad = np.zeros(len(p), bool)
    bad[tree.query(g, predicate="within")[0]] = True
    i, r = road_tree.query(g, predicate="dwithin", distance=most)
    bad[i[shapely.distance(g[i], roads[r]) < half[r] - 0.05]] = True
    bad |= np.hypot(*(p - xy[own]).T) > NUDGE + half.max()
    out[own] = p
    stuck = np.zeros(len(xy), bool)
    stuck[own[bad]] = True
    return out, own, stuck


# ---- the photograph, for the eye -----------------------------------------------------------------------------------

def mean_colour(shape, cache={}) -> str | None:  # noqa: B006
    """The colour the picture of 2022 shows inside a footprint, as rrggbb; None outside the city's sheets."""
    from PIL import Image, ImageDraw
    x, z = shape.centroid.x, shape.centroid.y
    key = (int(np.floor(x / 1024)), int(np.floor(z / 1024)))
    if key not in cache:
        f = PHOTO / f"1024_1024_{key[0]}_{key[1]}.jpg"
        cache[key] = Image.open(f).convert("RGB") if f.exists() else None
    im = cache[key]
    if im is None:
        return None
    r = im.width / 1024
    x0, z0, x1, z1 = shape.buffer(-0.5).bounds if not shape.buffer(-0.5).is_empty else shape.bounds
    box = [int(v) for v in ((x0 - key[0] * 1024) * r, (z0 - key[1] * 1024) * r, (x1 - key[0] * 1024) * r + 1, (z1 - key[1] * 1024) * r + 1)]
    box = [max(0, box[0]), max(0, box[1]), min(im.width, box[2]), min(im.height, box[3])]
    if box[2] <= box[0] or box[3] <= box[1]:
        return None
    mask = Image.new("1", (box[2] - box[0], box[3] - box[1]))
    for part in shapely.get_parts(shape):
        if part.geom_type == "Polygon":
            ImageDraw.Draw(mask).polygon([((a - key[0] * 1024) * r - box[0], (b - key[1] * 1024) * r - box[1]) for a, b in part.exterior.coords], fill=1)
    px = np.asarray(im.crop(box))[np.asarray(mask)]
    if len(px) < 4:
        return None
    light = px[px.sum(1) >= np.percentile(px.sum(1), 40)]        # the sunlit part of it
    return "".join(f"{int(v):02x}" for v in np.median(light, axis=0))


def awnings(all_houses: list[House], shapes, tree, today: Today, streets: np.ndarray, known: set[int]) -> set[int]:
    """Low things that today's map does not know, on a pedestrian square or against another awning: awnings as well."""
    zone = STRtree(streets)
    out = set(known)
    maybe = {}
    for q, b in zip(*tree.query(np.r_[today.squares, streets], predicate="dwithin", distance=5.0), strict=True):
        h = all_houses[b]
        if b in out or b in maybe or not 1.5 < h.top < AWNING_TOP + (h.shape.area < 60) or not 5 < h.shape.area < AWNING_M2 or h.year > 0:
            continue
        shape = h.shape
        on = shapely.union_all(shapely.intersection(today.squares[today.square_tree.query(shape, predicate="intersects")], shape)).area
        maybe[b] = today.cover(shape)[0] < TODAY
        if on > 0.6 * shape.area and shape.area < 60 and not today.named(shape):
            maybe[b] = True                                  # out on a square, and at most an outline traced off a picture
        if not maybe[b]:
            continue
        if on > 0.5 * shape.area or len(zone.query(shape.centroid, predicate="dwithin", distance=3.0)):
            if h.top < AWNING_TOP:
                out.add(b)
    grew = True
    while grew:
        grew = False
        for b, unknown in maybe.items():
            if unknown and b not in out and any(int(o) in out for o in tree.query(shapes[b], predicate="dwithin", distance=0.6)):
                out.add(b)
                grew = True
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--src", required=True)
    ap.add_argument("--dst", required=True)
    ap.add_argument("--look", type=Path, help="write what only the picture can tell here, as JSON")
    args = ap.parse_args(argv)
    src, dst = DATA / args.src, DATA / args.dst
    cfg = json.loads((src / "zagreb.json").read_text(encoding="utf-8"))
    all_houses, today = houses(src), Today(OVERTURE)
    shapes = np.array([h.shape for h in all_houses], dtype=object)
    tree, gone = STRtree(shapes), {b for b, h in enumerate(all_houses) if h.gid in GONE}
    ways = compact.read_roads2(cfg["roads2"], gzip.decompress((src / "roads2.bin.gz").read_bytes()))
    print(f"{len(all_houses):,} houses, {len(ways):,} ways", flush=True)

    # Roofs without walls, wherever they stand: a street may well run under them.
    b, o = today.tree.query(shapes, predicate="intersects")
    near = np.unique(b[np.isin(today.kind[o], list(ROOFS))])
    airy = {int(b) for b in near if on_posts(*today.cover(shapes[b]))} | {b for b, h in enumerate(all_houses) if h.gid in OVERHEAD}
    walks = [w for w in ways if w["cls"] == "pedestrian" and len(w["points"]) > 1]
    awning = awnings(all_houses, shapes, tree, today, np.array([shapely.LineString(w["points"][:, [0, 2]].astype(float)) for w in walks], dtype=object), set())
    awning -= airy
    awning |= {b for b, h in enumerate(all_houses) if h.gid in CLOTH}

    # Ways mapped as going under or through the house they cross are not pushed out of it.
    drive = [w for w in ways if w["cls"] in CARS or w["cls"] == "pedestrian"]
    drive = [w for w in drive if len(w["points"]) > 1]
    lines = np.array([shapely.LineString(w["points"][:, [0, 2]].astype(float)) for w in drive], dtype=object)
    net, through = Net(drive), set()
    passed = collections.defaultdict(set)
    for w, b in zip(*tree.query(lines, predicate="intersects"), strict=True):
        if b in gone or b in airy or (b in awning and drive[w]["cls"] != "pedestrian"):
            passed[w].add(int(b))
        elif b not in awning and any(today.under(r) for r in runs_in(lines[w], shapes[b])):
            passed[w].add(int(b))
    for w, own in passed.items():
        through |= {(int(i), b) for i in net.ways[w][1] for b in own}
    moved, room = relax(net, shapes, through)
    ends = collections.Counter(int(i) for _, ids, _ in net.ways for i in (ids[0], ids[-1]))
    junction = np.zeros(len(net.x), bool)
    count = np.bincount(np.concatenate([np.unique(ids) for _, ids, _ in net.ways]), minlength=len(net.x))
    junction[(count > 1)] = True
    junction[[i for i in ends]] = True
    print(f"moved {(np.hypot(*moved.T) > 0.3).mean():.1%} of the samples, {(np.hypot(*moved.T) > 2).mean():.1%} by more than 2 m", flush=True)

    streets = redrawn(net, moved, room, junction)
    # What does not carry cars keeps its line, but for the points it shares with a street.
    for w in ways:
        if w["cls"] in CARS or w["cls"] == "pedestrian":
            continue
        p = w["points"][:, [0, 2]].astype(float)
        for k, q in enumerate(p):
            i = net.at.get((round(q[0] * 20), round(q[1] * 20)))
            if i is not None:
                p[k] = q + moved[i]
        streets.append({**w, "xz": p})

    # What a street still goes through.
    kinds: dict[int, str] = {b: "open" for b in airy | awning} | {b: "gone" for b in gone}
    arches, look = [], collections.defaultdict(list)
    rail = [s for s in streets if s["cls"] == "tram" and len(s["xz"]) > 1]
    after = [s for s in streets if (s["cls"] in CARS or s["cls"] == "pedestrian") and len(s["xz"]) > 1] + rail
    al = np.array([shapely.LineString(s["xz"]) for s in after], dtype=object)
    for w, b in zip(*tree.query(al, predicate="intersects"), strict=True):
        if kinds.get(int(b)) in ("open", "gone"):
            continue
        h, cls = all_houses[b], after[w]["cls"]
        for run in runs_in(al[w], h.shape):
            deep = max(h.shape.boundary.distance(run.interpolate(t, normalized=True)) for t in (0.25, 0.5, 0.75))
            if deep < 0.8:
                continue
            cover, roofed = today.cover(h.shape)
            what = judge(run, cls, h, cover, roofed, cls != "tram" and today.under(run), al[w])
            if what == "open":
                kinds[int(b)] = "open"
            elif what == "look":
                look[int(b)].append((cls, round(run.length, 1)))
            else:
                old = 0 < h.year < 1919 or (h.year <= 0 and np.hypot(h.shape.centroid.x, h.shape.centroid.y) < 1900 and h.top > 7)
                wide = 3.4 if cls == "tram" else min(after[w]["w"], 3.6) if cls != "pedestrian" else 3.0
                arches += [{"gid": h.gid, "b": int(b), **m} for m in mouths(run, al[w], h.shape, bool(old), h.top, wide)]
    arches = [a for a in arches if kinds.get(a["b"]) not in ("open", "gone")]
    print(f"open {sum(k == 'open' for k in kinds.values())} (roofs {len(airy)}, awnings {len(awning)}), arches {len(arches)}, gone {len(gone)}, to look at {len(look)}", flush=True)

    # Trees and lamps.
    solid = np.array([s for b, s in enumerate(shapes) if kinds.get(b) not in ("open", "gone")], dtype=object)
    solid_tree = STRtree(solid)
    shapely.prepare(solid)
    carry = [(s, line) for s, line in zip(after, al, strict=True) if s["cls"] in CARS]
    roads, half = np.array([line for _, line in carry], dtype=object), np.array([s["w"] / 2 for s, _ in carry])
    road_tree = STRtree(roads)
    trees = np.frombuffer(dense.read(src / "veg_trees.bin"), "<f4").reshape(-1, 3)[:, [0, 2]].astype(float)
    # A crown through a cloth is as wrong as one through a tiled roof.
    firm = np.array([s for b, s in enumerate(shapes) if kinds.get(b) != "gone"], dtype=object)
    shapely.prepare(firm)
    stand, own, stuck = stepped_out(trees, firm, STRtree(firm), roads, half, road_tree, 0.8)
    moves = [[int(i), None] if stuck[i] else [int(i), round(float(stand[i, 0] - trees[i, 0]), 1), round(float(stand[i, 1] - trees[i, 1]), 1)] for i in own]
    lamps = np.frombuffer(dense.read(src / "lamps.bin.gz"), "<f4").reshape(-1, 2)
    lit, own_l, dark = stepped_out(lamps, solid, solid_tree, roads, half, road_tree, 0.5)
    # One that finds no kerb stands on the strip between two carriageways that are drawn as one: it stays there, unless
    # that is a lane's middle.
    i, r = road_tree.query(shapely.points(lamps[dark]), predicate="dwithin", distance=half.max())
    middle = np.zeros(int(dark.sum()), bool)
    middle[i[shapely.distance(shapely.points(lamps[dark][i]), roads[r]) < 0.5 * half[r]]] = True
    middle[solid_tree.query(shapely.points(lamps[dark]), predicate="within")[0]] = True
    at = np.flatnonzero(dark)
    lit[at[~middle]] = lamps[at[~middle]]
    dark[at[~middle]] = False
    print(f"trees: {len(own)} stood wrong, {int(stuck.sum())} of them go; lamps: {len(own_l)}, {int(dark.sum())} go", flush=True)

    dst.mkdir(parents=True, exist_ok=True)
    doc = compact.write_roads2(dst, streets, [np.c_[s["xz"][:, 0], np.zeros(len(s["xz"])), s["xz"][:, 1]] for s in streets],
                               cfg["roads2"]["classes"], metadata={k: cfg["roads2"][k] for k in ("licence", "groups", "network")})
    (dst / "lamps.bin.gz").write_bytes(gzip.compress(lit[~dark].astype("<f4").tobytes(), 9, mtime=0))
    paint = {b: CLOTH.get(all_houses[b].gid) or mean_colour(shapes[b]) for b, k in kinds.items() if k == "open"}
    out = {
        "source": "OpenStreetMap contributors, ODbL; Overture Maps 2026-12-16.0; Grad Zagreb, 3D model and orthophoto 2022",
        "credit": [a for a in attribution(load_sources()) if a["id"] in ("overture", "overture_places")],      # the shops' names too (s35_signs)
        "roads2": doc,
        "open": {str(all_houses[b].gid): [int(b in awning), paint[b]] for b, k in sorted(kinds.items()) if k == "open"},
        "gone": sorted(all_houses[b].gid for b in gone),
        "arches": [[a["gid"], a["w"], a["h"], int(a["old"]), int(a["shut"]), *(round(float(v), 2) for v in a["pts"].ravel())] for a in arches],
        "trees": moves,
    }
    (dst / "streets.json").write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print({f.name: f.stat().st_size for f in dst.iterdir()}, f"ways {len(streets):,}, points {doc['count']:,}", flush=True)
    if args.look:
        args.look.write_text(json.dumps({all_houses[b].gid: v for b, v in look.items()}))


if __name__ == "__main__":
    main()
