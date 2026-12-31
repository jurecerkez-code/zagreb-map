"""What stands in the streets: tram platforms, shelters, stop signs, benches, bins, bollards, cycle stands, post boxes,
kiosks, hedges and fences, each where OpenStreetMap has it (by way of Overture's release, pipeline/overture.py).

    python -m pipeline.s24_furniture

Mapped is where a thing is and, where the tags say so, whether a stop has its shelter, bench and bin. Worked out here is
the rest: which way it faces (a shelter the track or the street it serves, a bench the path beside it), how far a tram
platform reaches (the mapped line's width is not surveyed: PLATFORM_W, less the tram's own room and the carriageway) and a
step off the asphalt or out of a wall where the map's width or outline and the mapped point do not agree.

Out: furniture.bin.gz in the streets' version (data/current.json streets_version), read by web/furniture.js:
  'FUR1', the counts of things, line points and lines, platform points and platforms; then column by column, so that it
  packs: x and z in 5 cm steps from the one before (int32), the turn in 1/256 of a circle, the kind, a number (uint8);
  the hedges' and fences' points the same way with a count and a kind a line; the platforms' outlines likewise.
"""
from __future__ import annotations

import argparse
import collections
import gzip
import json
import struct
from pathlib import Path

import numpy as np
import shapely
from shapely import STRtree

from . import compact
from .dense import read
from .s21_streets import CARS, DATA, OVERTURE, houses, local

SHELTER, TRAM_SIGN, BUS_SIGN, BENCH, SEAT, BIN, BOLLARD, CYCLES, POST_BOX, RECYCLING, KIOSK = range(11)
HEDGE, FENCE = range(2)
PLATFORM_W, TRAM_ROOM = 3.0, 1.38          # metres: a platform mapped as a line; from the track's middle to a platform's edge
STEP = 0.05
REACH = 25_000                             # metres from the main square: past it the real street is not drawn in detail


SPRING = (60.51, 14.06, 9.0)               # Manduševac: x, z and how far its posts and chains reach (web/trg.js WELL)


# A kiosk's length and depth in one byte: sixteen steps each, metres from and to the step (web/furniture.js kioskSize).
LONG, DEEP = (1.6, 0.8), (1.4, 0.3)


def kiosk(shape, look):
    """(middle, turn, number) of a small shop on the pavement: its box, its long side towards look (a point); None where it
    is no such thing."""
    c = np.asarray(shape.minimum_rotated_rectangle.exterior.coords)[:4]
    a, b = c[1] - c[0], c[2] - c[1]
    if np.hypot(*a) < np.hypot(*b):
        a, b = b, a
    long, deep = np.hypot(*a), np.hypot(*b)
    if long > LONG[0] + 15.5 * LONG[1] or deep > DEEP[0] + 15.5 * DEEP[1] or deep < 1.2:
        return None
    mid = c.mean(axis=0)
    out = b / deep if np.dot(b, np.asarray(look) - mid) > 0 else -b / deep
    step = [int(np.clip(round((v - s0) / s), 0, 15)) for v, (s0, s) in ((long, LONG), (deep, DEEP))]
    return mid, float(np.arctan2(out[1], out[0])), step[0] * 16 + step[1]


def kiosks_in(path: Path):
    """(x, z, turn in 1/256 of a circle, length, depth) of every kiosk in a furniture.bin.gz."""
    raw = read(path)
    n = struct.unpack_from("<I", raw, 4)[0]
    x, z = (np.cumsum(np.frombuffer(raw, "<i4", n, 24 + 4 * n * k)) * STEP for k in (0, 1))
    pad = -(-n // 4) * 4
    turn, kind, number = (np.frombuffer(raw, "u1", n, 24 + 8 * n + pad * k) for k in range(3))
    for i in np.flatnonzero(kind == KIOSK):
        yield float(x[i]), float(z[i]), int(turn[i]), LONG[0] + LONG[1] * (number[i] >> 4), DEEP[0] + DEEP[1] * (number[i] & 15)


def tags(row: dict) -> dict:
    return dict(row["source_tags"] or [])


def facing(p, lines, tree, reach: float):
    """(the angle from p to the nearest of the lines, its distance), x east and z south; None past reach."""
    j = tree.query_nearest(shapely.Point(p), max_distance=reach, all_matches=False)
    if not len(j):
        return None
    q = shapely.get_coordinates(shapely.shortest_line(shapely.Point(p), lines[j[0]]))[1]
    d = float(np.hypot(*(q - p)))
    return (float(np.arctan2(q[1] - p[1], q[0] - p[0])), d) if d > 0.05 else None


def longest_axis(shape) -> np.ndarray:
    """The two ends of a shape's long axis: a line's own ends, a polygon's box's middle line."""
    if shape.geom_type == "LineString":
        c = np.asarray(shape.coords)
        return np.array([c[0], c[-1]])
    c = np.asarray(shape.minimum_rotated_rectangle.exterior.coords)[:4]
    a, b = c[1] - c[0], c[2] - c[1]
    if np.hypot(*a) >= np.hypot(*b):
        return np.array([(c[0] + c[3]) / 2, (c[1] + c[2]) / 2])
    return np.array([(c[0] + c[1]) / 2, (c[2] + c[3]) / 2])


def platform(shape, rails, rail_tree, roads, road_tree):
    """The ground a tram platform covers: the mapped polygon, or the mapped line at its usual width, clear of the trams and
    of the carriageway; None where little is left, for there one waits on the pavement."""
    whole = shape if shape.geom_type in ("Polygon", "MultiPolygon") else shape.buffer(PLATFORM_W / 2, cap_style="flat", join_style="mitre")
    whole = shapely.make_valid(whole)
    near = rail_tree.query(whole, predicate="dwithin", distance=TRAM_ROOM)
    out = whole.difference(shapely.union_all([rails[j].buffer(TRAM_ROOM) for j in near])) if len(near) else whole
    near = road_tree.query(out, predicate="intersects")
    if len(near):
        out = out.difference(shapely.union_all(roads[near]))
    parts = [p for p in shapely.get_parts(out) if p.geom_type == "Polygon"]
    if not parts:
        return None
    best = max(parts, key=lambda p: p.area).simplify(0.06)
    # A strip too thin to stand on is a kerb, not a platform.
    return best if best.area > 0.45 * whole.area and not best.buffer(-0.55).is_empty and best.area > 12 else None


def columns(points: np.ndarray) -> bytes:
    """x and z in steps of 5 cm, each from the one before, as two columns of int32."""
    q = np.round(points / STEP).astype(np.int64)
    d = np.diff(q, axis=0, prepend=np.zeros((1, 2), np.int64)).astype("<i4")
    return d[:, 0].tobytes() + d[:, 1].tobytes()


def by_place(points: np.ndarray, cell: float = 100.0) -> np.ndarray:
    c = np.floor(points / cell).astype(int)
    return np.lexsort((points[:, 1], points[:, 0], c[:, 0], c[:, 1]))


def ways_of(folder: Path, doc: dict):
    """The middle lines of the streets' rails, carriageways and footways, and half the width of each carriageway."""
    lines = {k: [] for k in ("rail", "car", "walk")}
    for w in compact.read_roads2(doc["roads2"], gzip.decompress((folder / "roads2.bin.gz").read_bytes())):
        if len(w["points"]) < 2:
            continue
        line = shapely.LineString(np.asarray(w["points"], float)[:, [0, 2]])
        kind = "rail" if w["cls"] == "tram" else "car" if w["cls"] in CARS else "walk" if w["cls"] in ("footway", "pedestrian", "path", "steps", "cycleway") else None
        if kind:
            lines[kind].append((line, w["w"] / 2))
    return *(np.array([a for a, _ in lines[k]], dtype=object) for k in ("rail", "car", "walk")), np.array([b for _, b in lines["car"]])


def main(argv=None):
    import pyarrow.parquet as pq
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--infrastructure", type=Path, default=OVERTURE / "infrastructure.parquet")
    ap.add_argument("--buildings", type=Path, default=OVERTURE / "building.parquet")
    args = ap.parse_args(argv)
    current = json.loads((DATA / "current.json").read_text())
    folder = DATA / current["streets_version"]
    doc = json.loads((folder / "streets.json").read_text(encoding="utf-8"))
    rails, cars, walks, half = ways_of(folder, doc)
    rail_tree, car_tree, walk_tree = STRtree(rails), STRtree(cars), STRtree(walks)
    roads = shapely.buffer(cars, half - 0.05)
    road_tree = STRtree(roads)
    built = houses(DATA / current["version"])
    solid = np.array([h.shape for h in built if str(h.gid) not in doc["open"] and h.gid not in set(doc["gone"])], dtype=object)
    solid_tree = STRtree(solid)
    # The kiosks the city's model does not have: small shops on Overture's map with no house of the city's where they stand.
    shops = pq.read_table(args.buildings, columns=["geometry", "class"])
    shops = shapely.make_valid(local([g for g, k in zip(shops["geometry"].to_pylist(), shops["class"].to_pylist(), strict=True) if k in ("kiosk", "retail", "commercial")]))
    area = shapely.area(shops)
    shops = [g for g in shops[(area > 3.5) & (area < 45)] if not len(solid_tree.query(g, predicate="dwithin", distance=0.5)) and np.hypot(g.centroid.x, g.centroid.y) < REACH]
    kiosks = []
    for g in shops:
        p = np.array([g.centroid.x, g.centroid.y])
        for these, tree, reach in ((rails, rail_tree, 25), (walks, walk_tree, 20), (cars, car_tree, 40)):
            f = facing(p, these, tree, reach)
            if f:
                break
        own = kiosk(g, p + (np.array([np.cos(f[0]), np.sin(f[0])]) if f else (0, 1)))
        if own:
            kiosks.append((*own[0], own[1], KIOSK, own[2]))
    solid = np.concatenate([solid, np.array(shops, dtype=object)])
    solid_tree = STRtree(solid)
    # Roofs on posts the city's model has: a stop that waits under one needs no second shelter.
    roof_tree = STRtree(np.array([h.shape for h in built if str(h.gid) in doc["open"]], dtype=object))
    shapely.prepare(solid)
    shapely.prepare(roads)

    rows = [r for r in pq.read_table(args.infrastructure).to_pylist()]
    shapes = local([r["geometry"] for r in rows])
    middle = shapely.get_coordinates(shapely.centroid(shapes))
    keep = np.hypot(*middle.T) < REACH
    things, islands, runs = [*kiosks], [], []          # (x, z, turn, kind, number), outlines, (points, kind)
    lost = collections.Counter()

    def free(p, r: float) -> bool:
        g = shapely.Point(p).buffer(r)
        return not len(solid_tree.query(g, predicate="intersects")) and not len(road_tree.query(g, predicate="intersects")) \
            and not len(rail_tree.query(shapely.Point(p), predicate="dwithin", distance=TRAM_ROOM + r - 0.1))

    def put(p, turn, kind, number=0, r=0.4, slide=(0.0, 0.0), tries=1):
        """A thing at p, or the nearest free place along `slide` (a step in metres), each side in turn; else it goes."""
        for k in range(tries):
            q = np.asarray(p, float) + np.asarray(slide) * ((k + 1) // 2) * (1 if k % 2 else -1)
            if free(q, r):
                things.append((q[0], q[1], turn, kind, number))
                return True
        lost[kind] += 1
        return False

    def off_road(p, r: float):
        """p, pushed to the kerb where the map's street is wider than the mapped point allows for."""
        p = np.asarray(p, float)
        for _ in range(4):
            j = car_tree.query(shapely.Point(p), predicate="dwithin", distance=half.max() + r)
            worst = max(((half[i] + r - cars[i].distance(shapely.Point(p)), i) for i in j), default=(0, None))
            if worst[0] <= 0.01:
                return p
            q = shapely.get_coordinates(shapely.shortest_line(cars[worst[1]], shapely.Point(p)))
            v = q[1] - q[0]
            n = np.hypot(*v)
            if n < 0.05 or worst[0] > 4.5:
                return p
            p = p + v / n * (worst[0] + 0.02)
        return p

    for i in np.flatnonzero(keep):
        row, g, t = rows[i], shapes[i], tags(rows[i])
        cls, c = row["class"], middle[i]
        if cls == "platform" and (t.get("tram") == "yes" or t.get("railway") == "platform") and t.get("railway") != "construction":
            face = facing(c, rails, rail_tree, 12)
            if face is None:                                  # a railway station's, or one no tram passes any more
                continue
            own = platform(g, rails, rail_tree, roads, road_tree) if g.geom_type != "Point" else None
            if own is not None and len(solid_tree.query(own, predicate="intersects")):
                own = None
            if own is not None:
                islands.append(np.asarray(own.exterior.coords)[:-1])
                shapely.prepare(own)
            a, b = longest_axis(own if own is not None else g) if g.geom_type != "Point" else np.array([c, c])
            along = (b - a) / max(np.hypot(*(b - a)), 1e-6)
            mid = (a + b) / 2
            face = facing(mid, rails, rail_tree, 12) or face
            to = np.array([np.cos(face[0]), np.sin(face[0])])
            back = min(0.6, max(0.0, (own.area / max(np.hypot(*(b - a)), 1) / 2 - 0.62) if own is not None else 0.3))
            at = mid - to * back
            roofed = len(roof_tree.query(own if own is not None else g, predicate="dwithin", distance=1.5)) > 0
            if not roofed and (t.get("shelter") == "yes" or t.get("covered") == "yes"):
                put(at, face[0], SHELTER, int(t.get("bench") != "no"), 0.45, along * 1.5, 13)
            elif roofed or t.get("bench") == "yes":
                put(at, face[0], BENCH, 0, 0.3, along * 1.5, 9)
            if t.get("bin") == "yes":
                put(at + along * 3.4, face[0], BIN, 0, 0.2, along * 1.2, 7)
            # The sign stands where the first door halts: the end the trams run towards. They keep right, so with the
            # track on the platform's left hand they run along (x east, z south: a quarter turn right of the way to it).
            ahead = np.array([to[1], -to[0]]) * -1.0
            end = b if np.dot(b - a, ahead) > 0 else a
            put(end - (ahead * 1.2) + to * 0.1, face[0], TRAM_SIGN, 0, 0.15, -ahead * 1.0, 7)
        elif cls == "bus_stop":
            p = off_road(c, 0.55)
            face = facing(p, cars, car_tree, 18)
            if face is None:
                continue
            to = np.array([np.cos(face[0]), np.sin(face[0])])
            along = np.array([-to[1], to[0]])
            put(p, face[0], BUS_SIGN, 0, 0.12, along * 1.0, 5)
            if (t.get("shelter") == "yes" or t.get("covered") == "yes") and not len(roof_tree.query(shapely.Point(p), predicate="dwithin", distance=6)):
                put(p - to * 1.35 - along * 3.0, face[0], SHELTER, int(t.get("bench") != "no"), 0.6, along * 1.5, 9)
            elif t.get("bench") == "yes":
                put(p - to * 0.8 - along * 2.0, face[0], BENCH, 0, 0.35, along, 5)
            if t.get("bin") == "yes":
                put(p - to * 0.3 + along * 0.9, face[0], BIN, 0, 0.2, along, 5)
        elif cls == "bench":
            p = c if g.geom_type != "LineString" else np.asarray(g.interpolate(0.5, normalized=True).coords[0])
            if t.get("direction", "").replace(".", "").isdigit():
                turn = np.radians(float(t["direction"]) - 90)               # a compass bearing: north is -z
            elif g.geom_type == "LineString":
                a, b = longest_axis(g)
                turn = float(np.arctan2(b[1] - a[1], b[0] - a[0])) + np.pi / 2
            else:
                f = facing(p, walks, walk_tree, 12) or facing(p, cars, car_tree, 25)
                turn = f[0] if f else 0.0
            put(off_road(p, 0.5), turn, SEAT if t.get("backrest") == "no" else BENCH, int(t.get("material") in ("concrete", "stone")), 0.25)
        elif cls == "waste_basket":
            f = facing(c, walks, walk_tree, 12) or (0.0, 0)
            put(off_road(c, 0.35), f[0], BIN, 0, 0.18)
        elif cls == "bollard":
            if g.geom_type == "LineString":
                n = max(1, round(g.length / 1.5))
                for k in range(n + 1):
                    put(g.interpolate(k / n, normalized=True).coords[0], 0.0, BOLLARD, 0, 0.05)
            elif not len(rail_tree.query(g, predicate="dwithin", distance=1.4)):
                things.append((c[0], c[1], 0.0, BOLLARD, 0))        # one that shuts a way stands in its middle
        elif cls == "bicycle_parking":
            f = facing(c, walks, walk_tree, 12) or facing(c, cars, car_tree, 25) or (0.0, 0)
            many = int(t["capacity"]) if t.get("capacity", "").isdigit() else 6
            put(off_road(c, 0.9), f[0], CYCLES, int(np.clip(round(many / 2), 2, 8)), 0.5)
        elif cls == "post_box":
            f = facing(c, walks, walk_tree, 12) or facing(c, cars, car_tree, 25) or (0.0, 0)
            put(off_road(c, 0.4), f[0], POST_BOX, 0, 0.2)
        elif cls == "recycling" and t.get("recycling_type") != "centre":
            f = facing(c, cars, car_tree, 25) or facing(c, walks, walk_tree, 12) or (0.0, 0)
            held = [t.get(f"recycling:{k}") == "yes" for k in ("paper", "plastic_packaging", "glass")]
            held[1] |= t.get("recycling:plastic") == "yes"
            held[2] |= t.get("recycling:glass_bottles") == "yes"
            put(off_road(c, 1.0), f[0], RECYCLING, sum(1 << k for k, v in enumerate(held if any(held) else [1, 1, 0]) if v), 0.6)
        elif cls in ("hedge", "fence") and g.geom_type in ("LineString", "Polygon"):
            if np.hypot(*(c - SPRING[:2])) < SPRING[2]:        # Manduševac's chains, which its own model has (blender/trg.py)
                continue
            line = g if g.geom_type == "LineString" else g.exterior
            # Through a gate it is open: what lies on a carriageway or in a house goes.
            near, inside = road_tree.query(line, predicate="intersects"), solid_tree.query(line, predicate="intersects")
            if len(near):
                line = line.difference(shapely.union_all(roads[near]))
            if len(inside):
                line = line.difference(shapely.union_all(solid[inside]))
            for part in shapely.get_parts(line):
                part = part.simplify(0.12)
                if part.geom_type == "LineString" and part.length > 1.0:
                    runs.append((np.asarray(part.coords), HEDGE if cls == "hedge" else FENCE))

    # Two of a kind on one spot are one thing mapped twice.
    seen, kept = set(), []
    for a in things:
        key = (round(a[0]), round(a[1]), a[3])
        if key not in seen or a[3] == BOLLARD:
            kept.append(a)
        seen.add(key)
    own = np.array(kept, float)
    own = own[by_place(own[:, :2])]
    runs = [runs[k] for k in by_place(np.array([r[0][0] for r in runs]))]
    islands = [islands[k] for k in by_place(np.array([r[0] for r in islands]))]
    pad = lambda b: b + b"\0" * (-len(b) % 4)  # noqa: E731
    buf = b"FUR1" + struct.pack("<5I", len(own), sum(len(p) for p, _ in runs), len(runs), sum(len(p) for p in islands), len(islands))
    buf += columns(own[:, :2]) + pad((np.round(own[:, 2] / (2 * np.pi) * 256).astype(int) & 255).astype(np.uint8).tobytes())
    buf += pad(own[:, 3].astype(np.uint8).tobytes()) + pad(own[:, 4].astype(np.uint8).tobytes())
    buf += columns(np.concatenate([p for p, _ in runs])) + pad(np.array([len(p) for p, _ in runs], "<u2").tobytes()) + pad(np.array([k for _, k in runs], np.uint8).tobytes())
    buf += columns(np.concatenate(islands)) + pad(np.array([len(p) for p in islands], "<u2").tobytes())
    out = folder / "furniture.bin.gz"
    out.write_bytes(gzip.compress(buf, 9, mtime=0))
    names = ("shelters", "tram signs", "bus signs", "benches", "seats", "bins", "bollards", "cycle stands", "post boxes", "recycling", "kiosks")
    print(", ".join(f"{n} {int((own[:, 3] == k).sum()):,} (-{lost[k]})" for k, n in enumerate(names)))
    print(f"platforms {len(islands)}, hedges {sum(k == HEDGE for _, k in runs):,}, fences {sum(k == FENCE for _, k in runs):,}; {out.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
