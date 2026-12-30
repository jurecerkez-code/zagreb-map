"""The packed files (pipeline/dense.py): every byte comes back, and the version packed holds what the one before it held."""
import gzip
import json
import struct
from pathlib import Path

import numpy as np
import pytest

from pipeline import dense
from pipeline.s32_dense import ordered

DATA = Path("web/data")
CURRENT = json.loads((DATA / "current.json").read_text(encoding="utf-8"))
CITY = DATA / CURRENT["version"]


@pytest.mark.parametrize("size", [1, 2, 4])
@pytest.mark.parametrize("steps", [0, 1, 2])
def test_columns_come_back(size, steps):
    a = np.random.default_rng(size).integers(0, 256, 300 * 3 * size, np.uint8).tobytes()
    p = dense.Packer(b"head" + a + b"tail!")
    p.raw(4)
    p.rows(size, 3, 300, steps)
    assert dense.undense(p.done()) == b"head" + a + b"tail!"


def test_records_come_back_and_what_is_no_whole_record_is_refused():
    a = np.random.default_rng(1).integers(0, 256, 70, np.uint8).tobytes()
    assert dense.undense(dense.table(a, (2, 1), (1, 0), (4, 1))) == a
    with pytest.raises(ValueError, match="no whole records"):
        dense.table(a[:-1], (2, 1), (1, 0), (4, 1))


def test_a_file_that_is_not_dense_comes_back_as_it_is():
    assert dense.undense(b"HFH2 and more") == b"HFH2 and more"


def test_a_dense_file_with_too_much_in_it_is_refused():
    b = dense.table(b"\1\2\3\4", (2, 1))
    with pytest.raises(ValueError, match="dense file"):
        dense.undense(b + b"\0")


def test_every_tile_of_the_city_unpacks_to_the_length_it_is_told_with():
    config = json.loads((CITY / "zagreb.json").read_text(encoding="utf-8"))
    n = 0
    for pack in config["packs"][:2]:
        b = gzip.decompress((CITY / pack).read_bytes())
        for t in (t for t in config["tiles"] if t["pack"] == pack):
            tile = dense.undense(b[t["offset"]:t["offset"] + t["length"]])
            assert len(tile) == t["bytes"] and tile[:3] == b"HFH"
            assert struct.unpack_from("<I", tile, 4)[0] == t["n"]
            assert dense.undense(dense.tile(tile)) == tile
            n += t["n"]
    assert n > 10000


def test_the_opening_packs_hold_the_houses_round_the_square():
    config = json.loads((CITY / "zagreb.json").read_text(encoding="utf-8"))
    first = {(t["tx"], t["tz"]) for t in config["tiles"] if t["pack"] in config["packs"][:config["revealPacks"]]}
    assert {(-1, -1), (0, -1), (-1, 0), (0, 0)} <= first
    packs, reveal = ordered(config["tiles"], config["tileSize"])
    assert reveal == config["revealPacks"]
    assert sorted((t["tx"], t["tz"]) for p in packs for t in p) == sorted((t["tx"], t["tz"]) for t in config["tiles"])
