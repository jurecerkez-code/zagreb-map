"""The growth film's guess at who came when (pipeline/s36_growth.py), and the land it lays (pipeline/s37_fields.py)."""
import gzip
import json
import re
import struct
from pathlib import Path

import numpy as np

from pipeline import codes, s36_growth as g, s37_fields as f
from pipeline.dense import read

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "web/data"


def city(n=900, seed=3):
    """A made-up town: n houses within a mile, every kind of record among them."""
    rng = np.random.default_rng(seed)
    a = np.zeros(n, g.ROW)
    a["x"], a["z"] = rng.uniform(-1600, 1600, (2, n))
    a["h"], a["floors"], a["yflag"] = 90, 2, codes.UNKNOWN
    a["yflag"][:40], a["year"][:40] = codes.EXACT, rng.integers(1750, 1935, 40)
    a["yf"][:40] = a["yt"][:40] = a["year"][:40]
    a["yflag"][40:140], a["year"][40:140], a["yt"][40:140] = codes.BOUND, 1968, 1968
    a["yflag"][140:200], a["year"][140:200], a["yt"][140:200] = codes.BOUND, 2007, 2007
    a["yflag"][200:210], a["year"][200:210], a["yf"][200:210], a["yt"][200:210] = codes.LONG, 1787, 1787, 1925
    return a


def test_the_clock_is_the_web_s():
    ours = re.search(r"PACE = (\[\[.+\]\]);", (ROOT / "web/fall.js").read_text()).group(1)
    assert json.loads(ours) == g.PACE
    steps = g.clock(np.arange(1200, 2027))
    assert (np.diff(steps) > 0).all() and steps[0] == 0 and steps[-1] == 0.95 * g.CLOCK


def test_a_record_is_kept_and_a_guess_stays_inside_what_the_records_say():
    a = city()
    year = g.guess(a)
    assert (year[:40] == a["year"][:40]).all()
    assert (year[40:140] <= 1968).all() and (year[140:200] > 1968).all() and (year[140:200] <= 2007).all()
    assert ((year[200:210] >= 1787) & (year[200:210] <= 1925)).all()
    assert (year[210:] >= 1600).all() and (year[210:] <= g.LAST).all()
    assert (g.guess(a) == year).all(), "always the same"


def test_a_tower_out_of_the_centre_is_of_the_planned_years():
    a = city()
    a["floors"][300], a["x"][300], a["z"][300] = 12, 0, 4500
    assert g.ESTATES[0] <= g.guess(a)[300] <= g.ESTATES[1]


def test_the_ground_turns_to_town_round_the_houses_and_nowhere_else():
    x, z = np.array([10.0, 20, 30, 40, 50, 9000]), np.array([5.0, 25, 45, 15, 35, 9000])
    cells = g.Cells(x, z, np.full(6, 100.0))
    town = cells.ground(*g.TOWN, [(0, 0), (64, 8), (150, 70), (220, g.NEVER)])
    at = lambda px, pz: town[int(pz // g.CELL + g.SIDE / 2), int(px // g.CELL + g.SIDE / 2)]  # noqa: E731
    assert 95 <= at(30, 25) <= 115
    assert at(9000, 9000) == g.NEVER, "one house is no town"
    assert at(2000, 0) == g.NEVER


def test_the_shipped_file_is_of_this_city():
    current = json.loads((DATA / "current.json").read_text())
    a = np.frombuffer(read(DATA / current["version"] / "attrs.bin.gz"), g.ROW)
    b = gzip.decompress((DATA / current["streets_version"] / "growth.bin.gz").read_bytes())
    n, side, cell = struct.unpack("<IIf", b[4:16])
    assert (b[:4], n, side, cell, len(b)) == (b"GRW1", len(a), g.SIDE, g.CELL, 16 + len(a) + 3 * g.SIDE**2)
    houses = np.frombuffer(b, np.uint8, n, 16)
    assert ((houses == g.OWN) == ~g.guessed(a)).all()


def test_a_seam_is_one_way_down_through_the_cheap():
    err = np.ones((40, 9))
    err[np.arange(40), 3 + (np.arange(40) // 10) % 2] = 0
    way = f.seam(err)
    assert (np.abs(np.diff(way)) <= 1).all() and err[np.arange(40), way].sum() == 0


def test_a_piece_is_only_cut_where_nothing_spoils_it():
    bad = np.zeros((200, 200), bool)
    bad[60:140, 60:140] = True
    size = 120
    at = f.places(bad, 0.0, np.zeros_like(bad), (0.0, 0.4), size)
    k, n = f.MASK / f.RES, int(np.ceil(size * f.RES / f.MASK))
    assert len(at) > 20
    assert not any(bad[int(r / k):int(r / k) + n, int(c / k):int(c / k) + n].any() for r, c in at)
