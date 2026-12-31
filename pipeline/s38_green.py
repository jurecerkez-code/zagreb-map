"""The City's own register of its green: every tree in the streets and parks with its species, every bench, table and piece of
play equipment, the playgrounds' floors, hedges, shrubs and flower beds.

    python -m pipeline.s38_green --fetch      # once: the layers into data/raw/zelenilo, square by square, with pauses
    python -m pipeline.s38_green

Source: Katastar zelenila, the City of Zagreb's public WMS (pipeline/sources.yml gz_zelenilo), which hands out whole features
on GetFeatureInfo. OpenStreetMap's trees and benches (s07_zagreb_veg.py, s24_furniture.py) stay where the City has none.

Mapped is where a thing is, what it is and, of a tree, the species. Worked out here is the rest: how wide a crown is (the
City's picture of 2022, as s25_trees.py; a tree the picture does not show yet is a young one), which way a bench faces (the
playground it stands at, else the path beside it) and how high a shrub of its species grows.

Out, beside the data versions as the ropeway is:
  web/data/city_trees.bin.gz   'TRE1', how many, how many of the older map's they stand for; x and z in 5 cm steps from the
                               one before (int32), the crown's radius in 10 cm, the shape (uint8: 0 broad, 1 spruce, 2 pine,
                               3 column; + 8 for dark red leaves); the numbers of those they stand for, as steps (uint32).
                               The trees of the opening view; city_trees_far.bin.gz has the rest, which come after it
  web/data/parks.bin.gz        as furniture.bin (s24_furniture.py), and for every line its colour and its height in 10 cm
  web/data/canopy.bin.gz       the crowns s27_squares.py read from the picture, less those that throw no shade: dry grass, a
                               field's furrows and the edge of a path are as green and as rough as leaves, but lie flat
                               (and those of the register's own trees), and less what crowns.py takes for a lawn
  web/data/outskirts.bin.gz    the same for the town past that square, fetched when somebody goes there
  web/data/clearings.bin.gz    'CLR1', how many (u32), and the cells of veg.json's mask, as steps (u32), that OpenStreetMap
                               calls a wood and a house stands in: the leaves do not close over it
  web/data/sands.bin.gz        beaches and the sand of the racecourse, from OpenStreetMap through Overture, as squares.bin
                               (s27_squares.py) with a kind of their own, 4: near the eye the map took them for lawns
Read by web/veg.js, web/furniture.js and web/carpet.js.
"""
from __future__ import annotations

import argparse
import collections
import gzip
import json
import struct
import time
import urllib.request
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

import numpy as np
import shapely
from scipy.spatial import cKDTree
from shapely import STRtree
from shapely.ops import substring

from . import dense, s27_squares
from .city import ORIGIN
from .crowns import looks_at, taught, wanted
from .s21_streets import DATA, OVERTURE, PHOTO, houses, local
from .s24_furniture import BENCH, HEDGE, SEAT, TRAM_ROOM, by_place, columns, facing, longest_axis, ways_of
from .s25_trees import LEAST, MOST, box_mean, crowns, leaves, picture
from .s32_dense import NEAR

RAW = Path("data/raw/zelenilo")
URL = "https://geoportal.zagreb.hr/Public/KatastarZelenila_Public/MapServer/WMSServer"
LAYERS = ("Stablo", "Urbana_oprema", "Igraliste", "Podloga_igralista", "Zivica", "Grmlje", "Cvjetnjak")
WINDOW = 2048                              # metres: half a side of what is read at once
SAME = 3.0                                 # metres: a tree of OpenStreetMap's this near is the same tree
BROAD, SPRUCE, PINE, COLUMN, RED = 0, 1, 2, 3, 8
# web/furniture.js KIND, after the kiosk
TABLE, SWING, SPRING, CAROUSEL, SEESAW, CLIMBER, SLIDE, FITNESS, TOWER, SANDBOX, HOOP, PLAYHOUSE, HURDLE = range(11, 24)
GEAR = {"klupa s naslonom": (BENCH, 0.3), "klupa za dojenje": (BENCH, 0.3), "klupa bez naslona": (SEAT, 0.3), "stol": (TABLE, 0.5), "ljuljačka": (SWING, 1.0),
        "igračka na opruzi (Baltazar, patka itd)": (SPRING, 0.4), "vrtuljak": (CAROUSEL, 0.8), "oprema za djecu s teškoćama u razvoju": (CAROUSEL, 0.8),
        "klackalica": (SEESAW, 0.8), "penjalica": (CLIMBER, 1.0), "tobogan": (SLIDE, 1.0), "oprema za fitness": (FITNESS, 0.6), "polivalentna sprava": (TOWER, 1.4),
        "pješćanik": (SANDBOX, 1.2), "oprema za sportske aktivnosti": (HOOP, 0.4), "igračka drvena (puz, vlakić, srna, kućica, slon itd.)": (PLAYHOUSE, 0.8),
        "oprema za pse": (HURDLE, 0.6)}   # not: baskets (the map's bins), monuments and fountains, which have models of their own
SEASON = ((206, 134, 52), (176, 58, 62), (206, 128, 150), (120, 96, 158), (214, 196, 150))        # what the City plants: marigolds, begonias, petunias, sage
SHRUBS, FLOWERS, FLOOR, RAIL = 2, 3, 4, 5  # kinds of a line, after the hedge and the fence
# how high a shrub grows, by a word of its name: metres; else 0.8
HIGH = {"jorgovan": 2.2, "forsitija": 1.4, "višnja": 1.3, "tisa": 1.3, "sljezolika": 1.9, "ruža": 0.7, "mušmulica": 0.4, "žutika": 0.8, "mahonija": 0.9, "hortenzija": 1.0,
        "borovica": 0.5, "surucica": 1.2, "kozokrvina": 1.1, "glogovac": 1.3, "biserak": 0.9, "lijeska": 2.6, "drijen": 1.8, "kalina": 1.2, "šimšir": 0.7}
DARK_RED = ((92, 34, 38), ("crvenolisn", "atropurp"))
LEAF = (66, 92, 44)
FLOOR_TONE = {"gumene obloge": (122, 62, 52), "betonski elementi": (150, 146, 138), "beton": (156, 152, 145), "pijesak": (196, 178, 140), "sipina": (168, 160, 146),
              "kulir ploče": (164, 156, 142), "kamene ploče": (170, 164, 152), "sječka": (134, 104, 74), "sintetički materijal": (70, 112, 74)}
FLOOR_MOST = 2500                          # square metres: a bigger floor is a sports ground, which s29_sport.py lays


def ask(layers: str, x: float, z: float, h: float, most: int = 2500) -> list[dict]:
    """What stands in the square of 2 h round (x, z). The answer reaches 25 pixels round the point asked about, whatever
    `buffer` says, so the picture is 51 wide: in a wider one its outer parts stay silent."""
    e, n = ORIGIN[0] + x, ORIGIN[1] - z
    u = (f"{URL}?service=WMS&version=1.1.1&request=GetFeatureInfo&layers={layers}&query_layers={layers}&styles=&srs=EPSG:3765"
         f"&bbox={e - h},{n - h},{e + h},{n + h}&width=51&height=51&x=25&y=25&buffer=50&feature_count={most}&info_format=application/json&format=image/png")
    for k in range(6):
        try:
            with urllib.request.urlopen(u, timeout=90) as r:
                found = json.loads(r.read())["features"]
            time.sleep(0.25)
            return found
        except (OSError, ValueError):
            time.sleep(5 * (k + 1))
    raise SystemExit(f"{layers} at {x}, {z}: no answer")


def fetch(layer: str, most: int = 2500) -> list[dict]:
    """Every feature of a layer: a square that holds `most` or more is cut in four."""
    got, todo = {}, [(x, z, 1600.0) for x in range(-16000, 16001, 3200) for z in range(-16000, 16001, 3200)]
    with ThreadPoolExecutor(3) as pool:
        while todo:
            again = []
            for (x, z, h), found in zip(todo, pool.map(lambda q: ask(layer, *q, most), todo), strict=True):
                if len(found) >= most:
                    again += [(x + a * h / 2, z + b * h / 2, h / 2) for a in (-1, 1) for b in (-1, 1)]
                else:
                    got.update((f["id"], f) for f in found)
            todo = again
    return list(got.values())


def refine(names: tuple[str, ...], cell: float = 50.0) -> None:
    """The server rounds a shape off to a pixel of the square asked for: a flower bed of 2 x 6 m comes as a triangle. So every
    square of 50 m that holds one is asked for again, half a metre to the pixel."""
    rows = {name: json.loads((RAW / f"{name}.json").read_text(encoding="utf-8")) for name in names}
    mid = [shapely.geometry.shape(f["geometry"]).centroid for fs in rows.values() for f in fs if f["geometry"]]
    squares = sorted({(int((p.x - ORIGIN[0]) // cell), int((ORIGIN[1] - p.y) // cell)) for p in mid})
    with ThreadPoolExecutor(3) as pool:
        fine = {f["id"]: f["geometry"] for found in pool.map(lambda s: ask(",".join(names), (s[0] + 0.5) * cell, (s[1] + 0.5) * cell, cell / 2), squares) for f in found if f["geometry"]}
    for name, fs in rows.items():
        print(f"{name}: {sum(f['id'] in fine for f in fs):,} of {len(fs):,} in their own shape")
        (RAW / f"{name}.json").write_text(json.dumps([{**f, "geometry": fine.get(f["id"], f["geometry"])} for f in fs], ensure_ascii=False), encoding="utf-8")


def layer(name: str) -> tuple[np.ndarray, list[dict]]:
    """A layer's shapes in the map's metres, and what is known of each."""
    rows = [f for f in json.loads((RAW / f"{name}.json").read_text(encoding="utf-8")) if f["properties"].get("status", "t") == "t" and f["geometry"]]
    shapes = shapely.make_valid(np.array([shapely.geometry.shape(f["geometry"]) for f in rows], dtype=object))
    return shapely.transform(shapes, lambda c: np.c_[c[:, 0] - ORIGIN[0], ORIGIN[1] - c[:, 1]]), [f["properties"] for f in rows]


def shape_of(latin: str) -> int:
    """How a tree of the species stands."""
    name = f" {(latin or '').upper()} "
    red = RED if any(w in name for w in ("CERASIFERA NIGRA", "CRIMSON", "ATROPURP", "PURPUREA ")) else 0
    if any(w in name for w in (" PICEA", " ABIES", " PSEUDOTSUGA", " THUJ", " CHAMAECYPARIS", " CUPRESSUS", " CUPRESOCYPARIS", " JUNIPERUS", " TSUGA", " CRYPTOMERIA", " LARIX", " METASEQUOIA", " TAXODIUM", " SEQUOIA")):
        return SPRUCE
    if any(w in name for w in (" PINUS", " CEDRUS", " TAXUS")):
        return PINE
    return (COLUMN if any(w in name for w in ("FASTIGIATA", "ITALICA", "COLUMNAR", "PYRAMIDAL")) else BROAD) | red


def radii(at: np.ndarray, room: np.ndarray) -> np.ndarray:
    """The crown each tree has in the City's picture, LEAST where the picture shows none, 0 where it was not taken."""
    out, sheet = np.zeros(len(at)), np.floor(at / 1024).astype(int)
    for key in np.unique(sheet, axis=0):
        px = picture(*key)
        if px is not None:
            own = np.flatnonzero((sheet == key).all(1))
            p = (at[own] - key * 1024).astype(int)
            out[own] = np.maximum(crowns(leaves(px), p[:, 0], p[:, 1], room[own]), LEAST)
    return out


def unholed(p, least: float = 0.3) -> list:
    """A polygon as plain ones: cut in two through a hole's middle until none has one. A bed round a fountain is a ring."""
    holes = [h for h in map(shapely.Polygon, p.interiors) if h.area > least]
    if not holes:
        return [shapely.Polygon(p.exterior)]
    x0, z0, x1, z1 = p.bounds
    c = max(holes, key=lambda h: h.area).centroid
    halves = (shapely.box(x0, z0, c.x, z1), shapely.box(c.x, z0, x1, z1)) if x1 - x0 > z1 - z0 else (shapely.box(x0, z0, x1, c.y), shapely.box(x0, c.y, x1, z1))
    return [r for half in halves for q in shapely.get_parts(shapely.intersection(p, half)) if q.geom_type == "Polygon" for r in unholed(q, least)]


def plainer(p) -> list:
    """A bed's outline with as few corners as it can do with and still be whole once it is written in steps of 5 cm: the two
    sides of a narrow border round an island may not touch. Where they do whatever the corners, it falls into pieces."""
    most = min(0.15, 0.06 * p.area ** 0.5, 0.35 * p.area / max(p.length, 0.1))
    for tolerance in (most, most / 2, most / 4, 0.0):
        q = p.simplify(tolerance)
        if q.geom_type == "Polygon" and (q := shapely.transform(q, lambda c: np.round(c / 0.05) * 0.05)).is_valid:
            break
    else:
        q = shapely.set_precision(p, 0.05)
    return [shapely.geometry.polygon.orient(r) for r in shapely.get_parts(q) if r.geom_type == "Polygon" and r.area > 0.2]


class Ground:
    """What stands and what runs in the way."""

    def __init__(self, folder: Path, city: Path, doc: dict):
        self.rails, self.cars, self.walks, self.half = ways_of(folder, doc)
        self.rail_tree, self.car_tree, self.walk_tree = STRtree(self.rails), STRtree(self.cars), STRtree(self.walks)
        self.roads = shapely.buffer(self.cars, self.half - 0.05)
        self.road_tree = STRtree(self.roads)
        gone = set(doc["gone"])
        self.solid = np.array([h.shape for h in houses(city) if str(h.gid) not in doc["open"] and h.gid not in gone], dtype=object)
        self.solid_tree = STRtree(self.solid)

    def off_road(self, p, r: float):
        """p, pushed to the kerb where the map's street is wider than the City's point allows for."""
        p = np.asarray(p, float)
        for _ in range(4):
            j = self.car_tree.query(shapely.Point(p), predicate="dwithin", distance=self.half.max() + r)
            worst = max(((self.half[i] + r - self.cars[i].distance(shapely.Point(p)), i) for i in j), default=(0, None))
            if worst[0] <= 0.01:
                break
            q = shapely.get_coordinates(shapely.shortest_line(self.cars[worst[1]], shapely.Point(p)))
            v = q[1] - q[0]
            n = np.hypot(*v)
            if n < 0.05 or worst[0] > 4.5:
                break
            p = p + v / n * (worst[0] + 0.02)
        return p

    def free(self, p, r: float) -> bool:
        g = shapely.Point(p).buffer(r)
        return not len(self.solid_tree.query(g, predicate="intersects")) and not len(self.road_tree.query(g, predicate="intersects")) \
            and not len(self.rail_tree.query(shapely.Point(p), predicate="dwithin", distance=TRAM_ROOM + r - 0.1))

    def clear(self, shape, least: float = 0.3):
        """What of a shape lies neither under a house nor on a carriageway, its pieces as plain polygons without holes."""
        for tree, those in ((self.solid_tree, self.solid), (self.road_tree, self.roads)):
            near = tree.query(shape, predicate="intersects")
            if len(near):
                shape = shape.difference(shapely.union_all(those[near]))
        return [r for p in shapely.get_parts(shape) if p.geom_type == "Polygon" for r in unholed(p, least)]


def packed(d: np.ndarray, dtype) -> bytes:
    b = d.astype(dtype).tobytes()
    return b + b"\0" * (-len(b) % 4)


def flat_ones(rgb: np.ndarray, x: np.ndarray, z: np.ndarray) -> np.ndarray:
    """Which of the crowns at the pixels (x, z) of a picture, a metre each, are none: nothing within 7 m is darker than the ground."""
    light = rgb.astype(np.float64) @ (0.30, 0.59, 0.11)
    small = np.pad(box_mean(light, 1), 7, mode="edge")
    dark = np.array([small[j:j + 15, i:i + 15].min() for i, j in zip(x, z, strict=True)])
    share = dark / box_mean(light, 9)[z, x]
    return ((dark > 72) & (share > 0.84)) | ((dark > 62) & (share > 0.89))


def lone(x: np.ndarray, z: np.ndarray, r: np.ndarray, stand: np.ndarray) -> np.ndarray:
    """Of crowns read from the picture those that are a tree of their own: they throw a shade, and none of the register's
    stands under them."""
    flat, sheet = np.zeros(len(x), bool), np.floor(np.c_[x, z] / 1024).astype(int)
    for key in np.unique(sheet, axis=0):
        px = picture(*key)
        if px is not None:
            own = np.flatnonzero((sheet == key).all(1))
            flat[own] = flat_ones(px, *(np.c_[x, z][own] - key * 1024).astype(int).T)
    near = cKDTree(stand).query(np.c_[x, z])[0] < np.maximum(3.0, 0.7 * r)
    print(f"crowns: {len(x):,} in the picture, {flat.sum():,} throw no shade, {(near & ~flat).sum():,} are the register's own")
    return ~flat & ~near


def judged(at: np.ndarray, kinds: np.ndarray, classes: list, stand: np.ndarray, judge) -> np.ndarray:
    """Which of the crowns look as the register's trees do; kinds: what the mask says of the cell each stands in."""
    ok = judge(looks_at(at)) >= wanted(kinds, classes, cKDTree(stand).query(at)[0])
    print(f"crowns: {(~ok).sum():,} of {len(at):,} look like a lawn or a field")
    return ok


def green_mask(city: Path) -> tuple[dict, np.ndarray, list]:
    """The mask of the city's green, the class of each of its cells (0 none, else 1 + the class) and the classes' names."""
    green = json.loads((city / "veg.json").read_text(encoding="utf-8"))["green"]
    mask = green["mask"]
    return mask, np.frombuffer(gzip.decompress((city / "veg_mask.bin.gz").read_bytes()), np.uint8).reshape(mask["h"], mask["w"]), green["classes"]


def places(mask: dict, i0: int, j0: int, wide: np.ndarray, where: np.ndarray):
    """The crowns of a 'CNP1' grid: row, column, x, z, radius."""
    j, i = np.nonzero((wide > 0) & (wide < 255))
    at = [m0 + (k0 + k - 0.5 + (s + 0.5) / 16) * mask["cell"] for m0, k0, k, s in ((mask["x0"], i0, i, where[j, i] & 15), (mask["z0"], j0, j, where[j, i] >> 4))]
    return j, i, *at, wide[j, i] / 10


def canopy(folder: Path, city: Path, stand: np.ndarray, judge) -> bytes:
    mask, kinds, classes = green_mask(city)
    raw = dense.read(folder / "canopy.bin.gz")
    i0, j0, w, h = struct.unpack_from("<4i", raw, 4)
    wide, where = (np.frombuffer(raw, "u1", w * h, 20 + k * w * h).reshape(h, w).copy() for k in (0, 1))
    j, i, *at = places(mask, i0, j0, wide, where)
    gone = ~(lone(*at, stand) & judged(np.c_[at[0], at[1]], kinds[j0 + j, i0 + i], classes, stand, judge))
    wide[j[gone], i[gone]] = where[j[gone], i[gone]] = 0
    return raw[:20] + wide.tobytes() + where.tobytes()


def clearings(ground: Ground, city: Path) -> np.ndarray:
    """The cells of the map's woods that a house of the City's model stands in: OpenStreetMap draws a wood round a whole
    hamlet, and its roof of leaves would close over the houses."""
    green = json.loads((city / "veg.json").read_text(encoding="utf-8"))["green"]
    mask = green["mask"]
    w, h, cell = mask["w"], mask["h"], mask["cell"]
    wood = np.isin(np.frombuffer(gzip.decompress((city / "veg_mask.bin.gz").read_bytes()), np.uint8), [k + 1 for k, c in enumerate(green["classes"]) if c in ("forest", "wood")])
    room = shapely.buffer(ground.solid, 3.0)
    x0, z0, x1, z1 = np.round((shapely.bounds(room) - [mask["x0"], mask["z0"]] * 2) / cell).astype(int).T
    out = []
    for i, j in np.ndindex(12, 12):                                              # a house up to 190 m long
        k = np.flatnonzero((x0 + i <= x1) & (z0 + j <= z1) & (x0 + i >= 0) & (x0 + i < w) & (z0 + j >= 0) & (z0 + j < h))
        at = (z0[k] + j) * w + x0[k] + i
        k, at = k[wood[at]], at[wood[at]]
        x, z = mask["x0"] + at % w * cell, mask["z0"] + at // w * cell
        out.append(at[shapely.area(shapely.intersection(room[k], shapely.box(x - cell / 2, z - cell / 2, x + cell / 2, z + cell / 2))) > 40])
    return np.unique(np.concatenate(out))


def _window(job):
    return s27_squares.crowns_in(*_window.about, mid=job, reach=WINDOW)


def _about(*about):
    _window.about = about


def outskirts(folder: Path, city: Path, current: dict, stand: np.ndarray, open_: np.ndarray, judge) -> bytes:
    """The crowns past the square s27_squares.py read, wherever there is a picture: not in the woods, which stand as they stand."""
    mask, kinds, classes = green_mask(city)
    sheets = np.array([[int(v) for v in f.stem.split("_")[2:]] for f in PHOTO.glob("1024_*.jpg")])
    side = 2 * WINDOW
    mids = sorted({(int((x * 1024 + dx) // side) * side + WINDOW, int((z * 1024 + dz) // side) * side + WINDOW) for x, z in sheets for dx in (0, 1023) for dz in (0, 1023)})
    mids = [m for m in mids if max(abs(m[0]), abs(m[1])) + WINDOW > s27_squares.REACH]
    w, h = mask["w"], mask["h"]
    wide, where = np.full((h, w), 255, np.uint8), np.zeros((h, w), np.uint8)
    with ProcessPoolExecutor(3, initializer=_about, initargs=(current, folder, s27_squares.lanes_of(), shapely.Polygon())) as pool:
        for i0, j0, a, b in pool.map(_window, mids):
            a, b = a[:h - j0, :w - i0], b[:h - j0, :w - i0]
            at = np.s_[j0:j0 + a.shape[0], i0:i0 + a.shape[1]]
            wide[at], where[at] = np.where(a < 255, a, wide[at]), np.where(a < 255, b, where[at])
    k0, k1 = (int(np.ceil((-s27_squares.REACH - mask[v]) / mask["cell"])) for v in ("x0", "z0"))
    n = 2 * s27_squares.REACH // int(mask["cell"])
    wide[k1:k1 + n, k0:k0 + n] = 255                                             # the other file's
    woods = np.isin(kinds, [k + 1 for k, c in enumerate(classes) if c in ("forest", "wood")])
    woods.reshape(-1)[open_] = False
    wide[woods] = 255
    j, i, *at = places(mask, 0, 0, wide, where)
    gone = ~(lone(*at, stand) & judged(np.c_[at[0], at[1]], kinds[j, i], classes, stand, judge))
    wide[j[gone], i[gone]] = 0
    where[(wide == 0) | (wide == 255)] = 0
    rows, cols = np.flatnonzero((wide < 255).any(1)), np.flatnonzero((wide < 255).any(0))
    a, b, c, d = rows[0], rows[-1] + 1, cols[0], cols[-1] + 1
    print(f"outskirts: {((wide > 0) & (wide < 255)).sum():,} crowns in {len(mids)} windows")
    return b"CNP1" + struct.pack("<4i", c, a, d - c, b - a) + wide[a:b, c:d].tobytes() + where[a:b, c:d].tobytes()


def grounds(name: str, *classes: str):
    """The areas of some classes Overture has, in the map's metres, and what each is called."""
    import pyarrow.parquet as pq
    t = pq.read_table(OVERTURE / f"{name}.parquet", columns=["geometry", "class", "names"])
    t = t.filter(np.isin(np.array(t["class"].to_pylist(), dtype=object), classes))
    shapes = shapely.make_valid(local(t["geometry"].to_pylist()))
    return [(g, (n or {}).get("primary") or "") for g, n in zip(shapes, t["names"].to_pylist(), strict=True) if g.area > 20]


def racecourse() -> dict:
    """The Hipodrom's three rings by name: sand to trot on, sand to train on, and grass to gallop on."""
    rings = {n: g for g, n in grounds("land_use", "track") if n in ("kasačka staza", "trening staza", "galopska staza")}
    rings["trening staza"] = shapely.LineString(rings["trening staza"].exterior.coords).buffer(2.6)        # mapped as the line one rides along; as wide as the photograph shows it
    return rings


def sands() -> bytes:
    rings = racecourse()
    those = [g for g, _ in grounds("land", "beach", "shingle", "sand")] + [rings["kasačka staza"], rings["trening staza"]]
    kinds, sizes, corners = [], [], []
    for g in those:
        for p in shapely.get_parts(shapely.simplify(g, 0.1)):
            if p.geom_type == "Polygon" and p.area > 20:
                for k, ring in enumerate((p.exterior, *p.interiors)):
                    c = np.round(np.asarray(ring.coords)[:-1] * 100).astype(np.int64)
                    kinds.append(2 if k else 4)
                    sizes.append(len(c))
                    corners.append(c)
    print(f"sands: {kinds.count(4)} of them, {sum(g.area for g in those) / 1e4:.1f} ha")
    c = np.diff(np.vstack(corners), axis=0, prepend=0).astype("<i4")
    return b"SQR1" + struct.pack("<2I", len(kinds), len(c)) + packed(np.array(kinds), np.uint8) + np.array(sizes, "<u4").tobytes() + c[:, 0].tobytes() + c[:, 1].tobytes()


def trees(ground: Ground, city: Path, moves: list) -> tuple[bytes, np.ndarray]:
    shapes, about = layer("Stablo")
    at = shapely.get_coordinates(shapely.centroid(shapes))
    kind = np.array([shape_of(a["latinski_naziv"]) for a in about])
    at = np.array([ground.off_road(p, 0.35) for p in at])
    keep = np.array([ground.free(p, 0.2) for p in at])
    print(f"trees: {len(at):,}, {(~keep).sum():,} of them in a house or on a street of the map")
    at, kind = at[keep], kind[keep]
    order = by_place(at)
    at, kind = at[order], kind[order]
    # A tree surveyed twice is one tree.
    i, j = STRtree(shapely.points(at)).query(shapely.points(at), predicate="dwithin", distance=0.6)
    twice = np.unique(j[j > i])
    at, kind = np.delete(at, twice, axis=0), np.delete(kind, twice)
    old = np.frombuffer(dense.read(city / "veg_trees.bin"), "<f4").reshape(-1, 3)[:, [0, 2]].astype(float)
    for k, *move in moves:
        old[k] += move if move[0] is not None else (1e6, 1e6)
    points = shapely.points(at)
    tree = STRtree(points)
    i, _ = tree.query(shapely.points(old), predicate="dwithin", distance=SAME)
    same = np.unique(i)
    every = np.concatenate([at, np.delete(old, same, axis=0)])
    i, j = STRtree(shapely.points(every)).query(points, predicate="dwithin", distance=2 * MOST)
    d = np.hypot(*(at[i] - every[j]).T)
    near = np.full(len(at), np.inf)
    np.minimum.at(near, i[d > 1.0], d[d > 1.0])
    i, j = ground.solid_tree.query(points, predicate="dwithin", distance=MOST)
    wall = np.full(len(at), np.inf)
    np.minimum.at(wall, i, shapely.distance(points[i], ground.solid[j]))
    r = radii(at, np.minimum(np.minimum(MOST, 0.92 * near), np.maximum(wall - 0.3, LEAST)))
    print(f"trees: {len(at):,} stand, for {len(same):,} of the older map's; crowns {np.percentile(r[r > 0], [10, 50, 90]).round(1)} m; "
          + ", ".join(f"{n} {int(((kind & 7) == k).sum()):,}" for k, n in enumerate(("broad", "spruce", "pine", "column"))) + f", dark red {int((kind >= RED).sum()):,}")
    return b"TRE1" + struct.pack("<2I", len(at), len(same)) + columns(at) + packed(np.round(r * 10), np.uint8) + packed(kind, np.uint8) + packed(np.diff(same, prepend=0), "<u4"), at


def parted(blob: bytes) -> tuple[bytes, bytes]:
    """The trees of the opening view, with the list of the older map's they all stand for, and the rest of them for when the
    map stands open."""
    n, many = struct.unpack_from("<2I", blob, 4)
    up = -(-n // 4) * 4
    at = np.stack([np.cumsum(np.frombuffer(blob, "<i4", n, 12 + 4 * n * k)) * 0.05 for k in (0, 1)], 1)
    crown, kind = np.frombuffer(blob, "u1", n, 12 + 8 * n), np.frombuffer(blob, "u1", n, 12 + 8 * n + up)
    x0, z0, x1, z1 = NEAR
    near = (at[:, 0] > x0) & (at[:, 0] < x1) & (at[:, 1] > z0) & (at[:, 1] < z1)
    return tuple(b"TRE1" + struct.pack("<2I", int(on.sum()), k) + columns(at[on]) + packed(crown[on], np.uint8) + packed(kind[on], np.uint8) + same
                 for on, k, same in ((near, many, blob[12 + 8 * n + 2 * up:]), (~near, 0, b"")))


def tone_of(name: str) -> tuple[int, int, int]:
    return DARK_RED[0] if any(w in name for w in DARK_RED[1]) else LEAF


def parks(ground: Ground, old_hedges: np.ndarray) -> bytes:
    floors, laid = layer("Podloga_igralista")
    grounds, _ = layer("Igraliste")
    small = shapely.area(floors) < FLOOR_MOST
    play = np.concatenate([floors[small], grounds[shapely.area(grounds) < FLOOR_MOST]])
    play_tree = STRtree(play)
    points, about = layer("Urbana_oprema")
    things, lost = [], collections.Counter()
    for g, a in zip(points, about, strict=True):
        kind, r = GEAR.get(a["opis_vrste"], (None, 0))
        if kind is None:
            continue
        p = ground.off_road((g.x, g.y), r)
        if not ground.free(p, min(r, 0.3)):
            lost[kind] += 1
            continue
        at = shapely.Point(p)
        mine = play_tree.query(at, predicate="dwithin", distance=6.0 if kind in (BENCH, SEAT) else 1.0)
        own = play[min(mine, key=lambda j: play[j].distance(at) - 1e-4 * play[j].area)] if len(mine) else None
        if kind in (BENCH, SEAT, HOOP) and own is not None and (kind == HOOP or not own.buffer(-1.0).contains(at)):
            c = own.centroid
            turn = np.arctan2(c.y - p[1], c.x - p[0])
        elif own is not None:
            a_, b_ = longest_axis(own)
            turn = np.arctan2(b_[1] - a_[1], b_[0] - a_[0])
        else:
            f = facing(p, ground.walks, ground.walk_tree, 12) or facing(p, ground.cars, ground.car_tree, 25)
            turn = f[0] if f else 0.0
        things.append((p[0], p[1], turn, kind, 0))
    own = np.array(things, float)
    own = own[by_place(own[:, :2])]
    # What lies on the ground: (points, kind, colour, height).
    runs = []
    lines, about = layer("Zivica")
    hedge_tree = STRtree(old_hedges)
    for g, a in zip(lines, about, strict=True):
        near = hedge_tree.query(g, predicate="dwithin", distance=2.0)
        if len(near) and g.intersection(shapely.union_all(shapely.buffer(old_hedges[near], 2.0))).length > 0.5 * g.length:
            continue                                              # OpenStreetMap has it
        for tree, those in ((ground.solid_tree, ground.solid), (ground.road_tree, ground.roads)):
            j = tree.query(g, predicate="intersects")
            if len(j):
                g = g.difference(shapely.union_all(those[j]))
        runs += [(np.asarray(p.simplify(0.12).coords), HEDGE, tone_of(a["hrvatski_naziv"] or ""), 1.1) for p in shapely.get_parts(g) if p.geom_type == "LineString" and p.length > 1]
    for name, kind_ in (("Grmlje", SHRUBS), ("Cvjetnjak", FLOWERS), ("Podloga_igralista", FLOOR)):
        for g, a in zip(*layer(name), strict=True):
            kind = SHRUBS if a.get("opis_tipa") == "trajnice" else kind_
            if kind == FLOOR and (g.area >= FLOOR_MOST or a["opis_vrste_podloge"] not in FLOOR_TONE):
                continue
            word = (a.get("hrvatski_naziv") or "").lower()
            tone = FLOOR_TONE[a["opis_vrste_podloge"]] if kind == FLOOR else tone_of(word)
            high = 0 if kind == FLOOR else 0.45 if kind == FLOWERS else next((h for w, h in HIGH.items() if w in word), 0.8)
            if name == "Cvjetnjak":                               # what comes back every year is green first; then roses, and what is planted anew every season
                tone, high = ((98, 116, 72), 0.5) if kind == SHRUBS else ((166, 40, 54) if a["opis_tipa"] == "ružičnjak" else SEASON[int(a["id_cvjetnjak"]) % len(SEASON)], 0.35)
            for p in ground.clear(g, 3.0 if kind == FLOOR else 0.3):
                runs += [(np.asarray(q.exterior.coords)[:-1], kind, tone, high) for q in plainer(p)]
    # The white rails the City's photograph shows: outside the sand they train on, and outside the grass they gallop on.
    rings = racecourse()
    for name in ("trening staza", "galopska staza"):
        ring = shapely.get_parts(rings[name].buffer(0.4).simplify(0.05))[0].exterior
        runs += [(np.asarray(p.coords), RAIL, (232, 232, 226), 1.1) for p in (substring(ring, a, min(a + 120, ring.length)) for a in np.arange(0, ring.length - 1, 120))]
    runs = [runs[k] for k in by_place(np.array([r[0][0] for r in runs]))]
    names = ("", "", "", "benches", "seats", *[""] * 6, "tables", "swings", "springs", "carousels", "seesaws", "climbers", "slides", "fitness", "towers", "sandboxes", "hoops", "playhouses", "hurdles")
    print("parks: " + ", ".join(f"{n} {int((own[:, 3] == k).sum()):,} (-{lost[k]})" for k, n in enumerate(names) if n))
    print("parks: " + ", ".join(f"{n} {sum(r[1] == k for r in runs):,}" for k, n in ((HEDGE, "hedges"), (SHRUBS, "shrubs"), (FLOWERS, "flower beds"), (FLOOR, "floors"), (RAIL, "stretches of rail"))))
    buf = b"FUR1" + struct.pack("<5I", len(own), sum(len(r[0]) for r in runs), len(runs), 0, 0)
    buf += columns(own[:, :2]) + packed(np.round(own[:, 2] / (2 * np.pi) * 256).astype(int) & 255, np.uint8) + packed(own[:, 3], np.uint8) + packed(own[:, 4], np.uint8)
    buf += columns(np.concatenate([r[0] for r in runs])) + packed(np.array([len(r[0]) for r in runs]), "<u2") + packed(np.array([r[1] for r in runs]), np.uint8)
    return buf + np.array([[*r[2], round(r[3] * 10)] for r in runs], np.uint8).tobytes()


def hedges_of(path: Path) -> np.ndarray:
    """The hedges a furniture.bin.gz has, as lines."""
    raw = dense.read(path)
    n, pts, lines = struct.unpack_from("<3I", raw, 4)
    o = 24 + 8 * n + 3 * (-(-n // 4) * 4)
    x, z = (np.cumsum(np.frombuffer(raw, "<i4", pts, o + 4 * pts * k)) * 0.05 for k in (0, 1))
    o += 8 * pts
    counts = np.frombuffer(raw, "<u2", lines, o)
    kind = np.frombuffer(raw, "u1", lines, o + -(-2 * lines // 4) * 4)
    ends = np.cumsum(counts)
    return np.array([shapely.LineString(np.c_[x, z][e - c:e]) for e, c, k in zip(ends, counts, kind, strict=True) if k == HEDGE and c > 1], dtype=object)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--fetch", action="store_true", help="read the City's layers anew")
    ap.add_argument("--only", nargs="*", default=(), help="write these files alone: parks canopy ...")
    args = ap.parse_args(argv)
    if args.fetch:
        RAW.mkdir(parents=True, exist_ok=True)
        for name in LAYERS:
            rows = fetch(name)
            (RAW / f"{name}.json").write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
            print(f"{name}: {len(rows):,}", flush=True)
        refine(("Podloga_igralista", "Igraliste", "Zivica", "Grmlje", "Cvjetnjak"))
    current = json.loads((DATA / "current.json").read_text())
    folder, city = DATA / current["streets_version"], DATA / current["version"]
    doc = json.loads((folder / "streets.json").read_text(encoding="utf-8"))
    ground = Ground(folder, city, doc)
    grown, stand = trees(ground, city, doc["trees"])
    n = len(stand)
    judge = taught(stand, np.frombuffer(grown, "u1", n, 12 + 8 * n) / 10, np.frombuffer(dense.read(city / "veg_trees.bin"), "<f4").reshape(-1, 3)[:, [0, 2]].astype(float))
    open_ = clearings(ground, city)
    print(f"clearings: {len(open_):,} cells of the woods with a house in them")
    for name, make in (("city_trees.bin.gz", lambda: parted(grown)[0]), ("city_trees_far.bin.gz", lambda: parted(grown)[1]), ("clearings.bin.gz", lambda: b"CLR1" + struct.pack("<I", len(open_)) + packed(np.diff(open_, prepend=0), "<u4")), ("sands.bin.gz", sands), ("canopy.bin.gz", lambda: canopy(folder, city, stand, judge)),
                       ("outskirts.bin.gz", lambda: outskirts(folder, city, current, stand, open_, judge)), ("parks.bin.gz", lambda: parks(ground, hedges_of(folder / "furniture.bin.gz")))):
        if args.only and name.split(".")[0] not in args.only:
            continue
        buf = make()
        (DATA / name).write_bytes(gzip.compress(buf, 9, mtime=0))
        print(f"{name}: {(DATA / name).stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
