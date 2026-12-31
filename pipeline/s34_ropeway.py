"""The cable car up Sljeme and the lifts of the ski slopes: where they run, and how high the rope hangs.

    python -m pipeline.s34_ropeway

What is mapped (OpenStreetMap, through Overture): the line from Gračansko Dolje over Brestovac to the top, where its
towers stand, the four stations, the chairlift and the two T-bars beside it. What is published of it: 84 cabins of ten
seats, 6 m/s at most, some 16 minutes, 34 towers at 29 places, the lowest 6.05 m and the highest 43.51 m high
(https://www.zet.hr/home/cable-car/more-about/7773, https://www.lift-world.info/en/lifts/20486/datas.htm, both read only
as a search engine quotes them).

How high each tower is, no source at hand says. The ground does: a rope that clears it, sags between its towers as a
loaded one does and lies on each of them asks for towers of certain heights, and the lowest that do are taken here, within
the two published ends. One of them, in the valley of the Bliznec, has to hold the rope down; it comes out as the highest.
The stations' floors are read off the City's 3D model and its photograph. All heights are estimates and say so.

Out: web/data/ropeway.json. Metres from the map's origin, x east, z south; heights over the map's zero.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
import shapely
from pyproj import Transformer
from scipy.optimize import linprog

from . import city, terrain
from .dense import read

RAW, WEB = Path("data/raw/overture/infrastructure.parquet"), Path("web/data")
LOW, HIGH = 6.05, 43.51            # metres: the lowest and the highest tower
SAG = 1 / 22000                    # a span's sag over its length squared: some 45 kN of cabins and rope a kilometre, pulled by 45 t
CLEAR = 9.0                        # metres of rope over the ground: a cabin's floor hangs 4.6 m under it, and people walk there
PRESS = 0.012                      # how much the rope bends down over a tower at least, radians
FRAME = 14.0                       # metres from a station's roof: what stands there is its own frame, not a tower
HANG = 4.6                         # metres from the rope to a cabin's floor
# The stations along the line: their names, where the roof stands (metres along it), and how high the floor is over the map's
# zero. The lowest one's is its building's first floor; the others stand on slopes, their floor just over the highest
# ground; the top one's hall is cut into its hill, and the floor clears the ground behind the turning cabins too.
STATIONS = [("Gračansko Dolje", 0, 22, 181.4), ("", 143, 190, None), ("Brestovac", 4159, 4215, None), ("Sljeme", 4980, 4998, 923.6)]
# The mapped line ends 4 m beside the summit's hall as the City's 3D model and photograph have it; the other stations it meets.
# So from the last frame of Brestovac, FROM metres along, the line and its towers turn (a third of a degree) to end in the hall.
FROM, TOP = 4217.5, (-2243.2, -9530.4)


def mapped():
    t = pq.read_table(RAW, columns=["geometry", "subtype", "class", "names"])
    t = t.filter(np.asarray([s == "aerialway" for s in t["subtype"].to_pylist()]))
    to = Transformer.from_crs(4326, city.CRS, always_xy=True)
    out = []
    for wkb, kind, names in zip(t["geometry"].to_pylist(), t["class"].to_pylist(), t["names"].to_pylist()):
        e, n = to.transform(*shapely.get_coordinates(shapely.from_wkb(wkb)).T)
        out.append((kind, np.c_[e - city.ORIGIN[0], city.ORIGIN[1] - n], (names or {}).get("primary") or ""))
    return out


def on_line(line, towers, reach=2.0):
    """How far along a line the towers on it stand."""
    way = shapely.LineString(line)
    p = shapely.points(towers)
    return np.sort(shapely.line_locate_point(way, p)[shapely.distance(way, p) < reach])


def turned(line, at, start=FROM, end=TOP):
    """The line and the places along it, both swung about `start` so that the line ends at `end`."""
    line, at = np.asarray(line, float), np.asarray(at, float)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(line, axis=0).T))]
    share = np.clip((s - start) / (s[-1] - start), 0, 1)
    out = line + share[:, None] * (np.asarray(end) - line[-1])
    return out, np.interp(at, s, np.r_[0, np.cumsum(np.hypot(*np.diff(out, axis=0).T))])


def heights(at, under, fixed):
    """The rope's height over each tower: the lowest towers that hold it clear of the ground."""
    s = np.sort(np.r_[at, [f[0] for f in fixed]])
    n, g, known = len(s), under(s), dict(fixed)
    rows, most = [], []
    for i in range(n - 1):
        a, b = s[i], s[i + 1]
        if a in known and b in known:                        # inside a station
            continue
        q = np.arange(a + 5, b - 4, 5.0)
        for x, y in zip(q, under(q)):
            u = (x - a) / (b - a)
            row = np.zeros(2 * n)
            row[i], row[i + 1] = u - 1, -u
            rows.append(row)
            most.append(-(y + (CLEAR if min(x - a if a in known else 99, b - x if b in known else 99) > 40 else HANG + 0.3) + 4 * SAG * (b - a) ** 2 * u * (1 - u)))
    for i in range(1, n - 1):
        if s[i] in known:
            continue
        a, b = s[i] - s[i - 1], s[i + 1] - s[i]
        row = np.zeros(2 * n)
        row[i - 1], row[i], row[i + 1], row[n + i] = 1 / a, -1 / a - 1 / b, 1 / b, -1      # the last: what it is short of
        rows.append(row)
        most.append(4 * SAG * (a + b) - PRESS)
    cost = np.r_[np.ones(n), np.full(n, 400.0)]
    bounds = [(known[x], known[x]) if x in known else (y + LOW, y + HIGH) for x, y in zip(s, g)] + [(0, None)] * n
    r = linprog(cost, A_ub=np.array(rows), b_ub=np.array(most), bounds=bounds, method="highs")
    if not r.success:
        raise SystemExit(f"no rope over this ground: {r.message}")
    return s, r.x[:n], g, r.x[n:] > 1e-6


def main() -> int:
    streets = WEB / json.loads((WEB / "current.json").read_text())["streets_version"]
    ground = terrain.unpack(read(streets / "terrain.bin.gz"))
    things = mapped()
    towers = np.vstack([p for kind, p, _ in things if kind == "pylon"])
    line = next(p for kind, p, _ in things if kind == "gondola")
    line, at = turned(line, on_line(line, towers))
    length, fixed, mine = shapely.LineString(line).length, [], []
    way, floors = shapely.LineString(line), []

    def under(s):
        return terrain.bilinear(ground["grid"], ground["h"], *shapely.get_coordinates(shapely.line_interpolate_point(way, s)).T)

    for _, a, b, y in STATIONS:                                # the frames at a station's mouths carry the rope as high as it runs inside
        frames = at[(at > a - FRAME) & (at < b + FRAME)]
        y = y or round(float(under(np.linspace(min([a, *frames]), min(max([b, *frames]), length), 30)).max()) + 0.4, 1)
        floors.append(y)
        mine += list(frames)
        fixed += [(float(x), y + HANG) for x in np.unique(np.r_[a, min(b, length), frames])]
    at = np.setdiff1d(at, mine)
    s, y, g, hold = heights(at, under, fixed)
    lifts = []
    for kind, p, name in things:
        if kind in ("chair_lift", "t-bar"):
            own = on_line(p, towers) if kind == "chair_lift" else np.arange(35.0, shapely.LineString(p).length - 20, 55.0)
            lifts.append({"kind": kind, "name": name, "line": p.round(1).tolist(), "towers": own.round(1).tolist()})
    out = {
        "source": "OpenStreetMap contributors, ODbL; Overture Maps 2026-12-16.0. The heights are estimates (pipeline/s34_ropeway.py)",
        "name": "Žičara Sljeme", "since": 2022, "seats": 10, "cabins": 84, "speed": 6, "sag": round(SAG, 8), "hang": HANG,
        "line": line.round(1).tolist(), "length": round(length, 1),
        "frames": [round(float(x), 1) for x in mine],
        "stations": [{"name": n, "from": a, "to": round(min(b, length), 1), "floor": f} for (n, a, b, _), f in zip(STATIONS, floors)],
        "supports": [[round(float(a), 1), round(float(b), 2), 0 if any(a == f[0] for f in fixed) else round(float(b - c), 1), int(h)] for a, b, c, h in zip(s, y, g, hold)],
        "lifts": lifts,
    }
    (WEB / "ropeway.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n")
    for a, b, h, d in out["supports"]:
        print(f"{a:7.1f} m  rope {b:6.1f}  tower {h:4.1f}{'  holds it down' if d else ''}")
    print(len([1 for q in out["supports"] if q[2]]), "towers,", (WEB / "ropeway.json").stat().st_size, "bytes")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
