"""The paved squares with their lawns, and where the trees nobody mapped stand, for the ground and the crowns of the real look.

    python -m pipeline.s27_squares

Squares: OpenStreetMap's (Overture's release, pipeline/overture.py: land_use, plaza and pedestrian) less the lawns and beds
drawn inside them, so that Zrinjevac has its walks and King Tomislav his terrace.
Crowns: the map fills parks, woods and gardens with a tree to a cell of its 16 m mask (web/canopy.js). Round the centre the
city's picture of 2022 (as pipeline/s25_trees.py reads it) says which cells have one, where in the cell and how wide.

Out, in the streets' version (web/data/current.json streets_version):
  squares.bin.gz   'SQR1', rings r, corners n (u32 each); r x u8, a ring's kind (0 a square's, 1 a lawn's, 3 a wood's, 2 a hole in the
                   one before), filled up to four; r x u32 its corners; n x i32 x and n x i32 z, each the step in cm from
                   the corner before. Lawns are all of the town's within LAWNS metres, not the squares' alone.
  canopy.bin.gz    'CNP1', first column, first row, columns, rows of the mask it covers (i32 each); a byte a cell: the crown's
                   radius in 10 cm, 0 none, 255 not in the picture; a byte a cell: where in the cell, 16 x 16 steps, x + 16 z
"""
from __future__ import annotations

import gzip
import json
import struct

import numpy as np
import shapely

from . import dense
from .s21_streets import DATA, OVERTURE, houses, local
from .s25_trees import FULL, MOST, ROUGH, box_mean, picture
from .s25_trees import GREEN as GREEN_BY

PAVED = ("plaza", "pedestrian")
GREEN = ("grass", "flowerbed", "garden", "meadow", "village_green", "grassland", "playground")
WOODS = ("forest", "wood")
LEAST_AREA = 6.0                           # m²: slivers left over where outlines disagree
LAWNS = 5000                               # metres round the square whose lawns are drawn to their own outline
REACH = 5000                               # metres round the square where the crowns are read
NARROW = 2.5                               # metres: a crown less wide is a bush, a bed or a parked car's shadow
UNSEEN = 255
TIDY = 5.0                                 # metres: on a square's own lawn what is less wide is a flower bed
LANES = {"motorway": 8, "trunk": 7, "primary": 5, "secondary": 5, "tertiary": 4, "residential": 2.8, "unclassified": 2.8, "living_street": 2.5, "service": 2}   # half their width, metres


def paved_less_green(paved, green):
    """The paved ground: squares less every lawn and bed that lies in one, no sliver."""
    ground = shapely.difference(shapely.union_all(shapely.make_valid(paved)), shapely.union_all(shapely.make_valid(green)))
    return [p for p in shapely.get_parts(shapely.simplify(ground, 0.08)) if p.geom_type == "Polygon" and p.area >= LEAST_AREA]


def packed(paved, lawns, woods=()) -> tuple[bytes, int, int]:
    """Rings one after another: each polygon's outline, then its holes; how many rings, how many corners."""
    kinds, sizes, corners = [], [], []
    for kind, polygons in ((0, paved), (1, lawns), (3, woods)):
        for p in polygons:
            for k, ring in enumerate((p.exterior, *p.interiors)):
                c = np.round(np.asarray(ring.coords)[:-1] * 100).astype(np.int64)
                c = c[(c != np.roll(c, 1, axis=0)).any(1)]
                if len(c) < 3 and k:
                    continue
                kinds.append(2 if k else kind)
                sizes.append(len(c))
                corners.append(c)
    c = np.diff(np.vstack(corners), axis=0, prepend=0).astype("<i4")
    flat = bytes(kinds) + b"\0" * (-len(kinds) % 4) + np.array(sizes, "<u4").tobytes() + c[:, 0].tobytes() + c[:, 1].tobytes()
    return b"SQR1" + struct.pack("<2I", len(kinds), len(c)) + flat, len(kinds), len(c)


def crowned(rgb: np.ndarray) -> np.ndarray:
    """Which pixels of a picture are tree tops: green, and rough among the green alone, so that a lawn's edge is no crown."""
    a = rgb.astype(np.float64)
    green = (2 * a[..., 1] - a[..., 0] - a[..., 2]) / (a.sum(2) + 1e-6)
    leaf = box_mean(green, 1) > GREEN_BY
    light = a @ (0.30, 0.59, 0.11)
    share = box_mean(leaf, 2)
    mean = box_mean(light * leaf, 2) / np.maximum(share, 0.05)
    spread = np.sqrt(np.maximum(box_mean(light ** 2 * leaf, 2) / np.maximum(share, 0.05) - mean ** 2, 0))
    return leaf & (share > 0.55) & (spread > ROUGH)


def thinned(x: np.ndarray, z: np.ndarray, r: np.ndarray, apart: float = 0.62) -> np.ndarray:
    """Which crowns stay: the widest first, and none whose middle is nearer to a kept one than that share of both radii."""
    keep, cells = np.zeros(len(x), bool), {}
    for i in np.lexsort((z, x, -r)):
        c = (int(x[i] // 16), int(z[i] // 16))
        near = [k for a in (-1, 0, 1) for b in (-1, 0, 1) for k in cells.get((c[0] + a, c[1] + b), ())]
        if all(np.hypot(x[k] - x[i], z[k] - z[i]) >= apart * (r[k] + r[i]) for k in near):
            keep[i] = True
            cells.setdefault(c, []).append(i)
    return keep


def widths(mask: np.ndarray, barred: np.ndarray, street: np.ndarray) -> np.ndarray:
    """The widest crown round each pixel, in metres: how far leaves reach round it, never over a house or a mapped tree. No
    trunk stands on a carriageway."""
    out, full = np.zeros(mask.shape), ~barred
    for r in range(1, int(MOST) + 1):
        k = max(1, round(0.84 * r))
        full = full & (box_mean(mask, k) >= FULL) & (box_mean(barred, max(1, r // 2)) < 0.02)
        out[full] = r
    out[street] = 0
    return out


def best_of(width: np.ndarray, cell: int):
    """Of every cell of so many pixels the widest crown, and where it stands: the middle one of those as wide."""
    h, w = width.shape[0] // cell, width.shape[1] // cell
    blocks = width[:h * cell, :w * cell].reshape(h, cell, w, cell).swapaxes(1, 2)
    off = np.abs(np.arange(cell) - (cell - 1) / 2)
    flat = (blocks - 0.01 * (off[:, None] + off[None])).reshape(h, w, -1)
    i = flat.argmax(2)
    return np.take_along_axis(blocks.reshape(h, w, -1), i[..., None], 2)[..., 0], i % cell, i // cell


def crowns_near(current: dict, folder, lanes: list, squares):
    i0, j0, out, where = crowns_in(current, folder, lanes, squares)
    head = b"CNP1" + struct.pack("<4i", i0, j0, *out.shape[::-1])
    return gzip.compress(head + out.tobytes() + where.tobytes(), 9, mtime=0), out


def crowns_in(current: dict, folder, lanes: list, squares, mid=(0, 0), reach: int = REACH):
    """The crowns in the square of 2 `reach` round a point: its first column and row in the mask, their radii and places."""
    from PIL import Image, ImageDraw
    meta = json.loads((DATA / current["version"] / "veg.json").read_text(encoding="utf-8"))["green"]["mask"]
    cell, x0, z0 = int(meta["cell"]), meta["x0"], meta["z0"]
    i0, j0 = (max(0, int(np.ceil((m - reach - v) / cell))) for m, v in zip(mid, (x0, z0), strict=True))
    n = 2 * reach // cell
    trees = np.frombuffer(dense.read(DATA / current["version"] / "veg_trees.bin"), "<f4").reshape(-1, 3)[:, [0, 2]].astype(float)
    radius = np.frombuffer(gzip.decompress((folder / "trees.bin.gz").read_bytes()), "u1") / 10
    walls = [p for p in shapely.get_parts([h.shape for h in houses(DATA / current["version"]) if h.top > 3]) if p.geom_type == "Polygon"]
    tree, lane_tree = shapely.STRtree(walls), shapely.STRtree(lanes)
    # One picture, a metre a pixel, whose corner is the first cell's own.
    px0, pz0 = x0 + (i0 - 0.5) * cell, z0 + (j0 - 0.5) * cell
    size = n * cell
    width, seen = np.zeros((size, size), np.float32), np.zeros((size, size), bool)
    sheet, pad = 1024, 16
    for a in range(int(px0 // sheet), int((px0 + size) // sheet) + 1):
        for b in range(int(pz0 // sheet), int((pz0 + size) // sheet) + 1):
            px = picture(a, b)
            if px is None:
                continue
            bar = Image.new("1", (sheet, sheet))
            draw = ImageDraw.Draw(bar)
            ox, oz = a * sheet, b * sheet
            for k in tree.query(shapely.box(ox - 2, oz - 2, ox + sheet + 2, oz + sheet + 2)):
                draw.polygon([(x - ox, z - oz) for x, z in walls[k].exterior.coords], fill=1)
            road = Image.new("1", (sheet, sheet))
            pen = ImageDraw.Draw(road)
            for k in lane_tree.query(shapely.box(ox - 2, oz - 2, ox + sheet + 2, oz + sheet + 2)):
                pen.polygon([(x - ox, z - oz) for x, z in lanes[k].exterior.coords], fill=1)
            for k in np.flatnonzero((np.abs(trees - (ox + sheet / 2, oz + sheet / 2)) < sheet / 2 + pad).all(1)):
                x, z, r = trees[k, 0] - ox, trees[k, 1] - oz, max(radius[k], 2.5) + 1
                draw.ellipse((x - r, z - r, x + r, z + r), fill=1)
            got = widths(crowned(px), np.asarray(bar), np.asarray(road))
            # Into the big picture, a pixel of rounding at most.
            u, v = round(ox - px0), round(oz - pz0)
            s = (slice(max(0, v), min(size, v + sheet)), slice(max(0, u), min(size, u + sheet)))
            t = (slice(s[0].start - v, s[0].stop - v), slice(s[1].start - u, s[1].stop - u))
            width[s], seen[s] = got[t], True
    r, x, z = best_of(width, cell)
    r = np.where(r < NARROW, 0, r)
    j, i = np.nonzero(r)
    bed = (r[j, i] < TIDY) & shapely.contains_xy(squares, px0 + i * cell + x[j, i] + 0.5, pz0 + j * cell + z[j, i] + 0.5)
    r[j[bed], i[bed]] = 0
    j, i = np.nonzero(r)
    kept = thinned(i * cell + x[j, i], j * cell + z[j, i], r[j, i])
    r[j[~kept], i[~kept]] = 0
    out = np.where(seen[cell // 2::cell, cell // 2::cell], np.minimum(np.round(r * 10), 250), UNSEEN).astype(np.uint8)
    where = np.where((out > 0) & (out < UNSEEN), (x * 16 // cell) + 16 * (z * 16 // cell), 0).astype(np.uint8)
    return i0, j0, out, where


def lanes_of() -> list:
    """The ground no trunk stands on: carriageways, and the basins of fountains."""
    import pyarrow.parquet as pq
    s = pq.read_table(OVERTURE / "segment.parquet", columns=["geometry", "class", "subtype"])
    ways = local(s["geometry"].to_pylist())
    kind = np.array(s["class"].to_pylist(), dtype=object)
    lanes = [q for c, half in LANES.items() for q in shapely.buffer(ways[kind == c], half) if q.geom_type == "Polygon"]
    f = pq.read_table(OVERTURE / "infrastructure.parquet", columns=["geometry", "class"])
    return lanes + [q for q in shapely.buffer(local([g for g, c in zip(f["geometry"].to_pylist(), f["class"].to_pylist(), strict=True) if c == "fountain"]), 2.0) if q.geom_type == "Polygon"]


def main() -> None:
    import pyarrow.parquet as pq
    current = json.loads((DATA / "current.json").read_text(encoding="utf-8"))
    folder = DATA / current["streets_version"]
    use = pq.read_table(OVERTURE / "land_use.parquet", columns=["geometry", "class"])
    kind = np.array(use["class"].to_pylist(), dtype=object)
    shape = local(use["geometry"].to_pylist())
    flat = np.isin(shapely.get_type_id(shape), (3, 6))
    squares = shapely.union_all(shapely.make_valid(shape[flat & np.isin(kind, PAVED)]))
    green = shape[flat & np.isin(kind, GREEN)]
    here = shapely.Point(0, 0).buffer(LAWNS)

    def plots(of, tidy):
        of = of[shapely.dwithin(of, shapely.Point(0, 0), LAWNS)]
        own = shapely.intersection(shapely.make_valid(shapely.simplify(shapely.make_valid(of), tidy)), here)
        return [p for p in shapely.get_parts(own) if p.geom_type == "Polygon" and p.area >= LEAST_AREA]
    lawns = plots(green, 0.3)
    wild = pq.read_table(OVERTURE / "land.parquet", columns=["geometry", "class"])
    wild = local([g for g, k in zip(wild["geometry"].to_pylist(), wild["class"].to_pylist(), strict=True) if k in WOODS])
    woods = plots(wild[np.isin(shapely.get_type_id(wild), (3, 6))], 0.5)
    blob, rings, corners = packed(paved_less_green(shape[flat & np.isin(kind, PAVED)], green), lawns, woods)
    (folder / "squares.bin.gz").write_bytes(gzip.compress(blob, 9, mtime=0))
    print(f"squares, {len(lawns):,} lawns and {len(woods):,} woods: {rings:,} rings, {corners:,} corners; {(folder / 'squares.bin.gz').stat().st_size:,} bytes")
    blob, out = crowns_near(current, folder, lanes_of(), squares)
    (folder / "canopy.bin.gz").write_bytes(blob)
    has = (out > 0) & (out < UNSEEN)
    print(f"canopy: {(out < UNSEEN).mean():.0%} of {out.size:,} cells in the picture, {has.sum():,} with a crown; {len(blob):,} bytes")


if __name__ == "__main__":
    main()
