"""Zagreb's facades by the age they were built in: one bay of one floor per layer, modelled and baked in Blender.

    python blender/facades.py --out web/models            # the three atlases the map reads
    python blender/facades.py --preview /tmp/f --only 0,1 # a contact sheet to look at

These are types, not portraits. The city model gives every building's footprint and height and, for some, the year;
nobody has given us its windows. So a wall takes the bay its era built: the historicist flats of the Lower Town, the
Secession, the smooth 1930s, the slab blocks after 1950, today's cladding, the detached house. web/walls.js repeats a
bay a whole number of times along each wall and says "typical facade" wherever it is explained.

Frame: x along the wall, z up, the wall's face at y = 0, the street at y < 0. Every element is in metres. Each layer
is rendered three times straight on: colour with contact shadow, normal and height, and a mask (tint, glass, metal).
"""
from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bpy  # noqa: I001  (bmesh exists only once bpy is in)
import bmesh
import numpy as np

PX, GRID = 512, 4
# name: (sRGB, tint by the building's own plaster colour 0..1, glass 0..1, metal 0..1, dirt)
M = {
    "plaster": ("#e6e4df", 1.0, 0, 0, 1.0), "trim": ("#ffffff", 0.75, 0, 0, 0.7), "rust": ("#d4d1ca", 1.0, 0, 0, 1.2),
    "stone": ("#a9a294", 0.0, 0, 0, 1.0), "plinth": ("#8d877c", 0.25, 0, 0, 1.4), "concrete": ("#b5b2aa", 0.35, 0, 0, 1.2),
    "frame": ("#ece9e2", 0.0, 0, 0, 0.4), "wood": ("#6b4a30", 0.0, 0, 0, 0.5), "green": ("#46604e", 0.0, 0, 0, 0.5),
    "glass": ("#232c33", 0.0, 1, 0, 0.0), "dark": ("#1a1c1f", 0.0, 0, 0.3, 0.2), "alu": ("#9aa0a5", 0.0, 0, 1, 0.3),
    "anthracite": ("#3a3f45", 0.0, 0, 0.6, 0.3), "shutter": ("#c9c4b6", 0.0, 0, 0, 0.6), "clad": ("#cfcbc4", 0.6, 0, 0, 0.5),
    "sign": ("#7c2f2b", 0.0, 0, 0.1, 0.3), "awning": ("#c9bda3", 0.0, 0, 0, 0.4), "iron": ("#23262a", 0.0, 0, 0.5, 0.2),
    "curtain": ("#d9d4c8", 0.0, 0.75, 0, 0.0), "brick": ("#a05c43", 0.0, 0, 0, 0.8),
}


def lin(h: str) -> tuple[float, ...]:
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


class Bay:
    """One bay, w metres wide and h high; it repeats sideways, so what touches an edge must meet itself there."""

    def __init__(self, w: float, h: float) -> None:
        self.w, self.h, self.bm, self.mats = w, h, bmesh.new(), []

    def slot(self, mat: str) -> int:
        if mat not in self.mats:
            self.mats.append(mat)
        return self.mats.index(mat)

    def box(self, x0, x1, z0, z1, y0, y1, mat, bevel=0.0):
        """y0 is the street side (smaller), y1 the back."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co = ((x0 + x1) / 2 + v.co.x * (x1 - x0), (y0 + y1) / 2 + v.co.y * (y1 - y0), (z0 + z1) / 2 + v.co.z * (z1 - z0))
        if bevel:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect="EDGES", profile=0.5)
        self.merge(bm, mat, bool(bevel))

    def cyl(self, x, z0, z1, y, r, mat, seg=14, r2=None):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=z1 - z0)
        for v in bm.verts:
            v.co = (v.co.x + x, v.co.y + y, v.co.z + (z0 + z1) / 2)
        self.merge(bm, mat, True)

    def prism(self, pts, y0, y1, mat):
        """A polygon in x, z pulled from y1 out to y0: pediments, arches."""
        bm = bmesh.new()
        f = [bm.verts.new((x, y0, z)) for x, z in pts]
        b = [bm.verts.new((x, y1, z)) for x, z in pts]
        bm.faces.new(f)
        for i in range(len(pts)):
            j = (i + 1) % len(pts)
            bm.faces.new((f[i], b[i], b[j], f[j]))
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        self.merge(bm, mat, False)

    def merge(self, bm, mat, smooth):
        m, ids = self.slot(mat), {}
        for v in bm.verts:
            ids[v] = self.bm.verts.new(v.co)
        for f in bm.faces:
            g = self.bm.faces.new([ids[v] for v in f.verts])
            g.material_index, g.smooth = m, smooth
        bm.free()

    def wall(self, holes, mat="plaster", y=0.0):
        """The wall with rectangular openings, half a metre thick so its reveals are real."""
        xs = sorted({0.0, self.w, *[v for h in holes for v in h[:2]]})
        zs = sorted({0.0, self.h, *[v for h in holes for v in h[2:4]]})
        for x0, x1 in zip(xs[:-1], xs[1:], strict=True):
            for z0, z1 in zip(zs[:-1], zs[1:], strict=True):
                cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
                if not any(h[0] < cx < h[1] and h[2] < cz < h[3] for h in holes):
                    self.box(x0, x1, z0, z1, y, y + 0.5, mat)

    def window(self, x0, x1, z0, z1, depth, frame="frame", sashes=2, transom=0.0, bar=0.055, inner="glass"):
        """A frame set `depth` back in the opening, its sashes, an optional transom at that share of the height."""
        d, b = depth, bar
        self.box(x0, x1, z0, z1, d + 0.05, d + 0.07, inner)
        for a, c in ((x0, x0 + b), (x1 - b, x1)):
            self.box(a, c, z0, z1, d, d + 0.06, frame, 0.006)
        for a, c in ((z0, z0 + b), (z1 - b, z1)):                      # a hair behind the uprights: no two faces in one plane
            self.box(x0 + 0.01, x1 - 0.01, a, c, d + 0.004, d + 0.056, frame, 0.006)
        for k in range(1, sashes):
            x = x0 + (x1 - x0) * k / sashes
            self.box(x - b * 0.65, x + b * 0.65, z0, z1, d - 0.012, d + 0.05, frame, 0.006)
        if transom:
            z = z0 + (z1 - z0) * transom
            self.box(x0 + 0.01, x1 - 0.01, z - b * 0.6, z + b * 0.6, d - 0.007, d + 0.046, frame, 0.006)

    def band(self, z0, z1, out, mat="trim"):
        self.box(0, self.w, z0, z1, -out, 0.05, mat)               # its neighbours carry it on: never past the edge


# ---------- the layers ----------
def hist_window(b: Bay, x0, x1, z0, z1, pediment: str) -> None:
    b.window(x0, x1, z0, z1, 0.20, "frame", 2, 0.68)
    for s, x in ((-1, x0), (1, x1)):                                   # the moulded surround, in two steps
        a = x + s * 0.17
        b.box(min(x, a), max(x, a), z0 - 0.05, z1 + 0.16, -0.055, 0.05, "trim", 0.012)
        b.box(min(a, x + s * 0.08), max(a, x + s * 0.08), z0 - 0.05, z1 + 0.16, -0.085, 0.05, "trim", 0.012)
    b.box(x0 - 0.17, x1 + 0.17, z1, z1 + 0.17, -0.07, 0.05, "trim", 0.012)
    b.box(x0 - 0.24, x1 + 0.24, z0 - 0.13, z0 - 0.02, -0.16, 0.05, "trim", 0.015)      # the sill, on two brackets
    for x in (x0 - 0.05, x1 + 0.05):
        b.box(x - 0.06, x + 0.06, z0 - 0.33, z0 - 0.13, -0.11, 0.05, "trim", 0.02)
    b.box(x0 + 0.08, x1 - 0.08, z0 - 0.62, z0 - 0.20, -0.02, 0.05, "trim", 0.012)      # the panel under it
    t, c = z1 + 0.30, (x0 + x1) / 2
    b.box(x0 - 0.26, x1 + 0.26, t, t + 0.09, -0.20, 0.05, "trim", 0.012)
    for x in (x0 - 0.12, x1 + 0.12):
        b.box(x - 0.07, x + 0.07, z1 + 0.10, t, -0.13, 0.05, "trim", 0.02)
    if pediment == "tri":
        b.prism([(x0 - 0.28, t + 0.09), (x1 + 0.28, t + 0.09), (c, t + 0.43)], -0.20, 0.05, "trim")
        b.prism([(x0 - 0.04, t + 0.13), (x1 + 0.04, t + 0.13), (c, t + 0.34)], -0.205, -0.19, "rust")
    elif pediment == "arc":
        arc = [(c + (x1 - x0 + 0.56) / 2 * math.cos(a), t + 0.09 + 0.33 * math.sin(a))
               for a in np.linspace(0, math.pi, 13)]
        b.prism(arc, -0.20, 0.05, "trim")


def historic(pediment: str) -> Bay:
    b = Bay(3.0, 3.9)
    x0, x1, z0, z1 = 0.90, 2.10, 0.92, 2.98
    b.wall([(x0, x1, z0, z1)])
    hist_window(b, x0, x1, z0, z1, pediment)
    b.band(0.0, 0.10, 0.13)
    b.band(0.10, 0.17, 0.08)
    b.band(3.80, 3.90, 0.06)
    b.box(0, 0.17, 0.17, 3.80, -0.035, 0.05, "trim")                   # the flat pilaster, half in each of two bays
    b.box(b.w - 0.17, b.w, 0.17, 3.80, -0.035, 0.05, "trim")
    return b


def historic_ground() -> Bay:
    b = Bay(3.0, 4.4)
    x0, x1, z0, z1 = 0.32, 2.68, 0.45, 3.05
    b.wall([(x0, x1, 0.12, 3.66)], "rust")
    b.box(x0, x1, 0.12, z0, 0.10, 0.4, "dark")
    b.window(x0, x1, z0, z1, 0.16, "wood", 2, 0.0, 0.07)
    b.box(x0 - 0.02, x1 + 0.02, 3.04, 3.68, -0.06, 0.4, "sign", 0.02)
    b.box(x0 + 0.35, x1 - 0.35, 3.27, 3.47, -0.075, 0.0, "awning", 0.01)
    for k in range(8):                                                 # rusticated courses, cut round the opening
        z = 0.62 + k * 0.46
        for a, c in ((0, x0 - 0.02), (x1 + 0.02, b.w)):
            if c - a > 0.1:
                b.box(a, c, z, z + 0.415, -0.05, 0.05, "rust", 0.012)
    b.band(0.0, 0.12, 0.07, "plinth")
    b.band(4.18, 4.40, 0.14)
    b.band(4.06, 4.18, 0.08)
    return b


def secession(balcony: bool) -> Bay:
    b = Bay(3.2, 3.6)
    x0, x1, z0, z1 = 0.62, 2.58, 0.86 if not balcony else 0.12, 2.80
    b.wall([(x0, x1, z0, z1)])
    b.window(x0, x1, z0, z1, 0.17, "frame", 3, 0.72, 0.05)
    b.box(x0 - 0.12, x1 + 0.12, z0 - 0.09, z0, -0.11, 0.05, "trim", 0.02)
    for s, x in ((-1, x0), (1, x1)):
        b.box(min(x, x + s * 0.09), max(x, x + s * 0.09), z0, z1 + 0.09, -0.03, 0.05, "trim", 0.02)
    b.box(x0 - 0.09, x1 + 0.09, z1, z1 + 0.10, -0.04, 0.05, "trim", 0.02)
    for x in (0.31, b.w - 0.31):                                       # the Secession's vertical bands, a wreath on top
        for k in (-0.11, 0.0, 0.11):
            b.box(x + k - 0.025, x + k + 0.025, 0.35, 2.75, -0.025, 0.05, "trim", 0.01)
        for a in np.linspace(0, 2 * math.pi, 14, endpoint=False):
            b.box(x + 0.19 * math.cos(a) - 0.045, x + 0.19 * math.cos(a) + 0.045, 3.0 + 0.19 * math.sin(a) - 0.045,
                  3.0 + 0.19 * math.sin(a) + 0.045, -0.06, 0.05, "trim", 0.02)
    b.band(3.44, 3.60, 0.05)
    if balcony:
        b.box(0.35, 2.85, 0.0, 0.13, -0.85, 0.05, "stone", 0.02)
        for x in (0.6, 2.6):
            b.box(x - 0.09, x + 0.09, -0.25, 0.0, -0.55, 0.05, "trim", 0.03)
        for k in range(21):
            b.cyl(0.40 + k * 0.12, 0.13, 1.08, -0.80, 0.010, "iron", 6)
        b.box(0.37, 2.83, 1.06, 1.11, -0.83, -0.77, "iron")
        b.box(0.37, 2.83, 0.60, 0.63, -0.81, -0.79, "iron")
    return b


def secession_ground() -> Bay:
    b = Bay(3.2, 4.2)
    x0, x1 = 0.24, 2.96
    b.wall([(x0, x1, 0.0, 3.62)], "stone")
    b.box(x0, x1, 0.0, 0.42, 0.10, 0.4, "anthracite")
    b.window(x0, x1, 0.42, 2.72, 0.14, "anthracite", 2, 0.0, 0.05)
    b.box(x0, x1, 2.70, 2.80, 0.08, 0.40, "anthracite", 0.01)
    b.window(x0, x1, 2.78, 3.14, 0.12, "anthracite", 4, 0.0, 0.04)
    b.box(x0, x1, 3.12, 3.64, -0.04, 0.3, "anthracite", 0.02)
    b.box(x0 + 0.5, x1 - 0.5, 3.27, 3.46, -0.055, 0.0, "awning", 0.01)
    b.band(3.98, 4.20, 0.10)
    return b


def interwar() -> Bay:
    b = Bay(3.6, 3.15)
    x0, x1, z0, z1 = 0.55, 3.05, 0.90, 2.42
    b.wall([(x0, x1, z0, z1)])
    b.box(x0, x1, z1 - 0.20, z1, 0.02, 0.2, "shutter")                # the roller shutter's box and its first slats
    b.window(x0, x1, z0, z1 - 0.20, 0.14, "wood", 3, 0.0, 0.055)
    b.box(x0 - 0.06, x1 + 0.06, z0 - 0.06, z0, -0.08, 0.05, "stone", 0.01)
    b.band(3.09, 3.15, 0.02, "plaster")
    return b


def interwar_ground() -> Bay:
    b = Bay(3.6, 3.7)
    x0, x1 = 0.30, 3.30
    b.wall([(x0, x1, 0.0, 3.05)], "stone")
    b.box(x0, x1, 0.0, 0.5, 0.12, 0.4, "stone")
    b.window(x0, x1, 0.5, 2.5, 0.16, "alu", 2, 0.0, 0.05)
    b.box(x0, x1, 2.5, 3.05, -0.03, 0.3, "awning", 0.02)
    b.box(x0 + 0.7, x1 - 0.7, 2.66, 2.88, -0.05, 0.0, "sign", 0.01)
    b.band(3.52, 3.70, 0.24, "concrete")
    return b


def slab(loggia: bool) -> Bay:
    b = Bay(3.4, 2.85)
    if loggia:
        x0, x1 = 0.14, 3.26
        b.wall([(x0, x1, 0.14, 2.68)], "concrete")
        for z in (0.0, 2.72):
            b.box(0, b.w, z, z + 0.13, -0.04, 0.4, "concrete")
        b.box(x0, x1, 0.14, 2.68, 1.15, 1.25, "plaster")
        b.window(x0 + 0.15, x0 + 1.75, 1.02, 2.40, 1.05, "frame", 2, 0.0, 0.06, "curtain")
        b.window(x0 + 1.95, x0 + 2.85, 0.20, 2.40, 1.05, "frame", 1, 0.0, 0.07)
        b.box(x0, x1, 0.14, 1.12, -0.02, 0.05, "clad", 0.01)
        b.box(x0, x1, 1.12, 1.18, -0.05, 0.08, "alu", 0.01)
    else:
        x0, x1, z0, z1 = 0.62, 2.78, 0.92, 2.36
        b.wall([(x0, x1, z0, z1)])
        b.window(x0, x1, z0, z1, 0.12, "frame", 2, 0.0, 0.065, "curtain")
        b.box(x0, x1, z1 - 0.52, z1, 0.05, 0.1, "shutter")
        for k in range(8):
            b.box(x0, x1, z1 - 0.52 + k * 0.065, z1 - 0.52 + k * 0.065 + 0.05, 0.035, 0.06, "shutter", 0.008)
        b.box(x0 - 0.04, x1 + 0.04, z0 - 0.05, z0, -0.06, 0.05, "alu", 0.008)
        b.box(0, 0.012, 0, b.h, -0.002, 0.02, "dark")                  # the panels' joints
        b.box(b.w - 0.012, b.w, 0, b.h, -0.002, 0.02, "dark")
        b.box(0, b.w, 0.0, 0.022, -0.003, 0.02, "dark")
    return b


def slab_ground() -> Bay:
    b = Bay(3.4, 3.2)
    x0, x1 = 0.45, 2.95
    b.wall([(x0, x1, 0.1, 2.60)], "concrete")
    b.box(x0, x1, 0.1, 0.75, 0.10, 0.4, "concrete")
    b.window(x0, x1, 0.75, 2.60, 0.12, "alu", 3, 0.0, 0.05)
    b.band(3.0, 3.2, 0.30, "concrete")
    return b


def modern(kind: int) -> Bay:
    b = Bay(3.0, 3.25)
    if kind == 0:
        x0, x1, z0, z1 = 0.30, 1.70, 0.18, 2.72
        b.wall([(x0, x1, z0, z1)], "clad")
        b.window(x0, x1, z0, z1, 0.18, "anthracite", 1, 0.0, 0.05)
        for k in range(9):                                             # a French balcony's rail
            b.box(x0 + k * (x1 - x0) / 8 - 0.008, x0 + k * (x1 - x0) / 8 + 0.008, z0, z0 + 0.98, -0.03, -0.014, "anthracite")
        b.box(x0 - 0.03, x1 + 0.03, z0 + 0.97, z0 + 1.02, -0.05, 0.0, "anthracite")
        for x in (0.0, 1.85):
            b.box(x, x + 0.012, 0, b.h, -0.002, 0.02, "dark")
        for z in (0.0, 1.62, 3.0):
            b.box(0, b.w, z, z + 0.012, -0.003, 0.02, "dark")
    else:                                                              # the curtain wall
        b.box(0, b.w, 0, b.h, 0.10, 0.4, "dark")
        b.box(0, b.w, 0, 0.62, 0.02, 0.1, "anthracite")
        b.box(0, b.w, 0.62, b.h, 0.03, 0.1, "glass")
        for a, c in ((0, 0.03), (1.47, 1.53), (b.w - 0.03, b.w)):
            b.box(a, c, 0, b.h, -0.07, 0.1, "alu")
        for a, c in ((0, 0.05), (0.595, 0.645)):
            b.box(0, b.w, a, c, -0.04, 0.1, "alu")
    return b


def modern_ground() -> Bay:
    b = Bay(3.0, 4.0)
    b.wall([(0.0, b.w, 0.0, 3.35)], "clad")
    b.box(0, b.w, 0, 0.12, 0.05, 0.4, "stone")
    b.window(0, b.w, 0.12, 3.35, 0.10, "anthracite", 2, 0.78, 0.05)
    b.box(0, b.w, 3.35, 3.44, -0.10, 0.1, "anthracite")
    return b


def house() -> Bay:
    b = Bay(3.6, 2.95)
    x0, x1, z0, z1 = 1.05, 2.55, 0.90, 2.22
    b.wall([(x0, x1, z0, z1)])
    b.box(x0, x1, z1 - 0.18, z1, 0.03, 0.2, "shutter")
    b.window(x0, x1, z0, z1 - 0.18, 0.12, "frame", 2, 0.0, 0.065, "glass")
    b.box(x0 - 0.07, x1 + 0.07, z0 - 0.06, z0, -0.09, 0.05, "stone", 0.01)
    return b


def carriage_door() -> Bay:
    """The carriage door of a Lower Town house: every such house has one, and it breaks the row of shops."""
    b = Bay(3.0, 4.4)
    x0, x1, z1 = 0.55, 2.45, 3.35
    b.wall([(x0, x1, 0.0, z1)], "rust")
    b.box(x0, x1, 0, 2.55, 0.30, 0.4, "wood")
    for s in (0, 1):
        a = x0 + 0.04 + s * 0.95
        b.box(a, a + 0.87, 0.05, 2.50, 0.25, 0.35, "wood", 0.01)
        for z0, z1b in ((0.20, 0.85), (1.0, 1.65), (1.8, 2.35)):
            b.box(a + 0.12, a + 0.75, z0, z1b, 0.22, 0.3, "wood", 0.02)
    b.box(x0, x1, 2.50, 2.62, 0.20, 0.40, "wood", 0.01)
    b.window(x0, x1, 2.60, z1, 0.26, "wood", 4, 0.0, 0.05)
    for s, x in ((-1, x0), (1, x1)):
        b.box(min(x, x + s * 0.28), max(x, x + s * 0.28), 0, z1, -0.09, 0.05, "stone", 0.02)     # up to the lintel, not into it
    b.box(x0 - 0.28, x1 + 0.28, z1, z1 + 0.28, -0.09, 0.05, "stone", 0.02)
    b.box(1.36, 1.64, z1 - 0.02, z1 + 0.42, -0.17, 0.05, "stone", 0.03)
    b.band(0.0, 0.12, 0.05, "plinth")
    b.band(4.18, 4.40, 0.14)
    b.band(4.06, 4.18, 0.08)
    return b


# The order is web/walls.js LAYER: change both together.
LAYERS = [lambda: historic("tri"), lambda: historic("arc"), historic_ground, carriage_door,
          lambda: secession(False), lambda: secession(True), secession_ground, interwar,
          interwar_ground, lambda: slab(False), lambda: slab(True), slab_ground,
          lambda: modern(0), lambda: modern(1), modern_ground, house]


# ---------- baking ----------
def material(name: str, what: str):
    key = f"{name}.{what}"
    if key in bpy.data.materials:
        return bpy.data.materials[key]
    colour, tint, glass, metal, dirt = M[name]
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out, em = nt.nodes.new("ShaderNodeOutputMaterial"), nt.nodes.new("ShaderNodeEmission")
    nt.links.new(em.outputs[0], out.inputs[0])
    if what == "mask":
        em.inputs[0].default_value = (tint, glass, metal, 1)
        return m
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    if what == "normal":                                               # (x right, up, depth)
        def expr(op, a, b):
            n = nt.nodes.new("ShaderNodeMath")
            n.operation = op
            for i, v in enumerate((a, b)):
                if isinstance(v, (int, float)):
                    n.inputs[i].default_value = v
                else:
                    nt.links.new(v, n.inputs[i])
            return n.outputs[0]
        sn, sp = nt.nodes.new("ShaderNodeSeparateXYZ"), nt.nodes.new("ShaderNodeSeparateXYZ")
        nt.links.new(geo.outputs["Normal"], sn.inputs[0])
        nt.links.new(geo.outputs["Position"], sp.inputs[0])
        comb = nt.nodes.new("ShaderNodeCombineXYZ")
        nt.links.new(expr("ADD", expr("MULTIPLY", sn.outputs[0], 0.5), 0.5), comb.inputs[0])
        nt.links.new(expr("ADD", expr("MULTIPLY", sn.outputs[2], 0.5), 0.5), comb.inputs[1])
        # depth: 0.25 m in front of the wall is 1, half a metre behind it 0
        nt.links.new(expr("SUBTRACT", 0.3333, expr("MULTIPLY", sp.outputs[1], 1.3333)), comb.inputs[2])
        nt.links.new(comb.outputs[0], em.inputs[0])
        return m
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 8
    ao.inputs["Distance"].default_value = 0.7
    pw = nt.nodes.new("ShaderNodeMath")
    pw.operation = "POWER"
    pw.inputs[1].default_value = 0.85
    nt.links.new(ao.outputs["AO"], pw.inputs[0])
    noise, streak = nt.nodes.new("ShaderNodeTexNoise"), nt.nodes.new("ShaderNodeTexNoise")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (5.0, 5.0, 0.7)
    nt.links.new(geo.outputs["Position"], noise.inputs["Vector"])
    nt.links.new(geo.outputs["Position"], mp.inputs["Vector"])
    nt.links.new(mp.outputs[0], streak.inputs["Vector"])
    noise.inputs["Scale"].default_value, noise.inputs["Detail"].default_value = 2.2, 8
    streak.inputs["Scale"].default_value, streak.inputs["Detail"].default_value = 1.6, 4
    mix = nt.nodes.new("ShaderNodeMath")
    mix.operation = "ADD"
    nt.links.new(noise.outputs[0], mix.inputs[0])
    nt.links.new(streak.outputs[0], mix.inputs[1])
    rng = nt.nodes.new("ShaderNodeMapRange")
    rng.inputs["From Min"].default_value, rng.inputs["From Max"].default_value = 0.6, 1.4
    rng.inputs["To Min"].default_value, rng.inputs["To Max"].default_value = 1 - 0.13 * dirt, 1 + 0.05 * dirt
    nt.links.new(mix.outputs[0], rng.inputs["Value"])
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    nt.links.new(pw.outputs[0], mul.inputs[0])
    nt.links.new(rng.outputs[0], mul.inputs[1])
    em.inputs[0].default_value = (*lin(colour), 1)
    nt.links.new(mul.outputs[0], em.inputs[1])
    return m


def bake(b: Bay, tmp: Path) -> list[np.ndarray]:
    sc = bpy.context.scene
    obs = []
    for k in (-1, 0, 1):                                               # its neighbours, so the edges are shaded right
        for f in (-1, 0, 1):
            bm = b.bm.copy()
            me = bpy.data.meshes.new("bay")
            bm.to_mesh(me)
            bm.free()
            ob = bpy.data.objects.new("bay", me)
            ob.location = (k * b.w, 0, f * b.h)
            bpy.context.collection.objects.link(ob)
            obs.append(ob)
    cam = bpy.data.objects.get("cam") or bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    if cam.name not in bpy.context.collection.objects:
        bpy.context.collection.objects.link(cam)
    cam.data.type, cam.data.ortho_scale = "ORTHO", max(b.w, b.h)
    cam.location, cam.rotation_euler = (b.w / 2, -5, b.h / 2), (math.pi / 2, 0, 0)
    sc.camera = cam
    k = 1.0 if b.w >= b.h else b.w / b.h
    sc.render.resolution_x, sc.render.resolution_y = round(PX * k), round(PX * k * b.h / b.w)
    sc.render.resolution_percentage = 100
    out = []
    for what in ("colour", "normal", "mask"):
        for ob in obs:
            ob.data.materials.clear()
            for m in b.mats:
                ob.data.materials.append(material(m, what))
            idx = [f.material_index for f in b.bm.faces]
            ob.data.polygons.foreach_set("material_index", idx)
        sc.cycles.samples = 16 if what == "colour" else 4
        sc.view_settings.view_transform = "Standard" if what == "colour" else "Raw"
        sc.render.filepath = str(tmp / f"{what}.png")
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(sc.render.filepath, check_existing=False)
        img.colorspace_settings.name = "Non-Color"
        img.scale(PX, PX)
        px = np.empty(PX * PX * 4, np.float32)
        img.pixels.foreach_get(px)
        out.append(px.reshape(PX, PX, 4)[:, :, :3].copy())
        bpy.data.images.remove(img)
    for ob in obs:
        me = ob.data
        bpy.data.objects.remove(ob)
        bpy.data.meshes.remove(me)
    return out


def save(arr: np.ndarray, path: Path, quality: int) -> None:
    h, w = arr.shape[:2]
    img = bpy.data.images.new(path.stem, w, h, alpha=False)
    img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(np.dstack([arr, np.ones((h, w), np.float32)]).astype(np.float32).ravel())
    img.file_format = "WEBP" if path.suffix == ".webp" else "PNG"
    img.save(filepath=str(path.resolve()), quality=quality)
    print(path.name, f"{path.stat().st_size / 1024:.0f} KB")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=Path("web/models"))
    ap.add_argument("--preview", type=Path)
    ap.add_argument("--only")
    args = ap.parse_args(sys.argv[1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="cycles")
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.use_denoising = False
    sc.render.film_transparent = False
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGB"
    folder = args.preview or args.out
    folder.mkdir(parents=True, exist_ok=True)
    pick = [int(i) for i in args.only.split(",")] if args.only else range(len(LAYERS))
    atlas = [np.zeros((PX * GRID, PX * GRID, 3), np.float32) for _ in range(3)]
    for i in pick:
        for a, layer in zip(atlas, bake(LAYERS[i](), folder), strict=True):
            r, c = GRID - 1 - i // GRID, i % GRID                      # Blender's rows start at the bottom
            a[r * PX:(r + 1) * PX, c * PX:(c + 1) * PX] = layer
    for what in ("colour", "normal", "mask"):
        (folder / f"{what}.png").unlink()
    ext = ".png" if args.preview else ".webp"
    save(atlas[0], folder / f"facade-colour{ext}", 82)
    save(atlas[1], folder / f"facade-normal{ext}", 84)
    save(atlas[2][::2, ::2], folder / f"facade-mask{ext}", 80)


if __name__ == "__main__":
    main()
