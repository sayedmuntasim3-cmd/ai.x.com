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
