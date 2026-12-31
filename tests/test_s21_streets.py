"""The streets and the houses brought into agreement (pipeline/s21_streets.py), and the ground under both (s22_ground.py)."""
import gzip
import json
from pathlib import Path

import numpy as np
import pytest
import shapely
from shapely import STRtree

from pipeline import compact, terrain
from pipeline import s21_streets as s
from pipeline import s22_ground as g

DATA = Path("web/data")
CURRENT = json.loads((DATA / "current.json").read_text(encoding="utf-8"))
STREETS = DATA / CURRENT["streets_version"]


def house(gid=1, box=(0, 0, 10, 10), top=9.0, year=1890):
    return s.House(gid, shapely.box(*box), top, year, 0)


def test_a_street_between_houses_is_as_wide_as_they_leave_it():
    assert s.widths(np.full(40, 9.0), 7.0, "residential").tolist() == [7.0] * 40
    tight = s.widths(np.full(40, 2.0), 7.0, "residential")
    assert set(tight) == {3.5}
    assert s.widths(np.full(40, 0.2), 7.0, "residential").min() >= 2.8      # a car still fits
    room = np.r_[np.full(30, 5.0), np.full(3, 2.0), np.full(30, 5.0)]
    assert len(set(s.widths(room, 7.0, "residential"))) <= 2


@pytest.mark.parametrize("cls, h, cover, airy, under, ends, want", [
    ("residential", house(), 1.0, 0.9, False, (0, 10), "open"),             # the map says: a roof on posts
    ("residential", house(top=2.9), 0.5, 0.45, False, (0, 10), "open"),     # a tram stop's, drawn smaller than it is
    ("pedestrian", house(top=3.4, year=0), 0.0, 0.0, False, (0, 10), "open"),
    ("residential", house(), 1.0, 0.0, True, (0, 10), "arch"),              # a mapped passage
    ("service", house(top=6.5), 0.0, 0.0, False, (0, 6), "arch"),           # a drive that ends in it
    ("residential", house(top=14.0), 0.0, 0.0, False, (0, 10), "look"),
])
def test_what_a_house_with_a_street_through_it_is(cls, h, cover, airy, under, ends, want):
    run = shapely.LineString([(5, ends[0]), (5, ends[1])])
    assert s.judge(run, cls, h, cover, airy, under, run) == want


def test_trees_leave_the_asphalt_and_the_houses():
    shapes = np.array([shapely.box(10, 0, 20, 10)], dtype=object)
    roads = np.array([shapely.LineString([(0, -50), (0, 50)])], dtype=object)
    xy = np.array([[1.0, 5.0], [11.0, 5.0], [6.0, 5.0]])
    out, own, stuck = s.stepped_out(xy, shapes, STRtree(shapes), roads, np.array([3.0]), STRtree(roads), 0.8)
    assert sorted(own.tolist()) == [0, 1] and not stuck.any()
    assert abs(out[0, 0]) >= 3.0 and shapely.distance(shapes[0], shapely.Point(out[1])) > 0
    assert out[2].tolist() == [6.0, 5.0]


def test_the_shipped_streets_run_through_no_house_that_stands_whole():
    doc = json.loads((STREETS / "streets.json").read_text(encoding="utf-8"))
    ways = compact.read_roads2(doc["roads2"], gzip.decompress((STREETS / "roads2.bin.gz").read_bytes()))
    known = {int(k) for k in doc["open"]} | set(doc["gone"]) | {a[0] for a in doc["arches"]}
    all_houses = s.houses(DATA / CURRENT["version"])
    shapes = np.array([h.shape for h in all_houses], dtype=object)
    lines = np.array([shapely.LineString(w["points"][:, [0, 2]].astype(float)) for w in ways if w["cls"] in s.CARS and w["cls"] != "service"], dtype=object)
    w, b = STRtree(shapes).query(lines, predicate="intersects")
    deep = shapely.length(shapely.intersection(lines[w], shapely.buffer(shapes[b], -0.8))) > 1.0
    left = {all_houses[i].gid for i in b[deep]} - known
    assert len(left) < 40, f"{len(left)} houses in the street, {sorted(left)[:20]}"


def test_the_shipped_houses_stand_on_the_ground():
    ground = terrain.unpack(gzip.decompress((STREETS / "terrain.bin.gz").read_bytes()))
    old = terrain.unpack(gzip.decompress((DATA / CURRENT["version"] / "terrain.bin.gz").read_bytes()))
    assert ground["grid"] == old["grid"]
    moved = np.flatnonzero(np.abs(ground["levels"] - old["levels"]) > 0.05)
    waters = g.waters(DATA / CURRENT["version"])
    assert len(moved) < 30 and all(waters[i].area < g.POOL for i in moved)      # a fountain goes with its hill, no lake does
    new = ground["cls"] != old["cls"]           # the water and its shores as they were; past the border more land (s30)
    assert np.isin(old["cls"][new], (terrain.OUTSIDE, terrain.EDGE)).all() and (ground["cls"][new] == terrain.LAND).all()
    before = list(terrain.read_rings(old["rings"], old["n_edge"]))
    kept = [r for r, gone in zip(before, new[old["cls"] == terrain.EDGE], strict=True) if not gone]
    assert repr(kept) == repr(list(terrain.read_rings(ground["rings"], ground["n_edge"])))
    feet = g.feet(DATA / CURRENT["version"])
    own = np.repeat(np.arange(len(feet)), [len(c) for *_, c in feet])
    at = np.concatenate([c for *_, c in feet])
    z = terrain.bilinear(ground["grid"], ground["h"], at[:, 0], at[:, 1])
    over = np.array([f for _, f, *_ in feet]) - np.minimum.reduceat(z, np.r_[0, np.cumsum(np.bincount(own))[:-1]])
    assert abs(np.median(over)) < 0.1
    assert (over > 2).mean() < 0.03, f"{(over > 2).sum():,} houses on a plinth over 2 m"      # 31 % before
    assert (over < -2).mean() < 0.02


def test_the_ground_runs_through_the_feet_of_a_slope():
    grid = terrain.Grid(0.0, 0.0, 40.0, 30, 30)
    rng = np.random.default_rng(1)
    houses = []
    for k, (x, z) in enumerate(rng.uniform(100, 1050, (900, 2))):
        c = np.array([[x, z], [x + 12, z], [x + 12, z + 9], [x, z + 9]])
        houses.append((k, 0.25 * x + 5.0 + (30.0 if k % 90 == 0 else 0.0), 6.0, c))       # one in ninety stands on another's roof
    h, _ = g.fit(grid, np.zeros((30, 30)), houses)
    x, z = grid.node_xz()
    inner = (x > 200) & (x < 950) & (z > 200) & (z < 950)
    off = np.abs(h - (0.25 * x + 5.0))[inner]
    assert np.percentile(off, 95) < 0.3 and off.max() < 1.5                            # thirty metres up, and it hardly pulls

def test_a_storey_on_a_roof_is_not_the_ground():
    def box(x, z, w, d):
        return np.array([[x, z], [x + w, z], [x + w, z + d], [x, z + d], [x, z]], float)

    hall, storey = (1, 13.6, 21.2, box(0, 0, 100, 100)), (2, 32.3, 23.0, box(10, 10, 30, 30))
    uphill, beside = (3, 20.0, 9.0, box(100, 0, 30, 30)), (4, 32.3, 10.0, box(300, 0, 30, 30))
    assert g.on_ground([hall, storey, uphill, beside]).tolist() == [True, False, True, True]


def test_several_houses_that_agree_are_a_hills_edge_and_one_alone_is_a_mistake():
    mid = np.array([[0, 0], [20, 0], [0, 20], [400, 0], [420, 0], [10, 10]], float)
    foot, off = np.array([50, 51, 49, 50, 50, 70.0]), np.array([9, 8, 7, 9, 0.2, 9.0])
    assert g.one_mind(mid, foot, off, np.ones(6, bool)).tolist() == [2, 2, 2, 0, 0, 0]      # the last stands on another level
    assert g.one_mind(mid, foot, off, np.array([1, 0, 1, 1, 1, 1], bool)).tolist() == [1, 0, 1, 0, 0, 0]


def test_a_new_ground_counts_only_where_it_brings_the_houses_nearer():
    grid = terrain.Grid(0.0, 0.0, 40.0, 12, 12)
    mid = np.array([[80, 80], [90, 90], [360, 360], [370, 370]], float)
    share = g.better(grid, mid, np.array([8, 8, 1, 1.0]), np.array([1, 1, 5, 5.0]))
    assert share[2, 2] == 1 and share[9, 9] == 0 and share[2, 11] == 0


def test_a_fountain_goes_up_with_the_ground_and_a_calm_one_stays():
    grid = terrain.Grid(0.0, 0.0, 40.0, 6, 6)
    before, h = np.full((6, 6), 45.0), np.full((6, 6), 45.0)
    h[:, 3:] = 55.0
    pools = [(0, shapely.box(150, 100, 156, 106)), (1, shapely.box(20, 20, 26, 26))]
    assert g.lifted(grid, before, h, pools, np.array([44.7, 44.9])).round(1).tolist() == [54.7, 44.9]


def test_the_edge_of_the_upper_town_is_where_the_city_measured_it():
    t = terrain.unpack(gzip.decompress((STREETS / "terrain.bin.gz").read_bytes()))
    # x, z and the foot of the house there in the City's model, metres above the map's zero: Saint Catherine's front, the
    # monastery beside it, the Stone Gate's hill and, below, Tkalciceva.
    for x, z, foot in [(-236, -189, 53.8), (-238, -270, 56.5), (-225, -259, 54.6), (-218, -337, 55.8), (-40, -164, 28.7)]:
        assert abs(terrain.bilinear(t["grid"], t["h"], np.array([x]), np.array([z]))[0] - foot) < 3.1, (x, z)
    assert len(t["levels"]) == len(g.waters(DATA / CURRENT["version"]))
