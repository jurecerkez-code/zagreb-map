"""Give the shipped roofs their northings back.

s02_lod2 worked every roof out in full and then stored its northings, some five million metres, as float32, which holds
such a number to half a metre. In every tile built from that file (v20261110-roofs2) each roof vertex therefore lies up to
25 cm north or south of where it belongs, and ridges, eaves and hips come out ragged. The step itself is mended; until the
city is built from its sources again, this puts the vertices back as far as what is left tells where they were:

- a roof's corner that is a corner of its building's outline (outlines are true to a decimetre) goes back onto it, and a
  vertex over one of its sides onto that side;
- eastings and heights are true, so the vertices of a sloping face lie in one plane only when their northings are right:
  all the faces of a building are solved together.

A vertex never leaves the half metre it was rounded to. Nothing else in a tile changes, not even its length: only the
bytes of those northings. Run on its own: python -m pipeline.roof_north [version]
"""
import argparse
import gzip
import json
import os
import struct
from concurrent.futures import ProcessPoolExecutor
from multiprocessing import get_context
from pathlib import Path

import numpy as np
from scipy import sparse
from scipy.sparse.linalg import spsolve

from .tiles_decode import parse

STEP = 5                       # decimetres: what a float32 holds a northing of five million metres to
HALF = STEP / 2
ROUND2 = STEP ** 2 / 12        # the variance of that rounding, dm2
FINE2 = 0.12                   # and of what the tile itself rounds: decimetres, and the float32 easting's 3 cm
NEAR = 3.0                     # a corner this far off northwards, one decimetre eastwards, is the same corner


def outline(t: dict, b: int) -> np.ndarray:
    """Every side of building b's parts, (ax, az, bx, bz) in the tile's decimetres."""
    sides = []
    for p in range(t["partStart"][b], t["partStart"][b + 1]):
        for r in range(t["ringStart"][p], t["ringStart"][p + 1]):
            ring = t["xz"][t["vertStart"][r]:t["vertStart"][r + 1]].astype(float)
            sides.append(np.c_[ring, np.roll(ring, -1, axis=0)])
    return np.concatenate(sides) if sides else np.zeros((0, 4))


def known(x: np.ndarray, z: np.ndarray, sides: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """(northing, variance) of each vertex where the outline tells it; variance inf where it does not."""
    value, var = np.zeros(len(x)), np.full(len(x), np.inf)
    if not len(sides):
        return value, var
    ax, az, bx, bz = sides.T
    # over a side that runs more east than north, the easting tells the northing
    dx, dz = bx - ax, bz - az
    ok = np.abs(dx) > 0.25 * np.abs(dz)
    if ok.any():
        k = dz[ok] / dx[ok]
        at = az[ok] + (x[:, None] - ax[ok]) * k
        off = np.abs(at - z[:, None])
        lo, hi = np.minimum(ax, bx)[ok], np.maximum(ax, bx)[ok]
        off[(x[:, None] < lo - 1) | (x[:, None] > hi + 1)] = np.inf
        i = off.argmin(1)
        near = off[np.arange(len(x)), i] <= NEAR
        value[near] = at[np.arange(len(x)), i][near]
        var[near] = (0.4 + k[i] ** 2 * 0.2)[near]
    away = np.abs(ax - x[:, None])
    off = np.abs(az - z[:, None])
    off[away > 1.01] = np.inf
    i = off.argmin(1)
    corner = off[np.arange(len(x)), i] <= NEAR
    value[corner], var[corner] = az[i][corner], 0.1
    return value, var


def faces(x: np.ndarray, z: np.ndarray, h: np.ndarray, tri: np.ndarray) -> list[np.ndarray]:
    """The vertices of each face: s02_lod2 wrote a face's triangles one after another, so a face is a run of triangles
    that hang together by their edges and in which no new vertex is further off the plane than the rounding explains."""
    out, run, seen = [], [], set()
    n = np.zeros(3)

    def plane(ids):
        c = np.array([x[ids].mean(), z[ids].mean(), h[ids].mean()])
        _, _, v = np.linalg.svd(np.c_[x[ids], z[ids], h[ids]] - c, full_matrices=False)
        return c, v[-1]

    for t in tri:
        t = [int(i) for i in t]
        fresh = [i for i in t if i not in seen]
        joined = run and len(fresh) <= 1
        if joined and fresh and len(run) >= 3:
            c, n = plane(np.array(run))
            i = fresh[0]
            off = abs((x[i] - c[0]) * n[0] + (z[i] - c[1]) * n[1] + (h[i] - c[2]) * n[2])
            joined = off <= 1.0 + 3.0 * abs(n[1])
        if not joined:
            if len(run) > 3:
                out.append(np.array(run))
            run, seen = [], set()
            fresh = t
        run += fresh
        seen.update(fresh)
    if len(run) > 3:
        out.append(np.array(run))
    return out


def northings(x: np.ndarray, z: np.ndarray, h: np.ndarray, tri: np.ndarray, sides: np.ndarray) -> np.ndarray:
    """The vertices' northings (dm, z south as in the tile) as they were before the rounding, as near as can be told."""
    x, z, h = (np.asarray(a, float) for a in (x, z, h))
    value, var = known(x, z, sides)
    n = len(x)
    weight = 1 / ROUND2 + np.where(np.isfinite(var), 1 / var, 0)
    right = z / ROUND2 + np.where(np.isfinite(var), value / var, 0)
    now = right / weight
    runs = faces(x, z, h, tri)
    for _ in range(3):
        rows, cols, vals = [], [], []
        eq = f = 0
        for ids in runs:
            # z = a x + b h + c over the face: the noise is all in z, so this is a plain least squares. A face that looks
            # east or west does not fit, for there the height says nothing of the northing, and is left out.
            X = np.c_[x[ids] - x[ids].mean(), h[ids] - h[ids].mean(), np.ones(len(ids))]
            w = np.sqrt(weight[ids])
            sol, _, rank, _ = np.linalg.lstsq(X * w[:, None], now[ids] * w, rcond=1e-3)
            if rank < 3:
                continue
            a, b = sol[:2]
            fine = FINE2 * (1 + a * a + b * b)
            rest = now[ids] - X @ sol
            if fine > 4 * ROUND2 or np.mean((z[ids] - X @ sol) ** 2) > 1.7 * ROUND2 + fine or np.abs(rest).max() > HALF + 3 * np.sqrt(fine):
                continue
            s = 1 / np.sqrt(fine)
            for k, i in enumerate(ids):
                rows += [eq] * 4
                cols += [i, n + 3 * f, n + 3 * f + 1, n + 3 * f + 2]
                vals += [s, -s * X[k, 0], -s * X[k, 1], -s]
                eq += 1
            f += 1
        if not f:
            break
        size = n + 3 * f
        prior = sparse.diags(np.r_[weight, np.full(3 * f, 1e-6)])
        J = sparse.csr_matrix((vals, (rows, cols)), shape=(eq, size))
        M, r = (prior + J.T @ J), np.r_[right, np.zeros(3 * f)]
        now = (np.linalg.solve(M.toarray(), r) if size < 400 else spsolve(M.tocsc(), r))[:n]
    return np.clip(np.round(now), np.ceil(z - HALF - 0.5), np.floor(z + HALF + 0.5)).astype(int)


def mend(tile: bytes) -> bytes:
    """The tile with its roofs' northings put back; same length, every other byte as it was."""
    t = parse(tile)
    if t["v"] != 2:
        return tile
    out = bytearray(tile)
    base = t["end"] - int(t["roofStart"][-1])
    for b, roof in enumerate(t["roofs"]):
        if roof is None or np.any(roof["xz"][:, 1] % STEP):      # finer than the rounding: already right
            continue
        new = roof["xz"].copy()
        new[:, 1] = northings(roof["xz"][:, 0], roof["xz"][:, 1], roof["y"], roof["tri"], outline(t, b))
        at = base + int(t["roofStart"][b]) + 4
        assert struct.unpack_from("<I", tile, at - 4)[0] == len(new)
        out[at:at + 4 * len(new)] = new.astype("<i2").tobytes()
    return bytes(out)


def mend_pack(args: tuple[str, list[tuple[int, int]]]) -> tuple[str, int, int]:
    path, spans = args
    whole = gzip.decompress(Path(path).read_bytes())
    raw, before = bytearray(whole), Path(path).stat().st_size
    for offset, length in spans:
        raw[offset:offset + length] = mend(bytes(raw[offset:offset + length]))
    if raw == whole:
        return Path(path).name, before, before
    from .io import gzip_bytes
    packed = gzip_bytes(bytes(raw))
    Path(path).write_bytes(packed)
    return Path(path).name, before, len(packed)


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(prog="roof_north", description=__doc__.splitlines()[0])
    ap.add_argument("version", nargs="?", help="the data folder; the current one without it")
    args = ap.parse_args(argv)
    data = Path("web/data")
    folder = data / (args.version or json.loads((data / "current.json").read_text())["version"])
    config = json.loads(next(p for p in folder.glob("*.json") if '"packs"' in p.read_text(encoding="utf-8")).read_text(encoding="utf-8"))
    spans: dict[str, list] = {}
    for t in config["tiles"]:
        spans.setdefault(t["pack"], []).append((t["offset"], t["length"]))
    os.environ["OPENBLAS_NUM_THREADS"] = "1"      # the systems are tiny: threads of threads take four times as long
    with ProcessPoolExecutor(mp_context=get_context("spawn")) as ex:
        for name, before, after in ex.map(mend_pack, [(str(folder / k), v) for k, v in spans.items()]):
            print(f"{name}: {before:,} -> {after:,} bytes")


if __name__ == "__main__":
    main()
