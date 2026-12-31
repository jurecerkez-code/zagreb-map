"""The roofs of the houses past the centre.

The tiles of the centre carry every house's own roof out of the City's 3D model (s02_lod2). The other 401 tiles were
left with one height a house, the lowest of the steps the model's roof had been cut into: a tower of 53 m on a shop of
3 m stood there as a slab of 3 m, and a town of pitched roofs as boxes. The steps themselves are still at hand, in the
version before (v20261110-compact): each is the outline of what of the roof stands at or above a level, and its mean height.

This step reads the roof back out of them. What rises straight up (a tower on its podium) stays a part of its own. What
slopes becomes one or more ridges: a house's outline is covered with the rectangles that fit in it, each gets a gable, a
hip or one single slope, and of all that could be the one is taken that comes closest to the steps. How steep follows
from two measured numbers, the roof's mean height and its highest point; nothing is taken from a rule of thumb. A house
with a single step tells how much its roof rises (highest less mean) but not which way: its ridge runs along the longer
side, and that is a guess.

s42_town writes the tiles into a version. How near it comes: on 3,477 houses of the centre, whose roofs the model has, the
mean height is within 0.23 m for half of them, 0.49 m for three in four and 0.75 m for nine in ten (one height a house:
0.35, 1.19 and 4.26 m).
"""
from __future__ import annotations

import gzip
import json
import math
import struct
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import shapely

from . import dense
from .tiles_decode import MAGIC3, parse

DATA = Path("web/data")
STEPS = "v20261110-compact"          # the version that still has the steps
REAL = "v20261231-dense"             # and the one the map shows, with the centre's own roofs
SMALL = 300.0                        # m2: under it the model's roofs were cut every 3 m, over it every 2 m (zagreb_lod2)
SHEER = 1.25                         # a step this many times the cut's height is a wall, not a slope
STEEP = 1.5                          # rise over run: past it the highest point is a chimney or a cross, not the ridge
LEVEL = 0.12                         # under it a roof is flat
TALL, SPIRE = 23.0, 0.6              # m up, only what is as steep as a spire is a slope: blocks of flats have lift houses
APART = 0.3                          # metres of error a house must save to be told as two blocks, and one past SMALL
APART_BIG = 0.18
LEAST = 18.0                         # m2: smaller than that a roof is flat
GABLE, HIP, LEAN, WHOLE = 0, 1, 2, 16  # web/gables.js
WING = 8


class House:
    """One house on a grid turned the way its walls run."""

    def __init__(self, rings: list) -> None:
        self.shape = area_of(rings)
        self.area = self.shape.area
        pts = np.concatenate([c for c, _ in rings])
        edges = np.concatenate([np.roll(c, -1, 0) - c for c, _ in rings])
        length = np.hypot(*edges.T)
        way = np.arctan2(edges[:, 1], edges[:, 0])
        self.turn = math.atan2(float((length**2 * np.sin(4 * way)).sum()), float((length**2 * np.cos(4 * way)).sum())) / 4
        self.mid = (pts.min(0) + pts.max(0)) / 2
        p = self.into(pts)
        self.lo, self.hi = p.min(0), p.max(0)
        self.cell = min(1.0, max(0.35, math.sqrt(self.area) / 32))
        n = np.maximum(1, np.ceil((self.hi - self.lo) / self.cell).astype(int))
        self.us = self.lo[0] + (np.arange(n[0]) + 0.5) * self.cell
        self.vs = self.lo[1] + (np.arange(n[1]) + 0.5) * self.cell
        self.u, self.v = np.meshgrid(self.us, self.vs, indexing="ij")
        self.at = self.out(np.stack([self.u.ravel(), self.v.ravel()], 1))
        self.corners = p

    def into(self, p: np.ndarray) -> np.ndarray:
        c, s = math.cos(self.turn), math.sin(self.turn)
        q = p - self.mid
        return np.stack([q[:, 0] * c + q[:, 1] * s, -q[:, 0] * s + q[:, 1] * c], 1)

    def out(self, p: np.ndarray) -> np.ndarray:
        c, s = math.cos(self.turn), math.sin(self.turn)
        return np.stack([p[:, 0] * c - p[:, 1] * s, p[:, 0] * s + p[:, 1] * c], 1) + self.mid

    def mask(self, shape) -> np.ndarray:
        return shapely.contains_xy(shape, self.at[:, 0], self.at[:, 1]).reshape(self.u.shape)


def area_of(rings: list):
    """A part's rings, each with its holes, as one shape."""
    return shapely.union_all([shapely.make_valid(shapely.Polygon(c, holes)) for c, holes in rings if len(c) > 2])


def lines(values: np.ndarray, gap: float = 0.7, most: int = 13) -> np.ndarray:
    """Where the walls run: the corners' places along one side, those a hand apart taken together."""
    v = np.sort(values)
    groups = np.split(v, np.flatnonzero(np.diff(v) > gap) + 1)
    at = np.array([g.mean() for g in groups])
    at[0], at[-1] = v[0], v[-1]
    if len(at) > most:
        weight = np.array([len(g) for g in groups])
        weight[0] = weight[-1] = 1 << 20
        at = at[np.sort(np.argsort(-weight, kind="stable")[:most])]
    return at


def rectangles(house: House, mask: np.ndarray) -> list[tuple[float, float, float, float]]:
    """The rectangles that cover the shape between them, the largest first: each lies in it, along its walls."""
    if not mask.any():
        return []
    shape = house.into(shapely.get_coordinates(house.shape)) if mask is None else house.corners
    a, b = lines(shape[:, 0]), lines(shape[:, 1])
    if len(a) < 2 or len(b) < 2:
        return []
    c = house.cell

    def sums(m):
        s = np.zeros((m.shape[0] + 1, m.shape[1] + 1))
        s[1:, 1:] = m.cumsum(0).cumsum(1)
        return s

    ia = np.clip(np.round((a - house.lo[0]) / c).astype(int), 0, mask.shape[0])
    ib = np.clip(np.round((b - house.lo[1]) / c).astype(int), 0, mask.shape[1])
    i0, i1 = np.triu_indices(len(a), 1)
    j0, j1 = np.triu_indices(len(b), 1)
    i0, j0 = (q.ravel() for q in np.meshgrid(i0, j0, indexing="ij"))
    i1, j1 = (q.ravel() for q in np.meshgrid(i1, j1, indexing="ij"))

    def held(s):
        return s[ia[i1], ib[j1]] - s[ia[i0], ib[j1]] - s[ia[i1], ib[j0]] + s[ia[i0], ib[j0]]

    size = (ia[i1] - ia[i0]) * (ib[j1] - ib[j0])
    full = held(sums(mask))
    narrow = np.minimum(a[i1] - a[i0], b[j1] - b[j0])
    fits = (size > 0) & (full >= 0.93 * size) & (narrow >= 2.4)
    if not fits.any():
        return []
    left, out, total = mask.copy(), [], mask.sum()
    while len(out) < 4:
        fresh = np.where(fits, held(sums(left)), 0)
        k = int(np.argmax(fresh * 1e4 - size))
        if fresh[k] < max(0.09 * total, 6.0 / c**2) and out:
            break
        if fresh[k] <= 0:
            break
        out.append((float(a[i0[k]]), float(a[i1[k]]), float(b[j0[k]]), float(b[j1[k]])))
        left[ia[i0[k]]:ia[i1[k]], ib[j0[k]]:ib[j1[k]]] = False
        if left.sum() < 0.05 * total:
            break
    return out


def drop(house: House, rect: tuple, along: int, kind: int, side: int = 1) -> tuple[np.ndarray, float]:
    """How far below its ridge a roof over the rectangle lies, in metres of run, and the same at its eaves."""
    a0, a1, b0, b1 = rect
    p, q, l0, l1, w0, w1 = (house.u, house.v, a0, a1, b0, b1) if along == 0 else (house.v, house.u, b0, b1, a0, a1)
    half = (w1 - w0) / 2
    if kind == LEAN:
        return (w1 - q if side > 0 else q - w0), 2 * half
    d = np.abs(q - (w0 + w1) / 2)
    if kind == HIP:
        d = np.maximum(d, np.abs(p - (l0 + l1) / 2) - max(0.0, (l1 - l0) / 2 - half))
    return d, half


def covers(house: House, rect: tuple, more: float) -> np.ndarray:
    a0, a1, b0, b1 = rect
    return (house.u >= a0 - more) & (house.u <= a1 + more) & (house.v >= b0 - more) & (house.v <= b1 + more)


def ways(house: House, mask: np.ndarray, single: bool):
    """The roofs that could stand on the shape: (wings, metres of run below the ridge at every cell)."""
    rects = rectangles(house, mask)
    if not rects:
        return
    first = rects[0]
    sides = (first[1] - first[0], first[3] - first[2])
    long = 0 if sides[0] >= sides[1] else 1
    for along in ((long,) if single else (long, 1 - long)):
        for kind in ((GABLE,) if single else (GABLE, HIP)):
            d, half = drop(house, first, along, kind)
            deep = np.where(covers(house, first, 0.8 if len(rects) > 1 else 1e9), d, half + (0 if len(rects) > 1 else 1e9))
            deep = np.minimum(deep, half + 1.2) if len(rects) == 1 else np.minimum(deep, half)
            wings = [(first, along, kind, 0.0, half)]
            for r in rects[1:]:
                # A wing runs the way it leaves the first one, as steep and from the same eaves, never higher.
                past = (max(0.0, first[0] - r[0]) + max(0.0, r[1] - first[1]), max(0.0, first[2] - r[2]) + max(0.0, r[3] - first[3]))
                way = 0 if past[0] > past[1] else 1
                e, h = drop(house, r, way, kind)
                h = min(h, half)
                e = np.clip(e + half - h, half - h, half)
                deep = np.where(covers(house, r, 0.8), np.minimum(deep, e), deep)
                wings.append((r, way, kind, half - h, h))
            yield wings, deep
    if not single and len(rects) == 1:
        for along in (0, 1):
            for side in (1, -1):
                d, run = drop(house, first, along, LEAN, side)
                yield [(first, along, LEAN if side > 0 else LEAN + 1, 0.0, run)], np.clip(d, 0, run)


def sloped(house: House, mask: np.ndarray, seen: np.ndarray, steps: np.ndarray, top: float, single: bool, play: float):
    """The best of the roofs over `mask`, judged where it can be seen: (error in metres, wings with their heights). A step
    is the mean of a slope `play` metres up and down from it, so within that nothing is wrong."""
    mean = float(steps[seen].mean())
    best = (float(np.abs(steps[seen] - mean).mean()) + 0.5 * max(0.0, top - mean), mean, None)
    if top - mean < 0.25 or mask.sum() * house.cell**2 < LEAST:
        return best
    for wings, deep in ways(house, mask, single):
        run = float(deep[seen].mean())
        if run <= 0:
            continue
        pitch = (top - mean) / run
        if pitch < LEVEL or (mean > TALL and (pitch < SPIRE or seen.sum() * house.cell**2 > 150)):
            continue
        if single and len(wings) > 1 and house.area > 2 * SMALL and pitch < 2 * LEVEL:       # a shop's level roof with something on it
            continue
        ridge = top if pitch <= STEEP else mean + STEEP * run
        pitch = min(pitch, STEEP)
        wrong = np.abs(ridge - pitch * deep[seen] - steps[seen])
        off = float(np.maximum(0, wrong - play).mean()) + 0.15 * float(wrong.mean())
        off += {GABLE: 0.0, HIP: 0.04}.get(wings[0][2], 0.1)              # of two alike the plain one
        if best[2] is None or off < best[0]:
            best = (off, mean, [(r, along, kind, ridge - pitch * low, ridge - pitch * (low + run_)) for r, along, kind, low, run_ in wings])
    return best


def fit(bands: list, highest: float) -> list[dict]:
    """A house's parts from the ground up: {"rings", "height", "wings"}; the first is its outline. Heights are metres above
    the house's ground, wings (ax, az, bx, bz, half width, ridge, eaves, kind) with the ridge's line in the map's metres."""
    house = House(bands[0][1])
    shapes = [house.shape] + [area_of(r) for _, r in bands[1:]]
    masks = [house.mask(s) for s in shapes]
    heights = [h for h, _ in bands]
    step = 3.0 if house.area < SMALL else 2.0
    if len(heights) > 1 and house.area >= SMALL:
        step = max(step, (max(highest, heights[-1]) - heights[0]) / 14)
    if highest > heights[-1] + step:                          # the last step holds everything up to the next cut: that is another house's
        highest = heights[-1]
    steps = np.full(house.u.shape, heights[0])
    for h, m in zip(heights[1:], masks[1:], strict=True):
        steps[m] = h
    n = len(bands)

    def solve(lo: int, hi: int, deep: int):
        """Steps lo to hi - 1 as one block or several: (error times cells, blocks)."""
        seen = masks[lo] & ~masks[hi] if hi < n else masks[lo]
        if not seen.any():
            return 0.0, [(lo, heights[lo], None)]
        cells = int(seen.sum())
        inner = np.diff(heights[lo:hi])
        top = max(highest, heights[-1]) if hi == n else heights[hi - 1] + (0.5 * float(inner[-1]) if len(inner) and inner[-1] <= SHEER * step else 0.0)
        best = None
        if not len(inner) or inner.max() <= SHEER * step or (inner <= SHEER * step).all():
            off, mean, wings = sloped(house, masks[lo], seen, steps, top, hi - lo == 1, 0.4 * step)
            best = off * cells, [(lo, mean, wings)]
        if hi - lo > 1 and deep < 4:
            at = np.argsort(-inner)[:3] + lo + 1
            for k in at:
                a, b = solve(lo, int(k), deep + 1), solve(int(k), hi, deep + 1)
                cost = a[0] + b[0] + (APART if house.area < SMALL else APART_BIG) * cells
                if best is None or cost < best[0]:
                    best = cost, a[1] + b[1]
        if best is None:
            mean = float(steps[seen].mean())
            best = float(np.abs(steps[seen] - mean).sum()), [(lo, mean, None)]
        return best

    _, blocks = solve(0, n, 0)
    out = []
    for k, mean, wings in blocks:
        rings = bands[k][1]
        part = {"rings": rings, "height": mean, "wings": [], "whole": False}
        for (a0, a1, b0, b1), along, kind, ridge, eaves in wings or []:
            mid_a, mid_b = (a0 + a1) / 2, (b0 + b1) / 2
            line = [(a0, mid_b), (a1, mid_b)] if along == 0 else [(mid_a, b0), (mid_a, b1)]
            half = ((b1 - b0) if along == 0 else (a1 - a0)) / 2
            part["whole"] = len(wings) == 1 and len(rings) == 1 and not rings[0][1] and (a1 - a0) * (b1 - b0) > 0.7 * shapes[k].area
            if kind >= LEAN:                                  # its high side lies to the left of the line, z running south
                line = line if (kind == LEAN) == (along == 1) else line[::-1]
                kind = LEAN
            (ax, az), (bx, bz) = house.out(np.array(line))
            part["wings"].append((ax, az, bx, bz, half, ridge, eaves, kind))
        if part["wings"]:
            part["height"] = min(w[6] for w in part["wings"])
        out.append(part)
    return out


def table(part: dict, corner: tuple[float, float]) -> np.ndarray:
    """A part's wings as the tile holds them (web/gables.js wingOf): decimetres, told from the middle of the outline."""
    rows = np.zeros((len(part["wings"]), WING), np.int64)
    if not len(rows):
        return rows
    xz = np.concatenate([np.rint((np.concatenate([c, *holes]) - corner) * 10) for c, holes in part["rings"]]).astype(np.int64)
    mid = np.floor_divide(xz.min(0) + xz.max(0), 2)
    level = round(part["height"] * 10)
    for i, (ax, az, bx, bz, half, ridge, eaves, kind) in enumerate(part["wings"]):
        a, b = (np.array(p) * 10 - np.array(corner) * 10 for p in ((ax, az), (bx, bz)))
        rows[i] = (*np.rint((a + b) / 2 - mid), *np.rint((b - a) / 2), max(1, round(half * 10)), round((ridge - eaves) * 10), round(eaves * 10) - level, kind | (WHOLE if part["whole"] else 0))
    return rows


def pack(real: dict, corner: tuple[float, float], parts: list[list[dict]]) -> bytes:
    """A tile of the third kind (web/tile.js): a house's facts as they were, its parts and the wings of their roofs."""
    n = real["nB"]
    part_start, heights, ring_start, vert_start, holes, verts, wings, rows = [0], [], [0], [0], [], [], [], []
    for house in parts:
        for part in house:
            heights.append(round(part["height"], 1))
            for c, inner in part["rings"]:
                for k, ring in enumerate((c, *inner)):
                    verts.append(np.rint((ring - corner) * 10).astype("<i2"))
                    holes.append(int(k > 0))
                    vert_start.append(vert_start[-1] + len(ring))
            ring_start.append(len(holes))
            mine = table(part, corner)
            wings.append(len(mine))
            rows.append(mine)
        part_start.append(len(heights))
    even = lambda b: b + b"\0" * (-len(b) % 4)                                         # noqa: E731
    v, w = np.concatenate(verts), np.concatenate(rows)
    if np.abs(w).max(initial=0) > 32767:
        raise ValueError("a wing lies too far from its house")
    out = struct.pack("<5I2f", MAGIC3, n, len(heights), len(holes), len(v), *corner)
    for name, kind in (("gid", "<u4"), ("year", "<i2"), ("yflag", "u1"), ("period", "u1"), ("floors", "u1"), ("ground", "<i2"), ("lay0", "<u4"), ("lay1", "<u4")):
        out += even(real[name].astype(kind).tobytes())
    for a, kind in ((part_start, "<u4"), (heights, "<f4"), (ring_start, "<u4"), (vert_start, "<u4"), (holes, "u1"), (v, "<i2"), (wings, "u1"), (w, "<i2")):
        out += even(np.asarray(a, kind).tobytes())
    return out


def tile(job: tuple) -> tuple[tuple[int, int], bytes, dict]:
    """One tile with its roofs, and what was found."""
    key, real, steps, highest = job
    corner, xz, parts = real["origin"], steps["xz"] / 10.0 + steps["origin"], []
    if real["gid"].tolist() != steps["gid"].tolist():
        raise ValueError(f"tile {key} holds other houses than before")
    count = {"houses": real["nB"], "roofs": 0, "wings": 0, "parts": 0, "lower": 0}
    for b, top in enumerate(highest):
        parts.append(fit(bands_of(steps, xz, b), float(top)))
        count["roofs"] += any(p["wings"] for p in parts[-1])
        count["wings"] += sum(len(p["wings"]) for p in parts[-1])
        count["parts"] += len(parts[-1])
        count["lower"] += max(p["height"] for p in parts[-1]) > float(real["height"][real["partStart"][b]]) + 2.5
    return key, pack(real, corner, parts), count


def bands_of(d: dict, xz: np.ndarray, b: int) -> list:
    """A house's steps: [(height, [(outline, holes)])]."""
    bands = []
    for p in range(d["partStart"][b], d["partStart"][b + 1]):
        rings: list = []
        for r in range(d["ringStart"][p], d["ringStart"][p + 1]):
            c = xz[d["vertStart"][r]:d["vertStart"][r + 1]]
            if d["hole"][r] and rings:
                rings[-1][1].append(c)
            else:
                rings.append((c, []))
        bands.append((float(d["height"][p]), rings))
    return bands


def tiles(version: str):
    """Every tile of a version: ((tx, tz), its entry in the list, what it holds)."""
    base, packs = DATA / version, {}
    for t in json.loads((base / "zagreb.json").read_text(encoding="utf-8"))["tiles"]:
        if t["pack"] not in packs:
            packs[t["pack"]] = gzip.decompress((base / t["pack"]).read_bytes())
        yield (t["tx"], t["tz"]), t, packs[t["pack"]][t["offset"]:t["offset"] + t["length"]]


def build(real: str = REAL, steps: str = STEPS) -> tuple[dict, dict]:
    """The tiles that change, by their place, and the sums of what was found."""
    facts = np.frombuffer(dense.read(DATA / real / "attrs.bin.gz"), np.uint8).reshape(-1, 24)
    highest = facts[:, :2].copy().view("<u2")[:, 0] / 10
    before = {key: parse(b) for key, _, b in tiles(steps)}
    jobs = []
    for key, _, b in tiles(real):
        d = parse(b)
        if d["v"] == 1:
            jobs.append((key, d, before[key], highest[d["gid"]]))
    jobs.sort(key=lambda j: -j[1]["nB"])
    out, sums = {}, {}
    with ProcessPoolExecutor(4) as pool:
        for key, b, count in pool.map(tile, jobs):
            out[key] = b
            for k, n in count.items():
                sums[k] = sums.get(k, 0) + n
    return out, sums


def twins(tiles_: dict, write: bool = True) -> int:
    """The houses of web/models/around.bin.gz that the model has after all: OpenStreetMap was asked for what stood there as a
    slab of a metre or two, and with its own height the house is in the city now. Leaves them out, says how many."""
    from .s31_around_houses import OUT
    raw = gzip.decompress(OUT.read_bytes())
    magic, squares = struct.unpack_from("<2I", raw, 0)
    keys = [struct.unpack_from("<2hI", raw, 8 + 8 * i) for i in range(squares)]
    n, at, f = sum(k[2] for k in keys), 8 + 8 * squares, []
    for kind in ("<u2",) * 4 + ("u1",) * 6:                    # x, z, length, width, turn, height, form, r, g, b
        f.append(np.frombuffer(raw, kind, n, at))
        at += f[-1].nbytes
    square = np.repeat(np.arange(squares), [k[2] for k in keys])
    x, z = (np.array([k[i] for k in keys])[square] * 2048 + f[i] / 32 for i in (0, 1))
    c, s = np.cos(f[4] / 256 * np.pi), np.sin(f[4] / 256 * np.pi)
    a, b = f[2] / 20, f[3] / 20
    box = np.stack([np.stack([x + i * a * c - j * b * s, z + i * a * s + j * b * c], -1) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 1)
    boxes = shapely.polygons(box)
    shapes, tall = [], []
    for d in map(parse, tiles_.values()):
        xz = d["xz"] / 10.0 + d["origin"]
        for p0, p1 in zip(d["partStart"][:-1], d["partStart"][1:], strict=True):
            for r in range(d["ringStart"][p0], d["ringStart"][p0 + 1]):
                if not d["hole"][r]:
                    shapes.append(shapely.Polygon(xz[d["vertStart"][r]:d["vertStart"][r + 1]]))
                    tall.append(float(d["height"][p0:p1].max()))
    shapes, tall = shapely.make_valid(np.array(shapes)), np.array(tall)
    i, j = shapely.STRtree(shapes).query(boxes, predicate="intersects")
    there = tall[j] > np.minimum(0.55 * f[5][i] / 4, 5)
    built = np.bincount(i[there], shapely.area(shapely.intersection(boxes[i[there]], shapes[j[there]])), minlength=n)
    keep = built < 0.4 * shapely.area(boxes)
    if write and not keep.all():
        count = np.bincount(square[keep], minlength=squares)
        head = [struct.pack("<2hI", k[0], k[1], int(m)) for k, m in zip(keys, count, strict=True) if m]
        OUT.write_bytes(gzip.compress(b"".join([struct.pack("<2I", magic, len(head)), *head, *(v[keep].tobytes() for v in f)]), 9, mtime=0))
    return int((~keep).sum())
