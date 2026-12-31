"""Zagreb: the City's orthophoto, made true, cut into the tiles the map lays under and over its houses (issue #36).

    uv run python -m pipeline.run s18_zagreb_ortho_tiles
    uv run python -m pipeline.run s18_zagreb_ortho_tiles -- --only 0,0 --out /tmp/ortho      # one square kilometre

Source: Ortofoto 2022, the City of Zagreb's public WMS (layer ZG_CDOF2022, EPSG:3765), used and passed on in tiles with
the City's permission (pipeline/sources.yml). What is fetched is kept under data/raw/ortho2022, so a second run asks
the City's server for nothing.

Four pictures, each wider and coarser than the last:
  the centre   5 x 4 km at 25 cm, every roof put back over its house and the shadows lifted (pipeline/true_ortho.py)
  the trams    19 x 13 km at 1 m, and at 50 cm where a line runs or a landmark stands, the roofs put back too
  the towns    Sesvete, Podsused, Markuševac, Lučko and wherever else houses stand, at 1 m, the big ones at 50 cm, as the
               camera took them (--towns: only these anew)
  the city     all of it at 4 m

Output: web/data/ortho/index.json and <level>/<tx>_<tz>.avif, 512 px each; tile (0, 0) has its north-west corner at the
map's origin. web/ortho-clipmap.js reads them. Some 130 MB, in git beside the map
(git add -f: web/data is ignored); scripts/ortho_on.py names them in data/current.json.
"""
import argparse
import json
import time
import urllib.request
from concurrent.futures import ProcessPoolExecutor
from multiprocessing import get_context
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

from . import city, dense, flights, true_ortho as true

RAW = Path("data") / "raw" / "ortho2022"
WEB = Path("web") / "data"
WMS = ("https://geoportal.zagreb.hr/Public/Ortofoto2022_Public/MapServer/WMSServer?service=WMS&version=1.1.1"
       "&request=GetMap&layers=ZG_CDOF2022&srs=EPSG:3765&width={px}&height={px}&format=image/jpeg&styles=&bbox={box}")
PAUSE = 0.4                                # seconds between two requests: it is the City's server
TILE = 512
CENTRE, TRAMS, CITY = (-2, -2, 3, 2), (-9, -6, 10, 7), (-4, -5, 5, 6)      # blocks x0, z0, x1, z1: of 1024, 1024 and 4096 m
# Single blocks that people come close to beyond the centre, as sharp as it: Maksimir with its stadium and zoo, the campus and
# the driving ground at Borongaj, the Arena, Mladost on the Sava. And, half as sharp, the airport with the driving ground beside
# it, as the camera took it: the tiles of the towns round the city stand in no roof model.
PLACES = [(3, -1), (3, -2), (5, 0), (-3, 4), (-4, 3)]
AIRPORT, ROUND = (5, 6, 8, 10), (3, 7, 10, 12)                              # its blocks, and the country round it at 1 m
# Half as sharp as the centre: every block a tram runs through, by rows from north to south, and the landmarks away from the rails.
SHARP = [(x, z) for z, xs in {-6: (-1, 0), -5: (-1,), -4: (-1,), -3: (-1, 0, 5), -2: (3, 4, 5, 6), -1: (-4, -3, 3, 4), 0: (-9, -3, 3, 4),
                              1: (-8, -7, -5, -4, -3, 3, 5), 2: (-7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 4), 3: (-5, -4, -2, -1, 0, 1),
                              4: (-3, -2, -1, 0, 1, 2), 5: (2,), 6: (5, 6, 7)}.items() for x in xs]          # the last: the airport's north
# The cable car to Sljeme and the summit: 1 m over it all, and as sharp as beside the rails where it runs, with the pistes.
SLJEME = (-4, -11, 2, -6)
UP = [(x, z) for z, xs in {-7: (-1, 0), -8: (-2, -1), -9: (-3, -2, -1), -10: (-4, -3, -2), -11: (-3,)}.items() for x in xs]
# Everywhere else that people live: a block with this many houses at 1 m, with this many as sharp as beside the rails.
LIVED_IN, TOWN = 30, 450
LEVELS = {"q": (0.25, 50), "h": (0.5, 46), "1": (1, 38), "4": (4, 40), "s": (16, 44)}     # name: metres a pixel, AVIF quality


def blocks(area):
    x0, z0, x1, z1 = area
    return [(x, z) for z in range(z0, z1) for x in range(x0, x1)]


def towns(version: Path, have: set) -> dict[tuple[int, int], int]:
    """The blocks beyond `have` where houses stand, and the holes between them: how many pixels a side each is asked for."""
    a = np.frombuffer(dense.read(version / "attrs.bin.gz"), np.dtype({"names": ["x", "z"], "formats": ["<f4", "<f4"], "offsets": [12, 16], "itemsize": 24}))
    at, n = np.unique(np.floor(np.c_[a["x"], a["z"]] / 1024).astype(int), axis=0, return_counts=True)
    out = {(int(x), int(z)): 2048 if k >= TOWN else 1024 for (x, z), k in zip(at, n, strict=True) if k >= LIVED_IN and (x, z) not in have}
    full = have | set(out)
    for x, z in {(x + i, z + j) for x, z in out for i in (-1, 0, 1) for j in (-1, 0, 1)} - full:
        if sum((x + i, z + j) in full for i in (-1, 0, 1) for j in (-1, 0, 1)) >= 6:
            out[x, z] = 1024
    return out


def source(bx: int, bz: int, metres: int, px: int) -> Path:
    """A square of the photograph, from the disk or else from the City."""
    e, n = city.ORIGIN[0] + bx * metres, city.ORIGIN[1] - bz * metres
    return fetched(RAW / f"{metres}_{px}_{bx}_{bz}.jpg", WMS.format(px=px, box=f"{e:.2f},{n - metres:.2f},{e + metres:.2f},{n:.2f}"))


def fetched(p: Path, url: str) -> Path:
    if p.exists():
        return p
    for wait in (3, 6, 12, 0):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "zagreb-map pipeline"}), timeout=120) as r:
                body = r.read()
            if body[:2] != b"\xff\xd8":
                raise OSError(f"not a JPEG: {body[:80]!r}")
            break
        except OSError:
            if not wait:
                raise
            time.sleep(wait)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(body)
    time.sleep(PAUSE)
    return p


def photo(bx: int, bz: int) -> np.ndarray:
    """A block with its margin, from the squares round it that are there."""
    k, m = round(1024 / true.RES), true.MARGIN
    out = np.zeros((true.SIDE, true.SIDE, 3), np.uint8)
    for dz in (-1, 0, 1):
        for dx in (-1, 0, 1):
            p = next((q for n in (k, 4096) if (q := RAW / f"1024_{n}_{bx + dx}_{bz + dz}.jpg").exists()), None)
            if p is None:
                continue
            a = Image.open(p).convert("RGB")
            a = np.asarray(a if a.width == k else a.resize((k, k), Image.Resampling.BOX))
            x, z = dx * k + m, dz * k + m
            x0, z0, x1, z1 = max(0, x), max(0, z), min(true.SIDE, x + k), min(true.SIDE, z + k)
            out[z0:z1, x0:x1] = a[z0 - z:z1 - z, x0 - x:x1 - x]
    return out


def shrunk(a: np.ndarray, k: int) -> np.ndarray:
    n = a.shape[0] // k
    return a.reshape(n, k, n, k, 3).mean((1, 3))


def cut(a: np.ndarray, level: str, bx: int, bz: int, out: Path) -> list[tuple]:
    """A block's picture (linear light) into its tiles."""
    n, done = a.shape[0] // TILE, []
    (out / level).mkdir(parents=True, exist_ok=True)
    for z in range(n):
        for x in range(n):
            p = out / level / f"{bx * n + x}_{bz * n + z}.avif"
            Image.fromarray(true.srgb(a[z * TILE:(z + 1) * TILE, x * TILE:(x + 1) * TILE])).save(p, quality=LEVELS[level][1], speed=6)
            done.append((level, bx * n + x, bz * n + z, p.stat().st_size))
    return done


def centre(job) -> list[tuple]:
    bx, bz, version, out = job
    high, gid = true.roofs(version, bx, bz)
    pic = photo(bx, bz)
    whose = true.cameras(true.edges(pic, high, gid), bx, bz)
    a = true.rectify(pic, high, gid, whose, bx, bz)
    np.save(RAW / f"true_{bx}_{bz}.npy", shrunk(a, 16))
    return cut(a, "q", bx, bz, out) + cut(shrunk(a, 2), "h", bx, bz, out) + cut(shrunk(a, 4), "1", bx, bz, out)


def trams(job) -> list[tuple]:
    bx, bz, version, out = job
    true.at(0.5)
    high, gid = true.roofs(version, bx, bz)
    pic = photo(bx, bz)
    a = true.rectify(pic, high, gid, true.cameras(true.edges(pic, high, gid), bx, bz), bx, bz)
    np.save(RAW / f"true_{bx}_{bz}.npy", shrunk(a, 8))
    return cut(shrunk(a, 2), "1", bx, bz, out) + (cut(a, "h", bx, bz, out) if (bx, bz) in SHARP else [])


def round_(job) -> list[tuple]:
    bx, bz, _, out = job
    return cut(true.tone(true.linear(np.asarray(Image.open(source(bx, bz, 1024, 1024)).convert("RGB")))), "1", bx, bz, out)


def airport(job) -> list[tuple]:
    bx, bz, _, out = job
    a = true.tone(true.linear(np.asarray(Image.open(source(bx, bz, 1024, 2048)).convert("RGB"))))
    return cut(a, "h", bx, bz, out)


def hills(bx: int, bz: int, metres: int, px: int) -> np.ndarray:
    """A square of the photograph with its flights evened out. Past the City's border it is blank: the nearest colour goes on there."""
    a = np.asarray(Image.open(source(bx, bz, metres, px)).convert("RGB"))
    blank = ndimage.binary_opening(a.min(2) > 249, iterations=4)
    blank = ndimage.binary_dilation(blank, iterations=8) if blank.any() else blank
    if blank.any() and not blank.all():
        near = ndimage.distance_transform_edt(blank, return_distances=False, return_indices=True)
        soft = np.stack([ndimage.uniform_filter(a[..., c][tuple(near)].astype(np.float32), 41) for c in range(3)], -1)
        a = np.where(blank[..., None], soft, a).astype(np.uint8)
    return flights.evened(true.linear(a), bx * metres, bz * metres, metres)


def hill(job) -> list[tuple]:
    bx, bz, _, out = job
    return camera(bx, bz, 2048 if (bx, bz) in UP else 1024, out)


def town(job) -> list[tuple]:
    bx, bz, n, out = job
    return camera(bx, bz, n, out)


def camera(bx: int, bz: int, n: int, out: Path) -> list[tuple]:
    """A block as the camera took it, its haze and its flight evened out."""
    a = hills(bx, bz, 1024, n)
    return cut(shrunk(a, n // 1024), "1", bx, bz, out) + (cut(a, "h", bx, bz, out) if n == 2048 else [])


def whole(job) -> list[tuple]:
    bx, bz, _, out = job
    a = hills(bx, bz, 4096, 1024)
    for z in range(4):
        for x in range(4):
            p = RAW / f"true_{bx * 4 + x}_{bz * 4 + z}.npy"
            if p.exists():
                a[z * 256:(z + 1) * 256, x * 256:(x + 1) * 256] = np.load(p)
    return cut(a, "4", bx, bz, out)


def far(job) -> list[tuple]:
    """A tile of the whole country round, 8 km wide, from the 4 m tiles. Where they end the nearest colour goes on."""
    tx, tz, _, out = job
    n = TILE // 4
    a, have = np.zeros((TILE, TILE, 3), np.float32), np.zeros((TILE, TILE), bool)
    for z in range(4):
        for x in range(4):
            p = out / "4" / f"{tx * 4 + x}_{tz * 4 + z}.avif"
            if p.exists():
                at = np.s_[z * n:(z + 1) * n, x * n:(x + 1) * n]
                a[at], have[at] = shrunk(true.linear(np.asarray(Image.open(p).convert("RGB"))), 4), True
    if not have.any():
        return []
    a = a[tuple(ndimage.distance_transform_edt(~have, return_distances=False, return_indices=True))]
    (out / "s").mkdir(parents=True, exist_ok=True)
    p = out / "s" / f"{tx}_{tz}.avif"
    Image.fromarray(true.srgb(a)).save(p, quality=LEVELS["s"][1], speed=6)
    return [("s", tx, tz, p.stat().st_size)]


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="s18_zagreb_ortho_tiles")
    ap.add_argument("--out", type=Path, default=WEB / "ortho")
    ap.add_argument("--only", help="bx,bz: one block of the centre, to look at")
    ap.add_argument("--more", action="store_true", help="the 5 x 4 km of the centre are cut already: all but them")
    ap.add_argument("--hills", action="store_true", help="only what lies on Medvednica anew: the summit, the cable car and the 4 m tiles")
    ap.add_argument("--towns", action="store_true", help="only the towns and villages round the city anew")
    args = ap.parse_args(argv)
    version = WEB / json.loads((WEB / "current.json").read_text())["version"]
    lived = {} if args.only else towns(version, set(blocks(TRAMS) + blocks(ROUND) + blocks(SLJEME) + UP))
    if args.towns:
        return only_towns(args.out, lived)
    core = [tuple(int(v) for v in args.only.split(","))] if args.only else blocks(CENTRE) + PLACES
    core = [] if args.hills else PLACES if args.more else core
    wide = [] if args.only or args.hills else [b for b in blocks(TRAMS) if b not in blocks(CENTRE) + PLACES]
    beyond = [] if args.hills else [b for b in blocks(ROUND) if b not in blocks(TRAMS)]
    city_ = [] if args.only else blocks(CITY)
    # work, its squares, their metres and pixels, and how many at once: a block of the centre takes some 4 GB while it is
    # worked on, and a process that ends gives all of it back
    jobs = [(centre, core, 1024, 4096, 2), (trams, wide, 1024, 2048, 4), (whole, city_, 4096, 1024, 4)]
    if not args.only:
        jobs += [(airport, [] if args.hills else [b for b in blocks(AIRPORT) if b not in blocks(TRAMS)], 1024, 2048, 3), (round_, beyond, 1024, 1024, 4)]
        jobs += [(hill, [b for b in blocks(SLJEME) if b not in UP], 1024, 1024, 4), (hill, UP, 1024, 2048, 3)]
    for b, px in lived.items():
        source(*b, 1024, px)
    for _, squares, metres, px, _ in jobs:
        for b in squares:
            source(*b, metres, px)
    done = []
    if args.hills:                                          # all the rest is as it was
        done = [(v["dir"], x, z, (args.out / v["dir"] / f"{x}_{z}.avif").stat().st_size)
                for v in json.loads((WEB / "ortho" / "index.json").read_text())["levels"] for x, z in v["tiles"]]
    if args.more:
        have = [(name, round(1024 / res / TILE)) for name, (res, _) in LEVELS.items() if res <= 1]
        done = [(d, bx * n + x, bz * n + z, (args.out / d / f"{bx * n + x}_{bz * n + z}.avif").stat().st_size)
                for d, n in have for bx, bz in blocks(CENTRE) for z in range(n) for x in range(n)]
    for work, squares, _, _, hands in jobs:
        with ProcessPoolExecutor(hands, mp_context=get_context("spawn"), max_tasks_per_child=1 if work is centre else None) as ex:
            for tiles in ex.map(work, [(*b, version, args.out) for b in squares]):
                done += tiles
        print(f"{work.__name__}: {len(squares)} blocks, {sum(t[3] for t in done) / 1e6:.1f} MB so far", flush=True)
    done += in_towns(args.out, lived)
    if not args.only:
        x0, z0, x1, z1 = (v // 2 for v in CITY)
        done += [t for z in range(z0, z1 + 1) for x in range(x0, x1 + 1) for t in far((x, z, version, args.out))]
    index(args.out, done)
    return 0


def in_towns(out: Path, lived: dict) -> list[tuple]:
    done = []
    with ProcessPoolExecutor(3, mp_context=get_context("spawn")) as ex:
        for tiles in ex.map(town, [(*b, px, out) for b, px in lived.items()]):
            done += tiles
    print(f"town: {len(lived)} blocks, {sum(t[3] for t in done) / 1e6:.1f} MB", flush=True)
    return done


def only_towns(out: Path, lived: dict) -> int:
    """All the rest is as it was."""
    for b, px in lived.items():
        source(*b, 1024, px)
    old = [(v["dir"], x, z, (out / v["dir"] / f"{x}_{z}.avif").stat().st_size)
           for v in json.loads((out / "index.json").read_text())["levels"] for x, z in v["tiles"]]
    index(out, old + in_towns(out, lived))
    return 0


def index(out: Path, done: list[tuple]) -> None:
    done = list({t[:3]: t for t in done}.values())
    x0, z0, x1, z1 = (v * 1024 for v in TRAMS)
    doc = {"format": "zagreb-ortho-tiles", "tilePx": TILE, "ext": "avif", "true": [x0, z0, x1, z1],
             "credit": "Ortofoto 2022, Grad Zagreb", "origin": list(city.ORIGIN), "crs": city.CRS,
             "levels": [{"dir": name, "res": res, "bytes": sum(t[3] for t in done if t[0] == name),
                         "tiles": sorted([t[1], t[2]] for t in done if t[0] == name)} for name, (res, _) in LEVELS.items()]}
    (out / "index.json").write_text(json.dumps(doc, separators=(",", ":")))


if __name__ == "__main__":
    raise SystemExit(main())
