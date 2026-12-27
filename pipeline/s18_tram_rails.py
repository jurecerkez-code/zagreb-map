"""Puts every tram route on the rails it really runs on.

ZET's GTFS shapes are simplified polylines (a point every 30 to 380 m), so a tram following one cut its corners and
snapped its heading at every vertex. The mapped OpenStreetMap rails (`trams_rails.bin.gz`) have a point every few metres
and lie 0.6 m from those shapes at the median. This step matches each shape to the rails (a Viterbi pass over the
nearby rail segments, so a route never hops to the parallel track), smooths the result the way a rail bends, and writes
a new tram version: same trips, same times, same names; new shape points and new distances for the stop calls.

    uv run python -m pipeline.s18_tram_rails --src /tmp/zet --dst v20261227-days

Trams repeat themselves: 11,708 trips of ten kinds of day keep to some 350 patterns of stops and seconds. The page gets
each pattern once, its seconds counted from the trip's start, and every trip's row names its pattern and its days.

Nothing is invented: where no rail lies within SEARCH_M of a shape (a depot loop nobody mapped), the shape's own line is
kept there. A track newer than the map's rails (line 8 to Kamenarka) is laid along that line, marked `zet` in the index.
"""
from __future__ import annotations

import argparse
import gzip
import json
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree

DATA = Path("web/data")
STEP_M = 4.0        # metres between two matched samples of a shape
SEARCH_M = 7.0      # rails further than this from the shape are not candidates
SIGMA_D = 1.4       # metres: how far a GTFS shape typically lies from its own rail
SIGMA_A = 0.16      # radians: how much one step may turn away from the rail it is on
SMOOTH_M = 2.6      # metres: the smoothing kernel, well under the tightest Zagreb curve (about 18 m)
NEW_M = 12.0        # metres: a route this far from every rail, for NEW_RUN_M of its way, runs on a track not mapped yet
NEW_RUN_M = 60.0
TOL_M = 0.035       # metres: how much the thinned line may leave the smoothed one


def read(path: Path) -> np.ndarray:
    return np.frombuffer(gzip.decompress(path.read_bytes()), "<f4").reshape(-1, 2).astype(float)


def resample(p: np.ndarray, step: float) -> np.ndarray:
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    keep = np.r_[True, np.diff(d) > 1e-6]
    p, d = p[keep], d[keep]
    n = max(2, int(round(d[-1] / step)) + 1)
    s = np.linspace(0, d[-1], n)
    return np.c_[np.interp(s, d, p[:, 0]), np.interp(s, d, p[:, 1])]


def rail_samples(ways: list[np.ndarray]) -> tuple[np.ndarray, np.ndarray]:
    """Every rail cut to half-metre samples, with the rail's own direction at each."""
    pts, dirs = [], []
    for w in ways:
        r = resample(w, 0.5)
        t = np.gradient(r, axis=0)
        t /= np.maximum(np.hypot(*t.T), 1e-9)[:, None]
        pts.append(r)
        dirs.append(t)
    return np.concatenate(pts), np.concatenate(dirs)


def match(shape: np.ndarray, tree: cKDTree, pts: np.ndarray, dirs: np.ndarray) -> tuple[np.ndarray, float]:
    """The shape's samples moved onto the rails, and the share of them that found one."""
    s = resample(shape, STEP_M)
    head = np.gradient(s, axis=0)
    head /= np.maximum(np.hypot(*head.T), 1e-9)[:, None]
    states: list[tuple[np.ndarray, np.ndarray, np.ndarray]] = []
    for i, p in enumerate(s):
        near = np.array(tree.query_ball_point(p, SEARCH_M), dtype=int)
        # One candidate per rail running by: the samples that lie square across the direction of travel.
        if len(near):
            rel = pts[near] - p
            along = np.abs(rel @ head[i])
            parallel = np.abs((dirs[near] * head[i]).sum(1)) > 0.72
            near = near[(along < 0.30) & parallel]
        if len(near):
            cand, tang = pts[near], dirs[near] * np.sign((dirs[near] * head[i]).sum(1))[:, None]
            cost = 0.5 * (np.hypot(*(cand - p).T) / SIGMA_D) ** 2
        else:
            cand, tang, cost = p[None], head[i][None], np.array([9.0])
        states.append((cand, tang, cost))
    total, back = states[0][2].copy(), []
    for (a, ta, _), (b, tb, cb) in zip(states[:-1], states[1:], strict=True):
        step = b[None] - a[:, None]
        length = np.maximum(np.hypot(step[..., 0], step[..., 1]), 1e-6)
        u = step / length[..., None]
        # A tram leaves along the rail it is on and arrives along the next: a sideways hop fails both.
        out = np.arccos(np.clip((u * ta[:, None]).sum(-1), -1, 1))
        into = np.arccos(np.clip((u * tb[None]).sum(-1), -1, 1))
        move = 0.5 * ((out / SIGMA_A) ** 2 + (into / SIGMA_A) ** 2) * 0.5 + ((length - STEP_M) / 1.5) ** 2
        t = total[:, None] + move
        back.append(t.argmin(0))
        total = t.min(0) + cb
    k = int(total.argmin())
    path = [k]
    for b in reversed(back):
        k = int(b[k])
        path.append(k)
    path.reverse()
    found = np.mean([len(st[0]) > 1 or st[2][0] < 9.0 for st in states])
    return np.array([st[0][j] for st, j in zip(states, path, strict=True)]), float(found)


def smooth(p: np.ndarray) -> np.ndarray:
    q = resample(p, 0.5)
    f = gaussian_filter1d(q, SMOOTH_M / 0.5, axis=0, mode="nearest")
    # The ends stay where they are: ease the filter in over its own width.
    w = np.clip(np.minimum(np.arange(len(q)), np.arange(len(q))[::-1]) * 0.5 / (3 * SMOOTH_M), 0, 1)[:, None]
    return q * (1 - w) + f * w


def thin(p: np.ndarray, tol: float) -> np.ndarray:
    """Douglas and Peucker, iterative: straights keep two points, curves as many as they need."""
    keep = np.zeros(len(p), bool)
    keep[[0, -1]] = True
    stack = [(0, len(p) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        d = p[b] - p[a]
        n = np.hypot(*d)
        rel = p[a + 1:b] - p[a]
        off = np.abs(rel[:, 0] * d[1] - rel[:, 1] * d[0]) / n if n > 1e-9 else np.hypot(*rel.T)
        k = int(off.argmax())
        if off[k] > tol:
            m = a + 1 + k
            keep[m] = True
            stack += [(a, m), (m, b)]
    return p[keep]


def remap(old: np.ndarray, new: np.ndarray, dists: np.ndarray) -> np.ndarray:
    """Each distance along the old line as the distance along the new one, in order."""
    od = np.r_[0, np.cumsum(np.hypot(*np.diff(old, axis=0).T))]
    dense = resample(new, 0.5)
    nd = np.r_[0, np.cumsum(np.hypot(*np.diff(dense, axis=0).T))]
    out, last, ratio = [], 0.0, nd[-1] / max(od[-1], 1e-6)
    for d in dists:
        p = np.array([np.interp(d, od, old[:, 0]), np.interp(d, od, old[:, 1])])
        # Only near where the stop should be: a route that crosses its own track must not jump to the other pass.
        guess = d * ratio
        win = np.flatnonzero((np.abs(nd - guess) < 160) & (nd >= last))
        if len(win):
            k = win[np.hypot(*(dense[win] - p).T).argmin()]
            last = float(nd[k])
        else:
            last = max(last, min(guess, nd[-1]))
        out.append(last)
    return np.array(out)


def new_track(lines: list[np.ndarray], tree: cKDTree) -> list[np.ndarray]:
    """The stretches the routes drive where no rail is mapped, each track once, from mapped rail to mapped rail."""
    laid: list[np.ndarray] = []
    for line in lines:
        p = resample(line, 2.0)
        off = tree.query(p)[0]
        at = np.flatnonzero(off > NEW_M)
        for run in np.split(at, np.flatnonzero(np.diff(at) > 30) + 1):
            if len(run) * 2.0 < NEW_RUN_M:
                continue
            a, b = run[0], run[-1]
            while a > 0 and off[a] > 0.5:
                a -= 1
            while b < len(p) - 1 and off[b] > 0.5:
                b += 1
            way = p[a:b + 1]
            if laid and np.mean(cKDTree(np.concatenate(laid)).query(way)[0] < 1.5) > 0.5:
                continue
            laid.append(way)
    return [thin(w, 0.05) for w in laid]


def pack_calls(trips: np.ndarray, stops: np.ndarray, start: np.ndarray, days: list[int]) -> tuple[np.ndarray, np.ndarray]:
    """Trips with two more columns (their pattern, their days) and the stop calls of each pattern once."""
    seen: dict[tuple[int, bytes], int] = {}
    calls, which = [], []
    for t in range(len(trips)):
        own = stops[start[t]:start[t + 1]].copy()
        own[:, 1:3] -= trips[t, 1]
        own[:, 0] = 0
        key = (int(trips[t, 0]), own.tobytes())
        if key not in seen:
            seen[key] = len(seen)
            own[:, 0] = seen[key]
            calls.append(own)
        which.append(seen[key])
    return np.c_[trips, which, days].astype("<i4"), np.concatenate(calls).astype("<i4")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--src", required=True)
    ap.add_argument("--dst", required=True)
    args = ap.parse_args()
    src, dst = DATA / args.src, DATA / args.dst
    meta = json.loads((src / "trams.json").read_text())
    shapes, rails = read(src / "trams_shapes.bin.gz"), read(src / "trams_rails.bin.gz")
    trips = np.frombuffer(gzip.decompress((src / "trams_trips.bin.gz").read_bytes()), "<i4").reshape(-1, 5)
    stops = np.frombuffer(gzip.decompress((src / "trams_stops.bin.gz").read_bytes()), "<i4").reshape(-1, 5).copy()
    pts, dirs = rail_samples([rails[w["offset"]:w["offset"] + w["count"]] for w in meta["rails"]["index"]])
    tree = cKDTree(pts)

    lines, index, offset, off_after = [], [], 0, []
    for k, s in enumerate(meta["shapes"]):
        old = shapes[s["offset"]:s["offset"] + s["count"]]
        on_rail, found = match(old, tree, pts, dirs)
        new = thin(smooth(on_rail), TOL_M)
        new = np.round(new * 64) / 64            # 1.6 cm: exact in a float32, and its spare bits compress away
        new = new[np.r_[True, np.hypot(*np.diff(new, axis=0).T) > 1e-6]]
        q = tree.query(resample(new, 2.0))[0]
        off_after.append(q)
        length = float(np.hypot(*np.diff(new, axis=0).T).sum())
        index.append({**s, "offset": offset, "count": len(new), "length_m": round(length, 1)})
        offset += len(new)
        lines.append((old, new))
        print(f"{s['shape']:>8}  {s['length_m']:8.0f} -> {length:8.0f} m  {s['count']:4d} -> {len(new):4d} pts  "
              f"on rails {found:5.1%}  off p95 {np.percentile(q, 95):.2f} m")

    # The stop calls of a pattern repeat over the day: each distinct run of distances is mapped once.
    cache: dict[tuple[int, bytes], np.ndarray] = {}
    start = np.searchsorted(stops[:, 0], np.arange(len(trips) + 1))
    assert (np.diff(stops[:, 0]) >= 0).all(), "stop calls must be in trip order"
    for t in range(len(trips)):
        a, b = start[t], start[t + 1]
        if a == b:
            continue
        s = int(trips[t, 0])
        key = (s, stops[a:b, 3].tobytes())
        if key not in cache:
            old, new = lines[s]
            cache[key] = np.round(remap(old, new, stops[a:b, 3] / 100) * 100).astype("<i4")
        stops[a:b, 3] = cache[key]

    dst.mkdir(parents=True, exist_ok=True)
    meta["shapes"] = index
    meta["rail_match"] = {"source": args.src, "step": "pipeline/s18_tram_rails.py",
                          "off_p95_m": round(float(np.percentile(np.concatenate(off_after), 95)), 2)}
    trips, calls = pack_calls(trips, stops, start, meta.pop("trip_days"))
    meta["columns"] = {"trips": ["shape", "start_s", "end_s", "line", "headsign", "pattern", "days"],
                       "stops": ["pattern", "arrive_after_s", "depart_after_s", "dist_cm", "name"]}
    added = new_track([n for _, n in lines], tree)
    for way in added:
        meta["rails"]["index"].append({"offset": len(rails), "count": len(way), "zet": True})
        rails = np.concatenate([rails, way])
    meta["rails"].update(ways=len(meta["rails"]["index"]), points=len(rails))
    print(f"new track: {[round(float(np.hypot(*np.diff(w, axis=0).T).sum())) for w in added]} m")
    # Only the stops a tram calls at.
    names = np.unique(calls[:, 4])
    calls[:, 4] = np.searchsorted(names, calls[:, 4])
    meta["stop_names"] = [meta["stop_names"][k] for k in names]
    (dst / "trams.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")))
    pack = lambda a, t: gzip.compress(np.asarray(a, t).tobytes(), 9, mtime=0)  # noqa: E731
    (dst / "trams_shapes.bin.gz").write_bytes(pack(np.concatenate([n for _, n in lines]), "<f4"))
    (dst / "trams_stops.bin.gz").write_bytes(pack(calls, "<i4"))
    (dst / "trams_trips.bin.gz").write_bytes(pack(trips, "<i4"))
    (dst / "trams_rails.bin.gz").write_bytes(pack(rails, "<f4"))
    print(f"{offset} points, off the rails p95 {meta['rail_match']['off_p95_m']} m, "
          f"{(dst / 'trams_shapes.bin.gz').stat().st_size / 1024:.0f} KB of shapes")


if __name__ == "__main__":
    main()
