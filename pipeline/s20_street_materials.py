"""What the real look walks on: granite, asphalt and grass close up, and the dirt of years over them.

    uv run python -m pipeline.s20_street_materials

No photograph is used: every surface is grown from noise with a fixed seed, so that it tiles, ships under the project's own
licence and comes out the same every time. Two sheets of 2 x 2 squares, SIZE pixels and SPAN metres each: colour, and
relief (the normal's east and south in red and green, roughness in blue). web/carpet.js lays the slabs, joints and
kerbs over them, and turns each slab's grain its own way, so nobody sees the square come round again.

  granite | asphalt
  grass   | dirt: red stains, green cracks, blue spots (chewing gum, drips), read as numbers and not as a colour
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

SIZE = 512
SPAN = {"granite": 1.6, "asphalt": 1.6, "grass": 1.6, "dirt": 9.0}
OUT = Path("web/models")


def noise(rng: np.random.Generator, slope: float, low: float = 0.0, n: int = SIZE) -> np.ndarray:
    """Noise that tiles: white noise whose spectrum falls with `slope`; nothing coarser than `low` waves a tile. Mean 0, deviation 1."""
    f = np.hypot(*np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n))
    w = np.where(f > max(low, 0.5), np.maximum(f, 1.0) ** (-slope), 0.0)
    a = np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n))) * w).real
    return (a - a.mean()) / a.std()


def cells(rng: np.random.Generator, count: int, n: int = SIZE, k: int = 2, warp: np.ndarray | None = None):
    """A tiling Voronoi pattern: for every pixel the distances to its k nearest seeds and the nearest one's number."""
    seeds = rng.random((count, 2)) * n
    y, x = np.mgrid[0:n, 0:n].astype(float)
    if warp is not None:
        x, y = x + warp[0], y + warp[1]
    d, i = cKDTree(seeds, boxsize=n).query(np.c_[x.ravel() % n, y.ravel() % n], k=k)
    return d.reshape(n, n, k), i.reshape(n, n, k)[..., 0]


def relief(h: np.ndarray, metres: float) -> tuple[np.ndarray, np.ndarray]:
    """The slopes east and south of a height field in millimetres."""
    px = metres * 1000 / h.shape[0]
    return (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px), (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px)


def mix(a, b, t):
    return a + (b - a) * np.clip(t, 0, 1)[..., None]


def srgb(h: str) -> np.ndarray:
    v = np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)


def granite(rng):
    d, i = cells(rng, 26000)
    r = rng.random(26000)[i]
    c = np.where(r[..., None] < 0.46, srgb("b7b0a6"), np.where(r[..., None] < 0.80, srgb("938d86"), np.where(r[..., None] < 0.92, srgb("bfae9c"), srgb("4d4a48"))))
    c = c * (0.90 + 0.20 * rng.random(26000)[i])[..., None]
    c = gaussian_filter(c, (0.55, 0.55, 0), mode="wrap")
    broad = noise(rng, 1.6, 1)
    c = c * (1 + 0.055 * broad)[..., None]
    pits = np.clip(noise(rng, 0.7, 12) - 1.9, 0, 1)            # what the frost broke out
    c = c * (1 - 0.45 * pits)[..., None]
    h = 0.16 * r + 0.25 * noise(rng, 1.2, 4) - 1.4 * pits
    rough = 0.62 - 0.12 * (r > 0.92) + 0.05 * noise(rng, 1.4, 2) + 0.2 * pits
    return c, gaussian_filter(h, 0.7, mode="wrap"), rough


def asphalt(rng):
    n = 15000
    d, i = cells(rng, n)
    size = rng.random(n)[i]
    stone = np.clip((d[..., 1] - d[..., 0]) / 2.1 - 0.10, 0, 1) * (size > 0.20)                    # 1 well inside a stone, 0 in the bitumen
    tone = rng.random(n)[i][..., None]
    colour = np.where(tone < 0.55, srgb("77736e"), np.where(tone < 0.82, srgb("8f8a82"), np.where(tone < 0.93, srgb("5c5a59"), srgb("a69a8a"))))
    c = mix(np.broadcast_to(srgb("4a4a4b"), colour.shape), colour, stone * (0.55 + 0.45 * size))
    broad = noise(rng, 1.7, 1)
    c = c * (1 + 0.07 * broad + 0.05 * noise(rng, 0.6, 20))[..., None]
    h = 1.5 * stone * (0.5 + 0.5 * size) + 0.5 * noise(rng, 1.4, 3)
    return c, gaussian_filter(h, 0.8, mode="wrap"), 0.86 - 0.16 * stone + 0.03 * broad


def grass(rng):
    """Blades, one over the other, the later the higher: each a bent stroke with its lit and its shaded side."""
    n = SIZE
    c = np.broadcast_to(srgb("2b2a17"), (n, n, 3)).copy()
    h = np.zeros((n, n))
    clump = noise(rng, 1.5, 2)
    px = n / SPAN["grass"]
    green, straw = [srgb(k) for k in ("4a5c27", "5c6e30", "3d5122", "6d7a3a", "54662c")], [srgb(k) for k in ("9a8d58", "857a48")]
    count = 21000
    for k in range(count):
        x, y = rng.random(2) * n
        thick = clump[int(y) % n, int(x) % n]
        if rng.random() > 0.72 + 0.18 * thick:
            continue
        a, bend, long = rng.random() * 6.283, rng.normal(0, 0.9), rng.uniform(0.022, 0.060) * px * (1 + 0.18 * thick)
        t = np.linspace(0, 1, 14)
        bx, by = x + long * t * np.cos(a + bend * t), y + long * t * np.sin(a + bend * t)
        tone = straw[rng.integers(0, 2)] if rng.random() < 0.13 else green[rng.integers(0, 5)]
        up = k / count
        light = (0.34 + 0.66 * up) * rng.uniform(0.8, 1.15) * (0.62 + 0.38 * t)
        for side in (0, 1):
            ix, iy = (bx + side * np.sin(a) * 0.9).astype(int) % n, (by - side * np.cos(a) * 0.9).astype(int) % n
            c[iy, ix] = tone * (light * (1.12 if side else 0.86))[:, None]
            h[iy, ix] = 6 + 16 * up + 6 * np.sin(np.pi * t)
    return gaussian_filter(c, (0.45, 0.45, 0), mode="wrap"), gaussian_filter(h, 0.9, mode="wrap"), np.full((n, n), 0.72)


def dirt(rng):
    n = SIZE
    stains = 0.5 + 0.17 * noise(rng, 1.9, 1) + 0.06 * noise(rng, 1.1, 6)
    warp = (7 * noise(rng, 1.8, 2) + 1.6 * noise(rng, 1.0, 12), 7 * noise(rng, 1.8, 2) + 1.6 * noise(rng, 1.0, 12))
    d, i = cells(rng, 34, warp=warp)
    gap = d[..., 1] - d[..., 0]
    live = noise(rng, 1.8, 1) > 0.15                            # a crack runs a while and gives out
    cracks = np.clip(1.25 - gap / 1.1, 0, 1) * gaussian_filter(live.astype(float), 6, mode="wrap")
    spots = np.zeros((n, n))
    y, x = np.mgrid[0:n, 0:n]
    for _ in range(330):
        cx, cy, r = *(rng.random(2) * n), rng.uniform(0.7, 1.9)
        dx, dy = (x - cx + n / 2) % n - n / 2, (y - cy + n / 2) % n - n / 2
        spots = np.maximum(spots, np.clip(r + 0.6 - np.hypot(dx, dy * rng.uniform(0.8, 1.2)), 0, 1) * rng.uniform(0.4, 1.0))
    return np.stack([np.clip(stains, 0, 1), cracks, spots], 2), None, None


def main() -> None:
    sheet = {}
    for k, (name, make) in enumerate((("granite", granite), ("asphalt", asphalt), ("grass", grass), ("dirt", dirt))):
        c, h, rough = make(np.random.default_rng(20261226 + k))
        if h is None:
            sheet[name] = c, np.dstack([np.full(c.shape[:2], 0.5)] * 3)
            continue
        c = np.clip(c, 0, 1)
        c = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - 0.055)
        gx, gz = relief(h, SPAN[name])
        sheet[name] = c, np.dstack([0.5 - 0.5 * np.clip(gx, -1, 1), 0.5 - 0.5 * np.clip(gz, -1, 1), np.clip(rough, 0, 1)])
    for part, file, quality in ((0, "street-colour.webp", 82), (1, "street-relief.webp", 86)):
        a = np.vstack([np.hstack([sheet["granite"][part], sheet["asphalt"][part]]), np.hstack([sheet["grass"][part], sheet["dirt"][part]])])
        Image.fromarray(np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)).save(OUT / file, quality=quality, method=6)
        print(file, f"{(OUT / file).stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
