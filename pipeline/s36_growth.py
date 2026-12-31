"""When the film of the city's growth lets each house come that nobody has dated, and where its ground is town by then.

    python -m pipeline.s36_growth

Of Zagreb's 298,675 buildings the records date 4,371, some of those only to a century or more, and the cadastre says of
3,824 others "before 1968" or "1968 to 2007". A film of those alone shows a few houses strewn over fields. So for the film,
and only for it, every other house comes with its neighbours: this is a guess at an order, written into no card, no count
and no filter, and the film says so.

The guess, for a house nobody dated:
- the share of the houses round it that came after 1968 is read from the cadastre's two bounds, the 40 nearest;
- before 1968 a quarter fills from when the town reached it (BEGINS, by the distance from the square; the far side of the
  Sava waited: Novi Zagreb was begun in 1957), after it faster at first; a house's turn is a dice of patches of a few
  streets, so that streets fill one after the other;
- where dated houses stand close it comes with them;
- tall houses far from the centre are the planned estates, and high ones anywhere but on the old hills are of their time:
  1957 to 1990.
A record of a long span (the zoo's "1787 to 1925") holds the guess within its two years.

What was seen comes before the guess (seen):
- from 1976 to 2011 the satellites saw how much of each quarter stood (s41_satellite): of the houses of a block of 270 m
  that nobody dated only so many may stand at each of their times, the first of the guess's order first. So Dugave comes
  between 1976 and 1985 and the land round the Arena waits for 2008;
- a house on the City's map of 2012 stands by then, one that is only on the map of 2018 comes between the two, and a large
  one on neither comes after (s40_years; the small ones the maps leave out).

Sources for the estates, read only as a search engine quotes them:
https://hrcak.srce.hr/file/327988 (begun in 1957, Savski Gaj and Zapruđe first),
https://www.zagreb.hr/UserDocsImages/gu%20za%20strategijsko%20planiranje/07%20Novi%20Zagreb%20zapad.pdf (most from 1968 on).

Out: growth.bin.gz in the streets' version (data/current.json streets_version), read by web/growth.js. Little-endian: 'GRW1',
u32 houses, u32 cells a side, f32 metres a cell; a byte a house (its share of the film, 0 to CLOCK by twos; OWN: the
record's own year); three maps of side x side bytes, each cell less the one before it in its row: from when the ground is
town (TOWN houses near), from when the main roads run there (a dozen houses within 180 m, and the land some 700 m about),
and from when the place looks as it does today (FULL of the houses that stand there now). NEVER: not before the film's end.
"""
from __future__ import annotations

import argparse
import gzip
import json
import struct
from pathlib import Path

import numpy as np

from . import codes
from .dense import read

DATA = Path("web/data")
# The film's clock: its share, and the year it shows. web/film.js PACE is the same list (web/test/fall.test.mjs holds them together).
PACE = [[0, 1200], [0.09, 1600], [0.15, 1750], [0.25, 1850], [0.44, 1914], [0.57, 1945], [0.84, 1991], [0.95, 2026], [1, 2026]]
CLOCK, OWN, NEVER = 250, 254, 255
SIDE, CELL, FINE = 512, 64.0, 2             # cells a side and metres a cell as shipped; worked out FINE times finer
ROW = np.dtype([("h", "<u2"), ("fsrc", "u1"), ("yflag", "u1"), ("year", "<i2"), ("yf", "<i2"), ("yt", "<i2"), ("ysrc", "u1"),
                ("rating", "u1"), ("x", "<f4"), ("z", "<f4"), ("floors", "u1"), ("period", "u1"), ("priv", "u1"), ("pad", "u1")])
# The middle of the Sava, metres from the square (x east, z south), as water.bin.gz draws it.
SAVA = np.array([(-11923, -1655), (-11492, -635), (-10993, 340), (-10313, 1065), (-9747, 2085), (-9067, 2607), (-8387, 3173), (-6913, 2924), (-6233, 3128),
                 (-5508, 3808), (-4533, 4193), (-3740, 4443), (-3060, 4239), (-2267, 3513), (-1133, 2879), (113, 2629), (1360, 2901), (2267, 3400), (3173, 4261),
                 (4307, 5304), (5100, 5893), (5780, 6097), (6347, 5893), (6913, 4987), (7593, 4465), (8500, 3581), (9180, 3400), (9633, 2947)], float)
OVER = 2600.0                              # metres the far side of the river counts for more
# metres from the square: the year a place begins to fill, and how: the share v of its houses before 1968 stands by
# begins + (1968 - begins) * v ** bend
BEGINS = np.array([(0, 1640, 0.30), (700, 1740, 0.42), (1200, 1830, 0.62), (2000, 1880, 0.72), (3000, 1905, 0.62), (4500, 1922, 0.52), (7000, 1926, 0.48)], float)
LATE_BEND, LAST = 1.8, 2026
TALL, FAR, ESTATES = 5, 2600.0, (1957, 1990)  # floors, metres from the square
HIGH, HILLS = 29.0, 950.0                    # metres; on the two hills a house's height counts from the foot of the slope
TOWN = (5, 90.0)                           # houses within so many metres
FULL = (0.8, 110.0)                        # the share of today's houses within so many metres


def dice(i, k):
    """A number from 0 to 1 for each i, another for each k: always the same."""
    s = np.sin(np.asarray(i, float) * 12.9898 + k * 78.233) * 43758.5453
    return s - np.floor(s)


def patches(x, z, cell, k):
    """Smooth noise from 0 to 1 whose hills are `cell` metres wide."""
    i, j = np.floor(x / cell), np.floor(z / cell)
    s, t = x / cell - i, z / cell - j
    s, t = s * s * (3 - 2 * s), t * t * (3 - 2 * t)

    def at(a, b):
        return dice((i + a) * 57.0 + (j + b) * 131.0, k)

    return (at(0, 0) * (1 - s) + at(1, 0) * s) * (1 - t) + (at(0, 1) * (1 - s) + at(1, 1) * s) * t


def guessed(a) -> np.ndarray:
    """The houses whose own year is not in the records, or no better than a long span."""
    return np.isin(a["yflag"], (codes.UNKNOWN, codes.BOUND, codes.LONG))


def guess(a) -> np.ndarray:
    """The year each house of attrs `a` (ROW) comes in the film: the record's for the dated ones, else the module's guess."""
    from scipy.spatial import cKDTree
    n, x, z, flag, year = len(a), a["x"].astype(float), a["z"].astype(float), a["yflag"], a["year"].astype(float)
    at = np.stack([x, z], 1)
    early, late = (flag == codes.BOUND) & (year <= 1968), (flag == codes.BOUND) & (year > 1968)
    sample = early | late
    d, i = cKDTree(at[sample]).query(at, k=min(40, int(sample.sum())))
    w = np.exp(-((d / 900.0) ** 2)) + 1e-9
    after = np.clip((w * late[sample][i]).sum(1) / w.sum(1), 0.08, 0.75)

    turn = 0.55 * patches(x, z, 340.0, 1) + 0.25 * patches(x, z, 130.0, 2) + 0.20 * dice(np.arange(n), 3)
    even = np.empty(n)
    even[np.argsort(turn, kind="stable")] = (np.arange(n) + 0.5) / n
    far = np.hypot(x, z) + np.where(z > np.interp(x, SAVA[:, 0], SAVA[:, 1]), OVER, 0.0)
    begins, bend = (np.interp(far, BEGINS[:, 0], BEGINS[:, k]) for k in (1, 2))
    # what the cadastre says of the house itself comes before what it says of the houses round it
    after = np.where(early, 0.0, np.where(late, 1.0, after))
    before = 1 - after
    old = begins + (1968 - begins) * np.clip(even / np.maximum(before, 1e-6), 0, 1) ** bend
    new = 1968 + (LAST - 1968) * np.clip((even - before) / np.maximum(after, 1e-6), 0, 1) ** LATE_BEND
    out = np.where(even < before, old, new)

    # with the dated houses that stand close: one of them, by the dice, the nearer the likelier
    dated = np.isin(flag, (codes.EXACT, codes.RANGE, codes.AREA)) & (year > 0)
    middle = np.where(np.isin(flag, (codes.RANGE, codes.AREA)), (a["yf"].astype(float) + a["yt"]) / 2, year)
    d, i = cKDTree(at[dated]).query(at, k=min(9, int(dated.sum())))
    w = np.where(d < 320, 1 / (d + 25.0) ** 1.5, 0.0)
    theirs = middle[dated][i]
    order = np.argsort(theirs, 1)
    theirs, w = np.take_along_axis(theirs, order, 1), np.take_along_axis(w, order, 1)
    sums = np.cumsum(w, 1)
    one = theirs[np.arange(n), (sums >= sums[:, -1:] * (0.18 + 0.64 * dice(np.arange(n), 5))[:, None]).argmax(1)]
    hold = np.clip(((w > 0).sum(1) - 1) / 5.0, 0, 1) * np.exp(-((d.min(1) / 140.0) ** 2))
    # out in the villages the dated ones are the church and the manor, and the houses round them are none of theirs
    hold = np.where(np.hypot(x, z) > 2600, 0.6 * hold * (one > 1900), hold)
    out += (one - out) * hold

    tall = (((a["floors"] >= TALL) & (far > FAR)) | ((a["h"] / 10 > HIGH) & (far > HILLS))) & (out < ESTATES[0])
    out = np.where(tall, ESTATES[0] + (ESTATES[1] - ESTATES[0]) * even, out)
    out = np.where(early, np.minimum(out, 1968), np.where(late, np.clip(out, 1969, np.where(year > 0, year, LAST)), out))
    out = np.clip(out, 1600, LAST)
    first, final = a["yf"].astype(float), a["yt"].astype(float)
    out = np.where(flag == codes.LONG, np.where(final < 1850, (first + final) / 2, np.clip(out, first, final)), out)
    return np.where(guessed(a), out, year)


def seen(a, out: np.ndarray, share: np.ndarray) -> np.ndarray:
    """The guess `out` held to what the satellites and the City's two maps saw (`share`: s40_years.shares)."""
    from .s41_satellite import standing
    x, z, flag = a["x"].astype(float), a["z"].astype(float), a["yflag"]
    large, was, is_ = share.T
    mine = guessed(a) & (flag != codes.LONG)
    new, last = mine & (was < 0.1) & (is_ > 0.6), mine & (was < 0.1) & (is_ < 0.1) & (large > 70)
    out = np.where(new, 2012 + 6 * dice(np.arange(len(a)), 7), np.where(last, 2018 + 4 * dice(np.arange(len(a)), 7), out))
    years, stood, block = standing(x, z)
    held = np.flatnonzero(mine & ~new & ~last & (block >= 0))
    held = held[np.lexsort((out[held], block[held]))]
    starts = np.flatnonzero(np.diff(block[held], prepend=-1))
    for b in np.split(held, starts[1:]):
        turn = (np.arange(len(b)) + 0.5) / len(b)
        by = np.maximum.accumulate(stood[:, block[b[0]]])
        first = turn < by[0]
        then = np.interp(turn, by + np.arange(len(by)) * 1e-6, years)
        # who stood before the first picture keeps the guess's order, and comes by then
        was_ = out[b]
        out[b] = np.where(first, np.where(was_ <= years[0], was_, years[0] - 22 * (1 - turn / max(by[0], 1e-6))), then)
    early, late = (flag == codes.BOUND) & (a["year"] <= 1968), (flag == codes.BOUND) & (a["year"] > 1968)
    out = np.where(early, np.minimum(out, 1968), np.where(late, np.clip(out, 1969, a["year"]), out))
    return np.where(guessed(a), out, a["year"].astype(float))


def clock(year) -> np.ndarray:
    """The film's share at which it shows a year (web/film.js paceTime), in CLOCK steps."""
    last = next(k for k, (_, y) in enumerate(PACE) if y == PACE[-1][1]) + 1
    return np.interp(year, [y for _, y in PACE[:last]], [t for t, _ in PACE[:last]]) * CLOCK


class Cells:
    """The houses in the cells of the maps, let in step by step."""
    def __init__(self, x, z, comes):
        self.side, self.cell = SIDE * FINE, CELL / FINE
        i, j = (np.floor(v / self.cell + self.side / 2).astype(int) for v in (x, z))
        ok = (i >= 0) & (j >= 0) & (i < self.side) & (j < self.side)
        self.i, self.j, self.step = i[ok], j[ok], np.ceil(comes[ok]).astype(int)

    def near(self, which, metres) -> np.ndarray:
        """How many of these houses stand within so many metres of each cell."""
        from scipy.signal import fftconvolve
        r = int(np.ceil(metres / self.cell))
        b, a = np.mgrid[-r:r + 1, -r:r + 1]
        new = np.zeros((self.side, self.side))
        np.add.at(new, (self.j[which], self.i[which]), 1)
        return np.rint(fftconvolve(new, (np.hypot(a, b) * self.cell <= metres).astype(float), "same"))

    def shipped(self, m) -> np.ndarray:
        from scipy.ndimage import gaussian_filter
        m = gaussian_filter(m, 1.0).reshape(SIDE, FINE, SIDE, FINE).mean((1, 3))
        return np.clip(np.rint(m), 0, NEVER).astype(np.uint8)

    def ground(self, many, metres, costs) -> np.ndarray:
        """From when each cell has `many` houses within `metres`, and the land about it by costs: [metres off, steps later]."""
        from scipy.ndimage import distance_transform_edt
        count, town, out = np.zeros((self.side, self.side)), np.full((self.side, self.side), np.inf), np.full((self.side, self.side), float(NEVER))
        off, later = (np.array(c, float) for c in zip(*costs))
        for s in range(CLOCK + 1):
            if not (self.step == s).any():
                continue
            count += self.near(self.step == s, metres)
            town[(count >= many) & np.isinf(town)] = s
            if np.isfinite(town).any():
                away = distance_transform_edt(np.isinf(town)) * self.cell
                out = np.minimum(out, s + np.interp(away, off, later, right=NEVER))
        return self.shipped(out)

    def full(self, share, metres) -> np.ndarray:
        """From when `share` of today's houses within `metres` of each cell stand; where there are none, with the nearest place."""
        from scipy.ndimage import distance_transform_edt
        all_, count, out = self.near(self.step >= 0, metres), np.zeros((self.side, self.side)), np.full((self.side, self.side), np.inf)
        for s in range(CLOCK + 1):
            if (self.step == s).any():
                count += self.near(self.step == s, metres)
                out[(all_ >= 3) & (count >= share * all_) & np.isinf(out)] = s
        away, (j, i) = distance_transform_edt(np.isinf(out), return_indices=True)
        return self.shipped(np.minimum(out[j, i] + away * self.cell * 0.05, NEVER))


def pack(houses, maps) -> bytes:
    rows = [np.diff(m.astype(np.int16), axis=1, prepend=0).astype(np.uint8).tobytes() for m in maps]
    return b"GRW1" + struct.pack("<IIf", len(houses), SIDE, CELL) + houses.tobytes() + b"".join(rows)


def main(argv=None):
    argparse.ArgumentParser(description=__doc__.splitlines()[0]).parse_args(argv)
    current = json.loads((DATA / "current.json").read_text())
    a = np.frombuffer(read(DATA / current["version"] / "attrs.bin.gz"), ROW)
    from .s40_years import shares
    year = seen(a, guess(a), shares(len(a)))
    comes = clock(year)
    mine = guessed(a)
    houses = np.where(mine, np.clip(2 * np.rint(comes / 2), 0, CLOCK), OWN).astype(np.uint8)
    x, z = a["x"].astype(float), a["z"].astype(float)
    cells = Cells(x, z, comes)
    town = cells.ground(*TOWN, [(0, 0), (64, 8), (150, 70), (220, NEVER)])
    main_ = cells.ground(12, 180.0, [(0, 0), (500, 12), (700, 40), (900, NEVER)])
    full = cells.full(*FULL)
    blob = pack(houses, [town, main_, full])
    out = DATA / current["streets_version"] / "growth.bin.gz"
    out.write_bytes(gzip.compress(blob, 9, mtime=0))
    print(f"{out}: {len(a)} houses, {int(mine.sum())} by their neighbours, {out.stat().st_size} bytes")
    for y in (1700, 1800, 1850, 1900, 1920, 1945, 1968, 1991, 2007, 2026):
        print(y, int((year <= y).sum()), f"town {(town <= clock(y)).sum() * CELL * CELL / 1e6:.1f} km2, main {(main_ <= clock(y)).sum() * CELL * CELL / 1e6:.1f} km2, as today {(full <= clock(y)).sum() * CELL * CELL / 1e6:.1f} km2")


if __name__ == "__main__":
    main()
