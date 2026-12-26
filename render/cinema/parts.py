"""Cinema 3D at sea: what both scene files use (sea.py, more.py): thrown drops, the haze of air and of water."""
import numpy as np
import bpy
from mathutils import Vector
from scene import Nodes, points, place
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


class Liquid:
    """Heavy liquid under pressure: a great many mouthfuls in flight, skinned over (points to volume to mesh) so
    that those which touch run together into one mass with a torn edge, and those that leave it fly as gouts."""
    def __init__(self, mat, mouth, start, groups, seed=5, voxel=0.14, floor=None, name="liquid", tail=8, gap=0.009):
        g = np.random.default_rng(seed)
        cols = {k: [] for k in ("v", "born", "r", "life", "seed")}
        for rate, until, lean, speed, size, life in groups:  # per second, s, radians from upright, m/s, m, s
            n = int(rate * (until - start + life))
            born = np.sort(g.uniform(start - life * 0.0, until, n))
            az = g.uniform(0, 2 * np.pi, n); el = g.uniform(*lean, n); v = g.uniform(*speed, n)
            v = v * np.clip((born - start) * 1.6 + 0.5, 0, 1) * (1 + 0.17 * np.sin(born * 9.0) + 0.1 * np.sin(born * 23.0))
            cols["v"].append(np.stack([v * np.sin(el) * np.cos(az), v * np.sin(el) * np.sin(az), v * np.cos(el)], -1))
            cols["born"].append(born); cols["r"].append(size[0] + (size[1] - size[0]) * g.random(n) ** 2)
            cols["life"].append(np.full(n, life)); cols["seed"].append(g.uniform(0, 6.28, (n, 3)))
        self.c = {k: np.concatenate(v) for k, v in cols.items()}
        # each mouthful is a short tongue: itself and what follows close behind it on the same way, thinning
        base, k = self.c, np.arange(tail)
        self.c = {n_: np.repeat(a, tail, axis=0) for n_, a in base.items()}
        self.c["born"] = self.c["born"] + np.tile(k * gap, len(base["born"]))
        self.c["r"] = self.c["r"] * np.tile(1.0 - 0.75 * (k / tail), len(base["born"]))
        self.mouth, self.floor = np.array(mouth, float), mouth[2] - 1.0 if floor is None else floor
        me = bpy.data.meshes.new(name); me.from_pydata(np.zeros((len(self.c["born"]), 3)).tolist(), [], [])
        me.attributes.new("r", "FLOAT", "POINT")
        self.me = me; o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
        t = bpy.data.node_groups.new(name, "GeometryNodeTree")
        t.interface.new_socket("in", in_out="INPUT", socket_type="NodeSocketGeometry")
        t.interface.new_socket("out", in_out="OUTPUT", socket_type="NodeSocketGeometry")
        add = t.nodes.new
        gin, gout = add("NodeGroupInput"), add("NodeGroupOutput")
        rad = add("GeometryNodeInputNamedAttribute"); rad.data_type = "FLOAT"; rad.inputs["Name"].default_value = "r"
        pts, vol, skin = add("GeometryNodeMeshToPoints"), add("GeometryNodePointsToVolume"), add("GeometryNodeVolumeToMesh")
        vol.inputs["Resolution Mode"].default_value = "Size"; vol.inputs["Voxel Size"].default_value = voxel; vol.inputs["Density"].default_value = 1.0
        skin.inputs["Threshold"].default_value = 0.1
        smooth, paint_ = add("GeometryNodeSetShadeSmooth"), add("GeometryNodeSetMaterial"); paint_.inputs["Material"].default_value = mat
        link = t.links.new
        link(gin.outputs[0], pts.inputs["Mesh"]); link(rad.outputs["Attribute"], pts.inputs["Radius"])
        link(pts.outputs["Points"], vol.inputs["Points"]); link(rad.outputs["Attribute"], vol.inputs["Radius"])
        link(vol.outputs["Volume"], skin.inputs["Volume"]); link(skin.outputs["Mesh"], smooth.inputs["Geometry"])
        link(smooth.outputs["Geometry"], paint_.inputs["Geometry"]); link(paint_.outputs["Geometry"], gout.inputs[0])
        o.modifiers.new("skin", "NODES").node_group = t

    def show(self, t):
        c = self.c
        age = t - c["born"]
        fly = np.clip(age, 0, None) * (1 - 0.1 * np.clip(age, 0, None))
        p = self.mouth + c["v"] * fly[:, None]
        p[:, 2] -= 4.9 * age ** 2
        for f, a in ((0.55, 0.45), (1.4, 0.2), (3.1, 0.08)):  # the air tearing at it: by place, so neighbours go together
            p += a * np.clip(age * 2.0, 0, 1.6)[:, None] * np.sin(p[:, [1, 2, 0]] * f - t * 7.0 * f + f * 11.0)
        r = c["r"] * np.clip((c["life"] - age) / (0.35 * c["life"]), 0, 1) * (1 + 0.35 * np.clip(age, 0, 2))
        live = (age >= 0) & (age < c["life"]) & (p[:, 2] > self.floor)
        r = np.where(live, r, 0.0); p[~live] = self.mouth - (0, 0, 3.0)
        self.me.vertices.foreach_set("co", p.astype(np.float32).ravel())
        self.me.attributes["r"].data.foreach_set("value", r.astype(np.float32))
        self.me.update()


def wet_mat(name, colour, rough=0.14, ripple=9.0):
    """Wet mud: dark, and shining wherever a lamp finds it."""
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    k = Nodes(mat.node_tree); P = k.n("ShaderNodeNewGeometry").outputs["Position"]
    col = k.mix(k.step(k.noise(P, 1.3, 5, 0.6), 0.38, 0.66), tuple(c * 0.45 for c in colour) + (1,), (*colour, 1))
    b = k.n("ShaderNodeBsdfPrincipled", i={"Base Color": col, "Roughness": rough, "Specular IOR Level": 0.8, "Coat Weight": 0.4, "Coat Roughness": 0.08,
            "Normal": k.n("ShaderNodeBump", i={"Strength": 0.5, "Distance": 0.15, "Height": k.noise(P, ripple, 4, 0.6)}).outputs[0]})
    k.n("ShaderNodeOutputMaterial", i={"Surface": b})
    return mat


class Puddle:
    """What has come down, spreading over the floor."""
    def __init__(self, mat, centre, most=13.0, seed=8):
        g = np.random.default_rng(seed)
        th = np.linspace(0, 2 * np.pi, 180, endpoint=False)
        self.edge = 1 + sum(g.uniform(0.04, 0.16) * np.sin(f * th + g.uniform(0, 6.28)) for f in (3, 5, 9, 17))
        self.th, self.c, self.most = th, np.array(centre, float), most
        me = bpy.data.meshes.new("puddle")
        me.from_pydata(np.zeros((len(th) + 1, 3)).tolist(), [], [(len(th), i, (i + 1) % len(th)) for i in range(len(th))])
        me.materials.append(mat); self.me = me
        bpy.context.scene.collection.objects.link(bpy.data.objects.new("puddle", me))

    def show(self, seconds):
        r = self.most * (1 - np.exp(-max(0.0, seconds) * 0.55)) * self.edge
        v = np.concatenate([self.c + np.stack([r * np.cos(self.th), r * np.sin(self.th), 0 * r], -1), self.c[None]])
        self.me.vertices.foreach_set("co", v.astype(np.float32).ravel()); self.me.update()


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


def fog_all(dist, skip=(), lift=1.0):
    for m in bpy.data.materials:
        if m.node_tree and not any(m.name.startswith(s) for s in ("speck", "sea-edge", "rov-lens", "surface", "oil", *skip)):
            D.fogged(m, dist, lift)


def moon(power=1.4, colour=(0.62, 0.76, 1.0), aim=(0.35, 0.8, -0.5), name=None):
    return R.lamp("SUN", (0, 0, 100), power, colour, aim=Vector((0, 0, 100)) + Vector(aim))
