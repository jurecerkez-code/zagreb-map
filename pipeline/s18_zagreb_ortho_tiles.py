"""Zagreb: the City's orthophoto, made true, cut into the tiles the map lays under and over its houses (issue #36).

    uv run python -m pipeline.run s18_zagreb_ortho_tiles
    uv run python -m pipeline.run s18_zagreb_ortho_tiles -- --only 0,0 --out /tmp/ortho      # one square kilometre

Source: Ortofoto 2022, the City of Zagreb's public WMS (layer ZG_CDOF2022, EPSG:3765), used and passed on in tiles with
the City's permission (pipeline/sources.yml). What is fetched is kept under data/raw/ortho2022, so a second run asks
the City's server for nothing.

Three pictures, each wider and coarser than the last:
  the centre   5 x 4 km at 25 cm, every roof put back over its house and the shadows lifted (pipeline/true_ortho.py)
  the trams    19 x 13 km at 1 m, as photographed, in the same tones
  the city     all of it at 4 m

Output: web/data/ortho/index.json and <level>/<tx>_<tz>.avif, 512 px each; tile (0, 0) has its north-west corner at the
map's origin. web/ortho-clipmap.js reads them. Some 60 MB, so they are not in git: a release holds them, and
scripts/fetch_ortho.py brings them in when the site is deployed.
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

from . import city, true_ortho as true

RAW = Path("data") / "raw" / "ortho2022"
WEB = Path("web") / "data"
WMS = ("https://geoportal.zagreb.hr/Public/Ortofoto2022_Public/MapServer/WMSServer?service=WMS&version=1.1.1"
       "&request=GetMap&layers=ZG_CDOF2022&srs=EPSG:3765&width={px}&height={px}&format=image/jpeg&styles=&bbox={box}")
PAUSE = 0.4                                # seconds between two requests: it is the City's server
TILE = 512
CENTRE, TRAMS, CITY = (-2, -2, 3, 2), (-9, -6, 10, 7), (-4, -5, 5, 6)      # blocks x0, z0, x1, z1: of 1024, 1024 and 4096 m
LEVELS = {"q": (0.25, 50), "h": (0.5, 46), "1": (1, 38), "4": (4, 40)}     # name: metres a pixel, AVIF quality


def blocks(area):
    x0, z0, x1, z1 = area
    return [(x, z) for z in range(z0, z1) for x in range(x0, x1)]


def source(bx: int, bz: int, metres: int, px: int) -> Path:
    """A square of the photograph, from the disk or else from the City."""
    p = RAW / f"{metres}_{px}_{bx}_{bz}.jpg"
    if p.exists():
        return p
    e, n = city.ORIGIN[0] + bx * metres, city.ORIGIN[1] - bz * metres
    url = WMS.format(px=px, box=f"{e:.2f},{n - metres:.2f},{e + metres:.2f},{n:.2f}")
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
    """A block of the centre with its margin, from the squares round it that are there."""
    k, m = 4096, true.MARGIN
    out = np.zeros((true.SIDE, true.SIDE, 3), np.uint8)
    for dz in (-1, 0, 1):
        for dx in (-1, 0, 1):
            p = RAW / f"1024_{k}_{bx + dx}_{bz + dz}.jpg"
            if not p.exists():
                continue
            a = np.asarray(Image.open(p).convert("RGB"))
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
    bx, bz, _, out = job
    return cut(true.tone(true.linear(np.asarray(Image.open(source(bx, bz, 1024, 1024)).convert("RGB")))), "1", bx, bz, out)


def whole(job) -> list[tuple]:
    bx, bz, _, out = job
    a = true.tone(true.linear(np.asarray(Image.open(source(bx, bz, 4096, 1024)).convert("RGB"))))
    for z in range(4):
        for x in range(4):
            p = RAW / f"true_{bx * 4 + x}_{bz * 4 + z}.npy"
            if p.exists():
                a[z * 256:(z + 1) * 256, x * 256:(x + 1) * 256] = np.load(p)
    return cut(a, "4", bx, bz, out)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="s18_zagreb_ortho_tiles")
    ap.add_argument("--out", type=Path, default=WEB / "ortho")
    ap.add_argument("--only", help="bx,bz: one block of the centre, to look at")
    args = ap.parse_args(argv)
    version = WEB / json.loads((WEB / "current.json").read_text())["version"]
    core = [tuple(int(v) for v in args.only.split(","))] if args.only else blocks(CENTRE)
    wide = [] if args.only else [b for b in blocks(TRAMS) if b not in core]
    city_ = [] if args.only else blocks(CITY)
    for squares, metres, px in ((core, 1024, 4096), (wide, 1024, 1024), (city_, 4096, 1024)):
        for b in squares:
            source(*b, metres, px)
    done = []
    # a block of the centre takes some 4 GB while it is worked on, and a process that ends gives all of it back
    for work, squares, hands in ((centre, core, 2), (trams, wide, 4), (whole, city_, 4)):
        with ProcessPoolExecutor(hands, mp_context=get_context("spawn"), max_tasks_per_child=1 if work is centre else None) as ex:
            for tiles in ex.map(work, [(*b, version, args.out) for b in squares]):
                done += tiles
        print(f"{work.__name__}: {len(squares)} blocks, {sum(t[3] for t in done) / 1e6:.1f} MB so far", flush=True)
    x0, z0, x1, z1 = (v * 1024 for v in CENTRE)
    index = {"format": "zagreb-ortho-tiles", "tilePx": TILE, "ext": "avif", "true": [x0, z0, x1, z1],
             "credit": "Ortofoto 2022, Grad Zagreb", "origin": list(city.ORIGIN), "crs": city.CRS,
             "levels": [{"dir": name, "res": res, "bytes": sum(t[3] for t in done if t[0] == name),
                         "tiles": sorted([t[1], t[2]] for t in done if t[0] == name)} for name, (res, _) in LEVELS.items()]}
    (args.out / "index.json").write_text(json.dumps(index, separators=(",", ":")))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
