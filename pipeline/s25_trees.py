"""How big each tree is: the city's picture of 2022 shows its crown, and a grown plane on Zrinjevac is no street-side sapling.

    python -m pipeline.s25_trees

The trees' places are OpenStreetMap's (s07_zagreb_veg.py). Their sizes are read here: around each tree the widest disc that
the picture (Grad Zagreb, orthophoto 2022, a metre a pixel) fills with leaves, no wider than its neighbours and the houses
leave room for. Leaves are green and rough; a lawn is green and smooth, a street in the shade is neither. A height somebody
wrote down in OpenStreetMap comes first (Overture's release, pipeline/overture.py: land, class tree).

Out: trees.bin.gz in the streets' version (web/data/current.json streets_version): one byte a tree, in the order of
veg_trees.bin: the crown's radius in 10 cm, 0 where the picture does not reach or shows none.
"""
from __future__ import annotations

import argparse
import gzip
import json
import re
from pathlib import Path

import numpy as np
import shapely
from shapely import STRtree

from . import dense
from .s21_streets import DATA, OVERTURE, PHOTO, houses, local

MOST, LEAST = 9.0, 1.4                     # metres: the widest crown given, and the narrowest
GREEN, ROUGH = 0.022, 3.2                  # how much greener than grey, and the spread of brightness in 5 x 5 metres
FULL = 0.72                                # the share of a disc that has to be leaves
SHIFT = 2                                  # metres: a crown leans away from the picture's middle, and a mapped point is off
HEIGHT = (3.2, 2.35)                       # a tree's height is about 3.2 m and 2.35 of its crown's radius


def box_mean(a: np.ndarray, k: int) -> np.ndarray:
    """The mean of the (2k+1)² around each pixel; the edge repeats."""
    p = np.pad(a.astype(np.float64), k + 1, mode="edge").cumsum(0).cumsum(1)
    n = 2 * k + 1
    s = p[n:, n:] - p[:-n, n:] - p[n:, :-n] + p[:-n, :-n]
    return s[:a.shape[0], :a.shape[1]] / n ** 2


def leaves(rgb: np.ndarray) -> np.ndarray:
    """Which pixels of a picture (h, w, 3) are tree tops."""
    a = rgb.astype(np.float64)
    total = a.sum(2) + 1e-6
    green = (2 * a[..., 1] - a[..., 0] - a[..., 2]) / total
    light = a @ (0.30, 0.59, 0.11)
    spread = np.sqrt(np.maximum(box_mean(light ** 2, 2) - box_mean(light, 2) ** 2, 0))
    return (box_mean(green, 1) > GREEN) & (spread > ROUGH)


def picture(bx: int, bz: int) -> np.ndarray | None:
    """A kilometre of the City's picture of 2022, a metre a pixel, from whichever of its sheets is on the disk."""
    from PIL import Image
    f = next((q for n in (1024, 2048, 4096) if (q := PHOTO / f"1024_{n}_{bx}_{bz}.jpg").exists()), None)
    if f is None:
        return None
    im = Image.open(f).convert("RGB")
    return np.asarray(im if im.width == 1024 else im.resize((1024, 1024), Image.LANCZOS))


def crowns(mask: np.ndarray, col: np.ndarray, row: np.ndarray, room: np.ndarray) -> np.ndarray:
    """The radius of each tree's crown in pixels (a metre each): the widest disc round it, or round a point up to SHIFT
    beside it, that is FULL of leaves together with every smaller one; no more than `room`."""
    h, w = mask.shape
    best = np.zeros(len(col))
    radii = np.arange(1, int(MOST) + 1)
    share = [box_mean(mask, max(1, round(0.84 * r))) for r in radii]
    for dy in range(-SHIFT, SHIFT + 1):
        for dx in range(-SHIFT, SHIFT + 1):
            i, j = np.clip(row + dy, 0, h - 1), np.clip(col + dx, 0, w - 1)
            full, r_here = np.ones(len(col), bool), np.zeros(len(col))
            for r, s in zip(radii, share, strict=True):
                full &= s[i, j] >= FULL
                # Between this disc and the next the share says how far it goes.
                r_here[full] = r
            best = np.maximum(best, r_here)
    return np.minimum(best, room)


def main(argv=None):
    import pyarrow.parquet as pq
    from PIL import Image
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--land", type=Path, default=OVERTURE / "land.parquet")
    args = ap.parse_args(argv)
    current = json.loads((DATA / "current.json").read_text())
    folder = DATA / current["streets_version"]
    at = np.frombuffer(dense.read(DATA / current["version"] / "veg_trees.bin"), "<f4").reshape(-1, 3)[:, [0, 2]].astype(float)
    for i, *move in json.loads((folder / "streets.json").read_text(encoding="utf-8"))["trees"]:
        if move[0] is not None:
            at[i] += move
    points = shapely.points(at)
    tree = STRtree(points)
    # Room: two crowns may grow into one another by a third, and a house stops one at its wall.
    i, j = tree.query(points, predicate="dwithin", distance=2 * MOST)
    d = np.hypot(*(at[i] - at[j]).T)
    other = d > 1.0
    near = np.full(len(at), np.inf)
    np.minimum.at(near, i[other], d[other])
    walls = STRtree(np.array([h.shape for h in houses(DATA / current["version"]) if h.top > 5], dtype=object))
    i, j = walls.query(points, predicate="dwithin", distance=MOST)
    wall = np.full(len(at), np.inf)
    np.minimum.at(wall, i, shapely.distance(points[i], walls.geometries[j]))
    room = np.minimum(np.minimum(MOST, 0.92 * near), np.maximum(wall - 0.3, LEAST))

    out = np.zeros(len(at))
    sheet = np.floor(at / 1024).astype(int)
    seen = np.zeros(len(at), bool)
    for key in np.unique(sheet, axis=0):
        f = PHOTO / f"1024_1024_{key[0]}_{key[1]}.jpg"
        if not f.exists():
            continue
        own = np.flatnonzero((sheet == key).all(1))
        px = np.asarray(Image.open(f).convert("RGB"))
        k = px.shape[1] / 1024
        if k != 1:
            px = np.asarray(Image.open(f).convert("RGB").resize((1024, 1024), Image.LANCZOS))
        p = (at[own] - key * 1024).astype(int)
        out[own] = crowns(leaves(px), p[:, 0], p[:, 1], room[own])
        seen[own] = True
    # What somebody measured or estimated on the spot.
    rows = [r for r in pq.read_table(args.land).to_pylist() if r["class"] == "tree" and r["source_tags"]]
    known = [(r, float(m[0])) for r in rows if (m := re.match(r"\d+(\.\d+)?", dict(r["source_tags"]).get("height", ""))) and 3 <= float(m[0]) <= 30]
    told = 0
    for g, (_, high) in zip(local([r["geometry"] for r, _ in known]), known, strict=True):
        i = tree.query_nearest(g, max_distance=3, all_matches=False)
        if len(i):
            out[i[0]] = np.clip((high - HEIGHT[0]) / HEIGHT[1], LEAST, MOST)
            told += 1
    out[(out > 0) & (out < LEAST)] = LEAST
    (folder / "trees.bin.gz").write_bytes(gzip.compress(np.round(out * 10).astype(np.uint8).tobytes(), 9, mtime=0))
    has = out > 0
    print(f"{len(at):,} trees, {seen.sum():,} in the picture, {has.sum():,} with a crown there, {told} heights told; radius "
          f"{np.percentile(out[has], [10, 50, 90]).round(1)} m; {(folder / 'trees.bin.gz').stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
