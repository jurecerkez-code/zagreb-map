"""Every pitch, court and running track of the city: web/models/sport.json.gz, for web/sport.js.

OpenStreetMap (through Overture) says where they lie and what is played there. Each is kept as the rectangle it is: its
middle, the way its long side lies, its length and width; the lines on it follow from the game's own rules. Its colour
is the City's orthophoto's: the median of what the photograph shows inside it.

    uv run python -m pipeline.overture --release 2026-12-16.0 --out data/raw/overture --only land_use
    uv run python -m pipeline.s29_sport
"""
import gzip
import json
from collections import Counter
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
import pyproj
import shapely
from PIL import Image
from shapely import affinity

from . import city, true_ortho as true
from .s18_zagreb_ortho_tiles import RAW

KINDS = ["plain", "football", "basketball", "handball", "tennis", "volleyball", "track"]
GAMES = {"soccer": 1, "basketball": 2, "handball": 3, "futsal": 3, "multi": 3, "five-a-side": 3, "tennis": 4, "volleyball": 5, "beachvolleyball": 5, "badminton": 0, "rugby": 0}
LEAST = {0: 150, 1: 700, 2: 90, 3: 300, 4: 200, 5: 90, 6: 1500}     # square metres: smaller ones are drawn wrong, or toys


def local(g):
    t = pyproj.Transformer.from_crs(4326, 3765, always_xy=True)
    def go(p):
        e, n = t.transform(p[:, 0], p[:, 1])
        return np.column_stack([e - city.ORIGIN[0], city.ORIGIN[1] - n])
    return shapely.transform(g, go)


_open: dict = {}


def colour(shape) -> tuple[int, int, int] | None:
    """The median of the photograph inside it: 1 m a pixel where that was fetched, 4 m elsewhere."""
    x0, z0, x1, z1 = shape.bounds
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    for metres, px in ((1024, 1024), (4096, 1024)):
        b = (int(np.floor(cx / metres)), int(np.floor(cz / metres)))
        p = RAW / f"{metres}_{px}_{b[0]}_{b[1]}.jpg"
        if not p.exists():
            continue
        if p not in _open:
            _open[p] = np.asarray(Image.open(p).convert("RGB"))
        a, k = _open[p], metres / px
        xs, zs = np.meshgrid(np.arange(max(x0, b[0] * metres), min(x1, (b[0] + 1) * metres), k) + k / 2, np.arange(max(z0, b[1] * metres), min(z1, (b[1] + 1) * metres), k) + k / 2)
        xs, zs = xs.ravel(), zs.ravel()
        inside = shapely.contains_xy(shape.buffer(-k), xs, zs)
        if inside.sum() < 6:
            continue
        i, j = np.clip(((zs[inside] - b[1] * metres) / k).astype(int), 0, px - 1), np.clip(((xs[inside] - b[0] * metres) / k).astype(int), 0, px - 1)
        c = np.median(true.tone(true.linear(a[i, j][None]))[0], 0)
        return tuple(int(v) for v in true.srgb(c[None])[0])
    return None


def rect(shape):
    """Middle, angle of the long side (radians, x towards z), length, width."""
    q = shapely.get_coordinates(shapely.minimum_rotated_rectangle(shape))
    a, b = q[1] - q[0], q[2] - q[1]
    la, lb = np.hypot(*a), np.hypot(*b)
    long = a if la >= lb else b
    return (*q[:4].mean(0), float(np.arctan2(long[1], long[0])) % np.pi, max(la, lb), min(la, lb))


def bare(rows: list) -> list:
    """Without the grounds of no game that a game's ground lies on, a stadium's oval: round the pitch the photograph is truer."""
    shapes = [affinity.translate(affinity.rotate(shapely.box(-le / 2, -w / 2, le / 2, w / 2), a / 1000, origin=(0, 0), use_radians=True), x, z)
              for _, x, z, a, le, w, *_ in rows]
    tree = shapely.STRtree(shapes)
    return [r for r, s in zip(rows, shapes, strict=True) if r[0] or not any(
        rows[k][0] and shapes[k].area < s.area and shapes[k].intersection(s).area > 0.5 * shapes[k].area for k in tree.query(s))]


def main() -> None:
    out, left = [], Counter()
    for r in pq.read_table("data/raw/overture/land_use.parquet").to_pylist():
        if r["class"] not in ("pitch", "track"):
            continue
        g, tags = local(shapely.from_wkb(r["geometry"])), dict(r["source_tags"] or [])
        sport = next((s for s in (tags.get("sport") or "").split(";") if s in GAMES), "")
        kind = GAMES.get(sport, 0)
        if r["class"] == "track":
            if not set((tags.get("sport") or "running").split(";")) & {"running", "athletics"}:
                continue
            kind = 6
        lanes = 0
        if g.geom_type == "LineString" and kind == 6 and g.is_ring:
            g, lanes = shapely.Polygon(g).buffer(2.4, join_style="round"), 4      # its middle line: drawn four lanes wide
        elif g.geom_type == "MultiPolygon":
            g = max(g.geoms, key=lambda p: p.area)
        if g.geom_type != "Polygon":
            left["a line"] += 1
            continue
        whole = shapely.Polygon(g.exterior)
        x, z, a, long, wide = rect(whole)
        full = whole.area / (long * wide - (0.2146 * wide * wide if kind == 6 else 0))
        if whole.area < LEAST[kind] or full < 0.86 or long > 260 or (kind == 6 and long < wide * 1.25):
            left[KINDS[kind]] += 1
            continue
        if kind == 6 and not lanes:
            inner = max((shapely.Polygon(h) for h in g.interiors), key=lambda h: h.area, default=None)
            band = (wide - rect(inner)[4]) / 2 if inner is not None else 0
            lanes = int(tags.get("lanes") or 0) or round(band / 1.22)
            if not 2 <= lanes <= 9:
                left["track without lanes"] += 1
                continue
        c = colour(g)
        if c is None:
            left["no photograph"] += 1
            continue
        out.append([kind, round(x * 10), round(z * 10), round(a * 1000), round(long * 10), round(wide * 10), *c, lanes])
    out = bare(out)
    out.sort(key=lambda r: (r[1] // 20000, r[2] // 20000, r[0]))
    body = json.dumps({"kinds": KINDS, "rows": out}, separators=(",", ":")).encode()
    p = Path("web/models/sport.json.gz")
    p.write_bytes(gzip.compress(body, 9, mtime=0))
    print(f"{len(out)} pitches, {p.stat().st_size / 1e3:.0f} kB:", Counter(KINDS[r[0]] for r in out), "left out:", dict(left))


if __name__ == "__main__":
    main()
