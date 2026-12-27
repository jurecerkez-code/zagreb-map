"""The northings of the shipped roofs, put back (pipeline/roof_north.py)."""
import numpy as np

from pipeline.roof_north import STEP, mend, northings
from pipeline.s03_tiles import pack_tile
from pipeline.tiles_decode import parse


def house(turn: float):
    """A pitched house 24 x 11 m turned by `turn`: outline (tile decimetres), roof corners with heights, triangles."""
    c, s = np.cos(turn), np.sin(turn)
    at = lambda x, z: np.array([700 + c * x - s * z, 900 + s * x + c * z])  # noqa: E731
    foot = np.array([at(0, 0), at(240, 0), at(240, 110), at(0, 110)])
    roof = np.array([*foot, at(0, 55), at(240, 55)])
    high = np.array([60, 60, 60, 60, 101, 101.0])
    tri = np.array([[0, 1, 5], [0, 5, 4], [4, 5, 2], [4, 2, 3]])
    return np.round(foot), roof, high, tri


def test_corners_and_ridge_come_back():
    for turn in (0.1, 0.45, 0.9, 1.4):
        foot, roof, high, tri = house(turn)
        sides = np.c_[foot, np.roll(foot, -1, axis=0)]
        x, z = np.round(roof[:, 0]), np.round(roof[:, 1] / STEP) * STEP
        got = northings(x, z, high, tri, sides)
        assert np.abs(got[:4] - roof[:4, 1]).max() <= 1
        assert np.abs(got - roof[:, 1]).max() <= np.abs(z - roof[:, 1]).max() + 0.5
        assert np.abs(got - z).max() <= STEP / 2 + 0.5       # never out of the half metre it was rounded to


def test_mend_touches_only_the_northings(monkeypatch):
    from shapely.geometry import Polygon

    from pipeline import city
    monkeypatch.setattr(city, "to_local", lambda e, n: (np.asarray(e), -np.asarray(n)))
    foot, roof, high, tri = house(0.45)
    row = dict(gid=5, year=1890, yflag=0, period=4, floors=2, ground_dm=1200, height=8.0,
               geometry=Polygon(np.c_[foot[:, 0], -foot[:, 1]] / 10), parts=[],
               roof={"xz": np.c_[roof[:, 0], -np.round(roof[:, 1] / STEP) * STEP] / 10, "y": high / 10, "tri": tri})
    before = pack_tile((0.0, 0.0), [row])
    after = mend(before)
    a, b = parse(before), parse(after)
    assert len(before) == len(after) and a["end"] == b["end"]
    assert not np.array_equal(a["roofs"][0]["xz"], b["roofs"][0]["xz"])
    assert np.array_equal(a["roofs"][0]["xz"][:, 0], b["roofs"][0]["xz"][:, 0])
    for k in ("y", "tri"):
        assert np.array_equal(a["roofs"][0][k], b["roofs"][0][k])
    assert np.array_equal(a["xz"], b["xz"])
    assert mend(after) == after                              # a mended roof is let be
