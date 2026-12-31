"""Cinema 3D, Deepwater: the negative pressure test, the film's central failure.

Facts (docs/voices/v5/26-deepwater-horizon-v5.facts.md, National Commission report): two readings, the kill line at zero
while the drill pipe held pressure; the pressure was real, the well was not sealed. No pressure figure is drawn because
none is in the script's facts. Both pictures are illustrative: widths are drawn large and the depth is cut short."""
import math
import bpy
import numpy as np
from mathutils import Vector
import rig as R
import deep as D
from plume import Plume
from gas import Gas, smoke_mat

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


class _Blobs:
    """Bubbles as a lens with an open shutter sees them: lumpy, no two alike, drawn out along their rise."""
    def __init__(self, name, n, mat, seed, stretch=1.9):
        g = np.random.default_rng(seed)
        f = (1 + 5 ** 0.5) / 2
        v = np.array([(-1, f, 0), (1, f, 0), (-1, -f, 0), (1, -f, 0), (0, -1, f), (0, 1, f), (0, -1, -f), (0, 1, -f), (f, 0, -1), (f, 0, 1), (-f, 0, -1), (-f, 0, 1)], float)
        v /= np.linalg.norm(v[0])
        tri = np.array([(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8),
                        (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)])
        self.shape = (v[None] * g.uniform(0.55, 1.35, (n, 12, 1)) * np.stack([g.uniform(0.7, 1.1, n), g.uniform(0.7, 1.1, n), g.uniform(1.0, stretch, n)], -1)[:, None, :]).astype(np.float32)
        me = bpy.data.meshes.new(name); me.from_pydata(np.zeros((12 * n, 3)).tolist(), [], (tri[None] + 12 * np.arange(n)[:, None, None]).reshape(-1, 3).tolist())
        me.materials.append(mat); me.polygons.foreach_set("use_smooth", np.ones(20 * n, bool))
        self.me = me; bpy.context.scene.collection.objects.link(bpy.data.objects.new(name, me))

    def put(self, pos, r):
        q = pos[:, None, :] + self.shape * r[:, None, None]
        q[r <= 0] = (0, 0, -1e3)
        self.me.vertices.foreach_set("co", q.astype(np.float32).ravel()); self.me.update()


def _gauge(x, z, r, title, face=-0.45):
    """A round pressure gauge on the panel, facing the lens. Returns a setter: 0 = no pressure, 1 = full scale."""
    rim = R.paint("gauge-rim", (0.42, 0.30, 0.10), 0.28, 0.9, wear=0.25, scale=3.0)
    dial = _liquid("gauge-dial", (0.78, 0.76, 0.68), 0.22)
    ink = _liquid("gauge-ink", (0.012, 0.012, 0.012), 0.0)
    red = _liquid("gauge-red", (0.55, 0.02, 0.01), 0.6)
    plate = _liquid("gauge-plate", (0.62, 0.60, 0.52), 0.12)
    b = R.Builder("gauge")
    b.tube(rim, (x, face, z), (x, face + 0.35, z), r * 1.14, 64, caps=True)
    b.tube(dial, (x, face - 0.03, z), (x, face, z), r, 64, caps=True)
    b.make()
    th = np.linspace(0, 2 * math.pi, 96)
    ring = R.Builder("bezel")
    for a0, a1 in zip(th, th[1:]):
        ring.tube(rim, (x + r * 1.08 * math.cos(a0), face - 0.04, z + r * 1.08 * math.sin(a0)), (x + r * 1.08 * math.cos(a1), face - 0.04, z + r * 1.08 * math.sin(a1)), r * 0.075, 10)
    ring.make()

    def at_angle(f):  # 0 at lower left, clockwise to lower right
        return math.radians(225 - 270 * f)

    def stroke(name, f, r0, r1, w, mat, y):
        a = at_angle(f); u = np.array((math.cos(a), math.sin(a))); n = np.array((-u[1], u[0])) * w
        q = [u * r0 - n, u * r1 - n, u * r1 + n, u * r0 + n]
        _mesh(name, [(x + p[0], y, z + p[1]) for p in q], [(0, 1, 2, 3)], mat, False)
    for i in range(41):
        big = i % 5 == 0
        stroke("tick", i / 40, r * (0.72 if big else 0.82), r * 0.92, r * (0.018 if big else 0.008), ink, face - 0.035)
    for i in range(60):
        stroke("zone", 0.62 + 0.38 * i / 59, r * 0.93, r * 0.99, r * 0.020, red, face - 0.036)
    _words("0", (x - r * 0.20, face - 0.04, z - r * 0.62), r * 0.24, ink)
    b = R.Builder("name-plate")
    b.box(plate, (x - r * 0.92, face - 0.06, z - r * 1.56), (x + r * 0.92, face, z - r * 1.2))
    for sx in (-0.82, 0.82): b.tube(rim, (x + sx * r, face - 0.09, z - r * 1.38), (x + sx * r, face - 0.05, z - r * 1.38), r * 0.035, 12, caps=True)
    b.make()
    _words(title, (x, face - 0.075, z - r * 1.38), r * 0.21, ink)
    glass = bpy.data.materials.new("gauge-glass"); glass.use_nodes = True
    t_ = glass.node_tree; t_.nodes.remove(t_.nodes["Principled BSDF"])
    mix, clear, gloss = t_.nodes.new("ShaderNodeMixShader"), t_.nodes.new("ShaderNodeBsdfTransparent"), t_.nodes.new("ShaderNodeBsdfGlossy")
    gloss.inputs["Roughness"].default_value = 0.06; mix.inputs[0].default_value = 0.055
    t_.links.new(clear.outputs[0], mix.inputs[1]); t_.links.new(gloss.outputs[0], mix.inputs[2]); t_.links.new(mix.outputs[0], t_.nodes["Material Output"].inputs[0])
    th_ = np.linspace(0, 2 * math.pi, 64, endpoint=False)
    dome = [(x, face - 0.2, z)] + [(x + r * math.cos(a), face - 0.13, z + r * math.sin(a)) for a in th_]
    _mesh("glass", dome, [(0, 1 + i, 1 + (i + 1) % 64) for i in range(64)], glass)
    needle = _mesh("needle", [(-r * 0.16, 0, -r * 0.035), (r * 0.84, 0, -r * 0.006), (r * 0.84, 0, r * 0.006), (-r * 0.16, 0, r * 0.035)], [(0, 1, 2, 3)], _liquid("needle", (0.85, 0.06, 0.02), 0.8), False)
    needle.location = (x, face - 0.09, z)
    b = R.Builder("hub"); b.tube(rim, (x, face - 0.14, z), (x, face - 0.04, z), r * 0.08, 24, caps=True); b.make()

    def set_(f):
        needle.rotation_euler = (0, -at_angle(f), 0)
    set_(0.0)
    return set_


def _panel():
    """The drill floor at night behind the gauges: a worn steel panel under a work lamp, the derrick dim beyond."""
    paint_ = R.paint("panel", (0.12, 0.15, 0.14), 0.45, 0.55, wear=0.6, scale=2.6, plates=2.2)
    bolt = R.paint("panel-bolt", (0.30, 0.31, 0.32), 0.35, 0.85, wear=0.4, scale=6.0)
    iron = R.paint("panel-iron", (0.20, 0.21, 0.22), 0.5, 0.5, wear=0.4, scale=0.8)
    lamp = R.emit("work-lamp", (1.0, 0.55, 0.18), 9.0)
    b = R.Builder("panel")
    x0, x1, z0, z1 = -2.0, 5.3, 0.82, 4.75
    b.box(paint_, (x0, -0.45, z0), (x1, -0.2, z1))
    for zz in (z0 - 0.1, z1): b.box(iron, (x0 - 0.12, -0.52, zz), (x1 + 0.12, -0.2, zz + 0.1))
    for xx in (x0 - 0.12, x1): b.box(iron, (xx, -0.52, z0), (xx + 0.12, -0.2, z1))
    for xx in np.arange(x0 + 0.2, x1, 0.86):
        for zz in (z0 + 0.18, z1 - 0.18): b.tube(bolt, (xx, -0.52, zz), (xx, -0.45, zz), 0.07, 6, caps=True)
    b.make(bevel=())
    far = R.Builder("derrick-far")
    far.lattice(iron, (-7.5, 9.0, -8.0), (-6.5, 9.0, 14.0), 2.6, 1.8, 6, 0.22, 0.09)
    far.lattice(iron, (10.0, 14.0, -8.0), (9.0, 14.0, 16.0), 3.0, 2.0, 6, 0.25, 0.1)
    for y_, z_ in ((7.0, -1.4), (7.0, 4.6), (12.0, 1.4)): far.box(iron, (-14, y_, z_), (18, y_ + 0.2, z_ + 0.22))
    for x_, y_, z_ in ((-5.2, 6.8, 5.0), (7.6, 11.8, 5.8), (-8.8, 8.0, 0.2), (11.6, 9.0, -0.6), (4.6, 12.0, 7.4)):
        far.box(lamp, (x_ - 0.07, y_, z_), (x_ + 0.07, y_ + 0.1, z_ + 0.09))
    far.make()
    R.lamp("AREA", (1.6, -2.6, 6.2), 110, (1.0, 0.80, 0.55), 1.4, aim=(1.6, -0.4, 2.4))
    R.lamp("POINT", (-6.0, 6.0, 3.0), 260, (1.0, 0.6, 0.25), 0.5)
    R.lamp("POINT", (9.0, 9.0, 2.0), 420, (0.45, 0.65, 1.0), 0.5)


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
    drill_fluid = _liquid("t-mud", (0.085, 0.045, 0.018), 0.12)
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
    _panel()
    drill = _gauge(0.0, 3.0, 1.25, "DRILL PIPE")
    kill = _gauge(3.3, 3.0, 1.25, "KILL LINE")
    # pulses of pressure climbing the drill pipe
    g = np.random.default_rng(4)
    n = 70
    start = np.stack([g.uniform(-0.17, 0.17, n), g.uniform(-0.05, 0.0, n), g.random(n)], -1)
    size = (0.025 + 0.085 * g.random(n) ** 2.5).astype(np.float32)
    rise = _Blobs("pulse", n, _liquid("t-pulse", (0.62, 0.20, 0.012), 0.75), 41, 2.6)
    R.lamp("AREA", (-6, -8, 5), 420, (0.85, 0.92, 1.0), 4.0, aim=(1, 0, 0))
    R.lamp("AREA", (8, -6, -1), 260, (1.0, 0.84, 0.62), 3.0, aim=(1, 0, -1))
    R.lamp("POINT", (1.6, 3.0, 4.0), 160, (0.35, 0.6, 1.0), 0.6)

    def alive(t, f):
        u = np.clip((t - 0.8) / 3.4, 0, 1); u = u * u * (3 - 2 * u)
        drill(0.78 * u + (0.008 * math.sin(t * 23) + 0.005 * math.sin(t * 41)) * u)
        kill(0.0)
        q = (start[:, 2] + t * (0.12 + 0.2 * u)) % 1.0
        pos = np.stack([start[:, 0], start[:, 1], -6.5 + 8.0 * q], -1)
        pos[:, 0] += 0.05 * np.sin(q * 31 + start[:, 2] * 17)
        rise.put(pos, (size * np.clip(u * 1.6 - 0.1, 0, 1) * np.clip((1 - q) * 6, 0, 1)).astype(np.float32))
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
        if node.type == "MATH" and node.operation == "MULTIPLY" and abs(node.inputs[1].default_value - 0.75) < 1e-6:
            node.inputs[1].default_value = 0.36  # the oil in the rock: half as bright as at the well's true size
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
    bubble = _liquid("m-gas", (0.55, 0.36, 0.10), 0.18); bubble.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.45
    bubble.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.04
    amber = _liquid("m-oil", (0.24, 0.085, 0.004), 0.45)
    hh = np.linspace(-4.0, 3.9, 150); th = np.linspace(0, 2 * math.pi, 10, endpoint=False)
    quads = [(i * 10 + j, i * 10 + (j + 1) % 10, (i + 1) * 10 + (j + 1) % 10, (i + 1) * 10 + j) for i in range(149) for j in range(10)]
    streams = [_mesh("oil-stream", np.zeros((1500, 3)).tolist(), quads, amber) for _ in ways]
    CELL, Z0 = 0.13, 3.45
    exits = [float(np.interp(3.6, zs, cx)) for cx, _ in ways]
    cloud = Plume((22, 10, 100), [[x / CELL + 11, 5, 3, 1.7] for x in exits], seed=17, buoy=0.035, weight=0.002, jet=(0.0, 0.0, 0.9), swirl=0.5, burn=0, cool=0.99, fade=0.996, soot=1.6, fuel=0.0, rough=1.0, reach=24)
    haze = Gas("seep", cloud, {"d": smoke_mat("gas-seep", colour=(0.62, 0.27, 0.02), thick=11.0, anis=0.1, low=0.01, grain=0.6, size=0.3)}, at=(0, -0.55, Z0), cell=CELL)
    n = 520
    h_ = np.random.default_rng(1)
    b_way, b_seed, b_jit = h_.integers(0, 2, n), h_.random(n), h_.normal(0, 1, (n, 2))
    b_size = (0.015 + 0.05 * h_.random(n) ** 3).astype(np.float32)
    seep = _Blobs("seep-bubbles", n, bubble, 5, 1.8)
    R.lamp("AREA", (-7, -9, 12), 900, (0.85, 0.92, 1.0), 4.0, aim=(0, 0, 10))
    R.lamp("AREA", (8, -8, 4), 700, (1.0, 0.84, 0.62), 4.0, aim=(0, 0, 2))
    R.lamp("AREA", (-5, -7, 26), 800, (0.8, 0.9, 1.0), 4.0, aim=(0, 0, 24))
    q0 = np.random.default_rng(3).random((60, 3))
    push = _Blobs("pulse", 60, _liquid("m-pulse", (0.62, 0.20, 0.012), 0.75), 43, 2.6)  # the same pressure the gauge showed
    glow = R.lamp("POINT", (0, -1.2, 1.0), 25, (1.0, 0.5, 0.1), 1.0)

    def alive(t, f):
        for k_, (o, (cx, w)) in enumerate(zip(streams, ways)):
            x = np.interp(np.clip(hh, 0, 3.6), zs, cx) + 0.06 * np.sin(hh * 3.1 - t * 2.0 + k_) * (hh < 0) + 0.05 * np.minimum(hh, 0) * (1 if k_ else -1)
            r = w * (0.42 + 0.17 * np.sin(hh * 6.5 - t * 9.0 + k_ * 2) + 0.10 * np.sin(hh * 17.0 - t * 17.0)) * np.clip((3.9 - hh) / 0.5, 0, 1) * np.clip((hh + 4.0) / 2.0, 0.25, 1)
            v = np.stack([x[:, None] + r[:, None] * np.cos(th), -0.07 + r[:, None] * np.sin(th) * 0.8, np.repeat(hh[:, None], 10, 1)], -1)
            o.data.vertices.foreach_set("co", v.astype(np.float32).ravel()); o.data.update()
        cloud.to(30 + f); haze.show()
        rise_ = (b_seed * 14.0 + t * 2.6) % 14.0
        out = np.clip(rise_ / 4.0, 0, 1)
        x = np.array(exits)[b_way] + out * (b_jit[:, 0] * 0.42 + 0.16 * np.sin(rise_ * 1.9 + b_seed * 40))
        pos = np.stack([np.clip(x, -1.3, 1.3), -0.25 - np.abs(b_jit[:, 1]) * 0.22, 3.7 + rise_], -1)
        front = 3.0 + 3.0 * max(0.0, t)
        seep.put(pos.astype(np.float32), b_size * (rise_ < front) * (0.6 + 0.8 * out).astype(np.float32) * ((3.7 + rise_ < 14.9) | (np.abs(pos[:, 0]) > 0.5)))
        q = (q0[:, 2] + t * 0.22) % 1.0
        push.put(np.stack([q0[:, 0] * 0.44 - 0.22, -0.06 * q0[:, 1], 15.0 + 19.0 * q], -1), (0.025 + 0.07 * q0[:, 1] ** 2).astype(np.float32))
        glow.data.energy = 25 * (1 + 0.3 * math.sin(t * 6))
    return alive


SCENES = {"test-reading": test_reading, "test-meaning": test_meaning}
