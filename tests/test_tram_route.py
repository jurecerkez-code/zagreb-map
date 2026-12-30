"""A tram's way over the rails (pipeline/tram_route.py): it never slides to the track beside, and never bends like a wire."""
import numpy as np

from pipeline.tram_route import Rails, bend, dense, route


def double_track():
    """Two tracks 3 m apart, 600 m long, with one crossover at 400 m."""
    x = np.arange(0, 601, 20.0)
    south = np.c_[x, np.full(len(x), 1.5)]          # z grows to the south: the right-hand track of an eastbound tram
    north = np.c_[x, np.full(len(x), -1.5)]
    cross = np.array([[400, 1.5], [410, 0.75], [420, -0.75], [440, -1.5]], float)
    return [south, north, cross]


def turns(q):
    t = np.gradient(q, axis=0)
    h = np.unwrap(np.arctan2(t[:, 1], t[:, 0]))
    return np.abs(h[12:] - h[:-12]).max()


def test_a_line_drawn_nearer_to_the_other_track_does_not_pull_the_tram_over():
    rails = Rails(double_track())
    line = np.array([[0, 1.0], [150, 1.2], [200, -1.2], [260, -1.4], [320, 1.4], [600, 1.0]], float)     # ZET's line wavers
    way, bare = route(line, rails)
    assert bare == 0
    assert np.abs(way[:, 1] - 1.5).max() < 1e-6, "it stays on the right-hand track all the way"
    back, _ = route(line[::-1], rails)
    assert np.abs(back[:, 1] + 1.5).max() < 1e-6, "and the way back runs on the other one"


def test_it_changes_track_only_over_the_switch():
    rails = Rails([w if len(w) == 4 else w[w[:, 0] <= 440] if w[0, 1] > 0 else w for w in double_track()])      # the right-hand track ends
    way, _ = route(np.array([[0, 1.5], [390, 1.5], [450, -1.5], [600, -1.5]], float), rails)
    side = way[:, 1]
    changing = way[(side < 1.4) & (side > -1.4)][:, 0]
    assert side[0] == 1.5 and side[-1] == -1.5
    assert changing.min() >= 400 and changing.max() <= 440


def test_where_no_rail_is_mapped_the_line_itself_is_kept():
    rails = Rails([w[w[:, 0] <= 300] for w in double_track()[:2]])
    line = np.array([[0, 1.5], [300, 1.5], [420, 60], [520, 60]], float)
    way, bare = route(line, rails)
    assert bare > 150
    assert np.hypot(*(way[-1] - line[-1])) < 1
    ahead = np.diff(way, axis=0)
    assert ((ahead[1:] * ahead[:-1]).sum(1) > 0).all(), "no turning on the spot where the two meet"


def test_a_corner_of_few_points_becomes_a_curve_a_tram_can_take():
    corner = np.array([[0, 0], [40, 0], [48, 3], [52, 10], [52, 60]], float)
    q = bend(corner)
    assert turns(dense(corner, 0.5)) > 0.6
    assert turns(q) < 6 / 15.0
    assert np.hypot(*(q[0] - corner[0])) < 1e-6 and np.hypot(*(q[-1] - corner[-1])) < 1e-6
