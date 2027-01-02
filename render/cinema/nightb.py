"""Cinema 3D: the night on Deepwater Horizon, group B of docs/missions/deepwater/NIGHT-3D-SHOTS.md: 2 the drill floor,
3 the driller's screens, 5 the mud up the derrick, 6 the black rain on the supply ship, 9 the bridge. Layouts are
schematic (the report gives none); screens carry plain traces and blocks, never a number or a word; no people."""
import math
import bpy
import numpy as np
from mathutils import Vector
import rig as R
import water as W
from plume import Plume
from gas import Gas, smoke_mat, fire_mat
from parts import Drops, Streaks, Liquid, Puddle, wet_mat, haze_all, flicker
from night import glare, air, sea_and_rig
from more import boat

FL = R.CITED["FLOOR"]


def drill_floor(shot, racks=True):
    """What stands on the floor: the rotary, the iron roughneck, racks, hoses and the driller's shack."""
    steel = R.paint("f-steel", (0.24, 0.25, 0.26), 0.35, 0.7, wear=0.4, scale=1.4)
    yellow = R.paint("f-yellow", (0.60, 0.34, 0.02), 0.45, wear=0.4, scale=1.6)
    dark = R.paint("f-dark", (0.05, 0.05, 0.05), 0.3, 0.4, wear=0.25, scale=2.0)
    white = R.paint("f-white", (0.45, 0.45, 0.43), 0.45, wear=0.35)
    plate = wet_mat("f-plate", (0.035, 0.035, 0.032), 0.16, 5.0)
    win = R.emit("f-win", (1.0, 0.72, 0.36), 1.2)
    b = R.Builder("floor")
    b.box(plate, (-15, -15, FL), (15, 15, FL + 0.06))
    for i in range(24):  # the rotary's ring of grating
        a0, a1 = i / 24 * math.tau, (i + 1) / 24 * math.tau
        b.tube(yellow, (2.4 * math.cos(a0), 2.4 * math.sin(a0), FL + 0.15), (2.4 * math.cos(a1), 2.4 * math.sin(a1), FL + 0.15), 0.09, 6)
    b.tube(dark, (0, 0, FL), (0, 0, FL + 0.45), 1.5, 32, caps=True)
    for z in (1.4, 10.9): b.tube(steel, (0, 0, FL + z), (0, 0, FL + z + 0.9), 0.27, 16, caps=True)  # tool joints
    b.tube(dark, (0, 0, FL + 0.4), (0, 0, FL + 30), 0.18, 16)
    # iron roughneck beside the pipe
    b.box(yellow, (1.3, -0.8, FL), (3.0, 0.8, FL + 0.5)); b.box(yellow, (2.2, -0.35, FL + 0.5), (2.8, 0.35, FL + 2.5))
    for z in (1.1, 1.9): b.box(dark, (0.45, -0.55, FL + z), (2.3, -0.2, FL + z + 0.35)); b.box(dark, (0.45, 0.2, FL + z), (2.3, 0.55, FL + z + 0.35))
    # stands of pipe racked in their fingers, and the fingerboard
    for x in np.arange(-6.0, 1.0, 0.42) if racks else ():  # a second set of stands behind the rotary
        for y in np.arange(5.8, 7.4, 0.42): b.tube(steel, (x, y, FL), (x, y - 0.3, FL + 27), 0.085, 6)
    g = np.random.default_rng(3)
    for _ in range(46):  # slips, tongs, buckets and lines lying about the floor
        x, y = g.uniform(-7, 6), g.uniform(-9, 5)
        if abs(x) < 3.4 and abs(y) < 3.0: continue
        if g.random() < 0.5: b.tube(dark, (x, y, FL + 0.08), (x + g.uniform(-2, 2), y + g.uniform(-2, 2), FL + 0.08), 0.07, 6)
        else: b.tube(yellow if g.random() < 0.3 else steel, (x, y, FL), (x, y, FL + g.uniform(0.2, 0.7)), g.uniform(0.12, 0.35), 10, caps=True)
    for x in np.arange(5.6, 8.0, 0.42) if racks else ():
        for y in np.arange(-4.6, 4.7, 0.42): b.tube(steel if int(y * 7) % 3 else dark, (x, y, FL), (x - 0.35, y, FL + 27), 0.085, 6)
    for y in np.arange(-4.8, 4.9, 0.84): b.tube(yellow, (4.9, y, FL + 25), (8.4, y, FL + 25), 0.07, 4)
    # mud lines and hoses
    for x in (-8.5, -7.6): b.tube(dark, (x, 7, FL), (x, 7, FL + 16), 0.22, 10)
    last = Vector((-8.5, 7, FL + 16))
    for i in range(1, 17):
        f = i / 16; p = Vector((-8.5, 7, FL + 16)).lerp(Vector((0, 0, FL + 19)), f) - Vector((0, 0, 7 * f * (1 - f) * 4 * 0.6)); b.tube(dark, last, p, 0.17, 8); last = p
    # the drill shack: a steel box with a band of lit windows looking at the rotary
    b.box(white, (-12.5, -4.5, FL), (-8.0, 4.5, FL + 1.1)); b.box(white, (-12.5, -4.5, FL + 2.7), (-7.8, 4.5, FL + 3.4))
    b.box(white, (-12.5, -4.5, FL + 1.1), (-9.0, 4.5, FL + 2.7)); b.box(win, (-9.0, -4.3, FL + 1.15), (-8.75, 4.3, FL + 2.65))
    for y in np.arange(-4.5, 4.6, 1.5): b.box(dark, (-8.75, y - 0.07, FL + 1.1), (-8.05, y + 0.07, FL + 2.7))
    for x, y in ((-6, -11), (9, -10), (-6, 11), (10, 9)):  # tool boxes, drums, a hose reel
        b.box(yellow if x < 0 else steel, (x, y, FL), (x + 2.0, y + 1.2, FL + 1.0)); b.tube(dark, (x + 2.8, y, FL), (x + 2.8, y, FL + 1.1), 0.45, 14, caps=True)
    b.make()


def floor_light():
    R.lamp("AREA", (-7, -9, FL + 11), 1400, (1.0, 0.86, 0.66), 2.0, aim=(0, 0, FL + 1))
    R.lamp("AREA", (9, -8, FL + 14), 900, (0.75, 0.86, 1.0), 2.0, aim=(0, 0, FL + 2))
    R.lamp("POINT", (-7, 0, FL + 2.0), 260, (1.0, 0.7, 0.35), 0.6)
    R.lamp("POINT", (3, 6, FL + 17), 1800, (0.85, 0.92, 1.0), 0.5)


def night_floor(sc, lib, shot):
    """Shot 2: the drill floor under its lamps, the pipe turning through the rotary, the shack lit."""
    root, lamps, sea_at = sea_and_rig(lib, shot, 0.05, rack=False)
    drill_floor(shot); floor_light()
    air(0.006, lo=(-16, -16, FL - 0.5), hi=(16, 16, FL + 22))
    glare(sc, 1.5, 7, -0.5)

    def alive(t, f):
        sea_at(t)
    return alive


def night_mud(sc, lib, shot):
    """Shot 5: mud bursts over the floor and climbs the derrick (report p.113: 9:40 to 9:43 pm; heights not known)."""
    root, lamps, sea_at = sea_and_rig(lib, shot, 0.09, rack=False)
    drill_floor(shot, racks=False); floor_light()
    fps, T = shot["fps"], shot.get("at", 0.8)
    brown = (0.16, 0.085, 0.032)
    mist = Plume((72, 72, 176), [36, 36, 3, 3.6], seed=2, buoy=0.0, weight=0.028, jet=(0.0, 0.0, 2.7), swirl=0.14, burn=0, cool=0.9, fade=0.985, soot=1.0, fuel=0.0, rough=0.55, start=int(T * fps), grow=5, reach=70)
    g = Gas("mud", mist, {"d": smoke_mat("smoke-mud", colour=brown, thick=1.8, anis=0.0, low=0.04, grain=0.9, size=0.55)}, at=(0, 0, FL - 0.4), cell=0.42)
    mud = wet_mat("mud-drop", (0.14, 0.07, 0.025))
    gush = Liquid(mud, (0, 0, FL + 0.6), T, [(900, 12.0, (0.0, 0.045), (19, 30), (0.65, 1.1), 1.5), (700, 12.0, (0.02, 0.09), (16, 31), (0.24, 0.55), 1.7),
                                             (300, 12.0, (0.04, 0.17), (13, 29), (0.1, 0.25), 2.2), (300, 12.0, (0.18, 0.7), (9, 20), (0.06, 0.15), 2.4)])
    pool = Puddle(mud, (0, 0, FL + 0.09))
    drops = Drops(60000, None, 3); streaks = Streaks(drops, mud, 0.06, "mud")
    state = {"i": 0}

    def alive(t, f):
        sea_at(t)
        while state["i"] <= f:
            tt = state["i"] / fps
            if T < tt: drops.throw(340, (0, 0, FL + 1.0), 0.35, min(31, 14 + (tt - T) * 20), 2.5 + (tt > T + 1.1) * 2.5, (0.012, 0.03))
            drops.fly(1 / fps, FL - 0.2); state["i"] += 1
        mist.to(f); g.show(); streaks.show(); gush.show(t); pool.show(t - T - 0.5)
    return alive


def night_rain(sc, lib, shot):
    """Shot 6: mud falls like a black rain on the supply ship alongside (report p.12). Its distance is not known."""
    root, lamps, sea_at = sea_and_rig(lib, shot, 0.09)
    hull = R.paint("ship-hull", (0.03, 0.07, 0.14), 0.4, wear=0.4, scale=0.8)
    white = R.paint("ship-white", (0.55, 0.55, 0.52), 0.4, wear=0.3, scale=0.8)
    ship = boat((-40, -105, 0), math.radians(12), hull, white)
    dark = R.paint("ship-deck", (0.06, 0.055, 0.05), 0.25, wear=0.3, scale=2.0)
    b = R.Builder("gear")
    b.box(dark, (-21.5, -5.8, 3.6), (4.8, 5.8, 3.72))
    g = np.random.default_rng(8)
    for x in np.arange(-19, 2, 4.2):  # tanks, hoses and crates on the working deck
        for y in (-3.6, 0.4):
            if g.random() < 0.75: b.box(white if g.random() < 0.4 else hull, (x, y, 3.72), (x + g.uniform(1.6, 3.2), y + 2.2, 3.72 + g.uniform(0.9, 2.2)))
        b.tube(dark, (x, 3.6, 3.95), (x + 3.5, 4.4, 3.95), 0.16, 8)
    b.rail(white, [(4.8, -5.9, 9.0), (16, -5.9, 9.0), (16, 5.9, 9.0), (4.8, 5.9, 9.0), (4.8, -5.9, 9.0)])
    for y in (-6.05, 6.05):
        for x in np.arange(-20, 15, 2.6): b.tube(dark, (x, y, 0.4), (x, y, 2.2), 0.55, 10, caps=True)  # fenders
        b.tube(white, (-22, y, 2.6), (16, y, 2.6), 0.12, 6)
    for i in range(9):  # a deck crane's boom
        p0, p1 = Vector((-1, 4.6, 8.0)).lerp(Vector((-16, 2.0, 10.5)), i / 9), Vector((-1, 4.6, 8.0)).lerp(Vector((-16, 2.0, 10.5)), (i + 1) / 9)
        b.tube(white, p0, p1, 0.18, 6); b.tube(white, p0 + Vector((0, 0, 0.8)), p1, 0.07, 4)
    b.tube(white, (-1, 4.6, 3.6), (-1, 4.6, 8.4), 0.45, 10, caps=True)
    b.make(ship)
    win = R.emit("ship-win", (1.0, 0.8, 0.5), 8.0)
    w = R.Builder("lit")
    for y in np.arange(-4.4, 4.0, 1.4): w.box(win, (4.9, y, 7.3), (5.0, y + 0.9, 8.4))
    w.make(ship)
    for at, col, p in (((4, -4, 11), (0.85, 0.92, 1.0), 1400), ((4, 4, 11), (1.0, 0.75, 0.45), 900), ((-19, -6, 9), (1.0, 0.72, 0.42), 500)):
        R.lamp("POINT", at, p, col, 0.3, parent=ship)
    mud = wet_mat("rain-mud", (0.018, 0.012, 0.008))
    drops = Drops(40000, None, 11); streaks = Streaks(drops, mud, 0.018, "rain")
    rng = np.random.default_rng(4)
    spots = R.Builder("spots")
    for _ in range(420):  # what has landed
        x, y, r = rng.uniform(-21, 4.5), rng.uniform(-5.6, 5.6), rng.uniform(0.05, 0.3)
        spots.tube(mud, (x, y, 3.72), (x, y, 3.735), r, 8, caps=True)
    spots.make(ship)
    air(0.004, lo=(-75, -130, 0.5), hi=(-5, -80, 30))
    glare(sc, 1.6, 7, -0.5)
    haze_all((0.007, 0.011, 0.02), 2600)
    fps = shot["fps"]
    state = {"i": 0}

    def alive(t, f):
        sea_at(t)
        ship.location.z = 0.25 * math.sin(t * 0.9); ship.rotation_euler.x = math.radians(0.9) * math.sin(t * 0.8 + 1)
        while state["i"] <= f + int(2 * fps):  # it has been falling before the shot opens
            n = 190
            k = (drops.at + np.arange(n)) % len(drops.r); drops.at += n
            drops.p[k] = np.stack([rng.uniform(-70, -8, n), rng.uniform(-125, -85, n), rng.uniform(22, 34, n)], -1)
            drops.v[k] = np.stack([rng.normal(1.2, 0.6, n), rng.normal(-0.6, 0.5, n), rng.uniform(-16, -9, n)], -1)
            drops.r[k] = 0.014 + 0.07 * rng.random(n) ** 4
            drops.fly(1 / fps, 0.0); state["i"] += 1
        streaks.show()
    return alive


# ---------------------------------------------------------------- inside
def room(w, d, h, wall=(0.06, 0.07, 0.075), glass_from=1.05, glass_to=2.35):
    """A steel room with a band of windows on the +y side; returns the builder's materials."""
    bpy.context.scene.world = world = bpy.data.worlds.new("dark"); world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.002, 0.003, 0.006, 1)
    paint = R.paint("r-wall", wall, 0.55, wear=0.2, scale=3.0)
    dark = R.paint("r-dark", (0.025, 0.027, 0.03), 0.4, 0.3, wear=0.15, scale=4.0)
    floor = wet_mat("r-floor", (0.02, 0.02, 0.022), 0.4, 2.0)
    b = R.Builder("room")
    b.box(floor, (-w, -d, -0.1), (w, d, 0)); b.box(paint, (-w, -d, h), (w, d, h + 0.1))
    b.box(paint, (-w - 0.1, -d, 0), (-w, d, h)); b.box(paint, (w, -d, 0), (w + 0.1, d, h)); b.box(paint, (-w, -d - 0.1, 0), (w, -d, h))
    b.box(paint, (-w, d, 0), (w, d + 0.1, glass_from)); b.box(paint, (-w, d, glass_to), (w, d + 0.1, h))
    for x in np.arange(-w, w + 0.01, 1.35): b.box(dark, (x - 0.04, d - 0.03, glass_from), (x + 0.04, d + 0.08, glass_to))
    for x in np.arange(-w + 0.6, w - 0.5, 1.6): b.box(dark, (x, -0.1, h - 0.12), (x + 0.5, 0.1, h))
    for y in (-d + 0.1, d - 0.25): b.tube(dark, (-w, y, h - 0.3), (w, y, h - 0.3), 0.06, 8)
    b.make()
    return paint, dark


def chair(x, y, mat):
    b = R.Builder("chair")
    b.tube(mat, (x, y, 0), (x, y, 0.5), 0.06, 8); b.box(mat, (x - 0.3, y - 0.3, 0.5), (x + 0.3, y + 0.3, 0.62))
    b.box(mat, (x - 0.3, y - 0.38, 0.62), (x + 0.3, y - 0.26, 1.35))
    for s in (-0.34, 0.34): b.box(mat, (x + s - 0.04, y - 0.25, 0.75), (x + s + 0.04, y + 0.25, 0.82))
    b.make(bevel=(mat.name,))


def screen(name, at, w, h, traces, tilt=0.0, turn=0.0):
    """A monitor with plain traces on a faint grid. Returns grow(u): how far along the traces have been drawn."""
    o = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(o); o.location = at; o.rotation_euler = (tilt, 0, turn)
    case = R.paint(f"{name}-case", (0.015, 0.015, 0.017), 0.35, 0.2, wear=0.0)
    back, grid = R.emit(f"{name}-back", (0.006, 0.014, 0.022), 1.0), R.emit(f"{name}-grid", (0.03, 0.07, 0.09), 1.0)
    b = R.Builder(name)
    b.box(case, (-w / 2 - 0.035, 0, -0.035), (w / 2 + 0.035, 0.07, h + 0.035)); b.box(back, (-w / 2, -0.004, 0), (w / 2, 0, h))
    for i in range(1, 6): b.box(grid, (-w / 2, -0.006, h * i / 6), (w / 2, -0.004, h * i / 6 + 0.002))
    for i in range(1, 8): b.box(grid, (-w / 2 + w * i / 8, -0.006, 0), (-w / 2 + w * i / 8 + 0.002, -0.004, h))
    b.make(o)
    lines = []
    for k, (colour, fn) in enumerate(traces):
        mat = R.emit(f"{name}-t{k}", colour, 3.0); segs = []
        n = 90
        for i in range(n):
            u0, u1 = i / n, (i + 1) / n
            s = R.Builder(f"{name}-{k}-{i}")
            s.tube(mat, (-w / 2 + w * u0, -0.012, h * fn(u0)), (-w / 2 + w * u1, -0.012, h * fn(u1)), h * 0.008, 5)
            segs += [(u1, q) for q in s.make(o)]
        lines += segs

    def grow(u):
        for at_, q in lines: q.hide_render = at_ > u
    return grow


def wiggle(seed, level, amp=0.012, step=None, ramp=None):
    g = np.random.default_rng(seed); n = g.normal(0, 1, 200)
    def f(u):
        v = level + amp * float(np.interp(u * 199, np.arange(200), n))
        if step and u > step[0]: v += step[1] * min(1.0, (u - step[0]) / 0.04)
        if ramp and u > ramp[0]: v += ramp[1] * (u - ramp[0]) / (1 - ramp[0])
        return min(0.96, max(0.04, v))
    return f


def night_screens(sc, lib, shot):
    """Shot 3: the driller's screens in the shack; the drill-pipe trace does what it should not (report p.110-113)."""
    paint, dark = room(3.2, 2.2, 2.9)
    b = R.Builder("desk")
    b.box(dark, (-2.3, 0.55, 0), (2.3, 1.35, 0.78)); b.box(paint, (-2.4, 0.45, 0.78), (2.4, 1.4, 0.86))
    g = np.random.default_rng(6)
    lamps = [R.emit("k-green", (0.1, 1.0, 0.3), 2.0), R.emit("k-amber", (1.0, 0.5, 0.05), 2.0), R.emit("k-white", (0.7, 0.8, 1.0), 1.0)]
    for x in np.arange(-2.15, 2.15, 0.16):
        if abs(x) < 0.5: continue
        b.tube(dark, (x, 0.65, 0.86), (x, 0.65, 0.9 + g.uniform(0, 0.05)), 0.035, 8, caps=True)
        if g.random() < 0.3: b.box(lamps[int(g.integers(3))], (x - 0.015, 0.78, 0.86), (x + 0.015, 0.81, 0.868))
    b.box(dark, (-0.4, 0.55, 0.86), (0.4, 0.75, 0.89))
    b.tube(dark, (0.75, 0.62, 0.86), (0.75, 0.55, 1.12), 0.025, 8); b.tube(dark, (0.75, 0.55, 1.12), (0.75, 0.55, 1.15), 0.05, 12, caps=True)
    b.make(bevel=(paint.name,))
    chair(-1.5, -0.3, dark)
    main = screen("s-main", (0, 1.12, 1.02), 1.3, 0.74, [((1.0, 0.55, 0.08), wiggle(1, 0.34, ramp=(0.55, 0.3))), ((0.15, 0.75, 1.0), wiggle(2, 0.66, step=(0.35, -0.5)))], -0.12)
    left = screen("s-left", (-1.33, 0.98, 1.0), 0.9, 0.56, [((0.2, 1.0, 0.45), wiggle(3, 0.55, 0.02)), ((0.9, 0.9, 0.9), wiggle(4, 0.28, step=(0.35, -0.2)))], -0.12, 0.35)
    right = screen("s-right", (1.33, 0.98, 1.0), 0.9, 0.56, [((1.0, 0.25, 0.15), wiggle(5, 0.4, ramp=(0.6, 0.25))), ((0.4, 0.6, 1.0), wiggle(6, 0.72))], -0.12, -0.35)
    # beyond the glass: the drill floor's lamps and the derrick's steel
    out = R.Builder("outside")
    steel = R.paint("o-steel", (0.3, 0.31, 0.3), 0.5, 0.3, wear=0.3, scale=0.5)
    out.lattice(steel, (1.5, 14, -6), (1.5, 14, 20), 4.5, 3.5, 7, 0.22, 0.1)
    bulb = R.emit("o-bulb", (1.0, 0.72, 0.4), 25.0)
    for _ in range(26):
        x, y, z = g.uniform(-12, 12), g.uniform(8, 22), g.uniform(-1, 7)
        out.tube(bulb, (x, y, z), (x, y, z + 0.12), 0.07, 6, caps=True)
    out.box(steel, (-16, 5, -1.4), (16, 26, -1.2))
    out.make()
    R.lamp("POINT", (-3, 9, 5), 500, (1.0, 0.75, 0.45), 0.4)
    R.lamp("AREA", (0, 0.9, 1.5), 9, (0.35, 0.6, 1.0), 1.6, aim=(0, -1, 0.9))
    R.lamp("AREA", (1.8, -1.5, 2.6), 14, (1.0, 0.75, 0.5), 0.6, aim=(0, 1, 0.8))
    air(0.02, lo=(-3, -2, 0), hi=(3, 2, 2.8))
    glare(sc, 1.2, 7, -0.6)

    def alive(t, f):
        u = 0.22 + 0.76 * min(1.0, t / shot["seconds"])
        main(u); left(u); right(u)
    return alive


def night_bridge(sc, lib, shot):
    """Shot 9: the bridge with its screens and alarm lamps, fire beyond the windows (report p.6). Layout schematic."""
    paint, dark = room(6.5, 3.4, 3.0, glass_from=1.15, glass_to=2.6)
    g = np.random.default_rng(12)
    b = R.Builder("console")
    for x0 in (-5.6, -2.7, 0.2, 3.1):
        b.box(dark, (x0, 1.5, 0), (x0 + 2.5, 2.3, 0.8)); b.box(paint, (x0 - 0.05, 1.4, 0.8), (x0 + 2.55, 2.35, 0.88))
    red, amber = R.emit("al-red", (1.0, 0.02, 0.01), 12.0), R.emit("al-amber", (1.0, 0.42, 0.02), 9.0)
    green = R.emit("al-green", (0.08, 1.0, 0.3), 2.0)
    alarms = []
    for x in np.arange(-5.4, 5.5, 0.22):
        if g.random() < 0.55:
            b.box(green, (x, 1.52, 0.88), (x + 0.05, 1.56, 0.89))
        if g.random() < 0.45:
            a = R.Builder(f"a{x:.2f}"); mat = red if g.random() < 0.7 else amber
            a.box(mat, (x, 1.66, 0.88), (x + 0.09, 1.72, 0.9)); alarms += [(g.uniform(0, 6.28), g.uniform(1.2, 2.4), q) for q in a.make()]
    for x in (-4.3, -1.3, 1.6, 4.6):  # lamps on the front wall, above the glass
        a = R.Builder(f"w{x:.1f}"); a.tube(red, (x, 3.33, 2.78), (x, 3.25, 2.78), 0.07, 12, caps=True); alarms += [(x, 1.6, q) for q in a.make()]
    b.make(bevel=(paint.name,))
    grows = []
    for i, x in enumerate((-4.9, -3.55, -2.0, -0.65, 0.9, 2.25, 3.8, 5.0)):
        colour = ((1.0, 0.25, 0.1), (0.15, 0.75, 1.0), (0.2, 1.0, 0.45), (1.0, 0.6, 0.1))
        grows.append(screen(f"b{i}", (x, 2.18, 0.98), 0.95, 0.56, [(colour[(i + k) % 4], wiggle(20 + i * 3 + k, 0.25 + 0.22 * k, 0.015, ramp=(0.6, 0.3) if (i + k) % 3 == 0 else None)) for k in range(3)], -0.2, -x * 0.04))
    for x in (-3.6, 0.9): chair(x, 0.6, dark)
    # outside: the derrick aft of the bridge, burning
    out = R.Builder("outside")
    steel = R.paint("o-steel", (0.3, 0.31, 0.3), 0.5, 0.3, wear=0.3, scale=0.5)
    out.lattice(steel, (2, 46, -14), (2, 46, 40), 9.0, 4.0, 10, 0.4, 0.18)
    for x0, x1, h in ((-26, -10, 2), (-9, -3, 0), (8, 20, 3), (22, 30, -1)): out.box(steel, (x0, 30, -14), (x1, 38, h - 3))
    out.box(steel, (-40, 5, -14.4), (40, 70, -14))
    out.make()
    p = Plume((72, 64, 96), [[36, 32, 6, 11], [24, 34, 5, 7], [50, 30, 5, 7]], seed=9, buoy=0.035, weight=0.006, jet=(0.0, 0.0, 1.0), wind=(0.25, 0.05), swirl=0.45, burn=0.085, cool=0.968, fade=0.996, soot=1.5, rough=1.0)
    gas = Gas("win-fire", p, {"d": smoke_mat("smoke-win", thick=0.5, low=0.15), "t": fire_mat("fire-win", 5.0, low=0.18, high=2.3, grain=0.85, size=2.5)}, at=(2, 46, -8), cell=0.55)
    glow = R.lamp("POINT", (0, 30, 6), 0, (1.0, 0.36, 0.08), 5.0)
    spill = R.lamp("AREA", (0, 3.25, 2.0), 0, (1.0, 0.4, 0.1), 5.0, aim=(0, 0, 1.0))
    wash = R.lamp("POINT", (0, -1.0, 2.6), 0, (1.0, 0.04, 0.02), 0.5)
    R.lamp("AREA", (0, -2.5, 2.8), 12, (0.5, 0.65, 1.0), 2.0, aim=(0, 1.5, 0.8))
    air(0.025, lo=(-6.5, -3.4, 0), hi=(6.5, 3.4, 2.9))
    glare(sc, 1.5, 7, -0.55)
    fps = shot["fps"]

    def alive(t, f):
        p.to(50 + f); gas.show()
        a = flicker(p)
        glow.data.energy = a * 6.0; spill.data.energy = min(50.0, a * 0.01) * (1 + 0.12 * math.sin(t * 23) + 0.08 * math.sin(t * 41))
        for ph, rate, q in alarms: q.hide_render = math.sin(t * rate * math.tau + ph) < 0
        wash.data.energy = 22 if math.sin(t * 1.6 * math.tau) > 0 else 5
        for k, grow in enumerate(grows): grow(min(1.0, 0.55 + 0.45 * t / shot["seconds"]))
    return alive


SCENES = {"night-floor": night_floor, "night-screens": night_screens, "night-mud": night_mud, "night-rain": night_rain, "night-bridge": night_bridge}
