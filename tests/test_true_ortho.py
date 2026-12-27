"""pipeline/true_ortho.py and the way its tiles travel: a made-up town photographed from one side."""
import io
import json
from urllib.error import HTTPError

import numpy as np
import pytest

from pipeline import true_ortho as true
from scripts import fetch_ortho

N = true.SIDE // 8                 # a small square of the same scale: the maths do not care


@pytest.fixture
def town(monkeypatch):
    """One flat roof 20 m up on grey ground, photographed from a camera to the west, so that it leans 5 px east."""
    monkeypatch.setattr(true, "SIDE", N)
    monkeypatch.setattr(true, "MARGIN", 0)
    high, gid = np.zeros((N, N), np.float32), np.zeros((N, N), np.uint32)
    high[200:320, 200:300], gid[200:320, 200:300] = 20, 7
    lean = 5 / (20 / true.RES)     # metres a metre
    x = 250 * true.RES
    monkeypatch.setattr(true, "CAMERAS", np.array([(x - lean * true.FLYING, 260 * true.RES)], np.float32))
    photo = np.full((N, N, 3), 110, np.uint8)
    photo[200:320, 200:305] = (70, 72, 78)                       # the wall it shows
    photo[200:320, 205:305] = (190, 90, 60)                      # and the roof, five pixels off
    return photo, high, gid


def test_a_roof_comes_back_over_its_house_and_the_wall_leaves_the_street(town, monkeypatch):
    monkeypatch.setattr(true, "SHADOW", np.array([(0.0, 0.0)], np.float32))
    monkeypatch.setattr(true, "MARGIN", 1)
    photo, high, gid = town
    out = true.rectify(photo, high, gid, {7: 0}, 0, 0)
    red = out[..., 0] / out[..., 2]
    assert red[202:315, 201:297].min() > 2, "the whole outline is roof"
    assert np.abs(red[202:315, 306:330] - 1).max() < 0.25, "and the strip it was drawn on is street again"


def test_the_lean_is_found_from_the_picture_alone(town):
    photo, high, gid = town
    e = true.edges(photo, high, gid)
    kx, kz = true.lean(e, np.arange(len(e[2])))
    assert kx == pytest.approx(5 / 80, abs=0.015)
    assert kz == pytest.approx(0, abs=0.015)
    assert true.cameras(e, 0, 0) == {7: 0}


def test_a_shadow_is_lifted_and_the_sunlit_ground_left_alone(town, monkeypatch):
    monkeypatch.setattr(true, "SHADOW", np.array([(-0.8, 0.0)], np.float32))
    monkeypatch.setattr(true, "MARGIN", 1)
    photo, high, gid = town
    dark = (true.linear(np.array([110, 110, 110])) - true.HAZE) / true.LIFT + true.HAZE
    photo[200:320, 136:200] = true.srgb(dark)                    # 16 m of it, west of the house
    out = true.rectify(photo, high, gid, {7: 0}, 0, 0) @ true.GREY
    lit, was = out[250, 60], out[230:290, 150:185].mean()
    assert was == pytest.approx(lit, rel=0.1)
    assert out[250, 60] == pytest.approx(out[20, 400], rel=1e-3)


def test_the_deepest_shade_is_not_navy_but_the_colour_of_what_stands_round_it(town, monkeypatch):
    monkeypatch.setattr(true, "SHADOW", np.array([(0.0, 0.0)], np.float32))
    monkeypatch.setattr(true, "MARGIN", 1)
    photo, high, gid = town
    photo[380:396, 40:200] = (41, 47, 58)                        # new asphalt in shade, as the City's picture has it
    photo[:, 340:] = (60, 72, 48)                                # crowns, and the gap between two of them
    photo[380:396, 400:430] = (41, 47, 58)
    out = true.rectify(photo, high, gid, {7: 0}, 0, 0)
    street, gap = out[387, 60:180].mean(0), out[387, 408:422].mean(0)
    assert street[2] < street[1] * 1.1 and street[2] < street[0] * 1.15, "grey, not navy"
    assert street @ true.GREY > 0.02, "and no hole"
    assert gap[1] > gap[0] and gap[1] > gap[2], "between trees it is green"


def test_a_square_loses_its_passers_by_and_keeps_its_paving():
    ground = np.full((160, 160, 3), 0.20, np.float32)
    ground[:, 78:83] = 0.145                                     # a band of darker slabs
    clean = ground.copy()
    ground[40:43, 30:33], ground[40:43, 33:40] = 0.02, 0.07      # somebody and their shadow
    ground[100:104, 110:113] = 0.6                               # a lamp
    ground[120:136, 20:70] = 0.08                                # and a crane's shadow
    out = true.swept(ground, np.ones((160, 160), bool))
    off = np.abs(out - clean).max(-1)
    assert off.max() < 0.06 and (off > 0.03).mean() < 0.001, "at most a soft edge is left of them"
    roof = np.zeros((160, 160), bool)
    assert np.array_equal(true.swept(ground, roof), ground), "what is not paving is left alone"


def test_a_building_site_is_laid_with_the_paving_beside_it():
    rng = np.random.default_rng(4)
    ground = (0.20 + rng.normal(0, 0.004, (200, 200, 1)) * np.ones(3)).astype(np.float32)
    ground[60:120, 120:160] = [0.6, 0.1, 0.02]                   # a red crane
    paved = np.ones((200, 200), bool)
    paved[100:110, 120:130] = False                              # and a house in the middle of it
    was = ground.copy()
    site = [(27, 12), (43, 12), (43, 33), (27, 33)]              # metres, a quarter each pixel
    true.repaved(ground, paved, site, (2, 2, 22, 40), (0, 0))
    assert np.abs(ground[60:120, 120:160][paved[60:120, 120:160]] - 0.20).max() < 0.03
    assert np.array_equal(ground[~paved], was[~paved]) and np.array_equal(ground[:, :90], was[:, :90])
    true.repaved(was, paved, site, (-9, 2, 22, 40), (0, 0))      # a block that does not hold it whole leaves it to its neighbour
    assert was[70, 140, 0] > 0.5


def test_a_plate_over_a_pitched_roof_is_not_a_roof():
    xz = np.array([[0, 0], [100, 0], [100, 100], [0, 100], [50, 50]])
    roof = {"xz": np.r_[xz[:4], xz], "y": np.array([360] * 4 + [200] * 4 + [250]),
            "tri": np.array([[0, 1, 2], [0, 2, 3], [4, 5, 8], [5, 6, 8], [6, 7, 8], [7, 4, 8]])}
    assert true.without_lid(roof, 100, 0).tolist() == roof["tri"][2:].tolist()
    roof["tri"] = roof["tri"][:2]
    assert len(true.without_lid(roof, 100, 0)) == 2, "alone it is the roof"


def test_what_is_not_known_takes_the_colours_round_it():
    img, ok = np.zeros((64, 64, 3), np.float32), np.ones((64, 64), bool)
    img[:] = 0.4
    img[20:40, 20:40], ok[20:40, 20:40] = 9, False
    out = true.filled(img, ok)
    assert out == pytest.approx(np.full_like(out, 0.4), abs=1e-4)


def test_a_site_goes_out_without_the_photograph_while_its_release_is_missing_but_never_with_the_wrong_one(tmp_path, monkeypatch, capsys):
    (tmp_path / "current.json").write_text('{"version":"v1"}')
    (tmp_path / "ortho.json").write_text(json.dumps({"url": "https://example.org/a.tar", "sha256": "0" * 64, "bytes": 1}))

    def missing(url, timeout):
        raise HTTPError(url, 404, "Not Found", None, None)
    monkeypatch.setattr(fetch_ortho.urllib.request, "urlopen", missing)
    assert fetch_ortho.main(["--data", str(tmp_path)]) == 0
    assert "::warning::" in capsys.readouterr().out
    assert (tmp_path / "current.json").read_text() == '{"version":"v1"}'
    monkeypatch.setattr(fetch_ortho.urllib.request, "urlopen", lambda url, timeout: io.BytesIO(b"another file"))
    with pytest.raises(SystemExit, match="sha256"):
        fetch_ortho.main(["--data", str(tmp_path)])


def test_the_archive_of_the_tiles_goes_round_and_only_then_is_the_photograph_switched_on(tmp_path):
    a, b = tmp_path / "a", tmp_path / "b"
    (a / "ortho" / "q").mkdir(parents=True)
    (a / "ortho" / "q" / "-1_0.avif").write_bytes(b"tile")
    (a / "ortho" / "index.json").write_text(json.dumps({"ext": "avif", "levels": [{"dir": "q", "tiles": [[-1, 0]]}]}))
    fetch_ortho.pack(a, tmp_path / "1.tar")
    fetch_ortho.pack(a, tmp_path / "2.tar")
    body = (tmp_path / "1.tar").read_bytes()
    assert body == (tmp_path / "2.tar").read_bytes()
    b.mkdir()
    (b / "current.json").write_text('{"version":"v1"}\n')
    assert fetch_ortho.unpack(body, b) == 2
    fetch_ortho.switch_on(b)
    assert json.loads((b / "current.json").read_text()) == {"version": "v1", "ortho": {"base": "data/ortho/"}}
    (b / "ortho" / "q" / "-1_0.avif").unlink()
    with pytest.raises(SystemExit, match="not there"):
        fetch_ortho.switch_on(b)
