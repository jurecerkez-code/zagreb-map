"""Which buildings are churches, so that the real look (web/walls.js) gives them tall round-headed windows, not flats.

The names come from the map's own building cards (OpenStreetMap, Wikidata and the register of protected buildings); a
building counts only when its name says it is a church or a chapel. A complex named after its church is left out, but for
the cathedral, whose tall parts are the church itself. Nothing here is a year or a claim: it picks a kind of window.

    uv run python -m pipeline.s19_wall_kinds
"""
from __future__ import annotations

import gzip
import json
import re
import struct
from pathlib import Path

DATA = Path("web/data")
OUT = Path("web/models/wall-kinds.json")
OF = r"župna|stara|nova|zavjetna|grkokatolička|pravoslavna|evangelička|baptistička|adventistička|kršćanska|mala|grobljanska|samostanska"
CHURCH = re.compile(rf"^(?:(?:{OF})\s+)*(?:crkva|kapela|kapelica|katedrala|bazilika|prvostolnica)\b", re.IGNORECASE)
CATHEDRAL_TOP = 24.0     # metres: the parts of the cathedral's complex that are the church


def is_church(name: str, height: float) -> bool:
    return bool(CHURCH.match(name)) or ("Katedrale Uznesenja" in name and height >= CATHEDRAL_TOP)


def main() -> None:
    version = json.loads((DATA / "current.json").read_text())["version"]
    root = DATA / version
    stride = json.loads((root / "zagreb.json").read_text())["attrStride"]
    attrs = gzip.decompress((root / "attrs.bin.gz").read_bytes())
    found = []
    for shard in sorted((root / "cards").glob("*.json")):
        for gid, card in json.loads(shard.read_text()).items():
            name = card.get("name")
            if name and is_church(name, struct.unpack_from("<H", attrs, int(gid) * stride)[0] / 10):
                found.append(int(gid))
    OUT.write_text(json.dumps({"church": sorted(found)}, separators=(",", ":")) + "\n")
    print(f"{len(found)} churches and chapels")


if __name__ == "__main__":
    main()
