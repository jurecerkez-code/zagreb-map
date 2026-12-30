"""What the map knows of single buildings' looks, for the real look (web/walls.js).

Churches get tall round-headed windows, not flats. And a building whose photograph the map shows on its card gets the
colour and the type of facade that photograph shows (SEEN, read off the pictures in web/data/photos by eye).

The names come from the map's own building cards (OpenStreetMap, Wikidata and the register of protected buildings); a
building counts only when its name says it is a church or a chapel. A complex named after its church is left out, but for
the cathedral, whose tall parts are the church itself. Nothing here is a year or a claim: it picks a colour and a kind of window.

Halls (works, warehouses, shopping centres, sports halls) are no blocks of flats either: `--buildings` reads which they are
from OpenStreetMap's footprints (through Overture); without it the last list stays.

    uv run python -m pipeline.s19_wall_kinds [--buildings data/raw/overture/building.parquet]
"""
from __future__ import annotations

import argparse
import gzip
import json
import re
import struct
from pathlib import Path



DATA = Path("web/data")
OUT = Path("web/models/wall-kinds.json")
OF = r"župna|stara|nova|zavjetna|grkokatolička|pravoslavna|evangelička|baptistička|adventistička|kršćanska|mala|grobljanska|samostanska"
CHURCH = re.compile(rf"^(?:(?:{OF})\s+)*(?:crkva|kapela|kapelica|katedrala|bazilika|prvostolnica)\b", re.IGNORECASE)
HISTORIC, SECESSION, INTERWAR, SLAB, MODERN, HOUSE, GLASS = range(7)   # web/walls.js STYLES
HOME, PLAIN, CHURCH_WALL, PALACE, HALL = 0, 1, 2, 3, 7   # web/walls.js KIND
# The photograph's key: the colour of the walls in it, the type of facade (None: the one its year gives), the kind of wall.
SEEN: dict[str, tuple[str, int | None, int]] = {
    "a9ecb5af87aabdc3": ("b89a80", INTERWAR, HOME),        # Hotel Dubrovnik
    "386cd4cb1b26ea24": ("5c8aa6", GLASS, HOME),           # the skyscraper in Ilica
    "f0751b7f0974d65e": ("d9d4c2", INTERWAR, HOME),        # Feller-Stern house
    "9aa2c5169bb69c07": ("cdbd8a", HISTORIC, HOME),        # First Croatian Savings Bank
    "dcae90b1556045ac": ("cfc3a4", HISTORIC, CHURCH_WALL),
    "2f1696e8ad9bbf81": ("d9cda6", HISTORIC, CHURCH_WALL),  # the cathedral
    "f71846642b2201ac": ("e6e6e2", HISTORIC, CHURCH_WALL),
    "80f869e75a123722": ("9c5f52", HISTORIC, PALACE),        # the post office in Jurišićeva
    "cb308008636bbe77": ("ddd0b0", HISTORIC, PALACE),
    "6e78fba85549fee8": ("c99a6e", HISTORIC, PALACE),
    "ca663658015b13a1": ("c9c6bd", None, PLAIN),           # Lotrščak tower
    "d3939fa082f4046f": ("dccfa9", HISTORIC, PALACE),
    "e4af619952c96b4a": ("d8cdb6", HISTORIC, PALACE),       # the parliament
    "e7259b9add88f380": ("a39c80", HISTORIC, PALACE),        # the Music Institute
    "a2953b8c7db06b7e": ("d9d6cb", HISTORIC, PALACE),
    "e055746b2d0d24cb": ("b08a74", HISTORIC, PALACE),        # the Academy
    "cd5137fd5b6448ea": ("e6dcc2", HISTORIC, CHURCH_WALL),  # St Mark's
    "659f2341438e1fba": ("a9967c", INTERWAR, HOME),
    "f1929962fd09f690": ("dccdbd", HISTORIC, PALACE),
    "908b8592fbb23d7e": ("d5dde0", SECESSION, HOME),       # Kallina house
    "dca9edec1bc46ddf": ("dcdad0", HISTORIC, PALACE),
    "f649fc7f26c41cd2": ("a8623f", HISTORIC, CHURCH_WALL),
    "f3227745649ede46": ("d8cdbb", INTERWAR, PALACE),        # the Stock Exchange
    "c7171eb4f37d8990": ("a98d78", HISTORIC, CHURCH_WALL),
    "561109621c0822a7": ("ead3ae", HISTORIC, CHURCH_WALL),
    "e7042094de89252c": ("8a5a52", SLAB, HOME),            # Ibler's skyscraper
    "ce80354c97ea1fa5": ("d8cb9c", HISTORIC, PALACE),
    "ac56ffca896aedb7": ("c79b45", HISTORIC, PALACE),
    "a13c1e2f29fe7fd8": ("e2bc5c", HISTORIC, PALACE),        # the Art Pavilion
    "a3e3ef82d1621a5f": ("dcae5a", HISTORIC, PALACE),        # the National Theatre
    "c5fe47099b4e4f23": ("dcb458", HISTORIC, PALACE),        # the Museum of Arts and Crafts
    "9670d038e9ec8467": ("bdb09a", SECESSION, PALACE),
    "ac75fecdfd6e615b": ("ddd0c0", None, PLAIN),           # Meštrović Pavilion
    "7412cd5e927f6e78": ("e8e4d8", SECESSION, PALACE),       # Hotel Esplanade
    "2358d5815ac76df3": ("d2c1a2", SECESSION, PALACE),       # the State Archives
    "6a7be30dd56757a3": ("b5b7b0", HISTORIC, PALACE),        # Mimara
    "8db5232d04b2a82c": ("dfa695", HISTORIC, PALACE),        # the main station
    "7ea40bde4e5e13ea": ("ded3a8", SLAB, HOME),            # the Westin
    "6d798d9997c640af": ("ecebe4", HISTORIC, CHURCH_WALL),
    "e8552d1d28340ded": ("bfa57c", HISTORIC, PALACE),        # the steam mill
    "d83961d01c02e3c9": ("e2ddcc", HISTORIC, CHURCH_WALL),
    "dde6afeeffa8374c": ("dddcd6", HISTORIC, CHURCH_WALL),  # St Blaise
    "987a1f848014f3ca": ("b09d8a", HISTORIC, CHURCH_WALL),
    "2410ed1a0b849bd1": ("b7b3a4", INTERWAR, PALACE),
    "1b8363aaa681e9d5": ("cfc9b9", SLAB, HOME),            # the City Hall
    "c097a773cf866e66": ("cbb9ae", INTERWAR, PALACE),
    "d5836f248097d2ee": ("6a6660", GLASS, HOME),           # Lisinski
    "386eedcc586957fc": ("8a7a62", GLASS, HOME),           # the Cibona tower
    "02194cb18d61ed84": ("8d8b80", MODERN, HOME),
    "7d88da90fe2526c2": ("b9bbb9", MODERN, CHURCH_WALL),
    "cd7ff63b08150ae3": ("e4cd8c", HISTORIC, PALACE),        # Rudolf's barracks
    "0e244a51fd731de3": ("e4e3da", MODERN, HOME),          # the bus station
    "d0b2204f1edf136a": ("4f7f97", GLASS, HOME),
    "46803e8ad50f9a8f": ("9fb0b8", GLASS, HOME),           # Eurotower
    "8b073c3a9ffa0aad": ("a9a090", INTERWAR, CHURCH_WALL),
    "6b77c347bf76ac56": ("d8c3b0", MODERN, HOME),          # the National Library
    "eef408dfe9d58371": ("dcab68", HISTORIC, PALACE),        # the West station
    "1f8608c915fc8f4d": ("d9c78f", HISTORIC, CHURCH_WALL),
    "e7e7bf0fdca1fe14": ("dfe2e2", MODERN, CHURCH_WALL),
    "6a569969c5048bcf": ("dcd6c6", HISTORIC, PALACE),
    "62d4433edd84b537": ("b9c6c4", GLASS, HOME),           # Zagrepčanka
    "d8bbb89b18ad6cc6": ("dcdcd4", SLAB, HALL),            # Dom sportova
    "3151a769b5ecc86a": ("e6d68f", HISTORIC, CHURCH_WALL),
    "2e7ef0edf8597c8f": ("b58d62", INTERWAR, PALACE),
    "d2f478431acb7454": ("8d8272", SLAB, HOME),            # Richter's towers, "the Rockets"
    "8435c283fd979a0d": ("cdc2a8", INTERWAR, PALACE),
    "ca8dbd603f88e1dd": ("dcae5a", HISTORIC, CHURCH_WALL),
    "2b2eabb57ba98e39": ("9a5a3c", SLAB, HOME),            # Vjesnik
    "506eb7eff5312f4c": ("dfe0dc", SLAB, HOME),
    "1e01cdb63f2e2515": ("3f5f86", GLASS, HOME),           # Kockica
    "53b00b929141c619": ("b98d72", HISTORIC, CHURCH_WALL),  # Christ the King, Mirogoj
    "299c99e44862bd16": ("aeb3b5", GLASS, HOME),
    "afe07e8dc9563d0d": ("e8e8e6", MODERN, CHURCH_WALL),
    "44938e17fa8904d1": ("cfc8b4", INTERWAR, CHURCH_WALL),
    "aba7685af52242b9": ("a8a08a", INTERWAR, CHURCH_WALL),
    "5a8f77e9a65f1091": ("e6dfc8", HISTORIC, CHURCH_WALL),
}
# Houses without a photograph of their own that stand behind another card's: the north side of Ban Jelačić Square in the
# pictures of the ban (14c37a41b9b690a3) and of Manduševac (8503afe331cc0152). Which house is which was computed, not
# guessed: from the corners of the footprints and of the pedestal the first picture was taken at (-13.5, -0.5), and only
# this order of the houses fits it.
# So were the houses behind the Virgin Mary's column (af5ae6018c37c6ab, blender/maria.py has the bearing), by number: more than
# one of the model's pieces bears each address there. And beside the cathedral (2f1696e8ad9bbf81) stand the archbishop's
# palace, on the right, and the old ring of walls with its round towers, on the left.
BEHIND: dict[str | int, tuple[str, int | None, int]] = {
    89799: ("f2d78e", HISTORIC, PALACE),
    89776: ("93604a", HISTORIC, PALACE),
    92655: ("c9b98e", HISTORIC, PALACE),
    92546: ("a08c6c", None, PLAIN),
    "Trg bana Josipa Jelačića 6": ("e3c786", HISTORIC, HOME),
    "Trg bana Josipa Jelačića 7": ("c9bba8", HISTORIC, HOME),
    "Trg bana Josipa Jelačića 8": ("c7907a", HISTORIC, HOME),
}
# St Mark's Square is the government's, the parliament's, the Constitutional Court's and the parish's: gates, no shops. The
# yellow of Banski dvori is that of the picture on the church's card (cd5137fd5b6448ea), where it stands on the left.
SQUARE_OF_ST_MARK = {f"Trg svetog Marka {n}": ("ead9a6" if n == 1 else "", HISTORIC if n == 1 else None, PALACE) for n in (1, 2, 3, 4, 5, 9)}
BEHIND.update(SQUARE_OF_ST_MARK)
ROWS = {89799: 3.5, 89776: 5.0, 92655: 5.0}      # metres from one row of their windows to the next
# The photograph's key: metres from one row of windows to the next, the building's height over the rows one can count.
STOREY = {
    "e055746b2d0d24cb": 6.5, "a3e3ef82d1621a5f": 5.5, "c5fe47099b4e4f23": 5.5, "a13c1e2f29fe7fd8": 6.5,
    "e4af619952c96b4a": 5.0, "a2953b8c7db06b7e": 6.0, "e7259b9add88f380": 6.0, "f3227745649ede46": 5.5,
    "6a7be30dd56757a3": 6.5, "2358d5815ac76df3": 7.5, "9670d038e9ec8467": 7.0, "ac56ffca896aedb7": 5.5,
    "cd7ff63b08150ae3": 4.5, "80f869e75a123722": 5.0, "7412cd5e927f6e78": 4.0, "ce80354c97ea1fa5": 5.0,
    "dca9edec1bc46ddf": 5.0, "d3939fa082f4046f": 4.5, "6e78fba85549fee8": 5.0, "f1929962fd09f690": 6.0,
    "9aa2c5169bb69c07": 5.0, "908b8592fbb23d7e": 4.5, "a9ecb5af87aabdc3": 3.5, "e7042094de89252c": 3.0,
    "8db5232d04b2a82c": 6.0, "6a569969c5048bcf": 4.5, "2410ed1a0b849bd1": 4.0, "c097a773cf866e66": 4.0,
}
# Roofs of copper gone green in the photograph.
COPPER = {
    "a3e3ef82d1621a5f",   # the National Theatre
    "dde6afeeffa8374c",   # St Blaise
    "ca8dbd603f88e1dd",
    "53b00b929141c619",   # Christ the King, Mirogoj
    "cd5137fd5b6448ea",   # St Mark's: its tower's helm; the model of blender/marko.py stands in for the rest
}
PLINTH_M = 4.5           # a building whose middle lies this near a monument's is the monument's own foot
PIECES_M = 90.0          # how far from each other the middles of one palace's pieces lie at most
CATHEDRAL_TOP = 60.0     # metres: the part of the cathedral's complex that is the church, not a tower of its walls
CANONS = "Kanonička kurija"   # the canons' houses on Kaptol: homes with a gate, never a shop


def is_church(name: str, height: float) -> bool:
    return bool(CHURCH.match(name)) or ("Katedrale Uznesenja" in name and height >= CATHEDRAL_TOP)


HALLS = {"industrial", "warehouse", "retail", "supermarket", "hangar", "manufacture", "sports_hall", "sports_centre", "commercial"}
NOT_HALLS = {"residential", "education", "medical", "religious", "civic"}
NAMED_HALLS = re.compile(r"^(?:dom sportova|(?:sportska )?dvorana|velesajam|paviljon \d+)\b", re.IGNORECASE)
HALL_M2, HALL_DEEP, CORE_M, HALL_TOP = 300.0, 13.0, 1900.0, 28.0   # the least ground; half the depth no house of flats has; the old centre; metres: a taller one is a tower


def is_hall(subtype: str | None, cls: str | None, area: float, depth: float, r: float) -> bool:
    """Said to be one and large enough, or said nothing of and deeper than daylight would let a house be. depth: the radius of
    the largest circle that fits in; r: metres from the main square, where deep old blocks stand."""
    if cls in HALLS or subtype == "industrial":
        return area >= HALL_M2 and (cls != "commercial" or depth > HALL_DEEP) and r > 900
    return subtype not in NOT_HALLS and cls in (None, "roof", "service", "grandstand", "stadium") and depth > HALL_DEEP and r > CORE_M


def halls(buildings: Path, where: list, cards: dict) -> list[int]:
    import numpy as np
    import pyarrow.parquet as pq
    import shapely

    from .s29_sport import local

    t = pq.read_table(buildings, columns=["geometry", "subtype", "class"])
    shapes = local(shapely.from_wkb(t["geometry"].to_numpy(zero_copy_only=False)))
    area, mid = shapely.area(shapes), shapely.centroid(shapes)
    r = np.hypot(shapely.get_x(mid), shapely.get_y(mid))
    kinds = list(zip(t["subtype"].to_pylist(), t["class"].to_pylist(), strict=True))
    out, said = [], []
    for i in np.nonzero(area >= HALL_M2)[0]:
        deep = shapely.length(shapely.maximum_inscribed_circle(shapes[i], 1.0)) if area[i] >= 530 else 0.0
        if is_hall(*kinds[i], area[i], deep, r[i]):
            out.append(shapes[i])
            said.append(kinds[i][1] in HALLS or kinds[i][0] == "industrial")
    at = shapely.points([(x, z) for _, x, z in where])
    found = {int(b) for b, o in shapely.STRtree(out).query(at, predicate="within").T if said[o] or where[b][0] < 10 * HALL_TOP}
    found |= {gid for gid, card in cards.items() if NAMED_HALLS.match(card.get("name") or "")}
    return sorted(found)


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(prog="s19_wall_kinds")
    ap.add_argument("--buildings", type=Path)
    args = ap.parse_args(argv)
    version = json.loads((DATA / "current.json").read_text())["version"]
    root = DATA / version
    stride = json.loads((root / "zagreb.json").read_text())["attrStride"]
    attrs = gzip.decompress((root / "attrs.bin.gz").read_bytes())
    found, copper, cards = [], [], {}
    for shard in sorted((root / "cards").glob("*.json")):
        cards.update((int(gid), card) for gid, card in json.loads(shard.read_text()).items())

    seen = {}
    for gid, card in sorted(cards.items()):
        name, look = card.get("name"), SEEN.get((card.get("photo") or {}).get("key", "").split("-")[0])
        if name and is_church(name, struct.unpack_from("<H", attrs, gid * stride)[0] / 10):
            found.append(gid)
        if look:
            if card["photo"]["key"].split("-")[0] in COPPER:
                copper.append(gid)
            seen[gid] = [gid, look[0], -1 if look[1] is None else look[1], look[2], STOREY.get(card["photo"]["key"].split("-")[0], 0)]
    # A palace the model cuts into pieces (the Art Pavilion's portico is one, its hall another) is one house: the
    # pieces that bear its name round it take its look.
    where = [struct.unpack_from("<Hxxxxxxxxxxff", attrs, i * stride) for i in range(len(attrs) // stride)]
    for gid in [g for g, look in seen.items() if look[3] == PALACE]:
        for other, card in cards.items():
            if other not in seen and card.get("name") == cards[gid].get("name") and card.get("name"):
                if abs(where[other][1] - where[gid][1]) < PIECES_M and abs(where[other][2] - where[gid][2]) < PIECES_M:
                    seen[other] = [other, *seen[gid][1:]]
                    if gid in copper:
                        copper.append(other)
    for gid, card in cards.items():
        look = BEHIND.get(gid, BEHIND.get(card.get("addr")))
        if gid not in seen and look:
            seen[gid] = [gid, look[0], -1 if look[1] is None else look[1], look[2], ROWS.get(gid, 0)]
    photographed = len(seen)
    for gid, card in cards.items():
        if gid not in seen and (card.get("name") or "").startswith(CANONS):
            seen[gid] = [gid, "", -1, PALACE, 0]
    # The feet of the monuments, mapped as buildings: stone, not a house with a shop in it.
    plinths = 0
    for m in json.loads((root / "monuments.json").read_text()):
        for gid, (h_dm, x, z) in enumerate(where):
            if h_dm < 140 and abs(x - m["x"]) < PLINTH_M and abs(z - m["z"]) < PLINTH_M and gid not in seen:
                seen[gid] = [gid, "", -1, PLAIN, 0]
                plinths += 1
    if args.buildings:
        known = halls(args.buildings, where, cards)
        steps = [g - p for g, p in zip(known, [0, *known], strict=False)]
    else:
        steps = json.loads(OUT.read_text()).get("hall", [])
    OUT.write_text(json.dumps({"church": found, "seen": list(seen.values()), "copper": copper, "hall": steps}, separators=(",", ":")) + "\n")
    print(f"{len(steps)} halls")
    print(f"{len(found)} churches and chapels, {photographed} buildings as photographed, {plinths} monuments' feet, {len(copper)} copper roofs")


if __name__ == "__main__":
    main()
