"""When the houses were built, as far as the City's own maps tell.

The City publishes the outlines of its buildings as they were surveyed in 2012 and in 2018 (its basic topographic map, a
public WMS). The model the map shows is of 2022. A house of 2022 whose ground is empty in 2018 was built after it, one
whose ground is empty in 2012 but not in 2018 between the two: a span of a few years, measured and not guessed.

What the maps leave out is the danger. Of the 5,717 houses of 80 m2 and more that a record dates before 2012, 88 are on
neither map (low wings in a courtyard, most of them), so an empty place on both proves little by itself; empty on the one
and built on the other does (all 12 looked up in the City's photographs of 2012, 2018 and 2022 were new). So:
- 2012 to 2018: every house of SURE m2 and more that is on the second map and not on the first;
- 2018 to 2022: only houses of LARGE m2 and more, each looked at in the photographs of 2018 and 2022 and found to be new
  (pipeline/new_houses.json "new"; what is in the model but in neither photograph, nor among the buildings Overture knows
  today, is "none": a heap, a wood, a pit, the balloon that covers a tennis court in winter).
A house a record dates keeps its record. KNOWN are the years of some well-known houses that no register of ours holds,
each with where it is written.

    uv run python -m pipeline.s40_years --fetch        # the two maps, a picture a tile of 1200 m (data/raw/topo)
"""
from __future__ import annotations

import argparse
import io
import json
import time
import urllib.parse
import urllib.request
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from . import codes, tiles_decode

DATA = Path("web/data")
RAW = Path("data/raw/topo")
ORIGIN = (459370.1, 5074937.5)
CITY = "v20261231-dense"
SERVER = "https://geoportal.zagreb.hr/Public/{}_Public/MapServer/WMSServer?"
MAPS = {2012: ("TopoOsnovna", "Objekti"), 2018: ("TopoOsnovna2018", "Objekti_2018")}
SIDE, PX = 1200, 1600                 # metres and pixels of a tile: 0.75 m to the pixel
SURE, LARGE = 70.0, 150.0             # m2
EMPTY, BUILT = 0.1, 0.6               # the share of a house's ground the map has built on: less is empty, more is built
LOOKED = Path(__file__).with_name("new_houses.json")
WIKI = "https://en.wikipedia.org/wiki/"
# gid: (first year, last year, where it says so)
KNOWN = {
    298334: (2009, 2009, WIKI + "Museum_of_Contemporary_Art,_Zagreb"),
    298673: (1995, 1995, WIKI + "National_and_University_Library_in_Zagreb"),
    90573: (1963, 1964, WIKI + "Presidential_Palace,_Zagreb"),
    84245: (1993, 1993, WIKI + "Presidential_Palace,_Zagreb"),
    90380: (1903, 1904, WIKI + "General_Post_Office,_Zagreb"),
    52661: (1975, 1975, WIKI + "The_Westin_Zagreb"),
    180500: (1973, 1976, "https://secondary.oiv.hr/en/about-us/social-responsibility/oiv-tower-sljeme/"),
    180463: (1937, 1937, "https://cvent.com/venues/zagreb/hotel/hotel-tomislavov-dom/venue-d78cef35-6dae-44f6-a6ba-93af0f7c082a"),
    298665: (1983, 1983, "https://www.d-a-z.hr/files/file/Novosti/_2017/DAZ-vodic-eng-2017_web.pdf"),          # HRT
    **dict.fromkeys((283420, 283421), (1987, 1987, WIKI + "Cibona_Tower")),
    **dict.fromkeys((295552, 295553, 295554), (1968, 1968, WIKI + "List_of_tallest_buildings_in_Croatia")),    # Richter's Rockets
    **dict.fromkeys(range(298410, 298416), (2008, 2008, WIKI + "Arena_Zagreb")),
    **dict.fromkeys((298400, 298401, 298402), (2010, 2010, "https://total-croatia-news.com/destinations/destination-zagreb/zagreb-info/shopping-centres/")),
    **dict.fromkeys((125811, 125812, 125814, 125817, 298359, 298379), (2007, 2007, "https://www.gtcgroup.com/avenue-mall-in-zagreb-starts-its-activity")),
    **dict.fromkeys(range(290702, 290711), (1987, 1987, WIKI + "Zagreb_Bus_Station")),
}


def ask(year: int, tx: int, tz: int) -> np.ndarray:
    """Where there were buildings on a tile."""
    service, layer = MAPS[year]
    x, y = ORIGIN[0] + tx * SIDE, ORIGIN[1] - tz * SIDE
    q = {"service": "WMS", "request": "GetMap", "version": "1.3.0", "layers": layer, "styles": "", "crs": "EPSG:3765",
         "bbox": f"{x},{y - SIDE},{x + SIDE},{y}", "width": PX, "height": PX, "format": "image/png", "transparent": "TRUE"}
    for wait in (2, 6, 15, 40, None):
        try:
            with urllib.request.urlopen(SERVER.format(service) + urllib.parse.urlencode(q), timeout=90) as r:
                return np.asarray(Image.open(io.BytesIO(r.read())).convert("RGBA"))[..., 3] > 100
        except OSError:
            if wait is None:
                raise
            time.sleep(wait)
    raise AssertionError


def fetch() -> None:
    tiles = [(t["tx"], t["tz"]) for t in json.loads((DATA / CITY / "zagreb.json").read_text(encoding="utf-8"))["tiles"]]
    todo = [(year, *t) for year in MAPS for t in tiles if not (RAW / f"{year}_{t[0]}_{t[1]}.png").exists()]
    RAW.mkdir(parents=True, exist_ok=True)

    def one(job: tuple[int, int, int]) -> None:
        there = ask(*job)
        Image.fromarray(there).save(RAW / "{}_{}_{}.png".format(*job), optimize=True)

    with ThreadPoolExecutor(3) as pool:
        for k, _ in enumerate(pool.map(one, todo)):
            if k % 50 == 49:
                print(f"{k + 1} of {len(todo)}", flush=True)
    print(f"{len(todo)} pictures")


def built(job: tuple[tuple[int, int], bytes]) -> np.ndarray:
    """A tile's houses, each with its ground in m2 and how much of it either map has built on: rows of gid, m2, 2012, 2018."""
    (tx, tz), raw = job
    t = tiles_decode.parse(raw)
    n, k = t["nB"], PX / SIDE
    whose = Image.new("I", (PX, PX), 0)
    draw = ImageDraw.Draw(whose)
    for b in range(n):
        for ring, hole in tiles_decode.rings(t, b):
            if len(ring) > 2:
                draw.polygon([((x - tx * SIDE) * k, (z - tz * SIDE) * k) for x, z in ring], fill=0 if hole else b + 1)
    whose = np.asarray(whose).ravel()
    ground = np.bincount(whose, minlength=n + 1)[1:]
    out = [t["gid"].astype(float), ground / k**2]
    for year in MAPS:
        there = np.asarray(Image.open(RAW / f"{year}_{tx}_{tz}.png").convert("L")).ravel() > 0
        out.append(np.bincount(whose, weights=there, minlength=n + 1)[1:] / np.maximum(ground, 1))
    return np.stack(out, 1)


def shares(houses: int) -> np.ndarray:
    """For every house by its number: m2, and the share of it on the map of 2012 and on that of 2018."""
    from .s39_roofs import tiles
    out = np.zeros((houses, 3))
    with ProcessPoolExecutor(3) as pool:
        for rows in pool.map(built, [(key, b) for key, _, b in tiles(CITY)], chunksize=8):
            out[rows[:, 0].astype(int)] = rows[:, 1:]
    return out


def spans(share: np.ndarray, dated: np.ndarray) -> dict[int, tuple[int, int, int]]:
    """gid: (first year, last year, source) for the houses these maps and KNOWN date. `dated`: those a record dates."""
    looked = json.loads(LOOKED.read_text(encoding="utf-8"))
    large, was, is_ = share.T
    out = {int(g): (2012, 2018, codes.SRC_ZG_TOPO) for g in np.flatnonzero(~dated & (large >= SURE) & (was < EMPTY) & (is_ > BUILT))}
    out |= {g: (2018, 2022, codes.SRC_ZG_TOPO) for g in looked["new"] if not dated[g]}
    return out | {g: (a, b, codes.SRC_CURATED) for g, (a, b, _) in KNOWN.items()}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="s40_years")
    ap.add_argument("--fetch", action="store_true")
    args = ap.parse_args(argv)
    if args.fetch:
        fetch()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
