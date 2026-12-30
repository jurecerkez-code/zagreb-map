"""The stadium Maksimir from above: web/models/maksimir.webp, the picture web/stadium.js lays over its stands.

The City's orthophoto shows every seat of the stadium, the words laid in white ones and the covers over the east stand,
but it leans: a row 34 m up is drawn some 8 m beside where it stands. With the stands' own heights (the City's 3D model,
the same numbers as in web/stadium.js) each point is read where the camera drew it, so that one picture seen from above
fits the stands and the ground between them. The stands' shadows of that morning are lifted, because the map casts its own.

    uv run python -m pipeline.s28_maksimir
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates

from . import city, true_ortho as true
from .s18_zagreb_ortho_tiles import RAW, WMS, fetched

X0, Z0, SIDE_M, PX = 3038.0, -741.0, 262.144, 2048          # the picture's corner and side, metres in the map's frame
CAMERA = (2832.0, -1497.0)                                   # the photograph over the stadium is that one's (true_ortho.CAMERAS)
# The stands: the front line, the back line (west to east or north to south alike), and the heights over the pitch.
STANDS = [
    ([(3093.5, -665.3), (3205.5, -699.4)], [(3088.8, -680.2), (3201.1, -714.7)], 7.0, 14.6),       # north, lower and upper
    ([(3088.8, -680.2), (3201.1, -714.7)], [(3082.5, -701.2), (3194.2, -735.3)], 20.4, 33.7),
    ([(3093.0, -645.3), (3131.5, -521.3)], [(3071.6, -638.9), (3109.8, -514.5)], 5.7, 15.7),       # west
    ([(3071.6, -638.9), (3109.8, -514.5)], [(3050.5, -632.3), (3089.0, -508.3)], 20.6, 34.4),
    ([(3213.5, -681.9), (3251.6, -558.5)], [(3250.2, -693.5), (3288.5, -569.5)], 6.6, 24.3),       # east
    ([(3154.0, -503.4), (3161.4, -500.9), (3173.2, -497.6), (3184.5, -496.7), (3199.3, -498.2), (3213.4, -503.6), (3227.5, -511.5), (3236.0, -519.2), (3243.4, -529.2)],
     [(3146.7, -487.9), (3157.6, -484.0), (3168.5, -480.7), (3188.0, -479.1), (3200.2, -480.4), (3215.0, -484.8), (3228.0, -490.6), (3240.0, -499.4), (3258.5, -520.2)], 4.6, 13.2),
]


def heights() -> np.ndarray:
    """How high each point of the picture stands over the pitch."""
    out = np.zeros((PX, PX), np.float32)
    k = PX / SIDE_M
    for front, back, low, top in STANDS:
        for i in range(len(front) - 1):
            a, b, c, d = (np.array(p) for p in (front[i], front[i + 1], back[i + 1], back[i]))
            im = Image.new("L", (PX, PX))
            ImageDraw.Draw(im).polygon([tuple((p - (X0, Z0)) * k) for p in (a, b, c, d)], fill=1)
            zz, xx = np.nonzero(np.asarray(im))
            p = np.stack([xx + 0.5, zz + 0.5], 1) / k + (X0, Z0)
            # How far from the front line to the back one: the two distances' share.
            def off(p, a, b):
                t = (b - a) / np.hypot(*(b - a))
                return np.abs((p[:, 0] - a[0]) * t[1] - (p[:, 1] - a[1]) * t[0])
            f, r = off(p, a, b), off(p, d, c)
            out[zz, xx] = low + (top - low) * f / np.maximum(f + r, 1e-3)
    return out


def main() -> None:
    e, n = city.ORIGIN[0] + X0, city.ORIGIN[1] - Z0
    # A margin, since what stands high is drawn outside its own place.
    m, k = 16.384, PX / SIDE_M
    px = round((SIDE_M + 2 * m) * k)
    box = f"{e - m:.3f},{n - SIDE_M - m:.3f},{e + SIDE_M + m:.3f},{n + m:.3f}"
    photo = true.linear(np.asarray(Image.open(fetched(RAW / "maksimir.jpg", WMS.format(px=px, box=box))).convert("RGB")))
    high = heights()
    zz, xx = np.mgrid[0:PX, 0:PX].astype(np.float32)
    x, z = X0 + (xx + 0.5) / k, Z0 + (zz + 0.5) / k
    at = [(z + high * (z - CAMERA[1]) / true.FLYING - Z0 + m) * k - 0.5, (x + high * (x - CAMERA[0]) / true.FLYING - X0 + m) * k - 0.5]
    out = np.stack([map_coordinates(photo[..., c], at, order=1, mode="nearest") for c in range(3)], -1)
    # In a stand's shadow: something between here and the sun stands higher than the ray.
    shade = np.zeros((PX, PX), bool)
    sx, sz = true.SHADOW[12]
    for up in np.arange(0.5, 34, 0.5):
        i, j = np.clip(zz - sz * up * k, 0, PX - 1).astype(int), np.clip(xx - sx * up * k, 0, PX - 1).astype(int)
        shade |= high[i, j] > high + up + 0.6
    dark = shade & (gaussian_filter(out.mean(-1), 6) < 0.05)
    w = gaussian_filter(dark.astype(np.float32), 2)[..., None]
    out *= 1 + (true.LIFT - 1) * w * 0.8
    Image.fromarray(true.srgb(true.tone(out))).save(Path("web/models/maksimir.webp"), quality=74, method=6)


if __name__ == "__main__":
    main()
