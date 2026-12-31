"""Cinema 3D, Deepwater: the negative pressure test, the film's central failure.

Facts (docs/voices/v5/26-deepwater-horizon-v5.facts.md, National Commission report): two readings, the kill line at zero
while the drill pipe held pressure; the pressure was real, the well was not sealed. No pressure figure is drawn because
none is in the script's facts. Both pictures are illustrative: widths are drawn large and the depth is cut short."""
import math
import bpy
import numpy as np
from mathutils import Vector
from scene import points, place
import rig as R
import deep as D

FLUID = (0.10, 0.24, 0.34)


def _mesh(name, v, f, mat, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.materials.append(mat)
    if smooth: me.polygons.foreach_set("use_smooth", np.ones(len(f), bool))
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    return o


def _cut_pipe(name, x, z0, z1, r_out, r_in, steel, fluid, face, n=28):
    """A pipe with its front half taken away: the back wall, the two cut faces, and what stands inside it."""
    a = np.linspace(0, math.pi, n)
    for r, mat in ((r_out, steel), (r_in, steel)):
        v = [(x + r * math.cos(t), r * math.sin(t), z) for z in (z0, z1) for t in a]
        _mesh(name, v, [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], mat)
    for s in (-1, 1):
        _mesh(name + "-cut", [(x + s * r_in, -0.001, z0), (x + s * r_out, -0.001, z0), (x + s * r_out, -0.001, z1), (x + s * r_in, -0.001, z1)], [(0, 1, 2, 3)], face, False)
    if fluid:
        _mesh(name + "-fluid", [(x - r_in, 0.02, z0), (x + r_in, 0.02, z0), (x + r_in, 0.02, z1), (x - r_in, 0.02, z1)], [(0, 1, 2, 3)], fluid, False)


def _liquid(name, colour, glow=0.25):
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*colour, 1); p.inputs["Roughness"].default_value = 0.25
    p.inputs["Emission Color"].default_value = (*colour, 1); p.inputs["Emission Strength"].default_value = glow
    return m


def _words(body, at, size, mat):
    c = bpy.data.curves.new("words", "FONT"); c.body = body; c.size = size; c.align_x = "CENTER"; c.align_y = "CENTER"; c.materials.append(mat)
    o = bpy.data.objects.new("words", c); bpy.context.scene.collection.objects.link(o)
    o.location = at; o.rotation_euler = (math.pi / 2, 0, 0)
    return o


def _gauge(x, z, r, title):
    """A round pressure gauge facing the lens. Returns a setter: 0 = no pressure, 1 = full scale."""
    rim = R.paint("gauge-rim", (0.42, 0.30, 0.10), 0.28, 0.9, wear=0.25, scale=3.0)
    dial = _liquid("gauge-dial", (0.78, 0.76, 0.68), 0.22)
    ink = _liquid("gauge-ink", (0.012, 0.012, 0.012), 0.0)
    red = _liquid("gauge-red", (0.55, 0.02, 0.01), 0.6)
    plate = _liquid("gauge-plate", (0.85, 0.87, 0.9), 0.9)
    b = R.Builder("gauge")
    b.tube(rim, (x, 0.0, z), (x, 0.35, z), r * 1.14, 64, caps=True)
    b.tube(dial, (x, -0.03, z), (x, 0.0, z), r, 64, caps=True)
    b.make()
    th = np.linspace(0, 2 * math.pi, 96)
    ring = R.Builder("bezel")
    for a0, a1 in zip(th, th[1:]):
        ring.tube(rim, (x + r * 1.08 * math.cos(a0), -0.04, z + r * 1.08 * math.sin(a0)), (x + r * 1.08 * math.cos(a1), -0.04, z + r * 1.08 * math.sin(a1)), r * 0.075, 10)
    ring.make()

    def at_angle(f):  # 0 at lower left, clockwise to lower right
        return math.radians(225 - 270 * f)

    def stroke(name, f, r0, r1, w, mat, y):
        a = at_angle(f); u = np.array((math.cos(a), math.sin(a))); n = np.array((-u[1], u[0])) * w
        q = [u * r0 - n, u * r1 - n, u * r1 + n, u * r0 + n]
        _mesh(name, [(x + p[0], y, z + p[1]) for p in q], [(0, 1, 2, 3)], mat, False)
    for i in range(41):
        big = i % 5 == 0
        stroke("tick", i / 40, r * (0.72 if big else 0.82), r * 0.92, r * (0.018 if big else 0.008), ink, -0.035)
    for i in range(60):
        stroke("zone", 0.62 + 0.38 * i / 59, r * 0.93, r * 0.99, r * 0.020, red, -0.036)
    _words("0", (x - r * 0.20, -0.04, z - r * 0.62), r * 0.24, ink)
    _words(title, (x, -0.05, z - r * 1.45), r * 0.27, plate)
    needle = _mesh("needle", [(-r * 0.16, 0, -r * 0.035), (r * 0.84, 0, -r * 0.006), (r * 0.84, 0, r * 0.006), (-r * 0.16, 0, r * 0.035)], [(0, 1, 2, 3)], _liquid("needle", (0.85, 0.06, 0.02), 0.8), False)
    needle.location = (x, -0.09, z)
    b = R.Builder("hub"); b.tube(rim, (x, -0.14, z), (x, -0.04, z), r * 0.08, 24, caps=True); b.make()

    def set_(f):
        needle.rotation_euler = (0, -at_angle(f), 0)
    set_(0.0)
    return set_


def _backdrop(sc):
    w = bpy.data.worlds.new("deep"); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (0.003, 0.010, 0.020, 1)


def test_reading(sc, lib, shot):
    """Two ways into the same closed well, a gauge on each: the drill pipe climbs, the thin kill line stays at nothing."""
    _backdrop(sc)
    steel = R.paint("t-steel", (0.22, 0.24, 0.26), 0.35, 0.8, wear=0.35, scale=4.0)
    face = R.paint("t-face", (0.55, 0.57, 0.58), 0.3, 0.9, wear=0.15, scale=8.0)
    body = R.paint("t-body", (0.55, 0.36, 0.03), 0.5, 0.2, wear=0.4, scale=1.6)
    rubber = R.paint("t-seal", (0.035, 0.035, 0.038), 0.7, 0.0, wear=0.15, scale=4.0)
    rock = D.rock("t-rock", (0.14, 0.11, 0.085), (0.22, 0.175, 0.125), 0.95, 0.7, 1.4)
    drill_fluid = _liquid("t-mud", (0.16, 0.085, 0.030), 0.18)
    calm = _liquid("t-calm", FLUID, 0.20)
    well_fluid = _liquid("t-well", (0.075, 0.050, 0.030), 0.10)
    # the well bore below the closed preventer
    _cut_pipe("casing", 0.0, -9.0, -2.6, 1.05, 0.92, steel, well_fluid, face)
    for s in (-1, 1):
        _mesh("ground", [(s * 1.05, 0.05, -9.0), (s * 9.0, 0.05, -9.0), (s * 9.0, 0.05, -3.9), (s * 1.05, 0.05, -3.9)][::s], [(0, 1, 2, 3)], rock, False)
    # the preventer, shut round the pipe
    for s in (-1, 1):
        b = R.Builder("bop")
        b.box(body, (min(s * 1.1, s * 2.1), 0.0, -2.6), (max(s * 1.1, s * 2.1), 1.0, -0.9))
        for zz in (-2.35, -1.8, -1.25): b.tube(steel, (s * 2.1, 0.4, zz), (s * 2.45, 0.4, zz), 0.2, 20, caps=True)
        b.box(rubber, (min(s * 0.36, s * 1.1), 0.0, -2.05), (max(s * 0.36, s * 1.1), 0.7, -1.45))
        b.make()
    _cut_pipe("neck", 0.0, -2.6, -0.9, 1.15, 1.02, steel, well_fluid, face)
    # the drill pipe up the middle and the thin kill line beside it, joining the well below the seal
    _cut_pipe("drill", 0.0, -6.6, 1.62, 0.36, 0.27, steel, drill_fluid, face)
    _cut_pipe("kill", 3.3, -3.3, 1.62, 0.17, 0.11, steel, calm, face)
    b = R.Builder("kill-in")
    b.tube(steel, (3.3, 0.05, -3.3), (1.05, 0.05, -3.3), 0.17, 16, caps=True)
    b.tube(steel, (3.3, 0.05, -3.42), (3.3, 0.05, -3.18), 0.21, 16, caps=True)
    b.make()
    drill = _gauge(0.0, 3.0, 1.25, "DRILL PIPE")
    kill = _gauge(3.3, 3.0, 1.25, "KILL LINE")
    # pulses of pressure climbing the drill pipe
    g = np.random.default_rng(4)
    n = 260
    start = np.stack([g.uniform(-0.2, 0.2, n), g.uniform(-0.05, 0.0, n), g.random(n)], -1)
    size = (0.018 + 0.05 * g.random(n) ** 2).astype(np.float32)
    rise = points("pulse", n, _liquid("t-pulse", (1.0, 0.34, 0.03), 3.0))
    R.lamp("AREA", (-6, -8, 5), 420, (0.85, 0.92, 1.0), 4.0, aim=(1, 0, 0))
    R.lamp("AREA", (8, -6, -1), 260, (1.0, 0.84, 0.62), 3.0, aim=(1, 0, -1))
    R.lamp("POINT", (1.6, 3.0, 4.0), 160, (0.35, 0.6, 1.0), 0.6)

    def alive(t, f):
        u = np.clip((t - 0.8) / 3.4, 0, 1); u = u * u * (3 - 2 * u)
        drill(0.78 * u + (0.008 * math.sin(t * 23) + 0.005 * math.sin(t * 41)) * u)
        kill(0.0)
        q = (start[:, 2] + t * (0.12 + 0.2 * u)) % 1.0
        pos = np.stack([start[:, 0], start[:, 1], -6.5 + 8.0 * q], -1)
        place(rise, pos, (size * np.clip(u * 1.6 - 0.1, 0, 1) * np.clip((1 - q) * 6, 0, 1)).astype(np.float32))
    return alive


def test_meaning(sc, lib, shot):
    """Down the drill pipe, past its end, to the bottom: gas and oil coming up through the cement. The pressure is real."""
    _backdrop(sc)
    steel = R.paint("m-steel", (0.24, 0.26, 0.28), 0.35, 0.8, wear=0.35, scale=4.0)
    face = R.paint("m-face", (0.55, 0.57, 0.58), 0.3, 0.9, wear=0.15, scale=8.0)
    cement = D.rock("m-cement", (0.30, 0.30, 0.29), (0.44, 0.43, 0.41), 0.95, 0.8, 2.2)
    rock = D.rock("m-rock", (0.13, 0.10, 0.08), (0.23, 0.18, 0.125), 0.95, 0.8, 1.0, beds=0.0)
    sand = D.pay_sand()
    for node in sand.node_tree.nodes:  # the same sandstone, seen from far closer than at the well's true size
        if node.type == "TEX_VORONOI": node.inputs["Scale"].default_value *= 3.2
        if node.type == "BUMP": node.inputs["Distance"].default_value = 0.5
    fluid = _liquid("m-mud", (0.085, 0.052, 0.028), 0.14)
    inner = _liquid("m-inner", (0.15, 0.080, 0.030), 0.20)
    _cut_pipe("casing", 0.0, 0.0, 34.0, 1.62, 1.45, steel, None, face)
    _mesh("well", [(-1.45, 0.45, 0.0), (1.45, 0.45, 0.0), (1.45, 0.45, 34.0), (-1.45, 0.45, 34.0)], [(0, 1, 2, 3)], fluid, False)
    _cut_pipe("drill", 0.0, 15.0, 34.0, 0.42, 0.31, steel, inner, face)
    for s in (-1, 1):
        def wall(x0, x1, z0, z1, y, mat):
            v = [(s * x0, y, z0), (s * x1, y, z0), (s * x1, y, z1), (s * x0, y, z1)]
            _mesh("wall", v[::s], [(0, 1, 2, 3)], mat, False)
        wall(1.62, 2.05, -0.6, 8.0, 0.03, cement)      # cement round the foot of the casing
        wall(2.05, 16.0, 0.0, 34.0, 0.06, rock)
        wall(1.62, 2.05, 8.0, 34.0, 0.06, rock)
    _mesh("sand", [(-16, 0.04, -9.0), (16, 0.04, -9.0), (16, 0.04, 0.0), (-16, 0.04, 0.0)], [(0, 1, 2, 3)], sand, False)
    # the cement plug at the foot, with the ragged ways through it
    g = np.random.default_rng(9)
    zs = np.linspace(0.0, 3.6, 30)
    ways = [(-0.75 + 0.16 * np.sin(zs * 2.3) + g.normal(0, 0.035, 30), 0.10), (0.62 + 0.20 * np.sin(zs * 1.7 + 2) + g.normal(0, 0.035, 30), 0.13)]
    edges = [np.full(30, -1.45)]
    for x, w in ways: edges += [x - w, x + w]
    edges.append(np.full(30, 1.45))
    for left, right in zip(edges[::2], edges[1::2]):
        v = [(float(a), -0.02, float(z)) for a, z in zip(left, zs)] + [(float(a), -0.02, float(z)) for a, z in zip(right, zs)]
        _mesh("plug", v, [(i, 30 + i, 30 + i + 1, i + 1) for i in range(29)], cement, False)
    bubble = _liquid("m-gas", (0.78, 0.74, 0.62), 0.28); bubble.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.55
    bubble.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.04
    gas = points("gas", 2600, bubble)
    oil = points("oil", 2400, _liquid("m-oil", (0.62, 0.21, 0.005), 0.55))
    parts = []
    for o, n, seed, size in ((gas, 2600, 1, (0.02, 0.12)), (oil, 2400, 2, (0.025, 0.10))):
        h = np.random.default_rng(seed)
        parts.append((o, h.integers(0, 2, n), h.random(n), h.normal(0, 1, (n, 2)), (size[0] + (size[1] - size[0]) * h.random(n) ** 3).astype(np.float32)))
    R.lamp("AREA", (-7, -9, 12), 900, (0.85, 0.92, 1.0), 4.0, aim=(0, 0, 10))
    R.lamp("AREA", (8, -8, 4), 700, (1.0, 0.84, 0.62), 4.0, aim=(0, 0, 2))
    R.lamp("AREA", (-5, -7, 26), 800, (0.8, 0.9, 1.0), 4.0, aim=(0, 0, 24))
    q0 = np.random.default_rng(3).random((140, 3))
    push = points("pulse", 140, _liquid("m-pulse", (1.0, 0.34, 0.03), 2.2))  # the same pressure the gauge showed, inside the drill pipe
    glow = R.lamp("POINT", (0, -1.2, 1.0), 25, (1.0, 0.5, 0.1), 1.0)

    def alive(t, f):
        front = 6.0 + 5.5 * max(0.0, t)  # how far up the first of it has come
        for o, way, seed, jitter, size in parts:
            h = (seed * 30.0 + t * 4.2) % 30.0 - 3.0
            x = np.empty_like(h)
            for i, (cx, w) in enumerate(ways):
                sel = way == i
                x[sel] = np.interp(np.clip(h[sel], 0, 3.6), zs, cx) + jitter[sel, 0] * np.where(h[sel] < 3.6, w * 0.4, 0.0)
            out = np.clip((h - 3.6) / 2.5, 0, 1)  # once through, it spreads across the casing and wobbles up
            x = x + out * (jitter[:, 0] * 0.45 + 0.18 * np.sin(h * 1.9 + seed * 40))
            pos = np.stack([np.clip(x, -1.32, 1.32), -0.12 - np.abs(jitter[:, 1]) * 0.12, h], -1)
            place(o, pos, (size * ((h < front) & ((h < 14.9) | (np.abs(pos[:, 0]) > 0.5)))).astype(np.float32) * (1 + 0.5 * out).astype(np.float32))
        q = (q0[:, 2] + t * 0.22) % 1.0
        place(push, np.stack([q0[:, 0] * 0.44 - 0.22, -0.06 * q0[:, 1], 15.0 + 19.0 * q], -1), (0.025 + 0.07 * q0[:, 1] ** 2).astype(np.float32))
        glow.data.energy = 25 * (1 + 0.3 * math.sin(t * 6))
    return alive


SCENES = {"test-reading": test_reading, "test-meaning": test_meaning}
