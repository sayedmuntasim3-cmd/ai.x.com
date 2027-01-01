"""Photo-real broken parts for the thumbnail's lens (render/thumb-owner.py): our own Blender renders on a clear ground.

Concrete with pores and broken aggregate, rusted and brushed steel, a warm key from the upper left and a cool rim, like the
gauge of the owner's look (docs/research/thumbnails/owner-look). They are props, never shown as evidence from an event.

  pip install bpy
  python render/three-d/props.py --out render/assets/props [--only column,bolt] [--size 1000] [--samples 96]
"""
import argparse
import math
import os
import random

import bpy
from mathutils import Vector


def nodes(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    return m, n, l, n["Principled BSDF"]


def noise(n, l, scale, detail=12, rough=0.62):
    g = n.new("ShaderNodeNewGeometry")
    t = n.new("ShaderNodeTexNoise")
    t.inputs["Scale"].default_value = scale
    t.inputs["Detail"].default_value = detail
    t.inputs["Roughness"].default_value = rough
    l.new(g.outputs["Position"], t.inputs["Vector"])
    return t.outputs["Fac"]


def ramp(n, l, source, stops):
    r = n.new("ShaderNodeValToRGB")
    e = r.color_ramp.elements
    while len(e) < len(stops):
        e.new(0.5)
    for el, (at, col) in zip(e, stops):
        el.position, el.color = at, (*col, 1)
    l.new(source, r.inputs["Fac"])
    return r.outputs["Color"]


def bump(n, l, height, strength, distance, under=None):
    b = n.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = strength
    b.inputs["Distance"].default_value = distance
    l.new(height, b.inputs["Height"])
    if under is not None:
        l.new(under, b.inputs["Normal"])
    return b.outputs["Normal"]


def concrete(broken=False):
    m, n, l, b = nodes("broken" if broken else "concrete")
    g = n.new("ShaderNodeNewGeometry")
    v = n.new("ShaderNodeTexVoronoi")
    v.inputs["Scale"].default_value = 11 if broken else 38
    l.new(g.outputs["Position"], v.inputs["Vector"])
    if broken:
        # stones of the mix, cut through
        col = ramp(n, l, v.outputs["Color"], [(0.15, (0.07, 0.06, 0.05)), (0.45, (0.34, 0.28, 0.22)), (0.7, (0.16, 0.14, 0.12)), (0.9, (0.45, 0.41, 0.35))])
        mix = n.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 0.75
        l.new(col, mix.inputs["A"])
        l.new(ramp(n, l, noise(n, l, 19), [(0.3, (0.45, 0.42, 0.38)), (0.75, (1.0, 0.97, 0.92))]), mix.inputs["B"])
        l.new(mix.outputs["Result"], b.inputs["Base Color"])
        low = bump(n, l, v.outputs["Distance"], 0.9, 0.07)
        l.new(bump(n, l, noise(n, l, 24), 1.0, 0.05, low), b.inputs["Normal"])
    else:
        l.new(ramp(n, l, noise(n, l, 2.6), [(0.34, (0.13, 0.115, 0.10)), (0.5, (0.33, 0.31, 0.28)), (0.68, (0.45, 0.43, 0.39))]), b.inputs["Base Color"])
        low = bump(n, l, v.outputs["Distance"], 0.35, 0.02)
        l.new(bump(n, l, noise(n, l, 55), 0.5, 0.02, low), b.inputs["Normal"])
    b.inputs["Roughness"].default_value = 0.88
    return m


def steel(rust=0.5, bright=False):
    """Steel with rust that sits in patches; `bright` is a fresh break."""
    m, n, l, b = nodes("steel")
    where = noise(n, l, 3.2)
    low = 0.62 - 0.3 * rust
    col = ramp(n, l, where, [(low - 0.04, (0.32, 0.31, 0.30)), (low + 0.06, (0.17, 0.065, 0.022)), (low + 0.18, (0.33, 0.14, 0.04)), (0.92, (0.08, 0.035, 0.018))])
    l.new(col, b.inputs["Base Color"])
    l.new(ramp(n, l, where, [(low - 0.04, (1, 1, 1)), (low + 0.06, (0.15, 0.15, 0.15))]), b.inputs["Metallic"])
    l.new(ramp(n, l, noise(n, l, 14), [(0.3, (0.24, 0.24, 0.24)), (0.75, (0.62, 0.62, 0.62))]), b.inputs["Roughness"])
    l.new(bump(n, l, noise(n, l, 40), 0.6, 0.015), b.inputs["Normal"])
    if bright:
        for s in ("Base Color", "Metallic"):
            for link in list(b.inputs[s].links):
                l.remove(link)
        b.inputs["Base Color"].default_value = (0.55, 0.53, 0.5, 1)
        b.inputs["Metallic"].default_value = 1.0
        l.new(bump(n, l, noise(n, l, 17, 6, 0.75), 1.0, 0.09), b.inputs["Normal"])
    return m


def paint(col):
    m, n, l, b = nodes("paint")
    where = noise(n, l, 4.5)
    l.new(ramp(n, l, where, [(0.52, col), (0.57, (0.2, 0.09, 0.03)), (0.75, (0.09, 0.04, 0.02))]), b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.48
    b.inputs["Metallic"].default_value = 0.35
    l.new(bump(n, l, where, 0.4, 0.03), b.inputs["Normal"])
    return m


def place(o, mat, bevel=0.0, smooth=False):
    o.data.materials.clear()
    o.data.materials.append(mat)
    if bevel:
        m = o.modifiers.new("bevel", "BEVEL")
        m.width, m.segments = bevel, 2
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def box(size, at, mat, rot=(0, 0, 0), bevel=0.02):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return place(o, mat, bevel)


def cyl(radius, length, at, mat, rot=(0, 0, 0), sides=64, bevel=0.015):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=length, location=at, rotation=rot, vertices=sides)
    o = place(bpy.context.object, mat, bevel)
    for p in o.data.polygons:
        p.use_smooth = abs(p.normal.z) < 0.5
    return o


def torus(major, minor, at, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, location=at, rotation=rot, major_segments=96, minor_segments=24)
    return place(bpy.context.object, mat, smooth=True)


def tube(points, radius, mat):
    c = bpy.data.curves.new("tube", "CURVE")
    c.dimensions, c.bevel_depth, c.bevel_resolution, c.use_fill_caps = "3D", radius, 6, True
    s = c.splines.new("BEZIER")
    s.bezier_points.add(len(points) - 1)
    for p, at in zip(s.bezier_points, points):
        p.co, p.handle_left_type, p.handle_right_type = at, "AUTO", "AUTO"
    o = bpy.data.objects.new("tube", c)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(mat)
    return o


def rough(o, voxel, strength, size, seed):
    """Break a plain solid's faces: remeshed fine, then pushed about by two noises."""
    r = o.modifiers.new("remesh", "REMESH")
    r.mode, r.voxel_size = "VOXEL", voxel
    for k, (s, z) in enumerate(((strength, size), (strength * 0.4, size * 0.25))):
        t = bpy.data.textures.new(f"n{seed}{k}", "CLOUDS")
        t.noise_scale, t.noise_depth = z, 4
        d = o.modifiers.new("d", "DISPLACE")
        d.texture, d.strength, d.mid_level = t, s, 0.5
        d.texture_coords = "GLOBAL"
    # Pushed-about faces cross themselves, and a cutter that does takes the whole solid with it: closed again.
    r = o.modifiers.new("close", "REMESH")
    r.mode, r.voxel_size = "VOXEL", voxel
    return o


def cut(o, cutter):
    """Take `cutter` out of `o`; the new faces wear the cutter's material."""
    m = o.modifiers.new("cut", "BOOLEAN")
    m.operation, m.object, m.solver = "DIFFERENCE", cutter, "EXACT"
    m.material_mode = "TRANSFER"
    cutter.hide_render = cutter.hide_viewport = True


def lump(radius, at, mat, seed, scale=(1, 1, 1), strength=0.35):
    bpy.ops.mesh.primitive_ico_sphere_add(radius=radius, subdivisions=3, location=at)
    o = place(bpy.context.object, mat)
    o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.rotation_euler = (random.random() * 3, random.random() * 3, random.random() * 3)
    return rough(o, radius / 14, radius * strength * 2, radius * 0.9, seed)


def cracked(m, at, reach):
    """Dark, branching cracks in `m` that spread from `at` and die out at `reach`."""
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    g = n.new("ShaderNodeNewGeometry")
    warp = n.new("ShaderNodeTexNoise")
    warp.inputs["Scale"].default_value, warp.inputs["Detail"].default_value = 3.5, 8
    l.new(g.outputs["Position"], warp.inputs["Vector"])
    bend = n.new("ShaderNodeVectorMath")
    bend.operation = "MULTIPLY_ADD"
    bend.inputs[1].default_value = (0.7, 0.7, 0.7)
    l.new(warp.outputs["Color"], bend.inputs[0])
    l.new(g.outputs["Position"], bend.inputs[2])
    v = n.new("ShaderNodeTexVoronoi")
    v.feature, v.inputs["Scale"].default_value = "DISTANCE_TO_EDGE", 2.3
    l.new(bend.outputs["Vector"], v.inputs["Vector"])
    line = n.new("ShaderNodeMapRange")
    line.inputs["From Min"].default_value, line.inputs["From Max"].default_value = 0.008, 0.028
    line.inputs["To Min"].default_value, line.inputs["To Max"].default_value = 1, 0
    l.new(v.outputs["Distance"], line.inputs["Value"])
    far = n.new("ShaderNodeVectorMath")
    far.operation = "DISTANCE"
    far.inputs[1].default_value = at
    l.new(g.outputs["Position"], far.inputs[0])
    near = n.new("ShaderNodeMapRange")
    near.inputs["From Min"].default_value, near.inputs["From Max"].default_value = reach * 0.4, reach
    near.inputs["To Min"].default_value, near.inputs["To Max"].default_value = 1, 0
    l.new(far.outputs["Value"], near.inputs["Value"])
    both = n.new("ShaderNodeMath")
    both.operation = "MULTIPLY"
    l.new(line.outputs["Result"], both.inputs[0])
    l.new(near.outputs["Result"], both.inputs[1])
    mix = n.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    source = b.inputs["Base Color"].links[0].from_socket
    l.new(both.outputs["Value"], mix.inputs["Factor"])
    l.new(source, mix.inputs["A"])
    mix.inputs["B"].default_value = (0.008, 0.006, 0.005, 1)
    l.new(mix.outputs["Result"], b.inputs["Base Color"])
    return m


def column():
    """A flat slab punched through by its column: the slab hangs broken and tilted, the column is split, the bars are bent."""
    con, raw, bar = cracked(concrete(), (0, -0.6, 0.2), 2.1), concrete(True), steel(0.8)
    col = box((0.98, 0.98, 2.7), (0, 0, 0.0), con)
    col.modifiers.clear()
    cut(col, lump(0.44, (0.4, -0.52, -0.2), raw, 1, (0.9, 0.9, 1.7), 0.5))
    cut(col, lump(0.2, (-0.44, -0.5, -0.75), raw, 2, (0.6, 0.8, 2.2), 0.5))
    cut(col, lump(0.5, (0.05, -0.2, 1.4), raw, 3, (1.3, 1.3, 0.7), 0.5))
    for side in (-1, 1):
        s = box((1.15, 1.8, 0.56), (side * 1.18, 0, 0.3 + (0.12 if side > 0 else -0.14)), con, bevel=0)
        s.rotation_euler = (0, side * math.radians(25 if side < 0 else 11), 0)
        cut(s, lump(0.56, (side * 0.6, -0.3, 0.36), raw, 4 + side, (0.72, 2.3, 1.25), 0.65))
        cut(s, lump(0.28, (side * 1.3, -0.9, 0.5), raw, 8 + side, (1.4, 0.8, 1), 0.6))
        for j, y in enumerate((-0.68, -0.34, 0.1, 0.55)):
            drop = -0.34 if side < 0 else -0.06
            for up in (0.13, -0.13):
                tube([(side * 0.34, y, 0.52 + up), (side * 0.62, y - 0.02, 0.4 + up + drop * 0.35 + 0.05 * random.random()), (side * 1.0, y + 0.05, 0.3 + up + drop * 0.8)], 0.027, bar)
    for x, y in ((-0.32, -0.33), (0.04, -0.37), (0.32, -0.33), (0.37, 0.2), (-0.36, 0.25)):
        tube([(x, y, -0.8), (x * 1.16, y - (0.25 if x > 0 else 0.09), -0.16), (x * 1.04, y - 0.05, 0.5), (x, y, 1.5 + 0.22 * random.random())], 0.036, bar)
    for z in (-0.5, -0.18, 0.12):
        tube([(-0.4, -0.38, z), (0.02, -0.47 - 0.1 * random.random(), z - 0.04), (0.45, -0.4, z + 0.03)], 0.019, bar)
    return (0.0, 0.0, 0.14), 4.1


def bolt():
    """A heavy bolt sheared through: the two halves apart, the fresh break bright and grainy."""
    body, fresh = steel(0.55), steel(bright=True)
    for sign, off, tilt in ((-1, -0.62, -0.06), (1, 0.62, 0.2)):
        at = Vector((sign * 0.18 + (off - sign * 0.18), 0, sign * 0.1))
        shank = cyl(0.42, 1.1, (off, 0, sign * 0.1), body, (0, math.pi / 2 + tilt, 0))
        shank.modifiers.clear()
        cut(shank, lump(0.5, (off - sign * 0.72, 0.05, sign * 0.1), fresh, 30 + sign, (0.42, 1.15, 1.15), 0.3))
        far = off + sign * 0.52
        if sign < 0:
            cyl(0.72, 0.44, (far, 0, at.z), body, (0, math.pi / 2, 0), 6, 0.05)
            cyl(0.6, 0.1, (far + 0.27, 0, at.z), body, (0, math.pi / 2, 0))
        else:
            for k in range(9):
                torus(0.42, 0.035, (off + 0.1 + k * 0.075, 0, sign * 0.1 - math.sin(tilt) * (0.1 + k * 0.075)), body, (0, math.pi / 2 + tilt, 0))
            cyl(0.68, 0.4, (far + 0.34, 0, sign * 0.1 - math.sin(tilt) * 0.86), body, (0, math.pi / 2 + tilt, 0), 6, 0.05)
    return (0, 0, 0), 3.5


def cable():
    """A steel cable parting: six strands, their wires torn and splayed."""
    wire, fresh = steel(0.35), steel(bright=True)
    for sign in (-1, 1):
        for k in range(6):
            a0 = k * math.pi / 3
            end = 0.12 + random.random() * 0.34
            for w in range(5):
                wa = w * 2 * math.pi / 5
                pts = []
                for i in range(9):
                    t = i / 8
                    x = sign * (2.1 - (2.1 - end) * t)
                    flare = max(0, t - 0.72) / 0.28
                    spread = 1 + flare * flare * 1.1
                    a = a0 + x * 1.7
                    wx = 0.075 * math.cos(wa + x * 9)
                    wz = 0.075 * math.sin(wa + x * 9)
                    pts.append((x + sign * flare * (random.random() - 0.5) * 0.16, 0.26 * math.cos(a) * spread + wx * spread, 0.26 * math.sin(a) * spread + wz * spread - flare * flare * 0.18 + sign * 0.06 * (1 - t)))
                tube(pts, 0.04, wire)
                cyl(0.043, 0.03, pts[-1], fresh, (0, math.pi / 2, 0), 16, 0)
    return (0, 0, -0.05), 3.4


def plate():
    """A gusset plate torn and rusted, with its rivets."""
    rusty = steel(0.95)
    p = box((2.3, 0.14, 1.8), (0, 0, 0), rusty, bevel=0)
    p.rotation_euler = (0.08, -0.1, 0)
    tear = [(-0.1, 1.0), (0.06, 0.62), (-0.14, 0.34), (0.1, 0.02), (-0.04, -0.28), (0.12, -0.52)]
    for i, (x, z) in enumerate(tear):
        cut(p, lump(0.24 - i * 0.012, (x, 0, z), steel(bright=True), 40 + i, (0.5 + 0.1 * (i % 2), 2, 1.5), 0.6))
    for x in (-0.9, -0.62, -0.34, 0.36, 0.64, 0.92):
        for z in (-0.58, -0.28, 0.44):
            bpy.ops.mesh.primitive_uv_sphere_add(radius=0.085, location=(x, -0.08 - x * 0.0, z))
            place(bpy.context.object, rusty, smooth=True).scale = (1, 0.75, 1)
    for z, tilt in ((0.62, 0.62), (-0.68, -0.55)):
        box((2.9, 0.12, 0.34), (-0.2, 0.17, z), rusty, (0, tilt, 0))
    return (0, 0, 0), 3.5


def valve():
    """A gate valve with its red wheel on a flanged pipe."""
    body, red = steel(0.45), paint((0.42, 0.025, 0.012))
    cyl(0.44, 2.5, (0, 0, -0.55), body, (0, math.pi / 2, 0))
    for x in (-1.06, -0.9, 0.9, 1.06):
        cyl(0.66, 0.13, (x, 0, -0.55), body, (0, math.pi / 2, 0))
        for k in range(8):
            a = k * math.pi / 4
            cyl(0.06, 0.2, (x, 0.54 * math.cos(a), -0.55 + 0.54 * math.sin(a)), steel(0.7), (0, math.pi / 2, 0), 6, 0.008)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.6, location=(0, 0, -0.5), segments=48, ring_count=24)
    place(bpy.context.object, body, smooth=True)
    cyl(0.4, 0.5, (0, 0, 0.1), body)
    cyl(0.52, 0.14, (0, 0, 0.36), body)
    cyl(0.1, 1.0, (0, 0, 0.75), steel(0.15))
    hub = Vector((0, -0.04, 1.2))
    tilt = math.radians(52)
    torus(0.75, 0.085, hub, red, (tilt, 0, 0))
    cyl(0.16, 0.2, hub, red, (tilt, 0, 0))
    for k in range(5):
        a = k * 2 * math.pi / 5 + 0.3
        tip = hub + Vector((0.74 * math.cos(a), 0.74 * math.sin(a) * math.cos(tilt), 0.74 * math.sin(a) * math.sin(tilt)))
        tube([hub, (hub + tip) / 2, tip], 0.05, red)
    return (0, 0, 0.2), 3.6


def gate():
    """A spillway gate torn: the skin plate ripped open, its ribs bent."""
    skin, rib, fresh = paint((0.06, 0.16, 0.17)), steel(0.75), steel(bright=True)
    p = box((2.6, 0.12, 2.2), (0, 0, 0), skin, bevel=0)
    for i, (x, z, r) in enumerate(((0.95, -0.9, 0.62), (0.45, -0.55, 0.4), (0.18, -0.2, 0.24), (1.15, -0.25, 0.34), (-0.02, 0.06, 0.13))):
        cut(p, lump(r, (x, 0, z), fresh, 50 + i, (1, 2, 1), 0.55))
    for z in (-0.72, 0.02, 0.76):
        box((1.9 if z < 0 else 2.7, 0.3, 0.16), (-0.42 if z < 0 else 0, -0.18, z), rib)
    tube([(0.5, -0.2, -0.72), (0.86, -0.36, -0.9), (1.08, -0.66, -1.16)], 0.08, rib)
    tube([(0.5, -0.2, 0.02), (0.9, -0.28, -0.08), (1.2, -0.5, -0.4)], 0.08, rib)
    for x in (-1.24, 1.24):
        box((0.16, 0.34, 2.3), (x, -0.12, 0), rib)
    for x in [-1.24 + 0.31 * k for k in range(9)]:
        for z in (-0.72, 0.76):
            if x < 0.4 or z > 0:
                bpy.ops.mesh.primitive_uv_sphere_add(radius=0.055, location=(x, -0.34, z))
                place(bpy.context.object, rib, smooth=True)
    return (0, 0, -0.05), 3.7


def gauge():
    """A worn pressure gauge, its needle in the red."""
    body, brass = steel(0.4), steel(0.65)
    face_m, n, l, b = nodes("face")
    l.new(ramp(n, l, noise(n, l, 2.2), [(0.3, (0.42, 0.38, 0.3)), (0.7, (0.8, 0.78, 0.7))]), b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.55
    ink, n, l, b = nodes("ink")
    b.inputs["Base Color"].default_value = (0.012, 0.012, 0.012, 1)
    red, n, l, b = nodes("red")
    b.inputs["Base Color"].default_value = (0.55, 0.012, 0.004, 1)
    b.inputs["Roughness"].default_value = 0.35
    flat = (math.pi / 2, 0, 0)
    cyl(1.2, 0.5, (0, 0.2, 0), body, flat, 96, 0.05)
    torus(1.06, 0.13, (0, -0.08, 0), body, flat)
    cyl(0.98, 0.04, (0, -0.07, 0), face_m, flat, 96, 0)
    for k in range(6):
        a = math.radians(30 + 60 * k)
        cyl(0.08, 0.16, (1.18 * math.cos(a), -0.08, 1.18 * math.sin(a)), brass, flat, 6, 0.012)
    for i in range(51):
        a = math.radians(225 - i * 5.4)
        big = i % 5 == 0
        r = 0.78 if big else 0.82
        m = red if i >= 36 else ink
        box((0.2 if big else 0.11, 0.012, 0.032 if big else 0.015), (r * math.cos(a), -0.095, r * math.sin(a)), m, (0, -a, 0), 0)
    for i in range(36, 50):
        a = math.radians(225 - (i + 0.5) * 5.4)
        box((0.09, 0.01, 0.094), (0.63 * math.cos(a), -0.093, 0.63 * math.sin(a)), red, (0, -a, 0), 0)
    a = math.radians(225 - 45 * 5.4)
    tip = Vector((0.76 * math.cos(a), -0.13, 0.76 * math.sin(a)))
    mesh = bpy.data.meshes.new("needle")
    side = Vector((-math.sin(a), 0, math.cos(a))) * 0.07
    back = Vector((-0.24 * math.cos(a), -0.13, -0.24 * math.sin(a)))
    mesh.from_pydata([tuple(tip), tuple(Vector((0, -0.13, 0)) + side), tuple(back), tuple(Vector((0, -0.13, 0)) - side)], [], [(0, 1, 2, 3)])
    o = bpy.data.objects.new("needle", mesh)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(red)
    o.modifiers.new("t", "SOLIDIFY").thickness = 0.03
    cyl(0.11, 0.12, (0, -0.13, 0), brass, flat)
    cyl(0.3, 0.6, (0, 0.2, -1.45), brass, sides=6, bevel=0.03)
    cyl(0.18, 0.45, (0, 0.2, -1.9), body)
    return (0, 0, -0.25), 3.6


PROPS = {"column": column, "bolt": bolt, "cable": cable, "plate": plate, "valve": valve, "gate": gate, "gauge": gauge}


def lamp(at, colour, energy, size, aim=(0, 0, 0)):
    d = bpy.data.lights.new("l", "AREA")
    d.color, d.energy, d.size = colour, energy, size
    o = bpy.data.objects.new("l", d)
    o.location = at
    o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(o)


def render(name, out, size, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(7)
    aim, frame = PROPS[name]()
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples, s.cycles.use_denoising = samples, True
    s.render.film_transparent = True
    s.render.resolution_x = s.render.resolution_y = size
    s.view_settings.look = "AgX - Medium High Contrast"
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.10, 0.12, 0.15, 1)
    s.world = w
    lamp((-3.2, -3.6, 3.4), (1.0, 0.86, 0.68), 420, 1.6)
    lamp((3.8, 1.6, 1.4), (0.42, 0.66, 1.0), 360, 1.2)
    lamp((2.6, -4.0, -0.6), (0.9, 0.93, 1.0), 70, 3.0)
    lamp((-1.0, 2.8, -2.2), (1.0, 0.45, 0.14), 150, 1.4)
    cam = bpy.data.cameras.new("c")
    cam.lens = 85
    c = bpy.data.objects.new("c", cam)
    d = frame * 85 / 36
    way = Vector((0.22, -1.0, 0.24)).normalized()
    c.location = Vector(aim) + way * d
    c.rotation_euler = (-way).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(c)
    s.camera = c
    s.render.filepath = os.path.abspath(os.path.join(out, name + ".png"))
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--out", default="render/assets/props")
    a.add_argument("--only")
    a.add_argument("--size", type=int, default=1000)
    a.add_argument("--samples", type=int, default=96)
    o = a.parse_args()
    os.makedirs(o.out, exist_ok=True)
    for name in (o.only.split(",") if o.only else PROPS):
        render(name, o.out, o.size, o.samples)
        print("rendered", name, flush=True)
