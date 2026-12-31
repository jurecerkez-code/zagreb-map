"""The houses the city's 3D model has not got: web/models/around.bin.gz, for web/around.js.

The model ends at the administrative border; the land drawn round it (pipeline s30) has Velika Gorica, Samobor's edge and
the villages on it, as a flat photograph. And inside the border it leaves some out: shopping centres, a hotel, whole works.
OpenStreetMap (through Overture) has their footprints. Each is kept as the rectangles that fit it best, with its height
where the map gives one, else the storeys', else a typical one for its size; its roof has the colour the City's orthophoto
shows there. The footprints are real, most of the heights typical.

Out, little-endian: u32 magic 'ZGAR', u32 squares; per square (2048 m) i16 bx, i16 bz, u32 pieces; then every piece in
that order, by columns: u16 x, z (3 cm in its square), u16 length, width (dm), u8 angle (of a half turn), u8 height (quarter
metres), u8 form (0 flat, 1 gable, 2 a hall), u8 r, g, b.

    python -m pipeline.s31_around_houses data/raw/overture/building.parquet
"""
import argparse
import gzip
import struct
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
import shapely
from shapely import affinity

from . import terrain
from . import true_ortho as true
from .s19_wall_kinds import HALLS
from .s29_sport import colour, local

OUT = Path("web/models/around.bin.gz")
SQUARE = 2048
# What web/venues.js, web/stadium.js and web/shores.js build themselves: x, z, metres round it.
BUILT = [(7948, 7998, 175), (-2651, 4627, 110), (4857, 281, 30), (3170, -605, 170), (-119, 3284, 20), (-2707, -10284, 5), (-2190, -9720, 5)]
# What a machine took for houses and is not: the white skid pads of the driving ground by the airport.
NONE = [(7213, 6782, 20), (7102, 6720, 12)]
LIVED = {"apartments", "residential", "hotel", "office", "school", "kindergarten", "hospital", "university", "dormitory", "house"}
FLAT, GABLE, HALL = 0, 1, 2
LEAST_M2, SAID_M2 = 14, 40            # past the border; inside it, where a shed may be left out on purpose
OLD_TOWN_M = 2500                     # this near the middle the model was made with care: only what OpenStreetMap describes
THERE = 0.15                          # a footprint with this much of it built on in the model is there already


def height(tall: float, storeys: float, area: float, thin: bool = False) -> float:
    if np.isfinite(tall) and 2 <= tall <= 60:
        return float(tall)
    if np.isfinite(storeys) and 1 <= storeys <= 20:
        return 3.0 * float(storeys) + 0.6
    if thin:                          # a row of garages, a market's stalls
        return 3.2
    return 2.7 if area < 30 else 3.4 if area < 60 else 6.4 if area < 320 else 7.5 if area < 1500 else 9.0


def frame(shape) -> tuple[np.ndarray, float, float, float] | None:
    """The rectangle round it: its middle, length, width and the way its length lies."""
    r = shapely.minimum_rotated_rectangle(shape)
    if r.geom_type != "Polygon":
        return None
    p = np.asarray(r.exterior.coords)
    a, b = p[1] - p[0], p[2] - p[1]
    la, lb = float(np.hypot(*a)), float(np.hypot(*b))
    if la < lb:
        a, la, lb = b, lb, la
    return p[:4].mean(0), la, lb, float(np.arctan2(a[1], a[0]) % np.pi)


def pieces(shape, depth: int = 4) -> list:
    """The shape cut across until each part nearly fills its rectangle."""
    f = frame(shape)
    if f is None:
        return []
    mid, la, lb, turn = f
    if depth == 0 or shape.area < 120 or shape.area > 0.88 * la * lb:
        return [shape]
    best = None
    for across, length in ((False, la), (True, lb)):
        for t in (-0.35, -0.2, -0.1, 0.0, 0.1, 0.2, 0.35):
            half = affinity.translate(affinity.rotate(shapely.box(-2 * la, -2 * la, t * length, 2 * la), turn + (np.pi / 2 if across else 0), origin=(0, 0), use_radians=True), *mid)
            parts = [g for cut in (shape.intersection(half), shape.difference(half)) for g in getattr(cut, "geoms", [cut]) if g.geom_type == "Polygon" and g.area > 6]
            cost = sum(shapely.minimum_rotated_rectangle(g).area for g in parts)
            if len(parts) > 1 and (best is None or cost < best[0]):
                best = (cost, parts)
    if best is None or best[0] > 0.93 * la * lb:
        return [shape]
    return [q for g in best[1] for q in pieces(g, depth - 1)]


def left_out(shapes, some: np.ndarray, version: Path) -> np.ndarray:
    """Which of `some` the model has nothing on: neither on the footprint nor right beside it, where a shifted copy stands."""
    margin = 16
    true.BLOCK, true.RES, true.MARGIN, true.SIDE = 1024, 1.0, margin, 1024 + 2 * margin
    parse = true.parse
    true.parse = lambda b: {"roofs": [None] * len((q := parse(b))["gid"]), **q}
    c = shapely.centroid(shapes[some])
    bx, bz = (shapely.get_x(c) // 1024).astype(int), (shapely.get_y(c) // 1024).astype(int)
    out = []
    for b in np.unique(np.column_stack([bx, bz]), axis=0):
        high, _ = true.roofs(version, *b)
        for k in some[(bx == b[0]) & (bz == b[1])]:
            share = []
            for g in (shapes[k], shapes[k].buffer(2.0)):
                x0, z0, x1, z1 = g.bounds
                xs, zs = [v.ravel() for v in np.meshgrid(np.arange(x0, x1, 1.0) + 0.5, np.arange(z0, z1, 1.0) + 0.5)]
                i, j = (zs - b[1] * 1024 + margin).astype(int), (xs - b[0] * 1024 + margin).astype(int)
                ok = shapely.contains_xy(g, xs, zs) & (i >= 0) & (j >= 0) & (i < true.SIDE) & (j < true.SIDE)
                share.append(float((high[i[ok], j[ok]] > 1.5).mean()) if ok.any() else 1.0)
            if max(share) < THERE:
                out.append(k)
    return np.array(out, int)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="s31_around_houses")
    ap.add_argument("buildings", type=Path)
    ap.add_argument("--city", default="v20261110-roofs2", help="the city's 3D model")
    ap.add_argument("--inside", default="v20261227-streets", help="the ground that ends at the border")
    ap.add_argument("--ground", default="v20261230-around", help="the ground that goes past it")
    args = ap.parse_args(argv)
    data = Path("web/data")
    old, new = [terrain.unpack(gzip.decompress((data / v / "terrain.bin.gz").read_bytes())) for v in (args.inside, args.ground)]
    g = old["grid"]
    t = pq.read_table(args.buildings, columns=["geometry", "height", "num_floors", "class", "sources"])
    shapes = local(shapely.from_wkb(t["geometry"].to_numpy(zero_copy_only=False)))
    c, area = shapely.centroid(shapes), shapely.area(shapes)
    x, z = shapely.get_x(c), shapely.get_y(c)
    i, j = ((x - g.x0) // g.cell).astype(int), ((z - g.z0) // g.cell).astype(int)
    ok = (i >= 0) & (j >= 0) & (i < g.nx - 1) & (j < g.nz - 1)
    i, j = i.clip(0, g.nx - 2), j.clip(0, g.nz - 2)
    for bx, bz, r in BUILT + NONE:
        ok &= np.hypot(x - bx, z - bz) > r
    kind = np.array(t["class"].to_pylist(), object)
    ok &= ~np.isin(kind.astype(str), ("roof", "carport", "grandstand", "greenhouse"))
    past = ok & (old["cls"][j, i] == terrain.OUTSIDE) & (new["cls"][j, i] != terrain.OUTSIDE) & (area > LEAST_M2)
    # Inside the border only what a person drew: a machine's guess is often a building the model has, a little aside. In the
    # middle of town a bare outline may be a terrace or the roofs of a market.
    person = np.array([(s or [{}])[0].get("dataset") == "OpenStreetMap" for s in t["sources"].to_pylist()])
    tall, storeys = [t[n].to_numpy(zero_copy_only=False).astype(float) for n in ("height", "num_floors")]
    named = np.array([k is not None for k in kind]) | np.isfinite(tall) | np.isfinite(storeys)
    drawn = person & (named | (np.hypot(x, z) > OLD_TOWN_M))
    inside = left_out(shapes, np.nonzero(ok & drawn & (old["cls"][j, i] != terrain.OUTSIDE) & (area > SAID_M2))[0], data / args.city)
    rows, which = [], np.concatenate([np.nonzero(past)[0], inside])
    outline = {k: frame(shapes[k]) for k in which}
    long = {k: f is not None and f[2] < 8 and f[1] > 3 * f[2] for k, f in outline.items()}
    for k in which:
        rgb = colour(shapes[k]) or (128, 104, 90)
        if area[k] > 200 and rgb[1] > 1.1 * max(rgb[0], rgb[2]):       # a meadow or a wood: built since the photograph, or a machine's mistake
            if not person[k]:
                continue
            rgb = (150, 148, 144)
        parts = pieces(shapes[k]) if area[k] > 160 else [shapes[k]]
        frames = [(p, f) for p in parts if (f := frame(p)) is not None]
        hall = kind[k] in HALLS or (area[k] > 1500 and kind[k] not in LIVED and not storeys[k] > 3 and max((p.area / f[1] for p, f in frames), default=0) > 24)
        for p, (mid, la, lb, turn) in frames:
            s = np.sqrt(min(1.0, p.area / (la * lb)))       # shrunk to the ground it stands on
            deep = lb * s
            form = HALL if hall else GABLE if deep < 16 and p.area >= 30 and len(parts) < 4 else FLAT
            if deep > 0.6:
                rows.append((*mid, min(la * s, 6500), deep, turn, height(tall[k], storeys[k], area[k], long[k]), form, *rgb))
    a = np.array(rows)
    bx, bz = np.floor(a[:, 0] / SQUARE).astype(int), np.floor(a[:, 1] / SQUARE).astype(int)
    order = np.lexsort((a[:, 1], bx, bz))
    a, bx, bz = a[order], bx[order], bz[order]
    keys, counts = np.unique(np.column_stack([bz, bx]), axis=0, return_counts=True)
    out = [struct.pack("<2I", 0x5241475A, len(keys)), *(struct.pack("<2hI", kx, kz, n) for (kz, kx), n in zip(keys, counts, strict=True))]
    u16 = lambda v: np.clip(np.round(v), 0, 65535).astype("<u2").tobytes()       # noqa: E731
    u8 = lambda v: np.clip(np.round(v), 0, 255).astype("u1").tobytes()           # noqa: E731
    out += [u16((a[:, 0] - bx * SQUARE) * 32), u16((a[:, 1] - bz * SQUARE) * 32), u16(a[:, 2] * 10), u16(a[:, 3] * 10),
            u8(np.floor(a[:, 4] / np.pi * 256) % 256), u8(a[:, 5] * 4), *(u8(a[:, n]) for n in range(6, 10))]
    OUT.write_bytes(gzip.compress(b"".join(out), 9, mtime=0))
    known = int((np.isfinite(tall[which]) | np.isfinite(storeys[which])).sum())
    print(f"{past.sum()} houses past the border and {len(inside)} the model leaves out, in {len(a)} pieces and {len(keys)} squares; {known} heights known; {OUT.stat().st_size / 1e3:.0f} kB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
