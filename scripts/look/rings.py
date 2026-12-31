"""The plan of a house on its own axes, to model it by: what web/parishes.js, quarters.js and the others are measured from.

    python -m scripts.look.rings GID[+GID…][:turn] …

Prints the middle of the house on the map, the turn of its longer side (what palace(), modern() and chapel() take), and every
part of it in the City's 3D model: height over the ground, area, ring as [u, w]. Heights come in steps, a slope is read off them.
"""

import gzip
import json
import math
import sys

import numpy as np
from shapely.geometry import MultiPoint, Polygon

from pipeline.s21_streets import DATA, parse, parts


def houses(want):
    version = DATA / json.loads((DATA / "current.json").read_text())["version"]
    packs, own = {}, {}
    for t in json.loads((version / "zagreb.json").read_text())["tiles"]:
        if t["pack"] not in packs:
            packs[t["pack"]] = gzip.decompress((version / t["pack"]).read_bytes())
        tile = parse(packs[t["pack"]][t["offset"] : t["offset"] + t["length"]])
        for b in np.flatnonzero(np.isin(tile["gid"], list(want))):
            rings = [(float(h), np.asarray(r, float), hole) for h, rs in parts(tile, b) for r, hole in rs]
            own.setdefault(int(tile["gid"][b]), []).append((tile["ground"][b] / 10, int(tile["year"][b]), rings))
    return own


def show(gids, turn, own):
    points = np.vstack([r for g in gids for _, _, rings in own.get(g, []) for _, r, _ in rings])
    box = np.asarray(MultiPoint(points).convex_hull.minimum_rotated_rectangle.exterior.coords)
    edge = box[1:] - box[:-1]
    long = edge[np.hypot(*edge.T).argmax()]
    if turn is None:
        turn = (math.atan2(long[1], long[0]) + math.pi / 2) % math.pi - math.pi / 2
    middle, c, s = box[:4].mean(0).round(1), math.cos(turn), math.sin(turn)
    print(f"{gids} middle {middle.tolist()} turn {turn:.3f}")
    for g in gids:
        for ground, year, rings in own.get(g, []):
            print(f" {g} ground {ground} year {year}")
            for h, ring, hole in sorted(rings, key=lambda r: -r[0]):
                a = ring - middle
                shape = Polygon(np.c_[a[:, 0] * c + a[:, 1] * s, -a[:, 0] * s + a[:, 1] * c])
                if shape.area > 1.5:
                    line = np.asarray(shape.simplify(0.25).exterior.coords)[:-1].round(1).tolist()
                    print(f"  {'hole ' if hole else ''}{h:.1f} m, {shape.area:.0f} m2: {json.dumps(line)}")


def main(args):
    jobs = [([int(g) for g in a.split(":")[0].split("+")], float(a.split(":")[1]) if ":" in a else None) for a in args]
    own = houses({g for gids, _ in jobs for g in gids})
    for gids, turn in jobs:
        show(gids, turn, own)


if __name__ == "__main__":
    main(sys.argv[1:])
