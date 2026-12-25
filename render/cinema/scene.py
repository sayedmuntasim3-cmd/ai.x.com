"""Cinema 3D, step 3: the shot. Blender (Cycles) films the real ground and the computed water.

  python scene.py <spec.json> <ground-dir> <shot-id> <out-dir> [--frames a:b] [--step n] [--size 1920x1080] [--samples 24]

Pure bpy, no GPU. Every frame is independent, so any number of runners can share a shot.
"""
import argparse, json, math, os, sys, time
import bpy
import numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import flood as F
import auto_camera
import seep

FPS = 24


def args():
    p = argparse.ArgumentParser()
    p.add_argument("spec"); p.add_argument("dir"); p.add_argument("shot"); p.add_argument("out")
    p.add_argument("--frames", default=""); p.add_argument("--step", type=int, default=1)
    p.add_argument("--size", default="1920x1080"); p.add_argument("--samples", type=int, default=24)
    return p.parse_args()


# ---------------------------------------------------------------- meshes
def grid(name, x, y, z, uv, mat, attrs=None, keep=None, faces=None):
    """A height field as a mesh: x, y, z are (ny, nx); keep drops the faces outside a mask."""
    ny, nx = z.shape
    idx = np.arange(nx * ny, dtype=np.int32).reshape(ny, nx)
    q = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4)
    if keep is not None:
        q = q[(keep[:-1, :-1] | keep[:-1, 1:] | keep[1:, 1:] | keep[1:, :-1]).ravel()]
    if faces is not None:
        q = q[faces.ravel()]
    m = bpy.data.meshes.new(name)
    m.vertices.add(nx * ny); m.loops.add(q.size); m.polygons.add(len(q))
    m.vertices.foreach_set("co", np.stack([x, y, z], -1).astype(np.float32).ravel())
    m.loops.foreach_set("vertex_index", q.ravel())
    m.polygons.foreach_set("loop_start", np.arange(0, q.size, 4, dtype=np.int32))
    if uv is not None:
        l = m.uv_layers.new(name="uv")
        l.data.foreach_set("uv", np.stack(uv, -1).reshape(-1, 2)[q.ravel()].astype(np.float32).ravel())
    m.polygons.foreach_set("use_smooth", np.ones(len(q), bool))
    m.materials.append(mat)
    for k, v in (attrs or {}).items():
        put(m, k, v)
    m.update()
    o = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(o)
    return o


def put(m, k, v):
    vec = v.ndim == 3
    a = m.attributes.get(k) or m.attributes.new(k, "FLOAT_VECTOR" if vec else "FLOAT", "POINT")
    a.data.foreach_set("vector" if vec else "value", v.astype(np.float32).ravel())


def move(o, z):
    m = o.data
    co = np.empty(len(m.vertices) * 3, np.float32)
    m.vertices.foreach_get("co", co)
    co[2::3] = z.astype(np.float32).ravel()
    m.vertices.foreach_set("co", co)
    m.update()


# ---------------------------------------------------------------- materials
class Nodes:
    """A thin hand over Blender's node trees, so a material reads as a formula."""
    def __init__(self, tree):
        self.t = tree
        tree.nodes.clear()

    def n(self, kind, **kw):
        node = self.t.nodes.new(kind)
        inputs = kw.pop("i", {})
        for k, v in kw.items():
            setattr(node, k, v)
        for k, v in inputs.items():
            self.link(v, node.inputs[k])
        return node

    def link(self, v, sock):
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, sock)
        elif isinstance(v, bpy.types.Node):
            self.t.links.new(v.outputs[0], sock)
        else:
            sock.default_value = v

    def math(self, op, a, b=0.0, c=0.0, clamp=False):
        return self.n("ShaderNodeMath", operation=op, use_clamp=clamp, i={0: a, 1: b, 2: c}).outputs[0]

    def vec(self, op, a, b=(0, 0, 0)):
        return self.n("ShaderNodeVectorMath", operation=op, i={0: a, 1: b}).outputs[0]

    def mix(self, f, a, b):
        m = self.n("ShaderNodeMix", data_type="RGBA")
        self.link(f, m.inputs[0]); self.link(a, m.inputs[6]); self.link(b, m.inputs[7])
        return m.outputs[2]

    def attr(self, name, vec=False):
        return self.n("ShaderNodeAttribute", attribute_name=name).outputs["Vector" if vec else "Fac"]

    def noise(self, at, scale, detail=6.0, rough=0.55):
        return self.n("ShaderNodeTexNoise", i={"Vector": at, "Scale": scale, "Detail": detail, "Roughness": rough}).outputs[0]

    def step(self, x, a, b):
        return self.n("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP", i={0: x, 1: a, 2: b, 3: 0.0, 4: 1.0}).outputs[0]


def finish(k, shader, look):
    """The air between the lens and the ground: distance haze, thicker low down. No noise, no volume cost."""
    cam, path = k.n("ShaderNodeCameraData"), k.n("ShaderNodeLightPath")
    d = k.math("DIVIDE", cam.outputs["View Distance"], look["haze"])
    f = k.math("SUBTRACT", 1.0, k.math("EXPONENT", k.math("MULTIPLY", d, -1.0)))
    f = k.math("MULTIPLY", f, look.get("hazeMax", 0.93))
    f = k.math("MULTIPLY", f, path.outputs["Is Camera Ray"])
    e = k.n("ShaderNodeEmission", i={"Color": (*look["hazeColor"], 1), "Strength": look.get("hazeStrength", 1.0)})
    m = k.n("ShaderNodeMixShader", i={0: f, 1: shader, 2: e})
    k.n("ShaderNodeOutputMaterial", i={"Surface": m})


def ground_mat(name, image, look, near):
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    k = Nodes(mat.node_tree)
    pos = k.n("ShaderNodeNewGeometry")
    img = k.n("ShaderNodeTexImage", interpolation="Cubic", extension="EXTEND"); img.image = bpy.data.images.load(image)
    k.link(k.n("ShaderNodeUVMap", uv_map="uv"), img.inputs[0])
    # The photograph was lit by its own noon; a little less contrast and more warmth lets our sun do the lighting.
    col = k.n("ShaderNodeHueSaturation", i={"Saturation": look.get("sat", 1.12), "Value": look.get("albedo", 0.78), "Color": img}).outputs[0]
    bump, img_col = None, col
    if near:
        P = pos.outputs["Position"]
        fine, mid = k.noise(P, 0.9, 5), k.noise(P, 0.11, 8, 0.62)
        slope = k.n("ShaderNodeSeparateXYZ", i={0: pos.outputs["Normal"]}).outputs["Z"]
        steep = k.math("SUBTRACT", 1.0, k.step(slope, 0.62, 0.84))
        def scan(name, metres, gain=1.0):
            """A photographed surface (Poly Haven, CC0), laid at its real size on any slope."""
            q = k.n("ShaderNodeTexImage", projection="BOX", projection_blend=0.35)
            q.image = bpy.data.images.load(os.path.join(os.path.dirname(image), f"tx_{name}.jpg"), check_existing=True)
            k.link(k.vec("DIVIDE", P, (metres,) * 3), q.inputs[0])
            return k.n("ShaderNodeHueSaturation", i={"Value": gain, "Color": q}).outputs[0]

        broad = k.noise(P, 0.017, 6, 0.6)
        # A photograph from above has almost no pixels on a cliff, so a cliff gets scanned rock.
        rock = k.mix(k.step(broad, 0.42, 0.58), scan("rock_face_03", 46, 0.75), scan("dry_riverbed_rock", 31, 0.9))
        rock = k.mix(k.step(k.noise(k.vec("MULTIPLY", P, (0.02, 0.02, 0.4)), 1.0, 7, 0.65), 0.42, 0.66), rock, (0.05, 0.042, 0.036, 1))
        col = k.mix(k.math("MULTIPLY", steep, 0.85), col, rock)
        # Close to the lens the aerial photograph runs out of pixels: scanned ground adds what it cannot see.
        grain = k.n("ShaderNodeRGBToBW", i={0: scan("coast_sand_rocks_02", 14)}).outputs[0]
        col = k.n("ShaderNodeMix", data_type="RGBA", blend_type="MULTIPLY"); m = col
        k.link(0.75, m.inputs[0]); k.link(k.mix(k.math("MULTIPLY", steep, 0.85), img_col, rock), m.inputs[6])
        g3 = k.math("ADD", 0.45, k.math("MULTIPLY", grain, 6.0)); k.link(k.n("ShaderNodeCombineXYZ", i={0: g3, 1: g3, 2: g3}), m.inputs[7]); col = m.outputs[2]
        # The embankment: compacted gravel, weathered in patches, paler where trucks ran.
        stone = k.mix(k.step(k.noise(P, 0.06, 6, 0.65), 0.3, 0.7), scan("gravel_ground_01", 23, 0.62), scan("gravel_ground_01", 9, 0.8))
        earth = k.mix(0.5, k.n("ShaderNodeHueSaturation", i={"Saturation": 0.55, "Color": stone}).outputs[0], k.mix(broad, (0.17, 0.145, 0.115, 1), (0.31, 0.275, 0.225, 1)))
        # Built in level lifts: faint lines that follow the height, as on every rolled embankment.
        lift = k.noise(k.vec("MULTIPLY", P, (0.004, 0.004, 0.55)), 1.0, 5, 0.7)
        earth = k.mix(k.math("MULTIPLY", k.step(lift, 0.44, 0.66), 0.24), earth, (0.105, 0.09, 0.07, 1))
        col = k.mix(k.attr("dam"), col, earth)
        raw = k.mix(k.noise(k.vec("MULTIPLY", P, (0.05, 0.05, 0.5)), 1.0, 8, 0.7), (0.07, 0.04, 0.022, 1), (0.25, 0.155, 0.088, 1))
        col = k.mix(k.attr("cut"), col, raw)
        rough = k.math("ADD", k.math("MULTIPLY", mid, 2.6), k.math("MULTIPLY", fine, 0.55))
        bump = k.n("ShaderNodeBump", i={"Strength": 0.55, "Distance": 1.0, "Height": rough}).outputs[0]
        col = k.mix(k.math("MULTIPLY", k.attr("wet"), 0.65), col, (0.035, 0.024, 0.016, 1))
    b = k.n("ShaderNodeBsdfPrincipled", i={"Base Color": col, "Roughness": 0.92, "Specular IOR Level": 0.2})
    if bump:
        k.link(bump, b.inputs["Normal"])
    finish(k, b.outputs[0], look)
    return mat


def water_mat(look):
    mat = bpy.data.materials.new("water"); mat.use_nodes = True
    k = Nodes(mat.node_tree)
    P = k.n("ShaderNodeNewGeometry").outputs["Position"]
    foam, mud, speed, w = k.attr("foam"), k.attr("mud"), k.attr("speed"), k.attr("blend")
    pair = []
    for d in ("d0", "d1"):  # the texture rides the current; two copies fade in and out so neither ever stretches
        at = k.vec("SUBTRACT", P, k.attr(d, True))
        big, small = k.noise(at, 0.05, 9, 0.66), k.noise(at, 0.42, 7, 0.7)
        streak = k.noise(at, 0.17, 10, 0.76)
        pair.append((big, small, streak))
    big, small, streak = (k.math("ADD", k.math("MULTIPLY", a, k.math("SUBTRACT", 1.0, w)), k.math("MULTIPLY", b, w)) for a, b in zip(*pair))
    still = k.noise(k.vec("ADD", P, k.attr("drift", True)), 0.22, 6, 0.6)
    fast = k.step(speed, 1.0, 9.0)
    pattern = k.math("ADD", k.math("MULTIPLY", streak, 0.65), k.math("MULTIPLY", small, 0.35))
    edge = k.math("SUBTRACT", 0.79, k.math("MULTIPLY", foam, 0.29))
    white = k.step(pattern, k.math("SUBTRACT", edge, 0.05), k.math("ADD", edge, 0.09))
    white = k.math("MULTIPLY", white, k.step(foam, 0.02, 0.3))
    body = k.mix(mud, (0.012, 0.034, 0.036, 1), k.mix(big, (0.040, 0.023, 0.012, 1), (0.165, 0.100, 0.053, 1)))
    col = k.mix(white, body, (0.66, 0.56, 0.44, 1))
    h = k.math("ADD", k.math("MULTIPLY", k.math("ADD", k.math("MULTIPLY", big, 5.5), k.math("ADD", k.math("MULTIPLY", streak, 2.4), k.math("MULTIPLY", small, 1.1))), fast), k.math("MULTIPLY", still, 0.10))
    bump = k.n("ShaderNodeBump", i={"Strength": 0.85, "Distance": 1.0, "Height": h}).outputs[0]
    rough = k.math("ADD", 0.07, k.math("MULTIPLY", k.math("MAXIMUM", white, k.math("MULTIPLY", mud, 0.42)), 0.62))
    b = k.n("ShaderNodeBsdfPrincipled", i={"Base Color": col, "Roughness": rough, "IOR": 1.33, "Normal": bump})
    finish(k, b.outputs[0], look)
    return mat


def spray_mat(look):
    mat = bpy.data.materials.new("spray"); mat.use_nodes = True
    k = Nodes(mat.node_tree)
    c = (*look.get("spray", [0.60, 0.49, 0.37]), 1)
    s = k.n("ShaderNodeAddShader", i={0: k.n("ShaderNodeBsdfDiffuse", i={"Color": c}), 1: k.n("ShaderNodeBsdfTranslucent", i={"Color": (c[0] * .35, c[1] * .35, c[2] * .35, 1)})})
    finish(k, s.outputs[0], look)
    return mat


# ---------------------------------------------------------------- the shot
def ease(t):
    return t * t * (3 - 2 * t)


def camera_at(keys, t):
    """Keys: [second, x, y, z, target x, y, z, lens]. A smooth curve through them (Catmull-Rom), never a jerk."""
    k = np.array(keys, float)
    if len(k) == 1:
        return k[0, 1:]
    i = int(np.clip(np.searchsorted(k[:, 0], t, "right") - 1, 0, len(k) - 2))
    s = np.clip((t - k[i, 0]) / (k[i + 1, 0] - k[i, 0]), 0, 1)
    if len(k) == 2:
        s = 0.35 * ease(s) + 0.65 * s
        return k[0, 1:] * (1 - s) + k[1, 1:] * s
    p0, p1, p2, p3 = k[max(i - 1, 0), 1:], k[i, 1:], k[i + 1, 1:], k[min(i + 2, len(k) - 1), 1:]
    return 0.5 * (2 * p1 + (p2 - p0) * s + (2 * p0 - 5 * p1 + 4 * p2 - p3) * s ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * s ** 3)


def world(hdri, look):
    w = bpy.data.worlds.new("sky"); bpy.context.scene.world = w; w.use_nodes = True
    k = Nodes(w.node_tree)
    m = k.n("ShaderNodeMapping", i={"Vector": k.n("ShaderNodeTexCoord").outputs["Generated"], "Rotation": (0, 0, math.radians(look.get("turn", 0)))})
    e = k.n("ShaderNodeTexEnvironment", i={0: m}); e.image = bpy.data.images.load(hdri)
    b = k.n("ShaderNodeBackground", i={"Color": e, "Strength": look.get("sky", 1.0)})
    k.n("ShaderNodeOutputWorld", i={"Surface": b})


class Spray:
    """Drops thrown up where the water is fast and broken; each flies its own arc."""
    def __init__(self, n, seed):
        self.p = np.zeros((n, 3), np.float32); self.p[:, 2] = -1e4
        self.v = np.zeros((n, 3), np.float32)
        self.r = np.zeros(n, np.float32)
        self.g = np.random.default_rng(seed); self.at = 0

    def step(self, dt, X, Y, top, st, rate):
        self.v[:, 2] -= 9.81 * dt; self.v *= 1 - 0.35 * dt; self.p += self.v * dt
        w = (st["foam"] ** 2 * (st["speed"] - 9).clip(0, 25) ** 1.8 * (st["h"] > 0.4) * st["below"]).ravel().astype(np.float64)
        tot = w.sum()
        if tot < 1: return
        m = int(min(rate * dt * min(1, tot / 4000), len(self.r) // 8))
        c = self.g.choice(len(w), m, p=w / tot)
        k = (self.at + np.arange(m)) % len(self.r); self.at += m
        j = self.g.random((m, 2)) - 0.5
        self.p[k] = np.stack([X.ravel()[c] + j[:, 0] * 5, Y.ravel()[c] + j[:, 1] * 5, top.ravel()[c] + 0.2], -1)
        up = np.abs(self.g.normal(0, 1, m)) * (1.5 + 0.22 * st["speed"].ravel()[c])
        self.v[k] = np.stack([st["u"].ravel()[c] * self.g.uniform(.6, 1.25, m) + self.g.normal(0, 1.6, m), st["v"].ravel()[c] * self.g.uniform(.6, 1.25, m) + self.g.normal(0, 1.6, m), up], -1)
        self.r[k] = 0.025 + 0.07 * self.g.random(m) ** 4


class Mist:
    """The cloud a falling lake throws up: soft balls that grow, drift with the wind and thin out."""
    def __init__(self, n, seed, wind):
        self.p = np.zeros((n, 3), np.float32); self.p[:, 2] = -1e4
        self.v = np.zeros((n, 3), np.float32); self.age = np.full(n, 99.0, np.float32); self.big = np.ones(n, np.float32)
        self.g = np.random.default_rng(seed); self.at = 0; self.w = np.array([*wind, 1.2], np.float32)

    def step(self, dt, X, Y, top, st, rate):
        self.age += dt; self.v += (self.w - self.v) * min(1, 0.7 * dt); self.p += self.v * dt
        w = (st["foam"] ** 1.5 * (st["speed"] - 9).clip(0, 25) ** 2 * (st["h"] > 0.6) * st["below"]).ravel().astype(np.float64)
        tot = w.sum()
        if tot < 1: return
        self.at += rate * dt * min(1, tot / 60000); m = int(self.at) - getattr(self, "done", 0)
        if m < 1: return
        k = (getattr(self, "done", 0) + np.arange(m)) % len(self.age); self.done = int(self.at)
        c = self.g.choice(len(w), m, p=w / tot); j = self.g.normal(0, 4, (m, 2))
        self.p[k] = np.stack([X.ravel()[c] + j[:, 0], Y.ravel()[c] + j[:, 1], top.ravel()[c] + 2], -1)
        self.v[k] = np.stack([st["u"].ravel()[c] * .7, st["v"].ravel()[c] * .7, self.g.uniform(2, 9, m)], -1)
        self.age[k] = 0; self.big[k] = self.g.uniform(0.6, 1.5, m)

    def radius(self):
        a = self.age / 7.5
        return np.where(a < 1, self.big * (3.0 + 15 * np.sqrt(a.clip(0, 1))) * np.minimum(1, (1 - a.clip(0, 1)) * 2.2), 0).astype(np.float32)


def points(name, n, mat, volume=None):
    """A cloud of points Blender draws as drops, or as one body of mist (volume = its voxel size)."""
    m = bpy.data.meshes.new(name); m.vertices.add(n); m.attributes.new("rad", "FLOAT", "POINT")
    o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o)
    ng = bpy.data.node_groups.new(name, "GeometryNodeTree")
    for way in ("INPUT", "OUTPUT"): ng.interface.new_socket("Geometry", in_out=way, socket_type="NodeSocketGeometry")
    new, link = ng.nodes.new, ng.links.new
    gi, go, mp, na, mt = new("NodeGroupInput"), new("NodeGroupOutput"), new("GeometryNodeMeshToPoints"), new("GeometryNodeInputNamedAttribute"), new("GeometryNodeSetMaterial")
    na.data_type = "FLOAT"; na.inputs["Name"].default_value = "rad"; mt.inputs["Material"].default_value = mat
    link(gi.outputs[0], mp.inputs["Mesh"]); link(na.outputs["Attribute"], mp.inputs["Radius"])
    last = mp.outputs[0]
    if volume:
        pv = new("GeometryNodePointsToVolume")
        try: pv.resolution_mode = "VOXEL_SIZE"
        except Exception: pv.inputs["Resolution Mode"].default_value = "Size"  # noqa: BLE001 - the newer Blender's name
        pv.inputs["Density"].default_value = 1.0; pv.inputs["Voxel Size"].default_value = volume
        link(last, pv.inputs["Points"]); link(na.outputs["Attribute"], pv.inputs["Radius"]); last = pv.outputs[0]
    link(last, mt.inputs[0]); link(mt.outputs[0], go.inputs[0])
    o.modifiers.new("points", "NODES").node_group = ng
    return o


def place(o, p, r):
    o.data.vertices.foreach_set("co", p.astype(np.float32).ravel()); o.data.attributes["rad"].data.foreach_set("value", r); o.data.update(); o.update_tag()


def mist_mat(look):
    mat = bpy.data.materials.new("mist"); mat.use_nodes = True
    k = Nodes(mat.node_tree)
    P = k.n("ShaderNodeNewGeometry").outputs["Position"]
    d = k.n("ShaderNodeVolumeInfo").outputs["Density"]
    fluff = k.step(k.noise(k.vec("ADD", P, k.n("ShaderNodeCombineXYZ", i={2: 0.0}).outputs[0]), 0.055, 5, 0.6), 0.36, 0.68)
    dens = k.math("MULTIPLY", k.math("MULTIPLY", d, fluff), look.get("mist", 0.03))
    v = k.n("ShaderNodeVolumePrincipled", i={"Color": (*look.get("mistColor", [0.86, 0.78, 0.68]), 1), "Density": dens, "Anisotropy": 0.35})
    k.n("ShaderNodeOutputMaterial", i={"Volume": v})
    return mat


def main():
    a = args()
    s = json.load(open(a.spec))
    shot = next(x for x in s["shots"] if x["id"] == a.shot)
    look = {**s["looks"][shot["look"]], **shot.get("adjust", {})}
    W, H = map(int, a.size.split("x"))
    total = round(shot["seconds"] * FPS)
    f0, f1 = (map(int, a.frames.split(":")) if a.frames else (0, total))
    os.makedirs(a.out, exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    r = sc.render; r.engine = "CYCLES"; r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, 100; r.fps = FPS
    r.use_persistent_data = True
    cy = sc.cycles; cy.device = "CPU"; cy.samples = a.samples; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.04
    cy.use_denoising = True; cy.denoiser = "OPENIMAGEDENOISE"; cy.max_bounces = 3; cy.diffuse_bounces = 1; cy.glossy_bounces = 2; cy.transmission_bounces = 2; cy.transparent_max_bounces = 8
    cy.volume_bounces = 0; cy.sample_clamp_indirect = 4; cy.caustics_reflective = cy.caustics_refractive = False
    sc.view_settings.view_transform = "AgX"; sc.view_settings.look = look.get("grade", "AgX - Medium High Contrast"); sc.view_settings.exposure = look.get("exposure", 0)
    r.image_settings.file_format = "PNG"
    world(os.path.join(a.dir, look["hdri"]), look)

    g = np.load(f"{a.dir}/ground.npz"); half, fh = float(g["half"]), float(g["farHalf"])
    if isinstance(shot["camera"], str):  # a place filmed from its name alone finds its own path over its own ground
        shot["camera"] = auto_camera.path(shot["camera"], shot["seconds"], auto_camera.sampler(g["near"], half, g["far"], fh))
    n = 1400
    ax = np.linspace(-half, half, n); X, Y = np.meshgrid(ax, ax)
    nat = F.sample(g["near"], half, X, Y); z, dam = F.with_dam(s, nat, X, Y)
    A, C = F.dam_axes(s, X, Y) if "dam" in s else (X, Y)
    from scipy.ndimage import map_coordinates
    sn = int(2 * half / s.get("sim", {}).get("cell", 2.5))
    rough0 = F.breach_rough(sn)
    q = (ax + half) / (2 * half) * sn - 0.5
    rough = map_coordinates(rough0, np.meshgrid(q, q, indexing="ij"), order=1, mode="nearest")
    uv = ((X + half) / (2 * half), (Y + half) / (2 * half))
    # Only the ground round the breach changes, so only that patch is rebuilt for each frame; the hills are built once.
    near_m, o0 = ground_mat("near", f"{a.dir}/near.jpg", look, True), np.zeros_like(z)
    patch = None
    live = "breach" in s and "simAt" in shot
    hole = np.zeros_like(z, bool)
    if live:
        d, b = s["dam"], s["breach"]; un = math.hypot(*d["bearing"])
        bx, by = d["a"][0] + d["bearing"][0] / un * b["at"], d["a"][1] + d["bearing"][1] / un * b["at"]
        r0 = b["width1"] / 2 + 190
        i0, i1 = np.searchsorted(ax, [by - r0, by + r0]); j0, j1 = np.searchsorted(ax, [bx - r0, bx + r0])
        i0, i1, j0, j1 = max(0, i0), min(n - 1, i1), max(0, j0), min(n - 1, j1)
        hole[i0 + 2:i1 - 1, j0 + 2:j1 - 1] = True
        ay, axx = np.linspace(ax[i0], ax[i1], (i1 - i0) * 2 + 1), np.linspace(ax[j0], ax[j1], (j1 - j0) * 2 + 1)
        PX, PY = np.meshgrid(axx, ay); pn = F.sample(g["near"], half, PX, PY); pz, pd = F.with_dam(s, pn, PX, PY); PA, PC = F.dam_axes(s, PX, PY)
        e = np.zeros_like(pz); e[:2], e[-2:], e[:, :2], e[:, -2:] = 1, 1, 1, 1  # the rim runs on a hair under its neighbour: no crack
        pz = pz - e * 0.12
        q = np.meshgrid((ay + half) / (2 * half) * sn - 0.5, (axx + half) / (2 * half) * sn - 0.5, indexing="ij")
        fr = F.smooth_noise(*pz.shape, 5, 21) * 0.06 + F.smooth_noise(*pz.shape, 2, 22) * 0.03
        prough = map_coordinates(rough0, q, order=1, mode="nearest") + fr
        o1 = np.zeros_like(pz)
        patch = grid("patch", PX, PY, pz, ((PX + half) / (2 * half), (PY + half) / (2 * half)), near_m, {"dam": pd, "cut": o1, "wet": o1})
    solid = ~hole
    q4 = solid[:-1, :-1] & solid[:-1, 1:] & solid[1:, 1:] & solid[1:, :-1]
    grid("near", X, Y, z, uv, near_m, {"dam": dam, "cut": o0, "wet": o0}, faces=q4)

    # Out to the horizon, coarser, ducked under the near ground.
    fx = np.linspace(-fh, fh, 900); FX, FY = np.meshgrid(fx, fx)
    fz = F.sample(g["far"], fh, FX, FY)
    inside = np.maximum(np.abs(FX), np.abs(FY)) < half - 40
    far_z = np.where(inside, fz - 160, fz - 1.0)
    grid("far", FX, FY, far_z, ((FX + fh) / (2 * fh), (FY + fh) / (2 * fh)), ground_mat("far", f"{a.dir}/far.jpg", look, False))

    wm = water_mat(look)
    if "reservoir" in s and shot.get("lake", True) and not shot.get("dry"):
        from scipy.ndimage import label
        dz, _ = F.with_dam(s, fz, FX, FY); _, FC = F.dam_axes(s, FX, FY)
        low = (dz < s["reservoir"]) & (FC > 0); lab, _ = label(low)
        cell = 2 * fh / 899; nearlake = (np.abs(FX) < half + 2 * cell) & (np.abs(FY) < half + 2 * cell) & low
        ids = np.bincount(lab[nearlake], minlength=1); lake = lab == int(np.argmax(ids))
        lake &= ~(np.maximum(np.abs(FX), np.abs(FY)) < half - cell)
        o = np.zeros_like(FX)
        grid("lake", FX, FY, np.full_like(FX, s["reservoir"] - 0.05), None, wm, {"foam": o, "mud": o, "speed": o, "blend": o}, keep=lake)

    water = None
    # Water that is no flood: leaks that run down the face or the canyon wall (seep.py).
    leaks, height = [], seep.on_grid(axx, ay, pz) if patch else None
    if patch:  # nothing the leaks paint may end on the patch's own straight edge
        rim = (np.minimum(np.minimum(PX - PX.min(), PX.max() - PX), np.minimum(PY - PY.min(), PY.max() - PY)) / 18).clip(0, 1)
    for i, q in enumerate(shot.get("seeps", []) if patch else []):
        l = seep.Seep(s, q, height, 5 + i)
        under = height(l.x, l.y)
        leaks.append((l, under, grid(f"seep{i}", l.x, l.y, under - 6, None, wm, {k: v for k, v in l.flow(0).items()})))
    dry = shot.get("dry")  # the dam as it stood afterwards: the breach full grown, the lake gone
    if os.path.exists(f"{a.dir}/water/index.json") and "simAt" in shot and not dry:
        N = json.load(open(f"{a.dir}/water/index.json")); ts = np.array(N["t"]); cell, wn = N["cell"], N["n"]
        t0, rate = shot["simAt"], shot.get("speed", 1.0)
        held = {}

        def load(i):
            if i not in held:
                for old in [k for k in held if k < i - 2]: del held[old]
                with np.load(f"{a.dir}/water/{i:05d}.npz") as q: held[i] = {k: q[k].astype(np.float32) for k in q.files}
            return held[i]
        wx = -half + (np.arange(wn) + 0.5) * cell; WX, WY = np.meshgrid(wx, wx)
        wn0 = F.sample(g["near"], half, WX, WY); wz, _ = F.with_dam(s, wn0, WX, WY); WA, WC = F.dam_axes(s, WX, WY)
        from scipy.ndimage import maximum_filter, uniform_filter
        last = int(np.clip(np.searchsorted(ts, t0 + shot["seconds"] * rate + 0.3), 0, len(ts) - 1)); ever = np.zeros_like(wz, bool)
        for i in np.unique(np.linspace(np.searchsorted(ts, t0 - 0.3), last, 12).astype(int)):
            with np.load(f"{a.dir}/water/{i:05d}.npz") as q: ever |= q["h"] > 0.1
        water = grid("water", WX, WY, wz - 5, None, wm, {k: np.zeros_like(wz) for k in ("foam", "mud", "speed", "blend")}, keep=maximum_filter(ever, 21))
        bumps = [F.smooth_noise(wn, wn, c, 40 + c) for c in (3, 7)]
        gridj, gridi = np.meshgrid(np.arange(wn), np.arange(wn), indexing="ij")

        def state(t):
            i = int(np.clip(np.searchsorted(ts, t) - 1, 0, len(ts) - 2)); f = float(np.clip((t - ts[i]) / (ts[i + 1] - ts[i]), 0, 1))
            p, q = load(i), load(i + 1)
            m = {k: p[k] * (1 - f) + q[k] * f for k in ("h", "foam", "speed", "u", "v", "mud")}
            # Between two states the texture keeps riding its current, so it never steps; a restarted copy is invisible then.
            dt = t - ts[i]
            for d in ("d0", "d1"): m[d] = p[d] + np.stack([p["u"], p["v"]]) * dt
            m["phase"] = (float(p["phase"]) + dt / 5.0) % 1.0
            m["blend"] = abs(2 * m["phase"] - 1)
            m["below"] = WC < 25
            m["bed"] = F.breach_bed(s, wz, rough0[:wn, :wn], WA, WC, t, wn0)
            return m

        def surface(m):
            bed, h = m["bed"], m["h"]
            wet = h > np.where(WC > 5, 0.6, np.where(m["speed"] > 2, 0.15, 0.4))
            eta = bed + h
            k = (m["speed"] / 14).clip(0, 1) * np.minimum(h, 9) * 0.16
            for d, w in ((m["d0"], 1 - m["blend"]), (m["d1"], m["blend"])):
                for b, amp in zip(bumps, (0.55, 1.0)):
                    eta = eta + k * w * amp * map_coordinates(b, [gridj - d[1] / cell, gridi - d[0] / cell], order=1, mode="wrap")
            # Past its edge the sheet goes on level for a few cells, so the ground cuts a clean shoreline.
            e = np.where(wet, eta, 0); c = uniform_filter(wet.astype(np.float32), 7)
            around = uniform_filter(e, 7) / np.maximum(c, 1e-3)
            # A calm shore is a level line on the slope: the sheet simply runs on into the bank.
            calm = (WC > 5) & (uniform_filter(m["speed"] * wet, 7) / np.maximum(c, 1e-3) < 2.5) & (around < bed + 0.6)
            past = np.where(calm, around, np.minimum(around, bed - 0.35))
            return np.where(wet, eta, np.where(c > 0.01, past, bed - 6)), wet
        spray = Spray(shot.get("drops", 420000), 7); st_t = max(ts[0], t0 - 5)
        drops = points("spray", len(spray.r), spray_mat(look))
        mist = Mist(2600, 9, shot.get("wind", [3.5, 2.0])); cloud = points("mist", len(mist.age), mist_mat(look), volume=4.0)
        wetmap = np.zeros_like(wz)

    # The haze is an emission seen by the camera only. Without this Cycles takes every triangle for a lamp and sorts
    # four million of them again for each frame (14 s, and noisier light).
    for mat in bpy.data.materials: mat.cycles.emission_sampling = "NONE"

    cam = bpy.data.cameras.new("cam"); co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co); sc.camera = co
    cam.clip_end = 60000; cam.clip_start = 1; cam.sensor_width = 36
    rng = np.random.default_rng(11); wob = [(rng.uniform(.25, 1.1), rng.uniform(0, 6.28)) for _ in range(9)]
    for f in range(f0, f1, a.step):
        T0 = time.time(); t = f / FPS
        c = camera_at(shot["camera"], t)
        sh = shot.get("shake", 0.25)
        w = [sum(math.sin(t * wob[3 * i + j][0] * 6.28 * .55 + wob[3 * i + j][1]) for j in range(3)) / 3 * sh for i in range(3)]
        co.location = Vector(c[0:3]) + Vector((w[0], w[1], w[2])) * 0.6
        dirv = Vector(c[3:6]) + Vector((w[1], w[2], w[0])) * 0.8 - co.location
        co.rotation_euler = dirv.to_track_quat("-Z", "Y").to_euler(); cam.lens = c[6]
        if water:
            T = t0 + t * rate
            while st_t < T - 1e-6:
                dt = min(0.0417, T - st_t); st_t += dt
                m = state(st_t); spray.step(dt, WX, WY, m["bed"] + m["h"], m, shot.get("rate", 95000)); mist.step(dt, WX, WY, m["bed"] + m["h"], m, shot.get("mistRate", 220))
            m = state(T); eta, wet = surface(m); wetmap = np.maximum(wetmap * 0.999, maximum_filter(wet, 5) * 1.0)
            move(water, eta)
            for k in ("foam", "mud", "speed"): put(water.data, k, m[k])
            put(water.data, "blend", np.full_like(wz, m["blend"]))
            for k in ("d0", "d1"): put(water.data, k, np.stack([m[k][0], m[k][1], np.zeros_like(wz)], -1))
            put(water.data, "drift", np.stack([np.full_like(wz, t * .8), np.full_like(wz, t * .5), np.full_like(wz, t * .4)], -1))
            if patch and not leaks:
                nz = F.breach_bed(s, pz, prough, PA, PC, T, pn); move(patch, nz)
                put(patch.data, "cut", ((pz - nz) / 1.5).clip(0, 1))
                put(patch.data, "wet", map_coordinates(np.where(WC < 30, wetmap, 0), [(PY + half) / cell - 0.5, (PX + half) / cell - 0.5], order=1, mode="nearest"))
            place(drops, spray.p, spray.r); place(cloud, mist.p, mist.radius())
        if patch and (leaks or dry):
            T = shot["simAt"] + t * shot.get("speed", 1.0)
            nz = F.breach_bed(s, pz, prough, PA, PC, T, pn); wet, brown = np.zeros_like(pz), np.zeros_like(pz)
            for l, under, o in leaks:
                w1, eaten = l.soak(PX, PY, t); nz = nz - eaten; wet = np.maximum(wet, w1); brown = np.maximum(brown, l.plume(PX, PY, t) * (pd < 0.5) * rim)
                move(o, l.surface(under - l.spec.get("gully", 0.0) * 0.9, t))
                for k, v in l.flow(t).items(): put(o.data, k, v)
            move(patch, nz); put(patch.data, "cut", np.maximum(((pz - nz) / 1.5).clip(0, 1), brown)); put(patch.data, "wet", wet)
        out = f"{a.out}/{f:05d}.png"; r.filepath = out
        if water: cloud.hide_render = bool(os.environ.get("NOMIST"))
        T1 = time.time(); bpy.ops.render.render(write_still=True)
        print(f"frame {f} set {T1 - T0:.1f}s render {time.time() - T1:.1f}s", flush=True)


if __name__ == "__main__":
    main()
