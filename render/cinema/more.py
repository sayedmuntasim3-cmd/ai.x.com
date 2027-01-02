"""Cinema 3D, Deepwater: the shear rams cut open, the burning rig going down, and the oil on the sea floor.

Rams (Chemical Safety Board executive summary 2016; National Commission report p.92-93): pressure differences buckled the
drill pipe and pushed it off centre inside the preventer; the blind shear ram closed on it there and could not seal.
Sinking (National Commission report p.130-132): the rig burned for two days and sank on 22 April in daylight; boats
poured water on it; the riser bent and broke, and oil flowed from its broken end on the sea floor."""
import math
import os
import bpy
import numpy as np
from mathutils import Vector
from scene import points, place
from plume import Plume
from gas import Gas, smoke_mat, fire_mat
import rig as R
import water as W
import deep as D
from parts import Drops, Streaks, lit_mat, flicker, haze_all, fog_all, moon


# ---------------------------------------------------------------- the rams
def _solid(name, verts, faces, mat, bevel=0.006):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.materials.append(mat)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if bevel: m = o.modifiers.new("edge", "BEVEL"); m.width = bevel; m.segments = 2; m.limit_method = "ANGLE"
    return o


def _prism(name, outline, z0, z1, mat, cut=None, bevel=0.006):
    """An outline in x-y raised from z0 to z1; `cut` colours the top face, as a section is drawn."""
    n = len(outline)
    v = [(x, y, z0) for x, y in outline] + [(x, y, z1) for x, y in outline]
    f = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    o = _solid(name, v, f, mat, bevel)
    if cut: o.data.materials.append(cut); o.data.polygons[1].material_index = 1
    return o


BORE, PIPE = 0.238, 0.070


def rams(sc, lib, shot):
    """The preventer cut open at the blind shear ram: the pipe buckles aside, the blades close, and cannot meet."""
    w = bpy.data.worlds.new("deep"); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (0.0025, 0.009, 0.018, 1)
    body = R.paint("ram-body", (0.055, 0.062, 0.07), 0.42, 0.55, wear=0.35, scale=9.0)
    cut = R.paint("ram-cut", (0.36, 0.055, 0.025), 0.6, 0.1, wear=0.1, scale=12.0)
    blade = R.paint("ram-blade", (0.55, 0.57, 0.58), 0.25, 0.9, wear=0.2, scale=14.0)
    yellow = R.paint("ram-piston", (0.62, 0.38, 0.02), 0.45, 0.2, wear=0.3, scale=8.0)
    pipe_m = R.paint("ram-pipe", (0.20, 0.16, 0.13), 0.35, 0.8, wear=0.5, scale=14.0)

    def half_block(z0, z1):
        """The back half of the preventer's body with its bore: the front half is taken away to see in."""
        arc = [(BORE * math.cos(a), BORE * math.sin(a)) for a in np.linspace(0, math.pi, 28)]
        _prism("block", [(1.0, 0.0), (1.0, 0.62), (-1.0, 0.62), (-1.0, 0.0), (-BORE, 0.0)] + arc[::-1][1:-1] + [(BORE, 0.0)], z0, z1, body, cut)
    half_block(-1.05, -0.115)                         # below the blades
    _prism("back", [(-1.0, 0.44), (1.0, 0.44), (1.0, 0.62), (-1.0, 0.62)], 0.20, 0.75, body, cut)   # the wall behind, cut low
    for s in (-1, 1):                                 # the sides of the slot the rams ride in
        _prism("cheek", [(s * BORE, 0.30), (s * 1.0, 0.30), (s * 1.0, 0.62), (s * BORE, 0.62)][::s], -0.115, 0.14, body, cut)
        _prism("floor", [(s * BORE, 0.0), (s * 1.0, 0.0), (s * 1.0, 0.30), (s * BORE, 0.30)][::s], -0.115, -0.085, body, cut, 0.002)
    wall = bpy.data.materials.new("ram-bore"); wall.use_nodes = True
    p = wall.node_tree.nodes["Principled BSDF"]; p.inputs["Base Color"].default_value = (0.015, 0.014, 0.013, 1); p.inputs["Roughness"].default_value = 0.5
    arc = np.linspace(0, math.pi, 40)
    for z0, z1 in ((-1.05, -0.115), (-0.115, 0.14)):
        v = [(BORE * 0.996 * math.cos(a), BORE * 0.996 * math.sin(a), z) for z in (z0, z1) for a in arc]
        _solid("bore", v, [(i, i + 1, 41 + i, 40 + i) for i in range(39)], wall, 0)
    rams_ = []
    for s in (-1, 1):
        root = bpy.data.objects.new("ram", None); sc.collection.objects.link(root)
        z0, z1 = (-0.080, 0.005) if s < 0 else (0.008, 0.093)   # the two blades pass one over the other
        # the blade: a flat shear edge in front, a V toward the back that stops short of the bore's side
        out = [(0.0, -0.01), (0.0, 0.135), (0.07, 0.215), (0.11, 0.275), (0.62, 0.275), (0.62, -0.01)]
        o = _prism("blade", [(s * x, y) for x, y in out][::s], z0, z1, blade, None, 0.008); o.parent = root
        o = _prism("carrier", [(s * x, y) for x, y in [(0.36, -0.02), (0.36, 0.285), (0.72, 0.285), (0.72, -0.02)]][::s], -0.082, 0.11, body, cut, 0.012); o.parent = root
        b = R.Builder("piston")
        b.tube(blade, (s * 0.72, 0.14, 0.06), (s * 1.35, 0.14, 0.06), 0.075, 24, caps=True)
        b.tube(yellow, (s * 0.80, 0.14, 0.06), (s * 0.90, 0.14, 0.06), 0.14, 24, caps=True)
        for o in b.make(root): pass
        rams_.append((root, s))
        _prism("bonnet", [(s * x, y) for x, y in [(1.0, -0.02), (1.0, 0.32), (1.45, 0.32), (1.45, -0.02)]][::s], -0.14, -0.05, yellow, cut)
    # the pipe: rings up its length, moved as it buckles and is squeezed
    nz, na = 160, 40
    zs = np.linspace(-1.25, 1.15, nz); ang = np.linspace(0, 2 * math.pi, na, endpoint=False)
    idx = np.arange(nz * na).reshape(nz, na)
    faces = [(int(idx[j, i]), int(idx[j, (i + 1) % na]), int(idx[j + 1, (i + 1) % na]), int(idx[j + 1, i])) for j in range(nz - 1) for i in range(na)]
    pipe = _solid("pipe", np.zeros((nz * na, 3)).tolist(), faces, pipe_m, 0)
    pipe.data.polygons.foreach_set("use_smooth", np.ones(len(faces), bool))
    joints = [-0.72, 0.62]

    def ease(t, a, b):
        x = min(1.0, max(0.0, (t - a) / (b - a)))
        return x * x * (3 - 2 * x)

    lip = R.Builder("lip")
    for j in range(na):  # the cut end of the pipe, drawn bright, as a section is
        a0, a1 = 2 * math.pi * j / na, 2 * math.pi * (j + 1) / na
        lip.add(blade, [(PIPE * f * math.cos(q), PIPE * f * math.sin(q), 0) for q, f in ((a0, 1.02), (a1, 1.02), (a1, 0.70), (a0, 0.70))], [(0, 1, 2, 3)])
    lip = lip.make()[0]

    def shape(bend, squeeze, top):
        z = np.minimum(zs, top)
        y = 0.020 + bend * 0.160 * np.exp(-((z - 0.02) / 0.42) ** 2)
        x = bend * 0.030 * np.exp(-((z - 0.02) / 0.55) ** 2) * np.sin(z * 2.2 + 0.6)
        sq = squeeze * np.exp(-((z - 0.005) / 0.085) ** 2)
        r = np.full(nz, PIPE)
        for q in joints: r = r + 0.016 * np.exp(-((z - q) / 0.06) ** 8)
        rx = r * (1 + 0.30 * sq); ry = r * (1 - 0.30 * sq)
        v = np.stack([x[:, None] + rx[:, None] * np.cos(ang), y[:, None] + ry[:, None] * np.sin(ang), np.repeat(z[:, None], na, 1)], -1)
        pipe.data.vertices.foreach_set("co", v.astype(np.float32).ravel()); pipe.data.update()
        lip.location = (x[-1], y[-1], top + 0.001); lip.scale = (rx[-1] / PIPE, ry[-1] / PIPE, 1); lip.hide_render = top > 1.0

    # what comes up from the well: oil and gas, dark and fast, past the blades that did not meet
    cell = 0.0105
    gush = Plume((64, 64, 176), [32, 32, 4, 6], seed=17, buoy=0.02, weight=0.0, jet=(0.0, 0.0, 1.9), swirl=0.3, burn=0, cool=0.99, fade=0.99, soot=1.0, fuel=0.0, rough=0.9, start=0, grow=8, reach=110)
    g = Gas("oil", gush, {"d": smoke_mat("smoke-oil", colour=(0.34, 0.16, 0.03), thick=32.0, anis=0.1, low=0.06, grain=0.7, size=0.035)}, at=(0, 0.075, -0.95), cell=cell)
    beads = Drops(5000, None, 31)
    streaks = Streaks(beads, lit_mat("oil-bead", (0.10, 0.045, 0.008), 0.15, 0.8), 0.022, "beads")
    specks = D.snow([((-1.6, -1.6, -1.2), (1.6, 0.5, 1.4), 900)], 0, 9, (0.002, 0.006))
    R.lamp("AREA", (-1.6, -1.7, 1.8), 55, (0.88, 0.94, 1.0), 1.4, aim=(0, 0.1, 0))
    R.lamp("AREA", (1.9, -1.1, 0.5), 25, (1.0, 0.80, 0.58), 0.8, aim=(0, 0.1, 0))
    R.lamp("AREA", (0.3, 1.6, 1.5), 40, (0.35, 0.6, 1.0), 0.8, aim=(0, 0, 0))
    R.lamp("POINT", (0, -0.55, -0.6), 5, (1.0, 0.75, 0.5), 0.1)
    T_BEND, T_CLOSE, T_STOP = (0.4, 2.0), (2.6, 3.7), 3.7
    state = {"i": 0}

    def alive(t, f):
        bend = ease(t, *T_BEND)
        close = ease(t, *T_CLOSE)
        # they stop short, then strain at it and give a hair back
        gap = 0.60 * (1 - close) + 0.048 * close + (0.006 * math.sin((t - T_STOP) * 34) * math.exp(-(t - T_STOP) * 2.0) if t > T_STOP else 0.0)
        for root, s in rams_: root.location.x = s * gap
        shape(bend, ease(t, T_CLOSE[0] + 0.75, T_STOP), 1.15 - ease(t, 2.1, 3.0) * 1.05)
        while state["i"] <= f:
            tt = state["i"] / FPS_
            beads.throw(2 if tt < T_STOP else 14, (0.0, 0.07, -0.45), 0.025, 1.2 if tt < T_STOP else 2.0, 0.06 if tt < T_STOP else 0.2, (0.002, 0.006))
            beads.v[:, 2] += 9.81 / FPS_ * 0.9  # in water it does not fall back
            beads.fly(1 / FPS_, -2.0); beads.r[beads.p[:, 2] > 1.5] = 0; state["i"] += 1
        streaks.show(); specks(t)
        gush.a["jet"] = (0.0, 0.0, 1.9 if t < T_STOP else 2.6)
        gush.to(40 + f); g.show()
    fog_all(40, skip=("ram-", "oil-"), lift=0.6)
    return alive


FPS_ = 24


# ---------------------------------------------------------------- the rig goes down
def boat(at, turn, hull, white):
    """A plain supply boat: no real vessel's lines or name."""
    b = R.Builder("boat")
    b.box(hull, (-22, -6, -1), (16, 6, 3.6)); b.add(hull, [(16, -6, -1), (16, 6, -1), (27, 0, -1), (16, -6, 4.4), (16, 6, 4.4), (29, 0, 4.4)], [(0, 2, 5, 3), (2, 1, 4, 5), (3, 5, 4), (0, 1, 2)])
    b.box(white, (5, -5, 3.6), (16, 5, 9.0)); b.box(white, (8, -4, 9.0), (15, 4, 12.0)); b.tube(white, (10, 0, 12), (10, 0, 19), 0.3)
    b.tube(white, (-4, 0, 3.6), (-4, 0, 9), 0.5, 10); b.rail(white, [(-22, -6, 3.6), (5, -6, 3.6)]); b.rail(white, [(-22, 6, 3.6), (5, 6, 3.6)])
    root = bpy.data.objects.new("boat", None); bpy.context.scene.collection.objects.link(root)
    root.location = at; root.rotation_euler = (0, 0, turn)
    b.make(root)
    return root


def sinking(sc, lib, shot):
    """Daylight under its own smoke: the rig lists, the sea climbs the columns, boats pour water on it, and it goes."""
    W.sky(os.path.join(lib, "kloofendal_48d_partly_cloudy_puresky.hdr"), 0.55, shot.get("turn", 0), (0.92, 0.95, 1.0))
    root, _ = R.build(night=False, lit=False, **(dict(R.CITED, detail=True) if shot.get("cited") else {}))
    fps = shot.get("fps", FPS_)
    sea = W.sea_mat((0.006, 0.030, 0.042), 0.12)
    sea_at = W.ocean(sea, wind=10.0, height=1.3)
    cell = 2.6
    p = Plume((112, 112, 160), [40, 56, 8, 12], seed=13, buoy=0.035, weight=0.004, jet=(0.0, 0.0, 1.2), wind=(0.55, 0.05), swirl=0.34, burn=0.09, cool=0.958, fade=0.999, soot=3.2, rough=1.0)
    g = Gas("col", p, {"d": smoke_mat("smoke-col", colour=(0.030, 0.027, 0.025), thick=0.55, low=0.04, grain=0.35, size=9.0), "t": fire_mat("fire-col", 2.6, low=0.3, high=1.7, grain=0.5, size=6.0)}, at=(34, 0, 18), cell=cell)
    steam = Plume((96, 96, 40), [[48, 48, 3, 7], [30, 50, 3, 6], [64, 46, 3, 6], [44, 34, 3, 5]], seed=29, buoy=0.01, weight=0.004, jet=(0.0, 0.0, 0.55), wind=(0.3, 0.0), swirl=0.4, burn=0, cool=0.96, fade=0.975, soot=0.8, fuel=0.0, rough=1.0)
    g2 = Gas("steam", steam, {"d": smoke_mat("gas-steam", colour=(0.85, 0.87, 0.9), thick=0.16, anis=0.3, low=0.05, grain=0.6, size=4.0)}, at=(-6, 0, -4), cell=1.6)
    white_drop = lit_mat("foam-drop", (0.85, 0.9, 0.92), 0.6)
    foam = Drops(26000, white_drop, 41, "foam")
    mist = lit_mat("foam-spray", (0.85, 0.9, 0.92), 0.7); mist.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.3
    hose = Drops(90000, None, 43); jets = Streaks(hose, mist, 0.075, "hose")
    hull = R.paint("boat-hull", (0.05, 0.09, 0.16), 0.5, wear=0.4, scale=0.8)
    red = R.paint("boat-red", (0.35, 0.05, 0.03), 0.5, wear=0.4, scale=0.8)
    white = R.paint("boat-white", (0.6, 0.6, 0.58), 0.5, wear=0.3, scale=0.8)
    boats = [(boat((-120, -95, 0), math.radians(35), red, white), Vector((-106, -86, 12))), (boat((135, -80, 0), math.radians(150), hull, white), Vector((121, -72, 12)))]
    glow = [R.lamp("POINT", at, 0, (1.0, 0.45, 0.1), 8) for at in ((34, -14, 40), (30, 0, 70))]
    R.lamp("SUN", (0, 0, 300), 1.6, (1.0, 0.9, 0.78), aim=(150, 220, 100))
    g_ = np.random.default_rng(3)
    base = shot.get("prewarm", 140)
    state = {"i": 0}
    total = shot["seconds"]

    def pose(tt):
        k = max(0.0, tt) / total
        list_ = math.radians(9 + 17 * k ** 1.4); down = -(6 + 16 * k ** 1.5)
        return list_, down

    def alive(t, f):
        sea_at(t)
        list_, down = pose(t)
        root.rotation_euler = (math.radians(3 + 4 * t / total), list_, 0); root.location = (0, 0, down)
        while state["i"] <= f + int(1.5 * fps):  # the water jets and the foam have been going before the shot opens
            tt = state["i"] / fps - 1.5
            _, d = pose(tt)
            n = 320  # foam where the sea breaks against the columns and the deck edge
            x = g_.choice([-37.0, 37.0], n) + g_.uniform(-10, 10, n); y = g_.choice([-31.5, 31.5], n) + g_.uniform(-10, 10, n)
            k = (foam.at + np.arange(n)) % len(foam.r); foam.at += n
            foam.p[k] = np.stack([x, y, np.full(n, 0.5)], -1)
            foam.v[k] = np.stack([g_.normal(0, 2.0, n), g_.normal(0, 2.0, n), np.abs(g_.normal(0, 4.5, n))], -1)
            foam.r[k] = 0.06 + 0.3 * g_.random(n) ** 3
            foam.fly(1 / fps, -1.0)
            for boat_, mouth in boats:
                aim_ = Vector((mouth.x * 0.28, mouth.y * 0.3, 30))
                flight = 2.6
                v = (aim_ - mouth) / flight + Vector((0, 0, 9.81 * flight / 2))
                n = 600
                k = (hose.at + np.arange(n)) % len(hose.r); hose.at += n
                u = g_.random(n)[:, None] / fps
                vel = np.array(v) + g_.normal(0, 1.0, (n, 3))
                hose.p[k] = np.array(mouth) + vel * u; hose.v[k] = vel; hose.r[k] = 0.035 + 0.11 * g_.random(n) ** 3
            hose.v[:, 2] -= 9.81 / fps; hose.p += hose.v / fps; hose.r[hose.p[:, 2] < 0] = 0
            state["i"] += 1
        foam.show(); jets.show()
        p.to(base + f); steam.to(70 + f); g.show(); g2.show()
        a = flicker(p, (slice(0, 30),))
        for l in glow: l.data.energy = a * 9.0 * (1 + 0.1 * math.sin(t * 27))
    haze_all((0.23, 0.29, 0.36), 2600, skip=("foam",))
    return alive


# ---------------------------------------------------------------- oil on the sea floor
def oil(sc, lib, shot):
    """The riser lies broken on the sea floor beside the preventer, and crude billows from its open end and its kink."""
    w = D.Sea(); D.seabed(front=-60.0); D.bop()
    steel = R.paint("riser-fallen", (0.42, 0.43, 0.42), 0.45, 0.4, wear=0.5, scale=1.6)
    band = R.paint("flange-fallen", (0.5, 0.28, 0.03), 0.5, 0.2, wear=0.5, scale=2.0)
    dark = lit_mat("riser-mouth", (0.004, 0.003, 0.002), 0.9)
    z = D.FLOOR_Z
    # up from the preventer, folded over at the kink, down to the floor, and along it to the torn end
    pts = [Vector(q) for q in ((0, 0, D.BOP_TOP - 0.3), (0.1, 0, D.BOP_TOP + 2.2), (0.9, -0.1, D.BOP_TOP + 3.0), (2.4, -0.4, D.BOP_TOP + 1.2), (5.2, -1.4, z + 9), (8.0, -3.0, z + 3.0), (10.5, -4.6, z + 0.7), (14, -6.4, z + 0.45), (18.5, -8.0, z + 0.75))]
    b = R.Builder("fallen")
    for i, (a, c) in enumerate(zip(pts, pts[1:])):
        b.tube(steel, a, c, 0.30, 20)
        for off in (-0.45, 0.45): b.tube(steel, a + Vector((off * 0.4, off, 0)), c + Vector((off * 0.4, off, 0)), 0.055, 8)
        m = a.lerp(c, 0.5); d = (c - a).normalized()
        if i % 2: b.tube(band, m, m + d * 0.4, 0.52, 20, caps=True)
    end, d = pts[-1], (pts[-1] - pts[-2]).normalized()
    b.tube(band, end - d * 0.35, end - d * 0.05, 0.50, 24, caps=True); b.tube(dark, end - d * 0.05, end + d * 0.02, 0.27, 24, caps=True)
    b.make()
    cell = 0.13
    mouth = Plume((112, 96, 128), [20, 48, 10, 7.5], seed=23, buoy=0.05, weight=0.001, jet=(1.1, -0.4, 0.8), swirl=0.5, burn=0, cool=0.995, fade=0.998, soot=1.8, fuel=0.0, rough=1.0, reach=30)
    g = Gas("oil", mouth, {"d": smoke_mat("smoke-oil", colour=(0.34, 0.16, 0.04), thick=7.0, anis=0.15, low=0.05, grain=0.55, size=0.5)}, at=(end.x + 36 * cell, end.y, end.z - 10 * cell), cell=cell)
    kink = Plume((64, 64, 112), [32, 32, 6, 3.0], seed=27, buoy=0.016, weight=0.0, jet=(0.25, -0.5, 0.8), swirl=0.42, burn=0, cool=0.988, fade=0.994, soot=0.9, fuel=0.0, rough=1.0, reach=40)
    g2 = Gas("kink", kink, {"d": smoke_mat("smoke-kink", colour=(0.30, 0.14, 0.035), thick=2.2, anis=0.15, low=0.05, grain=0.55, size=0.4)}, at=(1.0, -0.4, D.BOP_TOP + 2.4), cell=0.12)
    R.lamp("AREA", (end.x - 3, end.y - 9, z + 8), 1400, (0.85, 0.93, 1.0), 2.0, aim=(end.x + 3, end.y, z + 3))
    R.lamp("AREA", (end.x + 12, end.y + 6, z + 10), 1600, (0.4, 0.65, 1.0), 3.0, aim=(end.x + 4, end.y, z + 4))
    R.lamp("AREA", (-10, -10, z + 20), 2200, (0.75, 0.88, 1.0), 3.0, aim=(0, 0, z + 10))
    R.lamp("AREA", (end.x + 3, end.y - 6, z + 2), 500, (1.0, 0.85, 0.65), 1.5, aim=(end.x + 4, end.y, z + 5))
    swim = D.rov((end.x + 12.5, end.y - 3.5, z + 4.6), -0.9, 2600, (end.x + 3.0, end.y - 1.0, z + 2.5))
    specks = D.snow([((end.x - 12, end.y - 18, z), (end.x + 14, end.y + 4, z + 16), 2600)], 0, 11)
    moon(0.5)
    fog_all(120, lift=0.7)

    def alive(t, f):
        w.at(sc.camera.location.z); specks(t); swim(t)
        mouth.to(100 + f); kink.to(80 + f); g.show(); g2.show()
    return alive


SCENES = {"rams": rams, "sinking": sinking, "oil": oil}
