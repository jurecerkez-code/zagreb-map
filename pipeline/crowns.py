"""What tells a tree from a lawn in the City's picture, learned from the City's own register.

s27_squares.py finds crowns where the picture is green and rough. A lawn that dries out in patches is that too, and before
the National Library a row of trees stood in the water of the fountains. The register (s38_green.py) says of 137,000 places
that a tree is there, and by leaving it out, that on the lawns and pitches between them none is. From 20,000 of the first and
some 10,000 of the second this learns how a crown looks at a metre to the pixel: its light in eight directions round it (the
sun stood in the south-east), its grain, how dark and how green it is. A logistic regression on those and their products.

On a quarter of the city kept back from the learning, at 0.3: 98 of 100 of the register's trees are told as trees, and
8 of 100 spots on a pitch."""
from __future__ import annotations

from concurrent.futures import ProcessPoolExecutor

import numpy as np
import shapely
from scipy.spatial import cKDTree

from .s21_streets import OVERTURE, local
from .s25_trees import picture

SHEET, HALF = 1024, 10                                 # metres: a picture's side, and how far round a crown is looked at
SURE, PUBLIC = 0.3, 0.6                                # the least chance: anywhere, and on the City's lawns, whose trees the register has
LAWNS = (("grass", 14000), ("park", 9000), ("pitch", 6000))
_Z, _X = np.mgrid[-HALF:HALF + 1, -HALF:HALF + 1]
_D, _A = np.hypot(_X, _Z), np.arctan2(_Z, _X)
DISC = _D <= 3.2
ROUND = [(_D > 4.5) & (_D <= 9.5) & (np.abs((_A - k * np.pi / 4 + np.pi) % (2 * np.pi) - np.pi) <= np.pi / 8) for k in range(8)]


def looks(rgb: np.ndarray, x: np.ndarray, z: np.ndarray) -> np.ndarray:
    """Fourteen numbers for each spot (x, z) of a picture, a metre a pixel."""
    im = np.pad(rgb.astype(np.float32), ((HALF, HALF), (HALF, HALF), (0, 0)), mode="edge")
    light, green = im @ np.array([0.30, 0.59, 0.11], np.float32), (2 * im[..., 1] - im[..., 0] - im[..., 2]) / (im.sum(2) + 1e-6)
    out = np.empty((len(x), 14))
    for k, (i, j) in enumerate(zip(x, z, strict=True)):
        a, g = light[j:j + 2 * HALF + 1, i:i + 2 * HALF + 1], green[j:j + 2 * HALF + 1, i:i + 2 * HALF + 1]
        m = a.mean() + 1e-6
        grain = a[1:-1, 1:-1] - (a[:-2, 1:-1] + a[2:, 1:-1] + a[1:-1, :-2] + a[1:-1, 2:]) / 4
        out[k] = [*(a[s].mean() / m - 1 for s in ROUND), a[DISC].mean() / m - 1, a[DISC].std() / m, grain[4:15, 4:15].std() / m, np.log(m), g[DISC].mean(), g[_D <= 9].std()]
    return out


def _sheet(job):
    key, spots = job
    px = picture(*key)
    return None if px is None else looks(px, *np.floor(spots - np.array(key) * SHEET).astype(int).T)


def looks_at(at: np.ndarray) -> np.ndarray:
    """The same for places on the map; NaN where there is no picture."""
    out, sheet = np.full((len(at), 14), np.nan), np.floor(at / SHEET).astype(int)
    order = np.lexsort(sheet.T)
    runs = np.split(order, np.flatnonzero((np.diff(sheet[order], axis=0) != 0).any(1)) + 1)
    with ProcessPoolExecutor(3) as pool:
        for own, got in zip(runs, pool.map(_sheet, [(tuple(sheet[own[0]].tolist()), at[own]) for own in runs]), strict=True):
            if got is not None:
                out[own] = got
    return out


def widened(f: np.ndarray) -> np.ndarray:
    s = f[:, :8]
    return np.c_[f, s.min(1), s.max(1), s.std(1), np.sqrt(f[:, 9:11])]


class Judge:
    """How likely it is that a tree stands where the picture looks so."""

    def __init__(self, trees: np.ndarray, others: np.ndarray, rounds: int = 12, hold: float = 30.0):
        trees, others = (v[~np.isnan(v).any(1)] for v in (trees, others))
        f, y = widened(np.r_[trees, others]), np.r_[np.ones(len(trees)), np.zeros(len(others))]
        self.mean, self.spread = f.mean(0), f.std(0) + 1e-9
        f = self.products(f)
        w = np.where(y == 1, len(y) / 2 / len(trees), len(y) / 2 / len(others))
        ridge = hold * np.eye(f.shape[1])
        ridge[0, 0] = 1e-6
        self.weights = np.zeros(f.shape[1])
        for _ in range(rounds):                        # Newton's method
            p = 1 / (1 + np.exp(-np.clip(f @ self.weights, -30, 30)))
            self.weights -= np.linalg.solve((f * (w * p * (1 - p))[:, None]).T @ f + ridge, f.T @ (w * (p - y)) + ridge @ self.weights)

    def products(self, f: np.ndarray) -> np.ndarray:
        z = (f - self.mean) / self.spread
        a, b = np.triu_indices(z.shape[1])
        return np.clip(np.c_[np.ones(len(z)), z, z[:, a] * z[:, b]], -12, 12)

    def __call__(self, looks_: np.ndarray) -> np.ndarray:
        """0 to 1, and 1 where there is no picture to say otherwise."""
        bad = np.isnan(looks_).any(1)
        p = 1 / (1 + np.exp(-np.clip(self.products(widened(np.nan_to_num(looks_))) @ self.weights, -30, 30)))
        return np.where(bad, 1.0, p)


def lawns(stand: np.ndarray, mapped: np.ndarray, rng) -> np.ndarray:
    """Spots on mapped grass, parks and pitches with no tree within 10 m, and, but for the pitches, in reach of the register's."""
    import pyarrow.parquet as pq
    t = pq.read_table(OVERTURE / "land_use.parquet")
    cls, wkb = np.array(t["class"].to_pylist(), dtype=object), np.array(t["geometry"].to_pylist(), dtype=object)
    ours, theirs, out = cKDTree(stand), cKDTree(mapped), []
    for kind, most in LAWNS:
        s = shapely.buffer(shapely.make_valid(local(list(wkb[cls == kind]))), -3)
        s = s[shapely.area(s) > 30]
        w = np.minimum(shapely.area(s), 8000)
        k = rng.choice(len(s), 4 * most, p=w / w.sum())
        b = shapely.bounds(s[k])
        p = np.c_[rng.uniform(b[:, 0], b[:, 2]), rng.uniform(b[:, 1], b[:, 3])]
        p = p[shapely.contains_xy(s[k], p[:, 0], p[:, 1])]
        d = ours.query(p)[0]
        out.append(p[(theirs.query(p)[0] > 10) & (d > 10) & ((d < 60) | (kind == "pitch"))][:most])
    return np.vstack(out)


def taught(stand: np.ndarray, radius: np.ndarray, mapped: np.ndarray, seed: int = 2) -> Judge:
    """stand, radius: the register's trees and their crowns, metres; mapped: OpenStreetMap's trees."""
    rng = np.random.default_rng(seed)
    grown = np.flatnonzero(radius >= 2.2)
    return Judge(looks_at(stand[rng.choice(grown, min(20000, len(grown)), replace=False)]), looks_at(lawns(stand, mapped, rng)))


def wanted(kinds: np.ndarray, classes: list, far: np.ndarray) -> np.ndarray:
    """The least chance a crown needs by the mask's class under it (0 none, else 1 + class) and how far the register's next
    tree is: nothing in a wood, which stands as it stands."""
    is_ = lambda *names: np.isin(kinds, [k + 1 for k, c in enumerate(classes) if c in names])     # noqa: E731
    return np.where(is_("forest", "wood"), 0.0, np.where(is_("grass", "park", "meadow", "grassland") & (far < 60), PUBLIC, SURE))
