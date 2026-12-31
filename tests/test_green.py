"""s38_green: what the City's register of its greenery says of a tree, and what the map keeps of a park."""
import json
import struct

import numpy as np
import shapely

from pipeline import dense
from pipeline import s38_green as green


def test_a_species_says_how_a_tree_stands():
    assert green.shape_of("Picea abies") == green.SPRUCE and green.shape_of("Pinus nigra") == green.PINE
    assert green.shape_of("Populus nigra italica") == green.COLUMN and green.shape_of("Platanus x acerifolia") == green.BROAD
    # The register files the honey locust under the conifers; the species says better.
    assert green.shape_of("Gleditsia triacanthos") == green.BROAD
    assert green.shape_of("Prunus cerasifera Nigra") == green.BROAD | green.RED
    assert green.shape_of(None) == green.BROAD


def test_the_server_is_asked_again_where_something_stands(tmp_path, monkeypatch):
    """A square at half a metre to the pixel gives a shape its corners back; what is not found again stays as it was."""
    def feature(i, *ring):
        return {"id": f"Cvjetnjak.{i}", "properties": {}, "geometry": {"type": "Polygon", "coordinates": [[[green.ORIGIN[0] + x, green.ORIGIN[1] - z] for x, z in ring]]}}
    coarse = [feature(1, (0, 0), (6, 0), (6, 2), (0, 0)), feature(2, (400, 0), (406, 0), (406, 2), (400, 0))]
    asked = []

    def ask(layers, x, z, h, most=2500):
        asked.append((layers, x, z, h))
        return [feature(1, (0, 0), (6, 0), (6, 2), (0, 2), (0, 0))] if x < 100 else []
    monkeypatch.setattr(green, "RAW", tmp_path)
    monkeypatch.setattr(green, "ask", ask)
    (tmp_path / "Cvjetnjak.json").write_text(json.dumps(coarse), encoding="utf-8")
    green.refine(("Cvjetnjak",))
    shapes, _ = green.layer("Cvjetnjak")
    assert [round(g.area, 3) for g in shapes] == [12, 6]
    assert sorted(asked) == [("Cvjetnjak", 25, 25, 25), ("Cvjetnjak", 425, 25, 25)]


def test_the_published_parks_read_as_the_streets_do():
    raw = dense.read(green.DATA / "parks.bin.gz")
    n, points, lines, _, isles = struct.unpack_from("<5I", raw, 4)
    assert raw[:4] == b"FUR1" and n > 8000 and lines > 5000 and isles == 0
    up = -(-n // 4) * 4
    kinds = np.frombuffer(raw, "u1", n, 24 + 8 * n + up)
    assert set(kinds) <= {green.BENCH, green.SEAT, *range(green.TABLE, green.HURDLE + 1)}
    hedges = green.hedges_of(green.DATA / "parks.bin.gz")
    assert len(hedges) > 700 and all(isinstance(h, shapely.LineString) for h in hedges)
    about = np.frombuffer(raw, "u1")[-4 * lines:].reshape(-1, 4)
    assert about[:, 3].max() <= 40, "decimetres"


def test_a_crown_of_the_picture_goes_where_the_register_has_the_tree(monkeypatch):
    """One tree, not two, is drawn where both know it; and what throws no shade is a field's furrow."""
    monkeypatch.setattr(green, "picture", lambda bx, bz: np.zeros((1024, 1024, 3), np.uint8) if (bx, bz) == (0, 0) else None)
    monkeypatch.setattr(green, "flat_ones", lambda px, x, z: x > 900)
    x, z, r = np.array([100.0, 104.0, 112.0, 950.0, 1500.0]), np.full(5, 50.0), np.array([3.0, 6.0, 6.0, 3.0, 3.0])
    assert green.lone(x, z, r, np.array([[100.0, 52.0]])).tolist() == [False, True, True, False, True]
    assert green.lone(x, z, r, np.array([[100.5, 50.0]])).tolist() == [False, False, True, False, True]


def test_a_crown_is_read_back_from_where_it_was_written():
    mask, wide, where = {"x0": -100.0, "z0": 200.0, "cell": 16}, np.array([[0, 42], [255, 0]], np.uint8), np.array([[0, 0x5F], [0, 0]], np.uint8)
    j, i, x, z, r = green.places(mask, 3, 5, wide, where)
    assert (j.tolist(), i.tolist(), r.tolist()) == ([0], [1], [4.2])
    assert (x[0], z[0]) == (-100 + (3.5 + 15.5 / 16) * 16, 200 + (4.5 + 5.5 / 16) * 16)


def test_the_two_files_of_crowns_do_not_overlap():
    mask = json.loads((green.DATA / json.loads((green.DATA / "current.json").read_text())["version"] / "veg.json").read_text())["green"]["mask"]
    seen = np.zeros((mask["h"], mask["w"]), np.uint8)
    for name in ("canopy", "outskirts"):
        raw = dense.read(green.DATA / f"{name}.bin.gz")
        i0, j0, w, h = struct.unpack_from("<4i", raw, 4)
        assert raw[:4] == b"CNP1" and len(raw) == 20 + 2 * w * h
        seen[j0:j0 + h, i0:i0 + w] += np.frombuffer(raw, "u1", w * h, 20).reshape(h, w) < 255
    assert seen.max() == 1 and seen.sum() > 600_000


def test_a_bed_round_a_fountain_stays_a_ring():
    ring = shapely.Point(0, 0).buffer(6.7) - shapely.Point(0, 0).buffer(3.6) - shapely.Point(5.2, 0).buffer(0.2)
    parts = green.unholed(ring)
    assert all(not p.interiors for p in parts) and len(parts) == 2, "the shaft of a lamp is no hole"
    assert abs(sum(p.area for p in parts) - ring.area) < 0.2
    assert not any(p.buffer(-0.01).contains(shapely.Point(0, 0)) for p in parts)


def test_the_two_sides_of_a_narrow_border_do_not_touch():
    ring = shapely.Point(-998.95, -61).buffer(6.84) - shapely.Point(-998.95, -61).buffer(6.6)
    parts = [q for p in green.unholed(ring) for q in green.plainer(p)]
    assert len(parts) == 2 and all(p.is_valid for p in parts)
    assert abs(sum(p.area for p in parts) / ring.area - 1) < 0.15
    lawn, = green.plainer(shapely.Point(0, 0).buffer(9, quad_segs=32))
    assert len(lawn.exterior.coords) < 40, "a wide one is written with few corners"
    waist = green.plainer(shapely.Polygon([(0, 0), (4, 0), (4, 2), (2.01, 1.01), (0, 2), (0, 1.3), (1.99, 1.0)]))
    assert waist and all(p.is_valid for p in waist), "a waist of a centimetre"
    assert green.plainer(shapely.box(0, 0, 0.3, 0.3)) == []
