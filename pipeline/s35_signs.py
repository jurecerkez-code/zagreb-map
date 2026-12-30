"""The names over the shops: which businesses stand in a street and on whose wall their name hangs.

    python -m pipeline.overture --release 2026-12-16.0 --out data/raw/overture --only place
    node scripts/drawn-walls.mjs data/walls.bin
    python -m pipeline.s35_signs

Who is there is Overture's `places` (Meta, Microsoft, AllThePlaces and others, CDLA-Permissive-2.0 and CC0; what comes from
Foursquare alone is left out). A place's point is an address, seldom the shop's own door, so the wall is worked out here:
the nearest front that looks on a street and has a bay left, on the board the map draws over that bay's window
(scripts/drawn-walls.mjs). How a sign looks is a type; only the chains whose colours everybody knows have those. Businesses
that carry a person's full name, sole traders and offices stay out.

Out: signs.json.gz in the streets' version (data/current.json streets_version), read by web/signs.js: `names`; `looks`, each
[board or null, letters, face]; and the signs in columns, COLUMNS below.
"""
from __future__ import annotations

import argparse
import collections
import gzip
import json
import re
import struct
import unicodedata
from pathlib import Path

import numpy as np
import shapely
from shapely import STRtree

from . import compact
from .s21_streets import DATA, OVERTURE, houses, local
from .s24_furniture import kiosks_in

SURE = 0.75                                # Overture's own confidence that the place is there
# metres: from the point to its wall and from a wall to the street it looks on; then, for shops behind a forecourt, further
REACH, AHEAD = (24.0, 45.0), (13.0, 38.0)
MALL_M2, MALL_SIGNS = 7000, 8
BIG_M2, BIG_TOP = 900, 14.0                # a store this wide and no higher has its name high on the wall
STALL = 25.0                               # metres: how far off a paper shop's point may be from the mapped kiosk that is it
HOME, PALACE, SHED, HALL = 0, 3, 4, 7      # web/walls.js KIND
# name, look: their numbers in the lists; x, z: the middle of the board, decimetres; turn: the way it looks, 1/256 of a
# circle; wide, high: decimetres and centimetres; up: its middle over the building's ground, centimetres; foot: how much of
# the street's own height at that point goes with it, percent; ground: the building's, decimetres; more: 1 a second sign
# out over the pavement, 2 a pharmacy's cross; room: what is behind the glass (web/walls.js SHOPS); key: the bay (shopKey),
# 0 for a kiosk
COLUMNS = ("name", "look", "x", "z", "turn", "wide", "high", "up", "foot", "ground", "more", "room", "key")
FOOD, STORE, WEAR, PHARMACY, BANK, BOOKS, TECH, HOTEL, CULTURE, PLAY, OTHER, SALON = range(12)
KIND = {
    FOOD: "restaurant cafe coffee_shop bar casual_eatery fast_food_restaurant lounge brewery",
    STORE: "food_and_beverage_store convenience_store warehouse_club_store grocery_store animal_and_pet_store",
    WEAR: "fashion_and_apparel_store sporting_goods_store second_hand_store personal_care_and_beauty_store vision_or_eye_care_clinic",
    PHARMACY: "pharmacy_and_drug_store", BANK: "bank_or_credit_union", BOOKS: "books_music_and_video_store flowers_and_gifts_store toys_and_games_store office_supply_store",
    TECH: "electronics_store telecommunications_service shipping_or_delivery_service", HOTEL: "hotel", CULTURE: "museum art_gallery theatre_venue movie_theater library",
    PLAY: "casino", OTHER: "shopping_mall hardware_home_and_garden_store specialty_store laundry_service shopping arts_crafts_and_hobby_store vehicle_parts_store printing_service",
    SALON: "personal_or_beauty_service travel_service",
}
OF = {c: k for k, line in KIND.items() for c in line.split()}
CAFE, BAKERY, BOUTIQUE, SHOES, BOOK_ROOM, GIFTS, JEWELS, WINE, FLORIST, GALLERY = range(10)      # web/walls.js SHOPS
ROOM = {FOOD: CAFE, STORE: WINE, WEAR: BOUTIQUE, PHARMACY: GIFTS, BANK: GALLERY, BOOKS: BOOK_ROOM, TECH: GALLERY, HOTEL: CAFE, CULTURE: GALLERY, PLAY: GALLERY, OTHER: GIFTS, SALON: GALLERY}
ROOM_BY_NAME = [(re.compile(p, re.IGNORECASE), r) for p, r in (
    (r"pekar|pan-?pek|mlinar|dubravica|bakery|slast|kola[čc]|tort|krafn|burek|vincek", BAKERY), (r"obu[ćc]|shoe|deichmann|\bccc\b|borovo|\baldo\b|geox|skechers|cipel|sneaker", SHOES),
    (r"opti[kc]|zlat|nakit|jewel|argentum|pandora|swarovski|satov|watch|srebr", JEWELS), (r"cvije|flor|flower|cvjet", FLORIST), (r"gift|darov|igra[čc]|toys?\b|suvenir|souvenir", GIFTS), (r"vin(o|a|oteka)\b|wine", WINE), (r"knji|book", BOOK_ROOM))]
# The chains, by how their name begins: what the sign says, the board, the letters, the face (web/signs.js FACES).
SANS, SERIF, NARROW, SCRIPT = range(4)
CHAINS = [
    (r"konzum", "KONZUM", "e30613", "ffffff", SANS), (r"(euro|inter)?spar\b", "SPAR", "00853f", "ffffff", SANS), (r"lidl", "LIDL", "0050aa", "ffe500", SANS), (r"kaufland", "Kaufland", "e10915", "ffffff", SANS),
    (r"plodine", "PLODINE", "d8001d", "ffffff", SANS), (r"studenac", "Studenac", "d50032", "ffffff", SANS), (r"tommy\b", "TOMMY", "d71920", "ffffff", SANS), (r"eurospin", "EUROSPIN", "004b93", "ffde00", SANS),
    (r"m[üu]ller\b", "Müller", "f2efe8", "f26a00", SERIF), (r"dm[ -]drogerie|dm\b", "dm", "ffffff", "00246b", SANS), (r"bipa\b", "BIPA", "e5007d", "ffffff", SANS), (r"kraš\b", "KRAŠ", "b5121b", "f3d9a0", SERIF),
    (r"mlinar", "MLINAR", "c8102e", "ffffff", SERIF), (r"pan[ -]?pek", "PAN-PEK", "7a1f1c", "f5d9a5", SERIF), (r"(pekara |pekarna )?dubravica", "DUBRAVICA", "e6a200", "5a2a0a", SERIF), (r"vincek", "VINCEK", "f5efe2", "7a1220", SCRIPT),
    (r"mcdonald", "McDonald’s", "27251f", "ffbc0d", SANS), (r"burger king", "BURGER KING", "502314", "f5ebdc", SANS), (r"kfc", "KFC", "e4002b", "ffffff", SANS), (r"batak", "BATAK", "2a1a12", "f0c060", SERIF),
    (r"zagreba[čc]ka banka", "Zagrebačka banka", None, "e2001a", SANS), (r"erste", "ERSTE", "2870ed", "ffffff", SANS), (r"privredna banka|pbz\b", "PBZ", "0a5ca8", "ffffff", SANS), (r"otp\b", "otp banka", "ffffff", "52ae30", SANS),
    (r"raiffeisen", "Raiffeisen BANK", "fee600", "1a1a1a", SANS), (r"hrvatska poštanska banka|hpb\b", "hpb", "ffd200", "003a70", SANS), (r"addiko", "Addiko Bank", None, "ff4b2b", SANS), (r"hrvatska po[šs]ta|poštanski ured", "HRVATSKA POŠTA", "ffd400", "0a2f7a", SANS),
    (r"hrvatski telekom|t-centar|ht centar", "T", "e20074", "ffffff", SERIF), (r"a1\b", "A1", "1a1a1a", "ef3b2d", SANS), (r"telemach|tele2", "telemach", "ffffff", "00953b", SANS), (r"links\b", "Links", "e2001a", "ffffff", SANS),
    (r"ina\b", "INA", "ffffff", "003d8f", SANS), (r"petrol\b", "PETROL", "e3051b", "ffffff", SANS), (r"tifon", "TIFON", "ffffff", "e2001a", SANS), (r"lukoil", "LUKOIL", "d5121e", "ffffff", SANS),
    (r"h&m\b", "H&M", None, "d5001c", SCRIPT), (r"c&a\b", "C&A", "ffffff", "003b7e", SANS), (r"zara\b", "ZARA", None, "151515", SERIF), (r"kik\b", "KiK", "e30613", "ffffff", SANS), (r"deichmann", "DEICHMANN", "007a3d", "ffffff", SANS),
    (r"pepco", "PEPCO", "0a3b8f", "ffffff", SANS), (r"intersport", "INTERSPORT", "0055a4", "ffffff", SANS), (r"varteks", "VARTEKS", None, "151515", SERIF), (r"benetton|united colors", "BENETTON", "00a551", "ffffff", SANS),
    (r"inovine", "iNovine", "f39200", "ffffff", SANS), (r"tisak(\b|$)", "TISAK", "c4122e", "ffffff", SANS), (r"admiral", "ADMIRAL", "0b1f4b", "e8c15a", SERIF), (r"školska knjiga", "ŠKOLSKA KNJIGA", "c8102e", "ffffff", SANS),
    (r"gradska ljekarna", "GRADSKA LJEKARNA", None, "00843d", SANS), (r"cinestar", "CineStar", "001e5a", "ffffff", SANS), (r"pevex|pevec", "PEVEX", "e30613", "ffffff", SANS), (r"emmezeta|lesnina|ikea", None, "0058a3", "ffdb00", SANS),
]
DRUGSTORES = {"Müller", "dm", "BIPA"}       # among the pharmacies in Overture's kinds, and no pharmacies: no green cross
# What the other boards may look like, by kind: a dark or a coloured board, or letters on the wall itself.
LOOKS = {
    FOOD: [("1d1b19", "f0e6d2", SERIF), ("3a1714", "f2dfb8", SCRIPT), ("14302a", "f4efe2", SANS), (None, "2a211a", SERIF), ("efe6d3", "3a2a1c", NARROW)], STORE: [("b3201c", "ffffff", SANS), ("1f6b3a", "ffffff", SANS), ("f1ede2", "1f5a34", NARROW)],
    WEAR: [("0e0e0f", "f5f5f3", NARROW), (None, "141414", SERIF), ("ece9e3", "1c1c1c", SANS), (None, "c9a14a", SERIF)], PHARMACY: [("ffffff", "00843d", SANS), (None, "00843d", SANS)], BANK: [("12356b", "ffffff", SANS)],
    BOOKS: [("7c1d24", "f6ead0", SERIF), ("20365c", "f4f1e8", SERIF), ("e9e2d0", "5a1f1f", SCRIPT)], TECH: [("0f2f57", "ffffff", SANS), ("e8eaec", "b01c1c", SANS)], HOTEL: [(None, "b08d45", SERIF), (None, "1b1b1b", NARROW)],
    CULTURE: [(None, "8a6d3b", SERIF), ("2b2b2b", "ece7da", NARROW)], PLAY: [("2a0d3a", "ffcf3f", SANS)], OTHER: [("22272c", "ffffff", SANS), ("ece7db", "2d2d2d", NARROW), ("1c4a3f", "f3efe2", SERIF)],
    SALON: [("f0ece6", "3a2f2f", SCRIPT), ("191919", "f2e9e4", NARROW), ("5a2338", "f6e6ea", SERIF)],
}
GIVEN = set("""ana ivana marija petra lucija marina martina maja mirjana jelena katarina sandra snježana kristina nikolina vesna ljiljana nada sanja tanja valentina
andrea iva ivona ines nina lana dora ema sara mia lea antonija barbara biserka branka dubravka gordana jasna josipa kata klara lidija ljubica magdalena monika natalija nevenka
renata ružica silvija slavica suzana tatjana tea vera višnja zdenka željka ivan josip marko tomislav željko ante stjepan mario nikola zoran davor mladen dražen goran igor
robert darko damir branko siniša krešimir dalibor hrvoje luka matej filip petar pavao jakov karlo lovro antonio domagoj denis dario danijel boris vladimir zvonimir zlatko
juraj ivica mate mirko miroslav milan mihael martin leon krunoslav franjo drago dragutin bruno berislav anto alen vlado vjekoslav vedran tihomir slavko rudolf roko ratko
saša sven duško đuro emil edi ljubomir jure mijo mišo nenad neven ognjen patrik rajko renato srećko stipe šime tin toni vinko viktor zdravko žarko""".split())
DROP = re.compile(r"\bobrt\b|\bvl\.|\bvlasni|\budruga\b|apartm|\bstan\b|\brooms?\b|\bagencij|\bservis\b|\bstudio apart|\bhosting\b|www\.|\bgeneral\b|\bdistribu|\bskladišt|closed|zatvoren|https?:|@|#|pub crawl|city centre|poslovanje|\btours?\b|\bevents?\b|catering|delivery|online|service point|\bdostava\b", re.IGNORECASE)
TAIL = re.compile(r"(?:\s*[,;]?\s*(?:d\.?\s?o\.?\s?o\.?|d\.?\s?d\.?|j\.d\.o\.o\.?|zagreb|croatia|hrvatska|cro))+\s*$", re.IGNORECASE)


def plain(text: str) -> bool:
    """Letters a sign in Zagreb is written with, digits and a few marks."""
    return all(unicodedata.name(c, "").startswith("LATIN") or c in "0123456789 &'’.-+!/" for c in text)


def person(text: str) -> bool:
    """A given name with a surname after it: a person's, whatever the trade."""
    w = text.split()
    return 2 <= len(w) <= 3 and w[0].lower() in GIVEN and all(x[:1].isupper() and x.isalpha() for x in w)


def board(name: str, brand: str | None, kind: int):
    """What the sign says and the chain's own look, or None where it hangs none."""
    for text in (brand, name):
        for begins, says, back, ink, face in CHAINS:
            if text and re.match(begins, text.strip(), re.IGNORECASE):
                return says or text.split(",")[0].strip().upper(), (back, ink, face)
    if DROP.search(name):
        return None
    text = TAIL.sub("", re.split(r"\s+[-–|/@]\s+|[|:(,;]", name.strip())[0]).strip(" .-–")
    if not 2 <= len(text) <= 24 or not plain(text) or person(text) or not re.search(r"[^\W\d_]{2}", text) or text.lower() in {"zagreb", "shop", "hotel", "restaurant", "caffe bar", "banka"}:
        return None
    return " ".join(text.split()), None


def luminance(ink: str) -> float:
    return sum(w * int(ink[i:i + 2], 16) for w, i in ((0.3, 0), (0.6, 2), (0.1, 4))) / 255


class Fronts:
    """Every bay a name could hang over, from the walls the map draws: in columns, and a tree of their middles."""

    def __init__(self, path: Path, near: np.ndarray):
        raw = path.read_bytes()
        assert raw[:4] == b"WAL1"
        w = np.frombuffer(raw, "<i4", offset=8).reshape(struct.unpack_from("<I", raw, 4)[0], 18)
        gid, ax, az, cx, cz, top, ground, st, kind, n, door, g = w.T[:12]
        long = np.hypot(cx - ax, cz - az) / 10
        # only what stands near a place, is high enough for a door and is no church, plinth or open roof
        cells = {(int(a), int(b)) for a, b in np.floor(near / 60)}
        cells = {(a + i, b + j) for a, b in cells for i in (-1, 0, 1) for j in (-1, 0, 1)}
        code = np.array(sorted((a + 4096) * 8192 + b + 4096 for a, b in cells))
        here = (np.floor_divide(ax + cx, 1200) + 4096) * 8192 + np.floor_divide(az + cz, 1200) + 4096
        ok = np.isin(here, code) & (long >= 1.8) & (top >= 24) & np.isin(kind, (HOME, PALACE, SHED, HALL))
        w, long = w[ok], long[ok]
        times = w[:, 9]
        self.wall = np.repeat(np.arange(len(w)), times)
        self.bay = np.arange(times.sum()) - np.repeat(np.cumsum(times) - times, times)
        self.w, self.long = w, long
        a, c = w[:, 1:3] / 10, w[:, 3:5] / 10
        self.u = (c - a) / np.hypot(*(c - a).T)[:, None]
        self.out = np.stack([-self.u[:, 1], self.u[:, 0]], axis=1)       # web/worker.js: its walls face out of the ring this way
        self.wide = np.hypot(*(c - a).T) / times
        self.at = a[self.wall] + self.u[self.wall] * ((self.bay + 0.5) * self.wide[self.wall])[:, None]
        shut = (self.bay == w[self.wall, 10]) & (w[self.wall, 8] != PALACE)
        self.free = ~shut
        self.tree = STRtree(shapely.points(self.at))


def chance(a: int, b: int) -> int:
    """web/walls.js chance."""
    h = (a * 0x9E3779B1 ^ b * 0x85EBCA77) & 0xFFFFFFFF
    h ^= h >> 15
    h = h * 0x2C1B3C6D & 0xFFFFFFFF
    h ^= h >> 12
    h = h * 0x297A2D39 & 0xFFFFFFFF
    return h ^ h >> 15


def stalls(folder: Path, rows: list, at: np.ndarray, f: Fronts):
    """The names on the mapped kiosks (pipeline/s24_furniture.py), whose boards web/furniture.js makes: those a paper shop's
    point is next to."""
    papers = [(i, says) for i, r in enumerate(rows) if r["confidence"] >= SURE and (says := board(r["names"]["primary"], None, OTHER)) and says[0] in ("TISAK", "iNovine")]
    for x, z, turn, long, deep in kiosks_in(folder / "furniture.bin.gz"):
        far = [float(np.hypot(*(at[i] - (x, z)))) for i, _ in papers]
        if min(far) > STALL:
            continue
        text, look = papers[int(np.argmin(far))][1]
        a, near = turn / 256 * 2 * np.pi, f.wall[f.tree.query_nearest(shapely.Point(x, z), all_matches=False)[0]]
        off = deep / 2 + 0.49
        yield text, look, round((x + np.cos(a) * off) * 10), round((z + np.sin(a) * off) * 10), turn, round(min(long - 0.4, 0.2 * len(text) + 0.5) * 10), 28, 234, 100, int(f.w[near, 6]), 0, 0, 0


def main(argv=None):
    import pyarrow.parquet as pq
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--places", type=Path, default=OVERTURE / "place.parquet")
    ap.add_argument("--walls", type=Path, default=Path("data/walls.bin"))
    args = ap.parse_args(argv)
    current = json.loads((DATA / "current.json").read_text())
    folder = DATA / current["streets_version"]
    doc = json.loads((folder / "streets.json").read_text(encoding="utf-8"))
    ways = [w for w in compact.read_roads2(doc["roads2"], gzip.decompress((folder / "roads2.bin.gz").read_bytes())) if len(w["points"]) > 1 and w["cls"] not in ("motorway", "steps", "service", "path", "cycleway")]
    street = STRtree([shapely.LineString(np.asarray(w["points"], float)[:, [0, 2]]) for w in ways])
    gone = set(doc["gone"])
    solid = STRtree(np.array([h.shape for h in houses(DATA / current["version"]) if h.gid not in gone and str(h.gid) not in doc["open"]], dtype=object))

    rows = pq.read_table(args.places).to_pylist()
    at = shapely.get_coordinates(local([r["geometry"] for r in rows]))
    lost, wanted = collections.Counter(), []
    for i in sorted(range(len(rows)), key=lambda i: -rows[i]["confidence"]):
        r, kind = rows[i], OF.get(rows[i]["basic_category"])
        if kind is None or r["confidence"] < SURE or r["operating_status"] not in (None, "open") or {s["dataset"] for s in r["sources"] or []} <= {"Overture", "Foursquare"}:
            continue
        says = board(r["names"]["primary"], ((r["brand"] or {}).get("names") or {}).get("primary"), kind)
        if says:
            wanted.append((at[i], kind, *says, r["names"]["primary"]))
        else:
            lost["name"] += 1
    f = Fronts(args.walls, np.array([w[0] for w in wanted]))
    seen, of_house, views = set(), collections.Counter(), {}

    def looks_out(k: int, ahead: float) -> bool:
        """Whether there is room before this bay and a street not far."""
        if (k, ahead) not in views:
            p, n = f.at[k], f.out[f.wall[k]]
            views[k, ahead] = not len(solid.query(shapely.Point(p + n * 1.4), predicate="intersects")) and bool(len(street.query(shapely.Point(p + n * 5.0), predicate="dwithin", distance=ahead - 5.0)))
        return views[k, ahead]

    out = []
    for p, kind, text, look, name in wanted:
        key = (text.lower(), round(p[0] / 60), round(p[1] / 60))
        if key in seen:                                                      # the same shop, listed twice
            lost["twice"] += 1
            continue
        best = None
        for reach, ahead in zip(REACH, AHEAD, strict=True):
            near = f.tree.query(shapely.Point(p), predicate="dwithin", distance=reach)
            near = near[f.free[near]]
            for k in near[np.argsort(np.hypot(*(f.at[near] - p).T))]:
                w = f.w[f.wall[k]]
                if w[17] > MALL_M2 and of_house[w[0]] >= MALL_SIGNS or not looks_out(k, ahead):
                    continue
                best = k
                break
            if best is not None:
                break
        if best is None:
            lost["wall"] += 1
            continue
        k, j = best, f.wall[best]
        gid, _, _, _, _, top, ground, st, wall, _, _, g, x0, y0, x1, y1, _, m2 = (int(v) for v in f.w[j])
        g, top, span, u, n = g / 100, top / 10, f.wide[j], f.u[j], f.out[j]
        draw = chance(gid, 977 * int(f.bay[k]) + len(text))
        back, ink, face = look or LOOKS[kind][draw % len(LOOKS[kind])]
        mid, foot = f.at[k] + u * span * ((x0 + x1) / 2000 - 0.5), 0
        if wall == HALL or m2 > BIG_M2 and top < BIG_TOP and kind in (STORE, OTHER, WEAR, TECH) and f.long[j] > 9:
            # a big store: its name high on the wall, as wide as it is long
            high = float(np.clip(top * 0.17, 0.8, 1.5))
            wide, up = min(f.long[j] - 0.8, 0.62 * high * len(text) + 1.0, 9.0), min(max(top - 0.45 - high / 2, 3.3), 9.0)      # over low eaves if need be, and not up a tower
            along = np.clip(np.dot(f.at[k] - f.w[j, 1:3] / 10, u), wide / 2 + 0.3, f.long[j] - wide / 2 - 0.3)
            mid = f.w[j, 1:3] / 10 + u * along
            taken = np.abs(np.dot(f.at - f.w[j, 1:3] / 10, u) - along) < wide / 2 + span / 2
            f.free[(f.wall == j) & taken] = False
        elif wall == SHED:
            high = min(0.45, top - 2.05)
            wide, up, foot, mid = min(f.long[j] - 0.3, 0.36 * len(text) + 0.5), min(top - 0.12, 2.75) - high / 2, 100, (f.w[j, 1:3] + f.w[j, 3:5]) / 20
            f.free[f.wall == j] = False
        elif wall == PALACE:
            high, wide, up, back = 0.42, min(span * 0.95, 0.34 * len(text) + 0.4), g - 0.32, None
        else:
            high, wide, share = (y1 - y0) / 1000 * g, (x1 - x0) / 1000 * span, (y0 + y1) / 2000
            up, foot = share * g, round(100 * (1 - share))
            if st < 3 and not back:                                         # the bay has a board already: one that lets the letters be read
                back = "efe9dd" if luminance(ink) < 0.42 else "191817"
        if wide < 0.9 or high < 0.2:
            lost["narrow"] += 1
            continue
        f.free[k] = False
        of_house[gid] += 1
        seen.add(key)
        if kind in (WEAR, HOTEL) and draw % 3 == 0 and not look:
            text = text.upper()
        room = next((r for q, r in ROOM_BY_NAME if q.search(name)), ROOM[kind])
        dm = int(np.floor(f.long[j] * 10 + 0.5))
        out.append((text, (back, ink, face), round(mid[0] * 10), round(mid[1] * 10), round(np.arctan2(n[1], n[0]) / (2 * np.pi) * 256) % 256, round(wide * 10), round(high * 100), round(up * 100), foot, ground,
                    2 if kind == PHARMACY and wall != HALL and text not in DRUGSTORES else 1 if len(text) <= 11 and wall == HOME and draw // 7 % 5 < 2 else 0, room, chance(gid, dm * 64 + int(f.bay[k]))))
    out += stalls(folder, rows, at, f)
    names, looks = sorted({o[0] for o in out}), sorted({o[1] for o in out}, key=str)
    out.sort(key=lambda o: (o[2] // 2000, o[3] // 2000, o[3]))
    n_, l_ = {v: i for i, v in enumerate(names)}, {v: i for i, v in enumerate(looks)}
    rows = [(n_[o[0]], l_[o[1]], *o[2:]) for o in out]
    made = json.dumps({"names": names, "looks": looks, **{c: [int(r[i]) for r in rows] for i, c in enumerate(COLUMNS)}}, ensure_ascii=False, separators=(",", ":")).encode()
    packed = gzip.compress(made, 9, mtime=0)
    (folder / "signs.json.gz").write_bytes(packed)
    print(f"{len(out):,} signs, {len(names):,} names, {len(looks)} looks; left out: {dict(lost)}; {len(packed):,} bytes")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
