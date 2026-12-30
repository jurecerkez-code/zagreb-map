"""Who may go where: one-way streets, streets shut to cars, crosswalks and pavements, a byte for each mapped way.

The published ways (roads2) carry a class and a width and no more, so the page's cars drove both ways through one-way
streets and round and round a roundabout. OpenStreetMap knows better, and Overture's release keeps it
(access_restrictions). The published ways have no OpenStreetMap id, so each is told by the segment of its own class that
runs along its longest piece.

A byte: bits 0-1  1 one way as the way is drawn, 2 one way against it
        bit 2     shut to motor traffic (or open to residents, buses and deliveries alone)
        bit 3     a crosswalk            bit 4  a pavement mapped on its own

In: the streets version data/current.json names and pipeline/overture.py's segments. Out: rules.bin.gz beside the ways.

    uv run --with pyarrow python -m pipeline.s23_traffic_rules
"""
from __future__ import annotations

import argparse
import gzip
import json
from pathlib import Path

import numpy as np
import shapely
from shapely import STRtree

from . import compact
from .s21_streets import CARS, OVERTURE, local

DATA = Path("web/data")
ALONG, AGAINST, SHUT, CROSSWALK, PAVEMENT = 1, 2, 4, 8, 16
MOTOR = {"motor_vehicle", "vehicle", "car"}
NEAR_M = 7.0        # metres: s21_streets moves a line at most six


def rule(row: dict) -> int:
    """The byte of one segment, one way being told as the segment runs."""
    bits, shut, open_ = 0, False, False
    for a in row.get("access_restrictions") or []:
        when = a.get("when") or {}
        if when.get("during") or when.get("vehicle"):
            continue                                    # by the hour, or for lorries: a car may go there now
        mode, heading = set(when.get("mode") or []), when.get("heading")
        if mode and not mode & MOTOR:
            continue
        if a["access_type"] == "denied" and heading in ("backward", "forward"):
            bits |= ALONG if heading == "backward" else AGAINST
        elif a["access_type"] == "denied" and not heading:
            shut = True
        elif a["access_type"] in ("allowed", "designated") and not heading and not when.get("recognized") and not when.get("using"):
            open_ = True
    if bits & 3 == 3:
        bits &= ~3
    if shut and not open_:
        bits |= SHUT
    if row.get("subclass") == "crosswalk":
        bits |= CROSSWALK
    if row.get("subclass") == "sidewalk":
        bits |= PAVEMENT
    return bits


def longest(way: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """The middle of a way's longest piece, and which way it runs there."""
    d = np.diff(way, axis=0)
    n = np.hypot(*d.T)
    k = int(n.argmax())
    return (way[k] + way[k + 1]) / 2, d[k] / max(n[k], 1e-9)


def beside(m: np.ndarray, d: np.ndarray, seg: np.ndarray) -> tuple[float, float]:
    """How far the point m is from a segment, and the cosine between the direction d and the segment's there."""
    p, e = seg[:-1], np.diff(seg, axis=0)
    t = np.clip(((m - p) * e).sum(1) / np.maximum((e * e).sum(1), 1e-9), 0, 1)
    off = np.hypot(*(p + e * t[:, None] - m).T)
    j = int(off.argmin())
    return float(off[j]), float(e[j] @ d / max(np.hypot(*e[j]), 1e-9))


def turned(bits: int) -> int:
    """The byte of the same street drawn the other way round."""
    one = bits & 3
    return (bits & ~3) | (3 - one) if one else bits


def main(argv=None):
    import pyarrow.parquet as pq
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--segments", type=Path, default=OVERTURE / "segment.parquet")
    args = ap.parse_args(argv)
    folder = DATA / json.loads((DATA / "current.json").read_text())["streets_version"]
    doc = json.loads((folder / "streets.json").read_text(encoding="utf-8"))["roads2"]
    ways = compact.read_roads2(doc, gzip.decompress((folder / "roads2.bin.gz").read_bytes()))
    rows = pq.read_table(args.segments).to_pylist()
    lines = local([r["geometry"] for r in rows])
    tree = STRtree(lines)
    out, known = np.zeros(len(ways), np.uint8), 0
    for i, w in enumerate(ways):
        p = np.asarray(w["points"], float)[:, [0, 2]]
        if len(p) < 2 or w["cls"] == "tram":
            continue
        m, d = longest(p)
        best, why = None, NEAR_M
        for j in tree.query(shapely.Point(m), predicate="dwithin", distance=NEAR_M):
            if rows[j]["class"] != w["cls"]:
                continue
            off, along = beside(m, d, np.asarray(lines[j].coords))
            if abs(along) > 0.94 and off < why:
                best, why = rule(rows[j]) if along > 0 else turned(rule(rows[j])), off
        if best is not None:
            known += 1
            out[i] = best
    car = np.array([w["cls"] in CARS for w in ways])
    drawn = np.array([w["cls"] != "tram" for w in ways])
    (folder / "rules.bin.gz").write_bytes(gzip.compress(out.tobytes(), 9, mtime=0))
    print(f"{known:,} of {drawn.sum():,} ways known; for cars {car.sum():,}: one way {((out & 3 > 0) & car).sum():,}, "
          f"shut {((out & SHUT > 0) & car).sum():,}; crosswalks {(out & CROSSWALK > 0).sum():,}, pavements {(out & PAVEMENT > 0).sum():,}; "
          f"{(folder / 'rules.bin.gz').stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
