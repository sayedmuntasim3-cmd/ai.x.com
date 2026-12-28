"""Cinema 3D under the sea: the riser, the blowout preventer, the sea floor and the well below it, shown as a cut-open
ocean. True figures (metres): water 4,992 ft = 1,521 m; well 18,360 ft below the rig floor, so about 4,070 m below the
sea floor; riser 21 in; drill pipe 5.5 in; bore 18.75 in; preventer 53 ft = 16.2 m, about 400 tons, with two annular
preventers over a blind shear ram, a casing shear ram and three pipe rams (National Commission report p.92-93, p.131;
Chemical Safety Board executive summary 2016)."""
import math
import bpy
import numpy as np
from mathutils import Vector
from scene import Nodes
import rig as R

FLOOR_Z = -1521.0
RESERVOIR_Z = FLOOR_Z - 4070.0
BOP_TOP = FLOOR_Z + 17.0


def fogged(mat, dist, lift=1.0):
    """Water between the lens and a thing: its own blue, darker the deeper the thing lies."""
    t = mat.node_tree
    out = next(n for n in t.nodes if n.type == "OUTPUT_MATERIAL")
    if not out.inputs["Surface"].is_linked: return mat
    shader = out.inputs["Surface"].links[0].from_socket
    k = Nodes.__new__(Nodes); k.t = t
    cam, path = k.n("ShaderNodeCameraData"), k.n("ShaderNodeLightPath")
    z = k.n("ShaderNodeSeparateXYZ", i={0: k.n("ShaderNodeNewGeometry").outputs["Position"]}).outputs[2]
    f = k.math("SUBTRACT", 1.0, k.math("EXPONENT", k.math("MULTIPLY", cam.outputs["View Distance"], -1.0 / dist)))
    f = k.math("MULTIPLY", f, path.outputs["Is Camera Ray"])
    f = k.math("MULTIPLY", f, k.math("LESS_THAN", z, 0.0))
    col = k.mix(k.step(z, -350.0, 0.0), (0.0022, 0.009, 0.018, 1), (0.007 * lift, 0.040 * lift, 0.075 * lift, 1))
    e = k.n("ShaderNodeEmission", i={"Color": col, "Strength": 1.0})
    k.link(k.n("ShaderNodeMixShader", i={0: f, 1: shader, 2: e}), out.inputs["Surface"])
    return mat


class Sea:
    """What is seen where nothing stands: night sky above the water line, water below. Set each frame by the lens's depth."""
    def __init__(self, fall=None):
        """fall = the water's colour at the top: then it is one smooth fall from that to black, over `self.to` metres."""
        self.to = 1350.0 if fall else 700.0
        w = bpy.data.worlds.new("cut"); bpy.context.scene.world = w; w.use_nodes = True
        k = Nodes(w.node_tree)
        d = k.n("ShaderNodeSeparateXYZ", i={0: k.n("ShaderNodeTexCoord").outputs["Generated"]}).outputs[2]
        self.under = k.n("ShaderNodeValue"); self.deep = k.n("ShaderNodeValue")
        u, deep = self.under.outputs[0], self.deep.outputs[0]
        sky = k.mix(k.step(d, 0.0, 0.5), (0.030, 0.050, 0.085, 1), (0.004, 0.009, 0.022, 1))
        high = k.mix(deep, (0.010, 0.052, 0.095, 1), (0.0022, 0.009, 0.018, 1))
        low = k.mix(deep, (0.006, 0.032, 0.060, 1), (0.0010, 0.004, 0.008, 1))
        water = k.mix(k.step(d, -0.5, 0.45), low, high)
        if fall:  # with shafts of light from the surface, which die as the lens goes down
            ray = k.noise(k.vec("MULTIPLY", k.n("ShaderNodeTexCoord").outputs["Generated"], (22.0, 22.0, 1.6)), 1.0, 3, 0.6)
            shaft = k.math("MULTIPLY", k.math("MULTIPLY", k.step(ray, 0.45, 0.72), k.step(d, -0.6, 0.1)), k.math("MAXIMUM", k.math("SUBTRACT", 1.0, k.math("MULTIPLY", deep, 1.7)), 0.0))
            top = k.mix(deep, (*fall, 1), (0.0003, 0.0012, 0.0028, 1))
            water = k.mix(k.step(d, -0.9, 0.9), k.mix(0.55, top, (0.0002, 0.0008, 0.002, 1)), top)
            water = k.mix(k.math("MULTIPLY", shaft, 0.55), water, (0.08, 0.42, 0.60, 1))
        above = k.math("MULTIPLY", k.math("GREATER_THAN", d, 0.0), k.math("SUBTRACT", 1.0, u))
        k.n("ShaderNodeOutputWorld", i={"Surface": k.n("ShaderNodeBackground", i={"Color": k.mix(above, water, sky), "Strength": 1.0})})

    def at(self, z):
        self.under.outputs[0].default_value = float(np.clip((8.0 - z) / 16.0, 0, 1))
        self.deep.outputs[0].default_value = float(np.clip(-z / self.to, 0, 1) ** (0.6 if self.to > 1000 else 1.0))


def surface(cut=-55.0, far=40000.0):
    """The face of the sea behind the cut, moving, with a bright line where it is cut."""
    nx, ny = 420, 160
    xs = np.sign(np.linspace(-1, 1, nx)) * np.abs(np.linspace(-1, 1, nx)) ** 2.2 * far
    ys = cut + np.linspace(0, 1, ny) ** 2.2 * far
    X, Y = np.meshgrid(xs, ys)
    water = bpy.data.materials.new("surface"); water.use_nodes = True
    k = Nodes(water.node_tree)
    b = k.n("ShaderNodeBsdfPrincipled", i={"Base Color": (0.005, 0.03, 0.05, 1), "Roughness": 0.1, "Emission Color": (0.004, 0.03, 0.05, 1), "Emission Strength": 1.0})
    k.n("ShaderNodeOutputMaterial", i={"Surface": b})
    edge = R.emit("sea-edge", (0.16, 0.55, 0.75), 1.6)
    me = bpy.data.meshes.new("surface"); idx = np.arange(nx * ny).reshape(ny, nx)
    q = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4)
    me.from_pydata(np.stack([X, Y, np.zeros_like(X)], -1).reshape(-1, 3).tolist(), [], q.tolist())
    me.materials.append(water); me.polygons.foreach_set("use_smooth", np.ones(len(q), bool))
    bpy.context.scene.collection.objects.link(bpy.data.objects.new("surface", me))
    lm = bpy.data.meshes.new("line")
    lv = np.stack([np.concatenate([xs, xs]), np.full(2 * nx, cut), np.zeros(2 * nx)], -1)
    lm.from_pydata(lv.tolist(), [], [(i, i + 1, nx + i + 1, nx + i) for i in range(nx - 1)]); lm.materials.append(edge)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new("line", lm))

    def wave(x, y, t):
        return 0.55 * np.sin(x * 0.11 + t * 1.5) + 0.35 * np.sin(x * 0.047 - y * 0.09 + t * 1.1 + 1.0) + 0.2 * np.sin(y * 0.21 + x * 0.19 + t * 2.3)

    def at(t):
        Z = wave(X, Y, t)
        me.vertices.foreach_set("co", np.stack([X, Y, Z], -1).astype(np.float32).ravel()); me.update()
        z = wave(xs, cut, t)
        lv[:nx, 2], lv[nx:, 2] = z - 0.28, z + 0.12
        lm.vertices.foreach_set("co", lv.astype(np.float32).ravel()); lm.update()
    return at


def riser(top=R.FLOOR, bottom=BOP_TOP, shine=0.035):
    """The pipe from the rig to the preventer: joints of about 75 ft bolted flange to flange, the thin choke and kill
    lines beside it. It glows faintly so the eye can follow it through a mile of dark water."""
    steel = R.paint("riser", (0.55, 0.56, 0.55), 0.4, 0.3, wear=0.2, scale=2.0)
    glow = steel.node_tree.nodes["Principled BSDF"]
    glow.inputs["Emission Color"].default_value = (0.35, 0.55, 0.7, 1); glow.inputs["Emission Strength"].default_value = shine
    dark = R.paint("flange", (0.62, 0.36, 0.03), 0.45, 0.2, wear=0.3, scale=2.0)
    b = R.Builder("riser")
    b.tube(steel, (0, 0, bottom), (0, 0, top), 0.267, 16)
    for x in (-0.55, 0.55): b.tube(steel, (x, 0, bottom), (x, 0, top), 0.06, 8)
    for z in np.arange(bottom + 3.0, top, 22.86):
        b.tube(dark, (0, 0, z), (0, 0, z + 0.45), 0.52, 16, caps=True)
        b.box(dark, (-0.66, -0.09, z + 0.12), (0.66, 0.09, z + 0.33))
    b.make()


def rock(name, colour, grain, rough=0.85, bump=0.35, scale=0.35, beds=0.0):
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    k = Nodes(mat.node_tree); P = k.n("ShaderNodeNewGeometry").outputs["Position"]
    bed = k.noise(k.vec("MULTIPLY", P, (0.12, 0.12, 1.0)), scale * 0.35, 8, 0.7)
    fine = k.noise(P, scale * 7, 6, 0.7)
    col = k.mix(k.step(bed, 0.42, 0.6), (*colour, 1), (*grain, 1))
    col = k.mix(k.math("MULTIPLY", k.step(fine, 0.55, 0.75), 0.6), col, tuple(c * 0.4 for c in colour) + (1,))
    height = k.math("ADD", k.noise(P, scale, 8, 0.65), k.math("MULTIPLY", bed, 1.5))
    if beds:  # what a lens hundreds of metres off can still see: laminae that sag and swell, and broad stains
        warp = k.math("MULTIPLY", k.math("SUBTRACT", k.noise(P, 0.012, 4, 0.6), 0.5), 60.0)
        z = k.math("ADD", k.n("ShaderNodeSeparateXYZ", i={0: P}).outputs[2], warp)
        for every, share, dark in ((31.0, 0.8, 0.3), (11.0, 0.7, 2.4), (4.3, 0.55, 0.4)):
            band = k.noise(k.n("ShaderNodeCombineXYZ", i={0: k.math("MULTIPLY", z, 1.0 / every)}).outputs[0], 1.0, 2, 0.5)
            col = k.mix(k.math("MULTIPLY", k.step(band, 0.5, 0.58), share * beds), col, tuple(c * dark for c in colour) + (1,))
            height = k.math("ADD", height, k.math("MULTIPLY", k.step(band, 0.5, 0.54), 2.0 * beds))
        col = k.mix(k.math("MULTIPLY", k.step(k.noise(P, 0.028, 6, 0.65), 0.45, 0.68), 0.6 * beds), col, tuple(c * 0.3 for c in colour) + (1,))
    b = k.n("ShaderNodeBsdfPrincipled", i={"Base Color": col, "Roughness": rough, "Specular IOR Level": 0.2,
            "Normal": k.n("ShaderNodeBump", i={"Strength": bump, "Distance": 0.8 + 3.0 * beds, "Height": height}).outputs[0]})
    k.n("ShaderNodeOutputMaterial", i={"Surface": b})
    return mat


def seabed(half=900.0, far=2500.0, seed=4, front=-7.0):
    """Soft grey-brown mud, gently uneven, behind the cut."""
    from scipy.ndimage import zoom
    g = np.random.default_rng(seed)
    nx, ny = 500, 400
    xs = np.sign(np.linspace(-1, 1, nx)) * np.abs(np.linspace(-1, 1, nx)) ** 2 * half
    ys = front + np.linspace(0, 1, ny) ** 2 * far
    X, Y = np.meshgrid(xs, ys)
    lump = zoom(g.random((30, 30)), (ny / 30, nx / 30), order=3) * 1.6 + zoom(g.random((140, 140)), (ny / 140, nx / 140), order=3) * 0.35
    near = np.clip((np.hypot(X, Y) - 4) / 20, 0, 1)
    Z = FLOOR_Z + (lump - 0.9) * near - 0.3
    mud = rock("mud", (0.16, 0.135, 0.10), (0.24, 0.20, 0.15), 0.95, 0.5, 1.2)
    me = bpy.data.meshes.new("seabed"); idx = np.arange(nx * ny).reshape(ny, nx)
    q = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4)
    me.from_pydata(np.stack([X, Y, Z], -1).reshape(-1, 3).tolist(), [], q.tolist()); me.materials.append(mud)
    me.polygons.foreach_set("use_smooth", np.ones(len(q), bool))
    bpy.context.scene.collection.objects.link(bpy.data.objects.new("seabed", me))
    # the broken edge of the cut leans back to the rock behind it, so no black slot opens between the two
    ap = bpy.data.meshes.new("apron")
    av = np.concatenate([np.stack([X[0], Y[0], Z[0]], -1), np.stack([X[0], np.full(nx, 0.02), np.full(nx, FLOOR_Z - 7.0)], -1)])
    ap.from_pydata(av.tolist(), [], [(i, nx + i, nx + i + 1, i + 1) for i in range(nx - 1)])
    ap.materials.append(rock("mud-edge", (0.14, 0.115, 0.085), (0.21, 0.175, 0.13), 0.95, 0.9, 0.9))
    bpy.context.scene.collection.objects.link(bpy.data.objects.new("apron", ap))
    return X, Y, Z


def snow(centres, n, seed, size=(0.006, 0.02)):
    """Marine snow: the specks that show the lens is moving through water. centres = [(lo, hi, count)]."""
    from scene import points, place
    g = np.random.default_rng(seed)
    p = np.concatenate([g.uniform(lo, hi, (c, 3)) for lo, hi, c in centres]).astype(np.float32)
    mat = R.emit("speck", (0.35, 0.5, 0.6), 0.35)
    o = points("snow", len(p), mat)
    r = (size[0] + (size[1] - size[0]) * g.random(len(p)) ** 3).astype(np.float32)
    ph = g.uniform(0, 6.28, (len(p), 3)).astype(np.float32)

    def at(t):
        place(o, p + 0.12 * np.sin(ph + t * 0.7) - np.array((0, 0, 0.15 * t), np.float32), r)
    return at


def bop(lamps=True):
    """The preventer on its wellhead: five storeys of valves in a frame."""
    yellow = R.paint("bop-yellow", (0.60, 0.38, 0.03), 0.55, 0.1, wear=0.45, scale=1.4)
    body = R.paint("bop-body", (0.10, 0.11, 0.12), 0.45, 0.5, wear=0.5, scale=1.8)
    ram = R.paint("bop-ram", (0.42, 0.07, 0.035), 0.5, 0.2, wear=0.45, scale=1.6)
    steel = R.paint("bop-steel", (0.34, 0.35, 0.36), 0.35, 0.7, wear=0.4, scale=2.5)
    blue = R.paint("pod-blue", (0.02, 0.09, 0.45), 0.4, 0.1, wear=0.2, scale=2.0)
    gold = R.paint("pod-yellow", (0.80, 0.55, 0.02), 0.4, 0.1, wear=0.2, scale=2.0)
    b = R.Builder("bop"); z = FLOOR_Z
    b.tube(steel, (0, 0, z - 1.0), (0, 0, z + 1.2), 0.75, 24, caps=True)      # wellhead
    b.tube(body, (0, 0, z + 1.2), (0, 0, z + 2.6), 1.05, 24, caps=True)       # its connector
    levels = [z + 2.7 + i * 1.62 for i in range(5)]                            # three pipe rams, casing shear, blind shear
    for i, h in enumerate(levels):
        b.box(body, (-1.25, -1.15, h), (1.25, 1.15, h + 1.3))
        for s in (-1, 1):
            b.tube(ram, (s * 1.25, 0, h + 0.65), (s * 2.3, 0, h + 0.65), 0.58, 20, caps=True)
            b.tube(steel, (s * 2.3, 0, h + 0.65), (s * 2.75, 0, h + 0.65), 0.30, 16, caps=True)
            b.tube(ram, (s * 2.75, 0, h + 0.65), (s * 2.95, 0, h + 0.65), 0.42, 16, caps=True)
            for a in range(8):
                c, q = math.cos(a * math.pi / 4) * 0.5, math.sin(a * math.pi / 4) * 0.5
                b.tube(steel, (s * 1.25, c, h + 0.65 + q), (s * 1.42, c, h + 0.65 + q), 0.07, 8, caps=True)
        b.tube(steel, (0, 0, h + 1.3), (0, 0, h + 1.62), 0.72, 24, caps=True)
    top = levels[-1] + 1.62
    for h in (top, top + 2.2):                                                  # the two annular preventers
        b.tube(body, (0, 0, h), (0, 0, h + 0.3), 1.25, 28, caps=True); b.tube(yellow, (0, 0, h + 0.3), (0, 0, h + 1.7), 1.12, 28, caps=True)
        b.tube(body, (0, 0, h + 1.7), (0, 0, h + 2.0), 1.25, 28, caps=True)
    b.tube(steel, (0, 0, top + 4.2), (0, 0, z + 15.0), 0.62, 20, caps=True)    # flex joint and riser adapter
    b.tube(body, (0, 0, z + 15.0), (0, 0, BOP_TOP), 0.42, 20, caps=True)
    for x, m in ((-1.9, blue), (1.9, gold)):                                    # the two control pods
        b.box(m, (x - 0.55, -0.55, top + 0.3), (x + 0.55, 0.55, top + 2.1)); b.box(steel, (x - 0.62, -0.62, top + 2.1), (x + 0.62, 0.62, top + 2.3))
    for x in (-2.6, 2.6):                                                       # choke and kill lines down the side
        b.tube(steel, (x * 0.62, -0.95, z + 2.0), (x * 0.62, -0.95, top + 4.0), 0.09, 10)
        b.tube(steel, (x * 0.62, -0.95, top + 4.0), (x * 0.21, 0, z + 14.8), 0.08, 10)
    for x in (-3.1, 3.1):                                                       # the guard frame
        for y in (-2.2, 2.2): b.tube(yellow, (x, y, z), (x, y, top + 0.2), 0.16, 10, caps=True)
    for h in (z + 0.2, z + 6.4, top + 0.2):
        for y in (-2.2, 2.2): b.tube(yellow, (-3.1, y, h), (3.1, y, h), 0.13, 8)
        for x in (-3.1, 3.1): b.tube(yellow, (x, -2.2, h), (x, 2.2, h), 0.13, 8)
    for x in (-3.1, 3.1): b.tube(yellow, (x, -2.2, z + 0.2), (x, 2.2, z + 6.4), 0.09, 6); b.tube(yellow, (x, 2.2, z + 6.4), (x, -2.2, top), 0.09, 6)
    for x in (-2.4, 2.4):
        for y in (-1.8, 1.8): b.tube(yellow, (x, y, top + 0.2), (x * 0.4, y * 0.4, top + 4.4), 0.11, 8)
    for y in (-1.8, 1.8): b.tube(yellow, (-1.0, y * 0.4, top + 4.4), (1.0, y * 0.4, top + 4.4), 0.11, 8)
    # the small work that makes a real machine: hoses looping down from the pods, pipe runs, valves, bolt rings
    g = np.random.default_rng(8)
    hose = R.paint("bop-hose", (0.012, 0.012, 0.014), 0.45, 0.0, wear=0.15, scale=5.0)

    def loop(mat, a, m, c, r, n=14):
        a, m, c = Vector(a), Vector(m), Vector(c)
        pts = [a * (1 - u) ** 2 + m * 2 * u * (1 - u) + c * u * u for u in np.linspace(0, 1, n)]
        for q, w_ in zip(pts, pts[1:]): b.tube(mat, q, w_, r, 6)
    for x in (-1.9, 1.9):
        sx = 1 if x > 0 else -1
        for i in range(9):
            y = g.uniform(-0.5, 0.5); h = levels[int(g.integers(0, 5))] + g.uniform(0.2, 1.1)
            loop(hose, (x + g.uniform(-0.4, 0.4), y, top + 0.35), (sx * g.uniform(2.3, 3.5), y - g.uniform(0.3, 1.6), h + g.uniform(-0.4, 2.0)), (sx * 1.28, -g.uniform(0.3, 1.0), h), g.uniform(0.025, 0.055))
    for _ in range(46):
        h = z + g.uniform(1.4, top - z + 3.6); x = g.uniform(-1.3, 1.3); y = -1.22
        b.tube(steel, (x, y, h), (x, y - g.uniform(0.08, 0.3), h), g.uniform(0.05, 0.16), 10, caps=True)
        if g.random() < 0.6: b.tube(steel, (x, y, h), (x, y, h - g.uniform(0.4, 1.6)), 0.035, 6)
        if g.random() < 0.35: b.box(gold if g.random() < 0.5 else body, (x - 0.22, y - 0.16, h - 0.14), (x + 0.22, y + 0.02, h + 0.14))
    for h in [q + 0.02 for q in levels] + [top, top + 2.2, z + 14.6]:
        rad = 1.05 if h < z + 14 else 0.52
        for a in np.linspace(0, 2 * math.pi, 24, endpoint=False):
            b.tube(steel, (rad * math.cos(a), rad * math.sin(a), h - 0.05), (rad * math.cos(a), rad * math.sin(a), h + 0.17), 0.055, 6, caps=True)
    for x in (-3.1, 3.1):  # gusset plates where the frame's members meet
        for y in (-2.2, 2.2):
            for h in (z + 0.2, z + 6.4, top + 0.2): b.box(yellow, (x - 0.24, y - 0.24, h - 0.2), (x + 0.24, y + 0.24, h + 0.2))
    b.make(bevel=("bop-body", "bop-yellow", "pod-blue", "pod-yellow"))


def rov(at, turn=0.0, lamp_power=900.0, aim=(0, 0, FLOOR_Z + 6)):
    """A work robot, for scale and for its light: a float block on an open frame, lamps and one arm."""
    yellow = R.paint("rov-yellow", (0.70, 0.45, 0.02), 0.45, 0.1, wear=0.2, scale=4.0)
    black = R.paint("rov-black", (0.025, 0.027, 0.03), 0.4, 0.3, wear=0.1, scale=4.0)
    white = R.emit("rov-lens", (0.85, 0.93, 1.0), 30.0)
    b = R.Builder("rov")
    b.box(yellow, (-1.1, -0.75, 0.35), (1.1, 0.75, 0.95))
    for x in (-1.05, 1.05):
        for y in (-0.7, 0.7): b.tube(black, (x, y, -0.75), (x, y, 0.35), 0.06, 8)
        b.tube(black, (x, -0.7, -0.75), (x, 0.7, -0.75), 0.07, 8)
    for y in (-0.7, 0.7): b.tube(black, (-1.05, y, -0.75), (1.05, y, -0.75), 0.07, 8)
    b.box(black, (-0.7, -0.5, -0.5), (0.7, 0.5, 0.35))
    for x in (-0.9, 0.9): b.tube(black, (x, 0.75, 0.0), (x, 1.0, 0.0), 0.28, 16, caps=True)
    b.tube(black, (0.5, -0.7, -0.4), (0.8, -1.35, -0.55), 0.07, 8); b.tube(black, (0.8, -1.35, -0.55), (0.45, -1.85, -0.35), 0.055, 8, caps=True)
    for x in (-0.75, 0.75): b.tube(white, (x, -0.77, 0.15), (x, -0.82, 0.15), 0.065, 14, caps=True)
    for x in (-1.22, 1.22):  # thrusters in their rings, hoses, cameras, and the tether that goes up to its ship
        for y in (-0.45, 0.45):
            b.tube(black, (x - 0.14, y, 0.05), (x + 0.14, y, 0.05), 0.24, 16)
            for a in range(4): b.tube(black, (x, y, 0.05), (x, y + 0.22 * math.cos(a * math.pi / 2 + 0.4), 0.05 + 0.22 * math.sin(a * math.pi / 2 + 0.4)), 0.035, 4)
    g = np.random.default_rng(int(abs(at[0]) * 10) + 3)
    for _ in range(16):
        a = Vector((g.uniform(-0.9, 0.9), -0.76, g.uniform(-0.55, 0.3))); c = Vector((g.uniform(-0.9, 0.9), -0.62, g.uniform(-0.5, 0.35)))
        m = (a + c) / 2 + Vector((0, -g.uniform(0.05, 0.35), -g.uniform(0, 0.25)))
        pts = [a * (1 - u) ** 2 + m * 2 * u * (1 - u) + c * u * u for u in np.linspace(0, 1, 9)]
        for q, w_ in zip(pts, pts[1:]): b.tube(black, q, w_, 0.022, 5)
    for x in (-0.35, 0.3): b.tube(black, (x, -0.72, -0.05), (x, -1.02, -0.08), 0.11, 14, caps=True)
    pts = [Vector((0.2 * u + 2.5 * u * u, 1.5 * u * u, 0.95 + 26 * u)) for u in np.linspace(0, 1, 30)]
    for q, w_ in zip(pts, pts[1:]): b.tube(yellow, q, w_, 0.04, 5)
    root = bpy.data.objects.new("rov", None); bpy.context.scene.collection.objects.link(root)
    root.location = at; root.rotation_euler = (0, 0, turn)
    b.make(root)
    d = bpy.data.lights.new("rov-light", "SPOT"); d.energy = lamp_power; d.color = (0.85, 0.93, 1.0); d.spot_size = math.radians(70); d.spot_blend = 0.7; d.shadow_soft_size = 0.15
    l = bpy.data.objects.new("rov-light", d); bpy.context.scene.collection.objects.link(l)
    l.location = Vector(at) + Vector((0, 0, 0.2))
    l.rotation_euler = (Vector(aim) - l.location).to_track_quat("-Z", "Y").to_euler()

    def move(t, base=Vector(at)):
        off = Vector((0.12 * math.sin(t * 0.9), 0.08 * math.sin(t * 0.7 + 1), 0.14 * math.sin(t * 1.3)))
        root.location = base + off; l.location = base + off + Vector((0, 0, 0.2))
        l.rotation_euler = (Vector(aim) - l.location).to_track_quat("-Z", "Y").to_euler()
    return move


def pay_sand():
    """Porous sandstone, drawn large: dark grey-brown grains packed tight, and oil shining only in some of the gaps."""
    mat = bpy.data.materials.new("pay"); mat.use_nodes = True
    k = Nodes(mat.node_tree); P = k.n("ShaderNodeNewGeometry").outputs["Position"]
    Q = k.vec("ADD", P, k.n("ShaderNodeCombineXYZ", i={a: k.math("MULTIPLY", k.noise(k.vec("ADD", P, (37.0 * a, 0, 0)), 0.3, 3, 0.5), 2.2) for a in range(3)}).outputs[0])
    def cells(feature):
        v = k.n("ShaderNodeTexVoronoi", i={"Vector": Q, "Scale": 0.42}); v.feature = feature
        return v
    edge = cells("DISTANCE_TO_EDGE").outputs["Distance"]
    tint = k.n("ShaderNodeSeparateXYZ", i={0: cells("F1").outputs["Color"]}).outputs[0]
    gap = k.math("SUBTRACT", 1.0, k.step(edge, 0.02, 0.11))
    grain = k.mix(tint, (0.075, 0.063, 0.052, 1), (0.24, 0.195, 0.145, 1))
    grain = k.mix(k.step(k.noise(P, 2.2, 6, 0.7), 0.45, 0.7), grain, (0.045, 0.038, 0.032, 1))
    wet = k.math("MULTIPLY", gap, k.step(k.noise(P, 0.11, 3, 0.55), 0.5, 0.62))  # the oil is in patches
    b = k.n("ShaderNodeBsdfPrincipled", i={"Base Color": k.mix(wet, k.mix(gap, grain, (0.012, 0.010, 0.008, 1)), (0.30, 0.10, 0.005, 1)), "Roughness": k.math("SUBTRACT", 0.85, k.math("MULTIPLY", wet, 0.6)),
            "Specular IOR Level": 0.35, "Emission Color": (1.0, 0.40, 0.02, 1), "Emission Strength": k.math("MULTIPLY", wet, 0.75),
            "Normal": k.n("ShaderNodeBump", i={"Strength": 1.0, "Distance": 2.5, "Height": k.math("ADD", k.math("POWER", k.math("MINIMUM", k.math("MULTIPLY", edge, 2.6), 1.0), 0.45), k.math("MULTIPLY", k.noise(P, 1.4, 6, 0.65), 0.25))}).outputs[0]})
    k.n("ShaderNodeOutputMaterial", i={"Surface": b})
    return mat


def melt(mat, y0, dist):
    """A plane that runs off to the back thins away into the water behind it, so it never ends in a hard band."""
    t = mat.node_tree
    out = next(n for n in t.nodes if n.type == "OUTPUT_MATERIAL")
    if not out.inputs["Surface"].is_linked: return
    shader = out.inputs["Surface"].links[0].from_socket
    k = Nodes.__new__(Nodes); k.t = t
    y = k.n("ShaderNodeSeparateXYZ", i={0: k.n("ShaderNodeNewGeometry").outputs["Position"]}).outputs[1]
    f = k.math("SUBTRACT", 1.0, k.math("EXPONENT", k.math("MULTIPLY", k.math("MAXIMUM", k.math("SUBTRACT", y, y0), 0.0), -1.0 / dist)))
    clear = k.n("ShaderNodeBsdfTransparent")
    k.link(k.n("ShaderNodeMixShader", i={0: f, 1: shader, 2: clear.outputs[0]}), out.inputs["Surface"])


def motes(n=2600, box=(90.0, 70.0, 70.0), ahead=60.0, seed=9, big=1.0):
    """Marine snow that is always round the lens: it streams past as the lens falls, so a fall reads as a fall."""
    from scene import points, place
    g = np.random.default_rng(seed)
    box = np.array(box, np.float32)
    p = g.random((n, 3)).astype(np.float32) * box
    o = points("motes", n, R.emit("speck-near", (0.35, 0.5, 0.6), 0.5 * big))
    size = (big * (0.0004 + 0.0012 * g.random(n) ** 3)).astype(np.float32)  # as a share of its distance: specks stay specks

    def at(cam, t):
        c = np.array(cam.location, np.float32)
        fwd = np.array(cam.rotation_euler.to_quaternion() @ Vector((0, 0, -1)), np.float32)
        mid = c + fwd * ahead
        q = mid + (p - np.array((0, 0, 0.3 * t), np.float32) - mid) % box - box / 2
        d = np.linalg.norm(q - c, axis=1)
        place(o, q, np.where((d > 6) & (q[:, 2] < -2), size * d, 0).astype(np.float32))
    return at


def strata():
    """The cut face of the ground under the sea floor, down to the oil: bedded rock, a narrowing steel casing in the
    middle of the hole, and at the bottom the sand that holds oil and gas. Depths are true; no layer is named."""
    tones = [((0.20, 0.17, 0.13), (0.28, 0.24, 0.18)), ((0.11, 0.10, 0.09), (0.17, 0.15, 0.13)), ((0.23, 0.18, 0.12), (0.13, 0.10, 0.08)),
             ((0.08, 0.085, 0.09), (0.14, 0.14, 0.145)), ((0.19, 0.12, 0.08), (0.26, 0.19, 0.12))]
    mats = [rock(f"bed{i}", a, b, 0.9, 0.9, 1.1, beds=1.0) for i, (a, b) in enumerate(tones)]
    oil = pay_sand()
    g = np.random.default_rng(12)
    xs = np.linspace(-1500, 1500, 900)

    def edge(z, wob):
        return z + wob * (np.sin(xs * 0.011 + z) + 0.5 * np.sin(xs * 0.031 + z * 0.3) + 0.25 * np.sin(xs * 0.11 + z * 0.7))

    zs = [FLOOR_Z - 0.6]
    while zs[-1] > RESERVOIR_Z + 190: zs.append(zs[-1] - g.uniform(55, 190))
    zs += [RESERVOIR_Z + 40, RESERVOIR_Z - 45]
    while zs[-1] > RESERVOIR_Z - 500: zs.append(zs[-1] - g.uniform(80, 160))
    b = R.Builder("strata")
    prev = np.full_like(xs, zs[0])
    hole = 0.0
    for i, z in enumerate(zs[1:]):
        now = edge(z, 6.0)
        m = oil if abs(z - (RESERVOIR_Z - 45)) < 1 else mats[(i * 2 + int(g.integers(0, 2))) % len(mats)]
        for side in (-1, 1):  # two walls of the cut, the hole between them
            sel = xs * side > 0.6
            x = np.concatenate([[side * 0.55], xs[sel]]) if side > 0 else np.concatenate([xs[sel], [side * 0.55]])
            top = np.interp(x, xs, prev); low = np.interp(x, xs, now)
            n = len(x)
            v = [(float(a), 0.0, float(c)) for a, c in zip(x, top)] + [(float(a), 0.0, float(c)) for a, c in zip(x, low)]
            b.add(m, v, [(j, n + j, n + j + 1, j + 1) for j in range(n - 1)])
        prev = now
    back = rock("hole", (0.035, 0.028, 0.022), (0.05, 0.04, 0.03), 1.0, 0.5, 2.0)
    b.add(back, [(-0.6, 0.45, FLOOR_Z), (0.6, 0.45, FLOOR_Z), (0.6, 0.45, RESERVOIR_Z - 40), (-0.6, 0.45, RESERVOIR_Z - 40)], [(0, 3, 2, 1)])
    b.make()
    # the casing: strings one inside another, each narrower and deeper, cemented where they end
    steel = R.paint("casing", (0.50, 0.52, 0.53), 0.3, 0.6, wear=0.25, scale=3.0)
    n_ = steel.node_tree.nodes["Principled BSDF"]; n_.inputs["Emission Color"].default_value = (0.3, 0.5, 0.65, 1); n_.inputs["Emission Strength"].default_value = 0.12
    cem = rock("cement", (0.34, 0.34, 0.33), (0.45, 0.45, 0.43), 0.9, 0.5, 3.0)
    c = R.Builder("casing")
    depth = FLOOR_Z - RESERVOIR_Z
    for radius, frac in ((0.46, 0.10), (0.38, 0.30), (0.30, 0.55), (0.23, 0.78), (0.17, 1.005)):
        low = FLOOR_Z - depth * frac
        for side in (-1, 1):  # seen cut: two walls of the pipe
            c.box(steel, (side * radius - 0.025, -0.05, low), (side * radius + 0.025, 0.3, FLOOR_Z))
            c.box(cem, (side * radius + (0.025 if side > 0 else -0.075), -0.02, low), (side * radius + (0.075 if side > 0 else -0.025), 0.3, low + 120))
        for z in np.arange(low, FLOOR_Z, 120.0): c.box(steel, (-radius - 0.05, 0.02, z), (-radius, 0.28, z + 0.6)); c.box(steel, (radius, 0.02, z), (radius + 0.05, 0.28, z + 0.6))
    c.tube(steel, (0, 0.1, RESERVOIR_Z + 3), (0, 0.1, FLOOR_Z), 0.07, 10)  # the drill pipe hung inside
    c.make()


def path(name, pts, colour=(0.45, 0.8, 1.0), strength=2.2):
    """A thin line of light that keeps the same width on screen from any distance: the eye's thread down a true-size
    pipe that would otherwise be thinner than a pixel. pts = [(x, y, z)], top to bottom."""
    pts = np.array(pts, float)
    me = bpy.data.meshes.new(name); n = len(pts)
    me.from_pydata(np.zeros((2 * n, 3)).tolist(), [], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n - 1)])
    mat = R.emit("sea-edge-" + name, colour, strength); me.materials.append(mat)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new(name, me))

    def at(cam_at, wide=0.0011):
        d = np.linalg.norm(pts - np.array(cam_at), axis=1)
        w = np.where(d > 45, (d - 45) * wide, 0)[:, None] * np.array((1.0, 0, 0))
        me.vertices.foreach_set("co", np.stack([pts - w, pts + w], 1).astype(np.float32).ravel()); me.update()
    return at
