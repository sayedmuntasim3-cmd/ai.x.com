"""Cinema 3D, indoors: rooms no archive has a picture of. Every disaster film tells of a hearing, a report, the claims, the
drawings and the law that followed; these are filmed once and serve every film. Props: Poly Haven (CC0), the rest is built here.

  python rooms.py <rooms.json> <props-dir> <shot-id> <out-dir> [--frames a:b] [--step n] [--size 1920x1080] [--samples 48]
"""
import json, math, os, sys
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scene import FPS, Nodes, args, camera_at

RNG = np.random.default_rng(7)


# ---------------------------------------------------------------- what stands in a room
class Props:
    """Scanned things, loaded once and set down as often as a room needs them."""
    def __init__(self, where):
        self.where, self.got = where, {}

    def load(self, name):
        if name not in self.got:
            before = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=f"{self.where}/{name}/{name}.gltf")
            new = [o for o in bpy.data.objects if o not in before]
            for o in new:
                for c in o.users_collection: c.objects.unlink(o)
            self.got[name] = [(o, o.matrix_world.copy()) for o in new if o.type == "MESH"]
            for m in {s.material for o in new if o.type == "MESH" for s in o.material_slots if s.material and "glass" in s.material.name.lower() or s.material and "lens" in s.material.name.lower()}: clear(m)
        return self.got[name]

    def flat(self, name, part, at, turn=0.0):
        """A pen or pencil lying on the desk: its long axis on the table, whichever way the scan stands."""
        for o, w in self.load(name):
            if not o.name.split(".")[0].endswith(part): continue
            v = np.array([w @ q.co for q in o.data.vertices]); mid = v.mean(0); ax = np.linalg.svd(v - mid, full_matrices=False)[2]
            if np.linalg.det(ax) < 0: ax[2] *= -1
            low = ((v - mid) @ ax.T)[:, 2].min()
            c = o.copy(); bpy.context.scene.collection.objects.link(c); R = Matrix([list(r) for r in ax]).to_4x4()
            c.matrix_world = Matrix.LocRotScale(Vector(at) - Vector((0, 0, low)), Euler((0, 0, math.radians(turn))), None) @ R @ Matrix.Translation(-Vector(mid)) @ w

    def put(self, name, at, turn=0.0, size=1.0, part=None, lay=(0, 0), centre=False):
        """part: only the pieces whose name ends so. centre: the piece's own middle stands on the spot."""
        m = Matrix.LocRotScale(Vector(at), Euler((lay[0], lay[1], math.radians(turn))), Vector((size,) * 3))
        out = []
        for o, w in self.load(name):
            if part and not o.name.split(".")[0].endswith(part): continue
            c = o.copy(); bpy.context.scene.collection.objects.link(c)
            if centre:
                b = [w @ Vector(v) for v in o.bound_box]; mid = sum(b, Vector()) / 8; mid.z = min(v.z for v in b)
                w = Matrix.Translation(-mid) @ w
            c.matrix_world = m @ w; out.append(c)
        return out


def clear(mat):
    """Glass a desk lamp can shine through: this room is lit without caustics, which would leave real glass black."""
    k = Nodes(mat.node_tree); g = k.n("ShaderNodeFresnel", i={"IOR": 1.45})
    k.n("ShaderNodeOutputMaterial", i={"Surface": k.n("ShaderNodeMixShader", i={0: g, 1: k.n("ShaderNodeBsdfTransparent", i={"Color": (.93, .95, .95, 1)}), 2: k.n("ShaderNodeBsdfGlossy", i={"Roughness": .02})})})


def plain(name, colour, rough=0.6, metal=0.0, bump=0.0, scale=30.0, grain=None, coat=0.0):
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    k = Nodes(mat.node_tree); P = k.n("ShaderNodeTexCoord").outputs["Object"]
    col = (*colour, 1)
    if grain:  # wood: long streaks along x
        col = k.mix(k.step(k.noise(k.vec("MULTIPLY", P, (1.2, 14, 14)), 3.0, 8, 0.65), 0.3, 0.7), col, (*grain, 1))
    i = {"Base Color": col, "Roughness": rough, "Metallic": metal, "Coat Weight": coat, "Coat Roughness": 0.15}
    b = k.n("ShaderNodeBsdfPrincipled", i=i)
    if bump: k.link(k.n("ShaderNodeBump", i={"Strength": bump, "Distance": 0.01, "Height": k.noise(P, scale, 6)}).outputs[0], b.inputs["Normal"])
    k.n("ShaderNodeOutputMaterial", i={"Surface": b})
    return mat


def image_mat(name, path, rough=0.75):
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    k = Nodes(mat.node_tree)
    t = k.n("ShaderNodeTexImage"); t.image = bpy.data.images.load(path)
    P = k.n("ShaderNodeTexCoord").outputs["Object"]
    b = k.n("ShaderNodeBsdfPrincipled", i={"Base Color": t, "Roughness": rough, "Specular IOR Level": 0.25,
            "Normal": k.n("ShaderNodeBump", i={"Strength": 0.12, "Distance": 0.002, "Height": k.noise(P, 60, 5)}).outputs[0]})
    k.n("ShaderNodeOutputMaterial", i={"Surface": b})
    return mat


def glow(name, colour, strength):
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    k = Nodes(mat.node_tree); k.n("ShaderNodeOutputMaterial", i={"Surface": k.n("ShaderNodeEmission", i={"Color": (*colour, 1), "Strength": strength})})
    return mat


def box(name, lo, hi, mat, round_=0.0, turn=0.0):
    """Built by hand: Blender's own operator slows down with every thing already in the room."""
    c = [(a + b) / 2 for a, b in zip(lo, hi)]; h = [(b - a) / 2 for a, b in zip(lo, hi)]
    me = bpy.data.meshes.new(name)
    me.from_pydata([(x * h[0], y * h[1], z * h[2]) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
    me.materials.append(mat); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    o.location = c; o.rotation_euler = (0, 0, math.radians(turn))
    if round_: m = o.modifiers.new("edge", "BEVEL"); m.width = round_; m.segments = 3
    return o


def sheet(name, w, h, mat, at, turn=0.0, curl=0.0, wave=0.0, roll=None, thick=0.0):
    """Paper: a fine grid with its picture on it. curl lifts the corners; roll = (radius, metres rolled up at each end)."""
    n, m = 60, 60
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m)); x, y = (u - .5) * w, (v - .5) * h
    z = curl * (np.abs(u - .5) * 2) ** 5 * (np.abs(v - .5) * 2) ** 3 + wave * np.sin(u * 5 + 1.0) * np.cos(v * 4) * .5
    if roll:
        r, s = roll
        for sign in (-1, 1):
            d = sign * x - (w / 2 - s); on = d > 0; a = np.where(on, d / r, 0); rr = r * (1 - 0.02 * a)
            x = np.where(on, sign * (w / 2 - s + rr * np.sin(a)), x); z = np.where(on, rr * (1 - np.cos(a)) + 0.001, z)
    me = bpy.data.meshes.new(name); idx = np.arange(n * m).reshape(m, n)
    f = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4)
    me.from_pydata(np.stack([x, y, z], -1).reshape(-1, 3).tolist(), [], f.tolist())
    uv = me.uv_layers.new(name="uv"); uv.data.foreach_set("uv", np.stack([u, v], -1).reshape(-1, 2)[f.ravel()].astype(np.float32).ravel())
    me.polygons.foreach_set("use_smooth", [True] * len(f)); me.materials.append(mat)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    o.location = at; o.rotation_euler = (0, 0, math.radians(turn))
    if thick: s = o.modifiers.new("thick", "SOLIDIFY"); s.thickness = thick
    return o


def pile(count, w, h, at, mat, spread=0.004, turn=0.0, each=0.0011):
    """A stack of loose pages, none quite square on the one below."""
    x, y, z = at
    for i in range(count):
        t = turn + RNG.normal(0, 0.9)
        box("page", (x - w / 2 + RNG.normal(0, spread), y - h / 2 + RNG.normal(0, spread), z), (x + w / 2, y + h / 2, z + each), mat, turn=t); z += each * 1.06
    return z


def lamp(kind, at, aim, power, colour, size=0.3, spread=None, blend=0.6):
    d = bpy.data.lights.new("lamp", kind); d.energy = power; d.color = colour
    if kind == "AREA":
        d.shape = "RECTANGLE"; d.size, d.size_y = (size if isinstance(size, (list, tuple)) else (size, size))
        if spread: d.spread = math.radians(spread)
    elif kind == "SPOT": d.spot_size = math.radians(spread or 60); d.spot_blend = blend; d.shadow_soft_size = size
    else: d.shadow_soft_size = size
    o = bpy.data.objects.new("lamp", d); bpy.context.scene.collection.objects.link(o)
    o.location = at; o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    return o


def dust(n, lo, hi, size=0.0009, strength=1.2):
    """Specks that hang in the light and drift."""
    mat = glow("dust", (1.0, 0.86, 0.66), strength); out = []
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=size); a = bpy.context.object; a.data.materials.append(mat); a.location = (0, 0, -50)
    for _ in range(n):
        o = a.copy(); bpy.context.scene.collection.objects.link(o); p = RNG.uniform(lo, hi); o.scale = (RNG.uniform(.4, 1.3),) * 3
        out.append((o, p, RNG.uniform(-1, 1, 3) * (0.012, 0.012, 0.007), RNG.uniform(0, 6.28)))
    def at(t):
        for o, p, v, f in out: o.location = p + v * t + np.array([math.sin(t * .7 + f), math.cos(t * .5 + f), math.sin(t * .4 + f)]) * 0.004
    return at


# ---------------------------------------------------------------- what is printed
def font(size, bold=False, kind="Serif"):
    from PIL import ImageFont
    for d in ("/usr/share/fonts/truetype/liberation", "/usr/share/fonts/truetype/dejavu"):
        for f in (f"Liberation{kind}-{'Bold' if bold else 'Regular'}.ttf", f"DejaVuSerif{'-Bold' if bold else ''}.ttf"):
            if os.path.exists(f"{d}/{f}"): return ImageFont.truetype(f"{d}/{f}", size)
    return ImageFont.load_default(size)


def paper(out, name, w, h, tone, draw):
    """One printed page, drawn at its real proportions on toned paper."""
    from PIL import Image, ImageDraw, ImageFilter
    px = 2000 if w >= h else int(2000 * w / h); py = int(px * h / w)
    im = Image.new("RGB", (px, py), tone); draw(ImageDraw.Draw(im), px, py)
    age = Image.fromarray((np.random.default_rng(3).random((24, 24)) * 255).astype(np.uint8)).resize((px, py), Image.BICUBIC)
    im = Image.composite(im, Image.blend(im, Image.new("RGB", im.size, (150, 118, 70)), 0.16), age).filter(ImageFilter.GaussianBlur(0.6))
    p = f"{out}/{name}.png"; im.save(p); return p


def centred(d, w, y, text, f, ink):
    d.text(((w - d.textlength(text, font=f)) / 2, y), text, font=f, fill=ink)


def cover(lines):
    def go(d, w, h):
        ink = (34, 30, 28); d.rectangle((w * .07, h * .05, w * .93, h * .95), outline=ink, width=5); d.rectangle((w * .085, h * .062, w * .915, h * .938), outline=ink, width=2)
        y = h * .2
        for text, size, bold in lines: centred(d, w, y, text, font(int(w * size), bold), ink); y += w * size * 1.55
        d.line((w * .3, h * .66, w * .7, h * .66), fill=ink, width=4)
    return go


ACT = """Be it enacted by the Senate and House of Representatives of the United States of America in Congress assembled, That this Act shall have effect from the date of its approval.
SEC. 2. For the purposes of this Act, the word "structure" means any work built, owned or operated by an agency of the United States, together with its foundations, its gates and its outlets.
SEC. 3. The Secretary shall cause each structure to be examined at regular intervals by engineers who took no part in its design, and shall keep a written record of every examination.
SEC. 4. Where an examination finds a danger to life or property, the Secretary shall report it without delay, and shall take such steps as are needed to make the structure safe.
SEC. 5. The Secretary shall prepare, and shall practice each year, a plan for warning the people who live below or beside each structure.
SEC. 6. There are authorized to be appropriated such sums as may be necessary to carry out the provisions of this Act."""


def typed(title, text):
    """A printed page under its heading. The wording is a made-up example, small and soft on screen, never quoted as a real law."""
    def go(d, w, h):
        ink = (44, 40, 38); y = h * .085; f = font(int(w * .0225))
        for t in title: centred(d, w, y, t, font(int(w * .066), True), (26, 23, 22)); y += w * .1
        d.line((w * .42, y, w * .58, y), fill=ink, width=4); y += h * .03
        for para in text.split("\n"):
            line = "    "
            for word in para.split():
                if d.textlength(line + word, font=f) > w * .76: d.text((w * .12, y), line, font=f, fill=ink); y += h * .0225; line = ""
                line += word + " "
            d.text((w * .12, y), line, font=f, fill=ink); y += h * .034
    return go


def blueprint(d, w, h):
    """White lines on blue: the contours of a valley, a line across it, the section below. No structure in particular."""
    ink, soft = (214, 228, 240), (120, 154, 190)
    for i in range(1, 24): d.line((w * i / 24, 0, w * i / 24, h), fill=(44, 82, 128), width=2)
    for i in range(1, 16): d.line((0, h * i / 16, w, h * i / 16), fill=(44, 82, 128), width=2)
    for i in range(26):
        for s in (-1, 1):
            pts = [(w * .06 + t * w * .56, h * .47 + s * (h * .02 + i * h * .0155) * (1 + .35 * math.sin(t * 5 + i * .13)) + h * .05 * math.sin(t * 7)) for t in np.linspace(0, 1, 90)]
            d.line([p for p in pts if h * .05 < p[1] < h * .93], fill=ink if i % 5 == 0 else soft, width=5 if i % 5 == 0 else 2)
    d.line((w * .34, h * .1, w * .34, h * .9), fill=ink, width=7)
    for y in (.1, .9): d.ellipse((w * .34 - 26, h * y - 26, w * .34 + 26, h * y + 26), outline=ink, width=6)
    x0, x1, y0 = w * .68, w * .95, h * .5
    d.line([(x0 + (x1 - x0) * t, y0 - h * .2 + h * .3 * math.exp(-((t - .5) / .2) ** 2)) for t in np.linspace(0, 1, 60)], fill=ink, width=6)
    for t in np.linspace(.05, .95, 12): d.line((x0 + (x1 - x0) * t, y0 - h * .27, x0 + (x1 - x0) * t, y0 - h * .24), fill=ink, width=3)
    d.line((x0, y0 - h * .255, x1, y0 - h * .255), fill=ink, width=3)
    d.rectangle((w * .68, h * .74, w * .95, h * .93), outline=ink, width=5)
    for i, (t, s) in enumerate((("GENERAL PLAN", .026), ("AND SECTION", .026), ("SHEET 1", .017))): d.text((w * .695, h * (.765 + i * .052)), t, font=font(int(w * s), True, "Sans"), fill=ink)
    d.rectangle((w * .015, h * .022, w * .985, h * .978), outline=ink, width=5)


# ---------------------------------------------------------------- the rooms
WARM, DAY, COOL = (1.0, 0.72, 0.42), (1.0, 0.93, 0.82), (0.62, 0.76, 1.0)


def desk_top(kind="walnut"):
    wood = plain(kind, (0.115, 0.052, 0.024), 0.34, bump=0.05, scale=80, grain=(0.045, 0.019, 0.009), coat=0.25)
    box("top", (-1.1, -0.6, -0.05), (1.1, 0.6, 0), wood, 0.006)
    box("wall", (-4, 2.6, -1.5), (4, 2.7, 3), plain("wall", (0.055, 0.06, 0.062), 0.9))


def night_wall(colour=(.20, .15, .10), power=16, x=.5):
    box("near wall", (-4, 1.25, -1.5), (4, 1.3, 3), plain("near wall", colour, .9, bump=.05, scale=25)); box("rail", (-4, 1.22, .16), (4, 1.25, .20), plain("rail", (.09, .045, .022), .4, coat=.2), .004)
    lamp("SPOT", (x, .75, 1.35), (x - .1, 1.25, .25), power, WARM, .08, 105, 1.0)


def report(p, out):
    desk_top(); white = plain("pages", (0.80, 0.76, 0.66), 0.85)
    z = pile(46, .212, .276, (0, 0, 0), white, 0.0007, -9)
    lid = image_mat("cover", paper(out, "cover", .216, .28, (176, 160, 122), cover([("REPORT", .115, True), ("ON THE CAUSE", .058, False), ("OF FAILURE", .058, False)])))
    sheet("cover", .216, .28, lid, (0, 0, z + .002), -9, curl=.010, thick=.0009)
    p.put("round_spectacles", (.19, -.02, .022), 150); p.flat("stationery_supplies", "pencil_used", (.16, -.13, 0), 118)
    pile(30, .21, .28, (-.52, .30, 0), white, .006, 12); p.put("book_encyclopedia_set_01", (.30, .42, 0), 4); p.put("desk_lamp_arm_01", (-.36, .28, 0.09), 215)
    lamp("SPOT", (-.10, .16, .62), (.03, -.02, 0), 26, WARM, .035, 88, .9); lamp("AREA", (1.7, 1.2, 1.2), (0, 0, 0), 9, COOL, .9)
    return dust(70, (-.35, -.3, .05), (.4, .35, .5))


def law(p, out):
    desk_top("oak"); page = image_mat("act", paper(out, "act", .216, .33, (226, 217, 196), typed(["AN ACT"], ACT)))
    white = plain("pages", (0.82, 0.79, 0.71), 0.85); z = pile(9, .214, .328, (0, 0, 0), white, .001, 7)
    sheet("act", .216, .33, page, (0, 0, z + .001), 7, curl=.006, wave=.0012)
    p.flat("stationery_supplies", "pen_fancy", (.05, -.085, z + .003), 40)
    p.put("book_encyclopedia_set_01", (-.55, .36, 0), 8); p.put("drawer_cabinet", (1.4, 2.2, -.78), 0)
    lamp("AREA", (-1.3, .9, 1.1), (0, 0, 0), 34, DAY, (.5, 1.1), 90); lamp("AREA", (1.4, -.6, 1.4), (0, 0, 0), 4, COOL, .8)
    return dust(50, (-.4, -.3, .04), (.35, .4, .4))


def drawings(p, out):
    desk_top("table"); blue = image_mat("blue", paper(out, "blue", 1.0, .68, (24, 60, 108), blueprint), .8)
    sheet("plan", 1.0, .68, blue, (0, 0, .003), 4, roll=(.026, .16), wave=.004)
    for i, (x, y, t) in enumerate(((.02, .43, 3), (.1, .50, -2), (-.3, .475, 6))):
        bpy.ops.mesh.primitive_cylinder_add(radius=.024 + i * .004, depth=.95, location=(x, y, .03), rotation=(0, math.pi / 2, math.radians(t))); bpy.context.object.data.materials.append(plain(f"roll{i}", ((.62, .57, .46), (.10, .17, .30), (.66, .62, .53))[i], .85))
    p.put("round_spectacles", (.12, -.13, .024), 200); p.put("magnifying_glass_01", (-.20, -.17, .022), 60, lay=(-math.pi / 2, 0))
    p.flat("stationery_supplies", "pencil_old", (.22, .03, .006), 130); p.put("desk_lamp_arm_01", (-.55, .30, .09), 235)
    lamp("SPOT", (-.24, .15, .70), (.0, -.02, 0), 34, WARM, .04, 96, .9); lamp("AREA", (1.8, .8, 1.3), (0, 0, 0), 12, COOL, 1.0)
    return dust(70, (-.4, -.3, .05), (.45, .35, .5))


def claims(p, out):
    """An aisle of shelves, box after box of people's papers."""
    box("floor", (-3, -2, -.02), (3, 16, 0), plain("floor", (.10, .098, .092), .32, bump=.12, scale=7)); box("ceil", (-3, -2, 2.9), (3, 16, 3), plain("ceil", (.12, .12, .115), .95))
    box("end", (-3, 13, 0), (3, 13.1, 3), plain("end", (.16, .155, .14), .9))
    board, steel = plain("board", (.20, .21, .20), .5, .6), plain("steel", (.13, .14, .135), .45, .8); white = plain("pages", (.74, .70, .60), .85); fold = [plain(f"f{i}", c, .8) for i, c in enumerate(((.50, .37, .20), (.44, .31, .16), (.30, .33, .27)))]
    for side in (-1, 1):
        for bay in range(9):
            y = bay * 1.42
            for y1 in (y, y + 1.4):
                for x1 in (.74, 1.26): box("post", (side * x1 - .018, y1 - .018, 0), (side * x1 + .018, y1 + .018, 2.45), steel)
            for lv in range(5):
                z = .12 + lv * .48; box("board", (side * 1.0 - .28, y, z - .025), (side * 1.0 + .28, y + 1.4, z), board); at = y + .24
                while at < y + 1.24:
                    if RNG.random() < .78: p.put("cardboard_box_01", (side * (.97 + RNG.uniform(-.02, .05)), at, z + .01), side * 90 + RNG.normal(0, 3.5), RNG.uniform(.93, 1.02)); at += .46
                    else:
                        zz = z
                        for _ in range(int(RNG.integers(6, 15))): h = RNG.uniform(.012, .03); w = RNG.uniform(-.015, .015); box("folder", (side * .95 - .15 + w, at - .12, zz), (side * .95 + .15 + w, at + .11, zz + h), fold[int(RNG.integers(3))], turn=RNG.normal(0, 2.5)); zz += h + .001
                        at += .34
    for y in (1.5, 4.6, 7.7, 10.8): p.put("hanging_industrial_lamp", (0, y, 3.35), 0, .8); lamp("SPOT", (0, y, 2.32), (0, y, 0), 210, (1.0, .84, .62), .11, 128, .8)
    lamp("AREA", (0, -1.6, 2.2), (0, 4, 1.0), 14, COOL, 1.2)
    return dust(110, (-.6, .6, .4), (.6, 5, 2.1), .0016)


def hearing(p, out, close=False):
    """A committee room before anyone comes in: the witness's table, the microphones, the raised bench across from it."""
    wood = plain("panel", (.105, .046, .021), .36, bump=.04, scale=60, grain=(.042, .017, .008), coat=.3); cloth = plain("felt", (.018, .055, .042), .95); dark, chrome = plain("dark", (.012, .012, .013), .4), plain("chrome", (.55, .55, .56), .22, 1.0)
    box("floor", (-6, -4, -.02), (6, 8, 0), plain("carpet", (.075, .018, .018), 1.0, bump=.3, scale=220)); box("wall", (-6, 7.0, 0), (6, 7.1, 5), plain("wall", (.32, .27, .20), .85))
    side = plain("side", (.27, .225, .165), .85)
    for x in (-6.1, 6.0): box("side", (x, -4, 0), (x + .1, 7.1, 5), side); box("wain", (x + (.1 if x < 0 else -.04), -4, 0), (x + (.14 if x < 0 else 0), 7, 1.25), wood, .008)
    box("ceil", (-6.1, -4, 4.9), (6.1, 7.1, 5), plain("ceil", (.3, .28, .25), .95))
    for x in np.arange(-5.6, 5.7, 1.4): box("panel", (x - .62, 6.93, .1), (x + .62, 7.0, 3.1), wood, .012); box("rail", (x - .5, 6.89, .3), (x + .5, 6.93, 2.9), wood, .01)
    box("dais", (-4.6, 4.4, 0), (4.6, 7, .32), wood, .01); box("bench", (-3.9, 4.55, .32), (3.9, 4.67, 1.28), wood, .012); box("top", (-4.0, 4.45, 1.28), (4.0, 5.15, 1.33), wood, .01)
    for x in np.arange(-3.6, 3.61, 1.2): box("inset", (x - .5, 4.525, .45), (x + .5, 4.55, 1.16), wood, .012)
    box("table", (-1.6, .1, .72), (1.6, .95, .76), cloth, .008); box("skirt", (-1.58, .9, .02), (1.58, .93, .72), cloth)
    page = plain("pages", (.80, .77, .68), .85)
    def mic(x, y, z, turn):
        bpy.ops.mesh.primitive_cylinder_add(radius=.055, depth=.018, location=(x, y, z + .009)); bpy.context.object.data.materials.append(dark)
        c = bpy.data.curves.new("neck", "CURVE"); c.dimensions = "3D"; c.bevel_depth = .0045; s = c.splines.new("BEZIER"); s.bezier_points.add(1); r = math.radians(turn); dx, dy = math.sin(r), math.cos(r)
        a, b = s.bezier_points; a.co, b.co = (x, y, z + .015), (x + dx * .11, y + dy * .11, z + .25); a.handle_left, a.handle_right = (x, y, z), (x, y, z + .16); b.handle_left, b.handle_right = (x + dx * .04, y + dy * .04, z + .25), (x + dx * .2, y + dy * .2, z + .25)
        o = bpy.data.objects.new("neck", c); bpy.context.scene.collection.objects.link(o); c.materials.append(chrome)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.024, location=(x + dx * .125, y + dy * .125, z + .253)); h = bpy.context.object; h.scale = (.8, 2.0, .8); h.rotation_euler = (0, 0, -r); h.data.materials.append(plain("mesh", (.09, .09, .095), .45, .9, bump=.9, scale=900)); bpy.ops.object.shade_smooth()
    if close:  # the witness's own seat: one heavy table microphone, the statement under it
        for x in (-.62, .30): p.put("vintage_radio_transceiver", (x, .60, .76), 14, 1.2, part="_microphone", centre=True)
    else:
        for x in (-.55, 0, .55): mic(x, .72, .76, 180)
    pile(14, .215, .28, (.27, .42, .76), page, .004, -8); pile(5, .215, .28, (-.3, .45, .76), page, .003, 6)
    for x in (-.6, .02, .7): p.put("dining_chair_02", (x, -.25, 0), 180 + RNG.normal(0, 9))
    for x in np.arange(-3.0, 3.1, 1.2): p.put("modern_arm_chair_01", (x, 5.75, .70), 0, 1.15); mic(x + .2, 4.95, 1.33, 0); pile(6, .215, .28, (x - .1, 4.85, 1.33), page, .003, RNG.normal(0, 7)); box("name", (x - .16, 4.52, 1.33), (x + .16, 4.54, 1.39), dark, .003)
    p.put("wall_clock", (0, 6.86, 3.75), 0, 1.7)
    for y in (1.4, 4.2): lamp("AREA", (-5.6, y, 3.0), (0, y - .4, .6), 620, DAY, (1.3, 2.4), 110)
    lamp("AREA", (0, 5.6, 4.6), (0, 5.4, 0), 110, WARM, (5, .5)); lamp("AREA", (4.5, -2.5, 3.2), (0, 3, 1), 60, COOL, 2)
    return dust(120, (-1.6, -.2, .8), (1.6, 3.2, 2.0), .0014)


def turned(name, profile, mat, at, turn=0.0, tilt=0.0, flat=False):
    """A thing turned on a lathe: (radius, height) from the bottom up, smooth all round. flat: its axis lies along x."""
    n = 72; a = np.linspace(0, 2 * math.pi, n, endpoint=False); me = bpy.data.meshes.new(name)
    v = [(r * math.cos(t), r * math.sin(t), z) for r, z in profile for t in a]; m = len(profile)
    f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m - 1) for j in range(n)] + [tuple(range(n))[::-1], tuple(range((m - 1) * n, m * n))]
    me.from_pydata(v, [], f); me.materials.append(mat); me.polygons.foreach_set("use_smooth", [True] * (len(f) - 2) + [False] * 2)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.location = at
    o.rotation_euler = (Matrix.Rotation(math.radians(turn), 3, "Z") @ Matrix.Rotation(math.radians(tilt), 3, "Y") @ (Matrix.Rotation(math.pi / 2, 3, "Y") if flat else Matrix.Identity(3))).to_euler()
    b = o.modifiers.new("edge", "BEVEL"); b.width = .0012; b.segments = 2; b.limit_method = "ANGLE"; b.angle_limit = math.radians(40)
    return o


def wire(name, points, radius, mat):
    c = bpy.data.curves.new(name, "CURVE"); c.dimensions = "3D"; c.bevel_depth = radius; c.bevel_resolution = 3; s = c.splines.new("NURBS"); s.points.add(len(points) - 1); s.use_endpoint_u = True; s.order_u = 4
    for q, w in zip(s.points, points): q.co = (*w, 1)
    c.materials.append(mat); o = bpy.data.objects.new(name, c); bpy.context.scene.collection.objects.link(o); return o


def court(p, out):
    """The judge's bench: a gavel on its block, the case file beside it, the empty courtroom soft behind."""
    wood = plain("bench", (.12, .05, .022), .3, bump=.04, scale=70, grain=(.045, .018, .008), coat=.35); gav = plain("gavel", (.17, .066, .028), .24, bump=.02, scale=120, grain=(.07, .026, .011), coat=.5); brass = plain("brass", (.62, .42, .16), .24, 1.0)
    box("top", (-1.4, -.5, -.05), (1.4, .42, 0), wood, .008); box("lip", (-1.4, .40, 0), (1.4, .44, .035), wood, .006)
    turned("block", [(.058, 0), (.062, .004), (.062, .013), (.057, .019), (.050, .021), (.049, .024)], gav, (0, 0, 0))
    r = [(.021, -.043), (.0265, -.040), (.0275, -.034), (.0275, -.027), (.023, -.024), (.0225, -.018), (.0245, -.012), (.0245, .012), (.0225, .018), (.023, .024), (.0275, .027), (.0275, .034), (.0265, .040), (.021, .043)]
    turned("head", r, gav, (0, 0, .024 + .0276), 62, flat=True); turned("band", [(.0252, -.006), (.0256, -.005), (.0256, .005), (.0252, .006)], brass, (0, 0, .0516), 62, flat=True)
    turned("handle", [(.0065, 0), (.0068, .03), (.0055, .06), (.0062, .12), (.0088, .18), (.0100, .215), (.0085, .235), (.0040, .243)], gav, (.0, .0, .0516), -28, 10.5, flat=True)
    white = plain("pages", (.80, .76, .67), .85); z = pile(38, .212, .33, (-.27, .02, 0), white, .001, 11)
    sheet("file", .22, .34, image_mat("file", paper(out, "file", .22, .34, (170, 146, 104), cover([("IN THE", .05, False), ("DISTRICT COURT", .082, True), ("CIVIL ACTION", .055, False)])), .8), (-.27, .02, z + .002), 11, curl=.007, thick=.0009)
    box("floor", (-6, .5, -1.3), (6, 9, -1.28), plain("floor", (.09, .05, .03), .4)); box("wall", (-6, 8.4, -1.3), (6, 8.5, 4), plain("wall", (.30, .25, .18), .85)); pew = plain("pew", (.10, .043, .02), .4, coat=.2)
    for row in range(6):
        for sd in (-1, 1): y = 2.4 + row * .95; box("back", (sd * 2.05 - 1.55, y, -1.28), (sd * 2.05 + 1.55, y + .05, -.32), pew, .012); box("seat", (sd * 2.05 - 1.55, y - .42, -.86), (sd * 2.05 + 1.55, y, -.81), pew, .01)
    for x in (-3.6, -1.2, 1.2, 3.6): box("window", (x - .45, 8.36, .5), (x + .45, 8.39, 2.9), glow(f"win{x}", DAY, 5.5))
    lamp("AREA", (-1.5, .9, 1.1), (0, 0, 0), 30, DAY, (.5, 1.0), 95); lamp("AREA", (1.2, .7, .8), (0, 0, .03), 7, WARM, .4); lamp("AREA", (0, 5, 3.6), (0, 4.5, -1), 160, DAY, (6, 3))
    return dust(60, (-.35, -.2, .03), (.35, .6, .4))


def radio(p, out):
    """The only set that could have warned anyone, on a table at night."""
    desk_top("bench"); p.put("vintage_radio_transceiver", (0, .1, 0), 0)
    night_wall((.10, .13, .12), 14, .35)
    lamp("SPOT", (-.45, -.75, .75), (0, .05, .1), 44, WARM, .05, 70, .9); lamp("AREA", (1.3, .5, .9), (0, 0, .1), 16, COOL, .7)
    return dust(22, (-.5, -.5, .05), (.5, .3, .6), .0006, .7)


def cores(p, out):
    """Rock drilled out from under a site, laid in its trays: whole at one end, broken at the other."""
    desk_top("shed"); tray = plain("tray", (.30, .20, .11), .8, bump=.2, scale=40, grain=(.17, .10, .05))
    rock = [bpy.data.materials.new(f"core{i}") for i in range(3)]
    for i, m in enumerate(rock):
        m.use_nodes = True; k = Nodes(m.node_tree); P = k.n("ShaderNodeTexCoord").outputs["Object"]; a, b = (((.20, .20, .20), (.40, .40, .39)), ((.10, .105, .11), (.24, .245, .25)), ((.30, .22, .18), (.46, .38, .33)))[i]
        k.n("ShaderNodeOutputMaterial", i={"Surface": k.n("ShaderNodeBsdfPrincipled", i={"Base Color": k.mix(k.step(k.noise(P, 190, 6, .8), .42, .58), (*a, 1), (*b, 1)), "Roughness": .7, "Normal": k.n("ShaderNodeBump", i={"Strength": .5, "Distance": .002, "Height": k.noise(P, 160, 8, .7)}).outputs[0]})})
    for t in range(2):
        y0 = -.27 + t * .33; box("base", (-.75, y0, 0), (.75, y0 + .30, .012), tray, .002)
        for j in range(6): y = y0 + j * .0576; box("rib", (-.75, y, .012), (.75, y + .008, .045), tray, .0015)
        for x in (-.75, .742): box("end", (x, y0, .012), (x + .008, y0 + .296, .055), tray, .0015)
        for j in range(5):
            y, x = y0 + j * .0576 + .0328, -.735
            while x < .725:
                broken = x + RNG.normal(0, .1) > .02 + .1 * t; ln = RNG.uniform(.012, .035) if broken else RNG.uniform(.10, .26); ln = min(ln, .735 - x)
                n, m = 28, 4; a = np.linspace(0, 2 * math.pi, n, endpoint=False); s1, s2 = RNG.normal(0, .007 if broken else .003, 2), RNG.normal(0, .007 if broken else .003, 2); rad = .0225; vs = []
                for q in range(m):
                    for g in a:
                        e = (s1[0] * math.cos(g) + s1[1] * math.sin(g)) if q < 1 else (s2[0] * math.cos(g) + s2[1] * math.sin(g)) if q == m - 1 else 0
                        rr = rad * (1 - (RNG.uniform(0, .16) if broken and q in (0, m - 1) else 0)); vs.append((ln * q / (m - 1) + e, rr * math.cos(g), rr * math.sin(g)))
                fs = [(q * n + g, q * n + (g + 1) % n, (q + 1) * n + (g + 1) % n, (q + 1) * n + g) for q in range(m - 1) for g in range(n)] + [tuple(range(n)), tuple(range((m - 1) * n, m * n))[::-1]]
                me = bpy.data.meshes.new("core"); me.from_pydata(vs, [], fs); me.materials.append(rock[int(RNG.choice(3, p=(.6, .3, .1)))]); me.polygons.foreach_set("use_smooth", [True] * (len(fs) - 2) + [False] * 2)
                o = bpy.data.objects.new("core", me); bpy.context.scene.collection.objects.link(o); o.location = (x, y + (RNG.normal(0, .002) if broken else 0), .012 + rad); o.rotation_euler = (RNG.uniform(0, 6), RNG.normal(0, .05) if broken else 0, RNG.normal(0, .09) if broken else 0)
                x += ln + (RNG.uniform(.002, .009) if broken else RNG.uniform(.001, .003))
    night_wall((.13, .14, .14), 10, .2)
    lamp("SPOT", (.75, .45, .6), (.2, -.05, 0), 46, (1.0, .86, .68), .03, 95, .9); lamp("AREA", (-1.2, .5, .7), (0, 0, 0), 16, COOL, .6)
    return dust(20, (-.4, -.4, .06), (.6, .3, .45), .0006, .7)


def phone(p, out):
    """A house at the hour bad news comes: the telephone on the table, a lamp, the dark behind it."""
    desk_top("night"); black = plain("bakelite", (.008, .008, .009), .16, coat=.6); steel = plain("steel", (.6, .6, .62), .2, 1.0); face = plain("face", (.72, .69, .60), .5)
    n, m = 40, 14; vs = []
    for j in range(m):  # the body: broad at the foot, drawn in toward the cradle, its face sloping back
        t = j / (m - 1); w, d = .105 - .048 * t ** .8, .110 - .062 * t ** .75; y = .030 * t
        for a in np.linspace(0, 2 * math.pi, n, endpoint=False):
            c, q = math.cos(a), math.sin(a); e = .5; vs.append((w * math.copysign(abs(c) ** e, c), y + d * math.copysign(abs(q) ** e, q), .012 + .098 * t))
    fs = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(m - 1) for i in range(n)] + [tuple(range(n))[::-1], tuple(range((m - 1) * n, m * n))]
    me = bpy.data.meshes.new("body"); me.from_pydata(vs, [], fs); me.materials.append(black); me.polygons.foreach_set("use_smooth", [True] * len(fs)); body = bpy.data.objects.new("body", me); b = body.modifiers.new("edge", "BEVEL"); b.width = .006; b.segments = 4; b.limit_method = "ANGLE"
    root = bpy.data.objects.new("phone", None); bpy.context.scene.collection.objects.link(root); bpy.context.scene.collection.objects.link(body); mine = [body]
    # the dial lies on the slope of the face
    lean = Matrix.Translation((0, -.066, .066)) @ Matrix.Rotation(math.radians(52), 4, "X")
    def on(o): o.matrix_world = lean @ o.matrix_basis; mine.append(o); return o
    on(turned("ring", [(.046, -.012), (.046, .002), (.044, .004), (.040, .004)], black, (0, 0, 0))); on(turned("plate", [(.0395, .0), (.0395, .0045)], face, (0, 0, 0)))
    disc = on(turned("disc", [(.0385, .0065), (.0385, .008)], steel, (0, 0, 0))); on(turned("hub", [(.0165, .008), (.0165, .0095), (.0150, .0102)], face, (0, 0, 0)))
    for i in range(10):
        a = math.radians(60 + i * 30); on(turned("hole", [(.0058, .0079), (.0058, .0084)], face if i % 1 == 0 else black, (.0285 * math.cos(a), .0285 * math.sin(a), 0)))
    a = math.radians(-25); on(wire("stop", [(.044 * math.cos(a), .044 * math.sin(a), .010), (.036 * math.cos(a), .036 * math.sin(a), .0125), (.025 * math.cos(a), .025 * math.sin(a), .0115)], .0014, steel))
    for x in (-.043, .043):
        for y in (.012, .052): mine.append(box("prong", (x - .008, y - .004, .105), (x + .008, y + .004, .132), black, .003))
    hand = [wire("grip", [(-.082, .032, .134), (-.066, .032, .158), (-.03, .032, .165), (.03, .032, .165), (.066, .032, .158), (.082, .032, .134)], .0125, black)]
    for sd in (-1, 1): hand.append(turned("cup", [(.018, 0), (.0275, .004), (.0285, .012), (.024, .022), (.012, .030)], black, (sd * .083, .032, .112), 0, sd * 12))
    mine += hand
    for o in mine: o.parent = root
    root.rotation_euler = (0, 0, math.radians(24)); bpy.context.view_layer.update()
    pts = []
    for i in range(150): a = i * .62; s = i / 149; pts.append((-.105 - .11 * s + .02 * math.sin(s * 5), -.02 + .17 * s, .009 + .006 * math.cos(a) + .07 * max(0, .12 - s) / .12)); pts[-1] = (pts[-1][0] + .006 * math.sin(a), pts[-1][1] + .003 * math.sin(a), pts[-1][2])
    wire("cord", pts, .0021, black)
    p.put("book_encyclopedia_set_01", (.42, .40, 0), 6); night_wall((.24, .19, .13), 55, .25); p.flat("stationery_supplies", "pencil_used", (.24, -.09, .006), 70); pile(12, .10, .15, (.22, -.05, 0), plain("pad", (.78, .74, .60), .85), .0006, -14, .0005)
    lamp("SPOT", (-.17, .20, .62), (0, 0, .05), 22, WARM, .04, 90, .9); lamp("AREA", (1.4, .3, .9), (0, 0, .08), 12, COOL, (.5, 1.0)); lamp("AREA", (-.6, -1.2, .7), (0, 0, .08), 2.2, COOL, .8)
    ring = Matrix(root.matrix_basis); quiver = [(o, Matrix(o.matrix_basis)) for o in hand]
    def alive(t):  # it rings: two seconds on, the handset trembling in its cradle
        live = 1.0 if .5 < t < 2.5 or 4.5 < t < 6.5 else 0.0
        for o, w in quiver: o.matrix_basis = Matrix.Translation((.0004 * live * math.sin(t * 97), 0, .0005 * live * abs(math.sin(t * 131)))) @ w
        specks(t)
    specks = dust(18, (-.3, -.25, .05), (.35, .3, .45), .0006, .7); return alive


ROOMS = {"report": report, "law": law, "drawings": drawings, "claims": claims, "hearing": hearing, "court": court, "radio": radio, "cores": cores, "phone": phone,
         "witness": lambda p, out: hearing(p, out, True)}


def main():
    a = args(); s = json.load(open(a.spec)); shot = next(x for x in s["shots"] if x["id"] == a.shot)
    W, H = map(int, a.size.split("x")); total = round(shot["seconds"] * FPS); f0, f1 = map(int, a.frames.split(":")) if a.frames else (0, total)
    os.makedirs(a.out, exist_ok=True); pages = os.path.join(a.dir, "pages"); os.makedirs(pages, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; r = sc.render; r.engine = "CYCLES"; r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, 100; r.fps = FPS; r.use_persistent_data = True
    cy = sc.cycles; cy.device = "CPU"; cy.samples = a.samples; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.03; cy.use_denoising = True; cy.denoiser = "OPENIMAGEDENOISE"
    cy.max_bounces = 4; cy.diffuse_bounces = 2; cy.glossy_bounces = 2; cy.transmission_bounces = 4; cy.sample_clamp_indirect = 3; cy.caustics_reflective = cy.caustics_refractive = False
    sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"; sc.view_settings.exposure = shot.get("exposure", 0); r.image_settings.file_format = "PNG"
    w = bpy.data.worlds.new("dark"); sc.world = w; w.use_nodes = True; k = Nodes(w.node_tree); k.n("ShaderNodeOutputWorld", i={"Surface": k.n("ShaderNodeBackground", i={"Color": (.5, .62, .8, 1), "Strength": shot.get("fill", .02)})})
    alive = ROOMS[shot["room"]](Props(a.dir), pages)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam; c = cam.data; c.sensor_width = 36; c.clip_start = .01
    c.dof.use_dof = True; c.dof.aperture_fstop = shot.get("fstop", 2.8)
    for f in range(f0, f1, a.step):
        t = f / FPS; x, y, z, tx, ty, tz, lens = camera_at(shot["camera"], t)
        cam.location = (x, y, z); cam.rotation_euler = (Vector((tx, ty, tz)) - cam.location).to_track_quat("-Z", "Y").to_euler(); c.lens = lens
        fk = np.array(shot["focus"], float); c.dof.focus_distance = float(np.interp(t, fk[:, 0], fk[:, 1])) if fk.ndim == 2 else (Vector(fk) - cam.location).length
        alive(t); r.filepath = f"{a.out}/{f:05d}.png"; bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
