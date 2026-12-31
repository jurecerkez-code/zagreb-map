"""The city's version with the outer houses' own roofs and heights (s39_roofs) and the years of s40_years, and the streets'
version that goes with it.

    python -m pipeline.s42_town --city v20261231-town --streets v20261231-grown

Takes the published city and streets (s39_roofs.REAL, STREETS) and writes each again under its new name, for a published
version is never touched:
- every tile past the centre with its houses as high as the City's model has them and with their roofs;
- the years s40_years found, in the tiles, in attrs.bin, in the opening view's own list and in zagreb.json's counts; a year a
  record gave before stays, but for the buildings of s40_years.KNOWN;
- the buildings of the model that nobody ever built (s40_years LOOKED, "none") join the streets' `gone`;
- what a register's note said of the wrong house: the President's palace had the card of the villa beside it (CARDS).
Then data/current.json names both, and `python -m pipeline.s36_growth` makes the film's order for them.
"""
from __future__ import annotations

import argparse
import gzip
import json
import shutil
import struct

import numpy as np

from . import codes, dense, s39_roofs
from .s03_tiles import FLAG_NAMES, LATEST_YEAR, SRC_NAMES, attribution, stable_hash
from .s32_dense import ATTRS, opening_file
from .s36_growth import ROW
from .s39_roofs import DATA, REAL
from .s40_years import LOOKED, shares, spans
from .sources import load_sources

STREETS = "v20261231-hills"
CREDITED = ("gz_zelenilo", "gz_topo", "landsat")      # the sources that are new since the version before
DATED = (codes.EXACT, codes.RANGE, codes.LONG, codes.BOUND)
# A card's own words put right. The Presidential Palace is Vila Zagorje, by Vjenceslav Richter and Kazimir Ostrogović
# (https://en.wikipedia.org/wiki/Presidential_Palace,_Zagreb); Vila Prekrižje, by Ivan Zemljak, is another house of the street.
CARDS = {90573: {"name": "Ured predsjednika Republike Hrvatske", "architects": ["Vjenceslav Richter", "Kazimir Ostrogović"], "raa": None, "prot": None},
         84245: {"name": "Ured predsjednika Republike Hrvatske, dogradnja", "architects": None, "raa": None, "prot": None}}


def period_of(year: int, periods: list[dict]) -> int:
    return next(i for i, p in enumerate(periods) if p["from"] <= year <= p["to"])


FAMILY = (300.0, 3)      # m2 and floors: a house no larger is taken for a family's, and its card gives no way to look in from the street


def dated(facts: np.ndarray, found: dict[int, tuple[int, int, int]], large: np.ndarray, periods: list[dict]) -> np.ndarray:
    """attrs.bin's rows with the years found."""
    a = facts.copy()
    for g, (first, last, source) in found.items():
        r = a[g]
        r["year"], r["yf"], r["yt"] = last, first, last
        r["priv"] = source == codes.SRC_ZG_TOPO and large[g] < FAMILY[0] and r["floors"] <= FAMILY[1]
        r["yflag"], r["ysrc"], r["period"] = codes.EXACT if first == last else codes.RANGE, source, period_of(last, periods)
    return a


def told(raw: bytes, a: np.ndarray) -> bytes:
    """A tile's years, how each is known, and its period, as attrs.bin has them."""
    n = struct.unpack_from("<I", raw, 4)[0]
    b, at = bytearray(raw), 28
    r = a[np.frombuffer(raw, "<u4", n, at)]
    at += 4 * n
    for column in (r["year"].astype("<i2"), r["yflag"].astype("u1"), r["period"].astype("u1")):
        b[at:at + column.nbytes] = column.tobytes()
        at += -(-column.nbytes // 4) * 4
    return bytes(b)


def counts(cfg: dict, a: np.ndarray) -> dict:
    """zagreb.json's numbers of the years, as s03_tiles.make_config counts them: a private house somewhere in its decade, one
    the maps bracket somewhere between the two."""
    hist: dict[str, list[int]] = {}
    for g in np.flatnonzero((a["year"] > 0) & np.isin(a["yflag"], DATED)):
        y = int(a["year"][g])
        if a["ysrc"][g] == codes.SRC_ZG_TOPO:
            y = int(a["yf"][g]) + 1 + stable_hash(int(g)) % int(a["yt"][g] - a["yf"][g])
        elif a["priv"][g]:
            y = min(y + stable_hash(int(g)) % 10, LATEST_YEAR)
        hist.setdefault(str(y), [0] * len(cfg["periods"]))[int(a["period"][g])] += 1
    flags, srcs = np.bincount(a["yflag"], minlength=max(FLAG_NAMES) + 1), np.bincount(a["ysrc"], minlength=len(SRC_NAMES))
    bound = {name: int(((a["yflag"] == codes.BOUND) & (a["year"] == y)).sum()) for name, y in (("pre1968", 1968), ("1968_2007", 2007))}
    stats = {**cfg["stats"], "byFlag": {name: int(flags[code]) for code, name in FLAG_NAMES.items()}, "byBound": bound,
             "bySrc": {name: int(srcs[i]) for i, name in enumerate(SRC_NAMES)}, "privateHouses": int(a["priv"].sum())}
    return {"about": {**cfg["about"], "privateDated": stats["privateHouses"]}, "histogram": dict(sorted(hist.items(), key=lambda q: int(q[0]))), "unknown": int(flags[codes.UNKNOWN]), "bounds": bound, "stats": stats}


def city(name: str) -> dict:
    src, dst = DATA / REAL, DATA / name
    cfg = json.loads((src / "zagreb.json").read_text(encoding="utf-8"))
    facts = np.frombuffer(dense.read(src / "attrs.bin.gz"), ROW)
    known = facts["yflag"] != codes.UNKNOWN
    share = shares(len(facts))
    found = spans(share, known)
    a = dated(facts, found, share[:, 0], cfg["periods"])
    if counts(cfg, facts)["histogram"] != {k: v for k, v in sorted(cfg["histogram"].items(), key=lambda q: int(q[0]))}:
        raise RuntimeError("the counts of the version before do not come back")
    new, sums = s39_roofs.build()
    print(f"{len(found):,} houses dated, {int((~known)[list(found)].sum()):,} of them for the first time; {sums}")
    skip = {*cfg["packs"], "attrs.bin.gz", "opening.bin.gz", "zagreb.json"}
    dst.mkdir(parents=True)
    for p in src.iterdir():
        if p.name not in skip:
            (shutil.copytree if p.is_dir() else shutil.copy2)(p, dst / p.name)
    packs, tiles, plain = {p: bytearray() for p in cfg["packs"]}, [], {p: bytearray() for p in cfg["packs"]}
    for key, t, was in s39_roofs.tiles(REAL):
        raw = told(new.get(key, dense.undense(was) if was[:4] == dense.MAGIC else was), a)
        e, body, all_ = dense.tile(raw), packs[t["pack"]], plain[t["pack"]]
        if dense.undense(e) != raw:
            raise RuntimeError(f"tile {key} does not come back")
        tiles.append(({**t, "offset": len(body), "length": len(e), "bytes": len(raw)}, {**t, "offset": len(all_)}))
        body += e + b"\0" * (-len(e) % 4)
        all_ += raw + b"\0" * (-len(raw) % 4)
    for p, body in packs.items():
        (dst / p).write_bytes(gzip.compress(bytes(body), 9, mtime=0))
    (dst / "attrs.bin.gz").write_bytes(gzip.compress(dense.table(a.tobytes(), *ATTRS), 9, mtime=0))
    first = [t for _, t in tiles if t["pack"] in cfg["packs"][:cfg["revealPacks"]]]
    roofs = gzip.decompress((src / "roof_rgb.bin.gz").read_bytes())
    (dst / "opening.bin.gz").write_bytes(gzip.compress(opening_file(first, {p: bytes(b) for p, b in plain.items()}, a.tobytes(), roofs), 9, mtime=0))
    cfg.update(tiles=[t for t, _ in tiles], version=name, **counts(cfg, a),
               attribution=cfg["attribution"] + attribution([s for s in load_sources() if s["id"] in CREDITED]))
    (dst / "zagreb.json").write_text(json.dumps(cfg, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for g, words in CARDS.items():
        path = dst / "cards" / f"{g % 64:02d}.json"
        cards = json.loads(path.read_text(encoding="utf-8"))
        cards[str(g)] = {k: v for k, v in {**cards[str(g)], **words}.items() if v is not None}
        path.write_text(json.dumps(cards, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{dst}: {sum(p.stat().st_size for p in dst.rglob('*') if p.is_file()) / 1e6:.1f} MB")
    return new


def streets(name: str) -> None:
    src, dst = DATA / STREETS, DATA / name
    shutil.copytree(src, dst)
    doc = json.loads((src / "streets.json").read_text(encoding="utf-8"))
    gone = doc["gone"] = sorted({*doc["gone"], *json.loads(LOOKED.read_text(encoding="utf-8"))["none"]})
    doc["open"] = {g: v for g, v in doc["open"].items() if int(g) not in gone}
    doc["arches"] = [a for a in doc["arches"] if a[0] not in gone]
    (dst / "streets.json").write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{dst}: {len(doc['gone'])} houses gone")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="s42_town", description=__doc__.splitlines()[0])
    ap.add_argument("--city", required=True)
    ap.add_argument("--streets", required=True)
    args = ap.parse_args(argv)
    for name in (args.city, args.streets):
        if (DATA / name).exists():
            raise SystemExit(f"{DATA / name} is there already: a published version is never written again")
    new = city(args.city)
    streets(args.streets)
    at = DATA / "current.json"
    at.write_text(json.dumps({**json.loads(at.read_text()), "version": args.city, "streets_version": args.streets}, separators=(",", ":")) + "\n")
    print(f"{s39_roofs.twins(new)} houses of web/models/around.bin.gz are in the city now")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
