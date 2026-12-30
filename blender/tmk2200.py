"""The TMK 2200 (Crotram: Koncar and TZV Gredelj), Zagreb's low-floor tram, modelled for the map and the drive.

    pip install bpy            # Blender as a Python module, 5.x
    python blender/tmk2200.py --out web/models --render docs/img

What is measured and what is modelled. From the maker's leaflet and the vehicle's data sheet: 32 m long, 2.3 m wide,
five sections on four joints, three bogies under the first, third and fifth section, a 350 mm floor, one driving
direction (so six doors, all on the right), metre gauge. The section split, the panel lines, the cab's curvature and
the interior are modelled by eye to those numbers; no maker's drawing was used.

Blender's frame here: x forward, y left, z up, z = 0 on the rail head. The exporter turns it into glTF's y-up, where
x stays forward and the doors' side is +z, the map's own convention (web/tram-model.js).

Output, one file each:
  tmk2200.glb.gz      four section nodes (the second serves as the fourth), joint, bogie, cab, pantograph; six
                      materials; an ambient-occlusion atlas. Quantised, read by web/glb.js.
  tmk2200-far.glb.gz  the same sections as shells of a few dozen faces, for the fleet in the distance
"""
from __future__ import annotations

import argparse
import gzip
import json
import math
import struct
import sys
from pathlib import Path

import bpy  # noqa: I001  (bmesh and mathutils exist only once bpy is in)
import bmesh
import numpy as np
from mathutils import Matrix, Vector

W2 = 1.15                         # half the 2.3 m width
END, SUSP, MID, GAP = 6.9, 6.3, 3.6, 0.5
CENTRE = {"front": 12.55, "second": 5.45, "middle": 0.0, "fourth": -5.45, "rear": -12.55}
LENGTH = {"front": END, "second": SUSP, "middle": MID, "fourth": SUSP, "rear": END}
BOGIES = (11.75, 0.0, -11.75)
NOSE = 1.22                       # how far the cab's face runs ahead of the straight wall
SILL, HEAD = 1.02, 2.62           # the window band
FLOOR = 0.35

# Body side, bottom to roof centre: (height, half width).
PROFILE = [(0.18, 1.07), (0.38, 1.13), (0.70, 1.148), (1.02, 1.15), (1.80, 1.142), (2.62, 1.115), (2.84, 1.085),
           (3.00, 1.03), (3.14, 0.93), (3.24, 0.78), (3.30, 0.55), (3.33, 0.0)]

# name: (linear-ish sRGB hex, metal, rough, final material)
MATS = {
    "blue": ("#0c52a0", 0.0, 0.30, "gloss"), "blue_deep": ("#083a78", 0.0, 0.34, "gloss"),
    "black": ("#0b0d10", 0.0, 0.16, "gloss"), "silver": ("#c5cad0", 0.0, 0.40, "gloss"),
    "white": ("#eef1f4", 0.0, 0.40, "gloss"),
    "roof": ("#9aa1a8", 0.0, 0.70, "matte"), "unit": ("#b7bcc2", 0.0, 0.62, "matte"),
    "grille": ("#3b4147", 0.0, 0.80, "matte"), "rubber": ("#17191c", 0.0, 0.85, "matte"),
    "under": ("#1d1f22", 0.0, 0.90, "matte"), "steel": ("#8b9097", 0.0, 0.45, "matte"),
    "tyre": ("#5d6268", 0.0, 0.40, "matte"),
    "floor": ("#4a4f55", 0.0, 0.85, "matte"), "lining": ("#d9dbdb", 0.0, 0.75, "matte"),
    "seat": ("#24508c", 0.0, 0.90, "matte"), "shell": ("#8b9299", 0.0, 0.55, "matte"),
    "pole": ("#e8b21c", 0.0, 0.45, "matte"), "dash": ("#2c3035", 0.0, 0.80, "matte"),
    "dash_top": ("#1e2125", 0.0, 0.92, "matte"), "button": ("#c33a2c", 0.0, 0.50, "matte"),
    "glass": ("#0e1a22", 0.0, 0.06, "glass"), "wind": ("#13242e", 0.0, 0.05, "wind"),
    "head": ("#ffffff", 0.0, 0.3, "lamp"), "tail": ("#ff0000", 0.0, 0.3, "lamp"),
    "amber": ("#ff9500", 0.0, 0.3, "lamp"), "strip": ("#00ff00", 0.0, 0.3, "lamp"),
    "screen": ("#0000ff", 0.0, 0.3, "lamp"), "go": ("#28e070", 0.0, 0.3, "lamp"),
    "sign": ("#000000", 0.0, 0.3, "sign"), "sign_in": ("#ff0000", 0.0, 0.3, "sign"), "panel": ("#ffffff", 0.0, 0.5, "panel"),
    "desk": ("#000000", 0.0, 0.3, "panel"),
}
FINAL = ["gloss", "matte", "glass", "wind", "lamp", "sign", "panel"]


def table(name: str) -> dict:
    """PLAN and RAIL of web/tram-plan.js: strict JSON inside, so the seats of the model and of its passengers are one list."""
    text = (Path(__file__).resolve().parent.parent / "web" / "tram-plan.js").read_text()
    at = text.index("{", text.index(f"export const {name} ="))
    return json.JSONDecoder().raw_decode(text[at:])[0]


PLAN, RAIL = table("PLAN"), table("RAIL")
BOX_IN, BOX_TOP = 0.43, 0.775      # the housings over the wheels: how far from the middle of the car they begin, how high they stand


def lin(hex_: str) -> tuple[float, float, float]:
    c = [int(hex_[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


def half_width(z: float) -> float:
    for (z0, y0), (z1, y1) in zip(PROFILE[:-1], PROFILE[1:], strict=True):
        if z <= z1:
            return y0 + (y1 - y0) * max(0.0, (z - z0) / (z1 - z0))
    return 0.0


def levels(a: float, b: float) -> list[float]:
    return [a, *[z for z, _ in PROFILE if a + 1e-4 < z < b - 1e-4], b]


class Part:
    """Faces by named material, welded and shaded once at the end."""

    def __init__(self, name: str) -> None:
        self.name, self.bm, self.mats = name, bmesh.new(), {}
        self.uv = self.bm.loops.layers.uv.new("sign")

    def mat(self, name: str) -> int:
        return self.mats.setdefault(name, len(self.mats))

    def face(self, pts, mat: str, smooth: bool = False, uvs=None):
        if len({tuple(round(c, 5) for c in p) for p in pts}) < 3:
            return None
        f = self.bm.faces.new([self.bm.verts.new(p) for p in pts])
        f.material_index, f.smooth = self.mat(mat), smooth
        if uvs:
            for loop, uv in zip(f.loops, uvs, strict=True):
                loop[self.uv].uv = uv
        return f

    def wall(self, side: int, x0: float, x1: float, z0: float, z1: float, mat: str, inset: float = 0.0,
             inner: bool = False, smooth: bool = True) -> None:
        """A strip of the body side between two heights, following the profile. side -1 is the doors' side."""
        zs = levels(z0, z1)
        for a, b in zip(zs[:-1], zs[1:], strict=True):
            ya, yb = side * (half_width(a) - inset), side * (half_width(b) - inset)
            q = [(x0, ya, a), (x1, ya, a), (x1, yb, b), (x0, yb, b)]
            if (side > 0) != inner:
                q.reverse()
            self.face(q, mat, smooth)

    def box(self, c, s, mat: str, bevel: float = 0.0, rot: Matrix | None = None, taper: float = 1.0) -> None:
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            k = taper if v.co.z > 0 else 1.0
            v.co = Vector((v.co.x * s[0] * k, v.co.y * s[1] * k, v.co.z * s[2]))
        if bevel:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect="EDGES", profile=0.5)
        self._merge(bm, c, mat, rot, smooth=bool(bevel))

    def cyl(self, c, r: float, h: float, mat: str, axis: str = "z", seg: int = 10, r2: float | None = None,
            caps: bool = True) -> None:
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=caps, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
        rot = {"z": Matrix(), "x": Matrix.Rotation(math.pi / 2, 4, "Y"), "y": Matrix.Rotation(math.pi / 2, 4, "X")}[axis]
        self._merge(bm, c, mat, rot, smooth=True)

    def rod(self, a, b, r: float, mat: str, seg: int = 6) -> None:
        a, b = Vector(a), Vector(b)
        d = b - a
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=False, segments=seg, radius1=r, radius2=r, depth=d.length)
        self._merge(bm, (a + b) / 2, mat, d.to_track_quat("Z", "Y").to_matrix().to_4x4(), smooth=True)

    def _merge(self, bm, c, mat, rot, smooth) -> None:
        m = self.mat(mat)
        t = Matrix.Translation(Vector(c)) @ (rot if rot is not None else Matrix())
        ids = {}
        for v in bm.verts:
            ids[v] = self.bm.verts.new(t @ v.co)
        for f in bm.faces:
            g = self.bm.faces.new([ids[v] for v in f.verts])
            g.material_index, g.smooth = m, smooth
        bm.free()

    def done(self, x: float = 0.0):
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=0.0004)
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for n in self.mats:
            me.materials.append(material(n))
        ob = bpy.data.objects.new(self.name, me)
        ob.location.x = x
        bpy.context.collection.objects.link(ob)
        return ob


def material(name: str):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    colour, metal, rough, final = MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*lin(colour), 1)
    p.inputs["Metallic"].default_value, p.inputs["Roughness"].default_value = metal, rough
    if final == "gloss":
        p.inputs["Coat Weight"].default_value = 0.6
        p.inputs["Coat Roughness"].default_value = 0.06
    if final in ("glass", "wind"):
        p.inputs["Alpha"].default_value = 0.62 if final == "glass" else 0.30
    if final == "lamp":
        glow = {"head": ("#fff4dc", 5), "tail": ("#ff1a10", 3), "amber": ("#ff8a10", 2), "strip": ("#fff6e6", 3),
                "screen": ("#6fc3ff", 1.2), "go": ("#28e070", 1.5)}[name]
        p.inputs["Emission Color"].default_value = (*lin(glow[0]), 1)
        p.inputs["Emission Strength"].default_value = glow[1]
        p.inputs["Base Color"].default_value = (*lin(glow[0]), 1)
    return m


KIT: dict = {}                    # what blender/tmk_inside.py puts in place of the plain lining, leaves and fittings


# ---------- the body side ----------
def window(p: Part, side: int, x0: float, x1: float) -> None:
    """A bonded pane: a black border flush with the wall, the glass a centimetre behind it."""
    m, a, b = 0.045, SILL, HEAD
    p.wall(side, x0, x1, a, a + m, "black")
    p.wall(side, x0, x1, b - m, b, "black")
    p.wall(side, x0, x0 + m, a + m, b - m, "black")
    p.wall(side, x1 - m, x1, a + m, b - m, "black")
    p.wall(side, x0 + m, x1 - m, a + m, b - m, "glass", inset=0.012)


def door(p: Part, side: int, x0: float, x1: float, leaves: int) -> None:
    z0, z1, d = 0.30, 2.46, 0.045
    p.wall(side, x0, x1, 0.18, z0, "rubber")
    p.wall(side, x0, x1, z1, HEAD, "black")
    ys = [side * (half_width(z) - d) for z in (z0, z1)]
    yo = [side * half_width(z) for z in (z0, z1)]
    for x, s in ((x0, 1), (x1, -1)):                       # the jambs, and the header and the step
        q = [(x, yo[0], z0), (x, ys[0], z0), (x, ys[1], z1), (x, yo[1], z1)]
        p.face(q if s * side < 0 else q[::-1], "rubber")
    q = [(x0, yo[1], z1), (x1, yo[1], z1), (x1, ys[1], z1), (x0, ys[1], z1)]
    p.face(q if side > 0 else q[::-1], "rubber")
    q = [(x0, yo[0], z0), (x1, yo[0], z0), (x1, ys[0], z0), (x0, ys[0], z0)]
    p.face(q[::-1] if side > 0 else q, "steel")
    w = (x1 - x0) / leaves
    for k in range(leaves):
        a, b, m = x0 + k * w + 0.012, x0 + (k + 1) * w - 0.012, 0.075
        g0, g1 = 0.56, 2.36
        p.wall(side, a, b, z0, g0, "blue", d)
        p.wall(side, a, b, g1, z1, "blue", d)
        p.wall(side, a, a + m, g0, g1, "blue", d)
        p.wall(side, b - m, b, g0, g1, "blue", d)
        p.wall(side, a + m, b - m, g0, g1, "glass", d + 0.014)
        r = 0.011                                            # its rubber edge, a hair short of the other leaf's: welded, they could not part
        p.wall(side, a - r, a, z0, z1, "rubber", d + 0.004)
        p.wall(side, b, b + r, z0, z1, "rubber", d + 0.004)
        # the leaf from inside, and its edges: it slides out along the wall when the door opens (web/tram-model.js)
        e = d + 0.036
        if "leaf" in KIT:
            KIT["leaf"](p, side, (a, b, z0, z1), (a + m, b - m, g0, g1), e, d + 0.014, k)
        else:
            for u0, u1, v0, v1 in ((a, b, z0, g0), (a, b, g1, z1), (a, a + m, g0, g1), (b - m, b, g0, g1)):
                p.wall(side, u0, u1, v0, v1, "shell", e, inner=True)
        for x, s in ((a - r, -1), (b + r, 1)):
            y0, y1 = [[side * (half_width(z) - t) for z in (z0, z1)] for t in (d + 0.004, e)]
            q = [(x, y0[0], z0), (x, y1[0], z0), (x, y1[1], z1), (x, y0[1], z1)]
            p.face(q if s * side > 0 else q[::-1], "rubber")
        if "leaf" not in KIT:
            hx = b - 0.05 if k % 2 == 0 else a + 0.05        # the grab rail by the closing edge, inside
            p.rod((hx, side * (W2 - 0.14), 0.85), (hx, side * (W2 - 0.14), 1.75), 0.016, "pole")


def side_wall(p: Part, side: int, x0: float, x1: float, bays, doors, wheels) -> None:
    """bays: window edges along the wall; doors: (centre, width, leaves); wheels: bogie centres under this section."""
    cuts = sorted({x0, x1, *[c + s * w / 2 for c, w, _ in doors for s in (-1, 1)]})
    for a, b in zip(cuts[:-1], cuts[1:], strict=True):
        d = next((d for d in doors if abs((a + b) / 2 - d[0]) < d[1] / 2), None)
        if d:
            door(p, side, a, b, d[2])
            continue
        edges = [a, *[x for x in bays if a + 0.35 < x < b - 0.35], b]
        for e0, e1 in zip(edges[:-1], edges[1:], strict=True):
            window(p, side, e0, e1)
        low = sorted({a, b, *[min(b, max(a, c + s * 1.32)) for c in wheels for s in (-1, 1)]})
        for e0, e1 in zip(low[:-1], low[1:], strict=True):
            if e1 - e0 < 1e-4:
                continue
            over = any(abs((e0 + e1) / 2 - c) < 1.32 for c in wheels)
            if over:                                        # the bogie's apron: cut higher, so the wheels show
                p.wall(side, e0, e1, 0.52, SILL, "blue")
                p.wall(side, e0, e1, 0.46, 0.52, "rubber", 0.01)
            else:
                p.wall(side, e0, e1, 0.38, SILL, "blue")
                p.wall(side, e0, e1, 0.18, 0.38, "blue_deep")
    p.wall(side, x0, x1, HEAD, 2.66, "silver")               # the thin bright line over the glass
    p.wall(side, x0, x1, 2.66, 3.00, "blue")
    p.wall(side, x0, x1, 3.00, 3.33, "roof")
    solid = [(a, b) for a, b in zip(cuts[:-1], cuts[1:], strict=True)
             if not any(abs((a + b) / 2 - c) < w / 2 for c, w, _ in doors)]
    KIT.get("lining", lining)(p, side, x0, x1, [[a, *[x for x in bays if a + 0.35 < x < b - 0.35], b] for a, b in solid])


def lining(p: Part, side: int, x0: float, x1: float, solid) -> None:
    """The wall from inside, facing in: under the sill and over the glass, the posts between the panes and the sill's ledge.
    solid: for each stretch between the doors the edges of its panes."""
    for edges in solid:
        a, b = edges[0], edges[-1]
        p.wall(side, a, b, FLOOR, 0.52, "shell", 0.066, inner=True)
        p.wall(side, a, b, 0.52, 0.535, "rubber", 0.072, inner=True)
        p.wall(side, a, b, 0.535, SILL, "lining", 0.06, inner=True)
        for e in edges:
            q = min(max(e, a + 0.045), b - 0.045)
            p.box((q, side * (W2 - 0.052), (SILL + HEAD) / 2), (0.085, 0.045, HEAD - SILL + 0.02), "lining", 0.010)
        p.box(((a + b) / 2, side * (W2 - 0.082), SILL + 0.004), (b - a, 0.052, 0.034), "shell", 0.010)
        for e0, e1 in zip(edges[:-1], edges[1:], strict=True):
            if e1 - e0 > 1.1:                                # the hinged upper light of the longer panes
                p.box(((e0 + e1) / 2, side * (half_width(2.16) - 0.030), 2.16), (e1 - e0 - 0.09, 0.030, 0.036), "black", 0.006)
    p.wall(side, x0, x1, HEAD - 0.07, HEAD + 0.02, "lining", 0.06, inner=True)


def turned(x: float, y: float, face: float):
    """From a seat's own metres (ahead, to its left, up) to the section's."""
    c, n = math.cos(math.radians(face)), math.sin(math.radians(face))
    return lambda u, v, z: (x + u * c - v * n, y + u * n + v * c, z)


def seat(p: Part, x: float, y: float, face: float) -> None:
    """One moulded seat: a grey shell with a dished, upholstered front, on the axis (x, y), looking `face` degrees from ahead."""
    front = [(0.205, 0.772), (0.226, 0.812), (0.205, 0.840), (0.11, 0.838), (0.0, 0.826), (-0.12, 0.826), (-0.178, 0.856), (-0.202, 0.93),
             (-0.220, 1.05), (-0.246, 1.22), (-0.272, 1.38), (-0.288, 1.462), (-0.304, 1.488)]
    back = [(0.198, 0.752), (0.02, 0.785), (-0.17, 0.788), (-0.232, 0.845), (-0.258, 1.03), (-0.290, 1.25), (-0.322, 1.46), (-0.318, 1.488)]
    ys, to = [-0.212, -0.178, -0.09, 0.09, 0.178, 0.212], turned(x, y, face)

    def at(k, w):
        dx, z = front[k]
        edge = max(0.0, (abs(w) - 0.09) / 0.122) ** 2
        lean = min(1.0, max(0.0, (z - 0.85) / 0.12))             # the pan's edges rise, the back's come forward
        return to(dx + 0.030 * edge * lean, w, z + 0.020 * edge * (1 - lean))

    for k in range(len(front) - 1):
        for a, b in zip(ys[:-1], ys[1:], strict=True):
            cloth = abs(a + b) / 2 < 0.18 and 0 < k < len(front) - 2
            p.face([at(k, a), at(k, b), at(k + 1, b), at(k + 1, a)], "seat" if cloth else "shell", True)
    for (x0, z0), (x1, z1) in zip(back[:-1], back[1:], strict=True):
        p.face([to(x0, 0.205, z0), to(x0, -0.205, z0), to(x1, -0.205, z1), to(x1, 0.205, z1)], "shell", True)
    for s in (-1, 1):                                            # the rim that joins the two
        w = s * ys[-1]
        for k in range(len(front) - 1):
            t0, t1 = k / (len(front) - 1) * (len(back) - 1), (k + 1) / (len(front) - 1) * (len(back) - 1)
            b0, b1 = (tuple(back[int(t)][c] + (back[min(int(t) + 1, len(back) - 1)][c] - back[int(t)][c]) * (t % 1) for c in (0, 1)) for t in (t0, t1))
            q = [at(k, w), at(k + 1, w), to(b1[0], s * 0.205, b1[1]), to(b0[0], s * 0.205, b0[1])]
            p.face(q if s > 0 else q[::-1], "shell", True)


def strap(p: Part, x: float, y: float, z: float) -> None:
    """A hand strap on the rail at height z."""
    p.box((x, y, z - 0.085), (0.026, 0.006, 0.17), "rubber")
    c, r = Vector((x, y, z - 0.225)), 0.058
    pts = [(0, 0.062), (0.052, 0.045), (0.060, -0.02), (0.040, -0.058), (-0.040, -0.058), (-0.060, -0.02), (-0.052, 0.045)]
    ring = [c + Vector((a * r / 0.06, 0, b * r / 0.06)) for a, b in pts]
    for a, b in zip(ring, ring[1:] + ring[:1], strict=True):
        p.rod(a, b, 0.0085, "shell", 5)


def interior(p: Part, name: str, x0: float, x1: float, doors=(), signs=()) -> None:
    """The inside of section `name` as web/tram-plan.js lays it out; doors: (centre, width) on the right."""
    plan = PLAN[name]
    p.face([(x0, -1.08, FLOOR), (x1, -1.08, FLOOR), (x1, 1.08, FLOOR), (x0, 1.08, FLOOR)], "floor")
    # The ceiling across: a flat middle, a step, the light's diffuser, a cove down to the wall over the windows.
    half = [(0.0, 2.945), (0.40, 2.945), (0.415, 2.915), (0.45, 2.912), (0.60, 2.885), (0.64, 2.872), (0.80, 2.835), (0.93, 2.765), (1.01, 2.67), (1.048, 2.56)]
    for s in (-1, 1):
        for k, ((y0, z0), (y1, z1)) in enumerate(zip(half[:-1], half[1:], strict=True)):
            q = [(x0, s * y0, z0), (x1, s * y0, z0), (x1, s * y1, z1), (x0, s * y1, z1)]
            p.face(q[::-1] if s > 0 else q, "strip" if k == 3 else "lining", True)
    n = max(1, round((x1 - x0) / 1.6))
    for k in range(n):                                       # the air outlets down the middle
        cx = x0 + (k + 0.5) * (x1 - x0) / n
        p.box((cx, 0, 2.944), (0.62, 0.34, 0.012), "shell", 0.004)
        for j in range(5):
            p.box((cx, -0.12 + 0.06 * j, 2.936), (0.56, 0.018, 0.008), "rubber")
    for s in (-RAIL["y"], RAIL["y"]):                        # the rails overhead, on hangers, with straps
        p.rod((x0 + 0.12, s, RAIL["h"]), (x1 - 0.12, s, RAIL["h"]), 0.017, "pole", 8)
        m = max(2, round((x1 - x0) / 1.9))
        for k in range(m + 1):
            hx = x0 + 0.12 + k * (x1 - x0 - 0.24) / m
            p.rod((hx, s, RAIL["h"]), (hx, s, 2.90), 0.013, "pole", 6)
        k = x0 + 0.62
        while k < x1 - 0.4:
            strap(p, k, s, RAIL["h"] + 0.002)
            k += RAIL["step"]
    over = [w for w in plan["wheels"]]
    for a, b in over:                                        # the low floor's price: a housing over each pair of wheels, and the seats on it
        for s in (-1, 1):
            p.box(((a + b) / 2, s * (BOX_IN + 1.07) / 2, (FLOOR + BOX_TOP) / 2), (b - a, 1.07 - BOX_IN, BOX_TOP - FLOOR), "shell", 0.035)
            p.box(((a + b) / 2, s * 1.025, (BOX_TOP + SILL) / 2), (b - a, 0.10, SILL - BOX_TOP), "shell", 0.012)
    for x, y, face in plan["seats"]:
        seat(p, x, y, face)
        to = turned(x, y, face)
        if any(a < x < b for a, b in over):
            continue
        wall = math.copysign(1.0, y)                         # hung from the wall on a beam, one leg to the floor: the floor runs on under it
        for u in (-0.06, 0.10):
            q = to(u, 0, 0)
            p.rod((q[0], wall * 1.06, 0.742), (q[0], y - wall * 0.17, 0.742), 0.016, "steel", 5)
        if abs(y) < 0.6 or abs(y) > 0.75 and not any(abs(o[0] - x) < 0.01 and abs(o[1]) < 0.6 and o[1] * y > 0 for o in plan["seats"]):
            q = to(0.02, 0, 0)                               # the hand hold on the aisle's shoulder of the backrest
            p.rod((q[0], y, FLOOR), (q[0], y, 0.745), 0.020, "steel", 6)
            v = -math.copysign(0.232, y) * math.cos(math.radians(face))
            for a, b in (((-0.262, 1.20), (-0.300, 1.32)), ((-0.300, 1.32), (-0.330, 1.50)), ((-0.330, 1.50), (-0.322, 1.545))):
                p.rod(to(a[0], v, a[1]), to(b[0], v, b[1]), 0.011, "pole", 6)
            p.rod(to(-0.322, v, 1.545), to(-0.322, v * 0.25, 1.545), 0.011, "pole", 6)
    for x, y in plan["poles"]:
        p.rod((x, y, FLOOR), (x, y, 2.90), 0.018, "pole", 10)
        for z in (FLOOR + 0.012, 2.888):
            p.cyl((x, y, z), 0.036, 0.024, "shell", seg=10)
    for c, w in doors:
        # the yellow edge of the step, the panel over the door with the line's map
        p.face([(c - w / 2, -1.07, FLOOR + .003), (c + w / 2, -1.07, FLOOR + .003), (c + w / 2, -0.99, FLOOR + .003), (c - w / 2, -0.99, FLOOR + .003)], "pole")
        y, z = -1.012, 2.60                                  # it hangs a hand's breadth clear of the ceiling's cove
        q = [(-0.46, 0.0, 0.0), (0.46, 0.0, 0.0), (0.46, 0.080, 0.130), (-0.46, 0.080, 0.130)]
        p.face([(c + a, y + b, z + h) for a, b, h in q][::-1], "white")
        for k, m in enumerate(("button", "blue", "pole")):
            a, b = 0.030 + 0.026 * k, 0.040 + 0.026 * k
            p.face([(c + u, y + 0.004 + v * 0.615, z + v) for u, v in ((-0.42, a), (0.42, a), (0.42, b), (-0.42, b))][::-1], m)
        # beside it, on a pole: a pane that keeps the draught off the seats, the validator and the button to stop
        for x, y in plan["poles"]:
            if y < -0.48 and 0 < abs(x - c) - w / 2 < 0.13:
                s = math.copysign(1.0, c - x)
                p.cyl((x, y + 0.03, 1.20), 0.020, 0.022, "button", "y", 10)
                pane = any(abs(o[0] - x) < 1.0 and o[1] < 0 and (o[0] - x) * s < 0 for o in plan["seats"])
                if not pane and len(doors) > 1:
                    continue
                if pane:
                    p.face([(x, -1.05, 0.62), (x, y - 0.03, 0.62), (x, y - 0.03, 1.86), (x, -1.05, 1.86)], "glass")
                    for z in (0.60, 1.88):
                        p.rod((x, -1.06, z), (x, y, z), 0.014, "pole", 6)
                p.box((x + s * 0.012, y, 1.46), (0.10, 0.10, 0.19), "dash", 0.018)
                p.box((x + s * 0.064, y, 1.485), (0.006, 0.066, 0.055), "rubber")
    for x in signs:                                          # the next-stop display across the aisle, read from both ends
        p.box((x, 0, 2.765), (0.08, 0.86, 0.18), "black", 0.012)
        for s in (-1, 1):
            q = [(x + s * 0.042, s * 0.40, 2.695), (x + s * 0.042, -s * 0.40, 2.695), (x + s * 0.042, -s * 0.40, 2.835), (x + s * 0.042, s * 0.40, 2.835)]
            p.face(q[::-1], "sign", uvs=[(1, 1), (0, 1), (0, 0), (1, 0)])


def under(p: Part, x0: float, x1: float, wheels) -> None:
    cuts = sorted({x0, x1, *[min(x1, max(x0, c + s * 1.3)) for c in wheels for s in (-1, 1)]})
    for a, b in zip(cuts[:-1], cuts[1:], strict=True):
        if b - a > 0.05 and not any(abs((a + b) / 2 - c) < 1.3 for c in wheels):
            p.box(((a + b) / 2, 0, 0.245), (b - a, 2.06, 0.19), "under")


def unit(p: Part, x: float, length: float, width: float, h: float) -> None:
    """A roof unit: a bevelled case with louvres down both sides."""
    z = 3.30
    p.box((x, 0, z + h / 2), (length, width, h), "unit", 0.035)
    n = max(3, int(length / 0.42))
    for s in (-1, 1):
        for k in range(n):
            cx = x - length / 2 + (k + 0.5) * length / n
            p.box((cx, s * (width / 2 + 0.002), z + h * 0.52), (length / n * 0.72, 0.012, h * 0.5), "grille")
    p.box((x, 0, z + h + 0.004), (length * 0.5, width * 0.5, 0.012), "grille")


def fairing(p: Part, x0: float, x1: float) -> None:
    """The low screens along both roof edges that hide the equipment from the street."""
    for s in (-1, 1):
        a, b = (0.90, 3.12), (0.80, 3.48)
        q = [(x0, s * a[0], a[1]), (x1, s * a[0], a[1]), (x1 - .1, s * b[0], b[1]), (x0 + .1, s * b[0], b[1])]
        p.face(q if s < 0 else q[::-1], "silver")
        p.face(q[::-1] if s < 0 else q, "roof")


# ---------- the cab's face ----------
EXT = [(0.18, 0.98), (0.30, 1.06), (0.48, 1.17), (0.70, 1.22), (0.74, 1.22), (0.93, 1.21), (1.06, 1.19), (1.14, 1.16),
       (1.50, 1.05), (1.90, 0.91), (2.30, 0.74), (2.56, 0.61), (2.60, 0.59), (2.90, 0.43), (3.00, 0.36), (3.14, 0.25),
       (3.24, 0.14), (3.30, 0.06), (3.33, 0.0)]
THETA = [0, 9, 18, 27, 33, 38, 45, 52, 57, 62, 68, 74, 80, 85, 90]
E = 0.66                                                    # the plan's squareness (1 would be an ellipse)


def nose_point(xb: float, d: int, z: float, ext: float, th: float, inset: float = 0.0):
    c, s = abs(math.cos(math.radians(th))) ** E, abs(math.sin(math.radians(th))) ** E
    if abs(th) >= 90:
        c = 0.0
    return (xb + d * max(0.0, ext * c - inset * (0.4 + 0.6 * c)), math.copysign((half_width(z) - inset) * s, th), z)


def nose_mat(z: float, th: float, rear: bool) -> str:
    a = abs(th)
    if z < 0.30:
        return "rubber"
    if z < 0.48:
        return "blue_deep"
    if 0.74 < z < 0.93 and 33 < a < 52:
        return "tail" if rear else ("head" if a < 45 else "amber")
    if 0.70 < z < 0.93 and 27 < a < 57:
        return "black"
    if z < 1.06:
        return "blue"
    if z < 1.14:
        return "black"
    if z < 2.56:
        return "wind" if a < 57 else "black" if a < 62 else "glass" if 62 < a < 85 else "black"
    if z < 2.90:
        return "black" if a < 62 else ("black" if z < 2.60 else "blue")
    return "blue" if z < 3.0 else "roof"


def nose(p: Part, xb: float, d: int, rear: bool, liner: bool = False) -> None:
    ths = sorted({s * t for t in THETA for s in (-1, 1)})
    for (z0, e0), (z1, e1) in zip(EXT[:-1], EXT[1:], strict=True):
        for t0, t1 in zip(ths[:-1], ths[1:], strict=True):
            m = nose_mat((z0 + z1) / 2, (t0 + t1) / 2, rear)
            if liner:
                if m in ("wind", "glass") or z0 < 0.9:
                    continue
                m = "dash_top"
            ins = 0.045 if liner else 0.0
            q = [nose_point(xb, d, z0, e0, t0, ins), nose_point(xb, d, z0, e0, t1, ins),
                 nose_point(xb, d, z1, e1, t1, ins), nose_point(xb, d, z1, e1, t0, ins)]
            if (d < 0) != liner:
                q.reverse()
            p.face(q, m, True)
    if liner:
        return
    # The destination display: one flat panel just proud of the black band, with its own texture coordinates.
    z0, z1, w = 2.61, 2.86, 0.62
    x0, x1 = xb + d * 0.612, xb + d * 0.482
    q = [(x0, -d * w, z0), (x0, d * w, z0), (x1, d * w, z1), (x1, -d * w, z1)]
    if d > 0:                                                # read from ahead: it begins on the tram's right
        q = [(x0, w, z0), (x0, -w, z0), (x1, -w, z1), (x1, w, z1)]
    else:                                                    # and from behind, on its left
        q = [(x0, -w, z0), (x0, w, z0), (x1, w, z1), (x1, -w, z1)]
    p.face(q[::-1], "sign", uvs=[(1, 1), (0, 1), (0, 0), (1, 0)])
    # one wiper, parked, and the coupling's cover
    p.rod((xb + d * 1.215, 0.10, 1.12), (xb + d * 1.115, -0.52, 1.46), 0.012, "rubber", 5)
    p.box((xb + d * 1.10, 0, 0.36), (0.12, 0.62, 0.16), "rubber", 0.03)


# ---------- the sections ----------
def front() -> Part:
    p, x0, x1 = Part("front"), -END / 2, END / 2 - NOSE
    d = [(0.82, 0.76, 1)]                                    # the single door on the right, between the wheels' housing and the cab
    b = [BOGIES[0] - CENTRE["front"]]
    cab = x1 - 1.03
    side_wall(p, -1, x0, cab, [-1.7], d, b)
    side_wall(p, 1, x0, cab, [-1.7, 0.15, 1.2], [], b)
    for s in (-1, 1):                                        # the cab's own side: a solid door, a big pane
        window(p, s, cab, x1)
        p.wall(s, cab, x1, 0.38, SILL, "blue")
        p.wall(s, cab, x1, 0.18, 0.38, "blue_deep")
        p.wall(s, cab, x1, HEAD, 2.66, "silver")
        p.wall(s, cab, x1, 2.66, 3.00, "blue")
        p.wall(s, cab, x1, 3.00, 3.33, "roof")
        p.wall(s, cab - 0.006, cab + 0.006, 0.30, 2.60, "rubber", -0.002)
        # no mirrors: a camera looks back along each side, in a pod by the cab's roof
        p.box((x1 - 0.16, s * (half_width(2.76) + 0.045), 2.76), (0.24, 0.10, 0.075), "black", 0.024)
    KIT.get("interior", interior)(p, "front", x0, cab, doors=[(0.82, 0.76)], signs=[-0.4])
    under(p, x0, x1 + 0.4, b)
    nose(p, x1, 1, False)
    unit(p, -0.6, 3.0, 1.35, 0.26)
    fairing(p, x0 + 0.05, x1 - 0.6)
    p.wall(-1, -2.0, -1.4, 2.70, 2.96, "black", -0.003)
    return p


def suspended(name: str) -> Part:
    p, x0, x1 = Part(name), -SUSP / 2, SUSP / 2
    side_wall(p, -1, x0, x1, [0.0], [(-1.72, 1.36, 2), (1.72, 1.36, 2)], [])
    side_wall(p, 1, x0, x1, [-1.6, 0.0, 1.6], [], [])
    KIT.get("interior", interior)(p, "second", x0, x1, doors=[(-1.72, 1.36), (1.72, 1.36)], signs=[0.0])
    under(p, x0, x1, [])
    unit(p, 0, 3.4, 1.4, 0.28)
    fairing(p, x0 + 0.05, x1 - 0.05)
    # the side display by the doors
    zs, y = (2.68, 2.92), -(half_width(2.8) + 0.02)
    p.face([(-0.42, y, zs[0]), (0.42, y, zs[0]), (0.42, y, zs[1]), (-0.42, y, zs[1])], "sign",
           uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
    return p


def middle() -> Part:
    p, x0, x1 = Part("middle"), -MID / 2, MID / 2
    for s in (-1, 1):
        side_wall(p, s, x0, x1, [0.0], [], [0.0])
    KIT.get("interior", interior)(p, "middle", x0, x1)
    under(p, x0, x1, [0.0])
    fairing(p, x0 + 0.05, x1 - 0.05)
    p.box((0, 0, 3.37), (1.5, 0.9, 0.10), "unit", 0.02)
    for x in (-0.55, 0.55):
        for y in (-0.32, 0.32):
            p.cyl((x, y, 3.49), 0.045, 0.16, "button", seg=8)     # the insulators under the pantograph
    return p


def back_wall(p: Part, xb: float) -> None:
    """Behind the last seats: the end's own lining, and the desk for driving backwards in the depot shut in a cabinet."""
    nose(p, xb, -1, True, liner=True)
    p.box((xb - 0.20, 0, 0.735), (0.10, 2.12, 0.78), "lining", 0.02)
    p.face([(xb + 0.02, 1.05, 2.905), (xb - 0.40, 0.95, 2.905), (xb - 0.40, -0.95, 2.905), (xb + 0.02, -1.05, 2.905)], "lining")


def rear() -> Part:
    p, x0, x1 = Part("rear"), -END / 2 + NOSE, END / 2
    b = [BOGIES[2] - CENTRE["rear"]]
    side_wall(p, -1, x0, x1, [-1.62, 0.30], [(2.55, 0.86, 1)], b)
    side_wall(p, 1, x0, x1, [-1.62, 0.30, 1.90], [], b)
    KIT.get("interior", interior)(p, "rear", x0, x1, doors=[(2.55, 0.86)], signs=[0.8])
    under(p, x0 - 0.4, x1, b)
    nose(p, x0, -1, True)
    KIT.get("back_wall", back_wall)(p, x0)
    unit(p, 0.6, 3.0, 1.35, 0.26)
    fairing(p, x0 + 0.6, x1 - 0.05)
    return p


def bellows(plain: bool = True) -> Part:
    """One joint: ribs of dark rubber round the gangway, and the floor's turntable. 0.5 m, a little over for overlap.
    plain: with its lining, which the closer model folds finer."""
    p, n = Part("bellows"), 6
    zs = [0.30, 0.38, 0.70, 1.02, 1.80, 2.62, 2.84, 3.00, 3.10]
    w = 0.62
    for k in range(n):
        x0, x1 = -w / 2 + k * w / n, -w / 2 + (k + 1) * w / n
        a, b = (0.05, 0.13) if k % 2 else (0.13, 0.05)
        for s in (-1, 1):
            for z0, z1 in zip(zs[:-1], zs[1:], strict=True):
                q = [(x0, s * (half_width(z0) - a), z0), (x1, s * (half_width(z0) - b), z0),
                     (x1, s * (half_width(z1) - b), z1), (x0, s * (half_width(z1) - a), z1)]
                p.face(q if s < 0 else q[::-1], "rubber")
        y0, y1 = half_width(3.10) - a, half_width(3.10) - b
        p.face([(x0, -y0, 3.10), (x1, -y1, 3.10), (x1, y1, 3.10), (x0, y0, 3.10)], "rubber")
    # Its lining, as the passengers see it: folds of grey cloth up one side, over the ceiling and down the other. A skin of
    # its own, a hand's breadth in: a face has one side, and with the outer ribs alone the sky stood open over every joint.
    half = [(1.005, FLOOR), (1.040, 1.02), (1.035, 1.80), (1.010, 2.52), (0.965, 2.68), (0.86, 2.79), (0.68, 2.86), (0.40, 2.905), (0.0, 2.915)]
    arch = [(-y, z) for y, z in half] + [(y, z) for y, z in half[-2::-1]]
    folds = 10
    for k in range(folds if plain else 0):
        x0, x1 = -w / 2 + k * w / folds, -w / 2 + (k + 1) * w / folds
        a, b = (1.0, 0.955) if k % 2 else (0.955, 1.0)
        for (y0, z0), (y1, z1) in zip(arch[:-1], arch[1:], strict=True):
            def at(x, y, z, t):
                return (x, y * t, z - (0.0 if z < 2.6 else (1 - t) * 1.1))
            p.face([at(x0, y0, z0, a), at(x0, y1, z1, a), at(x1, y1, z1, b), at(x1, y0, z0, b)], "grille")
    p.face([(-w / 2, -1.0, FLOOR), (w / 2, -1.0, FLOOR), (w / 2, 1.0, FLOOR), (-w / 2, 1.0, FLOOR)], "floor")
    p.box((0, 0, 0.26), (w, 1.5, 0.12), "under")
    return p


def bogie() -> Part:
    p = Part("bogie")
    for x in (-0.9, 0.9):
        for s in (-1, 1):
            p.cyl((x, s * 0.50, 0.30), 0.30, 0.085, "tyre", "y", 20)
            p.cyl((x, s * 0.455, 0.30), 0.325, 0.022, "steel", "y", 20)       # the flange, inside the rail
            p.cyl((x, s * 0.548, 0.30), 0.19, 0.03, "under", "y", 16)
        p.cyl((x, 0, 0.30), 0.05, 0.94, "under", "y", 8)
    for s in (-1, 1):
        p.box((0, s * 0.72, 0.33), (2.15, 0.12, 0.17), "under", 0.02)
        p.box((0, s * 0.72, 0.22), (0.95, 0.07, 0.10), "steel", 0.01)         # the magnetic track brake
        for x in (-0.9, 0.9):
            p.box((x, s * 0.74, 0.40), (0.30, 0.16, 0.14), "rubber", 0.03)
    p.box((0, 0, 0.23), (0.55, 1.4, 0.16), "under", 0.02)
    return p


def pantograph() -> Part:
    """A single-arm collector, raised to the wire at 5.5 m. Origin on the middle section's own."""
    p = Part("pantograph")
    knee, base, top = (0.95, 0, 4.36), (-0.35, 0, 3.58), (-0.28, 0, 5.36)
    p.box((0, 0, 3.58), (1.30, 0.78, 0.05), "steel")
    p.rod(base, knee, 0.035, "steel", 8)
    p.rod((-0.10, 0, 3.60), (0.86, 0, 4.27), 0.014, "steel", 5)
    for s in (-1, 1):
        p.rod((knee[0], s * 0.05, knee[2]), (top[0], s * 0.34, top[2]), 0.017, "steel", 6)
    p.cyl(knee, 0.055, 0.22, "under", "y", 8)
    for x in (-0.42, -0.14):
        pts = [(x, -0.82, 5.24), (x, -0.66, 5.40), (x, -0.40, 5.455), (x, 0.40, 5.455), (x, 0.66, 5.40), (x, 0.82, 5.24)]
        for a, b in zip(pts[:-1], pts[1:], strict=True):
            p.rod(a, b, 0.018, "grille", 6)
    p.rod((-0.42, -0.34, 5.38), (-0.14, -0.34, 5.38), 0.014, "steel", 5)
    p.rod((-0.42, 0.34, 5.38), (-0.14, 0.34, 5.38), 0.014, "steel", 5)
    return p


def cab(plain: bool = True) -> Part:
    """What the driver sees, on the front section's origin: the desk, its screens and handle, the pillars, the seat.
    plain: with a seat and a bulkhead, which the closer model has its own of."""
    p, xb = Part("cab"), END / 2 - NOSE
    nose(p, xb, 1, False, liner=True)
    # The desk top runs from the driver to the glass, following the face's own curve.
    ths = [t for t in range(-90, 91, 10)]
    for t0, t1 in zip(ths[:-1], ths[1:], strict=True):
        a, b = nose_point(xb, 1, 1.10, 1.17, t0, 0.05), nose_point(xb, 1, 1.10, 1.17, t1, 0.05)
        ia, ib = (min(a[0], xb + 0.52), a[1] * 0.98, 1.10), (min(b[0], xb + 0.52), b[1] * 0.98, 1.10)
        p.face([ia, a, b, ib], "dash_top")
    x = xb + 0.52
    p.face([(x, -1.05, 1.10), (x, 1.05, 1.10), (x - 0.34, 1.05, 0.96), (x - 0.34, -1.05, 0.96)], "dash")
    p.face([(x - 0.34, -1.05, 0.96), (x - 0.34, 1.05, 0.96), (x - 0.30, 1.05, 0.45), (x - 0.30, -1.05, 0.45)], "dash")
    p.box((xb + 0.505, 0.0, 1.185), (0.25, 0.98, 0.13), "dash", 0.03, Matrix.Rotation(0.38, 4, "Y"))   # behind the screens
    tilt = Matrix.Rotation(-0.62, 4, "Y")
    for y, w in ((0.0, 0.30), (0.36, 0.22), (-0.36, 0.22)):
        c = Vector((xb + 0.335, y, 1.185))
        p.box(c, (0.020, w + 0.03, 0.19), "rubber", 0.005, tilt)
        n = tilt @ Vector((-0.0125, 0, 0))
        q = [c + n + tilt @ Vector((0, s * w / 2, z)) for s, z in ((1, -0.08), (-1, -0.08), (-1, 0.08), (1, 0.08))]
        u0, u1 = (0, 1) if plain else (0.25, 0.75) if y == 0 else (0, 0.25) if y > 0 else (0.75, 1)      # web/tram-panels.js makeDesk
        p.face([tuple(v) for v in q], "desk" if not plain else "sign" if y == 0 else "screen", uvs=[(u0, 0), (u1, 0), (u1, 1), (u0, 1)])
    for k in range(8 if plain else 0):                        # two rows of buttons on the right
        p.cyl((xb + 0.28 - 0.055 * (k // 4), -0.62 - 0.06 * (k % 4), 1.045 - 0.022 * (k // 4)), 0.016, 0.02,
              ("pole", "button", "white", "steel")[k % 4], seg=8)
    p.box((xb + 0.30, 0.66, 1.05), (0.24, 0.16, 0.05), "rubber", 0.015)
    # the seat behind, the bulkhead and its window line
    if plain:
        p.box((xb - 0.62, 0, 0.92), (0.50, 0.52, 0.12), "dash", 0.04)
        p.box((xb - 0.88, 0, 1.36), (0.12, 0.50, 0.80), "dash", 0.04)
        p.box((xb - 0.62, 0, 0.62), (0.20, 0.20, 0.52), "under")
    x = xb - 1.00
    # Glass from the desk's height up, as the real one has: the front seats look past the driver down the line.
    for y0, y1, z0, z1 in ((-1.08, 1.08, FLOOR, 1.12), (-1.04, 1.04, 2.42, 2.92), (-1.07, -0.99, 1.12, 2.42),
                           (0.99, 1.07, 1.12, 2.42), (-0.20, -0.14, 1.12, 2.42)) if plain else ():
        p.box((x, (y0 + y1) / 2, (z0 + z1) / 2), (0.03, y1 - y0, z1 - z0), "lining", 0.004)
    for y0, y1 in ((-0.99, -0.20), (-0.14, 0.99)):
        p.face([(x, y0, 1.12), (x, y1, 1.12), (x, y1, 2.42), (x, y0, 2.42)], "glass")
    p.face([(x, -1.1, FLOOR), (xb + 0.9, -1.0, FLOOR), (xb + 0.9, 1.0, FLOOR), (x, 1.1, FLOOR)], "floor")
    p.face([(x, 0.95, 2.90), (xb + 0.35, 0.9, 2.90), (xb + 0.35, -0.9, 2.90), (x, -0.95, 2.90)], "dash")
    return p


def handle() -> Part:
    """The drive and brake handle: its own node, so the game can move it (origin at its pivot)."""
    p = Part("handle")
    p.rod((0, 0, 0), (0, 0, 0.13), 0.013, "steel", 8)
    p.box((0, 0, 0.145), (0.045, 0.11, 0.035), "button", 0.012)
    return p


# ---------- the distant shells ----------
def shell(name: str) -> Part:
    p, n = Part(name), LENGTH[name]
    x0, x1 = -n / 2, n / 2
    a = x0 + (NOSE if name == "rear" else -0.22)
    b = x1 - (NOSE if name == "front" else -0.22)
    for s in (-1, 1):
        for z0, z1, m in ((0.18, 1.02, "blue"), (1.02, 2.62, "black"), (2.62, 3.0, "blue"), (3.0, 3.42, "roof")):
            y0, y1 = half_width(z0), half_width(z1) if z1 < 3.4 else 0.78
            q = [(a, s * y0, z0), (b, s * y0, z0), (b, s * y1, z1), (a, s * y1, z1)]
            p.face(q if s < 0 else q[::-1], m)
    p.face([(a, -0.78, 3.42), (b, -0.78, 3.42), (b, 0.78, 3.42), (a, 0.78, 3.42)], "roof")
    if name in ("front", "rear"):
        d, xb = (1, b) if name == "front" else (-1, a)
        ring = [(z, next(e for h, e in EXT if h >= z - 1e-6)) for z in (0.18, 0.74, 1.06, 2.56, 3.0, 3.33)]
        ths = (-90, -62, -27, 27, 62, 90)
        for (z0, e0), (z1, e1) in zip(ring[:-1], ring[1:], strict=True):
            for t0, t1 in zip(ths[:-1], ths[1:], strict=True):
                m = nose_mat((z0 + z1) / 2, (t0 + t1) / 2, name == "rear")
                if 0.7 < z0 < 0.8 and 27 < abs(t0 + t1) / 2 < 62:
                    m = "tail" if name == "rear" else "head"
                m = {"wind": "black", "glass": "black", "blue_deep": "blue", "rubber": "blue"}.get(m, m)
                q = [nose_point(xb, d, z0, e0, t0), nose_point(xb, d, z0, e0, t1), nose_point(xb, d, z1, e1, t1),
                     nose_point(xb, d, z1, e1, t0)]
                p.face(q[::-1] if d < 0 else q, m)
    if name in ("second", "fourth"):
        for c in (-1.72, 1.72):
            y = -(half_width(1.4) + 0.012)
            p.face([(c - .62, y, 0.4), (c + .62, y, 0.4), (c + .62, y, 2.4), (c - .62, y, 2.4)], "black")
    if name == "middle":
        p.rod((-0.3, 0, 3.5), (0.95, 0, 4.36), 0.05, "grille", 3)
        p.rod((0.95, 0, 4.36), (-0.28, 0, 5.4), 0.05, "grille", 3)
    return p


# ---------- finishing ----------
def shade(ob, angle: float = 61.0) -> None:
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))


def final_material(name: str, ao=None):
    m = bpy.data.materials.new(f"tmk_{name}")
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    rough = {"gloss": 0.28, "matte": 0.72, "glass": 0.06, "wind": 0.05, "lamp": 0.4, "sign": 0.5, "panel": 0.5}[name]
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = 0.0
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Color"
    nt.links.new(vc.outputs["Color"], p.inputs["Base Color"])
    if name in ("glass", "wind"):
        p.inputs["Alpha"].default_value = 0.62 if name == "glass" else 0.26
        m.surface_render_method = "BLENDED"
    m.use_backface_culling = name not in ("wind",)
    if ao and name in ("gloss", "matte", "panel"):
        img = nt.nodes.new("ShaderNodeTexImage")
        img.image = ao
        uv = nt.nodes.new("ShaderNodeUVMap")
        uv.uv_map = "ao"
        nt.links.new(uv.outputs["UV"], img.inputs["Vector"])
        # glTF's occlusion slot, by the exporter's own group name
        g = bpy.data.node_groups.get("glTF Material Output")
        if not g:
            g = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
            g.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
        n = nt.nodes.new("ShaderNodeGroup")
        n.node_tree = g
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(img.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Red"], n.inputs["Occlusion"])
    return m


def to_vertex_colours(ob, mats) -> None:
    """Named materials become one colour per corner and one of the few final materials."""
    me = ob.data
    names = [m.name for m in me.materials]
    col = me.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
    finals = []
    for poly in me.polygons:
        colour, _, _, final = MATS[names[poly.material_index]]
        c = lin(colour)
        for i in poly.loop_indices:
            col.data[i].color = (*c, 1)
        finals.append(FINAL.index(final))
    me.materials.clear()                                     # this also resets every face to slot 0, so the slots go last
    for f in FINAL:
        me.materials.append(mats[f])
    me.polygons.foreach_set("material_index", finals)


def unwrap(obs, size: int, weigh=None):
    """All of the objects laid out on one picture, which is answered and ready to be baked to.
    weigh: for an object, how many times its usual share of the picture each face gets, along a side."""
    img = bpy.data.images.new("tmk_ao", size, size, alpha=False, float_buffer=False)
    img.colorspace_settings.name = "Non-Color"
    img.generated_color = (1, 1, 1, 1)
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for ob in obs:
        ob.select_set(True)
        ob.data.uv_layers.new(name="ao")
        ob.data.uv_layers.active = ob.data.uv_layers["ao"]
        for slot in ob.material_slots:
            nt = slot.material.node_tree
            if "bake" not in nt.nodes:
                t = nt.nodes.new("ShaderNodeTexImage")
                t.name, t.image = "bake", img
            nt.nodes.active = nt.nodes["bake"]
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0015, area_weight=0.0)
    if weigh:
        bpy.ops.object.mode_set(mode="OBJECT")
        for ob in obs:
            uv = ob.data.uv_layers["ao"].uv
            a = np.empty(len(uv) * 2, np.float32)
            uv.foreach_get("vector", a)
            n = np.empty(len(ob.data.polygons), int)
            ob.data.polygons.foreach_get("loop_total", n)
            uv.foreach_set("vector", (a.reshape(-1, 2) * np.repeat(weigh(ob), n)[:, None]).ravel().astype(np.float32))
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(margin=0.0018, rotate=True)
    bpy.ops.object.mode_set(mode="OBJECT")
    return img


def bake_ao(obs, size: int, samples: int, weigh=None):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.world = sc.world or bpy.data.worlds.new("w")
    sc.world.light_settings.distance = 1.6
    img = unwrap(obs, size, weigh)
    bpy.ops.object.bake(type="AO", margin=5, use_clear=False)
    # The sampler's grain, off: a median over each texel's neighbours keeps the corners, a mean smooths what is left.
    a = np.empty(size * size * 4, np.float32)
    img.pixels.foreach_get(a)
    v = a.reshape(size, size, 4)[..., 0]
    around = [(dy, dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1)]
    for how in (np.median, np.median, np.mean):
        v = how(np.stack([np.roll(v, s, (0, 1)) for s in around]), 0)
    a = np.repeat(v[..., None], 4, 2)
    a[..., 3] = 1
    img.pixels.foreach_set(a.astype(np.float32).ravel())
    img.update()
    return img


def world_and_sun(elevation: float = 34, rotation: float = 215) -> None:
    sc = bpy.context.scene
    w = bpy.data.worlds.new("sky")
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes["Background"]
    sky = nt.nodes.new("ShaderNodeTexSky")
    for attr, v in (("sun_elevation", math.radians(elevation)), ("sun_rotation", math.radians(rotation)),
                    ("sun_intensity", 0.35), ("air_density", 1.0)):
        if hasattr(sky, attr):
            setattr(sky, attr, v)
    nt.links.new(sky.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = 0.22
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"


def camera(loc, at, lens: float) -> None:
    cam = bpy.data.objects.get("cam") or bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    if cam.name not in bpy.context.collection.objects:
        bpy.context.collection.objects.link(cam)
    cam.location = loc
    cam.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    bpy.context.scene.camera = cam


def render(path: Path, loc, at, lens: float, size=(1280, 720), samples: int = 48) -> None:
    sc = bpy.context.scene
    camera(loc, at, lens)
    sc.render.engine = "CYCLES"
    sc.cycles.samples, sc.cycles.use_denoising = samples, True
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = *size, 100
    ext = path.suffix.lstrip(".")
    sc.render.image_settings.file_format = {"png": "PNG", "jpg": "JPEG", "webp": "WEBP"}[ext]
    sc.render.image_settings.quality = 88
    sc.render.filepath = str(path.resolve())
    bpy.ops.render.render(write_still=True)


def street() -> None:
    """A strip of set track in asphalt to stand the tram on for the renders."""
    p = Part("street")
    p.face([(-60, -30, -0.012), (60, -30, -0.012), (60, 30, -0.012), (-60, 30, -0.012)], "under")
    p.face([(-60, -1.3, -0.006), (60, -1.3, -0.006), (60, 1.3, -0.006), (-60, 1.3, -0.006)], "floor")
    for y in (-0.5, 0.5):
        p.box((0, y, -0.03), (120, 0.065, 0.062), "steel")
    p.done()


def export(path: Path, obs, image: tuple[str, bytes] | None = None) -> None:
    """image: (type, bytes) of the picture to pack in place of the exporter's own."""
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in obs:
        o.location = (0, 0, 0)
        o.select_set(True)
    raw = path.with_suffix(".raw.glb")
    bpy.ops.export_scene.gltf(filepath=str(raw.resolve()), export_format="GLB", use_selection=True,
                              export_yup=True, export_apply=True, export_image_format="WEBP", export_image_quality=72,
                              export_texcoords=True, export_normals=True, export_vertex_color="MATERIAL",
                              export_animations=False, export_cameras=False, export_lights=False)
    data = gzip.compress(pack(raw.read_bytes(), image), 9, mtime=0)
    before = raw.stat().st_size
    raw.unlink()
    path.with_suffix(".glb.gz").write_bytes(data)
    print(path.stem, f"{before / 1024:.0f} KB exported, {len(data) / 1024:.0f} KB on the wire")


TYPES = {5120: "<i1", 5121: "<u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def fittings(pos: np.ndarray, tri: np.ndarray) -> np.ndarray:
    """Which triangles belong to the seats, straps, poles' brackets and other small things that stand wholly inside the
    car: nobody sees them from a hundred metres, and they are more than half of the model."""
    _, same = np.unique(np.round(pos, 3), axis=0, return_inverse=True)
    t = same.ravel()[tri]
    part = np.arange(t.max() + 1)
    while True:                                              # every corner takes the least number in its piece
        low = part[t].min(1)
        new = part.copy()
        for c in range(3):
            np.minimum.at(new, t[:, c], low)
        if (new == part).all():
            break
        part = new
    piece = part[same.ravel()]
    lo, hi = np.full((len(part), 3), np.inf), np.full((len(part), 3), -np.inf)
    np.minimum.at(lo, piece, pos)
    np.maximum.at(hi, piece, pos)
    inside = (np.maximum(-lo[:, 2], hi[:, 2]) < 1.135) & (lo[:, 1] > 0.33) & (hi[:, 1] < 2.96)
    return (inside & ((hi - lo).max(1) < 1.2))[piece[tri[:, 0]]]


def pack(glb: bytes, image: tuple[str, bytes] | None = None) -> bytes:
    """The exporter's floats as small integers (KHR_mesh_quantization): positions in 1/2000 m, normals in a byte, the
    two texture coordinates and the colour normalised. A third of the bytes, and nothing to decode in the browser
    but a typed array."""
    n = struct.unpack("<I", glb[12:16])[0]
    doc, binary = json.loads(glb[20:20 + n]), glb[28 + n:]

    def read(i: int):
        a = doc["accessors"][i]
        v = doc["bufferViews"][a["bufferView"]]
        w, t = WIDTH[a["type"]], np.dtype(TYPES[a["componentType"]])
        at = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(binary, t, a["count"] * w, at).reshape(a["count"], w), a

    chunks, views, accessors = [], [], []
    size = 0

    def put(data: bytes) -> int:
        nonlocal size
        chunks.append(data + b"\0" * (-len(data) % 4))
        views.append({"buffer": 0, "byteOffset": size, "byteLength": len(data)})
        size += len(chunks[-1])
        return len(views) - 1

    def add(arr, kind: str, comp: int, normalized: bool = False) -> int:
        acc = {"bufferView": put(arr.astype(np.dtype(TYPES[comp])).tobytes()), "componentType": comp,
               "count": len(arr), "type": kind}
        if normalized:
            acc["normalized"] = True
        accessors.append(acc)
        return len(accessors) - 1

    names = [m["name"].removeprefix("tmk_") for m in doc.get("materials", [])]
    meshes = []
    for m in doc["meshes"]:
        prims = []
        for p in m["primitives"]:
            at, name = p["attributes"], names[p["material"]]
            attrs = {}
            pos, _ = read(at["POSITION"])
            attrs["POSITION"] = add(np.c_[np.round(pos * 2000), np.zeros(len(pos))], "VEC4", 5122)
            nor, _ = read(at["NORMAL"])
            attrs["NORMAL"] = add(np.c_[np.round(nor * 127), np.zeros(len(nor))], "VEC4", 5120, True)
            uv, _ = read(at["TEXCOORD_0"]) if name in ("sign", "panel") else (None, None)
            if name in ("sign", "panel"):
                attrs["TEXCOORD_0"] = add(np.round(np.clip(uv, 0, 1) * 65535), "VEC2", 5123, True)
            if name in ("gloss", "matte", "panel") and "TEXCOORD_1" in at:
                uv, _ = read(at["TEXCOORD_1"])
                attrs["TEXCOORD_1"] = add(np.round(np.clip(uv, 0, 1) * 65535), "VEC2", 5123, True)
            col, a = read(at["COLOR_0"])
            col = col / {5126: 1, 5123: 65535, 5121: 255}[a["componentType"]]
            # stored through a square root, so the dark blues and blacks keep their steps in one byte (the reader squares)
            attrs["COLOR_0"] = add(np.round(np.sqrt(np.clip(col[:, :3], 0, 1)) * 255) if col.shape[1] == 3 else
                                   np.c_[np.round(np.sqrt(np.clip(col[:, :3], 0, 1)) * 255), np.full(len(col), 255)],
                                   "VEC3" if col.shape[1] == 3 else "VEC4", 5121, True)
            idx, _ = read(p["indices"])
            prim = {"attributes": attrs, "material": p["material"]}
            if name in ("gloss", "matte"):                    # the fittings go last, so that a far tram can stop short of them
                tri = idx.reshape(-1, 3).astype(int)
                small = fittings(pos, tri)
                idx = np.r_[tri[~small], tri[small]].reshape(-1, 1)
                prim["extras"] = {"fittings": int(small.sum()) * 3}
            prims.append({**prim, "indices": add(idx, "SCALAR", 5123 if len(pos) < 65536 else 5125)})
        meshes.append({"name": m["name"], "primitives": prims})
    images = []
    for im in doc.get("images", []):
        v = doc["bufferViews"][im["bufferView"]]
        kind, data = image or (im["mimeType"], binary[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]])
        images.append({"mimeType": kind, "name": im.get("name", ""), "bufferView": put(data)})
    out = {"asset": {"version": "2.0", "generator": "blender/tmk2200.py"},
           "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"],
           "scene": 0, "scenes": [{"nodes": list(range(len(meshes)))}],
           "nodes": [{"name": m["name"], "mesh": i, "scale": [1 / 2000] * 3} for i, m in enumerate(meshes)],
           "materials": [{"name": x} for x in names], "meshes": meshes, "accessors": accessors, "bufferViews": views,
           "buffers": [{"byteLength": size}]}
    if images:
        out["images"] = images
    body = json.dumps(out, separators=(",", ":")).encode()
    body += b" " * (-len(body) % 4)
    blob = b"".join(chunks)
    total = 12 + 8 + len(body) + 8 + len(blob)
    return (struct.pack("<4sII", b"glTF", 2, total) + struct.pack("<I4s", len(body), b"JSON") + body
            + struct.pack("<I4s", len(blob), b"BIN\0") + blob)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=Path("web/models"))
    ap.add_argument("--render", type=Path)
    ap.add_argument("--preview", type=Path, help="quick stills only, no bake or export")
    ap.add_argument("--ao", type=int, default=1024)
    ap.add_argument("--samples", type=int, default=48)
    args = ap.parse_args(sys.argv[1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="cycles")
    bpy.ops.preferences.addon_enable(module="io_scene_gltf2")

    obs = [front().done(CENTRE["front"]), suspended("second").done(CENTRE["second"]), middle().done(0),
           rear().done(CENTRE["rear"])]
    joints = bellows().done(CENTRE["second"] + SUSP / 2 + GAP / 2)
    truck = bogie().done(BOGIES[0])
    panto, desk, lever = pantograph().done(0), cab().done(CENTRE["front"]), handle().done(0)
    lever.location = (CENTRE["front"] + END / 2 - NOSE + 0.30, 0.66, 1.075)
    near = [*obs, joints, truck, panto, desk, lever]
    for o in near:
        shade(o)
    tris = {o.name: sum(len(f.vertices) - 2 for f in o.data.polygons) for o in near}
    print("triangles", tris, "whole tram", tris["front"] + 2 * tris["second"] + tris["middle"] + tris["rear"]
          + 4 * tris["bellows"] + 3 * tris["bogie"] + tris["pantograph"])

    def copies():
        c = bpy.context.collection.objects
        out = []
        for src, xs in ((obs[1], [CENTRE["fourth"]]), (truck, BOGIES[1:]),
                        (joints, [-(CENTRE["second"] + SUSP / 2 + GAP / 2), MID / 2 + GAP / 2, -MID / 2 - GAP / 2])):
            for x in xs:
                o = src.copy()
                o.location.x = x
                c.link(o)
                out.append(o)
        return out

    if args.preview or args.render:
        extra = copies()
        street()
        world_and_sun()
        folder = args.preview or args.render
        folder.mkdir(parents=True, exist_ok=True)
        shots = {"tmk-front": ((24.5, -10.5, 2.1), (8.0, 0.2, 1.7), 42), "tmk-side": ((1, -34, 3.0), (0, 0, 1.75), 36),
                 "tmk-high": ((21, 13, 9.5), (6, 0, 1.4), 40), "tmk-nose": ((20.2, -3.0, 1.75), (15.0, 0, 1.75), 38),
                 "tmk-cab": ((CENTRE["front"] + 1.42, 0, 1.94), (30, 0, -1.0), 16)}
        if args.preview:
            for name, (loc, at, lens) in shots.items():
                render(folder / f"{name}.png", loc, at, lens, (800, 450), 20)
            return
        for name in ("tmk-front", "tmk-side"):
            render(folder / f"{name}.webp", *shots[name], (1600, 900), args.samples)
        for o in [*extra, bpy.data.objects["street"]]:
            bpy.data.objects.remove(o)

    args.out.mkdir(parents=True, exist_ok=True)
    ground = Part("ground")
    ground.face([(-40, -12, 0), (40, -12, 0), (40, 12, 0), (-40, 12, 0)], "under")
    g = ground.done()
    ao = bake_ao(near, args.ao, args.samples)
    bpy.data.objects.remove(g)
    mats = {f: final_material(f, ao) for f in FINAL}
    for o in near:
        to_vertex_colours(o, mats)
    export(args.out / "tmk2200.glb", near)

    for o in near:
        bpy.data.objects.remove(o)
    far = [shell(n).done() for n in ("front", "second", "middle", "rear")]
    for o in far:
        to_vertex_colours(o, mats)
        o.data.uv_layers.remove(o.data.uv_layers["sign"])
    print("far triangles", {o.name: sum(len(f.vertices) - 2 for f in o.data.polygons) for o in far})
    plain = final_material("matte")
    for o in far:
        o.data.materials.clear()
        o.data.materials.append(plain)
        for f in o.data.polygons:
            f.material_index = 0
    export(args.out / "tmk2200-far.glb", far)


if __name__ == "__main__":
    main()
