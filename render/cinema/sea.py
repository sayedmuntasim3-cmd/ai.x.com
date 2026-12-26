"""Cinema 3D, at sea: the Deepwater shots no photograph can show. One rig (rig.py), one riser, one blowout preventer and
one well recur, so the viewer always knows where he is. The fire, smoke, mud, gas and oil are our own solver (plume.py)
standing in the scene as real volume (gas.py).

  python sea.py <spec.json> <library-dir> <shot-id> <out-dir> [--frames a:b] [--step n] [--size 1920x1080] [--samples 32]

Every frame stands alone: a runner steps the gas from the start up to its own frames, and gets the same numbers.
"""
import json, math, os, sys
import bpy
import numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scene import FPS, Nodes, args, camera_at, points, place
from plume import Plume
from gas import Gas, smoke_mat, fire_mat
import rig as R
import water as W
import deep as D


def haze_all(colour, dist, most=0.9, skip=()):
    for m in bpy.data.materials:
        if m.node_tree and not any(m.name.startswith(s) for s in ("fire", "smoke", "gas", *skip)):
            W.hazed(m, colour, dist, most)


def flicker(plume, box=None):
    """How much fire there is now, for the lamps that stand for its light."""
    t = plume.t if box is None else plume.t[box]
    return float(np.clip(t - 0.35, 0, None).sum())


class Drops:
    """Thrown drops of mud or burning bits, each on its own arc. No material: the flight only (Streaks draws it)."""
    def __init__(self, n, mat, seed, name="drops"):
        self.p = np.zeros((n, 3), np.float32); self.p[:, 2] = -1e4
        self.v = np.zeros((n, 3), np.float32); self.r = np.zeros(n, np.float32)
        self.g = np.random.default_rng(seed); self.at = 0
        self.o = points(name, n, mat) if mat else None

    def throw(self, m, at, spread, speed, side, size):
        m = int(m)
        if m < 1: return
        k = (self.at + np.arange(m)) % len(self.r); self.at += m
        g = self.g
        self.p[k] = np.array(at, np.float32) + g.normal(0, spread, (m, 3))
        up = g.uniform(speed * 0.45, speed, m)
        self.v[k] = np.stack([g.normal(0, side, m), g.normal(0, side, m), up], -1)
        self.r[k] = size[0] + (size[1] - size[0]) * g.random(m) ** 4

    def fly(self, dt, floor):
        self.v[:, 2] -= 9.81 * dt; self.v *= 1 - 0.25 * dt; self.p += self.v * dt
        self.r[self.p[:, 2] < floor] = 0

    def show(self):
        place(self.o, self.p, self.r)


class Streaks:
    """Fast wet things as the eye sees them at night: each drop drawn out along its own flight."""
    def __init__(self, drops, mat, smear=0.028, name="streaks"):
        self.d, self.smear, n = drops, smear, len(drops.r)
        me = bpy.data.meshes.new(name)
        faces = np.array([(0, 1, 2), (0, 3, 1), (1, 3, 2), (2, 3, 0)])
        me.from_pydata(np.zeros((n * 4, 3)).tolist(), [], (faces[None] + 4 * np.arange(n)[:, None, None]).reshape(-1, 3).tolist())
        me.materials.append(mat); me.polygons.foreach_set("use_smooth", np.ones(n * 4, bool))
        self.me = me; bpy.context.scene.collection.objects.link(bpy.data.objects.new(name, me))

    def show(self):
        p, v, r = self.d.p, self.d.v, self.d.r
        along = v * self.smear
        side = np.cross(v, (0.3, 0.8, 0.1)); side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-9
        other = np.cross(v, side); other /= np.linalg.norm(other, axis=1, keepdims=True) + 1e-9
        a = side * r[:, None]; b = other * r[:, None]
        q = np.stack([p + a, p - a * 0.5 + b * 0.87, p - a * 0.5 - b * 0.87, p - along], 1)
        q[r <= 0] = (0, 0, -1e4)
        self.me.vertices.foreach_set("co", q.astype(np.float32).ravel()); self.me.update()


def lit_mat(name, colour, rough=0.4, spec=0.5):
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    k = Nodes(mat.node_tree)
    k.n("ShaderNodeOutputMaterial", i={"Surface": k.n("ShaderNodeBsdfPrincipled", i={"Base Color": (*colour, 1), "Roughness": rough, "Specular IOR Level": spec})})
    return mat


# ---------------------------------------------------------------- the night at the rig
def night_sea(lib, shot, sky=0.12):
    W.sky(os.path.join(lib, "qwantani_moonrise_puresky.hdr"), sky, shot.get("turn", 0), (0.55, 0.7, 1.0))
    root, lamps = R.build()
    sea = W.sea_mat()
    at = W.ocean(sea, wind=shot.get("wind", 8.0))
    R.lamp("SUN", (0, 0, 500), 0.12, (0.5, 0.65, 1.0), aim=(300, 200, 0))
    return root, lamps, at


def burning(sc, lib, shot):
    """The rig on fire at night: the well feeds a column of flame higher than the derrick."""
    root, lamps, sea_at = night_sea(lib, shot, 0.07)
    cell = 1.5
    p = Plume((96, 96, 168), [48, 48, 5, 10], seed=4, buoy=0.035, weight=0.006, jet=(0.0, 0.0, 1.3), wind=(0.34, 0.1), swirl=0.36, burn=0.085, cool=0.965, fade=0.998, soot=1.8, fuel=1.0, rough=0.95)
    g = Gas("col", p, {"d": smoke_mat("smoke-col", thick=0.55, colour=(0.09, 0.075, 0.065), low=0.04), "t": fire_mat("fire-col", 1.9, low=0.17)}, at=(0, 0, R.FLOOR - 3), cell=cell)
    # smaller fires on the deck
    q = Plume((56, 56, 80), [28, 28, 5, 8], seed=9, buoy=0.035, weight=0.01, jet=(0.0, 0.0, 0.5), wind=(0.3, 0.1), swirl=0.35, burn=0.14, cool=0.95, fade=0.99, soot=1.2, rough=1.0)
    g2 = Gas("deck", q, {"d": smoke_mat("smoke-deck", thick=0.5, low=0.05), "t": fire_mat("fire-deck", 1.3, low=0.2)}, at=(-24, -20, R.DECK_TOP - 2), cell=0.6)
    glow = [R.lamp("POINT", at, 0, (1.0, 0.42, 0.10), size) for at, size in (((0, -11, 48), 6), ((0, 11, 62), 8), ((8, 0, 90), 12), ((-24, -26, 36), 3), ((20, 0, 40), 4))]
    base = shot.get("prewarm", 120)
    drops = Drops(5000, R.emit("spark", (1.0, 0.36, 0.05), 25.0), 12)
    state = {"i": 0}

    def alive(t, f):
        sea_at(t)
        p.to(base + f); q.to(base + f); g.show(); g2.show()
        while state["i"] <= base + f:  # the sparks have their own history too
            drops.throw(5, (0, 0, R.FLOOR + 8), 3.0, 30, 7.0, (0.04, 0.11)); drops.fly(1 / FPS, 2.0); state["i"] += 1
        drops.show()
        a, b = flicker(p, (slice(0, 40),)), flicker(q)
        jit = 1 + 0.10 * math.sin(t * 23.0) + 0.07 * math.sin(t * 41.0 + 1)
        for l, e in zip(glow, (30.0, 26.0, 20.0, 0, 8.0)): l.data.energy = a * e * jit
        glow[3].data.energy = b * 40.0 * jit
        for l in lamps: l.data.energy = l.data.energy  # the rig's own lamps still burn
    haze_all((0.006, 0.008, 0.013), 3000, skip=("spark",))
    return alive


def blowout(sc, lib, shot):
    """On the drill floor at night: mud bursts from the well up through the derrick, then gas, then one spark."""
    root, lamps, sea_at = night_sea(lib, shot, 0.10)
    T_MUD, T_GAS, T_SPARK = 0.5, 2.1, 4.3
    base = 0
    mud = Plume((72, 72, 176), [36, 36, 3, 3.6], seed=2, buoy=0.0, weight=0.028, jet=(0.0, 0.0, 2.7), swirl=0.14, burn=0, cool=0.9, fade=0.985, soot=1.0, fuel=0.0, rough=0.55, start=int(T_MUD * FPS), grow=5)
    g_mud = Gas("mud", mud, {"d": smoke_mat("smoke-mud", colour=(0.30, 0.19, 0.10), thick=4.0, anis=0.0, low=0.05, grain=0.9, size=0.55)}, at=(0, 0, R.FLOOR - 0.6), cell=0.42)
    gasp = Plume((112, 112, 112), [56, 56, 4, 9], seed=8, buoy=0.015, weight=0.0, jet=(0.0, 0.0, 1.5), swirl=0.42, burn=0, cool=0.99, fade=0.99, soot=0.7, fuel=0.0, rough=1.0, start=int(T_GAS * FPS), grow=10)
    g_gas = Gas("gas", gasp, {"d": smoke_mat("gas-white", colour=(0.82, 0.85, 0.88), thick=0.55, anis=0.3, low=0.03, grain=0.6, size=1.4)}, at=(0, 0, R.FLOOR - 1.0), cell=0.45)
    boom = Plume((128, 128, 128), [[70, 54, 14, 12], [52, 68, 20, 9], [78, 74, 30, 8], [58, 50, 36, 7], [66, 66, 10, 13]], seed=21, buoy=0.06, weight=0.004, jet=(0.0, 0.0, 1.0), swirl=0.55, burn=0.11, cool=0.968, fade=0.997, soot=1.5, rough=1.0, start=int(T_SPARK * FPS), stop=int(T_SPARK * FPS) + 26, grow=2, expand=0.9)
    g_boom = Gas("boom", boom, {"d": smoke_mat("smoke-boom", thick=0.9, low=0.08), "t": fire_mat("fire-boom", 2.4, low=0.15, high=2.1, grain=0.85, size=2.4)}, at=(0, 0, R.FLOOR - 4.0), cell=0.55)
    mud_drop = lit_mat("mud-drop", (0.075, 0.045, 0.025), 0.25, 0.6)
    drops = Drops(60000, None, 3); streaks = Streaks(drops, mud_drop, 0.03, "mud")
    sparks = Drops(5000, None, 6); hot = Streaks(sparks, R.emit("spark", (1.0, 0.45, 0.08), 30.0), 0.022, "sparks")
    flash = R.lamp("POINT", (3.5, -5.5, R.FLOOR + 2.0), 0, (0.75, 0.85, 1.0), 0.15)
    bolt = R.Builder("bolt")
    spark_at = Vector((3.5, -5.5, R.FLOOR + 1.6))
    rng = np.random.default_rng(1)
    white = R.emit("spark-core", (0.8, 0.9, 1.0), 120.0)
    for _ in range(14):
        a = spark_at
        for _ in range(3):
            b = a + Vector(rng.normal(0, 0.28, 3)); bolt.tube(white, a, b, 0.025, 4); a = b
    bolt = bolt.make()
    glow = [R.lamp("POINT", at, 0, (1.0, 0.45, 0.12), size) for at, size in (((2, -10, R.FLOOR + 6), 3), ((-9, 3, R.FLOOR + 20), 4), ((6, 6, R.FLOOR + 40), 6))]
    head = R.lamp("POINT", (-9, -12, R.FLOOR + 7), 2600, (0.9, 0.95, 1.0), 0.8)  # the floor's own floodlight
    R.lamp("POINT", (10, -8, R.FLOOR + 24), 3500, (1.0, 0.8, 0.55), 1.0)
    R.lamp("AREA", (-9, -9, R.FLOOR + 14), 1800, (1.0, 0.88, 0.7), 4.0, aim=(0, 0, R.FLOOR + 6))
    R.lamp("POINT", (-6, 7, R.FLOOR + 18), 2200, (0.6, 0.75, 1.0), 0.6)  # from behind, so the edges of the mud shine
    state = {"i": 0}

    def alive(t, f):
        sea_at(t)
        while state["i"] <= f:
            i = state["i"]; tt = i / FPS
            if T_MUD < tt: drops.throw(1500 if tt < 4.3 else 500, (0, 0, R.FLOOR + 1.0), 0.35, min(34, 14 + (tt - T_MUD) * 22), 1.3 + (tt > 1.4) * 2.2, (0.012, 0.075))
            if T_SPARK + 0.1 < tt < T_SPARK + 0.5: sparks.throw(260, (2.5, -4, R.FLOOR + 4), 2.0, 30, 14.0, (0.02, 0.06))
            drops.fly(1 / FPS, R.FLOOR - 0.4); sparks.fly(1 / FPS, R.FLOOR - 0.4); state["i"] += 1
        mud.to(base + f); gasp.to(base + f); boom.to(base + f); g_mud.show(); g_gas.show(); g_boom.show()
        streaks.show(); hot.show()
        lit = T_SPARK - 0.12 <= t < T_SPARK + 0.09 or T_SPARK - 0.3 <= t < T_SPARK - 0.24
        for o in bolt: o.hide_render = not lit
        flash.data.energy = 9000 if lit else 0
        heat = flicker(boom)
        jit = 1 + 0.12 * math.sin(t * 29.0) + 0.08 * math.sin(t * 47.0 + 1)
        burst = 1 + 4.0 * math.exp(-max(0, t - T_SPARK - 0.15) * 6) * (t > T_SPARK)
        for l, e in zip(glow, (0.9, 0.7, 0.6)): l.data.energy = heat * e * jit * burst
        flash.data.energy += 0
        head.data.energy = 2600 if t < T_SPARK + 0.25 else 300  # the blast puts the floor lamp out
        sc.view_settings.exposure = shot.get("exposure", 0) + (0.5 * math.exp(-(t - T_SPARK - 0.15) * 7) if t > T_SPARK + 0.15 else 0.0)
    haze_all((0.006, 0.008, 0.013), 2200, skip=("spark",))
    return alive


# ---------------------------------------------------------------- under the sea
def fog_all(dist, skip=(), lift=1.0):
    for m in bpy.data.materials:
        if m.node_tree and not any(m.name.startswith(s) for s in ("speck", "sea-edge", "rov-lens", "surface", "oil", *skip)):
            D.fogged(m, dist, lift)


def moon(power=1.4, colour=(0.62, 0.76, 1.0), aim=(0.35, 0.8, -0.5), name=None):
    return R.lamp("SUN", (0, 0, 100), power, colour, aim=Vector((0, 0, 100)) + Vector(aim))


def floor_lights(power=1.0):
    z = D.FLOOR_Z
    R.lamp("AREA", (-9, -11, z + 16), 2600 * power, (0.75, 0.88, 1.0), 4.0, aim=(0, 0, z + 6))
    R.lamp("AREA", (12, -7, z + 7), 1500 * power, (1.0, 0.82, 0.6), 2.5, aim=(0, 0, z + 6))
    R.lamp("POINT", (-5, 9, z + 12), 2500 * power, (0.35, 0.6, 1.0), 0.5)


def mile(sc, lib, shot):
    """The long look down: the rig floating, a mile of riser through darkening water, the preventer on the sea floor."""
    w = D.Sea(); wave = D.surface()
    root, lamps = R.build()
    D.riser(); D.seabed(half=9000.0, far=30000.0, front=-3.0); D.bop(); floor_lights(1.5); D.strata()
    line = D.path("riser-line", [(0, -0.6, z) for z in np.linspace(R.DECK_LOW, D.BOP_TOP, 200)])
    swim = D.rov((8.5, -7, D.FLOOR_Z + 6), 0.6, 1500)
    specks = D.snow([((-60, -90, -1500), (60, 0, -10), 9000), ((-25, -60, D.FLOOR_Z), (25, 5, D.FLOOR_Z + 40), 2500), ((-22, -60, -1500), (60, 0, -10), 6000)], 0, 3, (0.02, 0.08))
    moon(2.0)
    for x in (-60, 60): R.lamp("AREA", (x, -70, D.FLOOR_Z + 60), 60000, (0.75, 0.88, 1.0), 30.0, aim=(0, 0, D.FLOOR_Z))  # so the landing place reads from a mile off
    fog_all(5200, skip=("bed", "pay", "casing", "cement", "hole"), lift=1.0)

    def alive(t, f):
        wave(t); specks(t); swim(t); w.at(sc.camera.location.z); line(sc.camera.location, 0.0017)
    return alive


def well(sc, lib, shot):
    """Below the sea floor: the cut ground, the casing narrowing, thirteen thousand feet to the oil."""
    w = D.Sea()
    D.riser(); D.seabed(front=-3.0); D.bop(); floor_lights(1.2); D.strata()
    line = D.path("well-line", [(0, -0.2, z) for z in np.linspace(D.FLOOR_Z, D.RESERVOIR_Z + 3, 400)])
    specks = D.snow([((-25, -40, D.FLOOR_Z), (25, 0, D.FLOOR_Z + 30), 1500)], 0, 5)
    moon(2.6, (1.0, 0.93, 0.82), (0.45, 0.85, -0.3))
    oil = [R.lamp("POINT", (x, -9, D.RESERVOIR_Z - 40), 9000, (1.0, 0.55, 0.12), 3.0) for x in (-22, 0, 22)]
    fog_all(2500, skip=("bed", "pay", "casing", "cement", "hole"))
    drops = points("bubbles", 900, R.emit("oil-bubble", (1.0, 0.55, 0.08), 1.4))
    g = np.random.default_rng(2)
    start = np.stack([g.uniform(-14, 14, 900), g.uniform(-3, -0.2, 900), g.uniform(0, 1, 900)], -1)
    size = (0.03 + 0.1 * g.random(900) ** 3).astype(np.float32)

    def alive(t, f):
        w.at(sc.camera.location.z); specks(t); line(sc.camera.location)
        u = (start[:, 2] + t * 0.16) % 1.0  # oil and gas working through the sand toward the hole
        pos = np.stack([start[:, 0] * (1 - u ** 1.5 * 0.93), start[:, 1], D.RESERVOIR_Z - 44 + 46 * u ** 2 + np.sin(u * 40 + start[:, 0]) * 0.5], -1)
        place(drops, pos, size * np.sin(np.pi * u).astype(np.float32))
        for i, l in enumerate(oil): l.data.energy = 9000 * (1 + 0.15 * math.sin(t * 5 + i * 2))
    return alive


def preventer(sc, lib, shot):
    """The five-storey machine on the sea floor, seen from the mud upward; a work robot gives its size."""
    w = D.Sea(); D.riser(); D.seabed(); D.bop()
    floor_lights(shot.get("light", 0.8))
    swim = D.rov((6.8, -5.2, D.FLOOR_Z + 8.5), 0.7, 2500, (0, 0, D.FLOOR_Z + 8))
    swim2 = D.rov((-9.5, 2.0, D.FLOOR_Z + 3.0), -0.9, 1800, (0, 0, D.FLOOR_Z + 3))
    specks = D.snow([((-16, -26, D.FLOOR_Z), (16, 6, D.FLOOR_Z + 24), 2600)], 0, 7)
    moon(0.35)
    fog_all(130, lift=0.7)

    def alive(t, f):
        w.at(sc.camera.location.z); specks(t); swim(t); swim2(t + 2)
    return alive


SCENES = {"burning": burning, "blowout": blowout, "mile": mile, "well": well, "preventer": preventer}


def setup(a, shot):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; r = sc.render; r.engine = "CYCLES"
    W_, H = map(int, a.size.split("x")); r.resolution_x, r.resolution_y, r.resolution_percentage = W_, H, 100; r.fps = FPS
    r.use_persistent_data = False  # the volumes are rebuilt every frame
    cy = sc.cycles; cy.device = "CPU"; cy.samples = a.samples; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.03; cy.use_denoising = True; cy.denoiser = "OPENIMAGEDENOISE"
    cy.max_bounces = 4; cy.diffuse_bounces = 2; cy.glossy_bounces = 2; cy.transmission_bounces = 2; cy.transparent_max_bounces = 16; cy.volume_bounces = 0; cy.volume_biased = True
    cy.volume_step_rate = shot.get("volumeStep", 1.0); cy.sample_clamp_indirect = 3; cy.caustics_reflective = cy.caustics_refractive = False
    sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"; sc.view_settings.exposure = shot.get("exposure", 0); r.image_settings.file_format = "PNG"
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam; cam.data.sensor_width = 36; cam.data.clip_start = 0.2; cam.data.clip_end = 120000
    return sc, r, cam


def aim(cam, shot, t):
    if shot.get("path") == "even":  # never past a key: a long fall must not overshoot the thing it lands on
        from scipy.interpolate import PchipInterpolator
        k_ = np.array(shot["camera"], float)
        x, y, z, tx, ty, tz, lens = PchipInterpolator(k_[:, 0], k_[:, 1:], axis=0)(min(max(t, k_[0, 0]), k_[-1, 0]))
    else:
        x, y, z, tx, ty, tz, lens = camera_at(shot["camera"], t)
    k = shot.get("shake", 0.0)
    if isinstance(k, list):  # [[second, metres]]: the blast is felt
        k = float(np.interp(t, *np.array(k, float).T))
    j = [(math.sin(t * 37 + i * 2.1) + math.sin(t * 61 + i * 4.3)) * 0.5 * k for i in range(3)]
    cam.location = (x + j[0] * 0.4, y, z + j[2] * 0.4); cam.rotation_euler = (Vector((tx + j[1], ty, tz + j[0])) - cam.location).to_track_quat("-Z", "Y").to_euler(); cam.data.lens = lens


def main():
    a = args(); s = json.load(open(a.spec)); shot = next(x for x in s["shots"] if x["id"] == a.shot)
    total = round(shot["seconds"] * FPS); f0, f1 = map(int, a.frames.split(":")) if a.frames else (0, total)
    os.makedirs(a.out, exist_ok=True)
    sc, r, cam = setup(a, shot)
    alive = SCENES[shot["scene"]](sc, a.dir, shot)
    if shot.get("blur"):
        r.use_motion_blur = True; r.motion_blur_shutter = shot["blur"]
        for f in range(f0 - 1, f1 + 2):
            aim(cam, shot, max(0, f) / FPS); cam.keyframe_insert("location", frame=f); cam.keyframe_insert("rotation_euler", frame=f); cam.data.keyframe_insert("lens", frame=f)
    for f in range(f0, f1, a.step):
        t = f / FPS
        if shot.get("blur"): sc.frame_set(f)
        else: aim(cam, shot, t)
        alive(t, f)
        r.filepath = f"{a.out}/{f:05d}.png"; bpy.ops.render.render(write_still=True)
        print(f"frame {f} done", flush=True)


if __name__ == "__main__":
    main()
