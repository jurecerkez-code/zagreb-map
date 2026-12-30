"""s25_trees, s26_model, s27_squares: crowns out of a picture, houses in bronze, paving less its lawns, and the published files."""
import gzip
import json
import struct
from pathlib import Path

import numpy as np
import shapely

from pipeline import s25_trees as s25
from pipeline import s26_model as s26
from pipeline import s27_squares as s27

DATA = Path("web/data")
CURRENT = json.loads((DATA / "current.json").read_text())
STREETS = DATA / CURRENT["streets_version"]


def picture():
    """Two hundred metres of smooth lawn with one rough crown of seven metres at (60, 100), and grey paving from 150 on."""
    rng = np.random.default_rng(1)
    rgb = np.full((200, 200, 3), (70, 90, 60), float)
    y, x = np.mgrid[:200, :200]
    crown = np.hypot(x - 60, y - 100) < 7.5
    rgb[crown] += rng.normal(0, 14, crown.sum())[:, None]
    rgb[:, 150:] = 150
    return np.clip(rgb, 0, 255).astype(np.uint8)


def test_a_lawn_is_no_tree_and_a_crown_is_as_wide_as_seen():
    mask = s25.leaves(picture())
    r = s25.crowns(mask, np.array([60, 100]), np.array([100, 40]), np.array([9.0, 9.0]))
    assert 5 <= r[0] <= 9 and r[1] == 0
    assert s25.crowns(mask, np.array([60]), np.array([100]), np.array([3.0]))[0] == 3, "no more than its room"


def test_the_edge_of_a_lawn_is_no_crown():
    mask = s27.crowned(picture())
    assert mask[96:105, 56:65].mean() > 0.9
    none = np.zeros(mask.shape, bool)
    wide = s27.widths(mask, none, none)
    assert wide.max() >= 5 and wide[40, 100] == 0
    assert wide[:, 130:170].max() < s27.NARROW, "where the lawn meets the paving nothing wide enough to be kept"
    street = none.copy()
    street[:, 50:70] = True
    assert s27.widths(mask, none, street)[:, 50:70].max() == 0, "no trunk on a carriageway"


def test_best_of_each_cell_and_thinned():
    wide = np.zeros((32, 32))
    wide[5, 6], wide[20, 25] = 4, 7
    r, x, z = s27.best_of(wide, 16)
    assert r.tolist() == [[4, 0], [0, 7]] and (x[0, 0], z[0, 0]) == (6, 5) and (x[1, 1], z[1, 1]) == (9, 4)
    keep = s27.thinned(np.array([0.0, 3, 40]), np.zeros(3), np.array([5.0, 6, 3]))
    assert keep.tolist() == [False, True, True]


def test_paving_less_its_lawn():
    square, lawn = shapely.box(0, 0, 20, 20), shapely.box(5, 5, 10, 10)
    out = s27.paved_less_green(np.array([square]), np.array([lawn]))
    assert len(out) == 1 and out[0].area == 375
    blob, rings, corners = s27.packed(out, [lawn])
    assert (rings, corners) == (3, 12)
    assert list(blob[12:15]) == [0, 2, 1]
    dx = np.frombuffer(blob, "<i4", 12, 12 + 4 + 12)
    assert np.cumsum(dx).max() == 2000


def test_a_house_in_bronze_has_a_roof_that_rises_to_its_height():
    v, f = s26.roofed(shapely.box(0, 0, 30, 12), 15.0)
    assert np.isclose(v[:, 1].max(), 15) and v[:4, 1].max() == 0
    eaves = v[4:8, 1]
    assert np.allclose(eaves, eaves[0]) and 9 <= eaves[0] < 15
    assert f.max() == len(v) - 1
    # Seen from above its roof covers its plan once.
    t = v[f][:, :, [0, 2]]
    p, q = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]
    a = np.abs(p[:, 0] * q[:, 1] - p[:, 1] * q[:, 0]) / 2
    assert np.isclose(a.sum(), 360)


def test_cast_trees_keep_their_distance():
    xz = np.array([[0.0, 0], [5, 0], [20, 0]])
    assert s26.spread(xz, np.array([3.0, 6, 3]), 13).tolist() == [1, 2]


def test_the_published_files():
    trees = np.frombuffer(gzip.decompress((STREETS / "trees.bin.gz").read_bytes()), "u1")
    at = np.frombuffer((DATA / CURRENT["version"] / "veg_trees.bin").read_bytes(), "<f4").reshape(-1, 3)
    assert len(trees) == len(at)
    zrinjevac = (np.abs(at[:, 0] - 92) < 60) & (np.abs(at[:, 2] - 310) < 120) & (trees > 0)
    assert np.median(trees[zrinjevac]) > 55, "its planes are grown trees"
    raw = gzip.decompress((STREETS / "squares.bin.gz").read_bytes())
    rings, corners = struct.unpack("<2I", raw[4:12])
    assert raw[:4] == b"SQR1" and len(raw) == 12 + -(-rings // 4) * 4 + 4 * rings + 8 * corners
    assert gzip.decompress((STREETS / "canopy.bin.gz").read_bytes())[:4] == b"CNP1"
    assert gzip.decompress((STREETS / "model.bin.gz").read_bytes())[:4] == b"TRG1"
