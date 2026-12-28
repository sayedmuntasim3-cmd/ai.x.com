"""Cinema 3D: a Plume (plume.py) standing in a Blender scene as real volume. The solver's slices lie side by side in one
picture; geometry nodes read it back as a 3D field (no OpenVDB writer is needed)."""
import math
import bpy
import numpy as np


def _atlas(name, nx, ny, nz):
    cols = int(math.ceil(math.sqrt(nz * ny / nx))); rows = int(math.ceil(nz / cols))
    img = bpy.data.images.new(name, cols * (nx + 2), rows * (ny + 2), alpha=True, float_buffer=True)
    img.colorspace_settings.name = "Non-Color"
    return img, cols, rows


def _tree(name, img, n, size, cols, rows, mat):
    nx, ny, nz = n
    t = bpy.data.node_groups.new(name, "GeometryNodeTree")
    t.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    t.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")

    def node(kind, inputs=None, **kw):
        q = t.nodes.new(kind)
        for k, v in kw.items(): setattr(q, k, v)
        for k, v in (inputs or {}).items():
            if isinstance(v, bpy.types.NodeSocket): t.links.new(v, q.inputs[k])
            else: q.inputs[k].default_value = v
        return q

    def m(op, a, b=0.0): return node("ShaderNodeMath", {0: a, 1: b}, operation=op).outputs[0]

    P = node("GeometryNodeInputPosition").outputs[0]
    s = node("ShaderNodeSeparateXYZ", {0: P}).outputs
    w, h, tall = size
    # cell coordinates, half a cell in from the walls
    cx = m("MINIMUM", m("MAXIMUM", m("MULTIPLY", m("ADD", s[0], w / 2), nx / w), 0.5), nx - 0.5)
    cy = m("MINIMUM", m("MAXIMUM", m("MULTIPLY", m("ADD", s[1], h / 2), ny / h), 0.5), ny - 0.5)
    cz = m("MINIMUM", m("MAXIMUM", m("SUBTRACT", m("MULTIPLY", s[2], nz / tall), 0.5), 0.0), nz - 1.001)
    k0 = m("FLOOR", cz); f = m("SUBTRACT", cz, k0)
    vals = []
    for d in (0.0, 1.0):
        k = m("ADD", k0, d)
        col = m("FLOORED_MODULO", k, cols); row = m("FLOOR", m("DIVIDE", k, cols))
        u = m("DIVIDE", m("ADD", m("MULTIPLY", col, nx + 2), m("ADD", cx, 1.0)), cols * (nx + 2))
        v = m("DIVIDE", m("ADD", m("MULTIPLY", row, ny + 2), m("ADD", cy, 1.0)), rows * (ny + 2))
        uv = node("ShaderNodeCombineXYZ", {0: u, 1: v}).outputs[0]
        tex = node("GeometryNodeImageTexture", {"Image": img, "Vector": uv}, interpolation="Linear", extension="EXTEND")
        vals.append(node("ShaderNodeSeparateXYZ", {0: tex.outputs["Color"]}).outputs[0])
    dens = m("ADD", m("MULTIPLY", vals[0], m("SUBTRACT", 1.0, f)), m("MULTIPLY", vals[1], f))
    cube = node("GeometryNodeVolumeCube", {"Density": dens, "Min": (-w / 2, -h / 2, 0), "Max": (w / 2, h / 2, tall), "Resolution X": nx, "Resolution Y": ny, "Resolution Z": nz})
    set_ = node("GeometryNodeSetMaterial", {"Geometry": cube.outputs["Volume"], "Material": mat})
    out = node("NodeGroupOutput")
    t.links.new(set_.outputs[0], out.inputs[0])
    return t


class Gas:
    """One plume in the scene. parts: {"d": material, "t": material}: soot and heat are two volumes."""
    def __init__(self, name, plume, parts, at=(0, 0, 0), cell=1.0, turn=(0, 0, 0)):
        nz, ny, nx = plume.shape
        self.p, self.parts = plume, []
        size = (nx * cell, ny * cell, nz * cell)
        for key, mat in parts.items():
            img, cols, rows = _atlas(f"{name}-{key}", nx, ny, nz)
            me = bpy.data.meshes.new(f"{name}-{key}"); o = bpy.data.objects.new(f"{name}-{key}", me)
            bpy.context.scene.collection.objects.link(o)
            o.location = [a + 0.31 * cell * len(self.parts) for a in at]; o.rotation_euler = turn  # coincident volumes leave a seam
            o.modifiers.new("gas", "NODES").node_group = _tree(f"{name}-{key}", img, (nx, ny, nz), size, cols, rows, mat)
            self.parts.append((key, img, cols, rows, o))

    def show(self):
        """The plume as it is now."""
        nz, ny, nx = self.p.shape
        for key, img, cols, rows, o in self.parts:
            q = getattr(self.p, key)
            buf = np.zeros((rows * (ny + 2), cols * (nx + 2), 4), np.float32)
            padded = np.pad(q, ((0, 0), (1, 1), (1, 1)), mode="edge")
            for k in range(nz):
                r, c = divmod(k, cols)
                buf[r * (ny + 2): (r + 1) * (ny + 2), c * (nx + 2): (c + 1) * (nx + 2), :3] = padded[k][:, :, None]
            buf[..., 3] = 1
            img.pixels.foreach_set(buf.ravel()); img.update()
            o.data.update(); o.update_tag()


def smoke_mat(name, colour=(0.045, 0.04, 0.038), thick=1.0, anis=0.25, low=0.02, grain=0.0, size=1.0):
    """Soot: thick where the solver says, gone where it is only a trace."""
    from scene import Nodes
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    k = Nodes(mat.node_tree)
    d = k.math("MULTIPLY", k.math("MAXIMUM", k.math("SUBTRACT", k.attr("density"), low), 0.0), thick)
    if grain:  # ragged: clots and gaps smaller than the solver's cells
        n = k.noise(k.n("ShaderNodeNewGeometry").outputs["Position"], 1.0 / size, 5, 0.7)
        d = k.math("MULTIPLY", d, k.math("ADD", 1.0 - grain, k.math("MULTIPLY", k.step(n, 0.4, 0.62), grain * 2.0)))
    v = k.n("ShaderNodeVolumePrincipled", i={"Color": (*colour, 1), "Density": d, "Anisotropy": anis})
    v.inputs["Density Attribute"].default_value = ""
    k.n("ShaderNodeOutputMaterial", i={"Volume": v})
    return mat


def fire_mat(name, power=1.0, low=0.12, high=1.55, grain=0.0, size=2.0):
    """Heat: dull red at its edge, orange in the body, yellow-white only where it is hottest."""
    from scene import Nodes
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    k = Nodes(mat.node_tree)
    heat = k.attr("density")
    if grain:  # folds in the fire too small for the solver's cells: darker tongues inside the body
        P = k.n("ShaderNodeNewGeometry").outputs["Position"]
        n = k.noise(P, 1.0 / size, 5, 0.65)
        heat = k.math("MULTIPLY", heat, k.math("ADD", 1.0 - grain, k.math("MULTIPLY", k.step(n, 0.36, 0.66), grain * 1.7)))
    x = k.step(heat, low, high)
    ramp = k.n("ShaderNodeValToRGB", i={"Fac": x})
    cr = ramp.color_ramp
    cr.elements[0].position, cr.elements[0].color = 0.0, (0.0, 0.0, 0.0, 1)
    cr.elements[1].position, cr.elements[1].color = 1.0, (1.0, 0.72, 0.36, 1)
    for pos, col in ((0.12, (0.16, 0.008, 0.0, 1)), (0.35, (0.75, 0.07, 0.003, 1)), (0.62, (1.0, 0.26, 0.015, 1))):
        e = cr.elements.new(pos); e.color = col
    strength = k.math("MULTIPLY", k.math("POWER", x, 1.6), power)
    k.n("ShaderNodeOutputMaterial", i={"Volume": k.n("ShaderNodeEmission", i={"Color": ramp.outputs[0], "Strength": strength})})
    return mat
