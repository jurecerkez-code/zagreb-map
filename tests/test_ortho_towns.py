"""s18_zagreb_ortho_tiles: which squares of the City's picture are taken for the towns and villages round the city."""
import gzip

import numpy as np

from pipeline import s18_zagreb_ortho_tiles as tiles


def attrs(folder, places):
    a = np.zeros(sum(n for *_, n in places), np.dtype({"names": ["x", "z"], "formats": ["<f4", "<f4"], "offsets": [12, 16], "itemsize": 24}))
    a["x"], a["z"] = np.repeat(np.array([[x * 1024 + 500, z * 1024 + 500] for x, z, _ in places], "f4"), [n for *_, n in places], axis=0).T
    (folder / "attrs.bin.gz").write_bytes(gzip.compress(a.tobytes()))


def test_a_town_is_taken_sharp_a_village_less_so_and_a_lone_house_not(tmp_path):
    attrs(tmp_path, [(11, -2, 900), (13, -2, 60), (20, 20, 5), (0, 0, 9000)])
    assert tiles.towns(tmp_path, {(0, 0)}) == {(11, -2): 2048, (13, -2): 1024}


def test_a_field_between_the_villages_is_no_hole_in_the_picture(tmp_path):
    ring = [(x, z, 100) for x in range(3) for z in range(3) if (x, z) != (1, 1)]
    attrs(tmp_path, ring)
    assert tiles.towns(tmp_path, set())[1, 1] == 1024
