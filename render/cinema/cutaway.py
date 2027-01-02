"""Cutaways that explain how a thing works (JOB 04): one clean 3D model each, seen cut open, stored once.

One family: real materials and light, a soft dark studio, ONE accent colour for the force, names only where the eye
needs them, a slow camera that goes in to the part. Every shot is quiet for EVENT seconds, then the change starts
(render/cutaway-clips.mjs lines that moment up with the spoken word). Names and measures come from the spec
(render/cinema/failures/cut-<name>.json); these are schematics of how a KIND of structure works, never one real one.

  python cutaway.py -- --spec failures/cut-earth-dam.json --out frames --size 1920x1080 --fps 30 --samples 12 --frames 0:180
  --frames stills    one picture of each shot, late in it (NN-<shot>.jpg)
"""
import argparse, json, math, sys, time
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "three-d")); sys.path.insert(0, str(HERE))
from build_scene import assign, box_mesh, cylinder_mesh, link, material, mesh_object, orient_between, reset_scene, srgb
from camera_path import camera_at
from failure_place import noise_material

ACCENT = "#FF7A14"
DRAWN = .75
EVENT = 1.5


def ease(a, b, t):
    """0 before a, 1 after b, smooth between."""
    s = min(1.0, max(0.0, (t - a) / (b - a)))
    return s * s * (3 - 2 * s)


def along(points, s):
    """The point and the direction at share s of a polyline."""
    p = [Vector(q) for q in points]
    lengths = [(b - a).length for a, b in zip(p, p[1:])]
    at = s * sum(lengths)
    for a, b, n in zip(p, p[1:], lengths):
        if at <= n or b is p[-1]:
            return a.lerp(b, min(1.0, at / max(n, 1e-6))), (b - a).normalized()
        at -= n


class Kit:
    """What every model is built from. Objects made inside `only(...)` show only in those shots."""
    def __init__(self):
        self.shots = None
        self.owned = {}
        self.mat = self.materials()

    def materials(self):
        m = {
            "earth": noise_material("fill", ["#65503A", "#876F54", "#A28A68"], 1.5, .94, .16),
            "core": noise_material("clay core", ["#4E2F26", "#6E4638", "#855848"], 1.4, .85, .05),
            "sand": noise_material("filter sand", ["#A88F62", "#CBB585", "#E0CD9F"], 5.0, .9, .1),
            "soil": noise_material("topsoil", ["#3F3528", "#574A37", "#6C5D45"], 1.6, .95, .15),
            "rock": noise_material("bedrock", ["#34383D", "#4C5258", "#646A70"], .55, .85, .25, True),
            "rock2": noise_material("deep rock", ["#3D342E", "#554940", "#6A5C50"], .5, .85, .22, True),
            "shale": noise_material("shale", ["#2C3033", "#3B4145", "#4A5054"], 1.1, .8, .15, True),
            "concrete": noise_material("concrete", ["#85877F", "#A9AAA1", "#BFBEB3"], 1.7, .82, .035),
            "steel": material("steel", "#7F8A93", metallic=.75, rough=.38),
            "paint": material("painted steel", "#5C6F7D", metallic=.35, rough=.45),
            "cable": material("cable", "#A7B0B7", metallic=.8, rough=.3),
            "dark": material("dark steel", "#2B3137", metallic=.5, rough=.5),
            "road": noise_material("asphalt", ["#2A2C2F", "#393B3E"], 6.0, .9, .03),
            "cement": noise_material("cement", ["#9A9891", "#B8B6AD"], 4.0, .9, .05),
            "mud": noise_material("drilling mud", ["#5A4023", "#7A5930"], 3.0, .35, .03),
            "oil": noise_material("oil sand", ["#17130F", "#2E241A", "#49371F"], 2.6, .6, .15),
            "hull": material("hull paint", "#8E3B2E", rough=.5),
            "white": material("white paint", "#C9CDD0", rough=.5),
            "glass": self.clear("glass", "#6F93A6", .18, .12),
            "water": self.clear("water", "#1F6687", .62, .06),
            "sea": self.clear("sea water", "#15506E", .30, .08),
            "force": material("the force", ACCENT, rough=.4, emit=.85),
        }
        return m

    @staticmethod
    def clear(name, colour, alpha, rough):
        m = material(name, colour, rough=rough)
        m.node_tree.nodes.get("Principled BSDF").inputs["Alpha"].default_value = alpha
        return m

    # ---------------------------------------------------------------- what shows when
    def only(self, *shots):
        kit = self

        class Only:
            def __enter__(self): kit.shots = shots
            def __exit__(self, *_): kit.shots = None
        return Only()

    def keep(self, ob):
        if self.shots: self.owned[ob] = self.shots
        return ob

    # ---------------------------------------------------------------- solids
    def mesh(self, name, v, f, mat, smooth=False):
        ob = assign(mesh_object(name, v, f), self.mat[mat])
        if smooth:
            for p in ob.data.polygons: p.use_smooth = True
        return self.keep(ob)

    def box(self, x, y, z, mat, bevel=0.0, name="box"):
        """Given as ranges: (x0, x1), (y0, y1), (z0, z1)."""
        v, f = box_mesh((x[1] - x[0], y[1] - y[0], z[1] - z[0]))
        ob = self.mesh(name, v, f, mat)
        ob.location = ((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2)
        if bevel:
            b = ob.modifiers.new("edge", "BEVEL"); b.width = bevel; b.segments = 2
        return ob

    def prism(self, profile, y, mat, name="prism"):
        """A section (x, z), carried from y[0] to y[1]."""
        n = len(profile)
        v = [(px, yy, pz) for yy in y for px, pz in profile]
        f = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        return self.mesh(name, v, f, mat)

    def rod(self, a, b, r, mat, seg=16, name="rod"):
        v, f = cylinder_mesh(r, (Vector(b) - Vector(a)).length, seg)
        ob = self.mesh(name, v, f, mat)
        return orient_between(ob, a, b)

    def beam(self, a, b, w, mat, name="beam"):
        v, f = box_mesh((w, w, (Vector(b) - Vector(a)).length))
        ob = self.mesh(name, v, f, mat)
        return orient_between(ob, a, b)

    def lumps(self, n, mat, r, name="lumps"):
        v, f = box_mesh((2 * r, 1.6 * r, 1.4 * r))
        return [self.mesh(name, v, f, mat) for _ in range(n)]

    # ---------------------------------------------------------------- the force
    def line(self, points, r=.12, mat="force", name="line"):
        """A line that can be drawn: line.data.bevel_factor_end = share."""
        c = bpy.data.curves.new(name, "CURVE"); c.dimensions = "3D"; c.bevel_depth = r; c.bevel_resolution = 3; c.use_fill_caps = True
        s = c.splines.new("POLY"); s.points.add(len(points) - 1)
        for p, q in zip(s.points, points): p.co = (*q, 1)
        c.bevel_factor_mapping_end = "SPLINE"
        ob = link(bpy.data.objects.new(name, c)); ob.data.materials.append(self.mat[mat])
        return self.keep(ob)

    def arrow(self, a, b, r=.28, mat="force", name="arrow"):
        """From a to its head at b. Returns grow(share): 0 hides it, 1 is its full length."""
        a, b = Vector(a), Vector(b)
        d = b - a; n = d.length
        head = min(n * .45, r * 4.2)

        def build(length):
            seg, v, f = 20, [], []
            shaft = max(length - head, .001)
            for z, rad in ((0, r), (shaft, r), (shaft, r * 2.3), (length, 0.012)):
                v += [(rad * math.cos(2 * math.pi * i / seg), rad * math.sin(2 * math.pi * i / seg), z) for i in range(seg)]
            for k in range(3):
                f += [(k * seg + i, k * seg + (i + 1) % seg, (k + 1) * seg + (i + 1) % seg, (k + 1) * seg + i) for i in range(seg)]
            f.append(tuple(range(seg - 1, -1, -1)))
            return v, f
        v, f = build(n)
        ob = self.mesh(name, v, f, mat)
        ob.location = a; ob.rotation_mode = "QUATERNION"; ob.rotation_quaternion = d.to_track_quat("Z", "Y")

        def grow(s):
            nv, _ = build(max(head, n * s))
            for vert, co in zip(ob.data.vertices, nv): vert.co = co
            ob.data.update()
            ob.scale = (1, 1, 1) if s > .02 else (0, 0, 0)
        grow.ob = ob
        return grow

    def flow(self, points, n=10, r=.22, mat="force", speed=.22, name="flow"):
        """Small arrowheads that travel a path. Returns run(t, share): how much of the path they have reached."""
        seg = 12
        v = [(r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), -r) for i in range(seg)] + [(0, 0, r * 1.7)]
        f = [(i, (i + 1) % seg, seg) for i in range(seg)] + [tuple(range(seg - 1, -1, -1))]
        obs = [self.mesh(name, v, f, mat) for _ in range(n)]
        for o in obs: o.rotation_mode = "QUATERNION"

        def run(t, share=1.0):
            for i, o in enumerate(obs):
                s = (i / n + t * speed) % 1.0
                p, d = along(points, s)
                o.location = p; o.rotation_quaternion = d.to_track_quat("Z", "Y")
                k = 1.0 if s <= share and share > 0 else 0.0
                o.scale = (k, k, k)
        return run


def studio(size, fps, samples):
    sc = reset_scene(dict(samples=samples, width=size[0], height=size[1], fps=fps))
    w = bpy.data.worlds.new("soft dark"); sc.world = w; w.use_nodes = True
    n, l = w.node_tree.nodes, w.node_tree.links
    bg = n.get("Background")
    geo = n.new("ShaderNodeTexCoord"); sep = n.new("ShaderNodeSeparateXYZ"); l.new(geo.outputs["Generated"], sep.inputs[0])
    rng = n.new("ShaderNodeMapRange"); rng.inputs["From Min"].default_value = -.5; rng.inputs["From Max"].default_value = .55
    l.new(sep.outputs["Z"], rng.inputs["Value"])
    ramp = n.new("ShaderNodeValToRGB"); cr = ramp.color_ramp
    cr.elements[0].position = 0; cr.elements[0].color = (*srgb("#0B0F14"), 1)
    cr.elements[1].position = 1; cr.elements[1].color = (*srgb("#0E141C"), 1)
    cr.elements.new(.5).color = (*srgb("#2A3745"), 1)
    l.new(rng.outputs["Result"], ramp.inputs[0]); l.new(ramp.outputs[0], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = .75
    for name, aim, energy, colour, angle in (("key", (.35, .6, -.72), 3.3, (1, .93, .84), 25), ("fill", (-.7, .45, -.35), 1.1, (.72, .84, 1), 45), ("rim", (.1, -.5, -.55), 1.4, (.8, .9, 1), 20)):
        d = bpy.data.lights.new(name, "SUN"); d.energy = energy; d.color = colour; d.angle = math.radians(angle)
        o = link(bpy.data.objects.new(name, d)); o.rotation_euler = Vector(aim).to_track_quat("-Z", "Y").to_euler()
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    sc.view_settings.exposure = .15
    sc.cycles.max_bounces = 2
    sc.cycles.diffuse_bounces = 1
    sc.cycles.adaptive_threshold = .07
    sc.render.image_settings.file_format = "JPEG"
    sc.render.image_settings.quality = 95
    return sc


FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf"


def names(file, sc, cam, labels, t):
    """The part names, drawn on the finished picture: a dot on the part, a thin leader, the word."""
    on = [(text, p, off, ease(at, at + .5, t), force) for text, p, off, at, force in labels]
    if not any(a > 0 for *_, a, _f in on): return
    im = Image.open(file).convert("RGBA")
    W, H = im.size
    layer = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    try: font = ImageFont.truetype(FONT % "-Bold", round(H * .030))
    except OSError: font = ImageFont.load_default()
    for text, p, off, a, force in on:
        co = world_to_camera_view(sc, cam, Vector(p))
        if a <= 0 or not (0 < co.x < 1 and 0 < co.y < 1 and co.z > 0): continue
        x, y = co.x * W, (1 - co.y) * H
        tx, ty = x + off[0] * W, y + off[1] * H
        box = d.textbbox((0, 0), text, font=font)
        tw, th = box[2] - box[0], box[3] - box[1]
        tx = min(max(tx, tw / 2 + W * .03), W * .97 - tw / 2)
        ty = min(max(ty, H * .15), H * .84)
        A = int(255 * a)
        colour = (255, 122, 20, A) if force else (232, 236, 240, A)
        pad = H * .010
        d.line((x, y, tx, ty), fill=colour, width=max(2, round(H * .002)))
        r = H * .005
        d.ellipse((x - r, y - r, x + r, y + r), fill=colour)
        d.rounded_rectangle((tx - tw / 2 - pad, ty - th / 2 - pad, tx + tw / 2 + pad, ty + th / 2 + pad), radius=pad, fill=(10, 14, 20, int(215 * a)))
        d.text((tx - tw / 2 - box[0], ty - th / 2 - box[1]), text, font=font, fill=colour)
    Image.alpha_composite(im, layer).convert("RGB").save(file, quality=93)


def models():
    import cutaway_dams, cutaway_spans, cutaway_deep
    return {**cutaway_dams.MODELS, **cutaway_spans.MODELS, **cutaway_deep.MODELS}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--spec", required=True); p.add_argument("--out", required=True)
    p.add_argument("--size", default="960x540"); p.add_argument("--fps", type=int, default=30); p.add_argument("--samples", type=int, default=12)
    p.add_argument("--frames")
    o = p.parse_args(sys.argv[sys.argv.index("--") + 1:])
    spec = json.loads(Path(o.spec).read_text())
    size = tuple(map(int, o.size.split("x")))
    out = Path(o.out); out.mkdir(parents=True, exist_ok=True)
    # Drawn a little small and brought up: the same look at half the machine time. The names are drawn at full size.
    sc = studio((round(size[0] * DRAWN), round(size[1] * DRAWN)), o.fps, min(o.samples, 8))
    kit = Kit()
    shots = models()[spec["model"]](kit, spec)
    bpy.ops.object.camera_add(); cam = bpy.context.object; sc.camera = cam; cam.data.clip_end = 600
    # Every frame of the sequence belongs to one shot: (shot, seconds into it).
    clock = [(s, k / o.fps) for s in spec["shots"] for k in range(round(s["seconds"] * o.fps))]
    if o.frames == "stills" or not o.frames:
        todo, start = [], 0
        for n, s in enumerate(spec["shots"], 1):
            length = round(s["seconds"] * o.fps)
            todo.append((start + int(length * .8), f"{n:02d}-{s['id']}.jpg"))
            start += length
    else:
        a, b = map(int, o.frames.split(":"))
        todo = [(f, f"{f:05d}.jpg") for f in range(a, min(b, len(clock)))]
    began = time.monotonic()
    for f, name in todo:
        s, t = clock[f]
        shot = shots[s["id"]]
        for ob, mine in kit.owned.items(): ob.hide_render = s["id"] not in mine
        if "anim" in shot: shot["anim"](t)
        (p0, a0, l0), (p1, a1, l1) = shot["cam"]
        k = camera_at([(0, *p0, *a0, l0), (s["seconds"], *p1, *a1, l1)], t)
        cam.location = k[:3]
        cam.rotation_euler = (Vector(k[3:6]) - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = k[6]
        bpy.context.view_layer.update()
        sc.render.filepath = str(out / name)
        bpy.ops.render.render(write_still=True)
        Image.open(out / name).resize(size, Image.LANCZOS).save(out / name, quality=95)
        names(out / name, sc, cam, [(spec["names"][key], at, off, on, force) for key, at, off, on, force in shot.get("labels", ())], t)
        print("FAILURE_FRAME", f, round(time.monotonic() - began, 2), flush=True)
    print("FAILURE_RECEIPT", json.dumps({"frames": len(todo), "renderSeconds": round(time.monotonic() - began, 2), "size": size, "fps": o.fps, "schematic": True}), flush=True)


if __name__ == "__main__":
    # The models import this file by its name: one module, not two.
    sys.modules["cutaway"] = sys.modules[__name__]
    main()
