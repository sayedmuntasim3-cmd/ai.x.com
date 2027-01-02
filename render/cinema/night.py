"""Cinema 3D: the night on Deepwater Horizon, the shots of docs/missions/deepwater/NIGHT-3D-SHOTS.md (1 the rig at night,
7 the gas, 8 the explosion). The same rig, sea and gas solver as sea.py, with the rig at its cited heights (rig.CITED).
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
from scene import Nodes
from parts import Drops, Streaks, flicker, haze_all


def glare(sc, threshold=1.0, size=8, mix=-0.35):
    """The bloom a lens and wet air put round a lamp or a fire."""
    if hasattr(sc, "compositing_node_group"):  # Blender 5
        t = bpy.data.node_groups.new("glare", "CompositorNodeTree"); sc.compositing_node_group = t
        t.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
        rl, g, out = t.nodes.new("CompositorNodeRLayers"), t.nodes.new("CompositorNodeGlare"), t.nodes.new("NodeGroupOutput")
        for k, v in (("Type", "Fog Glow"), ("Quality", "High"), ("Threshold", threshold), ("Size", 2.0 ** (size - 9)), ("Strength", 1.0 + mix)):
            g.inputs[k].default_value = v
        t.links.new(rl.outputs["Image"], g.inputs["Image"]); t.links.new(g.outputs["Image"], out.inputs[0])
        return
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


def sea_and_rig(lib, shot, sky, rack=True):
    W.sky(os.path.join(lib, "qwantani_moonrise_puresky.hdr"), sky, shot.get("turn", 0), (0.45, 0.62, 1.0))
    root, lamps = R.build(**R.CITED, detail=True, rack=rack)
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


def night_gas(sc, lib, shot):
    """Shot 7: gas pours over the back deck and drifts under the lamps. No source of ignition is drawn (report p.9)."""
    root, lamps, sea_at = sea_and_rig(lib, shot, shot.get("sky", 0.08))
    top, fps = R.CITED["DECK_TOP"], shot["fps"]
    p = Plume((144, 112, 64), [[100, 56, 4, 12], [82, 34, 5, 11], [76, 72, 4, 11], [106, 34, 3, 9], [60, 50, 4, 9]], seed=8, buoy=0.002, weight=0.007, jet=(-0.25, -0.1, 0.35),
              wind=(-0.22, -0.09), swirl=0.4, burn=0, cool=0.995, fade=0.992, soot=0.8, fuel=0.0, rough=1.0, grow=20)
    g = Gas("gas", p, {"d": smoke_mat("gas-white", colour=(0.72, 0.77, 0.82), thick=0.75, anis=0.35, low=0.02, grain=0.75, size=2.6)}, at=(-22, -4, top - 2), cell=0.8)
    for at, col in (((-30, -20, top + 13), R.SODIUM), ((-48, 6, top + 12), R.WHITE), ((-8, -10, top + 16), R.WHITE)):
        R.lamp("POINT", at, 5000, col, 0.5)
    glare(sc, 1.3, 7, -0.45)
    haze_all((0.007, 0.011, 0.02), 2600)
    base = shot.get("prewarm", 55)

    def alive(t, f):
        sea_at(t)
        p.to(base + round(t * fps)); g.show()
    return alive


def night_blast(sc, lib, shot):
    """Shot 8: the first explosion (about 9:49 pm, report p.114); the gas burns on as a jet up the derrick under black
    smoke, and a moment after the blast the rig's lamps go out ("The lights went out"): fire is then the only light."""
    root, lamps, sea_at = sea_and_rig(lib, shot, shot.get("sky", 0.085))
    fps = shot["fps"]
    T, DARK = shot.get("at", 1.0), shot.get("dark", 2.1)
    top, floor = R.CITED["DECK_TOP"], R.CITED["FLOOR"]
    # the first burst, low and wide on the deck
    a = Plume((128, 104, 96), [[56, 50, 10, 12], [72, 56, 12, 9], [48, 58, 16, 8], [84, 50, 9, 10], [42, 48, 9, 9]],
              seed=21, buoy=0.045, weight=0.004, jet=(0.0, 0.0, 0.85), wind=(0.16, 0.05), swirl=0.6, burn=0.075, cool=0.972, fade=0.996, soot=1.7, rough=1.0,
              start=int(T * fps), stop=int(T * fps) + 22, grow=3, expand=0.9)
    ga = Gas("boom", a, {"d": smoke_mat("smoke-boom", colour=(0.055, 0.047, 0.04), thick=0.3, low=0.1, grain=0.4, size=5.0),
                         "t": fire_mat("fire-boom", 9.0, low=0.15, high=2.4, grain=0.9, size=4.0)}, at=(2, -6, top - 5), cell=0.85)
    # then gas under pressure from the drill floor, climbing the derrick, its soot black above it
    j = Plume((76, 76, 200), [[38, 38, 8, 12], [31, 42, 10, 8], [46, 33, 12, 7]], seed=5, buoy=0.03, weight=0.003, jet=(0.04, 0.0, 2.2), wind=(0.2, 0.06), swirl=0.5, burn=0.06,
              cool=0.978, fade=0.999, soot=2.0, rough=1.0, start=int((T + 0.25) * fps), grow=12, reach=56)
    gj = Gas("jet", j, {"d": smoke_mat("smoke-jet", colour=(0.024, 0.021, 0.019), thick=0.9, low=0.16, grain=0.65, size=5.0),
                        "t": fire_mat("fire-jet", 9.0, low=0.16, high=2.2, grain=0.9, size=2.6)}, at=(0, -2, floor - 3), cell=0.66)
    # what the blast leaves burning on the deck
    c = Plume((72, 64, 56), [[26, 30, 4, 6], [40, 24, 4, 5], [50, 40, 4, 4]], seed=9, buoy=0.035, weight=0.01, jet=(0.0, 0.0, 0.5), wind=(0.22, 0.08), swirl=0.45, burn=0.14, cool=0.945, fade=0.99, soot=1.3, rough=1.0,
              start=int(T * fps))
    gc = Gas("deckfire", c, {"d": smoke_mat("smoke-deck", thick=0.4, low=0.06), "t": fire_mat("fire-deck", 6.0, low=0.17, high=2.3, grain=0.85, size=2.0)}, at=(-2, -14, top - 2), cell=0.65)
    bits = Drops(4000, None, 6); hot = Streaks(bits, R.emit("spark", (1.0, 0.27, 0.025), 5.0), 0.05, "bits")
    glow = [R.lamp("POINT", p, 0, (1.0, 0.34, 0.06), s) for p, s in (((2, -30, top + 14), 9), ((-24, -20, top + 22), 8), ((24, -18, top + 24), 8), ((2, -22, top + 50), 12), ((-34, -46, top + 2), 6))]
    base_power = {}
    glare(sc, 2.4, 8, -0.55)
    haze_all((0.006, 0.009, 0.015), 2600, skip=("spark",))
    state = {"i": 0}

    def alive(t, f):
        sea_at(t)
        while state["i"] <= f:
            tt = state["i"] / fps
            if T < tt < T + 0.45: bits.throw(9, (2, -10, top + 8), 5.0, 38, 14.0, (0.06, 0.42))
            if T + 0.5 < tt and state["i"] % 3 == 0: bits.throw(1, (0, -4, floor + 14), 3.0, 22, 7.0, (0.05, 0.25))
            bits.fly(1 / fps, 0.0); state["i"] += 1
        a.to(f + max(0, int((f - T * fps) * 0.8)) + (4 if f >= T * fps else 0)); j.to(f); c.to(f); ga.show(); gj.show(); gc.show(); hot.show()
        jit = 1 + 0.07 * math.sin(t * 19.0) + 0.05 * math.sin(t * 31.0 + 1)
        ha, hj, hc = flicker(a), flicker(j, (slice(0, 70),)), flicker(c)
        burst = 1 + 2.0 * math.exp(-max(0, t - T) * 5) * (t > T)
        for l, ea, ej in zip(glow, (2.0, 1.4, 1.4, 0.8, 0.5), (2.8, 2.2, 2.2, 3.0, 1.2)):
            l.data.energy = (ha * ea * burst + hj * ej + hc * 12.0) * jit
        out = float(np.clip((t - DARK) / 0.45, 0, 1))  # a stutter, then dark
        on = 0.0 if out >= 1 else (1 - out) * (1.0 if out == 0 or int(t * 24) % 3 else 0.2)
        for o in [*bpy.data.objects]:
            if o.type == "LIGHT" and o.parent is not None:
                base_power.setdefault(o.name, o.data.energy); o.data.energy = base_power[o.name] * on
        for m in bpy.data.materials:
            if m.name in ("win", "bulb-w", "bulb-s", "beacon"):
                e = next(n for n in m.node_tree.nodes if n.type == "EMISSION").inputs["Strength"]
                base_power.setdefault(m.name, e.default_value); e.default_value = base_power[m.name] * on
    return alive


SCENES = {"night-wide": night_wide, "night-gas": night_gas, "night-blast": night_blast}
