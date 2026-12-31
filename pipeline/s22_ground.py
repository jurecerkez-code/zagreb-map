"""The ground the houses stand on: terrain.bin.gz again, through every house's own foot.

The first terrain took, at each node, the lowest tenth of the feet within 60 m (zagreb_city.build_terrain). On the flat
that is the street; on the slopes of Medvednica, where a row of houses falls ten metres in that circle, it lies metres
under most of them, and the page stood them on stone towers. The feet are 290,000 good measurements of the ground, so
the surface is drawn through them instead: the lowest corner of a footprint meets its house's foot (the model's Z_Min),
and between the houses the surface keeps the shape of Copernicus' GLO-30, opened so that woods and roofs do not count.
Feet that no slope explains (a tower on a podium, a hall in a pit) weigh little. The water, its levels and its shores
stay as they were, and so does the ground beside them; only a pool or a fountain at the edge of a hill moves with it (--rims).

    uv run python -m pipeline.s21_streets --src v20261110-roofs2 --dst v20261227-streets
    uv run python -m pipeline.s22_ground --src v20261110-roofs2 --dst v20261227-streets
    uv run python -m pipeline.s22_ground --src v20261231-dense --dst v20261231-first --mend
    uv run python -m pipeline.s22_ground --src v20261231-town --dst v20261231-rims --rims
"""
from __future__ import annotations

import argparse
import gzip
import json
from pathlib import Path

import numpy as np
import shapely
from scipy import sparse
from scipy.ndimage import binary_dilation, gaussian_filter, map_coordinates, minimum_filter, uniform_filter
from scipy.sparse.linalg import LinearOperator, cg
from scipy.spatial import cKDTree

from . import city, terrain
from .s21_streets import DATA, outline
from .tiles_decode import parse, parts
from .zagreb_city import dem_sampler

DEM = Path("data/raw/dem")
STIFF, TIE = 0.005, 2e-4                 # how much the shape between the houses counts against a foot; a pull to it far from any
SHARP = 0.8                             # metres: a foot further off than this weighs less and less
STOREY = 3.0                            # metres: a foot this far over the one below it may be on that one's roof
CROWNS = 6.0                            # metres: how far over the ground the radar saw a wood
REACH = 200                             # metres round such a foot in which --mend draws the ground anew
MATES, FAR = 45, 4.0                    # metres: houses this near, their feet this close, stand on one piece of ground
RIM, FADE = 100, 80                     # metres round houses of one mind in which --rims draws the ground anew, and fades it
POOL = 2000                             # square metres: a smaller water (a fountain, a pool) goes up and down with the ground
LEVELS = (4, 2, 1)                      # the grid, coarse to fine


def feet(version: Path):
    """Every house's corners and foot: (gid, foot, top, [corners])."""
    cfg = json.loads((version / "zagreb.json").read_text(encoding="utf-8"))
    packs, out = {}, []
    for t in cfg["tiles"]:
        if t["pack"] not in packs:
            packs[t["pack"]] = gzip.decompress((version / t["pack"]).read_bytes())
        tile = parse(packs[t["pack"]][t["offset"]:t["offset"] + t["length"]])
        for b in range(tile["nB"]):
            own = parts(tile, b)
            shape = outline(own[0][1]) if own else None
            if shape is None or shape.is_empty:
                continue
            out.append((int(tile["gid"][b]), float(tile["ground"][b]) / 10, max(float(h) for h, _ in own), shapely.get_coordinates(shape)))
    return out


def on_ground(houses) -> np.ndarray:
    """Which of them stand on the ground: not a part whose foot is the roof of another one that spreads under it (Avenue
    Mall's upper storeys lifted the ground there by twenty metres)."""
    shapes = np.array([shapely.make_valid(shapely.Polygon(c)) if len(c) > 3 else shapely.Point(c[0]) for *_, c in houses], dtype=object)
    foot, top = np.array([f for _, f, *_ in houses]), np.array([f + h for _, f, h, _ in houses])
    i, j = shapely.STRtree(shapes).query(shapes, predicate="intersects")
    k = (foot[i] > foot[j] + STOREY) & (top[j] > foot[i] - STOREY)
    i, j = i[k], j[k]
    under = np.bincount(i, shapely.area(shapely.intersection(shapes[i], shapes[j])), len(houses))
    return under < 0.4 * np.maximum(shapely.area(shapes), 1e-6)


def weights(grid, x, z, step=1):
    """The four nodes of a coarser grid (every `step`th) round each point, and their shares."""
    nx, nz = (grid.nx - 1) // step + 2, (grid.nz - 1) // step + 2
    gx, gz = np.clip((x - grid.x0) / grid.cell / step, 0, nx - 1.001), np.clip((z - grid.z0) / grid.cell / step, 0, nz - 1.001)
    i, j = gx.astype(int), gz.astype(int)
    u, v = gx - i, gz - j
    return np.c_[j * nx + i, j * nx + i + 1, (j + 1) * nx + i, (j + 1) * nx + i + 1], np.c_[(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v], (nz, nx)


def bend(shape) -> sparse.csr_matrix:
    """The second differences of a grid, along and across."""
    nz, nx = shape
    def second(n):
        return sparse.diags([np.ones(n), -2 * np.ones(n), np.ones(n)], [0, 1, 2], shape=(n - 2, n))
    return sparse.vstack([sparse.kron(sparse.eye(nz), second(nx)), sparse.kron(second(nz), sparse.eye(nx))]).tocsr()


def surface(grid, x, z, y, w, start=None, stiff=STIFF):
    """The calm field through y at (x, z): least squares against its own bending, the coarse grid first."""
    field = start
    for step in LEVELS if start is None else (1,):
        at, share, shape = weights(grid, x, z, step)
        n = shape[0] * shape[1]
        A = sparse.csr_matrix((share.ravel(), (np.repeat(np.arange(len(x)), 4), at.ravel())), shape=(len(x), n))
        B = bend(shape)
        k = stiff / step ** 2
        M = (A.T @ A.multiply(w[:, None]) + k * (B.T @ B) + TIE * sparse.eye(n)).tocsr()
        d = M.diagonal()
        if field is None:
            guess = np.zeros(n)
        else:
            j, i = np.mgrid[0:shape[0], 0:shape[1]]
            ratio = 1 if start is not None else 0.5
            guess = map_coordinates(field, [j * ratio, i * ratio], order=1, mode="nearest").ravel()
        got, _ = cg(M, A.T @ (w * y), x0=guess, rtol=1e-5, maxiter=400, M=LinearOperator((n, n), matvec=lambda v, d=d: v / d))
        field = got.reshape(shape)
    return field


def one_mind(mid, foot, off, keep, lim=1.5) -> np.ndarray:
    """For each house the ground misses by more than `lim`: how many neighbours at its own height it misses the same way.
    One such house may be wrong; several are a hill's edge that the surface has cut off."""
    of = np.flatnonzero(keep)
    tree, count = cKDTree(mid[of]), np.zeros(len(foot), int)
    miss = np.flatnonzero(keep & (np.abs(off) > lim))
    for i, near in zip(miss, tree.query_ball_point(mid[miss], MATES), strict=True):
        n = of[near]
        count[i] = ((np.abs(foot[n] - foot[i]) < FAR) & (np.sign(off[n]) == np.sign(off[i])) & (np.abs(off[n]) > 1)).sum() - 1
    return count


def fit(grid, base, houses, keep=None, rounds=4, stiff=STIFF, mid=None):
    """The ground through the feet: base (the shape of the land) plus a calm difference. With the houses' middles (`mid`)
    those of one mind keep their weight, however far off they are."""
    at = np.concatenate([c for *_, c in houses])
    own = np.repeat(np.arange(len(houses)), [len(c) for *_, c in houses])
    foot = np.array([f for _, f, *_ in houses])
    first = np.r_[0, np.cumsum(np.bincount(own))[:-1]]
    h, diff = base, None
    w = np.ones(len(houses)) if keep is None else keep.astype(float)
    full = w.copy()
    for _ in range(rounds):
        # The lowest corner under the surface so far is the one that stands at the foot.
        z = terrain.bilinear(grid, h, at[:, 0], at[:, 1])
        low = np.lexsort((z, own))[first]
        p = at[low]
        y = foot - terrain.bilinear(grid, base, p[:, 0], p[:, 1])
        diff = surface(grid, p[:, 0], p[:, 1], y, w, diff, stiff)
        h = base + diff[:grid.nz, :grid.nx]
        off = foot - terrain.bilinear(grid, h, p[:, 0], p[:, 1])
        w = full / (1 + (off / SHARP) ** 2)
        if mid is not None:
            w = np.where(one_mind(mid, foot, off, full > 0) >= 2, full / np.maximum(1, np.abs(off) / 3), w)
    return h.astype(np.float32), off


def woods(version: Path, x, z) -> np.ndarray:
    """The share of wood round each node, 0 to 1, by the map's mask of green (pipeline/s07_zagreb_veg.py)."""
    green = json.loads((version / "veg.json").read_text(encoding="utf-8"))["green"]
    m, classes = green["mask"], green["classes"]
    of = np.frombuffer(gzip.decompress((version / "veg_mask.bin.gz").read_bytes()), "u1").reshape(m["h"], m["w"])
    share = uniform_filter(np.isin(of, [1 + classes.index(c) for c in ("forest", "wood")]).astype(float), size=3)
    i, j = np.rint((x - m["x0"]) / m["cell"]).astype(int), np.rint((z - m["z0"]) / m["cell"]).astype(int)
    here = (i >= 0) & (j >= 0) & (i < m["w"]) & (j < m["h"])
    return np.where(here, share[np.clip(j, 0, m["h"] - 1), np.clip(i, 0, m["w"] - 1)], 0.0)


def bare(land, wood):
    """The ground under what a radar saw from above: in the town the lowest of the neighbours. Under a wood the height of its
    trees lower, and the lowest against the slope they lie on, so that a ridge keeps its height."""
    town = uniform_filter(minimum_filter(land, size=3), size=3)
    slope = gaussian_filter(land, 1.0)
    hill = slope + uniform_filter(minimum_filter(land - slope, size=3), size=3) - CROWNS * wood
    share = np.clip(1.5 * gaussian_filter(wood, 1.5), 0, 1)
    return town + (hill - town) * share


def wet_nodes(cls: np.ndarray) -> np.ndarray:
    """The nodes a water's cell touches, and one ring round them."""
    wet = (cls == terrain.EDGE) | (cls == terrain.WATER)
    nodes = np.zeros((cls.shape[0] + 1, cls.shape[1] + 1), bool)
    for dj in (0, 1):
        for di in (0, 1):
            nodes[dj:dj + cls.shape[0], di:di + cls.shape[1]] |= wet
    return binary_dilation(nodes)


def better(grid, mid, was, now) -> np.ndarray:
    """How far to trust a new ground at each node, 0 to 1: by how much nearer it brings the houses round it to their feet.
    A slope steeper than the grid can draw would else swing the nodes behind it."""
    i, j = np.rint((mid[:, 0] - grid.x0) / grid.cell).astype(int), np.rint((mid[:, 1] - grid.z0) / grid.cell).astype(int)
    here = (i >= 0) & (j >= 0) & (i < grid.nx) & (j < grid.nz)
    def over(v):
        field = np.zeros((grid.nz, grid.nx))
        np.add.at(field, (j[here], i[here]), v[here])
        return gaussian_filter(field, 1.0)
    gain = over(np.minimum(was, 10) - np.minimum(now, 10)) / np.maximum(over(np.ones(len(mid))), 0.02)
    return np.clip((gain - 0.3) / 0.7, 0, 1)


def waters(version: Path) -> list:
    """The version's waters, in the order of the terrain's levels."""
    raw = gzip.decompress((version / "water.bin.gz").read_bytes())
    n, rings, points = np.frombuffer(raw, "<u4", 3)
    of, at = np.frombuffer(raw, "<u4", n + 1, 12), np.frombuffer(raw, "<u4", rings + 1, 16 + 4 * n)
    xz = np.frombuffer(raw, "<f4", 2 * points, 20 + 4 * (n + rings)).reshape(-1, 2).astype(float)
    ring = [xz[a:b] for a, b in zip(at[:-1], at[1:], strict=True)]
    return [shapely.Polygon(ring[a], ring[a + 1:b]) for a, b in zip(of[:-1], of[1:], strict=True)]


def lifted(grid, before, h, pools, levels) -> np.ndarray:
    """The levels of the pools once the ground round them has moved from `before` to `h`: just under their lowest shore."""
    out = np.array(levels, float)
    for i, p in pools:
        c = shapely.get_coordinates(shapely.segmentize(p.exterior, 5.0))
        was, now = (np.percentile(terrain.bilinear(grid, f, c[:, 0], c[:, 1]), 5) for f in (before, h))
        if abs(now - was) > 0.3:
            out[i] = max(now - 0.3, city.TERRAIN["water_z"])
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--src", required=True)
    ap.add_argument("--dst", required=True)
    ap.add_argument("--check", action="store_true", help="leave every tenth house out and say how well the ground meets it")
    ap.add_argument("--stiff", type=float, nargs="+", default=[STIFF], help="the stiffnesses to check")
    ap.add_argument("--cell", type=float, help="check with nodes this far apart")
    ap.add_argument("--mend", action="store_true", help="only where a storey on a roof was taken for a house on the ground: the rest of dst's terrain stays")
    ap.add_argument("--rims", action="store_true", help="only at the edges of hills, where several houses agree that the ground is wrong: the rest of dst's terrain stays")
    args = ap.parse_args(argv)
    src, dst = DATA / args.src, DATA / args.dst
    # The version's own terrain knows the land past the city's border (pipeline/s30_around.py); the border is no shore there.
    own = (dst / "terrain.bin.gz").exists() and not args.check
    old = terrain.unpack(gzip.decompress(((dst if own else src) / "terrain.bin.gz").read_bytes()))
    grid, before = old["grid"], old["h"].astype(np.float32)
    if args.check and args.cell:
        whole = terrain.Grid(grid.x0, grid.z0, args.cell, int((grid.nx - 1) * grid.cell / args.cell) + 1, int((grid.nz - 1) * grid.cell / args.cell) + 1)
        fx, fz = whole.node_xz()
        before, grid = terrain.bilinear(grid, before, fx.ravel(), fz.ravel()).reshape(whole.nz, whole.nx), whole
    houses = feet(src)
    nx, nz = grid.node_xz()
    sample = dem_sampler(sorted(DEM.glob("glo30_*.tif")))
    land = sample(nx.ravel() + city.ORIGIN[0], city.ORIGIN[1] - nz.ravel()).reshape(grid.nz, grid.nx) - city.DATUM_M
    land = np.where(np.isfinite(land), land, before)
    base = bare(land, woods(src, nx, nz))
    foot = np.array([f for _, f, *_ in houses])

    def report(name, h, which=slice(None)):
        own = np.repeat(np.arange(len(houses)), [len(c) for *_, c in houses])
        at = np.concatenate([c for *_, c in houses])
        z = terrain.bilinear(grid, h, at[:, 0], at[:, 1])
        first = np.r_[0, np.cumsum(np.bincount(own))[:-1]]
        d = (foot - np.minimum.reduceat(z, first))[which]
        print(f"{name}: foot over its lowest corner, median {np.median(d):.2f} m, 90 % within {np.percentile(np.abs(d), 90):.2f} m; on a plinth over 2 m "
              f"{(d > 2).sum():,}, over 4 m {(d > 4).sum():,}, over 8 m {(d > 8).sum():,}; sunk over 2 m {(d < -2).sum():,}, over 4 m {(d < -4).sum():,}", flush=True)

    report("before", before)
    if args.check:
        out = np.arange(len(houses)) % 10 == 0
        for stiff in args.stiff:
            h, _ = fit(grid, base, houses, keep=~out, rounds=3, stiff=stiff)
            report(f"left out, stiffness {stiff}", h, out)
        return
    down = on_ground(houses)
    print(f"{(~down).sum():,} parts stand on another one's roof")
    mid = np.array([c.mean(0) for *_, c in houses]) if args.rims else None
    h, _ = fit(grid, base, houses, keep=down, mid=mid)
    wet, levels = wet_nodes(old["cls"]), old["levels"]
    if args.rims:
        at = np.concatenate([c for *_, c in houses])
        first = np.r_[0, np.cumsum([len(c) for *_, c in houses])[:-1]]
        off, then = (foot - np.minimum.reduceat(terrain.bilinear(grid, f, at[:, 0], at[:, 1]), first) for f in (before, h))
        wrong = (one_mind(mid, foot, off, down) >= 3) & (np.abs(off) > 2)
        far, _ = cKDTree(mid[wrong]).query(np.c_[nx.ravel(), nz.ravel()], distance_upper_bound=RIM + FADE)
        share = np.clip((RIM + FADE - far) / FADE, 0, 1).reshape(before.shape) * better(grid, mid[down], np.abs(off[down]), np.abs(then[down]))
        print(f"{wrong.sum():,} houses of one mind; {(share > 0).sum():,} nodes move, by {np.max((h - before) * share):.1f} m up and {np.max((before - h) * share):.1f} m down at most")
        h = before + (h - before) * share
        # A fountain is no lake: in the Upper Town one of thirty square metres held the ground under a church ten metres down.
        lakes = shapely.STRtree([w for w in waters(src) if w.area >= POOL])
        i, j = np.nonzero(wet & (share > 0))
        _, d = lakes.query_nearest(shapely.points(grid.x0 + j * grid.cell, grid.z0 + i * grid.cell), return_distance=True, all_matches=False)
        free = d > 1.5 * grid.cell
        wet[i[free], j[free]] = False
        levels = lifted(grid, before, h, [(k, w) for k, w in enumerate(waters(src)) if w.area < POOL], levels)
        print(f"{free.sum()} nodes by small waters move too; {(np.abs(levels - old['levels']) > 0.05).sum()} pools with them")
    if args.mend:
        high = np.array([c.mean(0) for (*_, c), d in zip(houses, down, strict=True) if not d])
        far, _ = cKDTree(high).query(np.c_[nx.ravel(), nz.ravel()], distance_upper_bound=REACH)
        near = np.isfinite(far).reshape(before.shape) & (h < before - 0.5)
        print(f"{near.sum():,} nodes sink, by up to {np.max(before - h, where=near, initial=0):.1f} m")
        h = np.where(near, h, before)
    h = np.where(wet, before, np.maximum(h, city.TERRAIN["water_z"] + city.TERRAIN["ground_min"]))
    report("after", h)
    raw = terrain.pack(grid, h, old["cut"], levels, old["water_z"], old["cls"], old["rings"], old["n_edge"], old["shore"], old["n_shore"], old["source"])
    (dst / "terrain.bin.gz").write_bytes(gzip.compress(raw, 9, mtime=0))
    about = json.loads((dst / "streets.json").read_text(encoding="utf-8"))
    about["ground"] = "terrain.bin.gz"                             # web/app.js then takes the ground from here
    (dst / "streets.json").write_text(json.dumps(about, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"terrain.bin.gz {(dst / 'terrain.bin.gz').stat().st_size:,} bytes; {int(wet.sum()):,} nodes by the water as they were")


if __name__ == "__main__":
    main()
