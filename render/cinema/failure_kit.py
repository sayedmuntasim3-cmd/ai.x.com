"""Shared pieces of the newer failure sequences (bridge member, column): materials, daylight and night skies, water,
dust, thrown bits and one render loop. Geometry goes through rig.Builder; cameras through camera_path."""
import argparse, json, math, sys, time
from pathlib import Path
import numpy as np
import bpy
from mathutils import Vector
HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / "three-d"), str(HERE)]
from build_scene import reset_scene, srgb
from camera_path import camera_at
from rig import Builder


def ease(a, b, t):
    u = min(1.0, max(0.0, (t - a) / (b - a)))
    return u * u * (3 - 2 * u)


def mat(name, colour, rough=.65, metal=0.0, glow=0.0, noise=0.0, scale=1.0, alpha=1.0):
    """One painted surface; `noise` mottles it (weather), `glow` is its own light."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n.get("Principled BSDF")
    c = (*srgb(colour), 1)
    b.inputs["Base Color"].default_value = c
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Alpha"].default_value = alpha
    if glow:
        b.inputs["Emission Color"].default_value = c
        b.inputs["Emission Strength"].default_value = glow
        m.cycles.emission_sampling = "NONE"      # the lamps light the scene; this is only what the eye sees
    if noise:
        pos = n.new("ShaderNodeNewGeometry").outputs["Position"]
        tex = n.new("ShaderNodeTexNoise"); tex.inputs["Scale"].default_value = scale; tex.inputs["Detail"].default_value = 5.0
        l.new(pos, tex.inputs["Vector"])
        ramp = n.new("ShaderNodeMapRange"); ramp.inputs["From Min"].default_value = .3; ramp.inputs["From Max"].default_value = .7
        ramp.inputs["To Min"].default_value = 1 - noise; ramp.inputs["To Max"].default_value = 1 + noise * .5
        l.new(tex.outputs["Fac"], ramp.inputs["Value"])
        mul = n.new("ShaderNodeVectorMath"); mul.operation = "SCALE"; mul.inputs[0].default_value = c[:3]
        l.new(ramp.outputs[0], mul.inputs["Scale"]); l.new(mul.outputs[0], b.inputs["Base Color"])
        bump = n.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = .25; bump.inputs["Distance"].default_value = .03
        l.new(tex.outputs["Fac"], bump.inputs["Height"]); l.new(bump.outputs[0], b.inputs["Normal"])
    return m


def box(b, m, centre, size):
    x, y, z = centre; dx, dy, dz = (s / 2 for s in size)
    b.box(m, (x - dx, y - dy, z - dz), (x + dx, y + dy, z + dz))


def beam(b, m, a, c, w, d=None):
    """A square-cut member from a to c (built-up steel reads as flat faces, not a pipe)."""
    a, c = Vector(a), Vector(c); v = c - a
    if v.length < 1e-4:
        return
    z = v.normalized()
    s = z.cross(Vector((0, 1, 0)) if abs(z.y) < .95 else Vector((1, 0, 0))).normalized()
    t = z.cross(s)
    s, t = s * (w / 2), t * ((d or w) / 2)
    q = [p + e for p in (a, c) for e in (-s - t, s - t, s + t, -s + t)]
    b.add(m, [tuple(p) for p in q], [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])


def empty(name, at=(0, 0, 0)):
    o = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(o); o.location = at
    return o


def pose(o, pivot, drop=0.0, shift=(0, 0, 0), rx=0.0, ry=0.0, rz=0.0):
    """Turns a piece built in world metres about `pivot`, then moves it down by `drop`."""
    from mathutils import Euler, Matrix
    p = Vector(pivot)
    R = Euler((rx, ry, rz)).to_matrix().to_4x4()
    o.matrix_world = Matrix.Translation(p + Vector(shift) - Vector((0, 0, drop))) @ R @ Matrix.Translation(-p)


def sun(at_dir, energy, colour, angle=.02):
    d = bpy.data.lights.new("sun", "SUN"); d.energy = energy; d.color = colour; d.angle = angle
    o = bpy.data.objects.new("sun", d); bpy.context.scene.collection.objects.link(o)
    o.rotation_euler = (-Vector(at_dir)).to_track_quat("-Z", "Y").to_euler()
    return o


def lamp(at, energy, colour=(1, .85, .6), radius=.3, kind="POINT", aim=None):
    d = bpy.data.lights.new("lamp", kind); d.energy = energy; d.color = colour
    if kind == "AREA":
        d.size = radius
    else:
        d.shadow_soft_size = radius
    o = bpy.data.objects.new("lamp", d); bpy.context.scene.collection.objects.link(o); o.location = at
    if aim is not None:
        o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    return o


def sky(horizon, zenith, strength=1.0, glow=None, glow_dir=(0, 1, .05), stars=False):
    """A gradient sky with an optional warm patch where the sun went down (or the moon stands)."""
    w = bpy.data.worlds.new("sky"); bpy.context.scene.world = w; w.use_nodes = True
    n, l = w.node_tree.nodes, w.node_tree.links
    bg = n.get("Background")
    v = n.new("ShaderNodeTexCoord").outputs["Generated"]
    sep = n.new("ShaderNodeSeparateXYZ"); l.new(v, sep.inputs[0])
    r = n.new("ShaderNodeMapRange"); r.inputs["From Max"].default_value = .22; r.interpolation_type = "SMOOTHSTEP"
    l.new(sep.outputs["Z"], r.inputs["Value"])
    mix = n.new("ShaderNodeMixRGB"); mix.inputs[1].default_value = (*horizon, 1); mix.inputs[2].default_value = (*zenith, 1)
    l.new(r.outputs[0], mix.inputs[0]); col = mix.outputs[0]
    # thin cloud bands, so the sky is not a flat wash
    stretch = n.new("ShaderNodeVectorMath"); stretch.operation = "MULTIPLY"; stretch.inputs[1].default_value = (1.4, 1.4, 9)
    l.new(v, stretch.inputs[0])
    cl = n.new("ShaderNodeTexNoise"); cl.inputs["Scale"].default_value = 1.6; cl.inputs["Detail"].default_value = 6; l.new(stretch.outputs[0], cl.inputs["Vector"])
    cr = n.new("ShaderNodeMapRange"); cr.inputs["From Min"].default_value = .5; cr.inputs["From Max"].default_value = .72; l.new(cl.outputs["Fac"], cr.inputs["Value"])
    dim = n.new("ShaderNodeMath"); dim.operation = "MULTIPLY"; dim.inputs[1].default_value = .5; l.new(cr.outputs[0], dim.inputs[0])
    cm = n.new("ShaderNodeMixRGB"); cm.inputs[2].default_value = (*[min(1.0, c * 1.5 + .02) for c in horizon], 1)
    l.new(dim.outputs[0], cm.inputs[0]); l.new(col, cm.inputs[1]); col = cm.outputs[0]
    if glow:
        d = n.new("ShaderNodeVectorMath"); d.operation = "DOT_PRODUCT"; d.inputs[1].default_value = Vector(glow_dir).normalized()
        l.new(v, d.inputs[0])
        p = n.new("ShaderNodeMath"); p.operation = "POWER"; p.use_clamp = True; p.inputs[1].default_value = 14
        l.new(d.outputs["Value"], p.inputs[0])
        g = n.new("ShaderNodeMixRGB"); g.blend_type = "ADD"; g.inputs[2].default_value = (*glow, 1)
        l.new(p.outputs[0], g.inputs[0]); l.new(col, g.inputs[1]); col = g.outputs[0]
    if stars:
        vo = n.new("ShaderNodeTexVoronoi"); vo.inputs["Scale"].default_value = 240; l.new(v, vo.inputs["Vector"])
        s = n.new("ShaderNodeMapRange"); s.inputs["From Min"].default_value = .06; s.inputs["From Max"].default_value = 0; s.inputs["To Max"].default_value = .5
        l.new(vo.outputs["Distance"], s.inputs["Value"])
        a = n.new("ShaderNodeVectorMath"); a.operation = "ADD"; l.new(col, a.inputs[0]); l.new(s.outputs[0], a.inputs[1]); col = a.outputs[0]
    l.new(col, bg.inputs["Color"]); bg.inputs["Strength"].default_value = strength


def water(z=0.0, deep=(.008, .02, .026), size=6000, choppy=.35, rough=.07):
    """Water to the horizon; the returned call moves its ripples with the clock."""
    m = bpy.data.materials.new("water"); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*deep, 1); b.inputs["Roughness"].default_value = rough; b.inputs["IOR"].default_value = 1.333
    pos = n.new("ShaderNodeNewGeometry").outputs["Position"]
    mp = n.new("ShaderNodeMapping"); l.new(pos, mp.inputs["Vector"])
    big = n.new("ShaderNodeTexNoise"); big.inputs["Scale"].default_value = .12; big.inputs["Detail"].default_value = 2; l.new(mp.outputs[0], big.inputs["Vector"])
    small = n.new("ShaderNodeTexNoise"); small.inputs["Scale"].default_value = .7; small.inputs["Detail"].default_value = 2; l.new(mp.outputs[0], small.inputs["Vector"])
    add = n.new("ShaderNodeMath"); add.operation = "MULTIPLY_ADD"; add.inputs[1].default_value = .25
    l.new(small.outputs["Fac"], add.inputs[0]); l.new(big.outputs["Fac"], add.inputs[2])
    bump = n.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = choppy; bump.inputs["Distance"].default_value = 1.6
    l.new(add.outputs[0], bump.inputs["Height"]); l.new(bump.outputs[0], b.inputs["Normal"])
    me = bpy.data.meshes.new("water")
    me.from_pydata([(-size, -size, z), (size, -size, z), (size, size, z), (-size, size, z)], [], [(0, 1, 2, 3)]); me.materials.append(m)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new("water", me))
    return lambda t: mp.inputs["Location"].default_value.__setitem__(slice(0, 3), (t * .9, t * .5, t * .06))


def puff_mat(name, colour, density):
    """Dust or spray as real volume, thick in the middle and torn at the edge."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links; n.clear()
    out = n.new("ShaderNodeOutputMaterial"); v = n.new("ShaderNodeVolumePrincipled")
    v.inputs["Color"].default_value = (*colour, 1); v.inputs["Anisotropy"].default_value = .2
    tc = n.new("ShaderNodeTexCoord").outputs["Object"]
    d = n.new("ShaderNodeVectorMath"); d.operation = "LENGTH"; l.new(tc, d.inputs[0])
    tex = n.new("ShaderNodeTexNoise"); tex.inputs["Scale"].default_value = 2.6; tex.inputs["Detail"].default_value = 4; l.new(tc, tex.inputs["Vector"])
    s = n.new("ShaderNodeMath"); s.operation = "MULTIPLY_ADD"; s.inputs[1].default_value = 1.5; s.inputs[2].default_value = -.75; l.new(tex.outputs["Fac"], s.inputs[0])
    r = n.new("ShaderNodeMath"); r.operation = "ADD"; l.new(d.outputs["Value"], r.inputs[0]); l.new(s.outputs[0], r.inputs[1])
    f = n.new("ShaderNodeMapRange"); f.clamp = True; f.inputs["From Min"].default_value = 1.0; f.inputs["From Max"].default_value = .45
    f.inputs["To Max"].default_value = density; l.new(r.outputs[0], f.inputs["Value"])
    l.new(f.outputs[0], v.inputs["Density"]); l.new(v.outputs[0], out.inputs["Volume"])
    return m


def puffs(n, m, seed):
    """n soft clouds, hidden until placed: place(i, at, radius-xyz)."""
    import bmesh
    me = bpy.data.meshes.new("puff"); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.25); bm.to_mesh(me); bm.free()
    me.materials.append(m)
    obs = []
    g = np.random.default_rng(seed)
    for i in range(n):
        o = bpy.data.objects.new("puff", me); bpy.context.scene.collection.objects.link(o); o.hide_render = True
        o.rotation_euler = tuple(g.uniform(0, 6.28, 3)); obs.append(o)
    return obs


class Bits:
    """Thrown pieces (concrete, spray, rivets) on their own arcs, a pure function of the clock."""
    def __init__(self, m, n, seed, at, spread, speed, size, start=0.0, over=1.0, floor=-1e9, g=9.81):
        r = np.random.default_rng(seed)
        self.p0 = np.array(at, float) + r.uniform(-1, 1, (n, 3)) * np.array(spread, float)
        self.v = r.uniform(-1, 1, (n, 3)) * np.array(speed, float)
        self.born = start + r.uniform(0, over, n)
        self.floor, self.g = floor, g
        self.obs = []
        for i in range(n):
            s = size[0] + (size[1] - size[0]) * r.random() ** 2
            v = [(x + r.uniform(-.3, .3), y + r.uniform(-.3, .3), z + r.uniform(-.3, .3)) for x in (-.5, .5) for y in (-.5, .5) for z in (-.5, .5)]
            me = bpy.data.meshes.new("bit")
            me.from_pydata([tuple(c * s for c in q) for q in v], [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
            me.materials.append(m)
            o = bpy.data.objects.new("bit", me); bpy.context.scene.collection.objects.link(o); self.obs.append(o)
            o.rotation_euler = tuple(r.uniform(0, 6.28, 3))

    def at(self, t, show=True):
        for i, o in enumerate(self.obs):
            a = t - self.born[i]
            p = self.p0[i] + self.v[i] * max(a, 0) + np.array((0, 0, -.5 * self.g * max(a, 0) ** 2))
            o.hide_render = not show or a < 0 or p[2] < self.floor - 3
            if p[2] < self.floor:
                p[2] = self.floor
            o.location = p
            o.rotation_euler.x = self.born[i] * 7 + max(a, 0) * 2.3


def run(spec_check, build):
    """The one render loop. build(spec) -> (cameras, update): cameras[shot] = camera_path keys on the shot's own clock
    (second, x, y, z, target x, y, z, lens); update(t, shot) poses the scene at sequence second t."""
    p = argparse.ArgumentParser()
    p.add_argument("--spec", required=True); p.add_argument("--out", required=True)
    p.add_argument("--size", default="1920x1080"); p.add_argument("--fps", type=int, default=30)
    p.add_argument("--samples", type=int, default=12); p.add_argument("--threads", type=int, default=0)
    p.add_argument("--frames"); p.add_argument("--stills", action="store_true")
    p.add_argument("--still-shot", type=int, action="append"); p.add_argument("--times", help="sequence seconds to draw as previews")
    o = p.parse_args(sys.argv[sys.argv.index("--") + 1:])
    spec = json.loads(Path(o.spec).read_text()); spec_check(spec)
    w, h = map(int, o.size.split("x")); out = Path(o.out); out.mkdir(parents=True, exist_ok=True)
    sc = reset_scene(dict(samples=o.samples, width=w, height=h, fps=o.fps))
    sc.cycles.max_bounces = 2; sc.cycles.diffuse_bounces = 1; sc.cycles.glossy_bounces = 2; sc.cycles.transmission_bounces = 2
    sc.cycles.use_denoising = True; sc.cycles.denoiser = "OPENIMAGEDENOISE"; sc.cycles.seed = 5; sc.cycles.use_animated_seed = False
    sc.cycles.volume_step_rate = 6.0; sc.cycles.volume_max_steps = 48; sc.cycles.volume_bounces = 0; sc.cycles.sample_clamp_indirect = 3.0
    sc.render.use_persistent_data = True
    # Flat sky, water and dark stop early; edges and steel get the full count. The fixed seed keeps grain still.
    sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = .04; sc.cycles.adaptive_min_samples = 4
    if o.threads:
        sc.render.threads_mode = "FIXED"; sc.render.threads = o.threads
    sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"
    sc.render.image_settings.file_format = "JPEG"; sc.render.image_settings.quality = 92
    cameras, update = build(spec)
    bpy.ops.object.camera_add(); cam = bpy.context.object; sc.camera = cam
    cam.data.clip_start = .05; cam.data.clip_end = 30000
    secs = [s["seconds"] for s in spec["shots"]]
    starts = [sum(secs[:i]) for i in range(len(secs))]
    total = sum(secs)
    if o.times:
        jobs = [(float(x), f"t{float(x):05.2f}.jpg") for x in o.times.split(",")]
    elif o.stills:
        want = o.still_shot or range(1, len(secs) + 1)
        jobs = [(starts[i - 1] + secs[i - 1] * .6, f"{i:02d}-{spec['shots'][i - 1]['id']}.jpg") for i in want]
    else:
        a, b = map(int, o.frames.split(":")) if o.frames else (0, round(total * o.fps))
        jobs = [(f / o.fps, f"{f:05d}.jpg") for f in range(a, b)]
    began = time.monotonic()
    for t, name in jobs:
        shot = max(i for i, s in enumerate(starts) if s <= t + 1e-6)
        update(t, shot)
        k = camera_at(cameras[shot], t - starts[shot])
        cam.location = k[:3]
        cam.rotation_euler = (Vector(k[3:6]) - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = k[6]
        sc.render.filepath = str(out / name)
        bpy.ops.render.render(write_still=True)
        print("FAILURE_FRAME", name, round(time.monotonic() - began, 1), flush=True)
    print("FAILURE_RECEIPT", json.dumps({"frames": len(jobs), "renderSeconds": round(time.monotonic() - began, 1), "size": [w, h], "fps": o.fps, "schematic": True}), flush=True)
