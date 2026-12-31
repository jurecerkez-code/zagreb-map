"""The cemeteries out of the City's drawing of their lawns (pipeline/s43_graves.py)."""
import numpy as np

from pipeline import s43_graves as g


def field(*holes, side=300):
    """A lawn of 30 by 30 m with holes [x0, z0, x1, z1] in pixels."""
    lawn = np.ones((side, side), bool)
    for x0, z0, x1, z1 in holes:
        lawn[z0:z1, x0:x1] = False
    return lawn


def test_a_hole_in_the_lawn_as_large_as_a_grave_is_one():
    got = g.graves(field((50, 60, 80, 72), (100, 100, 102, 102), (10, 200, 290, 210), (290, 50, 300, 70)))
    assert len(got) == 1                                    # not the speck, the path, nor what the picture cuts
    x, z, wide, long, turn = got[0, :5]
    assert np.allclose([x, z, wide, long], [6.5, 6.6, 1.2, 3.0], atol=0.02)
    assert abs(np.sin(turn)) < 1e-6


def test_two_rows_back_to_back_have_their_stones_between_them():
    lawn = field((50, 60, 80, 72), (84, 60, 114, 72), (50, 80, 80, 92), (84, 80, 114, 92))
    lawn[:, 140:] = False
    lawn[:, :30] = False                                    # a path on either side
    lawn[0], lawn[-1], lawn[:, 0], lawn[:, -1] = True, True, True, True
    got = g.graves(lawn)
    assert len(got) == 4
    to = np.cos(g.heads(got))
    assert (np.sign(to) == np.where(got[:, 0] < 8.2, 1, -1)).all()


def test_a_square_tomb_stands_as_its_neighbours_do():
    rows = [[x, 0.0, 1.2, 3.0, np.pi / 2, 0.3, 2.0] for x in range(8)] + [[8.0, 0.0, 3.1, 3.2, 0.0, 1.0, 1.0]]
    way = g.heads(np.array(rows, float))
    assert np.allclose(np.sin(way), 1, atol=1e-6)


def test_the_file_keeps_place_and_size():
    x, z = np.array([10.02, 130.0, 12.0]), np.array([-5.0, -80.0, -6.5])
    raw = g.pack(x, z, np.array([1.2, 2.0, 1.0]), np.array([2.9, 3.0, 2.0]), np.array([0, np.pi, -np.pi / 2]), np.array([3, 255, 9]))
    n = int(np.frombuffer(raw, "<u4", 1, 4)[0])
    x0, z0 = np.frombuffer(raw, "<i4", 2, 8)
    qx, qz = np.frombuffer(raw, "<u2", n, 16) * g.STEP + x0, np.frombuffer(raw, "<u2", n, 16 + 2 * n) * g.STEP + z0
    assert len(raw) == 16 + 8 * n
    assert sorted(zip(qx.round(1), qz.round(1), strict=True)) == [(10.0, -5.0), (12.0, -6.5), (130.0, -80.0)]
    assert sorted(np.frombuffer(raw, "u1", n, 16 + 6 * n)) == [0, 128, 192]


def test_a_slab_under_a_tree_is_not_seen():
    shot = np.full((200, 200, 3), 200)
    shot[:, 100:] = (60, 90, 40)
    assert g.lightness(shot, [5.0, 25.0], [10.0, 10.0]).tolist() == [12, g.UNSEEN]
