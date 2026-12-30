"""s35_signs: whose name a board may carry, and the dice it shares with the page."""
import json
from pathlib import Path

import pytest

from pipeline import s35_signs as s35
from pipeline.s24_furniture import kiosks_in

DATA = Path("web/data")


def test_the_dice_are_the_pages():
    # web/test/signs.test.mjs holds web/walls.js to the same numbers
    assert [s35.chance(89788, 1), s35.chance(1, 2), s35.chance(298674, 64 * 512 + 3)] == [3486675, 2017156448, 1243539151]


@pytest.mark.parametrize(("name", "says"), [
    ("Konzum - Ilica 14", "KONZUM"), ("Müller drogerija Zagreb", "Müller"), ("Mala kavana", "Mala kavana"), ("Stari Fijaker 900, Zagreb", "Stari Fijaker 900"),
    ("Algoritam d.o.o. Zagreb", "Algoritam"), ("Pan Pek", "PAN-PEK")])
def test_a_board_says_what_a_board_would(name, says):
    assert s35.board(name, None, s35.STORE)[0] == says


@pytest.mark.parametrize("name", ["Marko Horvat", "Ana Marija Kovač", "Frizerski obrt Lana vl. Lana Babić", "Studio apartment Zrinjevac", "www.example.hr", "Кафе", "X", "Zagreb", "+385 1"])
def test_no_private_person_and_no_noise(name):
    assert s35.board(name, None, s35.SALON) is None


def test_a_chain_has_its_own_colours_and_nobody_else_does():
    assert s35.board("Whatever", "Konzum", s35.STORE)[1] == ("e30613", "ffffff", s35.SANS)
    assert s35.board("Mala kavana", None, s35.FOOD)[1] is None
    for _, _, back, ink, face in s35.CHAINS:
        assert face in range(4) and (back is None or abs(s35.luminance(back) - s35.luminance(ink)) > 0.15), (back, ink)


def test_every_kind_of_shop_has_a_look_and_a_room():
    assert set(s35.KIND) == set(s35.LOOKS) == set(s35.ROOM)
    for looks in s35.LOOKS.values():
        for back, ink, _ in looks:
            assert back is None or abs(s35.luminance(back) - s35.luminance(ink)) > 0.3, (back, ink)


def test_the_kiosks_of_the_file():
    folder = DATA / json.loads((DATA / "current.json").read_text())["streets_version"]
    all_ = list(kiosks_in(folder / "furniture.bin.gz"))
    assert 10 < len(all_) < 200
    assert any(abs(x + 32.0) < 0.1 and abs(z - 26.2) < 0.1 and 3 < long < 5 and 2 < deep < 3 for x, z, _, long, deep in all_), "the one on the main square"
