"""s24_furniture: which way a thing faces, how far a platform reaches, and the published file."""
import gzip
import json
import struct
from pathlib import Path

import numpy as np
import shapely
from shapely import STRtree

from pipeline import s24_furniture as s24

DATA = Path("web/data")
RAILS = np.array([shapely.LineString([(0, 0), (60, 0)]), shapely.LineString([(0, 3), (60, 3)])], dtype=object)
ROADS = np.array([shapely.box(0, -9, 60, -5)], dtype=object)


def test_it_faces_the_nearest_line():
    angle, d = s24.facing((10, 5), RAILS, STRtree(RAILS), 12)
    assert np.isclose(angle, -np.pi / 2) and np.isclose(d, 2), "north is -z"
    assert s24.facing((10, 40), RAILS, STRtree(RAILS), 12) is None


def test_a_platform_keeps_clear_of_the_trams_and_the_carriageway():
    drawn = shapely.LineString([(10, -2.9), (40, -2.9)])
    p = s24.platform(drawn, RAILS, STRtree(RAILS), ROADS, STRtree(ROADS))
    assert p.distance(RAILS[0]) >= s24.TRAM_ROOM - 0.1 and p.intersection(ROADS[0]).area < 1e-6
    assert 60 < p.area < 100
    # On the carriageway itself there is none: one waits on the pavement.
    assert s24.platform(shapely.LineString([(10, -7), (40, -7)]), RAILS, STRtree(RAILS), ROADS, STRtree(ROADS)) is None


def test_the_long_axis_of_a_shape():
    assert np.allclose(np.sort(s24.longest_axis(shapely.box(0, 0, 30, 3))[:, 0]), [0, 30])
    assert np.allclose(s24.longest_axis(shapely.LineString([(1, 2), (5, 2)])), [[1, 2], [5, 2]])


def test_places_survive_the_columns():
    p = np.array([[10.0, -5.5], [10.05, 300.25], [-24000.4, 7.0]])
    raw = np.frombuffer(s24.columns(p), "<i4").reshape(2, -1)
    assert np.allclose(np.cumsum(raw, axis=1).T * s24.STEP, p, atol=s24.STEP / 2 + 1e-9)


def test_a_kiosk_looks_at_the_way_beside_it():
    mid, turn, number = s24.kiosk(shapely.box(0, 0, 11.2, 3.5), (5, -20))
    assert np.allclose(mid, (5.6, 1.75)) and np.isclose(np.cos(turn), 0, atol=1e-9) and np.sin(turn) < 0, "north is -z"
    long, deep = s24.LONG[0] + s24.LONG[1] * (number >> 4), s24.DEEP[0] + s24.DEEP[1] * (number & 15)
    assert abs(long - 11.2) <= 0.41 and abs(deep - 3.5) <= 0.16
    assert s24.kiosk(shapely.box(0, 0, 40, 3), (0, 9)) is None


def test_the_published_file_is_as_long_as_its_head_says():
    folder = DATA / json.loads((DATA / "current.json").read_text())["streets_version"]
    raw = gzip.decompress((folder / "furniture.bin.gz").read_bytes())
    assert raw[:4] == b"FUR1"
    n, line_points, lines, isle_points, isles = struct.unpack("<5I", raw[4:24])
    pad = lambda k: (k + 3) // 4 * 4  # noqa: E731
    assert len(raw) == 24 + 8 * n + 3 * pad(n) + 8 * line_points + pad(2 * lines) + pad(lines) + 8 * isle_points + pad(2 * isles)
    kinds = np.frombuffer(raw, np.uint8, n, 24 + 8 * n + pad(n))
    assert kinds.max() == s24.KIOSK and (kinds == s24.SHELTER).sum() > 600 and isles > 150
