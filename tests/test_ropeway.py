"""The cable car's rope over its towers (pipeline/s34_ropeway.py) and the evened photograph of the hills (pipeline/flights.py)."""
import numpy as np
import pytest

from pipeline import flights, s34_ropeway as rope


def test_a_line_turned_about_a_point_keeps_what_lies_before_it_and_ends_where_told():
    line = [[0.0, 0.0], [0.0, 100.0], [0.0, 300.0]]
    out, at = rope.turned(line, [50.0, 200.0, 290.0], start=100.0, end=(4.0, 300.0))
    assert out[0].tolist() == [0, 0] and out[1].tolist() == [0, 100]
    assert out[-1].tolist() == [4, 300]
    assert at[0] == pytest.approx(50)
    assert at[1] == pytest.approx(100 + np.hypot(2, 100))   # half way along the turned part
    assert np.all(np.diff(at) > 0)


def test_towers_near_the_line_are_told_by_how_far_along_it_they_stand():
    s = rope.on_line([[0, 0], [100, 0]], np.array([[70.0, 1.0], [20.0, -1.5], [50.0, 9.0]]))
    assert s.tolist() == [20.0, 70.0]


def test_the_rope_clears_a_hill_and_lies_on_every_tower():
    def ground(s):
        return 40 * np.exp(-((np.asarray(s) - 500) / 120) ** 2)
    at = np.array([200.0, 350.0, 500.0, 650.0, 800.0])
    s, y, g, held = rope.heights(at, ground, [(0.0, 8.0), (1000.0, 8.0)])
    assert s[0] == 0 and y[0] == 8 and y[-1] == 8
    inner = slice(1, -1)
    assert np.all(y[inner] - g[inner] >= rope.LOW - 1e-6) and np.all(y[inner] - g[inner] <= rope.HIGH + 1e-6)
    for i in range(len(s) - 1):
        q = np.linspace(s[i], s[i + 1], 30)
        u = (q - s[i]) / (s[i + 1] - s[i])
        hangs = y[i] * (1 - u) + y[i + 1] * u - 4 * rope.SAG * (s[i + 1] - s[i]) ** 2 * u * (1 - u)
        far = (q > 45) & (q < 955)
        assert np.all((hangs - ground(q))[far] > rope.CLEAR - 0.6)
    assert not held[inner].any()


def test_a_ground_no_rope_can_cross_is_said_so():
    with pytest.raises(SystemExit, match="no rope"):
        rope.heights(np.array([500.0]), lambda s: np.where(np.abs(np.asarray(s) - 250) < 60, 400.0, 0.0), [(0.0, 5.0), (1000.0, 5.0)])


def hills(n=200):
    """A wood flown twice: the lower half clear, the upper half through a green haze."""
    rng = np.random.default_rng(7)
    crowns = np.array([0.030, 0.046, 0.022]) * (0.8 + 0.4 * rng.random((n, n, 1)))
    a, dark = flights.HAZE + crowns, flights.HAZE + crowns * 0.1        # the clear one has the air of any flight in it too
    haze = np.array([0.030, 0.012, 0.010])
    a[: n // 2] += haze
    dark[: n // 2] += haze
    return a.astype(np.float32), dark.astype(np.float32), np.ones((n, n), bool)


def test_the_hazy_flight_gets_the_colour_of_the_clear_one():
    a, dark, wood = hills()
    haze, times, other = flights.even(a, dark, wood)
    assert other[:90].mean() > 0.95 and other[110:].mean() < 0.05
    got = np.maximum(a - haze, 1e-4) * times
    clear = flights.tone(a[130:].reshape(-1, 3)).mean(0)
    there = got[20:80, 20:180].reshape(-1, 3).mean(0)
    assert np.allclose(there / there.sum(), clear / clear.sum(), atol=0.03)
    assert there.sum() == pytest.approx(clear.sum(), rel=0.25)


def test_one_flight_alone_is_left_as_it_is():
    a, dark, wood = hills()
    haze, times, other = flights.even(a[100:], dark[100:], wood[100:])
    assert not other.any() and not haze.any() and (times == 1).all()
