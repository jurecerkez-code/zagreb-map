"""The roofs past the centre (s39_roofs), the years of the City's maps (s40_years) and the version they are in (s42_town)."""
import json
import struct

import numpy as np
import pytest

from pipeline import codes, dense
from pipeline import s39_roofs as roofs
from pipeline import s40_years as years
from pipeline import s41_satellite as satellite
from pipeline import s42_town as town
from pipeline.s36_growth import ROW
from pipeline.tiles_decode import parse

CURRENT = json.loads((roofs.DATA / "current.json").read_text())


def box(x0, z0, x1, z1):
    return [(np.array([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], float), [])]


def test_a_gable_comes_back_out_of_its_steps():
    """Ten by eight metres, eaves at 6 m and the ridge at 10: cut at 9 m, the model kept two outlines and their mean heights."""
    parts = roofs.fit([(7.5, box(0, 0, 10, 8)), (9.5, box(0, 3, 10, 5))], 10.0)
    assert len(parts) == 1 and len(parts[0]["wings"]) == 1
    ax, az, bx, bz, half, ridge, eaves, _ = parts[0]["wings"][0]
    assert abs(az - 4) < 0.5 and abs(bz - 4) < 0.5 and abs(bx - ax) > 8 and abs(half - 4) < 0.5, "the ridge runs down the middle, the long way"
    assert abs(ridge - 10) < 0.6 and abs(eaves - 6) < 0.8


def test_a_tower_on_a_shop_stays_a_tower():
    parts = roofs.fit([(4.0, box(0, 0, 40, 40)), (30.0, box(10, 10, 22, 22))], 30.0)
    assert [round(p["height"]) for p in parts] == [4, 30] and not any(p["wings"] for p in parts)


def test_a_house_is_dated_by_the_maps_only_where_they_can(tmp_path, monkeypatch):
    looked = tmp_path / "new.json"
    looked.write_text('{"new":[4,5],"none":[6]}')
    monkeypatch.setattr(years, "LOOKED", looked)
    monkeypatch.setattr(years, "KNOWN", {0: (1901, 1903, "https://example.org")})
    #                  m2   2012  2018
    share = np.array([[900, 0.0, 0.9], [900, 0.0, 0.9], [50, 0.0, 0.9], [900, 0.5, 0.9], [200, 0, 0], [200, 0, 0], [200, 0, 0], [200, 0, 0]])
    dated = np.array([True, False, False, False, False, True, False, False])
    assert years.spans(share, dated) == {0: (1901, 1903, codes.SRC_CURATED), 1: (2012, 2018, codes.SRC_ZG_TOPO), 4: (2018, 2022, codes.SRC_ZG_TOPO)}


def test_a_tile_tells_the_years_it_is_told():
    a = np.zeros(3, ROW)
    a["year"], a["yflag"], a["period"] = (0, 2018, 1937), (codes.UNKNOWN, codes.RANGE, codes.EXACT), (0, 5, 3)
    raw = bytearray(28 + 8 + 4 + 4 + 4)
    struct.pack_into("<I", raw, 4, 2)
    raw[28:36] = np.array([2, 1], "<u4").tobytes()
    out = town.told(bytes(raw), a)
    assert np.frombuffer(out, "<i2", 2, 36).tolist() == [1937, 2018]
    assert list(out[40:42]) == [codes.EXACT, codes.RANGE] and list(out[44:46]) == [3, 5]


@pytest.fixture(scope="module")
def shipped():
    folder = roofs.DATA / CURRENT["version"]
    return json.loads((folder / "zagreb.json").read_text(encoding="utf-8")), np.frombuffer(dense.read(folder / "attrs.bin.gz"), ROW)


def test_the_shipped_years_are_the_found_ones(shipped):
    cfg, a = shipped
    for g, (first, last, url) in years.KNOWN.items():
        assert (a["yf"][g], a["yt"][g], a["year"][g]) == (first, last, last) and url.startswith("https://"), g
    mine = a[a["ysrc"] == codes.SRC_ZG_TOPO]
    assert len(mine) > 2500 and {*map(tuple, mine[["yf", "yt"]].tolist())} == {(2012, 2018), (2018, 2022)}
    assert (mine["yflag"] == codes.RANGE).all() and (mine["period"] == 5).all()
    assert cfg["stats"]["bySrc"]["zg_topo"] == len(mine)
    assert sum(map(sum, [*cfg["histogram"].values(), *cfg["histogramEst"].values()])) + cfg["unknown"] == cfg["stats"]["buildings"] == len(a)
    assert {"gz_topo", "gz_zelenilo", "landsat"} <= {s["id"] for s in cfg["attribution"]}


def test_every_tile_past_the_centre_has_its_roofs(shipped):
    cfg, a = shipped
    kinds, sloped, houses = {}, 0, 0
    for _, _, b in roofs.tiles(CURRENT["version"]):
        d = parse(b)
        kinds[d["v"]] = kinds.get(d["v"], 0) + 1
        assert (a["year"][d["gid"]] == d["year"]).all() and (a["yflag"][d["gid"]] == d["yflag"]).all()
        if d["v"] == 3:
            houses += d["nB"]
            sloped += int((np.add.reduceat(d["wings"], d["partStart"][:-1]) > 0).sum())
    assert kinds.get(1, 0) == 0 and kinds[2] == 36 and kinds[3] == 401
    assert houses == 228_056 and sloped > 130_000


def test_what_was_never_built_is_not_drawn():
    doc = json.loads((roofs.DATA / CURRENT["streets_version"] / "streets.json").read_text(encoding="utf-8"))
    looked = json.loads(years.LOOKED.read_text())
    gone = set(doc["gone"])
    assert set(looked["none"]) <= gone and not set(looked["none"]) & set(looked["new"])
    assert not gone & {int(g) for g in doc["open"]} and not gone & {p[0] for p in doc["arches"]}


def test_a_quarter_stands_when_the_satellites_saw_it(tmp_path, monkeypatch):
    """Two blocks of 270 m far from the centre: one built between 1976 and 1985, one that always stood, amid an old town."""
    times = np.array([1976, 1985, 2011])
    share = np.zeros((3, 320, 420))
    row, col = (int((v - o) / satellite.CELL) for v, o in ((0, satellite.Z0), (0, satellite.X0)))
    share[:, row - 30:row + 30, col - 30:col + 30] = 0.4
    share[1:, 30:42, 30:42], share[:, 90:102, 30:42] = 0.3, 0.3
    np.savez(tmp_path / "built.npz", years=times, share=share, early=share[-1])
    monkeypatch.setattr(satellite, "OUT", tmp_path)
    x = np.full(3, satellite.X0 + 36.5 * satellite.CELL)
    z = satellite.Z0 + np.array([36.5, 96.5, 200.5]) * satellite.CELL
    when, stood, block = satellite.standing(x, z)
    assert when.tolist() == times.tolist() and block[2] == -1, "nothing to read where nothing stands"
    assert stood[0, block[0]] < 0.1 and stood[1, block[0]] == 1 and (stood[:, block[1]] == 1).all()
