"""Cinema 3D: the night on Deepwater Horizon, the shots of docs/missions/deepwater/NIGHT-3D-SHOTS.md (shot 1 the rig at
night, shot 8 the explosion). The same rig, sea and gas solver as sea.py, with the rig at its cited heights (rig.CITED).
Schematic: lamp places, weather, and where on deck the blast rose are not known; no source of ignition is drawn."""
import math
import os
import bpy
import numpy as np
from mathutils import Vector
from plume import Plume
from gas import Gas, smoke_mat, fire_mat
import rig as R
import water as W
from scene import Nodes, FPS
from parts import Drops, Streaks, flicker, haze_all


def glare(sc, threshold=1.0, size=8, mix=-0.35):
    """The bloom a lens and wet air put round a lamp or a fire."""
    sc.use_nodes = True; t = sc.node_tree; t.nodes.clear()
    rl = t.nodes.new("CompositorNodeRLayers"); g = t.nodes.new("CompositorNodeGlare"); c = t.nodes.new("CompositorNodeComposite")
    g.glare_type, g.quality, g.threshold, g.size, g.mix = "FOG_GLOW", "HIGH", threshold, size, mix
    t.links.new(rl.outputs["Image"], g.inputs[0]); t.links.new(g.outputs[0], c.inputs[0])


def air(density=0.0012, colour=(0.65, 0.75, 0.9), lo=(-150, -130, 0.5), hi=(150, 130, 130)):
    """Wet sea air round the rig, so the floodlights stand in it as light."""
    me = bpy.data.meshes.new("air"); b = R.Builder("air")
    mat = bpy.data.materials.new("gas-air"); mat.use_nodes = True; k = Nodes(mat.node_tree)
    v = k.n("ShaderNodeVolumePrincipled", i={"Color": (*colour, 1), "Density": density, "Anisotropy": 0.35})
    v.inputs["Density Attribute"].default_value = ""
    k.n("ShaderNodeOutputMaterial", i={"Volume": v})
    b.box(mat, lo, hi); b.make()


def sea_and_rig(lib, shot, sky):
    W.sky(os.path.join(lib, "qwantani_moonrise_puresky.hdr"), sky, shot.get("turn", 0), (0.45, 0.62, 1.0))
    root, lamps = R.build(**R.CITED)
    sea = W.sea_mat(deep=(0.002, 0.008, 0.013), rough=0.11)
    at = W.ocean(sea, wind=shot.get("wind", 5.0), height=0.7)
    R.lamp("SUN", (0, 0, 500), 0.16, (0.45, 0.6, 1.0), aim=(300, 200, 0))
    # floods under the deck onto the water between the columns, and up the derrick
    for x, y in ((-22, -20), (18, -22), (0, 24)): R.lamp("AREA", (x, y, 8.5), 5000, (1.0, 0.72, 0.42), 4.0, aim=(x, y * 1.4, 0), parent=root)
    for x, y in ((-12, -12), (12, -12), (12, 12)): R.lamp("SPOT", (x, y, R.CITED["FLOOR"] + 2), 30000, (0.85, 0.92, 1.0), 0.4, aim=(0, 0, 66), parent=root)
    return root, lamps, at


def supply_boat(at_, turn):
    """The 26-foot fishing catamaran the lights drew (report p.14): two small hulls and a cabin, one lamp."""
    o = bpy.data.objects.new("cat", None); bpy.context.scene.collection.objects.link(o); o.location = at_; o.rotation_euler = (0, 0, turn)
    hull, glow = R.paint("cat", (0.4, 0.4, 0.38), 0.4), R.emit("cat-lamp", (1.0, 0.9, 0.7), 30.0)
    b = R.Builder("cat")
    for y in (-1.1, 1.1): b.box(hull, (-4, y - 0.45, -0.2), (3.4, y + 0.45, 0.7)); b.tube(hull, (3.4, y, 0.25), (4.4, y, 0.6), 0.45, 8, r1=0.05, caps=True)
    b.box(hull, (-3.6, -1.5, 0.7), (2.4, 1.5, 0.95)); b.box(hull, (-1.4, -0.9, 0.95), (0.8, 0.9, 2.4)); b.tube(hull, (-0.4, 0, 2.4), (-0.4, 0, 4.2), 0.06, 4)
    b.box(glow, (-0.52, -0.12, 4.2), (-0.28, 0.12, 4.4)); b.make(o)
    R.lamp("POINT", (-1.8, 0, 2.6), 90, (1.0, 0.85, 0.6), 0.2, parent=o)
    return o


def night_wide(sc, lib, shot):
    """Shot 1: the rig alone on a calm black sea, every lamp burning."""
    root, lamps, sea_at = sea_and_rig(lib, shot, shot.get("sky", 0.09))
    supply_boat((-20, -62, 0.1), 0.35)
    air(0.0011)
    glare(sc, 1.2, 7, -0.4)
    haze_all((0.007, 0.011, 0.02), 2600)

    def alive(t, f):
        sea_at(t)
    return alive


def night_blast(sc, lib, shot):
    """Shot 8: the first explosion (about 9:49 pm, report p.114), a second after it, then the lamps die."""
    root, lamps, sea_at = sea_and_rig(lib, shot, shot.get("sky", 0.05))
    T, T2, DARK = shot.get("at", 1.0), shot.get("second", 3.4), shot.get("dark", 4.6)
    top = R.CITED["DECK_TOP"]
    a = Plume((144, 112, 144), [[62, 52, 12, 13], [80, 60, 16, 10], [54, 64, 24, 9], [72, 48, 30, 8], [90, 54, 10, 11], [46, 50, 10, 9]],
              seed=21, buoy=0.055, weight=0.004, jet=(0.0, 0.0, 1.15), wind=(0.12, 0.05), swirl=0.55, burn=0.078, cool=0.975, fade=0.998, soot=2.1, rough=1.0,
              start=int(T * FPS), stop=int(T * FPS) + 34, grow=3, expand=0.95)
    ga = Gas("boom", a, {"d": smoke_mat("smoke-boom", colour=(0.10, 0.085, 0.07), thick=0.6, low=0.08),
                         "t": fire_mat("fire-boom", 4.2, low=0.17, high=2.7, grain=0.85, size=4.5)}, at=(2, -6, top - 5), cell=0.95)
    b = Plume((88, 80, 88), [[40, 40, 10, 10], [52, 34, 14, 7]], seed=33, buoy=0.05, weight=0.005, jet=(0.0, 0.0, 0.9), swirl=0.5, burn=0.1, cool=0.966, fade=0.996, soot=1.6, rough=1.0,
              start=int(T2 * FPS), stop=int(T2 * FPS) + 22, grow=2, expand=0.8)
    gb = Gas("boom2", b, {"d": smoke_mat("smoke-two", thick=0.5, low=0.08), "t": fire_mat("fire-two", 2.4, low=0.18, high=2.4, grain=0.9, size=3.0)}, at=(-36, -14, top - 5), cell=0.65)
    bits = Drops(9000, None, 6); hot = Streaks(bits, R.emit("spark", (1.0, 0.36, 0.05), 7.0), 0.11, "bits")
    # what the blast leaves burning on the deck, under the rising ball
    c = Plume((72, 64, 72), [[26, 30, 4, 7], [40, 24, 4, 6], [48, 40, 4, 5]], seed=5, buoy=0.04, weight=0.008, jet=(0.0, 0.0, 0.7), wind=(0.25, 0.08), swirl=0.4, burn=0.13, cool=0.955, fade=0.992, soot=1.4, rough=1.0,
              start=int(T * FPS))
    gc = Gas("deckfire", c, {"d": smoke_mat("smoke-deck", thick=0.45, low=0.06), "t": fire_mat("fire-deck", 2.4, low=0.18, high=2.4, grain=0.8, size=2.5)}, at=(-2, -12, top - 2), cell=0.7)
    glow = [R.lamp("POINT", p, 0, (1.0, 0.30, 0.045), s) for p, s in (((2, -30, top + 14), 9), ((-20, -12, top + 24), 8), ((24, -16, top + 20), 8), ((0, 2, top + 52), 12), ((-36, -34, top + 10), 5))]
    base_power = {}
    glare(sc, 2.2, 8, -0.55)
    haze_all((0.007, 0.010, 0.017), 2600, skip=("spark",))
    state = {"i": 0}

    def alive(t, f):
        sea_at(t)
        while state["i"] <= f:
            tt = state["i"] / FPS
            if T < tt < T + 0.5: bits.throw(28, (2, -8, top + 6), 4.0, 50, 11.0, (0.05, 0.3))
            if T2 < tt < T2 + 0.3: bits.throw(12, (-36, -14, top + 4), 2.0, 30, 9.0, (0.05, 0.14))
            bits.fly(1 / FPS, 0.0); state["i"] += 1
        a.to(f); b.to(f); c.to(f); ga.show(); gb.show(); gc.show(); hot.show()
        jit = 1 + 0.10 * math.sin(t * 29.0) + 0.07 * math.sin(t * 47.0 + 1)
        ha, hb, hc = flicker(a), flicker(b), flicker(c)
        burst = 1 + 2.0 * math.exp(-max(0, t - T) * 5) * (t > T)
        for l, e in zip(glow[:4], (3.0, 2.2, 2.2, 1.6)): l.data.energy = (ha * e * 3.2 * burst + hc * 6.0) * jit
        glow[4].data.energy = hb * 12.0 * jit
        out = float(np.clip((t - DARK) / 0.5, 0, 1))  # "the lights went out": a stutter, then dark
        on = 0.0 if out >= 1 else (1 - out) * (1.0 if out == 0 or int(t * 24) % 3 else 0.2)
        for o in [*bpy.data.objects]:
            if o.type == "LIGHT" and o.parent is not None:
                base_power.setdefault(o.name, o.data.energy); o.data.energy = base_power[o.name] * on
        for m in bpy.data.materials:
            if m.name in ("win", "bulb-w", "bulb-s"):
                e = next(n for n in m.node_tree.nodes if n.type == "EMISSION").inputs["Strength"]
                base_power.setdefault(m.name, e.default_value); e.default_value = base_power[m.name] * on
    return alive


SCENES = {"night-wide": night_wide, "night-blast": night_blast}
