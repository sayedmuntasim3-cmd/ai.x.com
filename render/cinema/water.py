"""Cinema 3D: the open Gulf and the air over it. The swell is Blender's ocean, moved by the clock; far out it is a flat
sheet with the same skin. Distance takes everything into the haze of the night (no volume, no cost)."""
import math
import bpy
from scene import Nodes


def hazed(mat, colour, dist, most=0.9, strength=1.0):
    """Puts the air between the lens and a material already made."""
    t = mat.node_tree
    out = next(n for n in t.nodes if n.type == "OUTPUT_MATERIAL")
    if not out.inputs["Surface"].is_linked: return mat
    shader = out.inputs["Surface"].links[0].from_socket
    k = Nodes.__new__(Nodes); k.t = t
    cam, path = k.n("ShaderNodeCameraData"), k.n("ShaderNodeLightPath")
    f = k.math("SUBTRACT", 1.0, k.math("EXPONENT", k.math("MULTIPLY", cam.outputs["View Distance"], -1.0 / dist)))
    f = k.math("MULTIPLY", k.math("MULTIPLY", f, most), path.outputs["Is Camera Ray"])
    e = k.n("ShaderNodeEmission", i={"Color": (*colour, 1), "Strength": strength})
    k.link(k.n("ShaderNodeMixShader", i={0: f, 1: shader, 2: e}), out.inputs["Surface"])
    return mat


def sea_mat(deep=(0.004, 0.012, 0.018), rough=0.08):
    mat = bpy.data.materials.new("sea"); mat.use_nodes = True
    k = Nodes(mat.node_tree); P = k.n("ShaderNodeNewGeometry").outputs["Position"]
    b = k.n("ShaderNodeBsdfPrincipled", i={"Base Color": (*deep, 1), "Roughness": rough, "IOR": 1.333,
            "Normal": k.n("ShaderNodeBump", i={"Strength": 0.35, "Distance": 0.5, "Height": k.math("ADD", k.noise(P, 0.45, 4), k.math("MULTIPLY", k.noise(P, 1.8, 3), 0.3))}).outputs[0]})
    k.n("ShaderNodeOutputMaterial", i={"Surface": b})
    return mat


def ocean(mat, wind=9.0, height=1.0, res=14, tiles=7, size=200, seed=2):
    """A swell of tiles × tiles, centred on the well, and a flat sheet with a hole under it to the horizon."""
    me = bpy.data.meshes.new("sea"); o = bpy.data.objects.new("sea", me); bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new("sea", "OCEAN")
    m.geometry_mode = "GENERATE"; m.resolution = res; m.viewport_resolution = res; m.spatial_size = size; m.size = 1.0
    m.repeat_x = m.repeat_y = tiles; m.wind_velocity = wind; m.wave_scale = height; m.choppiness = 1.0; m.random_seed = seed
    m.wave_scale_min = 0.4
    me.materials.append(mat)
    half = tiles * size / 2
    o.location = (-half + size / 2, -half + size / 2, 0)
    far = 40000.0
    edge = half - 1.0
    v = [(-far, -far, -0.6), (far, -far, -0.6), (far, far, -0.6), (-far, far, -0.6), (-edge, -edge, -0.6), (edge, -edge, -0.6), (edge, edge, -0.6), (-edge, edge, -0.6)]
    f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    fm = bpy.data.meshes.new("far"); fm.from_pydata(v, [], f); fm.materials.append(mat)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new("far", fm))

    def at(t):
        m.time = 10.0 + t
    return at


def sky(path, strength, turn=0.0, tint=(1, 1, 1)):
    """A photographed sky (Poly Haven, CC0)."""
    w = bpy.data.worlds.new("sky"); bpy.context.scene.world = w; w.use_nodes = True
    k = Nodes(w.node_tree)
    m = k.n("ShaderNodeMapping", i={"Vector": k.n("ShaderNodeTexCoord").outputs["Generated"], "Rotation": (0, 0, math.radians(turn))})
    e = k.n("ShaderNodeTexEnvironment", i={0: m}); e.image = bpy.data.images.load(path)
    col = k.n("ShaderNodeVectorMath", operation="MULTIPLY", i={0: e.outputs[0], 1: tint}).outputs[0]
    k.n("ShaderNodeOutputWorld", i={"Surface": k.n("ShaderNodeBackground", i={"Color": col, "Strength": strength})})
