"""Today's streets and houses of the city's box, out of Overture's open parquet files on S3 (OpenStreetMap and others).

Only the pages that touch the box are read, by HTTP ranges: some 900 MB of 400 GB, a minute or two. The map's own extract
of OpenStreetMap kept a way's class and no more; what it takes to tell a passage from a mistake (tunnel=building_passage,
covered, building=roof, the pedestrian squares) is in here.

    uv run --with pyarrow python -m pipeline.overture --release 2026-12-16.0 --out data/raw/overture
"""
from __future__ import annotations

import argparse
import io
import re
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from . import city

HOST = "https://overturemaps-us-west-2.s3.amazonaws.com/"
WANT = {
    "segment": ("transportation", ["id", "geometry", "subtype", "class", "subclass", "road_flags", "level_rules", "access_restrictions"]),
    "building": ("buildings", ["id", "geometry", "sources", "class"]),
    "land_use": ("base", ["id", "geometry", "class", "names", "surface", "source_tags"]),
    # the trees one by one, with their kinds and sizes where somebody wrote them down
    "land": ("base", ["id", "geometry", "subtype", "class", "names", "source_tags"]),
    # what stands in the streets: tram platforms, shelters, benches, lamps, statues
    "infrastructure": ("base", ["id", "geometry", "subtype", "class", "names", "surface", "height", "source_tags"]),
}


def get(url: str, span: tuple[int, int] | None = None) -> bytes:
    head = {"Range": f"bytes={span[0]}-{span[1]}"} if span else {}
    with urllib.request.urlopen(urllib.request.Request(url, headers=head), timeout=120) as r:
        return r.read()


class Remote(io.RawIOBase):
    """A file on the server, as pyarrow wants one: read where it is asked to."""

    def __init__(self, key: str, size: int):
        self.key, self.size, self.at = key, size, 0

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.at

    def seek(self, offset, whence=0):
        self.at = offset + (0 if whence == 0 else self.at if whence == 1 else self.size)
        return self.at

    def read(self, n=-1):
        n = self.size - self.at if n < 0 else min(n, self.size - self.at)
        if n <= 0:
            return b""
        out = get(HOST + self.key, (self.at, self.at + n - 1))
        self.at += len(out)
        return out


def in_box(file: tuple[str, int], columns: list[str]):
    import pyarrow.compute as pc
    import pyarrow.parquet as pq
    west, south, east, north = city.BOX_WGS84
    q = pq.ParquetFile(Remote(*file))
    meta = q.metadata
    at = {meta.row_group(0).column(i).path_in_schema: i for i in range(meta.num_columns)}
    groups = []
    for g in range(meta.num_row_groups):
        def bound(name, g=g):
            return meta.row_group(g).column(at[f"bbox.{name}"]).statistics
        if bound("xmin").min < east and bound("xmax").max > west and bound("ymin").min < north and bound("ymax").max > south:
            groups.append(g)
    if not groups:
        return None
    t = q.read_row_groups(groups, columns=[*columns, "bbox"])
    b = t["bbox"].combine_chunks()
    keep = pc.and_(pc.and_(pc.less(pc.struct_field(b, "xmin"), east), pc.greater(pc.struct_field(b, "xmax"), west)),
                   pc.and_(pc.less(pc.struct_field(b, "ymin"), north), pc.greater(pc.struct_field(b, "ymax"), south)))
    return t.filter(keep).drop_columns(["bbox"])


def main(argv=None):
    import pyarrow as pa
    import pyarrow.parquet as pq
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--release", required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--only", nargs="*", choices=list(WANT), default=list(WANT))
    args = ap.parse_args(argv)
    args.out.mkdir(parents=True, exist_ok=True)
    for kind, (theme, columns) in ((k, WANT[k]) for k in args.only):
        prefix = f"release/{args.release}/theme={theme}/type={kind}/"
        listing = get(f"{HOST}?list-type=2&prefix={prefix}").decode()
        files = list(zip(re.findall("<Key>(.*?)</Key>", listing), map(int, re.findall("<Size>(.*?)</Size>", listing)), strict=True))
        with ThreadPoolExecutor(16) as pool:
            found = [t for t in pool.map(lambda f, c=columns: in_box(f, c), files) if t is not None and t.num_rows]
        table = pa.concat_tables(found)
        pq.write_table(table, args.out / f"{kind}.parquet")
        print(f"{kind}: {table.num_rows:,} rows of {len(files)} files", flush=True)


if __name__ == "__main__":
    main()
