"""Puts every tram route on the rails it really runs on.

ZET's GTFS shapes are simplified polylines (a point every 30 to 380 m), so a tram following one cut its corners and
snapped its heading at every vertex. The mapped OpenStreetMap rails (`trams_rails.bin.gz`) have a point every few metres
and lie 0.6 m from those shapes at the median. This step leads each shape over the network the rails form
(pipeline/tram_route.py: from one track to another only where they meet), bends the result no tighter than a tram's rail
bends, and writes a new tram version: same trips, same times, same names; new shape points and new distances for the
stop calls.

    uv run python -m pipeline.s18_tram_rails --src /tmp/zet --dst v20261227-rails

Trams repeat themselves: 11,708 trips of ten kinds of day keep to some 350 patterns of stops and seconds. The page gets
each pattern once, its seconds counted from the trip's start, and every trip's row names its pattern and its days.

Nothing is invented: where no mapped rail goes on (a depot loop nobody mapped), the shape's own line is kept. A track newer than the map's rails (line 8 to Kamenarka) is laid along that line, marked `zet` in the index.
"""
from __future__ import annotations

import argparse
import gzip
import json
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from .tram_route import Rails, bend, dense, route

DATA = Path("web/data")
NEW_M = 12.0        # metres: a route this far from every rail, for NEW_RUN_M of its way, runs on a track not mapped yet
NEW_RUN_M = 60.0
TOL_M = 0.035       # metres: how much the thinned line may leave the smoothed one


def read(path: Path) -> np.ndarray:
    return np.frombuffer(gzip.decompress(path.read_bytes()), "<f4").reshape(-1, 2).astype(float)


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
    way = dense(new, 0.5)
    nd = np.r_[0, np.cumsum(np.hypot(*np.diff(way, axis=0).T))]
    out, last, ratio = [], 0.0, nd[-1] / max(od[-1], 1e-6)
    for d in dists:
        p = np.array([np.interp(d, od, old[:, 0]), np.interp(d, od, old[:, 1])])
        # Only near where the stop should be: a route that crosses its own track must not jump to the other pass.
        guess = d * ratio
        win = np.flatnonzero((np.abs(nd - guess) < 160) & (nd >= last))
        if len(win):
            k = win[np.hypot(*(way[win] - p).T).argmin()]
            last = float(nd[k])
        else:
            last = max(last, min(guess, nd[-1]))
        out.append(last)
    return np.array(out)


def new_track(lines: list[np.ndarray], tree: cKDTree) -> list[np.ndarray]:
    """The stretches the routes drive where no rail is mapped, each track once, from mapped rail to mapped rail."""
    laid: list[np.ndarray] = []
    for line in lines:
        p = dense(line, 2.0)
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
    ways = [rails[w["offset"]:w["offset"] + w["count"]] for w in meta["rails"]["index"]]
    network, tree = Rails(ways), cKDTree(np.concatenate([dense(w, 0.5) for w in ways]))

    lines, index, offset, off_after = [], [], 0, []
    for k, s in enumerate(meta["shapes"]):
        old = shapes[s["offset"]:s["offset"] + s["count"]]
        way, bare = route(old, network)
        new = thin(bend(way), TOL_M)
        new = np.round(new * 64) / 64            # 1.6 cm: exact in a float32, and its spare bits compress away
        new = new[np.r_[True, np.hypot(*np.diff(new, axis=0).T) > 1e-6]]
        q = tree.query(dense(new, 2.0))[0]
        off_after.append(q)
        length = float(np.hypot(*np.diff(new, axis=0).T).sum())
        index.append({**s, "offset": offset, "count": len(new), "length_m": round(length, 1)})
        offset += len(new)
        lines.append((old, new))
        print(f"{s['shape']:>8}  {s['length_m']:8.0f} -> {length:8.0f} m  {s['count']:4d} -> {len(new):4d} pts  "
              f"off the map's rails {bare:4.0f} m  off p95 {np.percentile(q, 95):.2f} m")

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
