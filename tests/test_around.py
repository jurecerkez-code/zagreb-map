"""The land and the houses round the city (pipeline s30, s31), and which buildings are halls (s19)."""
import gzip
import json
from pathlib import Path

import numpy as np

from pipeline import terrain
from pipeline.s19_wall_kinds import is_hall
from pipeline.s30_around import widened
from pipeline.s31_around_houses import height

DATA = Path("web/data")
CURRENT = json.loads((DATA / "current.json").read_text())


def ground(version: str) -> dict:
    return terrain.unpack(gzip.decompress((DATA / version / "terrain.bin.gz").read_bytes()))


def test_the_land_goes_past_the_border_and_changes_nothing_inside_it():
    old, new = ground("v20261227-streets"), ground(CURRENT["streets_version"])
    changed = old["h"] != new["h"]                   # the halls the old model took for hills (s22 --mend): few, and only ever lower
    assert old["grid"] == new["grid"] and changed.mean() < 0.003 and (new["h"] <= old["h"]).all()
    inside = np.isin(old["cls"], (terrain.LAND, terrain.WATER))
    assert (old["cls"] == new["cls"])[inside].all()
    assert ((new["cls"] != terrain.OUTSIDE) >= (old["cls"] != terrain.OUTSIDE)).all()
    g = new["grid"]
    for x, z in ((7948, 7998), (6000, 8850), (7000, 10200)):      # the terminal, the runway, Velika Gorica
        assert new["cls"][int((z - g.z0) // g.cell), int((x - g.x0) // g.cell)] == terrain.LAND
    assert new["n_edge"] == (new["cls"] == terrain.EDGE).sum()


def test_only_the_border_is_taken_off_an_edge_cell():
    old = ground("v20261227-streets")
    cls, rings, n = widened(old, np.zeros(old["h"].shape, bool))
    assert (cls == old["cls"]).all() and rings == bytes(old["rings"]) and n == old["n_edge"]


def test_a_house_is_as_tall_as_the_map_says_or_its_storeys_or_its_size():
    nan = float("nan")
    assert height(12.5, 2, 100) == 12.5
    assert height(nan, 4, 100) == 12.6
    assert height(nan, nan, 20) < height(nan, nan, 150) < height(nan, nan, 2000)


def test_a_hall_is_said_to_be_one_or_too_deep_for_flats():
    assert is_hall("industrial", None, 800, 8, 5000)
    assert is_hall(None, "sports_hall", 1500, 15, 2100)
    assert is_hall(None, None, 9000, 40, 2100)
    assert not is_hall(None, None, 9000, 40, 700), "a block of the old centre"
    assert not is_hall("residential", "apartments", 2500, 14, 5000)
    assert not is_hall("education", "school", 2500, 20, 5000)
    assert not is_hall(None, None, 600, 8, 5000)
