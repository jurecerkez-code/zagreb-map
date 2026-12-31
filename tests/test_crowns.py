"""crowns.py: what tells a tree from a lawn in the City's picture."""
import numpy as np

from pipeline import crowns


def ground(rng, side=200):
    return np.clip(np.array([88, 100, 74]) + rng.normal(0, 3, (side, side, 1)), 0, 255)


def planted(rng, at, side=200):
    """A lawn with trees on it: a rough round top, and the shade it throws to the north-west."""
    px, (zz, xx) = ground(rng, side), np.mgrid[:side, :side]
    for x, z in at:
        px[np.hypot(xx - x + 6, zz - z + 6) < 4.5] *= 0.45
        top = np.hypot(xx - x, zz - z) < 4.5
        px[top] = np.array([60, 82, 48]) + rng.normal(0, 14, (int(top.sum()), 1))
    return np.clip(px, 0, 255).astype(np.uint8)


def test_a_tree_is_told_from_the_lawn_it_stands_on():
    at = np.array([(x, z) for x in range(20, 190, 25) for z in range(20, 190, 25)])
    between = at[:-1] + (12, 12)
    trees, lawn = (np.vstack([crowns.looks(planted(np.random.default_rng(s), at), *p.T) for s in range(4)]) for p in (at, between))
    judge = crowns.Judge(trees, lawn)
    fresh = planted(np.random.default_rng(99), at)
    assert (judge(crowns.looks(fresh, *at.T)) > crowns.PUBLIC).mean() > 0.95
    assert (judge(crowns.looks(fresh, *between.T)) < crowns.SURE).mean() > 0.95
    assert judge(np.full((1, 14), np.nan)).tolist() == [1.0], "no picture, no word against it"


def test_places_are_looked_up_in_their_own_sheet(monkeypatch):
    sheets = {(0, 0): np.full((1024, 1024, 3), 90, np.uint8), (1, -1): np.full((1024, 1024, 3), 30, np.uint8)}
    monkeypatch.setattr(crowns, "picture", lambda a, b: sheets.get((a, b)))
    got = crowns.looks_at(np.array([[1500.0, -20.0], [10.0, 10.0], [5000.0, 10.0], [1023.9, 0.0]]))
    assert np.isnan(got[2]).all()
    assert np.allclose(np.exp(got[[0, 1, 3], 11]), [30, 90, 90], atol=0.1)


def test_what_a_crown_needs_depends_on_where_it_stands():
    classes = ["grass", "forest", "garden"]
    got = crowns.wanted(np.array([0, 1, 1, 2, 3]), classes, np.array([5.0, 5.0, 300.0, 5.0, 5.0]))
    assert got.tolist() == [crowns.SURE, crowns.PUBLIC, crowns.SURE, 0.0, crowns.SURE]
