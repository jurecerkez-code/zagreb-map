"""An orthophoto made true: every roof back over its own house, the ground it hid filled in, the shadows lifted.

The City's Ortofoto 2022 is laid out on the ground, so whatever stands above the ground leans away from the point the
camera was over: a roof 15 m up is drawn up to 4 m beside its house, and its wall lies on the street. With the heights
of the City's own roof model that can be taken back, because the lean is plain geometry:

    a point h metres up at p is drawn at p + h (p - camera) / flying height.

CAMERAS and FLYING were read off the picture itself. For a cell of 128 m, `lean` tries every lean and keeps the one under
which the roofs' outlines fall on edges in the photograph; the answers grow evenly from cell to cell and start again where
one photograph is joined to the next, which gives the point under each camera and one height for the whole flight (the
median left over is 1 cm of shift for a metre of height). SHADOW was found the same way: the shift under which the
roofs' shadows fall on the dark ground, around nine in the morning. New photographs need new numbers.

Everything is in the map's local frame (x east, z south, metres) in blocks of 1024 m, with a margin of 64 m.
"""
import gzip
import json
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter, maximum_filter, median_filter, minimum_filter, uniform_filter
from scipy.spatial import cKDTree

from .tiles_decode import parse, parts

BLOCK, RES, MARGIN = 1024, 0.25, 256                  # metres, metres a pixel, pixels
SIDE = round(BLOCK / RES) + 2 * MARGIN
FLYING = 3860.0
CAMERAS = np.array([(-2484, 788), (-1493, 719), (-587, 760), (391, 745), (1327, 795), (2277, 763), (3223, 784),
                    (-1828, -1465), (-937, -1440), (89, -1501), (1042, -1515), (1934, -1480), (2832, -1497),
                    (-281, 2926), (1531, 2950), (2462, 2948),
                    # beyond the centre, row by row from north to south: read off all the cells of a block together
                    (697, -6153), (1500, -6277), (2371, -6244), (3243, -6211), (4114, -6178), (5080, -6168), (6045, -6157), (6948, -6212), (7933, -6238),
                    (-6848, -3657), (-6206, -3783), (-5331, -3798), (-4456, -3812), (-3581, -3827), (-2596, -3883), (-1856, -3861), (-960, -3843), (-97, -3902),
                    (858, -3855), (1774, -3793), (2706, -3771), (3554, -3834), (4568, -3820), (5533, -3703), (6423, -3873), (7254, -3861), (8084, -3849), (9062, -3824),
                    (10040, -3798),
                    (-9069, -1459), (-8066, -1437), (-7223, -1441), (-6496, -1537), (-5564, -1581), (-4721, -1730), (-3829, -1680), (-2748, -1413), (3791, -1378),
                    (4792, -1582), (5755, -1481), (6699, -1508), (7597, -1623), (8578, -1639), (9428, -1519), (10362, -1584),
                    (-9039, 830), (-8034, 834), (-7134, 822), (-6252, 812), (-5287, 838), (-4374, 879), (-3438, 809), (4186, 820), (5221, 964), (6010, 783), (7026, 775),
                    (7917, 834), (9061, 822), (9985, 728),
                    (-6106, 2891), (-5186, 2878), (-4165, 2919), (-3198, 2969), (-2304, 2948), (-1311, 2972), (568, 2831), (3428, 2938), (4450, 2897), (5324, 3018),
                    (6370, 2900), (7381, 2898),
                    (-7613, 5212), (-6672, 5267), (-5658, 5257), (-4645, 5247), (-3724, 5209), (-2721, 5113), (-1742, 5191), (-812, 5172), (107, 5201), (1099, 5172),
                    (2002, 5147), (2934, 5285), (3939, 5235), (4945, 5185), (5950, 5135), (6804, 5199),
                    (-7425, 7263), (-6462, 7225), (-5498, 7187), (-4534, 7149), (-3571, 7111), (-2456, 7099), (-1342, 7087), (-549, 7116), (390, 7134), (1329, 7152)], np.float32)
# How far a shadow falls for a metre of height, by the flight line (a row of cameras from west to east).
ROWS = {-6200: (-1.05, -0.23), -3840: (-0.90, -0.28), -1480: (-0.87, -0.35), 780: (-0.85, -0.425), 2920: (-1.35, -0.25),
        5190: (-1.20, -0.27), 7130: (-1.05, -0.35)}
SHADOW = np.array([ROWS[min(ROWS, key=lambda row: abs(row - z))] for _, z in CAMERAS], np.float32)
HAZE = np.array([0.019, 0.026, 0.031], np.float32)    # what the air added, linear
WHITE = np.array([1.045, 0.995, 0.925], np.float32)   # a white roof in that morning's sun: the map brings its own
LIFT = np.array([4.5, 4.0, 2.9], np.float32)          # sunlit over shaded, linear: the same paving either side of a shadow's edge
SQUARES = [(-62, -34, 88, 36)]                           # metres: Trg bana Jelačića, where the photograph's crowd is taken off
# The fenced building site of 2022 at the square's east end, crane and all: laid with the paving beside it (the box).
SITE = [(93, -21), (114, -17), (113, -6), (104, 30), (97, 47), (81, 37), (88, 0)], (60, -20, 86, 32)
GREY = np.array([0.30, 0.59, 0.11], np.float32)


def at(res: float) -> None:
    """Work at `res` metres a pixel from here on, in this process: 0.5 is a quarter of the work."""
    global RES, MARGIN, SIDE
    RES, MARGIN = res, round(64 / res)
    SIDE = round(BLOCK / RES) + 2 * MARGIN


def linear(a: np.ndarray) -> np.ndarray:
    a = a.astype(np.float32) / 255
    return np.where(a < 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4).astype(np.float32)


def srgb(a: np.ndarray) -> np.ndarray:
    a = np.clip(a, 0, 1)
    return np.round(np.where(a < 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055) * 255).astype(np.uint8)


def step(lo: float, hi: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def tone(a: np.ndarray) -> np.ndarray:
    """Without the haze and the morning's yellow (linear in, linear out): the colours the haze took come back with it."""
    a = np.maximum(a - HAZE, 0.002) / WHITE * 1.18
    grey = (a @ GREY)[..., None]
    return np.maximum(grey + (a - grey) * 1.18, 0.001)


# ---- the roofs, from the tiles the map ships -----------------------------------------------------------------------

def _triangle(high, gid, x, y, z, g):
    x0, x1 = max(int(np.floor(x.min())), 0), min(int(np.ceil(x.max())) + 1, high.shape[1])
    y0, y1 = max(int(np.floor(y.min())), 0), min(int(np.ceil(y.max())) + 1, high.shape[0])
    d = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
    if x1 <= x0 or y1 <= y0 or abs(d) < 1e-9:
        return
    px, py = np.arange(x0, x1) + 0.5, (np.arange(y0, y1) + 0.5)[:, None]
    a = ((y[1] - y[2]) * (px - x[2]) + (x[2] - x[1]) * (py - y[2])) / d
    b = ((y[2] - y[0]) * (px - x[2]) + (x[0] - x[2]) * (py - y[2])) / d
    c = 1 - a - b
    h = a * z[0] + b * z[1] + c * z[2]
    seen = (a >= -0.02) & (b >= -0.02) & (c >= -0.02) & (h > high[y0:y1, x0:x1])
    high[y0:y1, x0:x1][seen] = h[seen]
    gid[y0:y1, x0:x1][seen] = g


def _flat(high, gid, rings, h, g):
    pts = np.concatenate([r for r, _ in rings])
    lo, hi = np.maximum(np.floor(pts.min(0)).astype(int), 0), np.minimum(np.ceil(pts.max(0)).astype(int) + 1, high.shape[::-1])
    if (hi <= lo).any():
        return
    im = Image.new("1", tuple(int(v) for v in hi - lo))
    d = ImageDraw.Draw(im)
    for ring, hole in rings:
        d.polygon([tuple(q - lo) for q in ring], fill=0 if hole else 1)
    at = (slice(lo[1], hi[1]), slice(lo[0], hi[0]))
    seen = np.asarray(im) & (h > high[at])
    high[at][seen] = h
    gid[at][seen] = g


# The model's flat plates over roofs that are there, and the one over the Dolac market: web/worker.js withoutLid, openSquares.
SLIP, MARKET = 60.3, 89781


def without_lid(roof: dict, foot: float, slip: float) -> np.ndarray:
    """The roof's triangles less a plate that covers the whole footprint (m2) while sloping ones cover half of it."""
    tri = np.asarray(roof["tri"]).reshape(-1, 3)
    xz, y = roof["xz"].astype(float) / 10, roof["y"]
    a, b, c = (xz[tri[:, k]] for k in range(3))
    area = np.abs((b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])) / 2
    level = (y[tri] == y[tri[:, :1]]).all(1)
    if area[~level].sum() < 0.5 * foot:
        return tri
    for at in np.unique(y[tri[level, 0]]):
        lid = level & (y[tri[:, 0]] == at)
        if area[lid].sum() >= (0.5 if abs(at / 10 - slip) < 0.2 else 0.8) * foot:
            return tri[~lid]
    return tri


def _area(ring: np.ndarray) -> float:
    x, z = ring[:, 0].astype(float), ring[:, 1].astype(float)
    return abs(x @ np.roll(z, -1) - z @ np.roll(x, -1)) / 2


@lru_cache(2)
def _pack(path: Path) -> bytes:
    return gzip.decompress(path.read_bytes())


def roofs(version: Path, bx: int, bz: int) -> tuple[np.ndarray, np.ndarray]:
    """(metres above the ground, building) of every pixel of a block with its margin; 0 on the ground."""
    x0, z0 = bx * BLOCK - MARGIN * RES, bz * BLOCK - MARGIN * RES
    far = SIDE * RES
    high, gid = np.zeros((SIDE, SIDE), np.float32), np.zeros((SIDE, SIDE), np.uint32)
    cfg = json.loads((version / "zagreb.json").read_text(encoding="utf-8"))
    s = cfg["tileSize"]
    for t in cfg["tiles"]:
        if not (-s - 150 < t["tx"] * s - x0 < far + 150 and -s - 150 < t["tz"] * s - z0 < far + 150):
            continue
        tile = parse(_pack(version / t["pack"])[t["offset"]:t["offset"] + t["length"]])
        for b, roof in enumerate(tile.get("roofs") or [None] * len(tile["gid"])):
            if roof is None or not len(roof["tri"]):
                for h, rings in parts(tile, b):
                    _flat(high, gid, [((r - (x0, z0)) / RES, hole) for r, hole in rings], h, tile["gid"][b])
                continue
            xy = (roof["xz"] / 10 + np.array(tile["origin"]) - (x0, z0)) / RES
            if (xy.max(0) < 0).any() or (xy.min(0) > SIDE).any():
                continue
            own, y = parts(tile, b), roof["y"] / 10
            if tile["gid"][b] == MARKET:
                y = np.where(y > 35, own[0][0], y)
            foot = max(sum(-_area(r) if hole else _area(r) for r, hole in rings) for _, rings in own)
            for q in without_lid(roof, foot, SLIP - tile["ground"][b] / 10):
                _triangle(high, gid, xy[q, 0], xy[q, 1], y[q], tile["gid"][b])
    return high, gid


# ---- which photograph a house was taken from -----------------------------------------------------------------------

def edges(photo: np.ndarray, high: np.ndarray, gid: np.ndarray, least: float = 4.0):
    """The photograph's slopes, and the roofs' outlines to lay over them: x, y, height, building, outward normal."""
    grey = gaussian_filter(np.log(photo.astype(np.float32) @ GREY / 255 + 0.06), 1.2)
    gy, gx = np.gradient(grey)
    hy, hx = np.gradient(gaussian_filter(high, 1.0))
    m = np.hypot(hx, hy)
    out = m > 0.9
    out[:8] = out[-8:] = out[:, :8] = out[:, -8:] = False
    top = maximum_filter(high, 5)
    ys, xs = np.nonzero(out & (top > least))
    m = m[ys, xs]
    return np.clip(gx, -.12, .12), np.clip(gy, -.12, .12), xs, ys, top[ys, xs], maximum_filter(gid, 5)[ys, xs], hx[ys, xs] / m, hy[ys, xs] / m


def on_edges(e, kx, kz) -> np.ndarray:
    """How strong an edge of the photograph each outline pixel falls on when the picture leans by (kx, kz) a metre."""
    gx, gy, xs, ys, h, _, nx, ny = e
    u = np.clip(np.rint(xs + kx * h / RES).astype(int), 0, gx.shape[1] - 1)
    v = np.clip(np.rint(ys + kz * h / RES).astype(int), 0, gx.shape[0] - 1)
    return np.abs(gx[v, u] * nx + gy[v, u] * ny)


def lean(e, some: np.ndarray) -> tuple[float, float]:
    """The lean of one piece of the picture, found from nothing: what CAMERAS and FLYING were worked out from."""
    part = (*e[:2], *(a[some] for a in e[2:]))
    grid = [(x, z) for x in np.arange(-.48, .481, .04) for z in np.arange(-.48, .481, .04)]
    best = max(grid, key=lambda k: on_edges(part, *k).mean())
    for d in (.02, .01):
        best = max(((best[0] + i * d, best[1] + j * d) for i in range(-2, 3) for j in range(-2, 3)), key=lambda k: on_edges(part, *k).mean())
    return best


def cameras(e, bx: int, bz: int) -> dict[int, int]:
    """Building -> the camera it was photographed by: the one whose lean its outline fits, heard with its neighbours'."""
    xs, ys, gid = e[2], e[3], e[5]
    x, z = bx * BLOCK + (xs - MARGIN) * RES, bz * BLOCK + (ys - MARGIN) * RES
    ids, own = np.unique(gid, return_inverse=True)
    if not len(ids):
        return {}
    n = np.bincount(own)
    at = np.c_[np.bincount(own, x) / n, np.bincount(own, z) / n]
    fit = np.zeros((len(ids), len(CAMERAS)))
    for j, (cx, cz) in enumerate(CAMERAS):
        if abs(bx * BLOCK + 512 - cx) < 1400 and abs(bz * BLOCK + 512 - cz) < 2300:
            fit[:, j] = np.bincount(own, on_edges(e, (x - cx) / FLYING, (z - cz) / FLYING)) / n
    fit /= np.maximum(fit.sum(1, keepdims=True), 1e-9)
    near = cKDTree(at).query_ball_point(at, 45)
    vote = [(fit[q] * (np.minimum(n[q], 600) * np.exp(-((at[q] - at[i]) ** 2).sum(1) / 900))[:, None]).sum(0).argmax() for i, q in enumerate(near)]
    return dict(zip(ids.tolist(), (int(v) for v in vote), strict=True))


# ---- the picture ---------------------------------------------------------------------------------------------------

def filled(img: np.ndarray, ok: np.ndarray) -> np.ndarray:
    """img where ok; elsewhere the colours round about, coarser the further in (push-pull)."""
    pics, weights = [img * ok[..., None]], [ok.astype(np.float32)]
    while min(pics[-1].shape[:2]) > 1:
        a, b = pics[-1], weights[-1]
        h, w = a.shape[0] // 2 * 2, a.shape[1] // 2 * 2
        four = [q[:h:2, :w:2] + q[1:h:2, :w:2] + q[:h:2, 1:w:2] + q[1:h:2, 1:w:2] for q in (a, b)]
        n = np.minimum(four[1], 1)
        pics.append(four[0] * (n / np.maximum(four[1], 1e-6))[..., None])
        weights.append(n)
    out = pics[-1] / np.maximum(weights[-1], 1e-6)[..., None]
    for a, b in zip(pics[-2::-1], weights[-2::-1], strict=True):
        up = np.repeat(np.repeat(out, 2, 0), 2, 1)[:a.shape[0], :a.shape[1]]
        up = np.pad(up, ((0, a.shape[0] - up.shape[0]), (0, a.shape[1] - up.shape[1]), (0, 0)), "edge")
        out = a + uniform_filter(up, (3, 3, 1)) * (1 - b)[..., None]
    return out


def behind(high: np.ndarray, x, y, h, dx, dy, over: float) -> np.ndarray:
    """How surely something stands on the line from (x, y, h) that moves by (dx, dy) pixels a metre it climbs, 0 to 1."""
    out = np.zeros(high.shape, np.float32)
    top = float(high.max())
    for s in (*np.arange(1.0, min(top, 40.0) + 1), *np.arange(42.0, top + 1, 2.0)):      # only a tower's own reach further
        u = np.clip(np.rint(x + dx * s).astype(np.int32), 0, high.shape[1] - 1)
        v = np.clip(np.rint(y + dy * s).astype(np.int32), 0, high.shape[0] - 1)
        out = np.maximum(out, np.clip((high[v, u] - h - s) / over, 0, 1))
    return out


def broadly(img: np.ndarray, metres: float, by: int = 4) -> np.ndarray:
    """The picture's colour over some metres round every pixel; worked out small, since so wide a view holds no detail."""
    h, w = (n - n % by for n in img.shape[:2])
    small = img[:h, :w].reshape(h // by, by, w // by, by, 3).mean((1, 3))
    small = gaussian_filter(small, (metres / RES / by, metres / RES / by, 0))
    big = np.pad(small.repeat(by, 0).repeat(by, 1), ((0, img.shape[0] - h), (0, img.shape[1] - w), (0, 0)), "edge")
    return uniform_filter(big, (by, by, 1))


def swept(ground: np.ndarray, paved: np.ndarray) -> np.ndarray:
    """A square without that morning's passers-by, lamp posts and the shade they throw: the map has its own. What is much
    darker or lighter than the paving round it goes, if it is small; the paving's own pattern differs less and stays."""
    out = ground.copy()
    for k, dark, light, least in ((21, 0.52, 1.5, 1), (45, 0.66, 9.0, 7)):       # the second: a crane's broad shadow
        round_ = np.stack([median_filter(out[..., c], k) for c in range(3)], -1)
        lum, mean = out @ GREY, round_ @ GREY
        odd = (lum < dark * mean) | (lum > light * mean)
        if least > 1:
            odd = maximum_filter(minimum_filter(odd, least), least + 4)
        w = np.clip(gaussian_filter(maximum_filter(odd & paved, 5).astype(np.float32), 0.8) * 1.2, 0, 1) * paved
        out += (round_ - out) * w[..., None]
    return out


def repaved(ground: np.ndarray, paved: np.ndarray, site: list, beside: tuple, at: tuple[float, float]) -> None:
    """A building site laid with the ground beside it, in place: its middle colour, and its grain carried over."""
    spot = [((x - at[0]) / RES, (z - at[1]) / RES) for x, z in site]
    x0, z0, x1, z1 = (round((v - at[i % 2]) / RES) for i, v in enumerate(beside))
    n = len(ground)
    if min(x0, z0) < 0 or max(x1, z1) > n or min(min(p) for p in spot) < 0 or max(max(p) for p in spot) > n:
        return
    im = Image.new("L", (n, n))
    ImageDraw.Draw(im).polygon(spot, fill=1)
    grain = ground[z0:z1, x0:x1]
    colour = np.median(grain[paved[z0:z1, x0:x1]], 0)
    grain = grain - np.stack([gaussian_filter(grain[..., c], 3) for c in range(3)], -1)
    grain = np.clip(np.concatenate([grain, grain[:, ::-1]], 1), -0.02, 0.02)
    grain = np.concatenate([grain, grain[::-1]], 0)
    w = np.clip(gaussian_filter(np.asarray(im, np.float32), 2.5) * 2, 0, 1) * paved
    zs, xs = np.nonzero(w)
    k = w[zs, xs][:, None]
    ground[zs, xs] = ground[zs, xs] * (1 - k) + (colour + grain[zs % grain.shape[0], xs % grain.shape[1]]) * k


def rectify(photo: np.ndarray, high: np.ndarray, gid: np.ndarray, whose: dict[int, int], bx: int, bz: int) -> np.ndarray:
    """The block's true picture, linear light, without its margin."""
    n = high.shape[0]
    ids, own = np.unique(gid, return_inverse=True)
    camera = np.array([whose.get(int(g), -1) for g in ids], np.int16)[own].reshape(gid.shape)
    roof = gid > 0
    if not whose:
        return tone(linear(photo))[MARGIN:-MARGIN, MARGIN:-MARGIN]
    # The ground goes with the photograph of the nearest house.
    # (A block is 21 million pixels and each layer of it 80 MB or more: what is done with goes at once.)
    away, (iy, ix) = distance_transform_edt(~(roof & (camera >= 0)), return_indices=True)
    camera, away = camera[iy, ix], away > 3.2
    del ids, own, iy, ix
    xx, yy = np.arange(n, dtype=np.float32)[None], np.arange(n, dtype=np.float32)[:, None]
    kx = (bx * BLOCK + (xx + 0.5 - MARGIN) * RES - CAMERAS[camera, 0]) / FLYING / RES       # pixels a metre
    kz = (bz * BLOCK + (yy + 0.5 - MARGIN) * RES - CAMERAS[camera, 1]) / FLYING / RES
    px, py = np.clip(xx + kx * high, 0, n - 1.001), np.clip(yy + kz * high, 0, n - 1.001)
    x0, y0 = px.astype(np.int32), py.astype(np.int32)
    fx, fy = (px - x0)[..., None], (py - y0)[..., None]
    p = linear(photo)
    pic = (p[y0, x0] * (1 - fx) + p[y0, x0 + 1] * fx) * (1 - fy) + (p[y0 + 1, x0] * (1 - fx) + p[y0 + 1, x0 + 1] * fx) * fy
    del p, fx, fy
    # Seen past the houses: from a point up to the camera the line crosses the plan the other way.
    seen = behind(high, xx, yy, high, -kx, -kz, 0.8) < 0.5
    shade = behind(high, xx, yy, high, -SHADOW[camera, 0] / RES, -SHADOW[camera, 1] / RES, 0.8)
    del kx, kz, px, py, x0, y0

    pic = np.maximum(pic - HAZE, 0.002)
    light = pic @ GREY
    shade, broad = gaussian_filter(maximum_filter(shade, 5), 1.0), gaussian_filter(light, 2.0)
    # Lift the shadows. A crown or a van that stands up into the sun is bright already; what little colour the shade has
    # is mostly the camera's noise, so it is taken broad, and the detail kept in the light alone.
    # Shade no house of the model throws (a crane's, a scaffold's, a tree's) tells itself: only the blue sky lights it.
    dim = gaussian_filter(pic, (3, 3, 0))
    cold = step(1.15, 1.45, dim[..., 2] / (dim[..., 0] + 0.001)) * step(1.0, 1.2, dim[..., 2] / dim[..., 1]) * (1 - step(0.05, 0.09, broad))
    w = np.maximum(shade * (1 - step(0.045, 0.085, broad)), cold)
    green = step(0.02, 0.30, (pic[..., 1] - np.maximum(pic[..., 0], pic[..., 2])) / (light + 0.01))
    soft = gaussian_filter(pic, (5, 5, 0))
    soft *= (light / np.maximum(soft @ GREY, 1e-3))[..., None]
    pic += (soft - pic) * (w * 0.92)[..., None]
    del soft, dim, cold
    pic *= 1 + (w * (1 - 0.7 * green))[..., None] * (LIFT - 1)
    # The deepest shade sees nothing but blue sky: no paving is that cold. In the darkest of it the colour is lost (what is
    # left once the air is taken off is blue noise): it takes the colour of what stands around, and keeps its own light.
    pic[..., 0] += w * 0.85 * np.maximum(np.minimum(pic[..., 1], pic[..., 2]) - pic[..., 0], 0)
    lost = np.maximum(w, 1 - step(0.015, 0.04, light)) * step(0.95, 1.10, pic[..., 2] / (pic[..., 1] + 1e-4))
    lost, around = gaussian_filter(lost, 1.0), broadly(pic, 6)
    around[..., 2] = np.minimum(around[..., 2], 0.96 * around[..., 1])
    paved = 1 - step(0.02, 0.10, 1 - np.maximum(around[..., 0], around[..., 2]) / np.maximum(around[..., 1], 1e-3))
    around *= (np.maximum(pic @ GREY, 0.028 * paved) / np.maximum(around @ GREY, 1e-3))[..., None]
    around -= pic
    around *= lost[..., None]
    pic += around
    del around, lost, paved, green, light, w
    rim = (minimum_filter(shade, 7) < 0.35) & (maximum_filter(shade, 7) > 0.65) & (broad < 0.16)
    # And the light and dark side of a roof: the map lights it anew.
    r = roof.astype(np.float32)
    q = gaussian_filter(r, 2.0)
    gz, gx = np.gradient(gaussian_filter(high * r, 2.0) / (q + 1e-3))
    gx, gz = np.clip(gx / RES, -1.6, 1.6), np.clip(gz / RES, -1.6, 1.6)
    sun = np.maximum(0, 1 + gx * SHADOW[camera, 0] + gz * SHADOW[camera, 1]) / np.sqrt(1 + gx * gx + gz * gz)
    even = np.where(roof & (q > 0.97) & (shade < 0.5), np.clip(1 / (0.25 + 0.75 * sun), 0.65, 2.2), 1).astype(np.float32)
    pic *= gaussian_filter(even, 1.2)[..., None] ** 0.75
    del r, q, gz, gx, sun, even, shade, broad, camera
    # The eaves reach a little further than the outline: that strip is not ground.
    out = filled(pic, seen & ~roof & ~rim & away)
    for x0, z0, x1, z1 in SQUARES:
        ix, iz = (slice(*np.clip([round((v - b * BLOCK) / RES) + MARGIN for v in ends], 0, n)) for b, ends in ((bx, (x0, x1)), (bz, (z0, z1))))
        if out[iz, ix].size:
            out[iz, ix] = swept(out[iz, ix], ~roof[iz, ix])
    repaved(out, ~roof, *SITE, (bx * BLOCK - MARGIN * RES, bz * BLOCK - MARGIN * RES))
    pic = filled(pic, seen & roof & ~rim)
    out[roof] = pic[roof]
    del pic
    out += HAZE
    out = tone(out)
    # Reading between the pixels blurred it by about one: sharpen the light, not the colour, and no edge into a halo.
    light = np.sqrt(out @ GREY)
    crisp = np.clip(light + 0.9 * (light - gaussian_filter(light, 0.9)), minimum_filter(light, 3), maximum_filter(light, 3))
    out *= ((crisp / np.maximum(light, 0.02)) ** 2)[..., None]
    return out[MARGIN:-MARGIN, MARGIN:-MARGIN]
