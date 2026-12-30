"""The land before the town came, for the film of the city's growth: a piece of the plain and a piece of the hills that repeat.

    python -m pipeline.s37_fields

Nobody photographed Zagreb's plain before the houses stood on it. But the strips round the villages south and east of the
city are still ploughed as they were, and the slopes under Medvednica still have their orchards, pastures and woods: so the
film lays its ground with those. It is a drawing in photographs, not a survey of what lay where.

Source: the published tiles of the City's orthophoto (web/data/ortho, pipeline/s18_zagreb_ortho_tiles.py, "© Grad Zagreb"),
so its colours are the map's own. Pieces without a house, a main road, a railway or a lake (Overture's buildings and ways)
are laid side by side so that they agree where they overlap, and cut along the line where they agree best (image quilting,
Efros and Freeman 2001), round the edges too: the picture repeats without a seam.

Out: fields.avif in the streets' version: SIDE x 2 SIDE pixels of RES metres, the plain above, the hills below. web/growth.js.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

DATA = Path("web/data")
TILES, TILE = DATA / "ortho/1", 512                   # pixels a tile, a metre each
RES, SIDE = 1.5, 1536                                 # metres a pixel, pixels a side: 2.3 km
ROUGH = 4                                             # pieces are compared this many times smaller
MASK = 6.0                                            # metres a pixel of the map of what may not be in a piece
MAIN = {"motorway", "trunk", "primary", "secondary", "tertiary"}
# where the pieces come from: x0, z0, x1, z1, metres from the main square; the most of a piece that may be spoilt; how much
# of it may be woods, from and to; pixels from piece to piece, and how far they overlap
PLAIN = ([(-9216, 6400, 10240, 12288)], 0.006, (0.0, 0.40), 192, 88)
HILLS = ([(1024, -6144, 10240, -2560), (-9216, -6144, -2600, -900)], 0.02, (0.0, 0.34), 96, 52)
WHITE, HEAVY = 118, 100                               # on the hills a white roof or a gravel road counts for this many spoilt cells
# no fields: the airport and the cemetery of Miroševac (corners), the two dry canals (middle line, half the width)
NOT = [(4600, 6300, 8900, 9500), (4500, -4000, 5500, -2900)]
CANALS = [([(-5516, 5896), (-4516, 7096), (-3616, 8896), (-2416, 10096), (-1216, 10596), (-216, 10996), (1384, 11546), (3684, 12286)], 200),
          ([(684, 6796), (-1616, 9996)], 260)]


def mosaic(box) -> tuple[np.ndarray, np.ndarray]:
    """The published picture of the box at RES, and where there is any."""
    x0, z0, x1, z1 = box
    im, ok = Image.new("RGB", (x1 - x0, z1 - z0)), Image.new("L", (x1 - x0, z1 - z0))
    for a in range(x0 // TILE, (x1 - 1) // TILE + 1):
        for b in range(z0 // TILE, (z1 - 1) // TILE + 1):
            p = TILES / f"{a}_{b}.avif"
            if p.exists():
                at = (a * TILE - x0, b * TILE - z0)
                im.paste(Image.open(p).convert("RGB"), at)
                ok.paste(255, (*at, at[0] + TILE, at[1] + TILE))
    size = (int((x1 - x0) / RES), int((z1 - z0) / RES))
    return np.asarray(im.resize(size, Image.BOX)), np.asarray(ok.resize(size, Image.NEAREST)) > 0


def spoilt(box, picture, there) -> np.ndarray:
    """Where a house, a main road, a railway or a lake is, or no picture: MASK metres a pixel."""
    import pyarrow.parquet as pq
    import shapely

    from .s21_streets import OVERTURE, local
    x0, z0, x1, z1 = box
    size = (int((x1 - x0) / MASK), int((z1 - z0) / MASK))
    im = Image.new("L", size)
    draw, frame = ImageDraw.Draw(im), shapely.box(*box)

    def on(xy):
        return [((x - x0) / MASK, (z - z0) / MASK) for x, z in xy]

    b = local(pq.read_table(OVERTURE / "building.parquet", columns=["geometry"])["geometry"].to_pylist())
    for shape in b[shapely.intersects(shapely.envelope(b), frame)]:
        ring = shapely.convex_hull(shape).buffer(9.0, quad_segs=1)
        draw.polygon(on(ring.exterior.coords), fill=255)
    s = pq.read_table(OVERTURE / "segment.parquet", columns=["geometry", "subtype", "class"]).to_pydict()
    keep = [i for i, (t, c) in enumerate(zip(s["subtype"], s["class"], strict=True)) if t == "rail" or (c or "").replace("_link", "") in MAIN]
    w = local([s["geometry"][i] for i in keep])
    for a, b_, c, d in NOT:
        draw.polygon(on([(a, b_), (c, b_), (c, d), (a, d)]), fill=255)
    for line, half in CANALS:
        draw.line(on(line), fill=255, width=int(2 * half / MASK), joint="curve")
    for line in w[shapely.intersects(w, frame)]:
        for part in shapely.get_parts(line):
            draw.line(on(shapely.get_coordinates(part)), fill=255, width=6)
    bad = np.asarray(im) > 0
    small = np.asarray(Image.fromarray(picture).resize(size, Image.BOX)).astype(int)
    lake = small[..., 2] > small[..., 0] + 12
    return bad | lake | ~np.asarray(Image.fromarray(there).resize(size, Image.NEAREST))


def white(picture: np.ndarray, size: tuple[int, int]) -> np.ndarray:
    """Where something white lies that no map has: the size of spoilt()."""
    return np.asarray(Image.fromarray(picture).resize(size[::-1], Image.BOX)).min(2) > WHITE


def woods(picture: np.ndarray, size: tuple[int, int]) -> np.ndarray:
    """Where trees stand, by how dark and how green the picture is: the size of spoilt()."""
    a = np.asarray(Image.fromarray(picture).resize(size[::-1], Image.BOX)).astype(float)
    return (a.mean(2) < 52) & (a[..., 1] >= a[..., 0])


def places(bad: np.ndarray, most: float, trees: np.ndarray, some: tuple[float, float], size: int, step: int = 12) -> np.ndarray:
    """The corners (row, column, in RES pixels) of the pieces of `size` pixels with no more than `most` of them spoilt and
    `some` of them woods."""
    k, n = MASK / RES, int(np.ceil(size * RES / MASK))

    def share(m):
        s = np.pad(m.astype(np.int64).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        return (s[n:, n:] - s[:-n, n:] - s[n:, :-n] + s[:-n, :-n]) / n ** 2

    wood = share(trees)
    at = np.argwhere((share(bad) <= most) & (wood >= some[0]) & (wood <= some[1]))
    at = at[(at[:, 0] % max(1, round(step / k)) == 0) & (at[:, 1] % max(1, round(step / k)) == 0)]
    return (at * k).astype(int)


def seam(err: np.ndarray) -> np.ndarray:
    """The cheapest way down through err (rows, columns): its column in every row."""
    cost = err.copy()
    for r in range(1, len(cost)):
        up = cost[r - 1]
        cost[r] += np.minimum(up, np.minimum(np.r_[np.inf, up[:-1]], np.r_[up[1:], np.inf]))
    way = np.empty(len(cost), int)
    way[-1] = cost[-1].argmin()
    for r in range(len(cost) - 2, -1, -1):
        a = max(0, way[r + 1] - 1)
        way[r] = a + cost[r, a:way[r + 1] + 2].argmin()
    return way


def cut(old: np.ndarray, new: np.ndarray, known: np.ndarray, lap: int) -> np.ndarray:
    """How far each pixel shows the new piece (0 to 1): all of it but the bands where the ones laid before go on."""
    size, show = len(new), np.ones(new.shape[:2])
    err = ((old - new) ** 2).sum(2)
    for turn in range(4):                              # left, then the other three sides, each turned to be the left
        e, k = np.rot90(err, turn), np.rot90(known, turn)
        if not k[size // 2, 2]:
            continue
        band = np.where(k[:, :lap], e[:, :lap], 0) + 1e-3
        keep = np.arange(size)[None, :] >= seam(band)[:, None]
        show *= np.rot90(np.where(k, keep, 1.0), -turn)
    return show


def quilt(picture: np.ndarray, at: np.ndarray, own: np.ndarray, seed: int, cell: int, lap: int) -> np.ndarray:
    """SIDE x SIDE pixels of pieces of the picture, one that repeats. own: where each piece really lies, mirrored or not."""
    from scipy.ndimage import uniform_filter
    rng, size, n, apart = np.random.default_rng(seed), cell + lap, SIDE // cell, round(576 / cell)
    picture = picture.astype(np.float32)
    small = picture[: picture.shape[0] // ROUGH * ROUGH, : picture.shape[1] // ROUGH * ROUGH]
    small = small.reshape(small.shape[0] // ROUGH, ROUGH, small.shape[1] // ROUGH, ROUGH, 3).mean((1, 3))
    out, known, used = np.zeros((SIDE, SIDE, 3), np.float32), np.zeros((SIDE, SIDE), bool), []
    for i in range(n):
        for j in range(n):
            rows, cols = np.ix_((i * cell + np.arange(size)) % SIDE, (j * cell + np.arange(size)) % SIDE)
            old, k = out[rows, cols], known[rows, cols]
            some = rng.permutation(len(at))[:2500]
            # nothing twice near itself, nor its mirror image, and nothing three times while another has been there once
            there = own[np.array([q for _, _, q in used], int)]
            like = np.abs(own[some][:, None] - there[None]).max(2) < size * 0.6
            by = np.array([max(abs((i - a + n // 2) % n - n // 2), abs((j - b + n // 2) % n - n // 2)) < apart for a, b, _ in used], bool)
            often = like.sum(1) + 100 * like[:, by].any(1)
            some = some[often == often.min()]
            o, w = old[ROUGH // 2::ROUGH, ROUGH // 2::ROUGH], k[ROUGH // 2::ROUGH, ROUGH // 2::ROUGH]
            m = len(w)
            cost = np.array([(((small[r // ROUGH:r // ROUGH + m, c // ROUGH:c // ROUGH + m] - o) ** 2).sum(2) * w).sum() for r, c in at[some]])
            best = some[rng.choice(np.argsort(cost)[:3])] if w.any() else some[0]
            used.append((i, j, best))
            r, c = at[best]
            new = picture[r:r + size, c:c + size]
            show = uniform_filter(cut(old, new, k, lap), 3)[..., None]
            show = np.where(k[..., None], show, 1.0)
            out[rows, cols] = old * (1 - show) + new * show
            known[rows, cols] = True
    return out


def even(a: np.ndarray) -> np.ndarray:
    """Without the broad light and dark that would show where the picture repeats: half of what lies over 500 m is taken off."""
    from scipy.ndimage import gaussian_filter
    broad = np.stack([gaussian_filter(a[..., c], 330 / RES / 2, mode="wrap") for c in range(3)], 2)
    return a * (1 + 0.5 * (broad.mean((0, 1)) / broad - 1))


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--quality", type=int, default=46)
    args = ap.parse_args(argv)
    out = DATA / json.loads((DATA / "current.json").read_text())["streets_version"] / "fields.avif"
    layers = []
    for seed, (boxes, most, some, cell, lap) in ((7, PLAIN), (11, HILLS)):
        found, size = [], cell + lap
        for n, box in enumerate(boxes):
            picture, there = mosaic(box)
            bad, (h, w) = spoilt(box, picture, there).astype(int), picture.shape[:2]
            if boxes is HILLS[0]:
                bad += HEAVY * white(picture, bad.shape)
            at = places(bad, most, woods(picture, bad.shape), some, size)
            at = at[(at[:, 0] + size < h) & (at[:, 1] + size < w)]
            print(f"{box}: {len(at)} places for a piece", flush=True)
            found.append((picture, at, at + [0, 100_000 * n]))
        if boxes is HILLS[0]:                                                          # few there: every piece in the mirror as well
            found += [(p[:, ::-1], [0, p.shape[1] - size] + at * [1, -1], own) for p, at, own in found]
        # the pictures side by side, as one
        tall, left = max(p.shape[0] for p, _, _ in found), np.cumsum([0] + [p.shape[1] for p, _, _ in found])
        picture = np.concatenate([np.pad(p, ((0, tall - p.shape[0]), (0, 0), (0, 0))) for p, _, _ in found], 1)
        at = np.concatenate([at + [0, x] for (_, at, _), x in zip(found, left, strict=False)])
        layers.append(even(quilt(picture, at, np.concatenate([own for _, _, own in found]), seed, cell, lap)))
    a = np.clip(np.rint(np.concatenate(layers)), 0, 255).astype(np.uint8)
    Image.fromarray(a).save(out, quality=args.quality, speed=3)
    print(f"{out}: {a.shape[1]} x {a.shape[0]}, {out.stat().st_size} bytes, mean colours {[layer.mean((0, 1)).round(1).tolist() for layer in layers]}")


if __name__ == "__main__":
    main()
