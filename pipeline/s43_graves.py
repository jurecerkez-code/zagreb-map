"""Every grave of the city's cemeteries, where the City has it.

    python -m pipeline.s43_graves --fetch     # once: the lawns of the cemeteries into data/raw/groblja, tile by tile
    python -m pipeline.s43_graves

Source: Gradska groblja, the City of Zagreb's public WMS (pipeline/sources.yml gz_groblja). Its layer of the lawns that are
mown is drawn round each grave, so what the lawn leaves out, and is as large as a grave, is one: a rectangle to ten
centimetres. No name, no number and no date is read or kept, and the map shows none.

What is measured and what is not:
- where a grave lies, how wide and how long it is and which way it runs is the City's drawing;
- which end the stone stands at is read from the lawn: rows stand back to back, so the stone is at the end with less grass
  behind it; where both ends are alike a grave does as its neighbours do;
- how light the slab is comes from the City's orthophoto of 2022; under trees it is not seen, and says so;
- how tall the stones are, and what is on them, is typical and web/graves.js's own.

Out: web/data/graves/N.bin.gz, one per cemetery, and web/data/graves.json with where each lies. Little-endian: 'GRV1',
u32 graves, i32 x0, i32 z0 (metres), then a column each: u2 x, u2 z (STEP metres from x0, z0; sorted into squares of BLOCK
metres), u1 width, u1 length (decimetres), u1 the way to the stone (TURN of a circle), u1 how light the slab is (0 to 15;
UNSEEN).
"""
from __future__ import annotations

import argparse
import gzip
import io
import json
import struct
import time
import urllib.parse
import urllib.request
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

import numpy as np
import shapely
from PIL import Image
from scipy.ndimage import find_objects, label
from scipy.spatial import cKDTree

from . import city

RAW, OUT = Path("data/raw/groblja"), Path("web/data/graves")
URL = "https://geoportal.zagreb.hr/Public/GradskaGroblja_Public/MapServer/WMSServer"
PHOTO = "https://geoportal.zagreb.hr/Public/Ortofoto2022_Public/MapServer/WMSServer"
AGENT = "zagreb-map pipeline"
REACH = (449900, 5058800, 476100, 5088400)  # EPSG:3765: every cemetery of the layer
RES, SHOT, CORE, RIM = 0.1, 0.15, 150.0, 12.0   # metres a pixel, of the photograph too; a tile's side; what it is wider all round, for the graves on its edge
LEAST, MOST = 0.5, 60.0                     # square metres: smaller is a gap in the drawing, larger a path
STEP, BLOCK, TURN, UNSEEN = 0.05, 50.0, 256, 255


def ask(layer: str, box, w: int, h: int, url=URL, form="image/png") -> bytes:
    q = {"service": "WMS", "version": "1.1.1", "request": "GetMap", "layers": layer, "styles": "", "srs": "EPSG:3765",
         "bbox": ",".join(f"{v:.2f}" for v in box), "width": w, "height": h, "format": form, "transparent": "true" if form == "image/png" else "false"}
    for wait in (2, 8, 0):
        try:
            with urllib.request.urlopen(urllib.request.Request(f"{url}?{urllib.parse.urlencode(q)}", headers={"User-Agent": AGENT}), timeout=90) as r:
                raw = r.read()
            if raw[:4] == b"\x89PNG" or raw[:2] == b"\xff\xd8":
                return raw
        except OSError:
            if not wait:
                raise
        time.sleep(wait)
    raise SystemExit(f"{layer} {box}: no picture")


def drawn(raw: bytes) -> np.ndarray:
    return np.asarray(Image.open(io.BytesIO(raw)).convert("RGBA"))[..., 3] > 128


def fetch() -> None:
    """The cemeteries' outlines once, then the lawns of each, in tiles; what is there already is not asked again."""
    RAW.mkdir(parents=True, exist_ok=True)
    whole = RAW / "granice.png"
    if not whole.exists():
        whole.write_bytes(ask("Granica_groblja", REACH, (REACH[2] - REACH[0]) // 10, (REACH[3] - REACH[1]) // 10))
    want = [(k, i, j, box) for k, c in enumerate(cemeteries()) for i, j, box in tiles(c)]
    n = round((CORE + 2 * RIM) / RES)

    def one(t):
        k, i, j, (x0, y0, x1, y1) = t
        to = RAW / f"{k}_{i}_{j}.png"
        if not to.exists():
            to.write_bytes(ask("Groblje_travnjak_kosnja", (x0 - RIM, y0 - RIM, x1 + RIM, y1 + RIM), n, n))
        shot = to.with_suffix(".jpg")
        if not shot.exists():
            side = round((CORE + 2 * RIM) / SHOT)
            shot.write_bytes(ask("ZG_CDOF2022", (x0 - RIM, y0 - RIM, x1 + RIM, y1 + RIM), side, side, PHOTO, "image/jpeg"))
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(one, want))
    print(f"{len(want)} tiles, {sum(f.stat().st_size for f in RAW.glob('*.png')) / 1e6:.1f} MB")


def cemeteries() -> list[tuple[int, int, int, int]]:
    """Their boxes in EPSG:3765, the largest first."""
    inside = drawn((RAW / "granice.png").read_bytes())
    parts, _ = label(inside, np.ones((3, 3)))
    boxes = [(REACH[0] + 10 * s[1].start - 10, REACH[3] - 10 * s[0].stop - 10, REACH[0] + 10 * s[1].stop + 10, REACH[3] - 10 * s[0].start + 10)
             for k, s in enumerate(find_objects(parts)) if (parts[s] == k + 1).sum() > 8]
    return sorted(boxes, key=lambda b: ((b[0] - b[2]) * (b[3] - b[1]), b))


def tiles(box):
    x0, y0, x1, y1 = box
    for i in range(int(np.ceil((x1 - x0) / CORE))):
        for j in range(int(np.ceil((y1 - y0) / CORE))):
            yield i, j, (x0 + i * CORE, y0 + j * CORE, x0 + (i + 1) * CORE, y0 + (j + 1) * CORE)


def graves(lawn: np.ndarray, res: float = RES) -> np.ndarray:
    """What a lawn leaves out and is as large as a grave: rows of x, z (metres from the picture's corner), width, length, the
    angle of its length, and the grass past either end."""
    parts, _ = label(~lawn)
    rows = []
    for k, s in enumerate(find_objects(parts)):
        h, w = s[0].stop - s[0].start, s[1].stop - s[1].start
        if h * w * res * res < LEAST or h * w * res * res > 3 * MOST or s[0].start == 0 or s[1].start == 0 or s[0].stop == lawn.shape[0] or s[1].stop == lawn.shape[1]:
            continue
        own = parts[s] == k + 1
        area = own.sum() * res * res
        if not LEAST <= area <= MOST:
            continue
        z, x = np.nonzero(own)
        corners = np.concatenate([np.c_[x + a, z + b] for a in (0, 1) for b in (0, 1)])
        ring = shapely.get_coordinates(shapely.oriented_envelope(shapely.MultiPoint(corners)))[:4]
        e, f = ring[1] - ring[0], ring[2] - ring[1]
        long, short = (e, f) if np.hypot(*e) >= np.hypot(*f) else (f, e)
        size = np.hypot(*long) * res, np.hypot(*short) * res
        if area < 0.6 * size[0] * size[1] or size[1] < 0.4 or size[0] > 12:
            continue                                    # no rectangle: a path's corner
        u, mid = long / np.hypot(*long), ring.mean(0) + (s[1].start, s[0].start)
        out = np.arange(size[0] / 2 / res + 1.5, size[0] / 2 / res + 6 / res)
        grass = []
        for way in (1, -1):
            at = np.rint(mid + way * out[:, None] * u - 0.5).astype(int)
            ok = ((at >= 0) & (at < (lawn.shape[1], lawn.shape[0]))).all(1)
            run = np.zeros(len(at), bool)
            run[ok] = lawn[at[ok, 1], at[ok, 0]]
            grass.append((len(run) if run.all() else int(np.argmin(run))) * res)
        rows.append((mid[0] * res, mid[1] * res, size[1], size[0], np.arctan2(u[1], u[0]), *grass))
    return np.array(rows, float).reshape(-1, 7)


def of_tile(t) -> np.ndarray:
    """The graves whose middle lies in a tile, on the map."""
    k, i, j, (x0, _, _, y1) = t
    g = graves(drawn((RAW / f"{k}_{i}_{j}.png").read_bytes()))
    g = g[(g[:, :2] >= RIM).all(1) & (g[:, :2] < RIM + CORE).all(1)]
    seen = lightness(np.asarray(Image.open(RAW / f"{k}_{i}_{j}.jpg").convert("RGB")).astype(int), g[:, 0], g[:, 1])
    g = np.c_[g, seen]
    g[:, 0] += x0 - RIM - city.ORIGIN[0]
    g[:, 1] += city.ORIGIN[1] - (y1 + RIM)
    return g


def heads(g: np.ndarray) -> np.ndarray:
    """The way from each grave's middle to its stone, radians. Back to back: the end with less grass past it. Where the ends are
    alike, or the grave is as wide as it is long, as its neighbours stand, along whichever of its sides comes nearest."""
    way, less = g[:, 4].copy(), g[:, 5] - g[:, 6]
    way[less > 0] += np.pi
    sure = (np.abs(less) > 0.35) & (g[:, 3] > 1.4 * g[:, 2])
    if not sure.any():
        return way
    _, near = cKDTree(g[sure, :2]).query(g[:, :2], k=min(9, int(sure.sum())))
    near = near.reshape(len(g), -1)
    v = np.exp(1j * way[sure])[near]
    # As many of them agree, or the first alone.
    common = np.where(np.abs(v.mean(1)) > 0.3, v.mean(1), v[:, 0])
    turns = way[~sure, None] + np.arange(4) * np.pi / 2
    square = g[~sure, 3] < 1.4 * g[~sure, 2]
    fit = np.cos(turns - np.angle(common[~sure])[:, None])
    fit[~square, 1::2] = -9
    way[~sure] = turns[np.arange(len(turns)), np.argmax(fit, 1)]
    return way


def lightness(photo: np.ndarray, x, z) -> np.ndarray:
    """How light the slab at each place of a tile's photograph is, 0 to 15, or UNSEEN: under a tree or in its shade."""
    m = np.arange(-2, 3)
    a, b = np.rint(np.asarray(x) / SHOT).astype(int), np.rint(np.asarray(z) / SHOT).astype(int)
    h, w = photo.shape[:2]
    px = photo[np.clip(b[:, None, None] + m[:, None], 0, h - 1), np.clip(a[:, None, None] + m, 0, w - 1)].reshape(len(a), len(m) ** 2, 3)
    red, green, blue = np.median(px, 1).T
    grey = (red + green + blue) / 3
    return np.where((green > np.maximum(red, blue) + 1) | (grey < 46), UNSEEN, np.minimum(15, grey // 16)).astype(int)


def pack(x, z, wide, long, way, light) -> bytes:
    x0, z0 = int(np.floor(x.min())), int(np.floor(z.min()))
    order = np.lexsort((x, np.floor((x - x0) / BLOCK), np.floor((z - z0) / BLOCK)))
    q = [np.rint((v[order] - o) / STEP).astype("<u2") for v, o in ((x, x0), (z, z0))]
    b = [np.clip(np.rint(v[order]), 0, 255).astype("u1") for v in (wide * 10, long * 10, np.mod(np.rint(way / (2 * np.pi) * TURN), TURN), light)]
    return b"GRV1" + struct.pack("<Iii", len(x), x0, z0) + b"".join(c.tobytes() for c in (*q, *b))


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--fetch", action="store_true")
    args = ap.parse_args(argv)
    if args.fetch:
        fetch()
        return
    OUT.mkdir(parents=True, exist_ok=True)
    index = []
    want = [(k, i, j, box) for k, c in enumerate(cemeteries()) for i, j, box in tiles(c)]
    with ProcessPoolExecutor(4) as pool:
        found = list(pool.map(of_tile, want, chunksize=4))
    for k in range(len(cemeteries())):
        g = np.concatenate([v for t, v in zip(want, found, strict=True) if t[0] == k])
        if len(g) < 20:
            continue
        way = heads(g)
        light = g[:, 7]
        raw = gzip.compress(pack(g[:, 0], g[:, 1], g[:, 2], g[:, 3], way, light), 9, mtime=0)
        (OUT / f"{len(index)}.bin.gz").write_bytes(raw)
        index.append([len(g), *(round(v) for v in (g[:, 0].min(), g[:, 1].min(), g[:, 0].max(), g[:, 1].max()))])
        print(f"{len(index) - 1}: {len(g):,} graves at {g[:, 0].mean():.0f}, {g[:, 1].mean():.0f}; {np.median(g[:, 2]):.2f} by {np.median(g[:, 3]):.2f} m; {(light == UNSEEN).mean():.0%} unseen; {len(raw):,} bytes", flush=True)
    Path("web/data/graves.json").write_text(json.dumps({"credit": "Gradska groblja, Grad Zagreb", "of": index}, separators=(",", ":")) + "\n")
    print(f"{sum(i[0] for i in index):,} graves in {len(index)} cemeteries")


if __name__ == "__main__":
    main()
