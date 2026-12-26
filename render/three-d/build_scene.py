"""BIG-9 Part 1: the Blender scene builder.

Reads one normalized 3D spec (render/three-d/spec.mjs writes it) and renders the clip: parametric primitives
(beams, rods, plates, nuts, decks, towers, dam body, pipe, stacked boxes for a BOP), the kit's materials, a
camera move (orbit / push / fly-in / cutaway), the failure step (rigid break, crack, buckle, twist, flow) and the
labels, in the house look (navy ground, steel parts, ONE orange accent, red failure, thin outlines).

Run by render/three-d/render-3d.mjs, either as

    blender -b --python render/three-d/build_scene.py -- --spec s.json --out frames/ --seconds 8
    python -m bpy render/three-d/build_scene.py -- --spec s.json --out frames/ --seconds 8   (bpy module)

Every number comes from the spec. Nothing here is random: the same spec renders the same frames, so a clip
can be cached and a test can compare it.
"""
import json
import math
import os
import sys
import time

import bpy
import bmesh
from mathutils import Vector

# --------------------------------------------------------------------------------------------- arguments


def args_after_dashdash():
    argv = sys.argv
    return argv[argv.index("--") + 1:] if "--" in argv else []


def parse_args(argv):
    o = {"spec": "", "out": "", "seconds": 8.0, "fps": 30, "width": 1920, "height": 1080,
         "samples": 16, "outlines": True, "frame_limit": 0, "frames": 0, "start_frame": 1, "end_frame": 0}
    i = 0
    while i < len(argv):
        a = argv[i]
        nxt = argv[i + 1] if i + 1 < len(argv) else None
        if a == "--spec":
            o["spec"] = nxt; i += 2
        elif a == "--out":
            o["out"] = nxt; i += 2
        elif a == "--seconds":
            o["seconds"] = float(nxt); i += 2
        elif a == "--fps":
            o["fps"] = int(nxt); i += 2
        elif a == "--width":
            o["width"] = int(nxt); i += 2
        elif a == "--height":
            o["height"] = int(nxt); i += 2
        elif a == "--samples":
            o["samples"] = int(nxt); i += 2
        elif a == "--limit":
            o["frame_limit"] = int(nxt); i += 2
        elif a == "--frames":
            o["frames"] = int(nxt); i += 2
        elif a == "--start-frame":
            o["start_frame"] = int(nxt); i += 2
        elif a == "--end-frame":
            o["end_frame"] = int(nxt); i += 2
        elif a == "--no-outlines":
            o["outlines"] = False; i += 1
        else:
            i += 1
    if not o["spec"] or not o["out"]:
        raise SystemExit("build_scene: --spec and --out are required")
    return o


# --------------------------------------------------------------------------------------------- helpers


def srgb(hexcol):
    """sRGB hex -> linear RGB, which is what Blender's shader inputs take."""
    h = hexcol.lstrip("#")
    out = []
    for k in (0, 2, 4):
        c = int(h[k:k + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def mesh_object(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    # Outward normals, whatever order the primitive's faces were written in: a face lit from behind is a
    # black part in Cycles, which is how a ground plane can read as a void.
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.update()
    return link(bpy.data.objects.new(name, me))


def material(name, hexcol, metallic=0.0, rough=0.55, emit=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    col = (*srgb(hexcol), 1.0)
    b.inputs["Base Color"].default_value = col
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metallic
    for key in ("Emission Color", "Emission"):
        if key in b.inputs:
            b.inputs[key].default_value = col
            break
    if "Emission Strength" in b.inputs:
        b.inputs["Emission Strength"].default_value = emit
    m.diffuse_color = col
    return m


def assign(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    return obj


def outline_material():
    """The house look's thin outline, as geometry rather than Freestyle (Freestyle's visibility pass costs
    more per frame than the render itself): a solidified shell with flipped normals, drawn only where the
    camera sees its back side, so every part keeps a one-pixel dark edge from any angle."""
    m = bpy.data.materials.get("outline")
    if m:
        return m
    m = bpy.data.materials.new("outline")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    mix = nt.nodes.new("ShaderNodeMixShader")
    trans = nt.nodes.new("ShaderNodeBsdfTransparent")
    emi = nt.nodes.new("ShaderNodeEmission")
    emi.inputs["Color"].default_value = (0.006, 0.016, 0.034, 1.0)
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    # Culling by hand: the shell's camera-facing side is transparent (a cull), so only the rim left outside
    # the part itself draws, which is the outline.
    nt.links.new(geo.outputs["Backfacing"], mix.inputs["Fac"])
    nt.links.new(trans.outputs[0], mix.inputs[1])
    nt.links.new(emi.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    m.diffuse_color = (0.0, 0.0, 0.0, 1.0)
    return m


# Set from --no-outlines: the house look draws thin outlines unless the caller turns them off.
OUTLINES = True


def add_outline(obj, thickness):
    """A thin shell around a part: the outline the kit draws as a stroke, in 3D."""
    if not OUTLINES:
        return obj
    mod = obj.modifiers.new("outline", "SOLIDIFY")
    mod.thickness = max(0.004, thickness)
    mod.offset = 1.0
    mod.use_flip_normals = False
    mod.use_rim = False
    mod.material_offset = 1
    obj.data.materials.append(outline_material())
    return obj


def box_mesh(size):
    sx, sy, sz = [s / 2.0 for s in size]
    v = [(-sx, -sy, -sz), (sx, -sy, -sz), (sx, sy, -sz), (-sx, sy, -sz),
         (-sx, -sy, sz), (sx, -sy, sz), (sx, sy, sz), (-sx, sy, sz)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return v, f


def cylinder_mesh(radius, depth, segments=24, inner=0.0):
    """A cylinder along Z; with `inner` it is a tube (a pipe, a casing)."""
    v, f = [], []
    hz = depth / 2.0
    for z in (-hz, hz):
        for i in range(segments):
            a = 2 * math.pi * i / segments
            v.append((radius * math.cos(a), radius * math.sin(a), z))
    for i in range(segments):
        j = (i + 1) % segments
        f.append((i, j, segments + j, segments + i))
    if inner > 0:
        base = len(v)
        for z in (-hz, hz):
            for i in range(segments):
                a = 2 * math.pi * i / segments
                v.append((inner * math.cos(a), inner * math.sin(a), z))
        for i in range(segments):
            j = (i + 1) % segments
            f.append((base + segments + i, base + segments + j, base + j, base + i))
        for i in range(segments):
            j = (i + 1) % segments
            f.append((i, j, base + j, base + i))
            f.append((segments + j, segments + i, base + segments + i, base + segments + j))
    else:
        f.append(tuple(range(segments - 1, -1, -1)))
        f.append(tuple(range(segments, segments * 2)))
    return v, f


def cutaway_pipe_mesh(radius, depth, inner, arc_degrees, start_degrees, segments=64):
    """Closed annular sector, opening toward the viewer. All dimensions are schematic."""
    if not (0 < inner < radius and 0 < arc_degrees < 360):
        raise ValueError("cutaway pipe needs a positive wall and a partial arc")
    count = max(8, math.ceil(segments * arc_degrees / 360))
    n = count + 1
    hz = depth / 2
    start, sweep = math.radians(start_degrees), math.radians(arc_degrees)
    v, f = [], []
    for r in (radius, inner):
        for z in (-hz, hz):
            for i in range(n):
                a = start + sweep * i / count
                v.append((r * math.cos(a), r * math.sin(a), z))
    for i in range(count):
        j = i + 1
        f.extend(((i, j, n+j, n+i), (3*n+i, 3*n+j, 2*n+j, 2*n+i),
                  (i, 2*n+i, 2*n+j, j), (n+i, n+j, 3*n+j, 3*n+i)))
    # Close the two exposed cut faces, not the missing front sector.
    f.extend(((0, n, 3*n, 2*n), (count, 2*n+count, 3*n+count, n+count)))
    return v, f


def poly_prism(profile, width):
    """Extrude a 2D profile (x, z) along Y by `width`: the dam body, a tower, a plate with a shape."""
    v, f = [], []
    hy = width / 2.0
    n = len(profile)
    for y in (-hy, hy):
        for (x, z) in profile:
            v.append((x, y, z))
    f.append(tuple(range(n - 1, -1, -1)))
    f.append(tuple(range(n, 2 * n)))
    for i in range(n):
        j = (i + 1) % n
        f.append((i, j, n + j, n + i))
    return v, f


def orient_between(obj, a, b):
    a, b = Vector(a), Vector(b)
    d = b - a
    obj.location = (a + b) / 2.0
    if d.length > 1e-9:
        obj.rotation_mode = "QUATERNION"
        obj.rotation_quaternion = d.to_track_quat("Z", "Y")
    return obj


# --------------------------------------------------------------------------------------------- scene


def reset_scene(o):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = max(1, o["samples"])
    sc.cycles.use_adaptive_sampling = True
    # Some distro Cycles builds accept the setting but abort at the first frame.
    import _cycles
    sc.cycles.use_denoising = getattr(_cycles, "with_openimagedenoise", True)
    try:
        sc.cycles.denoiser = "OPENIMAGEDENOISE"
    except (AttributeError, TypeError):
        pass
    sc.cycles.max_bounces = 4
    sc.cycles.diffuse_bounces = 2
    sc.cycles.glossy_bounces = 2
    sc.cycles.transmission_bounces = 2
    sc.cycles.seed = 7
    sc.render.resolution_x = o["width"]
    sc.render.resolution_y = o["height"]
    sc.render.resolution_percentage = 100
    sc.render.fps = o["fps"]
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGB"
    sc.render.film_transparent = False
    sc.render.use_persistent_data = True
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    sc.cycles.transparent_max_bounces = 8
    sc.cycles.sample_clamp_indirect = 2.0
    return sc


def build_world(palette):
    world = bpy.data.worlds.new("world")
    bpy.context.scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes.get("Background")
    bg.inputs["Color"].default_value = (*srgb(palette["navy"]), 1.0)
    bg.inputs["Strength"].default_value = 0.7
    # A soft vertical lift, so the ground reads dark and the air above it reads navy, never flat black.
    grad = nt.nodes.new("ShaderNodeTexGradient")
    grad.gradient_type = "LINEAR"
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Rotation"].default_value[1] = math.radians(90)
    tex = nt.nodes.new("ShaderNodeTexCoord")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (*srgb("#07121f"), 1.0)
    ramp.color_ramp.elements[1].color = (*srgb("#17324e"), 1.0)
    nt.links.new(tex.outputs["Generated"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], grad.inputs["Vector"])
    nt.links.new(grad.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])


def add_lights():
    """Key, fill and a cold rim: a technical illustration's light, not a photograph's."""
    for name, loc, energy, size, col in (
        ("key", (6.0, -7.0, 9.0), 4200.0, 7.0, "#FFFFFF"),
        ("fill", (-7.0, -4.0, 5.0), 1500.0, 9.0, "#BFD8E8"),
        ("rim", (0.0, 8.0, 7.0), 2200.0, 7.0, "#4FD1E8"),
    ):
        d = bpy.data.lights.new(name, "AREA")
        d.energy = energy
        d.size = size
        d.color = srgb(col)
        ob = link(bpy.data.objects.new(name, d))
        ob.location = loc
        ob.rotation_mode = "QUATERNION"
        ob.rotation_quaternion = (Vector((0, 0, 2.0)) - Vector(loc)).to_track_quat("-Z", "Y")


def grid_material():
    """The kit's navy ground with its faint one-metre grid, as a shader (no geometry, no cost)."""
    m = bpy.data.materials.new("ground")
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes.get("Principled BSDF")
    b.inputs["Roughness"].default_value = 0.9
    b.inputs["Metallic"].default_value = 0.0
    tex = nt.nodes.new("ShaderNodeTexCoord")
    check = nt.nodes.new("ShaderNodeTexChecker")
    check.inputs["Scale"].default_value = 1.0
    check.inputs["Color1"].default_value = (*srgb("#12293d"), 1.0)
    check.inputs["Color2"].default_value = (*srgb("#0e2131"), 1.0)
    nt.links.new(tex.outputs["Object"], check.inputs["Vector"])
    nt.links.new(check.outputs["Color"], b.inputs["Base Color"])
    m.diffuse_color = (*srgb("#12293d"), 1.0)
    return m


def add_ground(palette, size=(80.0, 80.0)):
    me = mesh_object("ground", *box_mesh((size[0], size[1], 0.2)))
    me.location = (0, 0, -0.1)
    assign(me, grid_material())
    add_outline(me, 0.03)
    return me


# --------------------------------------------------------------------------------------------- primitives


def build_part(p, palette, surface_style=None):
    """One parametric primitive, built at the origin, then placed. Returns the object."""
    shape = p["shape"]
    mat = material(p["material"], palette[p["material"]], metallic=0.65 if p["material"] == "steel" else 0.1,
                   rough=0.35 if p["material"] == "steel" else 0.75,
                   emit=(0.08 if p["material"] in ("cyan", "orange") else 0.0) if surface_style == "schematic-grain" else (0.16 if p["material"] == "orange" and p.get("arcDegrees") is not None else (0.6 if p["material"] in ("cyan", "orange") else 0.0)))

    if surface_style == "schematic-grain" and p["material"] in ("concrete", "water"):
        # Procedural surface grain on this isolated schematic; no archival
        # texture copied, no claim exact real site appearance.
        nt=mat.node_tree
        if not nt.nodes.get("Schematic Surface Detail"):
            noise=nt.nodes.new("ShaderNodeTexNoise")
            noise.name="Schematic Surface Detail"
            noise.inputs["Scale"].default_value=5.0 if p["material"]=="concrete" else 1.8
            noise.inputs["Detail"].default_value=2.0
            bump=nt.nodes.new("ShaderNodeBump")
            bump.inputs["Strength"].default_value=.16 if p["material"]=="concrete" else .32
            bump.inputs["Distance"].default_value=.025 if p["material"]=="concrete" else .065
            nt.links.new(noise.outputs["Fac"],bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"],nt.nodes.get("Principled BSDF").inputs["Normal"])
            if p["material"]=="water":
                nt.nodes.get("Principled BSDF").inputs["Roughness"].default_value=.33
    if shape == "pipe" and p.get("arcDegrees") is not None and p["material"] == "rock":
        # Keep the house palette but give the exposed schematic rock face a
        # subtle procedural relief; no external image or surveyed texture.
        nt = mat.node_tree
        if not nt.nodes.get("Cutaway Rock Relief"):
            noise = nt.nodes.new("ShaderNodeTexNoise")
            noise.name = "Cutaway Rock Relief"
            noise.inputs["Scale"].default_value = 7.5
            noise.inputs["Detail"].default_value = 3.0
            noise.inputs["Roughness"].default_value = 0.65
            bump = nt.nodes.new("ShaderNodeBump")
            bump.inputs["Strength"].default_value = 0.22
            bump.inputs["Distance"].default_value = 0.045
            nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], nt.nodes.get("Principled BSDF").inputs["Normal"])

    if shape == "box" or shape == "plate":
        obj = mesh_object(p["id"], *box_mesh(p["size"]))
        obj.location = p["center"]
    elif shape == "deck":
        obj = mesh_object(p["id"], *box_mesh(p["size"]))
        obj.location = p["center"]
    elif shape == "beam":
        a, b = Vector(p["from"]), Vector(p["to"])
        width = p.get("width", 0.25)
        depth = p.get("depth", width)
        obj = mesh_object(p["id"], *box_mesh((width, depth, (b - a).length)))
        orient_between(obj, a, b)
    elif shape == "rod":
        a, b = Vector(p["from"]), Vector(p["to"])
        r = p.get("radius", 0.03)
        obj = mesh_object(p["id"], *cylinder_mesh(r, (b - a).length, segments=16))
        orient_between(obj, a, b)
    elif shape == "pipe":
        a, b = Vector(p["from"]), Vector(p["to"])
        r = p.get("radius", 0.3)
        wall = p.get("wall", r * 0.18)
        if p.get("arcDegrees") is not None:
            geometry = cutaway_pipe_mesh(r, (b - a).length, r - wall, p["arcDegrees"], p.get("arcStart", 0), segments=p.get("radialSegments", 64))
        else:
            geometry = cylinder_mesh(r, (b - a).length, segments=p.get("radialSegments", 28), inner=max(0.01, r - wall))
        obj = mesh_object(p["id"], *geometry)
        if p.get("smoothSides") and p.get("arcDegrees") is None:
            for face in obj.data.polygons:
                if abs(face.normal.z) < 0.1:
                    face.use_smooth = True
        orient_between(obj, a, b)
    elif shape == "nut":
        obj = mesh_object(p["id"], *cylinder_mesh(p.get("radius", 0.2), p.get("height", 0.16), segments=6))
        obj.location = p["center"]
        bore = p.get("bore", p.get("radius", 0.2) * 0.45)
        cut = mesh_object(p["id"] + "-bore", *cylinder_mesh(bore, p.get("height", 0.16) * 3.0, segments=16))
        cut.location = p["center"]
        mod = obj.modifiers.new("bore", "BOOLEAN")
        mod.operation = "DIFFERENCE"
        mod.object = cut
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(cut, do_unlink=True)
    elif shape == "bolt":
        obj = mesh_object(p["id"], *cylinder_mesh(p.get("radius", 0.18), p.get("height", 0.1), segments=20))
        obj.location = p["center"]
    elif shape == "sphere":
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=12, radius=p.get("radius", 0.2))
        me = bpy.data.meshes.new(p["id"])
        bm.to_mesh(me)
        bm.free()
        obj = link(bpy.data.objects.new(p["id"], me))
        obj.location = p["center"]
    elif shape == "tower":
        cx, cy, cz = p["center"]
        h = p["height"]
        w = p.get("width", 1.2)
        d = p.get("depth", w)
        waist = p.get("crest", 0.55)
        if p.get("threeWing"):
            # One closed, connected Y-plan prism, not three separate towers.
            # Each wing joins the central triangular core at every elevation.
            # The dimensions are qualitative; no structural or aerodynamic simulation.
            plan = []
            for i in range(3):
                a = math.pi / 2 + i * 2 * math.pi / 3
                for offset, r in ((-0.19, 1), (0.19, 1), (math.pi / 3, 0.36)):
                    plan.append((w/2*r*math.cos(a+offset), d/2*r*math.sin(a+offset)))
            v = [(x, y, 0) for x, y in plan] + [(x*waist, y*waist, h) for x, y in plan]
            f = [(2,5,8), (11,14,17)]
            for i in range(3):
                a = i*3
                wing = ((a-1)%9, a, a+1, a+2)
                f.extend([wing, tuple(k+9 for k in wing)])
            f.extend((i, (i+1)%9, (i+1)%9+9, i+9) for i in range(9))
        else:
            tw, td = w * waist, d * waist
            v = [(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (w / 2, d / 2, 0), (-w / 2, d / 2, 0),
                 (-tw / 2, -td / 2, h), (tw / 2, -td / 2, h), (tw / 2, td / 2, h), (-tw / 2, td / 2, h)]
            f = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
        obj = mesh_object(p["id"], v, f)
        obj.location = (cx, cy, cz)
    elif shape == "dam":
        cx, cy, cz = p["center"]
        w, thick, h = p["size"]
        crest = p.get("crest", 0.6)
        inset = w * (1.0 - crest) / 2.0
        profile = [(-w / 2, 0.0), (w / 2, 0.0), (w / 2 - inset, h), (-w / 2 + inset, h)]
        obj = mesh_object(p["id"], *poly_prism(profile, thick))
        obj.location = (cx, cy, cz)
    elif shape == "crack":
        a, b = Vector(p["from"]), Vector(p["to"])
        jag = int(p.get("jag", 6))
        thick = p.get("width", 0.03)
        d = b - a
        side = Vector((-d.y, d.x, 0)).normalized() if d.length > 1e-9 else Vector((1, 0, 0))
        v, f = [], []
        for i in range(jag + 1):
            u = i / jag
            base = a + d * u
            off = side * (thick * (1 if i % 2 else -1) * 1.6 * math.sin(math.pi * u) ** 0.5)
            v.append(tuple(base + off))
            v.append(tuple(base - off))
        for i in range(jag):
            f.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))
        obj = mesh_object(p["id"], v, f)
    else:
        raise SystemExit(f"build_scene: unknown shape {shape}")

    assign(obj, mat)
    if shape == "tower" and p.get("threeWing"):
        # Mark the core on the top face using the same mesh (no disconnected cap).
        core_mat = material("schematic-core", palette["orange"], rough=0.5)
        obj.data.materials.append(core_mat)
        wing_mat = material("schematic-wing", palette["cyan"], rough=0.5)
        obj.data.materials.append(wing_mat)
        for face in obj.data.polygons:
            if set(face.vertices) == {11, 14, 17}:
                face.material_index = 1
            elif all(i >= 9 for i in face.vertices):
                face.material_index = 2
    add_outline(obj, 0.012 if shape not in ("rod", "crack") else 0.008)
    obj["spec_id"] = p["id"]
    return obj


# --------------------------------------------------------------------------------------------- timing


def step_window(seconds, n, index):
    """The same window the 2D kit uses: half a second in, eight tenths out, one equal window per step."""
    intro, tail = 0.5, 0.8
    w = max(0.1, (seconds - intro - tail) / max(1, n))
    a = intro + index * w
    return a, a + w


def key_visible(obj, at_frame):
    """A part appears at its step: a quick grow from nothing, so the drawing builds itself."""
    obj.scale = (0.001, 0.001, 0.001)
    obj.keyframe_insert("scale", frame=max(1, at_frame - 1))
    obj.scale = (1.0, 1.0, 1.0)
    obj.keyframe_insert("scale", frame=max(2, at_frame + 6))


def key_axial_reveal(obj, part, first_frame, last_frame):
    """Reveal the cutaway along its axis at fixed radius, not a whole-part pop.
    This is an illustrative material reveal, not a measured flow rate."""
    a, b = Vector(part["from"]), Vector(part["to"])
    initial = 0.001
    # Even a wafer-thin emissive ring can look like material already placed.
    # Do not show any part before the narrated phase actually begins.
    obj.hide_render = True
    obj.keyframe_insert("hide_render", frame=1)
    obj.keyframe_insert("hide_render", frame=max(1, first_frame - 1))
    obj.hide_render = False
    obj.keyframe_insert("hide_render", frame=max(2, first_frame))
    obj.scale = (1.0, 1.0, initial)
    obj.location = a + (b - a) * (initial / 2)
    obj.keyframe_insert("scale", frame=max(1, first_frame - 1))
    obj.keyframe_insert("location", frame=max(1, first_frame - 1))
    obj.scale = (1.0, 1.0, 1.0)
    obj.location = (a + b) / 2
    obj.keyframe_insert("scale", frame=max(first_frame + 1, last_frame))
    obj.keyframe_insert("location", frame=max(first_frame + 1, last_frame))


# --------------------------------------------------------------------------------------------- camera


def build_camera(spec, seconds, fps):
    c = spec["camera"]
    cd = bpy.data.cameras.new("camera")
    cd.lens = c["lens"]
    cd.clip_start = 0.05
    cd.clip_end = 500.0
    cam = link(bpy.data.objects.new("camera", cd))
    bpy.context.scene.camera = cam
    target = link(bpy.data.objects.new("camera-target", None))
    target.location = c["target"]
    con = cam.constraints.new("TRACK_TO")
    con.target = target
    con.track_axis = "TRACK_NEGATIVE_Z"
    con.up_axis = "UP_Y"

    frames = max(2, round(seconds * fps))
    end = frames
    if c["move"] == "orbit":
        base = Vector(c["from"])
        mid = Vector(c["to"])
        ang = math.radians(c["orbitDeg"])
        rel0 = base - Vector(c["target"])
        rel1 = mid - Vector(c["target"])
        # Orbit: swing both ends around the target's Z by half the arc either way.
        def swing(v, a):
            ca, sa = math.cos(a), math.sin(a)
            return Vector((v.x * ca - v.y * sa, v.x * sa + v.y * ca, v.z))
        keys = [(1, Vector(c["target"]) + swing(rel0, -ang / 2)),
                (frames // 2, Vector(c["target"]) + swing(rel1, 0.0)),
                (end, Vector(c["target"]) + swing(rel0, ang / 2))]
    elif c["move"] == "push":
        keys = [(1, Vector(c["from"])), (end, Vector(c["to"]))]
    elif c["move"] == "fly-in":
        # High and far, down to the site: the map's own move, in 3D.
        keys = [(1, Vector(c["from"])), (int(frames * 0.55), Vector(c["from"]).lerp(Vector(c["to"]), 0.55) + Vector((0, 0, 0.6 * Vector(c["from"]).z))), (end, Vector(c["to"]))]
    else:  # cutaway: a push that ends inside the failing part's shell
        keys = [(1, Vector(c["from"])), (int(frames * 0.8), Vector(c["to"]).lerp(Vector(c["target"]), 0.35)), (end, Vector(c["to"]))]

    for f, loc in keys:
        cam.location = loc
        cam.keyframe_insert("location", frame=max(1, min(end, f)))
    return cam, frames


# --------------------------------------------------------------------------------------------- failure


def animate_failure(spec, seconds, fps, objects, palette):
    """The failure step lands on the frame the spec asks for (the film lines it up with the narrator's verb)."""
    fail = spec.get("failure")
    if not fail:
        return None
    frames = max(2, round(seconds * fps))
    at = max(1, min(frames, round(fail["at"] * frames)))
    kind = fail["kind"]
    parts = spec["parts"]
    target_ids = [fail["part"]] if fail.get("part") else [p["id"] for p in parts if p.get("material") == "orange"]
    # The host is the structure the failure happens in: it turns red too, never just a hairline crack.
    if fail.get("host") and fail["host"] not in target_ids:
        target_ids.append(fail["host"])
    red = palette["red"]
    amount = fail.get("amount", 1.0)
    touched = []
    for pid in target_ids:
        obj = objects.get(pid)
        if obj is None:
            continue
        touched.append(pid)
        # The failing part turns red at its failure frame: one accent becomes a failure, and nothing else moves.
        b = obj.data.materials[0].node_tree.nodes.get("Principled BSDF")
        if b is not None:
            base = list(b.inputs["Base Color"].default_value)
            b.inputs["Base Color"].default_value = base
            b.inputs["Base Color"].keyframe_insert("default_value", frame=max(1, at - 1))
            b.inputs["Base Color"].default_value = (*srgb(red), 1.0)
            b.inputs["Base Color"].keyframe_insert("default_value", frame=at + 1)
            for key in ("Emission Color", "Emission"):
                if key in b.inputs:
                    b.inputs[key].default_value = (*srgb(red), 1.0)
                    b.inputs[key].keyframe_insert("default_value", frame=at + 1)
                    break
            if "Emission Strength" in b.inputs:
                b.inputs["Emission Strength"].default_value = 0.0
                b.inputs["Emission Strength"].keyframe_insert("default_value", frame=max(1, at - 1))
                b.inputs["Emission Strength"].default_value = 2.2
                b.inputs["Emission Strength"].keyframe_insert("default_value", frame=at + 1)
        if kind == "rigid-break":
            loc = obj.location.copy()
            rot = obj.rotation_euler.copy()
            obj.keyframe_insert("location", frame=max(1, at - 1))
            obj.keyframe_insert("rotation_euler", frame=max(1, at - 1))
            obj.location = loc + Vector((0.15 * amount, 0.0, -0.55 * amount))
            obj.rotation_euler = (rot.x + 0.35 * amount, rot.y + 0.12 * amount, rot.z)
            obj.keyframe_insert("location", frame=min(frames, at + max(4, fps // 3)))
            obj.keyframe_insert("rotation_euler", frame=min(frames, at + max(4, fps // 3)))
        elif kind == "buckle":
            mod = obj.modifiers.new("buckle", "SIMPLE_DEFORM")
            mod.deform_method = "BEND"
            mod.angle = 0.0
            obj.keyframe_insert('modifiers["buckle"].angle', frame=max(1, at - 1))
            mod.angle = math.radians(38.0 * amount)
            obj.keyframe_insert('modifiers["buckle"].angle', frame=min(frames, at + max(5, fps // 2)))
        elif kind == "twist":
            # A deck twisting about its own long axis (torsion), not bending: the part's ends turn opposite ways.
            mod = obj.modifiers.new("twist", "SIMPLE_DEFORM")
            mod.deform_method = "TWIST"
            mod.deform_axis = fail.get("axis", "X")
            mod.angle = 0.0
            obj.keyframe_insert('modifiers["twist"].angle', frame=max(1, at - 1))
            mod.angle = math.radians(40.0 * amount)
            obj.keyframe_insert('modifiers["twist"].angle', frame=min(frames, at + max(5, fps // 2)))
    if kind == "crack":
        # A crack object named "<part>-crack" grows along its own path over the failure half-second.
        for pid, obj in objects.items():
            if obj.get("is_crack"):
                obj.scale = (1.0, 1.0, 1.0)
                obj["crack_full"] = True
                obj.scale = (0.001, 1.0, 1.0)
                obj.keyframe_insert("scale", frame=max(1, at - 1))
                obj.scale = (1.0, 1.0, 1.0)
                obj.keyframe_insert("scale", frame=min(frames, at + max(5, fps // 2)))
        if not any(o.get("is_crack") for o in objects.values()):
            # No crack was drawn for this spec: the failing part's own silhouette shakes instead of a silent freeze.
            for pid in touched:
                obj = objects[pid]
                obj.keyframe_insert("rotation_euler", frame=max(1, at))
                obj.rotation_euler = (0.0, 0.0, 0.02 * amount)
                obj.keyframe_insert("rotation_euler", frame=min(frames, at + 2))
                obj.rotation_euler = (0.0, 0.0, 0.0)
                obj.keyframe_insert("rotation_euler", frame=min(frames, at + 4))
    return {"at": at, "kind": kind, "parts": touched}


# --------------------------------------------------------------------------------------------- flows


def build_flows(spec, seconds, fps, palette):
    """Water and oil are small spheres moving along the spec's path: a flow a viewer can read, deterministic."""
    flows = spec.get("flows") or []
    if not flows:
        return []
    frames = max(2, round(seconds * fps))
    made = []
    for fl in flows:
        mat = material("flow-" + fl["material"], palette[fl["material"]], rough=0.25, emit=1.2)
        a, b = Vector(fl["from"]), Vector(fl["to"])
        start = round(step_window(seconds, max(1, len(spec["steps"])), fl["step"])[0] * fps)
        span = max(6, frames - start)
        for i in range(min(80, fl["count"])):
            bm = bmesh.new()
            bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=6, radius=fl["radius"])
            me = bpy.data.meshes.new(f'{fl["id"]}-{i}')
            bm.to_mesh(me)
            bm.free()
            ob = link(bpy.data.objects.new(f'{fl["id"]}-{i}', me))
            assign(ob, mat)
            phase = (i / max(1, min(80, fl["count"])))
            jitter = Vector((((i * 37) % 11 - 5) * fl["radius"] * 0.4,
                             ((i * 53) % 13 - 6) * fl["radius"] * 0.4,
                             ((i * 29) % 7 - 3) * fl["radius"] * 0.4))
            if fl.get("continuous"):
                # Staggered illustrative stream: particles stay visible while
                # travelling and wrap without creating a false stop at the end.
                # This is not a measured fluid velocity or particle simulation.
                cycle = max(8, int(span * 0.50))
                f0 = max(1, start + int(phase * cycle))
                ob.scale = (0.001, 0.001, 0.001)
                ob.keyframe_insert("scale", frame=max(1, f0 - 1))
                while f0 <= frames:
                    f1 = f0 + cycle - 2
                    ob.location = a + jitter
                    ob.keyframe_insert("location", frame=f0)
                    ob.scale = (1.0, 1.0, 1.0)
                    ob.keyframe_insert("scale", frame=f0)
                    ob.keyframe_insert("scale", frame=f1)
                    ob.location = b + jitter
                    ob.keyframe_insert("location", frame=f1)
                    ob.scale = (0.001, 0.001, 0.001)
                    ob.keyframe_insert("scale", frame=f1+1)
                    f0 += cycle
                for curve in ob.animation_data.action.fcurves:
                    for point in curve.keyframe_points:
                        point.interpolation = "LINEAR"
                made.append(ob)
                continue
            f0 = max(1, start + int(phase * span * 0.35))
            f1 = min(frames, f0 + max(3, int(span * 0.55)))
            ob.scale = (0.001, 0.001, 0.001)
            ob.keyframe_insert("scale", frame=max(1, f0 - 1))
            ob.scale = (1.0, 1.0, 1.0)
            ob.keyframe_insert("scale", frame=f0)
            ob.location = a + jitter
            ob.keyframe_insert("location", frame=f0)
            ob.location = b + jitter
            ob.keyframe_insert("location", frame=f1)
            ob.scale = (0.001, 0.001, 0.001)
            ob.keyframe_insert("scale", frame=min(frames, f1 + 4))
            made.append(ob)
    return made


# --------------------------------------------------------------------------------------------- labels


def build_labels(spec, seconds, fps, palette, camera):
    n = max(1, len(spec["steps"]))
    mat = material("label", palette["paper"], rough=0.9, emit=1.4)
    out = []
    for lab in spec.get("labels") or []:
        cu = bpy.data.curves.new("label-" + lab["text"], type="FONT")
        cu.body = lab["text"]
        cu.align_x = "LEFT"
        cu.size = lab.get("size", 0.22)
        ob = link(bpy.data.objects.new("label-" + lab["text"], cu))
        ob.location = lab["at"]
        assign(ob, mat)
        con = ob.constraints.new("TRACK_TO")
        con.target = bpy.context.scene.camera
        con.track_axis = "TRACK_Z"
        con.up_axis = "UP_Y"
        if lab["step"] > 0:
            a = round((step_window(seconds, n, lab["step"])[0] + lab.get("delaySeconds", 0)) * fps) + 4
            ob.scale = (0.001, 0.001, 0.001)
            ob.keyframe_insert("scale", frame=max(1, a - 1))
            ob.scale = (1.0, 1.0, 1.0)
            ob.keyframe_insert("scale", frame=max(2, a + 5))
        out.append(ob)
    # The honest note, in the frame's own bottom right (parented to the camera, so it sits in the reserved
    # text zone at every resolution): a schematic says so.
    if spec.get("proportions") != "measured":
        cu = bpy.data.curves.new("note", type="FONT")
        cu.body = "Schematic, not to scale"
        # Derive the safe area from the actual camera lens and render aspect.
        # The former hard-coded position was off screen on a 16:9 camera.
        depth = -2.0
        corners = camera.data.view_frame(scene=bpy.context.scene)
        xs = [v.x * depth / v.z for v in corners]
        ys = [v.y * depth / v.z for v in corners]
        left, right, bottom, top = min(xs), max(xs), min(ys), max(ys)
        cu.size = min((right - left) * 0.035, (top - bottom) * 0.05)
        cu.align_x = "RIGHT"
        note = link(bpy.data.objects.new("note", cu))
        assign(note, mat)
        note.parent = camera
        note.location = (right - (right - left) * 0.05, bottom + (top - bottom) * 0.08, depth)
        out.append(note)
    return out


def animate_elastic_sway(spec, objects, frames):
    """Qualitative cantilever illustration: fixed base, continuous bent silhouette,
    smooth return to the initial shape. Never a measured wind test or failure."""
    m = spec.get("elasticSway")
    if not m:
        return
    ob = objects[m["part"]]
    # Rebuild the tapered prism with multiple cross sections, not just a tilted top.
    p = next(p for p in spec["parts"] if p["id"] == m["part"])
    h, w = p["height"], p.get("width", 1.2)
    d, crest = p.get("depth", w), p.get("crest", 0.55)
    segments = 32
    verts, faces = [], []
    for i in range(segments + 1):
        u = i / segments
        taper = 1 - (1 - crest) * u
        x, y, z = w*taper/2, d*taper/2, h*u
        verts.extend([(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)])
    faces.append((3,2,1,0))
    for i in range(segments):
        for j in range(4):
            a,b=i*4+j,i*4+(j+1)%4
            faces.append((a,b,b+4,a+4))
    faces.append(tuple(range(segments*4,segments*4+4)))
    mat = list(ob.data.materials)
    mesh = bpy.data.meshes.new(ob.name+"-elastic")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    for material in mat:
        mesh.materials.append(material)
    ob.data = mesh
    ob.shape_key_add(name="basis")
    bent = ob.shape_key_add(name="illustrative-deflection")
    axis = 0 if m["axis"] == "X" else 1
    for v in bent.data:
        u = v.co.z / h
        # Smooth cantilever-like optical curve, zero offset and slope at base.
        # This is not an analytical structural calculation.
        v.co[axis] += h*m["amplitude"]*u*u*(3-u)/2
    keys = [(1,0.0),(1+round(m["at"]*(frames-1)),0.0),
            (1+round(m["peak"]*(frames-1)),1.0),
            (1+round(m["end"]*(frames-1)),0.0),(frames,0.0)]
    for f,value in keys:
        bent.value=value
        bent.keyframe_insert(data_path="value",frame=f)
    for fc in mesh.shape_keys.animation_data.action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation="BEZIER"
            kp.handle_left_type="AUTO_CLAMPED"
            kp.handle_right_type="AUTO_CLAMPED"


def animate_rigid_lift(spec, objects, fps, frames):
    """One source-clock curve, a rigid translation and one fixed cable end."""
    m = spec.get("rigidMotion")
    if not m:
        return
    if m["kind"] != "anchored-lift":
        raise ValueError("unsupported rigid motion")
    start = math.ceil(float(m["actionAt"]) * fps) + 1
    finish = round((float(m["actionAt"]) + float(m["duration"])) * fps) + 1
    # Never silently clamp or compress the action to a different voice slot.
    if not 2 <= start < finish <= frames - 1:
        raise ValueError("rigid lift cue/duration outside render clock")
    parts = {p["id"]:p for p in spec["parts"]}
    moving, rod = objects[m["part"]], objects[m["rod"]]
    p = parts[m["rod"]]
    a, b = Vector(p["from"]), Vector(p["to"])
    delta, base = Vector(m["delta"]), moving.location.copy()
    initial = (b-a).length
    for f in range(start-1, finish+1):
        u = max(0.0, min(1.0, (f-start)/(finish-start)))
        u = u*u*(3-2*u)
        end = b+delta*u
        moving.location = base+delta*u
        rod.location = (a+end)/2
        rod.scale.z = (end-a).length/initial
        moving.keyframe_insert("location", frame=f)
        rod.keyframe_insert("location", frame=f)
        rod.keyframe_insert("scale", frame=f)


# --------------------------------------------------------------------------------------------- main


def main():
    global OUTLINES
    o = parse_args(args_after_dashdash())
    OUTLINES = bool(o["outlines"])
    with open(o["spec"], "r", encoding="utf-8") as fh:
        spec = json.load(fh)
    palette = spec.get("palette") or {}
    for key, val in (
        ("navy", "#0B1B2E"), ("steel", "#8FA6B8"), ("concrete", "#9AA3A8"), ("rock", "#6E747A"),
        ("water", "#3FA9C8"), ("oil", "#2A2320"), ("cyan", "#4FD1E8"), ("orange", "#F2A93B"),
        ("red", "#E5533D"), ("paper", "#F1EADB"),
    ):
        palette.setdefault(key, val)

    os.makedirs(o["out"], exist_ok=True)
    reset_scene(o)
    build_world(palette)
    add_lights()
    if spec.get("ground", True):
        add_ground(palette)
    cam, frames = build_camera(spec, o["seconds"], o["fps"])
    if o["frames"]:
        frames = max(2, o["frames"])
    if o["frame_limit"]:
        frames = max(2, min(frames, o["frame_limit"]))

    c = spec["camera"]
    # The corner note sits in the camera's view, bottom right: a text object parented to the camera keeps it
    # in the reserved text zone at every resolution.
    n = max(1, len(spec["steps"]))
    objects = {}
    for p in spec["parts"]:
        ob = build_part(p, palette, spec.get("surfaceStyle"))
        if p["shape"] == "crack":
            ob["is_crack"] = True
        objects[p["id"]] = ob
        # Step 0 is the drawing's first state: it is there from frame one. Only later steps build on.
        if p["step"] > 0:
            window = step_window(o["seconds"], n, p["step"])
            a = round(window[0] * o["fps"])
            if p.get("reveal") == "axial":
                key_axial_reveal(ob, p, a, round(window[1] * o["fps"]))
            else:
                key_visible(ob, a + round(p.get("delaySeconds", 0) * o["fps"]))
    animate_rigid_lift(spec, objects, o["fps"], frames)
    animate_elastic_sway(spec, objects, frames)
    build_flows(spec, o["seconds"], o["fps"], palette)
    build_labels(spec, o["seconds"], o["fps"], palette, cam)
    failure = animate_failure(spec, o["seconds"], o["fps"], objects, palette)

    sc = bpy.context.scene
    # Keep the complete source-time animation and camera; a range repairs only
    # the affected frames without retiming the rest of the clip.
    start = o["start_frame"]
    end = o["end_frame"] or frames
    if not 1 <= start <= end <= frames:
        raise SystemExit("build_scene: invalid frame range")
    sc.frame_start = start
    sc.frame_end = end
    sc.render.filepath = os.path.join(os.path.abspath(o["out"]), "")
    sc.frame_set(start)
    t0 = time.time()
    bpy.ops.render.render(animation=True)
    elapsed = time.time() - t0
    report = {
        "preset": spec.get("preset"),
        "frames": frames,
        "rendered": end - start + 1,
        "frameStart": start,
        "frameEnd": end,
        "seconds": o["seconds"],
        "fps": o["fps"],
        "width": o["width"],
        "height": o["height"],
        "samples": o["samples"],
        "outlines": bool(o["outlines"]),
        "renderSeconds": round(elapsed, 2),
        "secondsPerFrame": round(elapsed / max(1, end - start + 1), 3),
        "failure": failure,
        "cameraMove": c["move"],
        "limited": bool(o["frame_limit"] or start != 1 or end != frames),
    }
    print("RENDER3D_REPORT " + json.dumps(report))


if __name__ == "__main__":
    main()
