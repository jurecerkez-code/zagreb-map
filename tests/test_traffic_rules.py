"""s23_traffic_rules: the byte a street gets from OpenStreetMap's rules, and the published file."""
import gzip
import json
from pathlib import Path

import numpy as np

from pipeline import s23_traffic_rules as s23

DATA = Path("web/data")


def denied(**when):
    return {"access_type": "denied", "when": when}


def test_one_way_is_the_direction_that_is_not_denied():
    assert s23.rule({"access_restrictions": [denied(heading="backward")]}) == s23.ALONG
    assert s23.rule({"access_restrictions": [denied(heading="forward")]}) == s23.AGAINST
    assert s23.turned(s23.ALONG | s23.SHUT) == s23.AGAINST | s23.SHUT
    assert s23.rule({"access_restrictions": [denied(heading="backward", mode=["bicycle"])]}) == 0, "a rule for bicycles alone"
    assert s23.rule({"access_restrictions": [denied(heading="backward", during="Mo-Fr 07:00-09:00")]}) == 0, "by the hour"


def test_a_street_is_shut_unless_cars_are_let_in_after_all():
    assert s23.rule({"access_restrictions": [denied(mode=["motor_vehicle"])]}) == s23.SHUT
    let_in = {"access_type": "allowed", "when": {"mode": ["car"]}}
    assert s23.rule({"access_restrictions": [denied(), let_in]}) == 0
    residents = {"access_type": "allowed", "when": {"recognized": ["as_private"]}}
    assert s23.rule({"access_restrictions": [denied(), residents]}) == s23.SHUT


def test_footways_that_are_crosswalks_and_pavements():
    assert s23.rule({"subclass": "crosswalk"}) == s23.CROSSWALK
    assert s23.rule({"subclass": "sidewalk"}) == s23.PAVEMENT


def test_a_way_lies_beside_the_segment_it_is_told_by():
    m, d = s23.longest(np.array([[0, 0], [2, 0], [2, 40]], float))
    assert m.tolist() == [2, 20] and d.tolist() == [0, 1]
    off, along = s23.beside(m, d, np.array([[5, 100], [5, 0]], float))
    assert off == 3 and along == -1


def test_the_published_rules_have_a_byte_for_every_way():
    folder = DATA / json.loads((DATA / "current.json").read_text())["streets_version"]
    rules = np.frombuffer(gzip.decompress((folder / "rules.bin.gz").read_bytes()), np.uint8)
    doc = json.loads((folder / "streets.json").read_text(encoding="utf-8"))["roads2"]
    assert len(rules) == doc["nWays"]
    assert (rules & 3 == 3).sum() == 0
    assert (rules & 3 > 0).sum() > 8000 and (rules & s23.CROSSWALK > 0).sum() > 1000
