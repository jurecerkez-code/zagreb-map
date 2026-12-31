"""The same bytes, packed closer: a file's numbers sorted by kind and told as steps from one to the next, before gzip.

A tile is a run of arrays (web/tile.js), and gzip sees them as text: x beside z, a high byte beside a low one, every
corner of a house written out from the tile's edge. Here each column stands by itself, each number is the step from the
one before it, and low and high bytes lie apart. gzip then takes a third less of the city, and web/dense.js puts back
every byte where it was: nothing is rounded and nothing else of the map has to know.

'DNS1', u32 length unpacked, u32 sections; a section is u8 kind, u8 bytes a number, u8 numbers a row, u8 1 for steps (2 for
numbers that are steps already), u32 rows.
kind 0: bytes as they are. kind 1: rows of numbers. kind 2: the roofs of `rows` buildings, as tile.js reads them.
"""
import gzip
import struct
from pathlib import Path

import numpy as np

MAGIC = b"DNS1"
STEP = {1: (np.int8, np.uint8), 2: (np.int16, np.uint16), 4: (np.int32, np.uint32)}


def column(a: np.ndarray, steps: int) -> bytes:
    """One column: steps (or the numbers) with their sign moved to the lowest bit, then all first bytes, all second ones, ..."""
    size = a.dtype.itemsize
    signed, plain = STEP[size]
    a = a.astype(plain)
    if steps:
        d = np.diff(a, prepend=plain(0)).astype(signed) if steps == 1 else a.astype(signed)
        a = ((d << 1) ^ (d >> (8 * size - 1))).astype(plain)
    return np.frombuffer(a.astype(f"<u{size}").tobytes(), np.uint8).reshape(-1, size).T.tobytes()


class Packer:
    def __init__(self, data: bytes):
        self.data, self.at, self.head, self.body = data, 0, [], []

    def rows(self, size: int, wide: int, n: int, steps: int = 1) -> np.ndarray:
        a = np.frombuffer(self.data, f"<u{size}", n * wide, self.at).reshape(n, wide)
        self.head.append(struct.pack("<4BI", 1, size, wide, steps, n))
        self.body += [column(a[:, i], steps) for i in range(wide)]
        self.at += a.nbytes
        return a

    def raw(self, n: int) -> None:
        if n:
            self.head.append(struct.pack("<4BI", 0, 1, 1, 0, n))
            self.body.append(self.data[self.at:self.at + n])
            self.at += n

    def even(self) -> None:
        self.raw(-self.at % 4)

    def roofs(self, n: int) -> None:
        """roofStart and every building's roof: u32 corners, i16 x, z, u16 y, u32 triangles, u16 corner numbers."""
        d, start = self.data, np.frombuffer(self.data, "<u4", n + 1, self.at)
        base, corners, tris, xz, y, idx = self.at + 4 * (n + 1), [], [], [], [], []
        for s in start[:-1].tolist():
            at = base + s
            nv, = struct.unpack_from("<I", d, at)
            corners.append(nv)
            nt = 0
            if nv:
                xz.append(np.frombuffer(d, "<u2", 2 * nv, at + 4).reshape(-1, 2))
                y.append(np.frombuffer(d, "<u2", nv, at + 4 + 4 * nv))
                q = (at + 4 + 6 * nv + 3) & ~3
                nt, = struct.unpack_from("<I", d, q)
                idx.append(np.frombuffer(d, "<u2", 3 * nt, q + 4))
            tris.append(nt)
        self.head.append(struct.pack("<4BI", 2, 2, 1, 1, n))
        self.body += [column(np.array(corners, np.uint32), False), column(np.array(tris, np.uint32), False)]
        if xz:
            p = np.concatenate(xz)
            self.body += [column(p[:, 0], True), column(p[:, 1], True), column(np.concatenate(y), True), column(np.concatenate(idx), True)]
        self.at = base + int(start[-1])

    def done(self) -> bytes:
        self.raw(len(self.data) - self.at)
        return MAGIC + struct.pack("<II", len(self.data), len(self.head)) + b"".join(self.head) + b"".join(self.body)


def tile(b: bytes) -> bytes:
    """A tile of the city, v1, v2 or v3 (web/tile.js parse)."""
    p = Packer(b)
    n_b, n_p, n_r, n_v = struct.unpack_from("<4I", b, 4)
    p.raw(28)
    for size, wide, n, steps in ((4, 1, n_b, 1), (2, 1, n_b, 0), (1, 1, n_b, 0), (1, 1, n_b, 0), (1, 1, n_b, 0), (2, 1, n_b, 1), (4, 1, n_b, 0),
                                 (4, 1, n_b, 0), (4, 1, n_b + 1, 1), (4, 1, n_p, 0), (4, 1, n_p + 1, 1), (4, 1, n_r + 1, 1), (1, 1, n_r, 0), (2, 2, n_v, 1)):
        p.rows(size, wide, n, bool(steps))
        p.even()
    if b[:4] == b"HFH2":
        p.roofs(n_b)
    if b[:4] == b"HFH3":
        wings = p.rows(1, 1, n_p, 0)
        p.even()
        p.rows(2, 8, int(wings.sum()), 2)
    return p.done()


def table(b: bytes, *columns: tuple[int, bool]) -> bytes:
    """Records of one length, u16 or u32 or u8 fields told as (bytes, steps): each field becomes a column of its own."""
    size = sum(c[0] for c in columns)
    n, rest = divmod(len(b), size)
    if rest:
        raise ValueError(f"{len(b)} bytes are no whole records of {size}")
    a = np.frombuffer(b, np.uint8).reshape(n, size)
    head = [struct.pack("<4BI", 3, w, len(columns), s, n) for w, s in columns]
    body, at = [], 0
    for w, s in columns:
        body.append(column(np.frombuffer(a[:, at:at + w].tobytes(), f"<u{w}"), s))
        at += w
    return MAGIC + struct.pack("<II", len(b), len(head)) + b"".join(head) + b"".join(body)


def roads(bits: bytes, cls: np.ndarray, quarters: np.ndarray, points: list[np.ndarray]) -> bytes:
    """Some of the ways, on the grid of decimetres (web/compact-data.js decodeRoads3): 'ZGR3', u32 ways, u32 points, u32 bytes
    of `bits`, the bits, then u8 class, u8 quarter metres of width, u16 points of each way, i32 x, z of its first point and
    i16 dx, dz to every further one."""
    first = np.array([p[0] for p in points], "<i4").reshape(-1, 2)
    on = np.concatenate([np.diff(p, axis=0) for p in points])
    if len(on) and np.abs(on).max() > 32767:
        raise ValueError("a street's points lie more than 3.2 km apart")
    n, bits = len(points), bits + b"\0" * (-len(bits) % 4)
    p = Packer(struct.pack("<4s3I", b"ZGR3", n, n + len(on), len(bits)) + bits + cls.astype("u1").tobytes() + quarters.astype("u1").tobytes()
               + np.array([len(q) for q in points], "<u2").tobytes() + first.tobytes() + on.astype("<i2").tobytes())
    p.raw(16 + len(bits) + 2 * n)
    p.rows(2, 1, n, 0)
    p.rows(4, 2, n, 1)
    p.rows(2, 2, len(on), 2)
    return p.done()


def meshes(b: bytes) -> bytes:
    """A baked model (web/trg.js parseMeshes)."""
    p = Packer(b)
    n, = struct.unpack_from("<I", b, 4)
    counts = struct.unpack_from(f"<{2 * n}I", b, 8)
    p.raw(8 + 8 * n)
    for nv, ni in zip(counts[::2], counts[1::2], strict=True):
        p.rows(2, 4, nv)
        p.rows(1, 4, nv)
        p.rows(2, 1, ni)
        p.even()
    return p.done()


def read(path) -> bytes:
    """A file of a data version as it was before it was packed: gzip taken off, columns back in their rows. A name without
    .gz also finds the packed file that took its place."""
    path = Path(path)
    if not path.exists() and path.suffix != ".gz":
        path = path.with_name(path.name + ".gz")
    b = path.read_bytes()
    return undense(gzip.decompress(b) if path.suffix == ".gz" else b)


def undense(b: bytes) -> bytes:
    """What web/dense.js does: the bytes as they were. A file that is not dense comes back as it is."""
    if b[:4] != MAGIC:
        return b
    size, sections = struct.unpack_from("<II", b, 4)
    at, out, fields = 12 + 8 * sections, [], []

    def back(w: int, n: int, steps: int) -> np.ndarray:
        nonlocal at
        signed, plain = STEP[w]
        a = np.frombuffer(np.frombuffer(b, np.uint8, n * w, at).reshape(w, n).T.tobytes(), f"<u{w}").astype(plain)
        at += n * w
        if steps:
            d = (a >> 1).astype(signed) ^ -(a & 1).astype(signed)
            a = (np.cumsum(d, dtype=signed) if steps == 1 else d).astype(plain)
        return a.astype(f"<u{w}")

    for s in range(sections):
        kind, w, wide, steps, n = struct.unpack_from("<4BI", b, 12 + 8 * s)
        if kind == 0:
            out.append(b[at:at + n])
            at += n
        elif kind == 1:
            out.append(np.stack([back(w, n, steps) for _ in range(wide)], -1).tobytes())
        elif kind == 3:
            fields.append(np.frombuffer(back(w, n, steps).tobytes(), np.uint8).reshape(n, w))
        else:
            corners, tris = back(4, n, False), back(4, n, False)
            nv, nt = int(corners.sum()), int(tris.sum())
            x, z, y, idx = (back(2, m, True) for m in (nv, nv, nv, 3 * nt)) if nv else [np.zeros(0, "<u2")] * 4
            xz, starts, body, i, j, end = np.stack([x, z], -1), [0], [], 0, 0, 0
            for c, t in zip(corners.tolist(), tris.tolist(), strict=True):
                one = struct.pack("<I", c)
                if c:
                    one += xz[i:i + c].tobytes() + y[i:i + c].tobytes()
                    one += b"\0" * (-len(one) % 4) + struct.pack("<I", t) + idx[j:j + 3 * t].tobytes()
                    one += b"\0" * (-len(one) % 4)
                    i, j = i + c, j + 3 * t
                body.append(one)
                end += len(one)
                starts.append(end)
            out += [np.array(starts, "<u4").tobytes(), *body]
    if fields:
        out.append(np.concatenate(fields, 1).tobytes())
    got = b"".join(out)
    if len(got) != size or at != len(b):
        raise ValueError(f"a dense file came out {len(got)} bytes of {size}")
    return got
