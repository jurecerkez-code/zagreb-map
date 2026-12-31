"""The country round the city: Zagorje behind Medvednica, Samobor's hills, Turopolje, as far as the haze lets one see.

The City's photograph and model end at the border, and the map used to end there in plain air. Here is what lies behind it:
heights from Copernicus' GLO-30 and one cloudless Sentinel-2 day, on a net that is fine at the border and wide at the horizon.

The net is a product of two axes. Within the ground's own grid (terrain.bin.gz) its lines run 240 m apart, on the grid's
nodes; past it every step is GROW times the last. The picture is laid out by the net's lines and not by metres (a texel's
place in it is a line's number), so it is fine where the net is. Squares deep inside the city are left out, and those at its
edge are parted into 3 x 3, with the heights of the ground's own grid, so that the two meet.

country.bin.gz (little-endian):
  u32 magic 'HFC1', u32 nx, u32 nz, u32 fine      the lines along x and z, the squares that are parted
  f32 x[nx], f32 z[nz]                            the lines, metres in the map's frame
  u8  kind[(nz-1) * (nx-1)]                       0 none, 1 whole, 2 parted; padded to four bytes
  i16 h[nz * nx]                                  decimetres, each the difference to the one before it in its row
  i16 part[fine * 16]                             a parted square's 4 x 4 nodes (z, then x): decimetres over the plane
                                                  between its corners
country-2048.avif, country-1024.avif: the picture; the second is for phones.

    python -m pipeline.s44_country v1          needs data/raw/dem/glo30_*.tif; reads Sentinel-2 from its open bucket
"""
import argparse
import gzip
import io
import json
import os
import struct
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

from . import city, terrain

WEB = Path("web") / "data"
DEM = Path("data") / "raw" / "dem"
MAGIC = 0x31434648            # 'HFC1' read as a little-endian u32
STEP, GROW, MORE = 240.0, 1.06, 40      # metres between lines at the city; how the steps grow; how many past it, each way
PARTS = 3                     # a parted square's cells along a side
SUNK = 8.0                    # metres: how far it lies under the city's own ground
SCENE = "S2A_33T{tile}_20230815_0_L2A"
SOURCE = "/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/33/T/{tile}/2023/8/{scene}/TCI.tif"


def axis(first: float, last: float) -> np.ndarray:
    """The lines from first to last every STEP metres, and MORE on either side, each step GROW times the one before."""
    mid = first + STEP * np.arange(int(np.ceil((last - first) / STEP)) + 1)
    out = np.cumsum(STEP * GROW ** np.arange(1, MORE + 1))
    return np.concatenate([first - out[::-1], mid, mid[-1] + out])


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def dem_mean(x: np.ndarray, z: np.ndarray, size: float) -> np.ndarray:
    """Copernicus' heights at the points in the map's frame, each a mean over a square of size metres."""
    import rasterio
    from rasterio.warp import transform
    out = np.full(x.shape, np.nan)
    lon, lat = transform("EPSG:3765", "EPSG:4326", (x + city.ORIGIN[0]).ravel(), (city.ORIGIN[1] - z).ravel())
    lon, lat = np.array(lon).reshape(x.shape), np.array(lat).reshape(x.shape)
    for f in sorted(DEM.glob("glo30_*.tif")):
        with rasterio.open(f) as s:
            step = max(1, int(round(size / 30 / 2)))
            a = s.read(1, out_shape=(s.height // step, s.width // step), resampling=rasterio.enums.Resampling.average)
            if size > 60:
                a = ndimage.uniform_filter(a, 3)
            b = s.bounds
            i = (lon - b.left) / (b.right - b.left) * a.shape[1] - 0.5
            j = (b.top - lat) / (b.top - b.bottom) * a.shape[0] - 0.5
            here = (lon >= b.left) & (lon < b.right) & (lat > b.bottom) & (lat <= b.top)
            out[here] = ndimage.map_coordinates(a, [j[here], i[here]], order=1, mode="nearest")
    return out - city.DATUM_M


def heights(t: dict, xs: np.ndarray, zs: np.ndarray):
    """kind (nz-1, nx-1), h (nz, nx) and part (fine, 16), in metres."""
    g, own = t["grid"], t["h"].astype(np.float64)
    inside = np.zeros((g.nz, g.nx), bool)
    land = t["cls"] != terrain.OUTSIDE
    for dj in (0, 1):
        for di in (0, 1):
            inside[dj:g.nz - 1 + dj, di:g.nx - 1 + di] |= land
    deep = ndimage.distance_transform_edt(np.pad(inside, 1))[1:-1, 1:-1] * g.cell      # metres into the city
    off = ndimage.distance_transform_edt(~inside) * g.cell                             # and out of it
    X, Z = np.meshgrid(xs, zs)
    steps = np.maximum(np.gradient(xs)[None, :], np.gradient(zs)[:, None])
    far = np.full(X.shape, np.nan)
    for size in (120, 240, 480, 960, 1920, 3840):
        pick = (steps > size * 1.4) | (size == 120)
        far[pick] = dem_mean(X[pick], Z[pick], size)
    # A line every two kilometres misses most summits, and the skyline is made of them: a node far out stands as high as the
    # highest of the five places round it, by half.
    wide = steps > 2 * STEP
    top = far[wide]
    for dx, dz in ((0.3, 0.3), (-0.3, 0.3), (0.3, -0.3), (-0.3, -0.3)):
        top = np.fmax(top, dem_mean(X[wide] + dx * steps[wide], Z[wide] + dz * steps[wide], 240))
    far[wide] += 0.5 * (top - far[wide])
    far = np.where(np.isfinite(far), far, np.nanmedian(far))

    def at(field, x, z, order=1):
        return ndimage.map_coordinates(field, [(z - g.z0) / g.cell, (x - g.x0) / g.cell], order=order, mode="nearest")

    def past(x, z):
        """Metres out of the city, also beyond the ground's grid."""
        cx, cz = np.clip(x, g.x0, g.x0 + (g.nx - 1) * g.cell), np.clip(z, g.z0, g.z0 + (g.nz - 1) * g.cell)
        return at(off, cx, cz) + np.hypot(x - cx, z - cz)

    def ground(x, z, dem):
        """The city's own ground up to its edge and a little past it, then the satellite's."""
        w = 1 - smooth((past(x, z) - 200) / 1500)
        # the two disagree by a few metres (one of them sees woods and roofs): the difference dies away outwards
        h = np.where(w > 0, at(own, x, z), 0)
        return np.where(w > 0, dem + (h - dem) * w, dem) - SUNK * smooth(at(deep, x, z) / 160) * (w > 0)

    h = ground(X, Z, far)
    nz, nx = h.shape
    # of a square: how deep in the city its shallowest corner lies, and how far out its nearest
    P, D = past(X, Z), np.where(past(X, Z) > 0, 0, at(deep, X, Z))

    def four(a):
        return np.stack([a[:-1, :-1], a[:-1, 1:], a[1:, :-1], a[1:, 1:]])

    regular = (np.diff(xs)[None, :] < STEP * 1.01) & (np.diff(zs)[:, None] < STEP * 1.01)
    kind = np.ones((nz - 1, nx - 1), np.uint8)
    kind[four(D).min(0) > 520] = 0
    # what the city's edge crosses, and the squares next to those
    edge = (four(P).min(0) < STEP) & (four(D).min(0) < STEP) & regular
    kind[(kind == 1) & edge] = 2
    js, is_ = np.nonzero(kind == 2)
    f = np.arange(PARTS + 1) / PARTS
    v, u = np.meshgrid(f, f, indexing="ij")
    x = xs[is_][:, None, None] + u * np.diff(xs)[is_][:, None, None]
    z = zs[js][:, None, None] + v * np.diff(zs)[js][:, None, None]
    a, b, c, d = (q[js, is_][:, None, None] for q in four(h))
    plane = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v
    part = ground(x, z, dem_mean(x, z, 60)) - plane
    # along a side shared with a whole square: the straight line between the corners, so that no crack opens
    whole = np.pad(kind, 1) != 2
    part[whole[js, is_ + 1], 0] = 0
    part[whole[js + 2, is_ + 1], -1] = 0
    part[whole[js + 1, is_], :, 0] = 0
    part[whole[js + 1, is_ + 2], :, -1] = 0
    part[:, [0, 0, -1, -1], [0, -1, 0, -1]] = 0
    return kind, h, part.reshape(-1, (PARTS + 1) ** 2)


def pack(xs, zs, kind, h, part) -> bytes:
    dm = np.round(h * 10).astype(np.int32)
    delta = np.diff(dm, axis=1, prepend=0).astype("<i2")
    head = struct.pack("<4I", MAGIC, len(xs), len(zs), len(part))
    k = kind.tobytes()
    return head + xs.astype("<f4").tobytes() + zs.astype("<f4").tobytes() + k + bytes(-len(k) % 4) + delta.tobytes() + np.round(part * 10).astype("<i2").tobytes()


def seen(xs, zs, size: int) -> np.ndarray:
    """Sentinel-2's true colours on the net's lines, size x size texels, 0 to 255."""
    import rasterio
    from rasterio.transform import from_origin
    from rasterio.vrt import WarpedVRT
    os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")
    cell = 20.0
    x0, x1, z0, z1 = xs[0], xs[-1], zs[0], zs[-1]
    w, hh = int((x1 - x0) / cell), int((z1 - z0) / cell)
    big = np.zeros((3, hh, w), np.uint8)
    for tile in ("XM", "WM", "XL", "WL"):
        with rasterio.open(SOURCE.format(tile=tile, scene=SCENE.format(tile=tile))) as s, \
                WarpedVRT(s, crs="EPSG:3765", resampling=rasterio.enums.Resampling.average, src_nodata=0, nodata=0, width=w, height=hh,
                          transform=from_origin(x0 + city.ORIGIN[0], city.ORIGIN[1] - z0, cell, cell)) as v:
            a = v.read()
            some = a.max(0) > 0
            big[:, some] = a[:, some]
            print(tile, f"{some.mean():.2f} of the picture", flush=True)
    # one texel's place is a line's number; far out it covers many of the picture's, so read from the picture's own pyramid
    n = (np.arange(size) + 0.5) / size
    tx, tz = np.interp(n * (len(xs) - 1), np.arange(len(xs)), xs), np.interp(n * (len(zs) - 1), np.arange(len(zs)), zs)
    X, Z = np.meshgrid(tx, tz)
    span = np.maximum(np.gradient(tx)[None, :], np.gradient(tz)[:, None]) / cell
    out, level = np.zeros((3, size, size), np.float32), np.clip(np.log2(np.maximum(span, 1)), 0, 6)
    pyramid = [big.astype(np.float32)]
    for _ in range(7):
        a = pyramid[-1]
        a = a[:, :a.shape[1] // 2 * 2, :a.shape[2] // 2 * 2]
        pyramid.append((a[:, ::2, ::2] + a[:, 1::2, ::2] + a[:, ::2, 1::2] + a[:, 1::2, 1::2]) / 4)
    lo = np.floor(level).astype(int)
    for k in range(7):
        p, c = pyramid[k], cell * 2 ** k
        share = np.where(lo == k, 1 - (level - lo), 0) + np.where(lo + 1 == k, level - lo, 0)
        if share.max() <= 0:
            continue
        at = [(Z - z0) / c - 0.5, (X - x0) / c - 0.5]
        for ch in range(3):
            out[ch] += share * ndimage.map_coordinates(p[ch], at, order=1, mode="nearest")
    return out


def like_the_citys(pic: np.ndarray, ours: np.ndarray, theirs: np.ndarray) -> np.ndarray:
    """The satellite's colours as the City's photograph would have them: means and spreads of the land both saw, matched
    by the one linear map that does it with the least change (Monge and Kantorovich)."""
    a, b = theirs.reshape(3, -1), ours.reshape(3, -1)
    ma, mb, ca, cb = a.mean(1), b.mean(1), np.cov(a), np.cov(b)

    def root(m, p=0.5):
        w, v = np.linalg.eigh(m)
        return v @ np.diag(np.maximum(w, 1e-6) ** p) @ v.T

    s = root(ca)
    m = root(ca, -0.5) @ root(s @ cb @ s) @ root(ca, -0.5)
    print("colour map\n", m.round(2), "means", ma.round(), "->", mb.round())
    return np.clip(np.tensordot(m, pic - ma[:, None, None], 1) + mb[:, None, None], 0, 255)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="s44_country")
    ap.add_argument("version")
    args = ap.parse_args(argv)
    current = json.loads((WEB / "current.json").read_text())
    out = WEB / "country" / args.version
    if out.exists():
        raise SystemExit(f"{out} is there already: published data is not written over")
    t = terrain.unpack(gzip.decompress((WEB / current["streets_version"] / "terrain.bin.gz").read_bytes()))
    g = t["grid"]
    xs, zs = axis(g.x0, g.x0 + (g.nx - 1) * g.cell), axis(g.z0, g.z0 + (g.nz - 1) * g.cell)
    kind, h, part = heights(t, xs, zs)
    raw = pack(xs, zs, kind, h, part)
    print(f"{len(xs)} x {len(zs)} lines, {xs[0] / 1000:.0f} to {xs[-1] / 1000:.0f} km and {zs[0] / 1000:.0f} to {zs[-1] / 1000:.0f} km; "
          f"{(kind == 1).sum():,} whole squares, {(kind == 2).sum():,} parted, {2 * (kind == 1).sum() + 2 * PARTS ** 2 * (kind == 2).sum():,} triangles; heights {h.min():.0f} to {h.max():.0f} m")

    size = 2048
    pic = seen(xs, zs, size)
    ground = np.asarray(Image.open(WEB / current["version"] / "ground_rgb.webp").convert("RGB")).astype(np.float32).transpose(2, 0, 1)
    n = (np.arange(size) + 0.5) / size
    tx, tz = np.interp(n * (len(xs) - 1), np.arange(len(xs)), xs), np.interp(n * (len(zs) - 1), np.arange(len(zs)), zs)
    TX, TZ = np.meshgrid(tx, tz)
    gi, gj = (TX - g.x0) / g.cell, (TZ - g.z0) / g.cell
    within = (gi > 1) & (gj > 1) & (gi < g.nx - 2) & (gj < g.nz - 2)
    land = t["cls"] == terrain.LAND
    deep = ndimage.distance_transform_edt(land) * g.cell
    d = np.where(within, ndimage.map_coordinates(deep, [gj, gi], order=1, mode="nearest"), 0)
    ring = (d > 120) & (d < 3000)
    sat = np.stack([ndimage.gaussian_filter(c, 1.0) for c in pic])[:, ring]
    our = np.stack([ndimage.map_coordinates(c, [gj[ring], gi[ring]], order=1) for c in ground])
    pic = like_the_citys(pic, our, sat)
    # nothing is drawn deep inside the city: there the picture runs out into its own mean
    hide = ndimage.zoom(np.pad((kind == 0).astype(np.float32), ((0, 1), (0, 1)), mode="edge"), size / np.array([len(zs), len(xs)]), order=0)[:size, :size] > 0.5
    core = ndimage.binary_erosion(hide, iterations=12)
    soft = np.stack([ndimage.gaussian_filter(np.where(core, 0, c), 40) / np.maximum(ndimage.gaussian_filter((~core).astype(np.float32), 40), 1e-3) for c in pic])
    pic = np.where(core, np.where(np.isfinite(soft), soft, 80), pic).clip(0, 255).astype(np.uint8)
    out.mkdir(parents=True)
    (out / "country.bin.gz").write_bytes(gzip.compress(raw, 9, mtime=0))
    img = Image.fromarray(pic.transpose(1, 2, 0))
    for px, q in ((2048, 62), (1024, 60)):
        b = io.BytesIO()
        img.resize((px, px), Image.LANCZOS).save(b, "AVIF", quality=q, speed=3)
        (out / f"country-{px}.avif").write_bytes(b.getvalue())
    for f in sorted(out.iterdir()):
        print(f, f"{f.stat().st_size:,}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
