"""Cinema 3D: the night on Deepwater Horizon, inside and close: shots 4, 10, 11, 12, 13 of
docs/missions/deepwater/NIGHT-3D-SHOTS.md. The rig, sea, fire and light are the ones night.py uses.
Schematic: no room, deck or raft layout is known, so each is plain and generic. No faces, no bodies, no text.

Takes sea.py's arguments; shots of sea.py's own scenes pass through unchanged."""
import math
import bpy
import numpy as np
from mathutils import Vector, Matrix, Euler
from plume import Plume
from gas import Gas, smoke_mat, fire_mat
import rig as R
import water as W
import sea
import night as N
from scene import Nodes
from camera_path import camera_at
from parts import haze_all, flicker
from rooms import plain, box, glow

TORCH, FIRE = (1.0, 0.93, 0.82), (1.0, 0.38, 0.08)


def paint(*a, depth=0.004, **kw):
    """rig.paint seen from an arm's length: its skin is millimetres, not the weather on a whole hull."""
    m = R.paint(*a, **kw)
    next(n for n in m.node_tree.nodes if n.type == "BUMP").inputs["Distance"].default_value = depth
    return m


def dark(colour=(0.5, 0.62, 0.85), strength=0.004):
    w = bpy.data.worlds.new("dark"); bpy.context.scene.world = w; w.use_nodes = True
    k = Nodes(w.node_tree)
    k.n("ShaderNodeOutputWorld", i={"Surface": k.n("ShaderNodeBackground", i={"Color": (*colour, 1), "Strength": strength})})


def lamp(kind, at, aim, power, colour, size=0.05, spread=None, blend=0.6):
    o = R.lamp(kind, at, power, colour, size, aim=aim)
    if kind == "SPOT": o.data.spot_size = math.radians(spread or 40); o.data.spot_blend = blend
    return o


def look(o, at, aim):
    o.location = at; o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()


def smoke(lo, hi, density, colour=(0.6, 0.6, 0.62), size=0.7, anis=0.45, low=0.42, drift=(0.06, 0.02, 0.05)):
    """Smoke with lumps in it, drifting: a box of noise. Returns at(t)."""
    mat = bpy.data.materials.new("smoke-room"); mat.use_nodes = True
    k = Nodes(mat.node_tree)
    m = k.n("ShaderNodeMapping", i={"Vector": k.n("ShaderNodeNewGeometry").outputs["Position"]})
    n = k.noise(m.outputs[0], 1.0 / size, 4, 0.62)
    d = k.math("MULTIPLY", k.math("ADD", 0.12, k.math("MULTIPLY", k.step(n, low, low + 0.28), 1.6)), density)
    v = k.n("ShaderNodeVolumePrincipled", i={"Color": (*colour, 1), "Density": d, "Anisotropy": anis})
    v.inputs["Density Attribute"].default_value = ""
    k.n("ShaderNodeOutputMaterial", i={"Volume": v})
    b = R.Builder("smoke"); b.box(mat, lo, hi); b.make()

    def at(t):
        m.inputs["Location"].default_value = tuple(-c * t for c in drift)
    return at


def specks(n, lo, hi, seed=4, size=0.0022, strength=0.6, fall=0.02):
    """Dust that hangs and slowly settles."""
    g = np.random.default_rng(seed); mat = glow("speck", (1.0, 0.9, 0.75), strength)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=size); a = bpy.context.object; a.data.materials.append(mat); a.location = (0, 0, -50)
    out = []
    for _ in range(n):
        o = a.copy(); bpy.context.scene.collection.objects.link(o); o.scale = (g.uniform(0.3, 1.2),) * 3
        out.append((o, g.uniform(lo, hi), g.uniform(-1, 1, 3) * (0.02, 0.02, 0.008) - (0, 0, fall), g.uniform(0, 6.28)))

    def at(t):
        for o, p, v, f in out: o.location = p + v * t + np.array([math.sin(t * 0.8 + f), math.cos(t * 0.6 + f), math.sin(t * 0.5 + f)]) * 0.01
    return at


def mesh(name, verts, faces, mat, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.materials.append(mat)
    if smooth: me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    return o


def chunk(g, at, size, mat, turn=None):
    """A broken piece: a box with every corner knocked out of true."""
    s = np.array(size) / 2
    v = np.array([(x, y, z) for z in (-1, 1) for y in (-1, 1) for x in (-1, 1)], float) * s * g.uniform(0.55, 1.25, (8, 3))
    o = mesh("chunk", v.tolist(), [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (1, 3, 7, 5), (3, 2, 6, 7), (2, 0, 4, 6)], mat)
    o.location = at; o.rotation_euler = turn if turn is not None else g.uniform(-0.5, 0.5, 3) + (0, 0, g.uniform(0, 6.28))
    return o


def rope(b, mat, a, z, sag, r, n=14, g=None, kink=0.0):
    """A cable or pipe from a to z that hangs by `sag`."""
    a, z = np.array(a, float), np.array(z, float)
    pts = []
    for i in range(n + 1):
        f = i / n; p = a + (z - a) * f - (0, 0, sag * math.sin(math.pi * f))
        if kink and 0 < i < n: p = p + g.uniform(-kink, kink, 3)
        pts.append(tuple(p))
    for p, q in zip(pts, pts[1:]): b.tube(mat, p, q, r, 6)


def cloth(name, x0, x1, y0, y1, z, mat, fold=0.05, seed=1, n=90, drop=0.0):
    """A blanket: a sheet pushed into folds; `drop` lets the +x edge hang down."""
    g = np.random.default_rng(seed)
    X, Y = np.meshgrid(np.linspace(x0, x1, n), np.linspace(y0, y1, n))
    H = np.zeros_like(X)
    for f, a in ((5, 1.0), (9, 0.6), (17, 0.3), (31, 0.12)):
        th = g.uniform(0, 6.28); H += a * np.sin(f * (X * math.cos(th) + Y * math.sin(th)) + 2.5 * np.sin(3 * Y + g.uniform(0, 6)) + g.uniform(0, 6))
    Z = z + fold * H / 2
    if drop:
        e = np.clip((X - (x1 - 0.16)) / 0.16, 0, 1); Z -= drop * e ** 1.5; X = X - 0.05 * e
    v = np.stack([X, Y, Z], -1).reshape(-1, 3)
    f = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(n - 1) for i in range(n - 1)]
    return mesh(name, v.tolist(), f, mat, smooth=True)


def bevel(o, width, segments=3):
    m = o.modifiers.new("edge", "BEVEL"); m.width = width; m.segments = segments; m.limit_method = "ANGLE"
    return o


def round_off(objs):
    """Tubes seen close: smooth their sides, keep their rims sharp."""
    for o in objs:
        o.data.polygons.foreach_set("use_smooth", np.ones(len(o.data.polygons), bool)); o.data.set_sharp_from_angle(angle=math.radians(40))
    return objs


def soft(name, at, size, mat, turn=0.0, power=4.0):
    """A pillow or cushion: a superellipsoid."""
    n, m = 40, 24; v = []
    p = lambda c, e: math.copysign(abs(c) ** e, c)
    for j in range(m + 1):
        t = -math.pi / 2 + math.pi * j / m
        for i in range(n):
            u = 2 * math.pi * i / n
            v.append((size[0] / 2 * p(math.cos(t), 2 / power) * p(math.cos(u), 2 / power), size[1] / 2 * p(math.cos(t), 2 / power) * p(math.sin(u), 2 / power), size[2] / 2 * p(math.sin(t), 1.0)))
    f = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(m) for i in range(n)]
    o = mesh(name, v, f, mat, smooth=True); o.location = at; o.rotation_euler = (0, 0, turn)
    return o


# ---------------------------------------------------------------- 4: the cabin
def cabin(sc, lib, shot):
    dark(strength=0.012); sc.view_settings.exposure = shot.get("exposure", 0.6)
    wall = paint("cab-wall", (0.28, 0.27, 0.23), 0.6, wear=0.05, scale=1.6)
    floor = plain("cab-floor", (0.05, 0.045, 0.04), 0.35, bump=0.3, scale=60)
    wood = plain("cab-wood", (0.11, 0.065, 0.035), 0.4, bump=0.15, scale=40, grain=(0.05, 0.028, 0.015))
    steel = paint("cab-steel", (0.20, 0.21, 0.22), 0.4, 0.7, wear=0.1, scale=3)
    sheet = plain("cab-sheet", (0.34, 0.34, 0.33), 0.9, bump=0.5, scale=220)
    wool = plain("cab-wool", (0.045, 0.07, 0.10), 0.95, bump=0.9, scale=160)
    black = plain("cab-black", (0.012, 0.012, 0.013), 0.3)
    cream = plain("cab-phone", (0.40, 0.36, 0.27), 0.32, bump=0.05, scale=200)
    leather = plain("cab-leather", (0.06, 0.035, 0.018), 0.55, bump=0.4, scale=90)
    # room: x -1.5..1.5, y -2..1.8
    box("floor", (-1.5, -2.2, -0.05), (1.5, 1.8, 0), floor)
    box("back", (-1.5, 1.8, 0), (1.5, 1.9, 2.4), wall); box("left", (-1.6, -2.2, 0), (-1.5, 1.8, 2.4), wall)
    box("right", (1.5, -2.2, 0), (1.6, 1.8, 2.4), wall); box("roof", (-1.5, -2.2, 2.4), (1.5, 1.8, 2.5), wall)
    for x in np.arange(-0.9, 1.5, 0.6): box("seam", (x, 1.788, 0), (x + 0.012, 1.8, 2.4), steel)
    for y in np.arange(-1.6, 1.8, 0.6): box("seam", (-1.5, y, 0), (-1.488, y + 0.012, 2.4), steel)
    # bunk along the left wall
    box("bunk", (-1.5, -0.7, 0.16), (-0.6, 1.79, 0.36), wood, 0.012)
    box("mattress", (-1.48, -0.68, 0.36), (-0.63, 1.77, 0.50), sheet, 0.05)
    cloth("blanket", -1.46, -0.52, -0.7, 1.22, 0.6, wool, fold=0.085, seed=3, drop=0.3)
    cloth("turned-back", -1.3, -0.55, 0.96, 1.34, 0.64, sheet, fold=0.08, seed=12, n=60, drop=0.2)
    soft("pillow", (-1.08, 1.5, 0.59), (0.64, 0.42, 0.18), sheet, 0.3)
    box("upper", (-1.5, -0.9, 1.52), (-0.65, 1.2, 1.62), wood, 0.012); box("upper-m", (-1.47, -0.88, 1.62), (-0.68, 1.18, 1.75), sheet, 0.05)
    for y in (-0.9, 1.75): box("post", (-0.66, y - 0.025, 0), (-0.61, y + 0.025, 2.4), steel, 0.01)
    # bedside cabinet and the phone, against the back wall beside the bunk
    box("cabinet", (-0.52, 1.36, 0), (0.22, 1.79, 0.70), wood, 0.012)
    box("drawer", (-0.48, 1.348, 0.48), (0.18, 1.36, 0.66), wood, 0.006); box("knob", (-0.2, 1.33, 0.56), (-0.1, 1.35, 0.575), steel, 0.005)
    px, py, pz = -0.2, 1.53, 0.70
    wedge = mesh("base", [(x, y, z) for x, y, z in (
        (px - 0.11, py - 0.095, pz), (px + 0.11, py - 0.095, pz), (px + 0.11, py + 0.1, pz), (px - 0.11, py + 0.1, pz),
        (px - 0.104, py - 0.09, pz + 0.026), (px + 0.104, py - 0.09, pz + 0.026), (px + 0.104, py + 0.096, pz + 0.06), (px - 0.104, py + 0.096, pz + 0.06))],
        [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], cream)
    bevel(wedge, 0.012, 4)
    slope = math.atan2(0.034, 0.186)
    def on_top(y): return pz + 0.026 + (y - (py - 0.09)) * math.tan(slope)
    for i in range(3):
        for j in range(4):
            x, y = px - 0.038 + i * 0.03, py - 0.068 + j * 0.026
            k_ = box("key", (x - 0.01, y - 0.008, on_top(y) - 0.003), (x + 0.01, y + 0.008, on_top(y) + 0.007), black, 0.003)
    # the handset across the back, in its cradle
    hy, hz = py + 0.056, on_top(py + 0.056) + 0.036
    hb = R.Builder("handset")
    n = 14
    pts = [(px - 0.085 + 0.17 * i / n, hy, hz + 0.022 * math.sin(math.pi * i / n)) for i in range(n + 1)]
    for a_, b_ in zip(pts, pts[1:]): hb.tube(cream, a_, b_, 0.016, 20)
    handset = round_off(hb.make())[0]
    for side in (-1, 1):
        cup = soft("cup", (px + side * 0.09, hy, hz - 0.012), (0.056, 0.062, 0.04), cream, 0.0, 3.0); cup.parent = handset
        bevel(box("cradle", (px + side * 0.09 - 0.024, hy - 0.03, on_top(hy) - 0.005), (px + side * 0.09 + 0.024, hy + 0.028, on_top(hy) + 0.012), cream), 0.005)
    b = R.Builder("cord")
    turns = 40; start, end = Vector((px - 0.118, hy, hz - 0.012)), Vector((px - 0.075, py - 0.097, pz + 0.014))
    way = [start, Vector((px - 0.19, py - 0.06, pz + 0.01)), Vector((px - 0.2, 1.325, pz - 0.17)), Vector((px - 0.1, 1.33, pz - 0.15)), end]
    def bez(f):
        q = list(way)
        while len(q) > 1: q = [u.lerp(v, f) for u, v in zip(q, q[1:])]
        return q[0]
    pts = []
    for i in range(turns * 12 + 1):
        f = i / (turns * 12); c = bez(f); d = (bez(min(1, f + 0.002)) - bez(max(0, f - 0.002))).normalized()
        u = d.orthogonal().normalized(); v = d.cross(u); a_ = i / 12 * 2 * math.pi
        pts.append(tuple(c + (u * math.cos(a_) + v * math.sin(a_)) * 0.0085))
    for a_, b_ in zip(pts, pts[1:]): b.tube(black, a_, b_, 0.0028, 6)
    round_off(b.make())
    led = glow("led", (1.0, 0.16, 0.05), 40.0)
    lx, ly = px + 0.075, py - 0.055
    bevel(box("led", (lx - 0.012, ly - 0.014, on_top(ly) - 0.002), (lx + 0.012, ly + 0.014, on_top(ly) + 0.009), led), 0.005)
    led_l = lamp("POINT", (lx, ly - 0.01, on_top(ly) + 0.03), (0, 0, 0), 0.0, (1.0, 0.15, 0.04), 0.01)
    # a mug, boots, a jacket on its hook, a shelf
    b = R.Builder("things")
    mugm = plain("cab-mug", (0.05, 0.09, 0.12), 0.18, coat=0.4)
    mx, my = 0.08, 1.5
    mb = R.Builder("mug")
    mb.tube(mugm, (mx, my, 0.70), (mx, my, 0.80), 0.04, 40)
    mb.tube(mugm, (mx, my, 0.708), (mx, my, 0.80), 0.034, 40)
    mb.tube(mugm, (mx, my, 0.70), (mx, my, 0.708), 0.04, 40, caps=True)
    mb.tube(plain("cab-coffee", (0.012, 0.006, 0.002), 0.08), (mx, my, 0.76), (mx, my, 0.765), 0.034, 40, caps=True)
    for k_ in range(40):
        a0, a1 = 2 * math.pi * k_ / 40, 2 * math.pi * (k_ + 1) / 40
        mb.tube(mugm, (mx + 0.037 * math.cos(a0), my + 0.037 * math.sin(a0), 0.80), (mx + 0.037 * math.cos(a1), my + 0.037 * math.sin(a1), 0.80), 0.003, 8)
    for k_ in range(12):
        a0, a1 = -math.pi / 2 + math.pi * k_ / 12, -math.pi / 2 + math.pi * (k_ + 1) / 12
        mb.tube(mugm, (mx + 0.038 + 0.03 * math.cos(a0), my - 0.002, 0.75 + 0.032 * math.sin(a0)), (mx + 0.038 + 0.03 * math.cos(a1), my - 0.002, 0.75 + 0.032 * math.sin(a1)), 0.0065, 12)
    round_off(mb.make())
    for x, y in ((-0.5, -0.35), (-0.46, -0.13)):
        b.tube(leather, (x, y, 0.0), (x, y, 0.24), 0.066, 16, r1=0.06, caps=True)
    b.box(wood, (1.32, -0.55, 1.45), (1.5, 0.25, 1.48)); b.tube(steel, (1.5, 0.8, 1.72), (1.42, 0.8, 1.72), 0.012, 8, caps=True)
    b.make()
    for x, y in ((-0.5, -0.35), (-0.46, -0.13)): soft("toe", (x + 0.06, y, 0.055), (0.24, 0.12, 0.11), leather, 0.1, 2.5)
    for i, h in enumerate((0.2, 0.24, 0.17, 0.22)): box("book", (1.34, -0.4 + i * 0.05, 1.48), (1.47, -0.358 + i * 0.05, 1.48 + h), (wool, leather, black, wood)[i], 0.004)
    jacket = cloth("jacket", -0.22, 0.22, -0.4, 0.4, 0.0, plain("cab-coat", (0.09, 0.06, 0.025), 0.9, bump=0.7, scale=140), fold=0.045, seed=8, n=60)
    jacket.location = (1.43, 0.8, 1.32); jacket.rotation_euler = (math.radians(90), 0, math.radians(-90))
    # the television on the right wall: its light only, the picture is a blur of colour seen at a shallow angle
    tv = bpy.data.materials.new("tv"); tv.use_nodes = True; k = Nodes(tv.node_tree)
    m = k.n("ShaderNodeMapping", i={"Vector": k.n("ShaderNodeNewGeometry").outputs["Position"]})
    n = k.noise(k.vec("MULTIPLY", m.outputs[0], (1.0, 1.0, 2.6)), 2.4, 1)
    col = k.mix(k.step(n, 0.4, 0.62), (0.012, 0.025, 0.07, 1), (0.10, 0.22, 0.42, 1))
    em = k.n("ShaderNodeEmission", i={"Color": col, "Strength": 0.55}); k.n("ShaderNodeOutputMaterial", i={"Surface": em})
    box("tv-case", (0.34, 1.70, 0.98), (1.02, 1.80, 1.40), black, 0.015); box("tv", (0.37, 1.693, 1.01), (0.99, 1.70, 1.37), tv)
    box("tv-arm", (0.6, 1.77, 0.90), (0.76, 1.8, 1.0), steel)
    tvl = lamp("AREA", (0.68, 1.66, 1.19), (-0.5, 0.9, 0.5), 8.0, (0.35, 0.55, 1.0), 0.55)
    # a door ajar: the corridor's light in a line
    box("door-gap", (0.72, -2.19, 0.0), (0.76, -2.18, 2.05), glow("gap", (1.0, 0.75, 0.45), 6.0))
    lamp("AREA", (0.74, -2.1, 1.1), (-0.3, 1.5, 0.6), 4.0, (1.0, 0.72, 0.42), 0.08)
    lamp("AREA", (0.1, -0.2, 2.35), (-0.3, 1.5, 0.5), 4.0, (0.45, 0.6, 1.0), 0.8)
    haze = smoke((-1.49, -1.9, 0.02), (1.49, 1.79, 2.38), 0.035, size=0.9, low=0.45, drift=(0.02, 0.01, 0.01))
    dust = specks(80, (-0.9, 0.2, 0.5), (1.2, 1.6, 1.7), size=0.0008, strength=0.04, fall=0.004)
    N.glare(sc, 1.5, 6, -0.6)

    def alive(t, f):
        haze(t); dust(t)
        # the programme cuts and moves
        shot_no = int(t / 1.7)
        flick = [1.0, 0.72, 1.25, 0.85, 1.1][shot_no % 5] * (1 + 0.10 * math.sin(t * 7.3) + 0.06 * math.sin(t * 17.1))
        tvl.data.energy = 14.0 * flick; em.inputs["Strength"].default_value = 0.55 * flick
        m.inputs["Location"].default_value = (0, t * 0.12 + shot_no * 1.7, shot_no * 0.9)
        ring = (t % 2.6) < 1.5 and t > 0.4  # it rings, rests, rings
        on = ring and int(t * 8) % 2 == 0
        led.node_tree.nodes["Emission"].inputs["Strength"].default_value = 40.0 if on else 1.2
        led_l.data.energy = 0.09 if on else 0.0
        shake = 0.0018 * math.sin(t * 140) if ring else 0.0
        handset.location = (shake, 0, abs(shake) * 0.6)
    return alive


# ---------------------------------------------------------------- 10: the corridor
def corridor(sc, lib, shot):
    dark(strength=0.0015)
    g = np.random.default_rng(12)
    wall = paint("co-wall", (0.30, 0.31, 0.28), 0.5, wear=0.25, scale=1.4)
    burnt = paint("co-burnt", (0.035, 0.03, 0.026), 0.55, 0.3, wear=0.5, rust=(0.09, 0.04, 0.02), scale=2.0)
    floor = paint("co-floor", (0.07, 0.07, 0.065), 0.28, 0.2, wear=0.4, scale=1.8)
    steel = paint("co-steel", (0.22, 0.22, 0.21), 0.38, 0.8, wear=0.35, scale=3)
    board = plain("co-board", (0.14, 0.125, 0.10), 0.9, bump=0.9, scale=90)
    cable = plain("co-cable", (0.015, 0.014, 0.013), 0.35)
    red = paint("co-red", (0.22, 0.015, 0.01), 0.35, 0.3, wear=0.25, scale=5)
    mats = [wall, burnt, burnt, board, board, steel]
    box("floor", (-1.25, -1, -0.1), (1.25, 16, 0), floor)
    box("roof", (-1.25, -1, 2.75), (1.25, 16, 2.85), burnt); box("end", (-1.25, 13.4, 0), (1.25, 13.5, 2.75), burnt)
    # side walls in panels, some torn out, some knocked askew
    for side in (-1, 1):
        x = side * 1.25
        for i in range(13):
            y = i * 1.05 - 0.6
            box("stud", (x - 0.04 + side * 0.05, y - 0.03, 0), (x + 0.04 + side * 0.05, y + 0.03, 2.75), steel)
            r = g.random()
            if r < 0.17 and i > 2: continue
            o = box("panel", (-0.02, -0.5, -1.33), (0.02, 0.5, 1.33), burnt if g.random() < 0.3 else wall, 0.006)
            lean = g.uniform(0.07, 0.22) if r < 0.42 and i > 2 else 0.0
            o.location += Vector((x - side * lean * 1.3, y + 0.52, 1.34)); o.rotation_euler = (g.uniform(-0.04, 0.04) if lean else 0, -side * lean, 0)
    # a wall section fallen across the passage, and a door off its hinges
    o = box("fallen", (-0.02, -0.55, -1.15), (0.02, 0.55, 1.15), wall, 0.008); o.location += Vector((-0.5, 6.4, 0.68)); o.rotation_euler = (0.18, math.radians(52), 0.25)
    o = box("door", (-0.4, -0.03, -1.0), (0.4, 0.03, 1.0), burnt, 0.01); o.location += Vector((0.72, 7.6, 0.93)); o.rotation_euler = (math.radians(-20), math.radians(-11), math.radians(38))
    o = box("sheet", (-0.45, -0.3, -0.012), (0.45, 0.3, 0.012), board, 0.004); o.location += Vector((0.4, 3.7, 0.16)); o.rotation_euler = (0.14, -0.22, 0.5)
    # ceiling: grid broken, tiles hanging by an edge, pipes bent down, cables
    b = R.Builder("over")
    for i in range(14):
        y = i * 1.05 - 0.6; dz = g.uniform(0, 0.45) if i > 2 else 0.0
        b.tube(steel, (-1.22, y, 2.45), (1.22, y + g.uniform(-0.3, 0.3), 2.45 - dz), 0.018, 4)
        if g.random() < 0.6:
            o = chunk(g, (g.uniform(-0.8, 0.8), y + 0.4, 2.3 - g.uniform(0, 0.3)), (0.42, 0.42, 0.02), board)
            o.rotation_euler = (g.uniform(-1.2, 1.2), g.uniform(-0.6, 0.6), g.uniform(-0.3, 0.3))
    for x, r, mat in ((-0.95, 0.06, steel), (-0.75, 0.035, red), (0.9, 0.08, burnt)):
        rope(b, mat, (x, -1, 2.62), (x, 4.6, 2.6), 0.03, r)
        rope(b, mat, (x, 4.6, 2.6), (x * 0.3, 9.0, g.uniform(0.6, 1.5)), 0.1, r)
        rope(b, mat, (x * 0.9, 9.6, 2.65), (x, 14, 2.62), 0.03, r)
    for i in range(22):
        y = g.uniform(1.8, 11); x = g.uniform(-1.1, 1.1)
        rope(b, cable, (x, y, 2.7), (x + g.uniform(-0.6, 0.6), y + g.uniform(-0.4, 0.9), g.uniform(0.5, 2.3)), g.uniform(0.05, 0.45), g.uniform(0.006, 0.017), g=g, kink=0.015)
    for i in range(9):  # bent bar and angle iron on the floor
        a = (g.uniform(-1.1, 1.1), g.uniform(1.5, 10), g.uniform(0.02, 0.12)); b.tube(burnt if i % 2 else steel, a, (a[0] + g.uniform(-0.8, 0.8), a[1] + g.uniform(-0.8, 0.8), g.uniform(0.02, 0.6)), 0.016, 5)
    b.make()
    for i in range(620):  # rubble: thickest along the walls
        x = g.uniform(-1.2, 1.2); x = math.copysign(abs(x / 1.2) ** 0.6 * 1.2, x); y = g.uniform(-0.2, 12)
        s = 0.025 + 0.26 * g.random() ** 3
        chunk(g, (x, y, s * 0.25), (s, s * g.uniform(0.5, 1.6), s * g.uniform(0.15, 0.5)), mats[int(g.integers(len(mats)))])
    for i in range(1400):
        chunk(g, (g.uniform(-1.2, 1.2), g.uniform(-0.2, 8), 0.008), (g.uniform(0.008, 0.035), g.uniform(0.008, 0.035), 0.01), mats[int(g.integers(len(mats)))])
    torch = lamp("SPOT", (-0.42, 0.35, 1.25), (0, 6, 0.6), 2600, TORCH, 0.01, 21, 0.25)
    spill = lamp("SPOT", (-0.42, 0.35, 1.25), (0, 6, 0.6), 22, TORCH, 0.02, 80, 1.0)
    lamp("AREA", (0.9, 13.0, 0.4), (0, 8, 1.2), 60.0, FIRE, 0.5)  # something burns far off behind the wreck
    haze = smoke((-1.24, 1.7, 0.01), (1.24, 13.3, 2.72), 0.2, size=0.5, low=0.44, drift=(0.05, -0.16, 0.05))
    dust = specks(220, (-0.9, 1.4, 0.15), (0.9, 5.5, 2.2), size=0.0013, strength=0.07, fall=0.05)
    N.glare(sc, 1.5, 6, -0.6)

    def alive(t, f):
        haze(t); dust(t)
        # a hand holds it: it searches left, down to the rubble, then up the passage
        k = np.array([[0, -0.9, 3.4, 0.1], [1.3, -0.5, 4.0, 0.15], [2.8, 0.25, 3.8, 0.2], [4.0, -0.45, 6.4, 0.85], [5.2, -0.45, 6.4, 0.95], [6.2, 0.6, 7.4, 1.1], [7, 0.55, 7.6, 1.3]])
        from scipy.interpolate import PchipInterpolator
        aim = Vector(PchipInterpolator(k[:, 0], k[:, 1:])(min(t, k[-1, 0])))
        aim += Vector((0.06 * math.sin(t * 3.1), 0, 0.045 * math.sin(t * 4.7 + 1)))
        at = (-0.95, 0.25 + 0.17 * t, 1.5 + 0.015 * math.sin(t * 5.2))
        look(torch, at, aim); look(spill, at, aim)
    return alive


# ---------------------------------------------------------------- 11: the boats
def lifeboat(name, at, paint, trim, glass):
    """An enclosed lifeboat, 8.5 m: a rounded hull, a domed cover, a rubbing band, small ports."""
    n, m, half = 60, 40, 4.25; v = []
    for i in range(n + 1):
        x = -half + 2 * half * i / n; e = max(0.0, 1 - abs(x / half) ** 2.6) ** 0.5
        for j in range(m):
            a = 2 * math.pi * j / m; c, s = math.cos(a), math.sin(a)
            y = 1.55 * e * math.copysign(abs(c) ** 0.75, c)
            z = (1.35 if s > 0 else 1.15) * (0.35 + 0.65 * e) * math.copysign(abs(s) ** (0.9 if s > 0 else 0.7), s)
            v.append((x, y, z))
    f = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(n) for j in range(m)]
    f += [tuple(range(m))[::-1], tuple(range(n * m, n * m + m))]
    o = mesh(name, v, f, paint, smooth=True); o.location = at
    b = R.Builder(name + "-trim")
    for side in (-1, 1):
        pts = [(x, side * 1.56 * max(0.0, 1 - abs(x / half) ** 2.6) ** 0.5, 0.0) for x in np.linspace(-4.1, 4.1, 30)]
        for p, q in zip(pts, pts[1:]): b.tube(trim, p, q, 0.075, 8)
        for x in (-2.1, -1.1, -0.1, 0.9, 1.9): b.box(glass, (x, side * 1.34 - 0.05, 0.62), (x + 0.42, side * 1.34 + 0.05, 0.82))
        for x in (-2.9, 2.9): b.tube(trim, (x, side * 0.5, 1.15), (x, side * 0.5, 1.4), 0.07, 8, caps=True)
    b.box(paint, (-3.1, -0.62, 1.05), (-1.9, 0.62, 1.72)); b.box(glass, (-1.92, -0.45, 1.35), (-1.88, 0.45, 1.62))
    for x, z in ((-0.5, 1.33), (0.8, 1.33), (2.1, 1.25)): b.box(trim, (x, -0.4, z - 0.05), (x + 0.8, 0.4, z + 0.04))
    for ob in b.make(bevel=(paint.name,)): ob.parent = o
    return o


def boats(sc, lib, shot):
    dark((0.35, 0.45, 0.7), 0.02)
    g = np.random.default_rng(4)
    deck = paint("lb-deck", (0.09, 0.09, 0.085), 0.25, 0.4, wear=0.4, scale=1.5)
    steel = paint("lb-steel", (0.20, 0.21, 0.21), 0.35, 0.7, wear=0.35, scale=2)
    white = paint("lb-white", (0.45, 0.45, 0.42), 0.4, wear=0.3, scale=0.8, plates=3.0)
    yellow = paint("lb-yellow", (0.55, 0.30, 0.02), 0.4, wear=0.35, scale=2)
    orange = paint("lb-orange", (0.62, 0.10, 0.008), 0.25, wear=0.18, scale=1.2)
    trim = paint("lb-trim", (0.06, 0.05, 0.045), 0.35, wear=0.2, scale=3)
    glass = plain("lb-glass", (0.01, 0.012, 0.015), 0.04)
    rubber = plain("lb-rope", (0.03, 0.025, 0.02), 0.6, bump=0.5, scale=120)
    # deck runs along x; the sea side is +y
    box("plate", (-16, -6, -0.35), (16, 1.6, -0.06), deck)
    b = R.Builder("grating")
    for y in np.arange(-3.4, 1.6, 0.055): b.box(steel, (-9, y, -0.06), (9, y + 0.012, 0.0))
    for x in np.arange(-9, 9, 0.5): b.box(steel, (x, -3.4, -0.06), (x + 0.03, 1.6, -0.002))
    b.rail(yellow, [(-14, 1.55, 0), (-5.6, 1.55, 0)], 1.1, 1.4); b.rail(yellow, [(5.6, 1.55, 0), (14, 1.55, 0)], 1.1, 1.4)
    for x in (-5.6, -0.4, 0.4, 5.6): b.box(trim, (x - 0.04, 1.5, 0), (x + 0.04, 1.62, 0.9))
    b.make()
    # the bulkhead behind, with a door, pipes, hose reel
    box("house", (-16, -6.4, 0), (16, -6.0, 5.5), white)
    box("door", (2.0, -6.02, 0.05), (3.0, -5.94, 2.15), steel, 0.04); box("wheel", (2.72, -5.95, 1.05), (2.86, -5.90, 1.19), trim, 0.02)
    b = R.Builder("pipes")
    for z, r, mat in ((3.1, 0.11, steel), (3.45, 0.07, yellow), (4.2, 0.16, white)): b.tube(mat, (-16, -5.8, z), (16, -5.8, z), r, 14)
    for x in np.arange(-15, 16, 2.6): b.box(steel, (x, -6.0, 2.9), (x + 0.08, -5.75, 4.5))
    b.make()
    # davits: two frames for each boat, each boat hanging outboard from two falls
    craft = []
    for cx in (-5.0, 5.0):
        b = R.Builder("davit")
        for x in (cx - 2.9, cx + 2.9):
            for a, z_, r in (((x, 0.6, 0), (x, 0.9, 3.1), 0.16), ((x, 0.9, 3.1), (x, 2.4, 4.1), 0.14), ((x, 2.4, 4.1), (x, 3.55, 3.9), 0.12), ((x, -0.6, 0), (x, 0.9, 3.0), 0.10)):
                b.tube(white, a, z_, r, 24, caps=True)
                b.tube(steel, Vector(a).lerp(Vector(z_), 0.0), Vector(a).lerp(Vector(z_), 0.03), r * 1.35, 24, caps=True)
                b.tube(steel, Vector(a).lerp(Vector(z_), 0.965), z_, r * 1.3, 24, caps=True)
            b.tube(trim, (x - 0.1, 3.55, 3.9), (x + 0.1, 3.55, 3.9), 0.17, 16, caps=True)
            b.box(steel, (x - 0.35, 0.2, 0), (x + 0.35, 1.2, 0.08))
            for dy in (-0.16, 0.16): b.tube(steel, (x - 0.02, 3.55 + dy * 0.2, 3.9 + dy), (x + 0.02, 3.55 + dy * 0.2, 3.9 + dy), 0.05, 12, caps=True)
        b.tube(steel, (cx - 2.9, 0.9, 3.1), (cx + 2.9, 0.9, 3.1), 0.08, 10)
        b.tube(trim, (cx - 1.0, 0.25, 0.65), (cx + 1.0, 0.25, 0.65), 0.34, 20, caps=True)  # the winch drum
        b.box(steel, (cx - 1.25, -0.15, 0), (cx - 1.05, 0.65, 0.95)); b.box(steel, (cx + 1.05, -0.15, 0), (cx + 1.25, 0.65, 0.95))
        round_off(b.make())
        hull = lifeboat(f"boat{cx:+.0f}", (cx, 3.55, 1.35), orange, trim, glass)
        craft.append(hull)
        b = R.Builder("falls-boat")
        for x in (cx - 2.9, cx + 2.9): b.tube(rubber, (x, 3.55, 3.9), (x, 3.55, 2.6), 0.038, 8)
        craft += b.make()
    # when they are gone: the falls hang long, their empty hooks swinging
    hooks = []
    for cx in (-5.0, 5.0):
        for x in (cx - 2.9, cx + 2.9):
            o = bpy.data.objects.new("fall", None); sc.collection.objects.link(o); o.location = (x, 3.55, 3.9)
            b = R.Builder("fall")
            b.tube(rubber, (0, 0, 0), (0, 0, -3.4), 0.038, 8)
            b.box(trim, (-0.13, -0.08, -3.75), (0.13, 0.08, -3.4))
            b.tube(steel, (0, 0, -3.75), (0, 0, -3.95), 0.045, 8); b.tube(steel, (0, 0, -3.95), (0.14, 0, -4.02), 0.045, 8); b.tube(steel, (0.14, 0, -4.02), (0.18, 0, -3.88), 0.04, 8, r1=0.015, caps=True)
            parts_ = b.make(o); hooks.append((o, parts_, g.uniform(0, 6.28)))
    # the black sea far below
    sea_m = W.sea_mat(deep=(0.002, 0.007, 0.011), rough=0.09); sea_at = W.ocean(sea_m, wind=5.0, height=0.6, res=10, tiles=3, size=120)
    for o in sc.collection.objects:
        if o.name.startswith(("sea", "far")): o.location.z -= 19
    # fire from beyond the left end of the deck, and what it puts on the sea
    fires = [lamp("AREA", at, aim, e, FIRE, s) for at, aim, e, s in (
        ((-15, -1.5, 3.5), (0, 1, 0.5), 2600, 2.0), ((-13, 6, 1.0), (0, 3, 2), 900, 1.5), ((-4, 2, 11), (-1, 2, 0), 700, 4.0), ((16, 30, -14), (0, 5, -18), 9000, 10.0))]
    cool = lamp("AREA", (3, -2.5, 6.5), (0, 2, 1), 90, (0.4, 0.55, 1.0), 3.0)
    p = Plume((56, 48, 88), [[28, 24, 7, 10], [18, 30, 6, 7], [38, 20, 6, 6]], seed=31, buoy=0.045, weight=0.008, jet=(0.05, 0.0, 0.7), wind=(0.06, 0.0), swirl=0.55, burn=0.11, cool=0.955, fade=0.992, soot=1.6, rough=1.0)
    gas = Gas("lbfire", p, {"d": smoke_mat("smoke-lb", thick=0.5, low=0.08, grain=0.5, size=1.2), "t": fire_mat("fire-lb", 7.0, low=0.16, high=2.2, grain=0.9, size=0.8)}, at=(-20.5, -5.5, -0.5), cell=0.2)
    over = smoke((-16, -5.9, 3.6), (16, 9, 9.5), 0.05, colour=(0.35, 0.3, 0.27), size=2.4, low=0.47, drift=(0.9, 0.1, 0.18))
    embers_g = np.random.default_rng(9); em = glow("ember", (1.0, 0.3, 0.03), 5.0)
    b = R.Builder("ember"); b.box(em, (-0.006, -0.006, -0.006), (0.006, 0.006, 0.016)); proto = b.make()[0]; proto.location = (0, 0, -99)
    embers = []
    for i in range(55):
        o = proto.copy(); sc.collection.objects.link(o); o.scale = (embers_g.uniform(0.4, 1.3),) * 3
        embers.append((o, embers_g.uniform((-18, -4, 0), (9, 6, 7)), embers_g.uniform((0.5, -0.2, 0.1), (2.0, 0.2, 0.9)), embers_g.uniform(0, 6.28)))
    N.glare(sc, 2.0, 7, -0.55)
    empty = shot.get("empty", 4.2)

    def alive(t, f):
        sea_at(t); over(t)
        p.to(40 + f); gas.show()
        jit = 1 + 0.13 * math.sin(t * 11.3) + 0.09 * math.sin(t * 23.7 + 1) + 0.06 * math.sin(t * 5.1)
        gone = t >= empty
        for l, e, less in zip(fires, (2600, 900, 700, 9000), (0.07, 0.1, 0.08, 1.6)): l.data.energy = e * jit * (less if gone else 1)
        cool.data.energy = 750 if gone else 90
        for o in craft: o.hide_render = gone
        for o in craft:
            for c in o.children: c.hide_render = gone
        for o, parts_, ph in hooks:
            for q in parts_: q.hide_render = not gone
            o.rotation_euler = (0.11 * math.sin(t * 1.35 + ph), 0.075 * math.sin(t * 1.1 + ph * 2), 0)
        for o, q, v, ph in embers:
            x = (q[0] + v[0] * t + 18) % 27 - 18
            o.location = (x, q[1] + v[1] * t + 0.25 * math.sin(t * 2 + ph), (q[2] + v[2] * t) % 7 + 0.1 * math.sin(t * 3 + ph))
        if gone:
            keys = shot.get("camera2")
            if keys:
                x, y, z, tx, ty, tz, lens = camera_at(keys, t)
                look(sc.camera, (x, y, z), (tx, ty, tz)); sc.camera.data.lens = lens
    return alive


# ---------------------------------------------------------------- 12: the standby generator
def genroom(sc, lib, shot):
    dark(strength=0.002)
    g = np.random.default_rng(21)
    wall = paint("ge-wall", (0.25, 0.27, 0.25), 0.55, wear=0.2, scale=1.2)
    floor = paint("ge-floor", (0.08, 0.085, 0.08), 0.3, 0.35, wear=0.35, scale=1.5)
    engine = paint("ge-engine", (0.085, 0.14, 0.10), 0.35, 0.35, wear=0.3, scale=2.2)
    cab = paint("ge-cab", (0.30, 0.31, 0.30), 0.4, 0.3, wear=0.1, scale=2.5)
    steel = paint("ge-steel", (0.28, 0.28, 0.27), 0.3, 0.85, wear=0.25, scale=5)
    rusty = paint("ge-exh", (0.10, 0.065, 0.045), 0.6, 0.5, wear=0.55, scale=4)
    yellow = paint("ge-yellow", (0.55, 0.32, 0.02), 0.45, wear=0.3, scale=3)
    black = plain("ge-black", (0.012, 0.012, 0.012), 0.35)
    face = plain("ge-face", (0.55, 0.54, 0.48), 0.5)
    green = plain("ge-green", (0.012, 0.16, 0.05), 0.28, coat=0.5)
    glass_l = plain("ge-lamp", (0.09, 0.012, 0.01), 0.1, coat=1.0)
    red = paint("ge-red", (0.24, 0.018, 0.012), 0.35, wear=0.2, scale=4)
    box("floor", (-3.5, -4, -0.1), (3.5, 4, 0), floor); box("roof", (-3.5, -4, 3.2), (3.5, 4, 3.3), wall)
    box("back", (-3.5, 2.6, 0), (3.5, 2.7, 3.2), wall); box("left", (-3.6, -4, 0), (-3.5, 2.6, 3.2), wall); box("right", (3.5, -4, 0), (3.6, 2.6, 3.2), wall)
    b = R.Builder("gen")
    # skid, engine block, six heads with their covers, exhaust, alternator, radiator
    for x in (-2.55, -1.25):
        b.box(black, (x - 0.07, -1.7, 0), (x + 0.07, 1.9, 0.18))
    b.box(engine, (-2.4, -0.9, 0.18), (-1.4, 1.0, 0.95)); b.box(engine, (-2.28, -0.85, 0.95), (-1.52, 0.95, 1.22))
    for i in range(6):
        y = -0.78 + i * 0.29
        b.box(engine, (-2.16, y, 1.22), (-1.64, y + 0.23, 1.40)); b.box(steel, (-2.06, y + 0.03, 1.40), (-1.74, y + 0.20, 1.45))
        for x in (-2.12, -1.68):
            for yy in (y + 0.04, y + 0.19): b.tube(steel, (x, yy, 1.40), (x, yy, 1.435), 0.018, 8, caps=True)
        rope(b, steel, (-1.52, y + 0.12, 1.15), (-1.40, y + 0.10, 0.62), -0.03, 0.012, 8)  # fuel lines
        b.tube(rusty, (-1.52, y + 0.12, 1.24), (-1.28, y + 0.12, 1.32), 0.06, 12)
        b.box(black, (-1.40, y + 0.02, 0.42), (-1.385, y + 0.22, 0.72))
    b.tube(rusty, (-1.25, -0.75, 1.33), (-1.25, 0.95, 1.33), 0.11, 20, caps=True)
    b.tube(rusty, (-1.25, 0.95, 1.33), (-1.25, 1.25, 1.75), 0.11, 20); b.tube(rusty, (-1.25, 1.25, 1.75), (-1.35, 1.35, 3.2), 0.13, 20)
    b.tube(steel, (-1.45, 1.12, 1.05), (-1.1, 1.12, 1.05), 0.2, 24, caps=True)
    b.tube(engine, (-1.9, 1.05, 0.68), (-1.9, 1.85, 0.68), 0.46, 36, caps=True)  # alternator
    for y in np.arange(1.15, 1.8, 0.07): b.tube(black, (-1.9, y, 0.68), (-1.9, y + 0.025, 0.68), 0.472, 36)
    b.box(engine, (-2.6, -1.62, 0.18), (-1.2, -1.28, 1.62))
    for z in np.arange(0.3, 1.52, 0.04): b.box(black, (-2.5, -1.645, z), (-1.3, -1.63, z + 0.016))
    for x in np.arange(-2.4, -1.35, 0.25): b.box(steel, (x, -1.66, 0.25), (x + 0.014, -1.645, 1.56))
    rope(b, black, (-1.9, -1.3, 1.62), (-1.9, -0.88, 1.18), -0.08, 0.07, 10); rope(b, black, (-1.35, -1.3, 0.45), (-1.38, -0.9, 0.5), 0.05, 0.06, 8)
    # pipes, cable tray, an extinguisher
    for z, r, mat in ((2.6, 0.08, red), (2.85, 0.05, steel), (2.35, 0.035, yellow)): b.tube(mat, (-3.5, 2.45, z), (3.5, 2.45, z), r, 14)
    for i in range(11): rope(b, black, (-1.6 + i * 0.012, 1.85, 0.85), (1.0 + i * 0.03, 2.5, 2.16), 0.25 + g.uniform(-0.05, 0.05), 0.012, 16)
    b.box(steel, (-3.5, 2.5, 2.1), (3.5, 2.6, 2.14))
    for x in np.arange(-3.4, 3.5, 0.18): b.box(steel, (x, 2.42, 2.1), (x + 0.02, 2.5, 2.12))
    b.tube(red, (2.1, 2.45, 0.35), (2.1, 2.45, 0.95), 0.11, 24, caps=True); b.tube(black, (2.1, 2.45, 0.95), (2.1, 2.45, 1.06), 0.03, 10, caps=True)
    b.make(bevel=(engine.name,))
    # the control cabinet
    box("cabinet", (-0.15, 0.55, 0.08), (0.95, 1.0, 1.95), cab, 0.015)
    box("door", (-0.11, 0.535, 0.14), (0.91, 0.55, 1.89), cab, 0.005)
    for z in (0.35, 1.0, 1.7): box("hinge", (-0.135, 0.525, z), (-0.11, 0.55, z + 0.09), steel, 0.004)
    box("latch", (0.83, 0.515, 1.05), (0.87, 0.535, 1.17), black, 0.006)
    b = R.Builder("panel")
    y = 0.535
    for x in (0.13, 0.43):  # two round meters, needles at rest
        b.tube(steel, (x, y, 1.62), (x, y - 0.03, 1.62), 0.105, 36, caps=True); b.tube(face, (x, y - 0.03, 1.62), (x, y - 0.033, 1.62), 0.09, 36, caps=True)
        for i in range(13):
            a = math.radians(210 - i * 20); c, s = math.cos(a), math.sin(a)
            b.tube(black, (x + c * 0.063, y - 0.035, 1.62 + s * 0.063), (x + c * 0.08, y - 0.035, 1.62 + s * 0.08), 0.0022, 4)
        a = math.radians(208); b.tube(black, (x, y - 0.038, 1.62), (x + math.cos(a) * 0.072, y - 0.038, 1.62 + math.sin(a) * 0.072), 0.003, 5)
        b.tube(black, (x, y - 0.03, 1.62), (x, y - 0.042, 1.62), 0.01, 12, caps=True)
    for i in range(4):
        x = 0.08 + i * 0.15
        b.tube(steel, (x, y, 1.40), (x, y - 0.012, 1.40), 0.027, 20, caps=True); b.tube(glass_l, (x, y - 0.012, 1.40), (x, y - 0.026, 1.40), 0.019, 20, r1=0.012, caps=True)
        b.box(face, (x - 0.035, y - 0.004, 1.33), (x + 0.035, y, 1.355))  # blank label plates
    b.tube(steel, (0.16, y, 1.15), (0.16, y - 0.018, 1.15), 0.055, 32, caps=True)  # the switch's plate
    b.tube(steel, (0.52, y, 1.12), (0.52, y - 0.018, 1.12), 0.095, 48, caps=True)  # the start button's collar
    b.tube(yellow, (0.52, y - 0.018, 1.12), (0.52, y - 0.04, 1.12), 0.082, 48)
    for x in (-0.06, 0.86):
        for z in (0.19, 1.84): b.tube(steel, (x, y, z), (x, y - 0.008, z), 0.012, 10, caps=True)
    for z in np.arange(0.3, 0.62, 0.05): b.box(black, (0.15, y - 0.004, z), (0.65, y, z + 0.014))
    round_off(b.make())
    sw = bpy.data.objects.new("switch", None); sc.collection.objects.link(sw); sw.location = (0.16, y - 0.018, 1.15)
    b = R.Builder("knob"); b.tube(black, (0, 0, 0), (0, -0.022, 0), 0.034, 28, caps=True); b.box(black, (-0.011, -0.048, -0.046), (0.011, -0.022, 0.046)); b.box(face, (-0.003, -0.05, 0.02), (0.003, -0.048, 0.043)); b.make(sw, bevel=(black.name,))
    b = R.Builder("button"); b.tube(green, (0, -0.02, 0), (0, -0.05, 0), 0.05, 48, caps=True); b.tube(green, (0, -0.05, 0), (0, -0.066, 0), 0.068, 56, r1=0.062, caps=True); b.tube(green, (0, -0.066, 0), (0, -0.074, 0), 0.062, 56, r1=0.035, caps=True)
    btn = bpy.data.objects.new("start", None); sc.collection.objects.link(btn); btn.location = (0.52, y, 1.12); round_off(b.make(btn))
    torch = lamp("SPOT", (1.0, -1.6, 1.55), (0.3, 0.55, 1.2), 90, TORCH, 0.02, 34, 0.6)
    spill = lamp("SPOT", (1.0, -1.6, 1.55), (0.0, 0.55, 1.0), 14, TORCH, 0.02, 100, 1.0)
    haze = smoke((-3.45, -3.0, 0.02), (3.45, 2.55, 3.18), 0.045, size=0.9, low=0.45, drift=(0.06, -0.02, 0.03))
    dust = specks(90, (-0.2, -0.6, 0.7), (1.0, 0.45, 1.7), size=0.0009, strength=0.07, fall=0.01)
    N.glare(sc, 1.5, 6, -0.65)
    sw.rotation_euler = (0, math.radians(-40), 0)

    def alive(t, f):
        haze(t); dust(t)
        k = min(1.0, t / 3.0); k = k * k * (3 - 2 * k)
        aim = (Vector((-1.5, 0.3, 0.9)).lerp(Vector((0.36, 0.55, 1.22)), k)) + Vector((0.012 * math.sin(t * 2.9), 0, 0.01 * math.sin(t * 4.1)))
        at = (1.0, -1.6, 1.55 + 0.01 * math.sin(t * 3.7))
        look(torch, at, aim); look(spill, at, aim)
    return alive


# ---------------------------------------------------------------- 13: under the rig
def raft(at, orange, black):
    """An inflatable raft for about 25: two tubes round and an arched canopy."""
    root = bpy.data.objects.new("raft", None); bpy.context.scene.collection.objects.link(root); root.location = at
    b = R.Builder("raft")
    n = 48
    for z, r, tr in ((0.28, 2.35, 0.32), (0.80, 2.30, 0.28)):
        pts = [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z) for i in range(n + 1)]
        for p, q in zip(pts, pts[1:]): b.tube(black if z < 0.5 else orange, p, q, tr, 12)
    m = 12
    v = []
    for j in range(m + 1):
        a = math.pi / 2 * j / m; r, z = 2.25 * math.cos(a) ** 0.8, 0.95 + 1.35 * math.sin(a)
        for i in range(n):
            u = 2 * math.pi * i / n; rib = 1 - 0.035 * (1 - abs(math.cos(u * 4))) * (j > 0)
            v.append((r * rib * math.cos(u), r * rib * math.sin(u), z))
    faces = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(m) for i in range(n)
             if not (j < 6 and 3 <= i < 9)]  # the door flap open
    b.add(orange, v, faces)
    b.tube(black, (0, 0, 0.1), (0, 0, 0.2), 2.3, 48, caps=True)
    b.make(root)
    return root


def under_rig(sc, lib, shot):
    root, lamps, sea_at = N.sea_and_rig(lib, shot, shot.get("sky", 0.05))
    # the power is gone: every lamp of the rig is dark, fire is the only light
    for o in list(sc.collection.objects):
        if o.type == "LIGHT" and o.parent is not None: o.data.energy = 0
    for m in bpy.data.materials:
        if m.name in ("win", "bulb-w", "bulb-s", "beacon"):
            next(n for n in m.node_tree.nodes if n.type == "EMISSION").inputs["Strength"].default_value = 0
    top, floor, fps = R.CITED["DECK_TOP"], R.CITED["FLOOR"], shot["fps"]
    # the jet at the derrick
    j = Plume((76, 76, 160), [[38, 38, 8, 13], [31, 42, 10, 8], [46, 33, 12, 7]], seed=5, buoy=0.03, weight=0.003, jet=(0.03, 0.0, 2.0), wind=(-0.14, 0.12), swirl=0.55, burn=0.055,
              cool=0.98, fade=0.999, soot=2.0, rough=1.0, grow=10, reach=50)
    gj = Gas("jet13", j, {"d": smoke_mat("smoke-jet13", colour=(0.04, 0.032, 0.026), thick=0.8, low=0.14, grain=0.65, size=5.0),
                          "t": fire_mat("fire-jet13", 9.0, low=0.16, high=2.2, grain=0.9, size=2.6)}, at=(-2, -2, floor - 3), cell=0.75)
    # burning water beyond the bow: oil alight in patches
    w = Plume((200, 80, 40), [[x, y, 3, r] for x, y, r in ((18, 60, 9), (36, 22, 7), (60, 68, 11), (82, 14, 7), (100, 62, 10), (124, 26, 8), (150, 55, 9), (172, 38, 8), (70, 48, 7), (188, 68, 7))],
              seed=17, buoy=0.035, weight=0.01, jet=(0.0, 0.0, 0.45), wind=(-0.18, 0.05), swirl=0.55, burn=0.13, cool=0.945, fade=0.99, soot=1.5, rough=1.0)
    gw = Gas("water-fire", w, {"d": smoke_mat("smoke-water", colour=(0.03, 0.026, 0.022), thick=0.5, low=0.06, grain=0.5, size=4.0),
                               "t": fire_mat("fire-water", 7.0, low=0.15, high=2.2, grain=0.9, size=1.8)}, at=(-100, -32, -2.4), cell=0.85)
    # the deck itself alight behind the quarters, both sides of the derrick
    k_ = Plume((112, 80, 88), [[x, y, 8, r] for x, y, r in ((14, 12, 11), (44, 22, 10), (76, 66, 11), (92, 70, 10), (56, 56, 11), (30, 64, 9), (62, 14, 8))], seed=11, buoy=0.04, weight=0.006, jet=(0.0, 0.0, 0.8),
               wind=(-0.16, 0.08), swirl=0.6, burn=0.062, cool=0.975, fade=0.997, soot=1.8, rough=1.0, grow=10)
    gk = Gas("decks13", k_, {"d": smoke_mat("smoke-deck13", colour=(0.05, 0.036, 0.028), thick=0.5, low=0.1, grain=0.55, size=5.0),
                             "t": fire_mat("fire-deck13", 10.0, low=0.15, high=2.2, grain=0.9, size=3.0)}, at=(-42, -42, top - 4), cell=0.95)
    N.air(0.0016, (0.75, 0.65, 0.55), lo=(-140, -110, 0.5), hi=(90, 110, 150))
    glows = [R.lamp("POINT", p, 0, FIRE, s) for p, s in (((-10, -4, floor + 26), 8), ((-8, 22, top + 26), 10), ((-60, 30, 6), 8), ((-10, 48, 6), 8), ((30, 44, 6), 8), ((2, -34, top + 20), 9))]
    orange = paint("raft-orange", (0.65, 0.12, 0.008), 0.35, wear=0.08, scale=1.5)
    black = paint("raft-black", (0.018, 0.018, 0.018), 0.3, wear=0.05, scale=2)
    where = Vector(shot.get("raft", (108, -18, 0.15)))
    rf = raft(where, orange, black)
    R.lamp("AREA", where + Vector((10, -8, 7)), 420, FIRE, 3.0, aim=where)  # the light off the burning water
    line_m = plain("line", (0.75, 0.62, 0.40), 0.6, bump=0.4, scale=60)
    line = []
    lb = R.Builder("line")
    for i in range(16): lb.tube(line_m, (0, 0, i), (0, 0, i + 1), 0.085, 8)
    lb.make()
    for o in [o for o in sc.collection.objects if o.name.startswith("line-")]: line.append(o)
    end = Vector((56.5, -18, top - 1.0))
    # a far dark shape that falls from the helideck's edge: no more than that
    fall_m = plain("far-shape", (0.004, 0.004, 0.004), 0.9)
    shape = soft("shape", (0, 0, -99), (0.5, 0.45, 1.75), fall_m, 0.0, 2.2)
    hz = top + 18.5
    drop_from = Vector(shot.get("from", (68, -15.2, hz + 0.6)))
    T = shot.get("at", 3.0)
    N.glare(sc, 2.2, 8, -0.55)
    haze_all((0.012, 0.009, 0.008), 1400, skip=("far-shape",))

    def alive(t, f):
        sea_at(t)
        base = 110 + f
        j.to(base); gj.show(); w.to(base); gw.show(); k_.to(base); gk.show()
        jit = 1 + 0.08 * math.sin(t * 17.0) + 0.05 * math.sin(t * 29.0 + 1)
        hj, hw, hk = flicker(j, (slice(0, 70),)), flicker(w), flicker(k_)
        for l, e in zip(glows, (hj * 2, hj * 6, hw * 6, hw * 6, hw * 3, hk * 5)): l.data.energy = min(e, 900_000) * jit
        bob = 0.18 * math.sin(t * 1.9)
        rf.location = where + Vector((0, 0, bob)); rf.rotation_euler = (0.045 * math.sin(t * 1.6), 0.04 * math.sin(t * 2.3), 0.4)
        a = where + Vector((-2.1, 0.8, bob + 0.9)); d = end - a
        me = line[0].data
        co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
        if "s" not in line[0]: line[0]["s"] = 1; state["rest"] = co.copy()
        rest = state["rest"]
        u = rest[:, 2] / 16.0
        off = rest.copy(); off[:, 2] = 0
        pts = np.array(a)[None] + np.array(d)[None] * u[:, None] + off
        pts[:, 2] -= 0.18 * np.sin(np.pi * u) * (1 + 0.8 * math.sin(t * 5.0))  # taut: it only hums
        me.vertices.foreach_set("co", pts.astype(np.float32).ravel()); me.update()
        s = t - T
        z = drop_from.z - 4.9 * max(0.0, s) ** 2
        shape.location = (drop_from.x + 0.5 * max(0.0, s), drop_from.y - 1.3 * max(0.0, s), z) if s >= 0 and z > -1 else (0, 0, -99)
        shape.rotation_euler = (0.12 * s, 0.2 * s, 0)
    state = {}
    return alive


SCENES = {"in-cabin": cabin, "in-corridor": corridor, "in-boats": boats, "in-genroom": genroom, "in-under": under_rig}
sea.SCENES.update(SCENES)

if __name__ == "__main__":
    sea.main()
