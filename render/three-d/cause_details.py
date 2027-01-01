"""The broken part, close: the small drawings that go into a thumbnail's round window (render/thumb-panel.py, `detail`).

Each one is a plain model of a failure the film explains (a column through its slab, a cracked eyebar, a bent plate), lit like the
rest of the thumbnail: dark blue ground, grey material, one orange glow in the break. It is a drawing and looks like one; it is never
put in place of a photograph. Which film may show which one is decided by the film's own words (render/cause-details.mjs).

  pip install bpy        # Blender as a module, free
  python render/three-d/cause_details.py --out render/assets/causes [--only joint,eyebar] [--size 640] [--samples 96]
"""
import argparse
import math
import os
import random

import bpy
from mathutils import Vector


def material(name, kind, glow_at=(0, 0, 0), reach=1.0, cracks=1.0, scale=2.2):
    """Concrete, steel or rock whose cracks glow near `glow_at` and fade out at `reach`."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    geo = n.new("ShaderNodeNewGeometry")
    noise = n.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 7 if kind in ("concrete", "rock") else 26
    noise.inputs["Detail"].default_value = 9
    l.new(geo.outputs["Position"], noise.inputs["Vector"])
    ramp = n.new("ShaderNodeValToRGB")
    low, high = {"concrete": ((0.16, 0.17, 0.18), (0.46, 0.47, 0.47)), "steel": ((0.15, 0.165, 0.18), (0.27, 0.295, 0.32)),
                 "rock": ((0.10, 0.085, 0.07), (0.36, 0.30, 0.24)), "rust": ((0.12, 0.075, 0.055), (0.27, 0.17, 0.12))}[kind]
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.32, 0.72
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (*low, 1), (*high, 1)
    l.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    l.new(ramp.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Metallic"].default_value = 0.75 if kind in ("steel", "rust") else 0
    b.inputs["Roughness"].default_value = 0.42 if kind == "steel" else 0.85
    bump = n.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.55 if kind != "steel" else 0.12
    bump.inputs["Distance"].default_value = 0.06
    l.new(noise.outputs["Fac"], bump.inputs["Height"])
    l.new(bump.outputs["Normal"], b.inputs["Normal"])
    if cracks <= 0:
        return m
    # Crack lines: the edges of bent cells, thinner and rarer with the distance from the break.
    warp = n.new("ShaderNodeTexNoise")
    warp.inputs["Scale"].default_value = 3.2
    warp.inputs["Detail"].default_value = 6
    l.new(geo.outputs["Position"], warp.inputs["Vector"])
    mix = n.new("ShaderNodeVectorMath")
    mix.operation = "MULTIPLY_ADD"
    mix.inputs[1].default_value = (0.42, 0.42, 0.42)
    l.new(warp.outputs["Color"], mix.inputs[0])
    l.new(geo.outputs["Position"], mix.inputs[2])
    cell = n.new("ShaderNodeTexVoronoi")
    cell.feature = "DISTANCE_TO_EDGE"
    cell.inputs["Scale"].default_value = scale
    l.new(mix.outputs[0], cell.inputs["Vector"])
    far = n.new("ShaderNodeVectorMath")
    far.operation = "DISTANCE"
    far.inputs[1].default_value = glow_at
    l.new(geo.outputs["Position"], far.inputs[0])
    near = n.new("ShaderNodeMapRange")
    near.interpolation_type = "SMOOTHSTEP"
    near.inputs["From Min"].default_value, near.inputs["From Max"].default_value = reach * 0.1, reach
    near.inputs["To Min"].default_value, near.inputs["To Max"].default_value = 1, 0
    l.new(far.outputs["Value"], near.inputs["Value"])
    width = n.new("ShaderNodeMath")
    width.operation = "MULTIPLY"
    width.inputs[1].default_value = 0.034 * cracks
    l.new(near.outputs["Result"], width.inputs[0])
    line = n.new("ShaderNodeMath")
    line.operation = "LESS_THAN"
    l.new(cell.outputs["Distance"], line.inputs[0])
    l.new(width.outputs[0], line.inputs[1])
    power = n.new("ShaderNodeMath")
    power.operation = "MULTIPLY"
    l.new(line.outputs[0], power.inputs[0])
    heat = n.new("ShaderNodeMath")
    heat.operation = "MULTIPLY"
    heat.inputs[1].default_value = 2.6
    l.new(near.outputs["Result"], heat.inputs[0])
    l.new(heat.outputs[0], power.inputs[1])
    b.inputs["Emission Color"].default_value = (1, 0.16, 0.008, 1)
    l.new(power.outputs[0], b.inputs["Emission Strength"])
    return m


def glow(strength=14):
    m = bpy.data.materials.new("glow")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Emission Color"].default_value = (1, 0.2, 0.01, 1)
    b.inputs["Emission Strength"].default_value = strength
    return m


def water():
    m = bpy.data.materials.new("water")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (0.10, 0.27, 0.38, 1)
    b.inputs["Roughness"].default_value = 0.08
    b.inputs["Emission Color"].default_value = (0.2, 0.55, 0.8, 1)
    b.inputs["Emission Strength"].default_value = 0.06
    return m


def finish(o, mat, bevel=0.0):
    o.data.materials.append(mat)
    if bevel:
        k = o.modifiers.new("bevel", "BEVEL")
        k.width, k.segments = bevel, 2
    return o


def box(size, at, mat, rot=(0, 0, 0), bevel=0.02):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=[math.radians(x) for x in rot])
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, mat, bevel)


def rod(a, b, radius, mat, sides=28):
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=(b - a).length, vertices=sides, location=(a + b) / 2)
    o = bpy.context.object
    o.rotation_euler = (b - a).to_track_quat("Z", "Y").to_euler()
    if sides > 12:
        for p in o.data.polygons:
            p.use_smooth = len(p.vertices) == 4
    return finish(o, mat, 0.008)


def rough_end(o, axis, sign, depth, seed, cuts=22):
    """Break one end of a block: the face is cut fine and pushed in and out like snapped concrete."""
    rnd = random.Random(seed)
    bpy.context.view_layer.objects.active = o
    for k in list(o.modifiers):
        o.modifiers.remove(k)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.subdivide(number_cuts=cuts)
    bpy.ops.object.mode_set(mode="OBJECT")
    end = max(v.co[axis] * sign for v in o.data.vertices)
    waves = [(rnd.uniform(2, 13), rnd.uniform(2, 13), rnd.uniform(0, 6.3), 1 / (i + 1.4)) for i in range(9)]
    u, w = [i for i in range(3) if i != axis]
    for v in o.data.vertices:
        t = v.co[axis] * sign
        back = end - t
        if back < depth * 1.7:
            h = sum(math.sin(v.co[u] * p + v.co[w] * q + r) * s for p, q, r, s in waves) / 3 + rnd.uniform(-0.12, 0.12)
            v.co[axis] -= sign * depth * (0.5 + 0.5 * h) * (1 - back / (depth * 1.7))
    return o


def lamp(at, colour, energy, size=1.0):
    bpy.ops.object.light_add(type="AREA", location=at)
    o = bpy.context.object
    o.data.color, o.data.energy, o.data.size = colour, energy, size
    o.rotation_euler = (-Vector(at)).to_track_quat("-Z", "Y").to_euler()
    return o


def ember(at, energy):
    bpy.ops.object.light_add(type="POINT", location=at)
    o = bpy.context.object
    o.data.color, o.data.energy, o.data.shadow_soft_size = (1, 0.24, 0.04), energy, 0.12


# --- the parts -------------------------------------------------------------------------------------------------------

def joint():
    """A concrete column that has punched through its slab: the bars bare, the slab hanging."""
    c = material("concrete", "concrete", reach=1.75, cracks=1.25)
    top = rough_end(box((0.74, 0.74, 1.9), (0, 0, 1.33), c), 2, -1, 0.3, 3)
    low = rough_end(box((0.74, 0.74, 1.9), (0, 0, -1.42), c), 2, 1, 0.28, 5)
    left = rough_end(box((2.1, 1.7, 0.42), (-1.55, 0, -0.16), c, (0, -9, 0)), 0, 1, 0.42, 7)
    right = rough_end(box((2.1, 1.7, 0.42), (1.55, 0, -0.2), c, (0, 11, 0)), 0, -1, 0.42, 9)
    steel = material("bars", "rust", cracks=0)
    for x in (-0.24, 0, 0.24):
        for y in (-0.24, 0.24):
            rod((x, y, 0.75), (x * 1.25, y * 1.2, -0.75), 0.034, steel)
    for z in (-0.1, 0.12):
        rod((-0.95, -0.2, z - 0.06), (0.95, -0.24, z - 0.1), 0.03, steel)
        rod((-0.95, 0.24, z - 0.02), (0.95, 0.2, z - 0.08), 0.03, steel)
    ember((0, 0, 0), 190)
    ember((0, -0.8, -0.02), 60)
    ember((0, 0.7, 0), 70)
    return (2.2, -5.6, 1.9), (0, 0, -0.05), 68


def eyebar():
    """A steel eyebar on its pin, cracked through the lower side of the eye."""
    s = material("steel", "steel", (0.62, -0.2, -0.62), 0.95, 0.7, 3.2)
    bpy.ops.mesh.primitive_cylinder_add(radius=1.2, depth=0.36, vertices=96, rotation=(math.radians(90), 0, 0))
    eye = bpy.context.object
    bpy.ops.mesh.primitive_cylinder_add(radius=0.56, depth=1, vertices=72, rotation=(math.radians(90), 0, 0))
    hole = bpy.context.object
    bpy.ops.mesh.primitive_cube_add(size=1, location=(-2.2, 0, 0))
    bar = bpy.context.object
    bar.scale = (3.0, 0.34, 0.98)
    # The crack: a thin ragged wedge out of the eye's lower right.
    pts, rnd = [], random.Random(4)
    for i in range(9):
        t = i / 8
        r = 0.45 + t * 0.95
        a = -0.8 + rnd.uniform(-0.05, 0.05)
        w = 0.075 * (1 - t * 0.55)
        pts.append((r, a, w))
    poly = [(r * math.cos(a) + w * 0.7, r * math.sin(a) + w * 0.7) for r, a, w in pts] + [(r * math.cos(a) - w * 0.7, r * math.sin(a) - w * 0.7) for r, a, w in reversed(pts)]
    n = len(poly)
    me = bpy.data.meshes.new("wedge")
    me.from_pydata([(x, -0.6, z) for x, z in poly] + [(x, 0.6, z) for x, z in poly], [], [list(range(n)), list(range(2 * n - 1, n - 1, -1))] + [[i, i + n, (i + 1) % n + n, (i + 1) % n] for i in range(n)])
    wedge = bpy.data.objects.new("wedge", me)
    bpy.context.collection.objects.link(wedge)
    bpy.context.view_layer.objects.active = wedge
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    for op, other in (("UNION", bar), ("DIFFERENCE", hole), ("DIFFERENCE", wedge)):
        k = eye.modifiers.new(op, "BOOLEAN")
        k.operation, k.object, k.solver = op, other, "EXACT"
        other.hide_render = True
    finish(eye, s, 0.02)
    rod((0, -0.62, 0), (0, 0.62, 0), 0.5, material("pin", "rust", cracks=0), 64)
    rod((0, -0.72, 0), (0, -0.5, 0), 0.3, material("nut", "steel", cracks=0), 6)
    box((0.68, 0.02, 0.2), (0.62, 0.1, -0.64), glow(1.6), (0, 46, 0), 0)
    ember((0.72, -0.15, -0.74), 34)
    return (1.6, -5.4, 0.5), (0.05, 0, -0.1), 60


def gusset():
    """A thin plate that joins the beams of a bridge, bent under the load, its rivets in rows."""
    s = material("beam", "steel", cracks=0)
    p = material("plate", "rust", (0.1, -0.4, 0.0), 1.2, 0.85, 2.6)
    for a, b in (((-3, 0.1, -0.75), (3, 0.1, -0.75)), ((0, 0.1, -0.7), (0, 0.1, 3)), ((0, 0.1, -0.6), (-2.6, 0.1, 2.3)), ((0, 0.1, -0.6), (2.6, 0.1, 2.3))):
        a, b = Vector(a), Vector(b)
        o = box((0.5, 0.34, (b - a).length), (a + b) / 2, s)
        o.rotation_euler = (b - a).to_track_quat("Z", "Y").to_euler()
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=70, y_subdivisions=70, size=1, rotation=(math.radians(90), 0, 0), location=(0, -0.13, 0.12))
    plate = bpy.context.object
    plate.scale = (2.7, 2.1, 1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bend = lambda x, y: 0.26 * math.exp(-((x + y * 0.5) ** 2) * 5) * math.exp(-(y * y) * 1.8)
    for v in plate.data.vertices:
        v.co.z += bend(v.co.x, v.co.y)
    for f in plate.data.polygons:
        f.use_smooth = True
    k = plate.modifiers.new("thick", "SOLIDIFY")
    k.thickness = 0.05
    finish(plate, p)
    head = material("rivet", "steel", cracks=0)
    for x, z in [(x * 0.26, z) for x in range(-4, 5) for z in (-0.86, -0.62)] + [(sx * (0.36 + i * 0.2) + dx, 0.12 + i * 0.22) for sx in (-1, 1) for i in range(4) for dx in (-0.1, 0.12)] + [(dx, 0.25 + i * 0.24) for i in range(4) for dx in (-0.1, 0.1)]:
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.058, segments=16, ring_count=8, location=(x, -0.15 - bend(x, z - 0.12), z))
        finish(bpy.context.object, head)
    ember((0.1, -0.7, 0.0), 26)
    return (2.3, -4.9, 1.0), (0, 0, 0.12), 58


def leak():
    """Water inside the ground under a dam: a crack in the rock, carrying the earth away."""
    r = material("rock", "rock", (0.1, -0.9, -0.1), 1.6, 1.25, 1.5)
    up = rough_end(box((4.2, 1.8, 1.6), (0, 0, 1.12), r, (0, 4, 0)), 2, -1, 0.5, 11, 34)
    down = rough_end(box((4.2, 1.8, 1.6), (0, 0, -1.05), r, (0, 5, 0)), 2, 1, 0.45, 13, 34)
    w = water()
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=120, y_subdivisions=60, size=1, location=(0, 0.35, 0.05), rotation=(0, math.radians(5), 0))
    sheet = bpy.context.object
    sheet.scale = (4.6, 2.1, 1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for v in sheet.data.vertices:
        v.co.z += 0.06 * math.sin(v.co.x * 5 + v.co.y * 4) + 0.015 * math.sin(v.co.x * 17 - v.co.y * 13)
    k = sheet.modifiers.new("thick", "SOLIDIFY")
    k.thickness = 0.34
    finish(sheet, w)
    plain = material("pebble", "rock", cracks=0)
    rnd = random.Random(2)
    for _ in range(46):
        x = rnd.uniform(-2.0, 2.0)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=rnd.uniform(0.03, 0.12), location=(x, rnd.uniform(-0.95, -0.55), -0.09 * x + rnd.uniform(-0.22, 0.02)))
        o = bpy.context.object
        for q in o.data.vertices:
            q.co *= rnd.uniform(0.7, 1.15)
        finish(o, plain)
    ember((-0.6, -0.6, 0.1), 30)
    ember((0.9, -0.6, -0.05), 30)
    return (1.4, -5.6, 0.9), (0, 0, 0), 55


def pipe():
    """A drill pipe bent off centre between the two blades meant to cut it."""
    s = material("blade", "steel", cracks=0)
    p = material("pipe", "rust", (0.3, -0.3, 0.0), 1.1, 0.9, 2.6)
    curve = bpy.data.curves.new("pipe", "CURVE")
    curve.dimensions, curve.bevel_depth, curve.bevel_resolution, curve.resolution_u = "3D", 0.4, 12, 40
    line = curve.splines.new("BEZIER")
    pts = [(-0.28, 0, -2.6), (-0.1, 0, -1.2), (0.42, 0, 0), (-0.1, 0, 1.2), (-0.28, 0, 2.6)]
    line.bezier_points.add(len(pts) - 1)
    for q, at in zip(line.bezier_points, pts):
        q.co, q.handle_left_type, q.handle_right_type = at, "AUTO", "AUTO"
    o = bpy.data.objects.new("pipe", curve)
    bpy.context.collection.objects.link(o)
    curve.materials.append(p)
    box((1.5, 1.0, 0.5), (-1.45, 0, 0.2), s, bevel=0.05)
    box((1.5, 1.0, 0.5), (1.62, 0, -0.24), s, bevel=0.05)
    edge = material("edge", "steel", cracks=0)
    box((0.42, 1.0, 0.16), (-0.62, 0, 0.05), edge, (0, 14, 0), 0.01)
    box((0.3, 1.0, 0.16), (0.86, 0, -0.1), edge, (0, 14, 0), 0.01)
    box((5, 0.5, 0.5), (0, 0.95, 0.9), s)
    box((5, 0.5, 0.5), (0, 0.95, -0.95), s)
    ember((0.35, -0.75, 0.0), 40)
    return (1.7, -5.6, 1.5), (0.05, 0, 0), 55


def hanger():
    """A rod and its nut pulling up through a split box beam: the beam gives way, not the rod."""
    s = material("beam", "steel", (0, -0.4, -0.35), 1.25, 0.95, 2.6)
    for z, sag in ((0.42, -0.05), (-0.42, 0.2)):
        for side in (-1, 1):
            bpy.ops.mesh.primitive_grid_add(x_subdivisions=80, y_subdivisions=14, size=1, location=(0, side * 0.3, z))
            f = bpy.context.object
            f.scale = (4.6, 0.56, 1)
            bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
            for v in f.data.vertices:
                near = math.exp(-(v.co.x ** 2) * 7)
                v.co.z += sag * near
                v.co.y += side * 0.13 * near
            k = f.modifiers.new("thick", "SOLIDIFY")
            k.thickness = 0.07
            finish(f, s)
    for side in (-1, 1):
        box((4.6, 0.07, 0.86), (0, side * 0.57, 0), s)
    bright = material("rod", "steel", cracks=0)
    rod((0, 0, -0.55), (0, 0, 2.7), 0.13, bright)
    rod((0, 0, -0.62), (0, 0, -0.4), 0.3, bright, 6)
    rod((0, 0, -0.4), (0, 0, -0.35), 0.4, bright, 40)
    ember((0, -0.1, -0.75), 34)
    ember((0, -0.95, -0.5), 16)
    return (2.6, -5.0, -1.7), (0, 0, 0.05), 55


def outlet():
    """Five iron pipes torn out of a dam's base: empty holes in the stone, a rusted stub left in each."""
    r = material("stone", "rock", (0.0, -0.9, -0.1), 1.35, 1.0, 1.6)
    wall = rough_end(box((5.4, 1.4, 4.0), (0, 0, 0), r), 1, -1, 0.16, 21, 40)
    rust = material("stub", "rust", (0, -1.0, 0), 1.0, 0.7, 2.6)
    dark = bpy.data.materials.new("dark")
    dark.use_nodes = True
    dark.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.002, 0.003, 0.004, 1)
    dark.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1
    rnd = random.Random(5)
    for x, z in ((-1.25, 0.62), (0, 0.72), (1.25, 0.62), (-0.66, -0.52), (0.66, -0.52)):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.47, depth=2.2, vertices=64, location=(x, -0.4, z), rotation=(math.radians(90), 0, 0))
        cut = bpy.context.object
        k = wall.modifiers.new("hole", "BOOLEAN")
        k.object, k.operation, k.solver = cut, "DIFFERENCE", "EXACT"
        cut.hide_render = True
        bpy.ops.mesh.primitive_cylinder_add(radius=0.5, depth=0.05, vertices=48, location=(x, 0.45, z), rotation=(math.radians(90), 0, 0))
        finish(bpy.context.object, dark)
        # What is left of the pipe: a thin iron ring with a torn edge.
        bpy.ops.mesh.primitive_cylinder_add(radius=0.44, depth=0.9, vertices=96, end_fill_type="NOTHING", location=(x, -0.5, z), rotation=(math.radians(90), 0, 0))
        stub = bpy.context.object
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        phase = rnd.uniform(0, 6)
        front = min(v.co.y for v in stub.data.vertices)
        for v in stub.data.vertices:
            if v.co.y < front + 0.01:
                turn = math.atan2(v.co.z - z, v.co.x - x)
                v.co.y += 0.2 + 0.14 * math.sin(turn * 3 + phase) + 0.07 * math.sin(turn * 11 + phase * 2) + rnd.uniform(-0.03, 0.03)
        shell = stub.modifiers.new("thick", "SOLIDIFY")
        shell.thickness = 0.06
        finish(stub, rust)
    ember((0, -1.5, 0.08), 34)
    ember((0.66, -0.5, -0.52), 12)
    ember((-1.25, -0.5, 0.62), 12)
    return (1.3, -5.9, 0.6), (0, 0, 0.08), 56


def anchor():
    """A bolt that held a load, torn out of concrete that was still weak: a cone of the wall comes with it."""
    c = material("concrete", "concrete", (-0.1, -0.5, 0), 1.25, 0.8, 1.9)
    wall = rough_end(box((1.5, 2.2, 4.4), (-1.15, 0.2, 0), c), 0, 1, 0.1, 31, 40)
    bpy.ops.mesh.primitive_cone_add(radius1=0.28, radius2=0.92, depth=0.95, vertices=96, location=(-0.62, -0.25, 0), rotation=(0, math.radians(90), 0))
    cut = bpy.context.object
    k = wall.modifiers.new("hole", "BOOLEAN")
    k.object, k.operation, k.solver = cut, "DIFFERENCE", "EXACT"
    cut.hide_render = True
    # The torn-out cone of concrete, still on its bolt, swung away from the wall.
    bpy.ops.mesh.primitive_cone_add(radius1=0.22, radius2=0.72, depth=0.66, vertices=11, location=(0.38, -0.55, -0.22), rotation=(0, math.radians(104), 0))
    finish(bpy.context.object, c, 0.03)
    steel = material("bolt", "steel", cracks=0)
    rod((-0.1, -0.55, -0.1), (1.55, -0.55, -0.52), 0.13, steel)
    rod((0.94, -0.55, -0.36), (1.14, -0.55, -0.41), 0.3, steel, 6)
    box((0.22, 0.9, 1.7), (0.85, -0.5, -0.5), steel, (0, 14, 0), 0.03)
    ember((-0.55, -0.7, 0.05), 60)
    ember((-0.2, -1.2, 0.2), 14)
    return (2.2, -5.9, 1.2), (-0.05, -0.3, -0.05), 62


def pier():
    """A thin bridge pier with nothing round it, struck by the bow of a ship."""
    c = material("concrete", "concrete", (0.25, -0.4, -0.15), 1.2, 1.1, 2.1)
    rough_end(box((0.9, 0.9, 2.3), (0.3, 0, 1.25), c, (0, 9, 0)), 2, -1, 0.35, 41)
    rough_end(box((1.0, 1.0, 1.5), (0.05, 0, -1.2), c), 2, 1, 0.35, 43)
    box((2.0, 1.25, 0.5), (0.52, 0, 2.6), c, (0, 9, 0), 0.04)
    hull = material("hull", "rust", cracks=0)
    # The bow: a wedge, its stem inside the break.
    mesh = bpy.data.meshes.new("bow")
    pts = [(0.15, 0, 0.18), (-3.4, -1.0, 0.36), (-3.4, 1.0, 0.36), (-0.35, 0, -1.3), (-3.4, -0.6, -1.3), (-3.4, 0.6, -1.3)]
    mesh.from_pydata(pts, [], [(0, 2, 1), (3, 4, 5), (0, 1, 4, 3), (0, 3, 5, 2), (1, 2, 5, 4)])
    mesh.update()
    o = bpy.data.objects.new("bow", mesh)
    bpy.context.collection.objects.link(o)
    finish(o, hull, 0.04)
    rnd = random.Random(9)
    for _ in range(26):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=rnd.uniform(0.05, 0.17), location=(rnd.uniform(0.3, 1.35), rnd.uniform(-0.9, -0.2), rnd.uniform(-0.9, 0.35)),
                                              rotation=(rnd.uniform(0, 3), rnd.uniform(0, 3), rnd.uniform(0, 3)))
        finish(bpy.context.object, c)
    box((9, 7, 0.05), (0, 0, -1.55), water(), bevel=0)
    ember((0.25, -0.85, -0.05), 75)
    return (1.5, -6.6, 1.0), (-0.15, 0, 0.35), 58


PARTS = {"joint": joint, "eyebar": eyebar, "gusset": gusset, "leak": leak, "pipe": pipe, "hanger": hanger, "outlet": outlet, "anchor": anchor, "pier": pier}


def draw(name, out, size, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    world = bpy.data.worlds.new("w")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.002, 0.0055, 0.009, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    at, look, lens = PARTS[name]()
    lamp((-3.5, -4.5, 5), (0.82, 0.92, 1.0), 520, 2.5)
    lamp((4.5, 1.5, 2.5), (0.45, 0.72, 1.0), 380, 2.0)
    lamp((1.5, -6, -2), (0.7, 0.85, 1.0), 90, 3)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    bpy.context.collection.objects.link(cam)
    cam.location, cam.data.lens = at, lens
    cam.rotation_euler = (Vector(look) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    scene.render.engine = "CYCLES"
    scene.cycles.device, scene.cycles.samples, scene.cycles.use_denoising = "CPU", samples, True
    scene.cycles.max_bounces = 5
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.view_settings.view_transform = "Standard"      # AgX turned the orange of the break to salmon
    scene.view_settings.exposure = 0.1
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 92
    scene.render.filepath = os.path.join(os.path.abspath(out), f"{name}.jpg")
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--out", required=True)
    a.add_argument("--only", default="")
    a.add_argument("--size", type=int, default=640)
    a.add_argument("--samples", type=int, default=96)
    v = a.parse_args()
    os.makedirs(v.out, exist_ok=True)
    for part in ([x for x in v.only.split(",") if x] or PARTS):
        draw(part, v.out, v.size, v.samples)
        print("drawn", part)
