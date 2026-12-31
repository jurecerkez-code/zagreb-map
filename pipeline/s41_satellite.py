"""When each quarter was built, as the satellites saw it: 1976 to 2011.

The records date some eight thousand of Zagreb's 298,675 houses. But the Landsat satellites have looked at the city since
1972, and their pictures are free. This step takes clear summer scenes of eight times (two to four each, the middle of
them kept) and reads how much of each square of 90 m is built on: how that looks to the satellite is learned from the
scenes of 2010 and 2011, where the City's own outlines of 2012 (s40_years) say what stood there, and carried over to
the older ones after forest, water and the old town have been brought to the same brightness.

What comes out is the share of today's houses that stood in each square at each of the times. It dates no single house. The
film of the city's growth (s36_growth) lets a quarter fill by it, instead of by a guess.

Out: data/raw/landsat/built.npz: years, share[time, row, column] of squares of CELL m from (X0, Z0), north row first.

    uv run python -m pipeline.s41_satellite [--check]
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

from .s40_years import CITY, DATA, ORIGIN, RAW, SIDE

OUT = Path("data/raw/landsat")
STORE = "https://storage.googleapis.com/gcp-public-data-landsat/"
X0, Z0, X1, Z1 = -18000, -14400, 19800, 14400         # metres: the municipality
PIXEL, CELL = 30, 90
BANDS = {"LT05": ("B2", "B3", "B4", "B5", "B7"), "LM01": ("B4", "B5", "B6", "B7"), "LM02": ("B4", "B5", "B6", "B7"), "LM03": ("B4", "B5", "B6", "B7")}
SCENES = {
    1976: ["LM01_L1TP_203028_19760718_20200620_01_T2", "LM01_L1TP_204028_19760719_20200621_01_T2", "LM02_L1TP_204028_19770530_20210125_01_T2", "LM01_L1TP_204028_19750707_20200613_01_T2"],
    1980: ["LM02_L1TP_204028_19790520_20210616_01_T2", "LM02_L1TP_204028_19790625_20210617_01_T2", "LM02_L1TP_204028_19800725_20210623_01_T2", "LM02_L1TP_204028_19810702_20180415_01_T2"],
    1985: ["LT05_L1TP_189028_19840830_20170220_01_T1", "LT05_L1TP_190028_19850723_20171212_01_T1", "LT05_L1TP_190028_19850824_20171212_01_T1", "LT05_L1TP_189028_19860703_20170217_01_T1"],
    1990: ["LT05_L1TP_190028_19900721_20180213_01_T1", "LT05_L1TP_189028_19900730_20180213_01_T1", "LT05_L1TP_189028_19900831_20180213_01_T1", "LT05_L1TP_190028_19910622_20170126_01_T1"],
    1995: ["LT05_L1TP_189028_19940725_20170113_01_T1", "LT05_L1TP_189028_19950813_20180213_01_T1", "LT05_L1TP_190028_19960603_20180213_01_T1", "LT05_L1TP_190028_19940801_20170113_01_T1"],
    2000: ["LT05_L1TP_189028_19980720_20180213_01_T1", "LT05_L1TP_190028_19980812_20180213_01_T1", "LT05_L1TP_189028_20000623_20171211_01_T1", "LT05_L1TP_190028_20000817_20171212_01_T1"],
    2005: ["LT05_L1TP_190028_20040828_20161129_01_T1", "LT05_L1TP_190028_20030623_20161206_01_T1", "LT05_L1TP_189028_20030803_20161205_01_T1", "LT05_L1TP_189028_20060726_20161120_01_T1"],
    2011: ["LT05_L1TP_189028_20110622_20161008_01_T1", "LT05_L1TP_190028_20110629_20161008_01_T1", "LT05_L1TP_189028_20110825_20161008_01_T1", "LT05_L1TP_190028_20100712_20161014_01_T1"],
}


def scene(name: str) -> np.ndarray:
    """A scene's bands over the city, brought to how much light the ground sends back (0 to 1): bands x rows x columns."""
    kept = OUT / f"{name}.npy"
    if kept.exists():
        return np.load(kept)
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.transform import from_origin
    from rasterio.vrt import WarpedVRT
    sensor, path = name[:4], name.split("_")[2]
    folder = f"{STORE}{sensor}/01/{path[:3]}/{path[3:]}/{name}/{name}"
    with urllib.request.urlopen(folder + "_MTL.txt", timeout=60) as r:
        about = r.read().decode()
    said = lambda key: float(re.search(rf"\b{key}\s*=\s*([-+\d.E]+)", about)[1])            # noqa: E731
    sun = math.sin(math.radians(said("SUN_ELEVATION")))
    w, h = (X1 - X0) // PIXEL, (Z1 - Z0) // PIXEL
    where = from_origin(ORIGIN[0] + X0, ORIGIN[1] - Z0, PIXEL, PIXEL)
    out = []
    for band in BANDS[sensor]:
        with rasterio.open(f"/vsicurl/{folder}_{band}.TIF") as src, WarpedVRT(src, crs="EPSG:3765", transform=where, width=w, height=h, resampling=Resampling.bilinear) as v:
            a = v.read(1).astype(np.float32)
        n = band[1:]
        out.append(np.where(a > 0, (a * said(f"REFLECTANCE_MULT_BAND_{n}") + said(f"REFLECTANCE_ADD_BAND_{n}")) / sun, np.nan))
    OUT.mkdir(parents=True, exist_ok=True)
    np.save(kept, np.stack(out).astype(np.float32))
    return np.stack(out)


def squares(a: np.ndarray) -> np.ndarray:
    """Pixels to squares of CELL metres."""
    k = CELL // PIXEL
    return np.nanmean(a.reshape(*a.shape[:-2], a.shape[-2] // k, k, a.shape[-1] // k, k), (-3, -1))


def footprints(year: int) -> tuple[np.ndarray, np.ndarray]:
    """How much of each square the City's map has built on, and which squares it covers at all."""
    side = SIDE // PIXEL
    fine = np.zeros(((Z1 - Z0) // PIXEL, (X1 - X0) // PIXEL), np.float32)
    known = np.zeros(fine.shape, np.float32)
    for t in json.loads((DATA / CITY / "zagreb.json").read_text(encoding="utf-8"))["tiles"]:
        p = RAW / f"{year}_{t['tx']}_{t['tz']}.png"
        x, z = (t["tx"] * SIDE - X0) // PIXEL, (t["tz"] * SIDE - Z0) // PIXEL
        if not p.exists() or x < 0 or z < 0 or x + side > fine.shape[1] or z + side > fine.shape[0]:
            continue
        a = Image.open(p).convert("L").resize((side, side), Image.Resampling.BOX)
        fine[z:z + side, x:x + side] = np.asarray(a, np.float32) / 255
        known[z:z + side, x:x + side] = 1
    return squares(fine), squares(known) == 1


def looks(bands: np.ndarray) -> np.ndarray:
    """What of a scene tells houses from fields: three bands for the first satellites, five for the later ones."""
    ratio = lambda a, b: (a - b) / (np.abs(a) + np.abs(b) + 0.02)                           # noqa: E731
    green, red, near = bands[:3]
    if len(bands) == 3:
        return np.stack([green, red, near, ratio(near, red), ratio(near, green)])
    short, far = bands[3:]
    return np.stack([red, near, short, far, ratio(near, red), ratio(short, near), ratio(far, near), ratio(green, short)])


class Light:
    """What has not changed since the first satellite is most of the picture: forest, meadows, the river, the Lower Town. Every
    scene is brought to the reference's light by the line that fits them, with whatever strays from it left out."""

    def __init__(self) -> None:
        z, x = np.mgrid[Z0 + PIXEL / 2:Z1:PIXEL, X0 + PIXEL / 2:X1:PIXEL]
        self.like = np.nanmedian(np.stack([scene(n) for n in SCENES[2011]]), 0)
        green = (self.like[2] - self.like[1]) / (self.like[2] + self.like[1])
        wood, town = (z < -5000 - 0.45 * np.maximum(0, x + 2000)) & (green > 0.78), np.hypot(x - 100, z - 500) < 1500
        water = self.like[3] < 0.03
        self.still = np.concatenate([np.flatnonzero(wood)[::9], np.flatnonzero(town), np.flatnonzero(water)[::2]])

    def __call__(self, bands: np.ndarray, which: list[int]) -> np.ndarray:
        out = np.empty_like(bands)
        for k, b in enumerate(bands):
            p, q = b.ravel()[self.still], self.like[which[k]].ravel()[self.still]
            on = np.isfinite(p) & np.isfinite(q)
            for _ in range(6):
                gain = q[on].std() / p[on].std()
                off = np.abs((p - p[on].mean()) * gain + q[on].mean() - q)
                here = p[on].mean(), q[on].mean()
                on = np.isfinite(off) & (off < 2.2 * np.sqrt(np.mean(off[on] ** 2)))
            out[k] = (b - here[0]) * gain + here[1]
        return out


def middle(year: int, light: Light, old: bool) -> np.ndarray:
    """The middle of the scenes of one time, square by square, with what lies round each square."""
    from scipy.ndimage import uniform_filter
    got = []
    for name in SCENES[year]:
        b = scene(name)
        b = light(b[[0, 1, 3]] if len(b) == 4 else b, [0, 1, 2] if len(b) == 4 else [0, 1, 2, 3, 4])
        got.append(b[:3] if old else b)
    m = np.nanmedian(np.stack(got), 0)
    m = np.where(np.isfinite(m), m, np.nanmedian(m, (1, 2))[:, None, None])
    f = looks(squares(m) if not old else np.stack([uniform_filter(c, 3) for c in squares(m)]))
    return np.concatenate([f, np.stack([uniform_filter(c, 3) for c in f])])


def terms(f: np.ndarray) -> np.ndarray:
    """Each look, its square and the products: enough for a plain least-squares to bend."""
    x = f.reshape(len(f), -1).T
    n = x.shape[1]
    return np.column_stack([np.ones(len(x)), x, *[x[:, i] * x[:, j] for i in range(n) for j in range(i, n)]])


def learn(f: np.ndarray, share: np.ndarray, ok: np.ndarray):
    """The rule that reads a square's built share out of its looks."""
    mean, sd = f[:, ok].mean(1)[:, None, None], f[:, ok].std(1)[:, None, None]
    a = terms(np.clip((f - mean) / sd, -4, 4))[ok.ravel()]
    w = np.linalg.solve(a.T @ a + 30.0 * np.eye(a.shape[1]), a.T @ share.ravel()[ok.ravel()])
    return lambda g: (terms(np.clip((g - mean) / sd, -4, 4)) @ w).reshape(share.shape)


def rising(a: np.ndarray) -> np.ndarray:
    """The nearest series that never falls (pool adjacent violators), along the first axis."""
    out = a.astype(float).copy()
    # Of all averages from i back to j the largest least one: the min-max form, a few times are quick to go through.
    n = len(a)
    total = np.concatenate([np.zeros((1, *a.shape[1:])), np.cumsum(a, 0)])
    for i in range(n):
        out[i] = np.max([np.min([(total[k + 1] - total[j]) / (k + 1 - j) for k in range(i, n)], 0) for j in range(i + 1)], 0)
    return out


def standing(x: np.ndarray, z: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """The times of the pictures, the share of today's houses that stood at each of them in every block of 270 m (time x
    block), and each house's block: -1 where too little stands to be read. What stood later than a time and does not
    now (a farm that made way for an estate) is not counted."""
    from scipy.ndimage import uniform_filter
    d = np.load(OUT / "built.npz")
    years, share = d["years"], d["share"].astype(float)
    now, early = (uniform_filter(q.astype(float), 3) for q in (share[-1], d["early"]))
    part = np.stack([(uniform_filter(s, 3) + 0.01) / ((early if y < 1984 else now) + 0.01) for y, s in zip(years, share, strict=True)])
    row, col = np.mgrid[:share.shape[1], :share.shape[2]]
    middle_ = np.hypot(X0 + (col + 0.5) * CELL, Z0 + (row + 0.5) * CELL)
    core = (middle_ < 2200) & (now > 0.15)                              # the old town stands as it stood: the pictures' own drift
    part /= np.median(part[:, core], 1)[:, None, None]
    part = np.minimum.accumulate(part[::-1], 0)[::-1]
    part = np.clip((part - 0.05) / 0.8, 0, 1)[:, 1::3, 1::3]           # nothing is ever read as quite empty or quite full
    w = part.shape[2]
    i, j = np.floor((x - X0) / (3 * CELL)).astype(int), np.floor((z - Z0) / (3 * CELL)).astype(int)
    ok = (i >= 0) & (j >= 0) & (i < w) & (j < part.shape[1])
    block = np.where(ok, np.clip(j, 0, part.shape[1] - 1) * w + np.clip(i, 0, w - 1), -1)
    readable = (now[1::3, 1::3] > 0.06).ravel()
    return years, part.reshape(len(years), -1), np.where(ok & readable[block], block, -1)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="s41_satellite")
    ap.add_argument("--fetch", action="store_true")
    args = ap.parse_args(argv)
    os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")
    names = [n for s in SCENES.values() for n in s]
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(scene, names))
    if args.fetch:
        return 0
    from scipy.ndimage import uniform_filter
    share, known = footprints(2012)
    light, times = Light(), list(SCENES)
    col = np.arange(share.shape[1]) // 12 + np.arange(share.shape[0])[:, None] // 12
    held = col % 4 == 0                                       # a quarter of the town, in blocks of a kilometre, is not learned from
    built = {}
    for old in (True, False):
        now = middle(2011, light, old)
        truth = uniform_filter(share, 3) if old else share
        rule = learn(now, truth, known & ~held)
        read = rule(now)
        off = held & known
        print(f"{'three' if old else 'five'} bands, held out: explains {1 - ((read - truth)[off]**2).mean() / truth[off].var():.0%} of the built share")
        for year in times:
            if (year < 1984) == old:
                built[year] = np.clip(rule(middle(year, light, old)), 0, 1)
        if old:
            base = np.clip(read, 0, 1)
    series = np.stack([built[y] for y in times]).astype(np.float32)
    np.savez_compressed(OUT / "built.npz", years=np.array(times), share=series, early=base.astype(np.float32), truth=share, known=known)
    for y, s in zip(times, series, strict=True):
        print(y, f"{s[known].mean():.4f} of the land with houses, in all {s[known].sum() * CELL**2 / 1e6:.1f} km2 built on")
    print(2012, f"{share[known].mean():.4f} by the City's map")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
