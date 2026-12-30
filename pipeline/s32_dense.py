"""A city version packed closer, and in the order a visitor sees it: the opening view's tiles first, in packs of their own.

    uv run python -m pipeline.s32_dense --src v20261110-roofs2 --dst v20261231-dense
    uv run python -m pipeline.s32_dense --streets v20261230-around --dst v20261231-first

Nothing of the city changes. The tiles, the attributes and the trees are written as pipeline/dense.py tells them and
unpack to the very bytes they were (main checks each); the ground's mean colours become a WebP. Everything else of
the version is copied as it is, so that a version stays whole in its own folder. The baked models under web/models are
packed in place with --models.
"""
import argparse
import gzip
import json
import math
import shutil
import struct
from pathlib import Path

import numpy as np
from PIL import Image

from . import compact, dense

WEB = Path("web")
# web/app.js HOME and its lens, web/opening.js OPENING: where the map opens and where the camera glides to.
HOME = {"azimuth": 20, "elevation": 32, "span": 1100, "x": 150, "z": -190}
OPENING = {"azimuth": -50, "elevation": 15.5, "span": 440, "x": 100, "z": -145}
FOV, GROUND = 35, (100, 260)                      # degrees; metres above the sea the ground lies between there
PACK = 6_000_000                                  # bytes of tiles, unpacked, in one of the later packs
ATTRS = [(2, 0), (1, 0), (1, 0), (2, 0), (2, 0), (2, 0), (1, 0), (1, 0), (4, 0), (4, 0), (1, 0), (1, 0), (1, 0), (1, 0)]     # web/tile.js readAttrs


def sees(view: dict, aspect: float, tile: dict, size: float, far: float) -> bool:
    """Whether a tile is in the picture of a view on a screen of this aspect (width by height), up to `far` metres away."""
    az, el = math.radians(view["azimuth"]), math.radians(view["elevation"])
    d = view["span"] * 0.9 * min(2.2, max(1, 0.95 / aspect))
    eye = np.array([view["x"] + d * math.cos(el) * math.sin(az), 122 + d * math.sin(el), view["z"] + d * math.cos(el) * math.cos(az)])
    ahead = np.array([view["x"], 122, view["z"]]) - eye
    ahead /= np.linalg.norm(ahead)
    right = np.cross(ahead, (0, 1, 0))
    right /= np.linalg.norm(right)
    up, t = np.cross(right, ahead), math.tan(math.radians(FOV / 2)) * 1.04
    at = np.linspace(0, size, 25)
    x, z, y = np.meshgrid(tile["tx"] * size + at, tile["tz"] * size + at, GROUND)
    p = np.stack([x, y, z], -1).reshape(-1, 3) - eye
    deep = p @ ahead
    return bool(((deep > 5) & (deep < far) & (np.abs(p @ right) < deep * t * aspect) & (np.abs(p @ up) < deep * t)).any())


def ordered(tiles: list[dict], size: float) -> tuple[list[list[dict]], int]:
    """The tiles in packs, and how many packs the opening picture needs."""
    first = [t for t in tiles if any(sees(HOME, a, t, size, 6000) for a in (2.2, 16 / 9, 0.46))]
    then = [t for t in tiles if t not in first and any(sees(OPENING, a, t, size, 5000) for a in (16 / 9, 0.46))]
    first.sort(key=lambda t: -t["n"])
    lanes = [first[i::3] for i in range(3)]                       # three files side by side on the line
    packs, rest = [p for p in lanes if p], then + [t for t in tiles if t not in first and t not in then]
    n = len(packs)
    for t in rest:
        if len(packs) == n or sum(q["bytes"] for q in packs[-1]) + t["bytes"] > PACK:
            packs.append([])
        packs[-1].append(t)
    return packs, n


def opening_file(tiles: list[dict], old: dict, attrs: bytes, roofs: bytes) -> bytes:
    """What the opening view knows of its houses before the city's 5 MB of facts are in: rows of u32 gid, the building's 24
    bytes of attrs.bin and its roof's colour, by gid (web/app.js openingFacts)."""
    gids = np.sort(np.concatenate([np.frombuffer(old[t["pack"]], "<u4", t["n"], t["offset"] + 28) for t in tiles]))
    a = np.frombuffer(attrs, np.uint8).reshape(-1, 24)[gids]
    w, h = np.frombuffer(roofs[:8], "<u4")
    c = np.frombuffer(roofs[8:], np.uint8).reshape(w * h, 4)[gids]
    return dense.table(np.hstack([gids.astype("<u4").view(np.uint8).reshape(-1, 4), a, c]).tobytes(), (4, 1), *ATTRS, (1, 0), (1, 0), (1, 0), (1, 0))


NEAR = (-2500, -3700, 2100, 1700)                 # metres: the opening view's ground, x0, z0, x1, z1


def streets(src: Path, dst: Path) -> None:
    """The streets in two files: those of the opening view, and all the others for when the map stands open."""
    shutil.copytree(src, dst)
    doc = json.loads((src / "streets.json").read_text(encoding="utf-8"))
    ways = compact.read_roads2(doc["roads2"], gzip.decompress((src / "roads2.bin.gz").read_bytes()))
    classes = doc["roads2"]["classes"]
    cls = np.array([classes.index(w["cls"]) for w in ways])
    quarters = np.array([round(w["w"] * 4) for w in ways])
    pts = [np.rint(w["points"][:, [0, 2]].astype(float) * 10).astype(np.int64) for w in ways]
    near = np.array([bool(((p[:, 0] > NEAR[0] * 10) & (p[:, 0] < NEAR[2] * 10) & (p[:, 1] > NEAR[1] * 10) & (p[:, 1] < NEAR[3] * 10)).any()) for p in pts])
    for name, on, bits in (("roads-near.bin.gz", near, np.packbits(near, bitorder="little").tobytes()), ("roads-far.bin.gz", ~near, b"")):
        b = dense.roads(bits, cls[on], quarters[on], [p for p, k in zip(pts, on, strict=True) if k])
        dense.undense(b)
        (dst / name).write_bytes(gzip.compress(b, 9, mtime=0))
        print(f"{name}: {on.sum()} ways, {(dst / name).stat().st_size / 1e6:.2f} MB")
    doc["roads2"]["near"], doc["roads2"]["far"] = "roads-near.bin.gz", "roads-far.bin.gz"
    (dst / "streets.json").write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for name, pack in (("squares.bin.gz", squares), ("lamps.bin.gz", lambda b: dense.table(b, (4, 1), (4, 1)))):
        b = gzip.decompress((src / name).read_bytes())
        e = pack(b)
        if dense.undense(e) != b:
            raise RuntimeError(f"{name} does not come back")
        (dst / name).write_bytes(gzip.compress(e, 9, mtime=0))
        print(f"{name}: {(src / name).stat().st_size / 1e3:.0f} -> {(dst / name).stat().st_size / 1e3:.0f} kB")


def squares(b: bytes) -> bytes:
    """web/carpet.js parseSquares: u32 rings, u32 corners, a kind and a length for each ring, then the corners as steps."""
    rings, corners = struct.unpack_from("<II", b, 4)
    p = dense.Packer(b)
    p.raw(12 + (rings + 3) // 4 * 4)
    p.rows(4, 1, rings, 0)
    p.rows(4, 1, 2 * corners, 2)
    return p.done()


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="s32_dense")
    ap.add_argument("--src")
    ap.add_argument("--dst")
    ap.add_argument("--streets")
    ap.add_argument("--models", action="store_true")
    args = ap.parse_args(argv)
    if args.models:
        for p in sorted((WEB / "models").glob("*.bin.gz")):
            b = gzip.decompress(p.read_bytes())
            if b[:4] == b"TRG1":
                e = dense.meshes(b)
                if dense.undense(e) != b:
                    raise RuntimeError(f"{p} does not come back")
                was = p.stat().st_size
                p.write_bytes(gzip.compress(e, 9, mtime=0))
                print(f"{p.name}: {was / 1e3:.0f} -> {p.stat().st_size / 1e3:.0f} kB")
    if not (args.src or args.streets):
        return 0
    src, dst = WEB / "data" / (args.src or args.streets), WEB / "data" / args.dst
    if dst.exists():
        raise SystemExit(f"{dst} is there already: a published version is never written again")
    if args.streets:
        streets(src, dst)
        return 0
    cfg = json.loads((src / "zagreb.json").read_text(encoding="utf-8"))
    old = {name: gzip.decompress((src / name).read_bytes()) for name in {t["pack"] for t in cfg["tiles"]}}
    packs, opening = ordered(cfg["tiles"], cfg["tileSize"])
    dst.mkdir(parents=True)
    gone = {*old, "attrs.bin.gz", "veg_trees.bin", "ground_rgb.bin.gz", "ground_rgb.bin", "roof_rgb.bin", "zagreb.json"}
    for p in src.iterdir():
        if p.name not in gone:
            (shutil.copytree if p.is_dir() else shutil.copy2)(p, dst / p.name)
    tiles = []
    for k, group in enumerate(packs):
        body = b""
        for t in group:
            b = old[t["pack"]][t["offset"]:t["offset"] + t["length"]]
            e = dense.tile(b)
            if dense.undense(e) != b:
                raise RuntimeError(f"tile {t['file']} does not come back")
            tiles.append({**t, "pack": f"pack{k}.bin.gz", "offset": len(body), "length": len(e)})
            body += e + b"\0" * (-len(e) % 4)
        (dst / f"pack{k}.bin.gz").write_bytes(gzip.compress(body, 9, mtime=0))
    for name, was, e in (("attrs.bin.gz", gzip.decompress((src / "attrs.bin.gz").read_bytes()), lambda b: dense.table(b, *ATTRS)),
                         ("veg_trees.bin.gz", (src / "veg_trees.bin").read_bytes(), lambda b: dense.table(b, (4, 1), (4, 0), (4, 1)))):
        packed = e(was)
        if dense.undense(packed) != was:
            raise RuntimeError(f"{name} does not come back")
        (dst / name).write_bytes(gzip.compress(packed, 9, mtime=0))
    first = opening_file([t for group in packs[:opening] for t in group], old, gzip.decompress((src / "attrs.bin.gz").read_bytes()),
                         gzip.decompress((src / "roof_rgb.bin.gz").read_bytes()))
    (dst / "opening.bin.gz").write_bytes(gzip.compress(first, 9, mtime=0))
    ground = gzip.decompress((src / "ground_rgb.bin.gz").read_bytes())
    w, h = np.frombuffer(ground[:8], "<u4")
    rgba = np.frombuffer(ground[8:], np.uint8).reshape(h, w, 4)
    if rgba[..., 3].min() < 255:
        raise RuntimeError("a node of the ground has no colour: a WebP without alpha cannot say so")
    Image.fromarray(rgba[..., :3]).save(dst / "ground_rgb.webp", quality=90, method=6)
    cfg.update(tiles=tiles, packs=[f"pack{k}.bin.gz" for k in range(len(packs))], revealPacks=opening, version=args.dst,
               treesGz=True, groundWebp=True, opening="opening.bin.gz")
    (dst / "zagreb.json").write_text(json.dumps(cfg, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size = lambda names: sum((dst / n).stat().st_size for n in names) / 1e6      # noqa: E731
    print(f"opening.bin.gz {size(['opening.bin.gz']):.2f} MB; {opening} packs for the opening view: {sum(map(len, packs[:opening]))} tiles, {size(cfg['packs'][:opening]):.2f} MB; all {len(packs)}: {size(cfg['packs']):.2f} MB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
