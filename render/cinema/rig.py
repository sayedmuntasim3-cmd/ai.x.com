"""Cinema 3D: the one rig every Deepwater shot shows, so the viewer always knows where he is. Built here from the public
figures only (metres): 121 × 78 (396 × 256 ft), two pontoons, four white columns, four decks, a derrick over 20 storeys
above the top deck (National Commission report p.1; spec of the rig class). No name, no logo, no livery guessed at.
Sea level is z = 0, the well centre is x = y = 0, the helideck end is +x."""
import math
import bpy
import numpy as np
from mathutils import Vector

DECK_LOW, DECK_TOP, FLOOR = 17.0, 27.0, 34.0
DERRICK_TOP = 108.0


class Builder:
    """Boxes, beams and tubes gathered by material, so thousands of members stay a handful of objects."""
    def __init__(self, name):
        self.name, self.by = name, {}

    def add(self, mat, verts, faces):
        v, f = self.by.setdefault(mat, ([], []))
        n = len(v); v.extend(verts); f.extend([tuple(n + i for i in q) for q in faces])

    def box(self, mat, lo, hi):
        x0, y0, z0 = lo; x1, y1, z1 = hi
        v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        self.add(mat, v, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])

    def tube(self, mat, a, b, r, n=6, r1=None, caps=False):
        a, b = Vector(a), Vector(b); d = b - a
        if d.length < 1e-6: return
        d.normalize(); s = d.orthogonal().normalized(); t = d.cross(s)
        r1 = r if r1 is None else r1
        ring = [s * math.cos(2 * math.pi * i / n) + t * math.sin(2 * math.pi * i / n) for i in range(n)]
        v = [tuple(a + q * r) for q in ring] + [tuple(b + q * r1) for q in ring]
        f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        if caps: f += [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
        self.add(mat, v, f)

    def lattice(self, mat, base, top, half0, half1, bays, leg=0.55, brace=0.24):
        """A square tower of open steel: four legs, rings and crossed braces."""
        b, t = Vector(base), Vector(top)
        def corner(f, i):
            h = half0 + (half1 - half0) * f; c = b.lerp(t, f)
            sx, sy = ((-1, -1), (1, -1), (1, 1), (-1, 1))[i % 4]
            return c + Vector((sx * h, sy * h, 0))
        for k in range(bays):
            f0, f1 = k / bays, (k + 1) / bays
            for i in range(4):
                self.tube(mat, corner(f0, i), corner(f1, i), leg)
                self.tube(mat, corner(f1, i), corner(f1, i + 1), brace, 4)
                self.tube(mat, corner(f0, i), corner(f1, i + 1), brace, 4)
                self.tube(mat, corner(f0, i + 1), corner(f1, i), brace, 4)

    def rail(self, mat, pts, h=1.2, every=2.5):
        for a, b in zip(pts, pts[1:]):
            a, b = Vector(a), Vector(b); n = max(1, int((b - a).length / every))
            for z in (h, h / 2): self.tube(mat, a + Vector((0, 0, z)), b + Vector((0, 0, z)), 0.07, 4)
            for i in range(n + 1):
                p = a.lerp(b, i / n); self.tube(mat, p, p + Vector((0, 0, h)), 0.07, 4)

    def make(self, parent=None, bevel=()):
        out = []
        for mat, (v, f) in self.by.items():
            me = bpy.data.meshes.new(f"{self.name}-{mat.name}"); me.from_pydata(v, [], f); me.materials.append(mat)
            o = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(o)
            o.parent = parent
            if mat.name in bevel:
                m = o.modifiers.new("edge", "BEVEL"); m.width = 0.18; m.segments = 2; m.limit_method = "ANGLE"
            out.append(o)
        return out


def paint(name, colour, rough=0.5, metal=0.0, wear=0.35, rust=(0.16, 0.06, 0.02), scale=0.35, plates=0.0):
    """Sea steel: paint that has weathered, rust bleeding downward, plate seams on the big faces."""
    from scene import Nodes
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    k = Nodes(mat.node_tree); P = k.n("ShaderNodeTexCoord").outputs["Object"]
    streak = k.noise(k.vec("MULTIPLY", P, (1.0, 1.0, 0.07)), scale * 2.2, 8, 0.65)
    grime = k.noise(P, scale * 0.45, 6, 0.6)
    col = k.mix(k.step(grime, 0.42, 0.72), (*colour, 1), tuple(c * 0.62 for c in colour) + (1,))
    col = k.mix(k.math("MULTIPLY", k.step(streak, 0.56, 0.72), wear * 2), col, (*rust, 1))
    h = k.noise(P, scale * 9, 4)
    if plates:
        s = k.n("ShaderNodeSeparateXYZ", i={0: P}).outputs
        for i, size in ((0, plates), (1, plates), (2, plates * 0.55)):
            seam = k.math("LESS_THAN", k.math("FRACT", k.math("DIVIDE", s[i], size)), 0.012)
            col = k.mix(k.math("MULTIPLY", seam, 0.55), col, (colour[0] * 0.3, colour[1] * 0.3, colour[2] * 0.3, 1))
            h = k.math("SUBTRACT", h, k.math("MULTIPLY", seam, 0.6))
    b = k.n("ShaderNodeBsdfPrincipled", i={"Base Color": col, "Metallic": metal,
            "Roughness": k.math("ADD", rough - 0.12, k.math("MULTIPLY", grime, 0.25)),
            "Normal": k.n("ShaderNodeBump", i={"Strength": 0.25, "Distance": 0.06, "Height": h}).outputs[0]})
    k.n("ShaderNodeOutputMaterial", i={"Surface": b})
    return mat


def emit(name, colour, strength):
    from scene import Nodes
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    k = Nodes(mat.node_tree)
    k.n("ShaderNodeOutputMaterial", i={"Surface": k.n("ShaderNodeEmission", i={"Color": (*colour, 1), "Strength": strength})})
    mat.cycles.emission_sampling = "NONE"  # what lights the deck are the lamps; these are what the eye sees of them
    return mat


def lamp(kind, at, power, colour, size=1.0, aim=None, parent=None, spread=None):
    d = bpy.data.lights.new("lamp", kind); d.energy = power; d.color = colour
    if kind == "AREA":
        d.size = size
        if spread: d.spread = math.radians(spread)
    elif kind != "SUN": d.shadow_soft_size = size
    o = bpy.data.objects.new("lamp", d); bpy.context.scene.collection.objects.link(o); o.location = at; o.parent = parent
    if aim is not None: o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    return o


SODIUM, WHITE = (1.0, 0.62, 0.28), (0.82, 0.90, 1.0)
MODULES = ((-56, -40, 18, 34, 8), (-36, -18, 20, 35, 6), (-14, 10, 19, 35, 9), (14, 32, 20, 34, 7), (-56, -42, -34, -18, 6), (-36, -20, -35, -19, 10), (-12, 8, -34, -19, 6), (14, 33, -35, -18, 8))


def clutter(b, top, mats):
    """What the camera really sees on a working deck, from a few parts used again and again: pipe runs and ducts down the
    module faces, ladders, containers, hoses and rails. Schematic: no layout of this rig is claimed."""
    steel, pipe, yellow, orange, hull, white, deck = mats
    g = np.random.default_rng(17)

    def ladder(x, y, z0, z1):
        for dx in (-0.35, 0.35): b.tube(yellow, (x + dx, y, z0), (x + dx, y, z1 + 1.1), 0.07, 4)
        for z in np.arange(z0 + 0.4, z1, 0.45): b.tube(yellow, (x - 0.35, y, z), (x + 0.35, y, z), 0.04, 4)

    def container(x, y, z, mat, w=6.0):
        b.box(mat, (x, y, z), (x + w, y + 2.4, z + 2.6))
        for d in np.arange(0.25, w, 0.5): b.box(mat, (x + d, y - 0.07, z + 0.1), (x + d + 0.18, y, z + 2.5))
        for z_ in (z, z + 2.5): b.box(steel, (x - 0.05, y - 0.1, z_), (x + w + 0.05, y + 2.45, z_ + 0.14))

    def hose(a, c, sag, r=0.14):
        a, c = Vector(a), Vector(c); last = a
        for i in range(1, 11):
            f = i / 10; p = a.lerp(c, f) - Vector((0, 0, sag * 4 * f * (1 - f)))
            b.tube(deck, last, p, r, 6); last = p

    for x0, x1, y0, y1, h in MODULES:
        face, out = (y0, -1) if y0 < 0 else (y1, 1)  # the face that looks over the side
        for k in range(3):  # pipes along the face, on brackets
            z = top + 1.2 + k * (h - 2.0) / 3 + g.uniform(-0.3, 0.3); r = g.uniform(0.12, 0.3); m = (pipe, steel, yellow)[int(g.integers(3))]
            b.tube(m, (x0 - 0.5, face + out * 0.5, z), (x1 + 0.5, face + out * 0.5, z), r, 8, caps=True)
            for x in np.arange(x0 + 1, x1, 3.0): b.box(steel, (x - 0.1, min(face, face + out * 0.6), z - r - 0.15), (x + 0.1, max(face, face + out * 0.6), z - r))
        for x in np.arange(x0 + 2.5, x1 - 1, 5.5):  # risers, ducts
            b.tube(steel, (x, face + out * 0.35, top), (x, face + out * 0.35, top + h + g.uniform(-0.5, 1.5)), g.uniform(0.1, 0.22), 8)
        ladder(g.uniform(x0 + 1, x1 - 1), face + out * 0.75, top, top + h)
        lo, hi = sorted((face, face + out * 1.4))
        b.box(deck, (x0, lo, top + h * 0.55), (x1, hi, top + h * 0.55 + 0.12))  # a walkway and its rail
        b.rail(yellow, [(x0, face + out * 1.4, top + h * 0.55), (x1, face + out * 1.4, top + h * 0.55)], 1.1, 2.0)
        dx = g.uniform(x0 + 1, x1 - 6)  # a duct across the roof and a box that moves the air
        b.box(steel, (dx, y0 + 1.5, top + h + 0.7), (dx + 1.3, y1 - 1.5, top + h + 1.9))
        b.box(hull, (dx + 2.0, y0 + 3, top + h), (dx + 4.6, y0 + 6, top + h + 1.8))
        hose((g.uniform(x0, x1), face + out * 0.6, top + h), (g.uniform(x0, x1), face + out * 1.6, top + 0.2), g.uniform(0.5, 2.0))
    for i in range(22):  # containers along both sides of the top deck, some two high
        x = -57 + i * 5.2 + g.uniform(-0.5, 0.5); m = (orange, hull, yellow, white, steel)[int(g.integers(5))]
        if x > 34: continue
        for y in (-38.4, 35.8):
            if g.random() < 0.55:
                container(x, y, top, m, g.uniform(3.0, 4.8))
                if g.random() < 0.25: container(x + 0.4, y, top + 2.75, (hull, white)[int(g.integers(2))], 3.0)
    for _ in range(40):  # pipe loops over the gaps between the modules
        x, y = g.uniform(-50, 30), g.choice([-1, 1]) * g.uniform(17, 33); z = top + g.uniform(1.5, 6.0); r = g.uniform(0.1, 0.24); w = g.uniform(1.5, 5.0)
        b.tube(pipe, (x, y, top), (x, y, z), r, 6); b.tube(pipe, (x, y, z), (x + w, y, z), r, 6); b.tube(pipe, (x + w, y, z), (x + w, y, top), r, 6)


# Heights of the night film (metres, sea = 0 at the 23 m operating draught; hull 121 x 78 m, keel to main deck 41.5 m:
# Transocean rig specification as cited by https://en.wikipedia.org/wiki/Deepwater_Horizon; "the oil derrick rose over 20
# stories above the top deck": National Commission report p.1). Deck-box depth, drill floor and column places: schematic.
CITED = {"DECK_LOW": 9.5, "DECK_TOP": 18.5, "FLOOR": 25.0, "DERRICK_TOP": 81.0}


def build(night=True, lit=True, rack=True, DECK_LOW=DECK_LOW, DECK_TOP=DECK_TOP, FLOOR=FLOOR, DERRICK_TOP=DERRICK_TOP, detail=False):
    """The whole rig under one empty, which may list and sink. Returns (root, lamps)."""
    def up(z): return FLOOR + (z - 34.0) * (DERRICK_TOP - FLOOR) / 74.0  # heights inside the derrick
    rng = np.random.default_rng(5)
    root = bpy.data.objects.new("rig", None); bpy.context.scene.collection.objects.link(root)
    white = paint("white", (0.55, 0.55, 0.52), 0.45, wear=0.30, plates=6.0)
    hull = paint("hull", (0.20, 0.22, 0.24), 0.5, wear=0.35, plates=4.0)
    deck = paint("deck", (0.10, 0.11, 0.10), 0.7, wear=0.2)
    steel = paint("steel", (0.28, 0.29, 0.30), 0.42, 0.6, wear=0.3, scale=0.8)
    pipe = paint("pipe", (0.11, 0.08, 0.065), 0.45, 0.5, wear=0.5, scale=1.2)
    derrick = paint("derrick", (0.42, 0.43, 0.43), 0.45, 0.4, wear=0.25, scale=0.9)
    yellow = paint("yellow", (0.62, 0.36, 0.02), 0.5, wear=0.3, scale=1.0)
    orange = paint("orange", (0.70, 0.14, 0.01), 0.35, wear=0.15, scale=1.0)
    win = emit("win", (1.0, 0.78, 0.45), 5.0 if lit else 0.0)
    glass = paint("glass", (0.02, 0.03, 0.04), 0.08, 0.3, wear=0.0)
    bulb_w, bulb_s = emit("bulb-w", WHITE, 40.0 if lit else 0.0), emit("bulb-s", SODIUM, 40.0 if lit else 0.0)
    red = emit("beacon", (1.0, 0.03, 0.01), 60.0 if lit else 0.0)

    b = Builder("rig")
    # pontoons (under water at drilling draught) and the four columns
    for y in (-31.5, 31.5):
        b.box(hull, (-56, y - 7.5, -23), (56, y + 7.5, -14.5))
        for x in (-56, 56): b.tube(hull, (x, y, -23), (x, y, -14.5), 7.5, 20, caps=True)
    for x in (-37, 37):
        for y in (-31.5, 31.5):
            b.box(white, (x - 7.5, y - 7.5, -14.5), (x + 7.5, y + 7.5, DECK_LOW))
            for z in (1.0, 9.0): b.box(steel, (x - 7.7, y - 7.7, z), (x + 7.7, y + 7.7, z + 0.35))
    for x in (-37, 37): b.tube(white, (x, -24, -6), (x, 24, -6), 1.9, 14)
    for y in (-31.5, 31.5):
        for x0, x1 in ((-37, 0), (0, 37)): b.tube(white, (x0, y, -8 if x0 else DECK_LOW), (x1, y, DECK_LOW if x0 else -8), 1.1, 10)
    # the deck box: two closed decks with their rows of doors and lamps, the top deck open
    b.box(white, (-58, -39, DECK_LOW), (58, 39, DECK_LOW + 1.0))
    b.box(hull, (-54, -36, DECK_LOW + 1.0), (54, 36, DECK_TOP - 1.0))
    b.box(deck, (-60.5, -39, DECK_TOP - 1.0), (60.5, 39, DECK_TOP))
    for z in (DECK_LOW + 1.0, DECK_LOW + 5.0, DECK_TOP):
        ring = [(-60, -38.8, z), (60, -38.8, z), (60, 38.8, z), (-60, 38.8, z), (-60, -38.8, z)]
        if z == DECK_LOW + 5.0: b.box(deck, (-57, -38.8, z - 0.3), (57, -36, z)); b.box(deck, (-57, 36, z - 0.3), (57, 38.8, z))
        b.rail(steel, ring)
    for side in (-1, 1):
        for x in np.arange(-52, 53, 4.0):
            for z in (DECK_LOW + 1.2, DECK_LOW + 5.2):
                y = side * 36.0
                if rng.random() < 0.5: b.box(steel, (x - 0.7, y - 0.12, z), (x + 0.7, y + 0.12, z + 2.4))
                if rng.random() < 0.55: b.box(bulb_s if rng.random() < 0.7 else bulb_w, (x + 1.5, y + side * 0.2 - 0.14, z + 2.7), (x + 1.8, y + side * 0.2 + 0.14, z + 3.0))
            b.tube(steel, (x, side * 38.6, DECK_LOW + 1.0), (x, side * 38.6, DECK_TOP), 0.22, 6)
    # living quarters forward, under the helideck
    for i in range(4):
        z = DECK_TOP + i * 3.3
        b.box(white, (36, -25, z), (56 - 0.4 * i, 25, z + 3.0)); b.box(steel, (35.5, -25.5, z + 3.0), (56.5, 25.5, z + 3.3))
        for y in np.arange(-23, 23.5, 2.3):
            for x, dx in ((56 - 0.4 * i, 0.06), (36, -0.06)):
                if rng.random() < 0.62: b.box(win if rng.random() < 0.6 else glass, (x + min(dx, 0), y, z + 1.0), (x + max(dx, 0), y + 1.1, z + 2.2))
        for x in np.arange(38, 54, 2.3):
            for y, dy in ((-25, -0.06), (25, 0.06)):
                if rng.random() < 0.6: b.box(win if rng.random() < 0.6 else glass, (x, y + min(dy, 0), z + 1.0), (x + 1.1, y + max(dy, 0), z + 2.2))
    b.box(white, (50, -12, DECK_TOP + 13.2), (56, 12, DECK_TOP + 16.4))  # the bridge
    for y in np.arange(-11, 11, 1.6): b.box(win, (56.0, y, DECK_TOP + 14.3), (56.08, y + 1.3, DECK_TOP + 15.7))
    hz = DECK_TOP + 18.5  # helideck, out over the bow
    oct_ = [(66 + 14 * math.cos(math.pi / 8 + i * math.pi / 4), 14 * math.sin(math.pi / 8 + i * math.pi / 4)) for i in range(8)]
    b.add(deck, [(x, y, hz) for x, y in oct_] + [(x, y, hz + 0.6) for x, y in oct_], [tuple(range(8))[::-1], tuple(range(8, 16))] + [(i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i) for i in range(8)])
    for i, (x, y) in enumerate(oct_):
        b.tube(steel, (x, y, hz), (54 if x < 66 else 58, y * 0.7, DECK_TOP + 12), 0.45, 6)
        x2, y2 = oct_[(i + 1) % 8]
        for f in (0.0, 0.5): p = (x + (x2 - x) * f, y + (y2 - y) * f); b.box(bulb_w if i % 2 else bulb_s, (p[0] - 0.2, p[1] - 0.2, hz + 0.6), (p[0] + 0.2, p[1] + 0.2, hz + 0.95))
    # drill floor and derrick
    for x in (-13, 13):
        for y in (-13, 13): b.tube(steel, (x, y, DECK_TOP), (x, y, FLOOR), 0.8, 10)
    b.box(deck, (-15, -15, FLOOR - 0.8), (15, 15, FLOOR)); b.rail(yellow, [(-15, -15, FLOOR), (15, -15, FLOOR), (15, 15, FLOOR), (-15, 15, FLOOR), (-15, -15, FLOOR)])
    b.lattice(derrick, (0, 0, FLOOR), (0, 0, DERRICK_TOP), 9.0, 3.2, 12, 0.5, 0.22)
    for z, half in ((up(55), 7.6), (up(78), 5.6)):
        b.box(deck, (-half, -half, z), (half, -half + 1.4, z + 0.2)); b.box(deck, (-half, half - 1.4, z), (half, half, z + 0.2))
        b.rail(yellow, [(-half, -half, z), (half, -half, z), (half, half, z), (-half, half, z), (-half, -half, z)])
    b.box(steel, (-4, -4, DERRICK_TOP), (4, 4, DERRICK_TOP + 1.6))
    for x in (-1.6, 0, 1.6): b.tube(pipe, (x, -0.5, DERRICK_TOP + 1.8), (x, 0.5, DERRICK_TOP + 1.8), 1.3, 14, caps=True)
    b.box(red, (-0.5, -0.5, DERRICK_TOP + 4.2), (0.5, 0.5, DERRICK_TOP + 5.2))
    for x in (-1.0, 1.0): b.tube(steel, (x, 0, DERRICK_TOP), (x, 0, up(63)), 0.09, 4)
    b.box(yellow, (-1.9, -1.2, up(59)), (1.9, 1.2, up(63))); b.box(steel, (-1.0, -0.8, up(54)), (1.0, 0.8, up(59)))  # travelling block and top drive
    b.tube(pipe, (0, 0, FLOOR), (0, 0, up(54)), 0.16, 10)
    for x in np.arange(5.4, 7.6, 0.55) if rack else ():  # pipe stands racked in the derrick
        for y in np.arange(-4.0, 4.1, 0.55): b.tube(pipe, (x * 0.95, y, FLOOR), (x * 0.74, y * 0.82, up(70)), 0.085, 4)
    for z in np.arange(FLOOR + 6, DERRICK_TOP - 4, 8.0):
        half = 9.0 - 5.8 * (z - FLOOR) / (DERRICK_TOP - FLOOR)
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            b.box(bulb_s if rng.random() < 0.5 else bulb_w, (sx * half - 0.22, sy * half - 0.22, z), (sx * half + 0.22, sy * half + 0.22, z + 0.45))
    # pipe deck aft, mud and process modules, two exhaust stacks
    for y in np.arange(-13, 13.5, 0.75):
        for layer in range(int(rng.integers(1, 4))):
            x0 = -52 + rng.uniform(0, 1.5); b.tube(pipe, (x0, y + 0.3 * (layer % 2), DECK_TOP + 1.0 + 0.55 * layer), (x0 + 28, y + 0.3 * (layer % 2), DECK_TOP + 1.0 + 0.55 * layer), 0.28, 8, caps=True)
    for y in (-13.8, 13.8):
        for x in np.arange(-52, -22, 6.0): b.tube(yellow, (x, y, DECK_TOP), (x, y, DECK_TOP + 3.4), 0.22, 6)
    for x0, x1, y0, y1, h in MODULES:
        b.box(white if h % 2 == 0 else hull, (x0, y0, DECK_TOP), (x1, y1, DECK_TOP + h))
        b.rail(steel, [(x0, y0, DECK_TOP + h), (x1, y0, DECK_TOP + h), (x1, y1, DECK_TOP + h), (x0, y1, DECK_TOP + h), (x0, y0, DECK_TOP + h)])
        for _ in range(7):
            x, y = rng.uniform(x0 + 1, x1 - 1), rng.uniform(y0 + 1, y1 - 1); r = rng.uniform(0.3, 1.4)
            b.tube(steel if rng.random() < 0.7 else yellow, (x, y, DECK_TOP + h), (x, y, DECK_TOP + h + rng.uniform(0.8, 3.0)), r, 10, caps=True)
        for x in np.arange(x0 + 2, x1 - 1, 4.0):
            y = y0 if y0 < 0 else y1; o = -0.3 if y0 < 0 else 0.3
            if rng.random() < 0.6: b.box(bulb_s, (x, y + o - 0.15, DECK_TOP + h - 1.0), (x + 0.3, y + o + 0.15, DECK_TOP + h - 0.65))
    for _ in range(70):  # pipe runs along and across the top deck
        x, y = rng.uniform(-55, 30), rng.choice([-1, 1]) * rng.uniform(16, 36); z = DECK_TOP + rng.uniform(0.4, 4)
        b.tube(pipe if rng.random() < 0.7 else yellow, (x, y, z), (x + rng.uniform(6, 22), y, z), rng.uniform(0.12, 0.45), 8)
    for y in (-27, 27): b.tube(steel, (-48, y, DECK_TOP), (-48, y, DECK_TOP + 17), 1.3, 14, caps=True)
    # two cranes with their booms at rest, two flare booms aft
    for (px, py, ex, ey) in ((-18, 37, -58, 26), (20, -37, -22, -46)):
        b.tube(white, (px, py, DECK_TOP), (px, py, DECK_TOP + 13), 1.7, 16, caps=True)
        b.box(yellow, (px - 2.4, py - 2.4, DECK_TOP + 13), (px + 2.4, py + 2.4, DECK_TOP + 16.4))
        b.box(win, (px - 2.45, py - 1.4, DECK_TOP + 14.0), (px - 2.4, py + 1.4, DECK_TOP + 15.5))
        a0, a1 = Vector((px, py, DECK_TOP + 15)), Vector((ex, ey, DECK_TOP + 23))
        side = (a1 - a0).cross(Vector((0, 0, 1))).normalized()
        prev = None
        for i in range(15):
            f = i / 14; c = a0.lerp(a1, f); wdt = 1.3 * (1 - 0.6 * abs(f - 0.45))
            now = (c + side * wdt, c - side * wdt, c + Vector((0, 0, wdt * 1.5)))
            if prev:
                for j in range(3): b.tube(yellow, prev[j], now[j], 0.19, 5); b.tube(yellow, prev[j], now[(j + 1) % 3], 0.09, 4)
            prev = now
        b.tube(steel, (px, py, DECK_TOP + 21), a1, 0.08, 4); b.tube(steel, (px, py, DECK_TOP + 16), (px, py, DECK_TOP + 21), 0.4, 8)
        b.box(red, (ex - 0.3, ey - 0.3, DECK_TOP + 24.2), (ex + 0.3, ey + 0.3, DECK_TOP + 24.8))
    for y in (-1, 1):
        a0, a1 = Vector((-58, y * 30, DECK_TOP)), Vector((-86, y * 50, DECK_TOP + 14))
        side = (a1 - a0).cross(Vector((0, 0, 1))).normalized()
        for i in range(12):
            p, q = a0.lerp(a1, i / 12), a0.lerp(a1, (i + 1) / 12)
            for o in (side, -side): b.tube(steel, p + o, q + o, 0.16, 5); b.tube(steel, p + o, q - o, 0.07, 4)
        b.tube(pipe, a0 + Vector((0, 0, 0.6)), a1 + Vector((0, 0, 0.6)), 0.35, 8)
    # enclosed lifeboats on their davits
    for x in (38, 50):
        for side in (-1, 1):
            y = side * 41.0
            b.tube(orange, (x - 4, y, DECK_LOW + 5), (x + 4, y, DECK_LOW + 5), 1.7, 14)
            for s in (-1, 1): b.tube(orange, (x + 4 * s, y, DECK_LOW + 5), (x + 5.4 * s, y, DECK_LOW + 5), 1.7, 14, r1=0.4, caps=True)
            b.box(orange, (x - 1.5, y - 1.0, DECK_LOW + 6.2), (x + 1.5, y + 1.0, DECK_LOW + 7.2))
            for dx in (-3.5, 3.5): b.tube(steel, (x + dx, side * 37, DECK_LOW + 9.5), (x + dx, y, DECK_LOW + 9.0), 0.25, 6); b.tube(steel, (x + dx, y, DECK_LOW + 9.0), (x + dx, y, DECK_LOW + 6.5), 0.08, 4)
    if detail: clutter(b, DECK_TOP, (steel, pipe, yellow, orange, hull, white, deck))
    b.make(root, bevel=("white", "hull", "deck"))

    lamps = []
    if night and lit:
        for x, y, z, p, c in ((-40, -30, 45, 9000, SODIUM), (-20, 28, 43, 8000, WHITE), (24, -28, 44, 8000, WHITE), (20, 28, 42, 7000, SODIUM), (-48, 0, 40, 7000, SODIUM),
                              (10, -10, 52, 6000, WHITE), (-9, 9, 70, 3500, WHITE), (6, -6, 92, 2500, SODIUM), (30, 0, 38, 4000, SODIUM), (60, 0, 52, 2500, WHITE)):
            lamps.append(lamp("POINT", (x, y, up(z) if z > 45 else DECK_TOP + z - 27), p, c, 0.6, parent=root))
        for side in (-1, 1):  # floods under the deck edge, onto the columns and the water
            for x in (-37, 0, 37):
                lamps.append(lamp("AREA", (x, side * 42, DECK_LOW), 9000, SODIUM if x else WHITE, 3.0, aim=(x, side * 46, -5), parent=root))
    return root, lamps
