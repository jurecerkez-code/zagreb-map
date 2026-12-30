"""A tram's way over the mapped rails: a route through the network they form, not the nearest rail point by point.

A route matched by distance alone hops to the other track wherever ZET's own line runs nearer to that one, and hops back
some metres on: on the page a tram slid sideways from track to track. Here the rails are what they are, a graph: a tram
goes on from a piece of rail only to a piece that meets it, without turning sharper than a switch lets it, and of two
tracks side by side it keeps to the right one unless its line really leads over the left.
"""
from __future__ import annotations

import heapq

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree

TURN = np.cos(np.radians(52))      # the sharpest bend between two pieces of one track (OSM draws a switch with few points)
REACH_M = 16.0                     # how far a route may stray from ZET's own line
SIGMA_M = 3.0
LEFT = 0.55                        # what a metre on the left of two tracks costs over one on the right
JUMP_M, JUMP = 45.0, 260.0         # a gap in the mapped rails may be crossed, dearly
BUCKET_M = 8.0


def dense(p: np.ndarray, step: float) -> np.ndarray:
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    keep = np.r_[True, np.diff(d) > 1e-6]
    p, d = p[keep], d[keep]
    s = np.linspace(0, d[-1], max(2, int(round(d[-1] / step)) + 1))
    return np.c_[np.interp(s, d, p[:, 0]), np.interp(s, d, p[:, 1])]


class Rails:
    """Directed pieces of rail (each mapped piece both ways) and what follows what."""

    def __init__(self, ways: list[np.ndarray]):
        node: dict[tuple[int, int], int] = {}
        xy, pieces = [], []

        def at(p):
            k = (round(p[0] * 20), round(p[1] * 20))
            if k not in node:
                node[k] = len(xy)
                xy.append((float(p[0]), float(p[1])))
            return node[k]
        seen = set()
        for w in ways:
            ids = [at(p) for p in w]
            for a, b in zip(ids, ids[1:]):
                if a != b and (a, b) not in seen:
                    seen |= {(a, b), (b, a)}
                    pieces += [(a, b), (b, a)]
        self.xy = np.array(xy)
        self.a, self.b = np.array(pieces).T
        v = self.xy[self.b] - self.xy[self.a]
        self.len = np.hypot(*v.T)
        self.dir = v / self.len[:, None]
        self.mid = (self.xy[self.a] + self.xy[self.b]) / 2
        out: dict[int, list[int]] = {}
        for i, a in enumerate(self.a):
            out.setdefault(int(a), []).append(i)
        self.next = [[j for j in out.get(int(self.b[i]), []) if self.b[j] != self.a[i] and self.dir[i] @ self.dir[j] > TURN]
                     for i in range(len(self.a))]
        self.starts = cKDTree(self.xy[self.a])
        self.left = self._left()

    def _left(self) -> np.ndarray:
        """1 where another track runs alongside 2.4 to 4.6 m to the right: this one is the left of the two."""
        pts, who = [], []
        for i in range(0, len(self.a), 2):
            n = max(1, int(self.len[i] / 1.5))
            for t in (np.arange(n) + 0.5) / n:
                pts.append(self.xy[self.a[i]] * (1 - t) + self.xy[self.b[i]] * t)
                who.append(i)
        pts, who = np.array(pts), np.array(who)
        tree, left = cKDTree(pts), np.zeros(len(self.a))
        for i in range(len(self.a)):
            d, r = self.dir[i], np.array([-self.dir[i][1], self.dir[i][0]])       # x east, z south: the right hand is (-dz, dx)
            near = np.array(tree.query_ball_point(self.mid[i], 5.0), dtype=int)
            if not len(near):
                continue
            rel = pts[near] - self.mid[i]
            side, along = rel @ r, np.abs(rel @ d)
            left[i] = float(((side > 2.4) & (side < 4.6) & (along < 2.0) & (np.abs(self.dir[who[near]] @ d) > 0.96)).any())
        return left


def route(line: np.ndarray, rails: Rails) -> tuple[np.ndarray, float]:
    """The line's way over the rails, and the metres of it that no mapped rail carries: there it is ZET's own line."""
    s = dense(line, 1.0)
    out, bare, at = [], 0.0, 0
    while at < len(s) - 4:
        part, gaps, done = on_rails(s[at:], rails, 40.0 if at == 0 else 9.0)
        if done > 30:
            out.append(part)
            bare += gaps
            at += int(round(done))
        if at >= len(s) - 4:
            break
        # No rail goes on: along the line until one runs by, the same way, for good.
        to = at + 15
        head = np.gradient(s, axis=0)
        head /= np.maximum(np.hypot(*head.T), 1e-9)[:, None]
        while to < len(s) and not any(rails.dir[i] @ head[to] > 0.9 and rails.next[i] for i in rails.starts.query_ball_point(s[to], 7.0)):
            to += 3
        to = min(to, len(s))
        out.append(s[at:to])
        bare += to - at
        at = to
    q = unfold(dense(np.concatenate(out), 0.5))
    # A hook at either end is no way to stand: the line begins where it runs straight.
    for _ in range(2):
        for cut in range(0, 28):
            a, b = q[cut + 6] - q[cut], q[cut + 18] - q[cut + 12]
            if a @ b > 0.94 * np.hypot(*a) * np.hypot(*b):
                break
        q = q[cut:][::-1]
    return q, bare


def unfold(q: np.ndarray, reach: int = 60) -> np.ndarray:
    """Without the few metres driven to and fro where two parts of a way meet: a tram does not turn round on the spot."""
    keep, i = [], 0
    while i < len(q):
        keep.append(i)
        ahead = q[i + 1:i + reach]
        back = np.flatnonzero(np.hypot(*(ahead - q[i]).T) < 0.45 * (np.arange(len(ahead)) + 1) * 0.5) if len(ahead) else []
        i = i + 1 + int(back[-1]) if len(back) else i + 1
    out = [q[keep[0]]]
    for p in q[keep[1:]]:
        step = p - out[-1]
        if len(out) > 1 and step @ (out[-1] - out[-2]) <= 0 and np.hypot(*step) < 3:
            continue
        out.append(p)
    return np.array(out)


def on_rails(line: np.ndarray, rails: Rails, near: float) -> tuple[np.ndarray, float, float]:
    """The way over the rails from the line's start as far as they go, its gaps, and how much of the line that is."""
    s = dense(line, 1.0)
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(s, axis=0).T))]
    head = np.gradient(dense(line, 1.0), axis=0)
    head /= np.maximum(np.hypot(*head.T), 1e-9)[:, None]
    total, step = d[-1], d[-1] / (len(d) - 1)

    def along(p, frm, to):
        i, j = max(0, int(frm / step)), min(len(s), int(to / step) + 2)
        if j <= i:
            return total, 1e9
        q = np.hypot(s[i:j, 0] - p[0], s[i:j, 1] - p[1])
        k = int(q.argmin())
        return float(d[i + k]), float(q[k])

    best: dict[tuple[int, int], float] = {}
    came: dict[tuple[int, int], tuple[int, int] | None] = {}
    prog: dict[tuple[int, int], float] = {}
    heap: list[tuple[float, int, int]] = []

    def push(cost, i, p, frm):
        key = (i, int(p / BUCKET_M))
        if cost < best.get(key, 1e18):
            best[key], came[key], prog[key] = cost, frm, p
            heapq.heappush(heap, (cost, *key))

    def price(i, frm):
        """Driving piece i with the line's first `frm` metres behind: where on the line it ends, and what it costs."""
        n = max(1, int(rails.len[i] / 6))
        p, cost = frm, 0.0
        for t in (np.arange(n) + 1) / n:
            q = rails.xy[rails.a[i]] * (1 - t) + rails.xy[rails.b[i]] * t
            part = rails.len[i] / n
            p2, off = along(q, p - 3, p + part * 1.6 + 8)
            if off > REACH_M:
                return None
            k = min(len(head) - 1, int(p2 / step))
            wrong = max(0.0, 0.5 - float(head[k] @ rails.dir[i]))
            cost += part * (0.02 + 0.5 * (off / SIGMA_M) ** 2 * 0.25 + LEFT * rails.left[i] + 6 * wrong) + 0.4 * abs(p2 - p - part)
            p = max(p, p2)
        return p, cost

    for i in rails.starts.query_ball_point(s[0], near):
        if rails.dir[i] @ head[0] > 0.3:
            p, off = along(rails.xy[rails.a[i]], 0, 45)
            push(p * 1.2 + off * 1.0, i, p, None)
    end = None
    far = (0.0, None)
    while heap:
        cost, i, b = heapq.heappop(heap)
        key = (i, b)
        if cost > best[key]:
            continue
        got = price(i, prog[key])
        if got is None:
            continue
        p, c = got
        if p > far[0]:
            far = (p, key)
        if p >= total - 3:
            end = key
            break
        c += cost
        for j in rails.next[i]:
            push(c, j, p, key)
        here = rails.xy[rails.b[i]]
        # Over a gap, or off a track that ends where the map has no switch.
        for j in rails.starts.query_ball_point(here, JUMP_M):
            if j in rails.next[i] or rails.a[j] == rails.b[i]:
                continue
            v = rails.xy[rails.a[j]] - here
            g = float(np.hypot(*v))
            if v @ rails.dir[i] > 0.86 * g and v @ rails.dir[j] > 0.86 * g:
                p2, off = along(rails.xy[rails.a[j]], p, p + g * 1.5 + 5)
                if off < REACH_M:
                    push(c + JUMP + 4 * g, j, p2, key)
    key = end or far[1]
    done = prog[key] if key else 0.0
    path = []
    while key is not None:
        path.append(key[0])
        key = came[key]
    path.reverse()
    out, bare = [], 0.0
    for i, j in zip([None, *path], path):
        a, b = rails.xy[rails.a[j]], rails.xy[rails.b[j]]
        if i is None or rails.b[i] != rails.a[j]:
            if i is not None:
                bare += float(np.hypot(*(a - out[-1])))
            out.append(a)
        out.append(b)
    if len(out) < 2:
        return np.zeros((0, 2)), 0.0, 0.0
    # From where ZET's line starts to where it ends, no further.
    q = dense(np.array(out), 0.5)
    first = int(np.hypot(*(q[:160] - s[0]).T).argmin())
    stop = s[-1] if end else s[min(len(s) - 1, int(done / step))]
    last = len(q) - 1 - int(np.hypot(*(q[::-1][:400] - stop).T).argmin())
    return q[first:last + 1], bare, total if end else done


def bend(p: np.ndarray, radius: float = 17.0, sigma: float = 2.6) -> np.ndarray:
    """The way as rails can bend: nowhere tighter than `radius`. A few mapped points round a corner become its curve."""
    q = dense(p, 0.5)
    ends = np.clip(np.minimum(np.arange(len(q)), np.arange(len(q))[::-1]) * 0.5 / 8.0, 0, 1)[:, None]

    def soft(a, m, w):
        return a * (1 - w * ends) + gaussian_filter1d(a, m / 0.5, axis=0, mode="nearest") * w * ends
    q = soft(q, sigma, np.ones((len(q), 1)))
    for _ in range(40):
        t = np.gradient(q, axis=0)
        h = np.unwrap(np.arctan2(t[:, 1], t[:, 0]))
        ds = np.maximum(np.hypot(*t.T), 1e-6)
        k = np.abs(np.gradient(gaussian_filter1d(h, 2.0))) / ds
        over = (k > 1 / radius).astype(float)
        over[:16] = over[-16:] = 0
        if not over.any():
            break
        w = np.clip(gaussian_filter1d(np.where(gaussian_filter1d(over, 8.0) > 0.02, 1.0, 0.0), 6.0), 0, 1)[:, None]
        q = soft(q, 3.0, w)
    return q
