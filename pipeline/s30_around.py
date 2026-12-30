"""The land round the city: as far as the City's orthophoto reaches, not only to the administrative border.

The ground's grid (terrain.bin.gz) has heights well past the border, and so have the photograph and the grid's mean colours
(ground_rgb.bin.gz): the airport, Velika Gorica and the country between them. The map used to end at the border all the
same. Here every cell the photograph covers becomes ground. No building stands on it: the city's 3D model ends at the border.

Out: a new streets' version, a copy of the last one with terrain.bin.gz anew.

    python -m pipeline.s30_around v20261230-around
"""
import argparse
import gzip
import json
import shutil
import struct
from pathlib import Path

import numpy as np
from scipy import ndimage

from . import terrain

WEB = Path("web") / "data"
KEEP = 2              # cells left between the photograph's own edge and the land's


def widened(t: dict, have: np.ndarray) -> tuple[np.ndarray, bytes, int]:
    """Classes, rings and edge cells once the land goes as far as the photograph (have: its nodes). A cell that only the
    border cut is whole now."""
    cls = t["cls"].copy()
    cells = have[:-1, :-1] & have[1:, :-1] & have[:-1, 1:] & have[1:, 1:]
    cells = ndimage.binary_erosion(cells, iterations=KEEP)
    out = cls == terrain.OUTSIDE
    border = (cls == terrain.EDGE) & ndimage.binary_dilation(out, structure=np.ones((3, 3))) & cells
    keep, o = [], 0
    for gone, cell in zip(border[cls == terrain.EDGE], terrain.read_rings(t["rings"], t["n_edge"]), strict=True):
        n = 1 + sum(1 + sum(2 + 2 * len(r) for r in poly) for poly in cell)
        if not gone:
            keep.append(t["rings"][o:o + n])
        o += n
    cls[(out & cells) | border] = terrain.LAND
    return cls, b"".join(keep), len(keep)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="s30_around")
    ap.add_argument("version")
    args = ap.parse_args(argv)
    current = json.loads((WEB / "current.json").read_text())
    src, dst = WEB / current["streets_version"], WEB / args.version
    t = terrain.unpack(gzip.decompress((src / "terrain.bin.gz").read_bytes()))
    grid = t["grid"]
    raw = gzip.decompress((WEB / current["version"] / "ground_rgb.bin.gz").read_bytes())
    nx, nz = struct.unpack_from("<2I", raw)
    if (nx, nz) != (grid.nx, grid.nz):
        raise SystemExit("the colours are on another grid than the ground")
    white = (np.frombuffer(raw, np.uint8, offset=8).reshape(nz, nx, 4)[..., :3] > 250).all(-1)
    have = ~ndimage.binary_opening(white, structure=np.ones((3, 3)))        # white without end is no photograph
    cls, rings, n_edge = widened(t, have)
    shutil.copytree(src, dst)
    body = terrain.pack(grid, t["h"], t["cut"], t["levels"], t["water_z"], cls, rings, n_edge, t["shore"], t["n_shore"], t["source"])
    (dst / "terrain.bin.gz").write_bytes(gzip.compress(body, 9, mtime=0))
    current["streets_version"] = args.version
    (WEB / "current.json").write_text(json.dumps(current, separators=(",", ":")) + "\n")
    was, now = [(c != terrain.OUTSIDE).sum() * grid.cell ** 2 / 1e6 for c in (t["cls"], cls)]
    print(f"{args.version}: {was:.0f} km2 of ground before, {now:.0f} now; edge cells {t['n_edge']} -> {n_edge}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
