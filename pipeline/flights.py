"""The City's orthophoto was flown on more than one day: over Medvednica it changes from a hazy green to a clear, brown one along
a line across the slopes. This evens the two out. The haze is read off the shade between the crowns, hill by hill, and taken
away as pipeline/true_ortho.py tone() does for the city; then the woods north of the line get the mean colour of those south
of it, their hue near by and their brightness only by the kilometre, so that the slopes keep their light and shade.

    evened(a, x0, z0, metres)     a square of the photograph (linear light), toned, as if it had been flown with the rest
"""
import gzip
import json
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

from .true_ortho import GREY, HAZE, linear, tone

RAW = Path("data") / "raw" / "ortho2022"
WEB = Path("web") / "data"
RES = 16                                                    # metres of a cell of the field
BLOCKS = (-4, -5, 3, 0)                                     # of 4096 m: the hills
LINE = 0.80                                                 # red over green, in the woods, linear: more than that is the other flight
NEAR, WIDE = 14, 45                                         # cells: how far about the hue is read, and the brightness


def photograph() -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """The hills at 16 m, linear light: the mean of each cell, its darkest point, and where there is a photograph at all."""
    x0, z0, x1, z1 = BLOCKS
    n = 4096 // RES
    out = np.zeros(((z1 - z0) * n, (x1 - x0) * n, 3), np.float32)
    dark, have = np.zeros_like(out), np.zeros(out.shape[:2], bool)
    for bz in range(z0, z1):
        for bx in range(x0, x1):
            p = RAW / f"4096_1024_{bx}_{bz}.jpg"
            if not p.exists():
                continue
            a = np.asarray(Image.open(p).convert("RGB"))
            at = np.s_[(bz - z0) * n:(bz - z0 + 1) * n, (bx - x0) * n:(bx - x0 + 1) * n]
            k = a.shape[0] // n
            v = linear(a).reshape(n, k, n, k, 3)
            out[at], dark[at] = v.mean((1, 3)), v.min((1, 3))
            have[at] = (a.min(2) < 250).reshape(n, k, n, k).mean((1, 3)) > 0.99
    return out, dark, have


def woods(shape) -> np.ndarray:
    """The map's own woods, cell by cell of the field."""
    base = WEB / json.loads((WEB / "current.json").read_text())["version"]
    green = json.loads((base / "veg.json").read_text())["green"]
    m = green["mask"]
    mask = np.frombuffer(gzip.decompress((base / "veg_mask.bin.gz").read_bytes()), np.uint8).reshape(m["h"], m["w"])
    kinds = [i + 1 for i, c in enumerate(green["classes"]) if c in ("forest", "wood")]
    x = np.round((BLOCKS[0] * 4096 + (np.arange(shape[1]) + 0.5) * RES - m["x0"]) / m["cell"]).astype(int)
    z = np.round((BLOCKS[1] * 4096 + (np.arange(shape[0]) + 0.5) * RES - m["z0"]) / m["cell"]).astype(int)
    out = np.zeros(shape, bool)
    ok_z, ok_x = (z >= 0) & (z < m["h"]), (x >= 0) & (x < m["w"])
    out[np.ix_(ok_z, ok_x)] = np.isin(mask[np.ix_(z[ok_z], x[ok_x])], kinds)
    return out


def even(a: np.ndarray, dark: np.ndarray, wood: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """For the photograph's means a, its darkest points and its woods: the haze, what to multiply by, and where the other flight lies."""
    def mean(v, on, s):
        w = ndimage.gaussian_filter(on.astype(np.float32), s)
        return ndimage.gaussian_filter(np.where(on, v, 0).astype(np.float32), s) / np.maximum(w, 1e-6), w
    ratio, near = mean(a[..., 0] / np.maximum(a[..., 1], 1e-4), wood, 2.5)
    known = near > 0.12
    other = ndimage.binary_opening((ratio > LINE) & known, iterations=2)
    none = np.zeros_like(a), np.ones_like(a), np.zeros(wood.shape, bool)
    if not other.any() or not (known & ~other).any():
        return none
    other = other[tuple(ndimage.distance_transform_edt(~known, return_distances=False, return_indices=True))]       # what is no wood goes with the nearest
    names, count = ndimage.label(other)
    size = ndimage.sum_labels(other, names, np.arange(1, count + 1))
    other = ndimage.binary_fill_holes(np.isin(names, 1 + np.flatnonzero(size > 4000)))       # a flight is no patch: a square kilometre at least
    other = ndimage.uniform_filter(other.astype(np.float32), 9) > 0.5
    here, there = wood & ~other, wood & other
    if there.sum() < 4000 or not here.any():
        return none
    goal = tone(a[here]).mean(0)
    share = HAZE / dark[here].mean(0)                       # of the darkest point of a cell, what is haze
    haze, times = np.zeros_like(a), np.ones_like(a)
    for c in range(3):
        haze[..., c] = share[c] * mean(dark[..., c], there, NEAR)[0]
    clear = np.maximum(a - haze, 1e-4)
    fine = np.stack([mean(clear[..., c], there, NEAR)[0] for c in range(3)], -1)
    far = np.maximum(mean(clear @ GREY, there, WIDE)[0], 1e-4)
    hue = fine / np.maximum(fine @ GREY, 1e-4)[..., None]
    times = np.clip((goal / float(goal @ GREY)) / np.maximum(hue, 0.05), 0.4, 2.5) * np.clip(float(goal @ GREY) / far, 0.5, 6)[..., None]
    return haze.astype(np.float32), times.astype(np.float32), other


@lru_cache(maxsize=1)
def field():
    a, dark, have = photograph()
    haze, times, other = even(a, dark, woods(a.shape[:2]) & have)
    near = tuple(ndimage.distance_transform_edt(~other, return_distances=False, return_indices=True)) if other.any() else np.s_[:, :]
    return haze[near], times[near], other                   # past the line the field goes on, so that nothing blurs across it


def evened(a: np.ndarray, x0: float, z0: float, metres: float) -> np.ndarray:
    px, plain = a.shape[0], tone(a)
    i = (x0 + (np.arange(px) + 0.5) * metres / px - BLOCKS[0] * 4096) / RES - 0.5
    j = (z0 + (np.arange(px) + 0.5) * metres / px - BLOCKS[1] * 4096) / RES - 0.5
    haze, times, other = field()
    h, w = other.shape
    if i[-1] < 0 or j[-1] < 0 or i[0] > w - 1 or j[0] > h - 1:
        return plain
    at = np.meshgrid(np.clip(j, 0, h - 1), np.clip(i, 0, w - 1), indexing="ij")
    on = np.clip((ndimage.map_coordinates(other.astype(np.float32), at, order=1)[..., None] - 0.25) * 2, 0, 1)
    if not on.any():
        return plain
    read = lambda f: np.stack([ndimage.map_coordinates(f[..., c], at, order=1) for c in range(3)], -1)  # noqa: E731
    clear, times = np.maximum(a - read(haze), 0.001), read(times)
    light = (a @ GREY)[..., None]
    flat = np.minimum(times.min(-1, keepdims=True), 1.6)
    red = (clear[..., :1] / np.maximum(clear[..., 1:2], 1e-3) - 1.35) / 0.45
    keep = np.clip(np.maximum((light - 0.13) / 0.20, np.minimum(red, (light - 0.045) / 0.05)), 0, 1)      # a road or a roof is no leaf: it keeps its own colour
    return (plain * (1 - on) + np.clip(clear * (times * (1 - keep) + flat * keep), 0.001, 1.2) * on).astype(np.float32)
