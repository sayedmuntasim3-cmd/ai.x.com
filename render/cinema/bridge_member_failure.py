"""A bridge that loses one member, in two forms chosen by the spec's `form`: a steel deck truss whose gusset plate is too
thin (measures: NTSB HAR-08/03) and an eyebar chain with a cracked eyebar (measures: NTSB / FHWA and the sources beside
each figure in the spec). Six shots: whole bridge with traffic, into the joint, the load passing through it, the plate
bowing or the crack, the break, the spans going down. No vehicle is on a falling span; no person is drawn."""
import math
import numpy as np
import bpy
import bmesh
from mathutils import Vector
from failure_kit import (Bits, Builder, beam, box, ease, empty, lamp, mat, pose, puff_mat, puffs, run, sky, sun, water)
from bridge_member_spec import validate

ORANGE, BLUE = "#FF8A2A", "#4FA8FF"


def cars(b, m, x, y, z, k, heading=1):
    body, glass, dark, head, tail = m["cars"][k % len(m["cars"])], m["glass"], m["dark"], m["head"], m["tail"]
    box(b, body, (x, y, z + .68), (4.5, 1.85, .72)); box(b, glass, (x - .2 * heading, y, z + 1.27), (2.4, 1.72, .5))
    box(b, body, (x - .25 * heading, y, z + 1.56), (1.9, 1.74, .1))
    for dx in (-1.45, 1.45):
        for dy in (-.86, .86):
            b.tube(dark, (x + dx, y + dy - .12, z + .34), (x + dx, y + dy + .12, z + .34), .34, 10, caps=True)
    for dy in (-.6, .6):
        box(b, head, (x + 2.26 * heading, y + dy, z + .72), (.04, .34, .18)); box(b, tail, (x - 2.26 * heading, y + dy, z + .74), (.04, .3, .16))


def base_mats():
    return {"glass": mat("window glass", "#1B2A36", .15, .3), "dark": mat("tyre and shadow", "#17191B", .8),
            "head": mat("headlamp", "#FFF1C9", glow=12), "tail": mat("tail lamp", "#FF2A1E", glow=5),
            "cars": [mat(f"car paint {i}", c, .35, .25) for i, c in enumerate(("#8E2F2A", "#2E4A6B", "#C9C9C4", "#23262A", "#4F6350", "#A07A3C"))]}


def flow(mat_, n, path_from, path_to, size):
    """Beads that travel along a member: which way and how fast the force goes. Returns call(phase, show)."""
    a, c = Vector(path_from), Vector(path_to)
    me = bpy.data.meshes.new("bead"); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1); bm.to_mesh(me); bm.free(); me.materials.append(mat_)
    obs = []
    for _ in range(n):
        o = bpy.data.objects.new("bead", me); bpy.context.scene.collection.objects.link(o); obs.append(o)
        o.scale = (size * 2.4, size * .7, size * .7); o.rotation_euler = (c - a).to_track_quat("X", "Z").to_euler()

    def at(phase, show=True):
        for i, o in enumerate(obs):
            u = (phase + i / n) % 1.0
            o.location = a.lerp(c, u); o.hide_render = not show
    return at


def landscape(m, deck_z, half_len, river_half):
    """Banks, bluffs and a far town: where the bridge stands, drawn as a plain river valley, not a survey."""
    g = np.random.default_rng(21)
    earth = mat("river bank", "#55603F", .95, noise=.35, scale=.08)
    rock = mat("bluff rock", "#6F6656", .9, noise=.3, scale=.2)
    tree = mat("trees", "#2F4630", .9, noise=.3, scale=1.2)
    wall = mat("far buildings", "#8C8478", .8, noise=.2)
    glow = mat("far windows", "#FFD48A", glow=2.2)
    b = Builder("bank")
    for s in (-1, 1):
        box(b, rock, (s * (river_half + 10), 0, .8), (14, 12000, 3.6))
        box(b, earth, (s * (river_half + 2010), 0, 1.6), (3990, 12000, 4.2))
        for _ in range(520):
            x = s * (river_half + float(g.uniform(8, 260))); y = float(g.uniform(-520, 700))
            if abs(y) < 45:
                continue
            r = float(g.uniform(2.2, 5.5))
            for k in range(3):
                b.tube(tree, (x, y, 3 + k * r * .55), (x, y, 3 + (k + 1.6) * r * .55), r * (1 - k * .27), 7, r1=r * (.45 - k * .12), caps=True)
        for _ in range(110):
            x = s * (river_half + float(g.uniform(190, 720))); y = float(g.uniform(-200, 900))
            w, h = float(g.uniform(14, 38)), float(g.uniform(8, 44))
            box(b, wall, (x, y, 3.7 + h / 2), (w, w, h))
            for z in np.arange(6, h, 3.4):
                if g.random() < .45:
                    box(b, glow, (x + float(g.uniform(-w / 3, w / 3)), y - w / 2 - .05, float(z) + 3), (1.6, .05, 1.2))
    far = mat("far wooded hills", "#31424A", .95, noise=.25, scale=.02)
    for i in range(46):                 # low hills close the horizon
        a = i / 46 * math.tau
        r = float(g.uniform(1500, 2100)); h = float(g.uniform(45, 110)); w = float(g.uniform(240, 420))
        b.tube(far, (r * math.cos(a), r * math.sin(a), -2), (r * math.cos(a), r * math.sin(a), h), w, 14, r1=w * .25, caps=True)
    b.make()


# ------------------------------------------------------------------------------------------------ steel deck truss
def truss(spec):
    d = spec["dimensions"]
    main, side, cant, panel = d["mainSpanM"], d["sideSpanM"], d["cantileverM"], d["panelM"]
    apart, deck_w, deck_z, t_plate = d["trussSpacingM"], d["deckWidthM"], d["deckHeightM"], d["gussetThicknessM"]
    x0 = -(main / 2 + side + cant)
    n = round((main + 2 * side + 2 * cant) / panel)
    xs = [x0 + i * panel for i in range(n + 1)]
    top = deck_z - 1.6
    d_mid, d_pier = d["depthMidM"], d["depthPierM"]

    def depth(x):
        a = abs(x)
        if a <= main / 2:
            return d_mid + (d_pier - d_mid) * (a / (main / 2)) ** 2
        return d_mid + (d_pier - d_mid) * max(0.0, 1 - (a - main / 2) / side) ** 1.6
    low = [top - depth(x) for x in xs]
    m = base_mats()
    steel = mat("painted truss steel", "#7C8F8A", .55, .3, noise=.18, scale=.5)
    steel2 = mat("truss bracing", "#5F716D", .6, .3, noise=.2, scale=.5)
    concrete = mat("concrete", "#ABA79A", .85, noise=.18, scale=.25)
    road = mat("asphalt", "#4A4D50", .85, noise=.12, scale=.4)
    line = mat("road line", "#E8E2CC", .7, glow=.1)
    cone = mat("traffic cone", "#FF6A13", .6, glow=.25)
    sand = mat("sand pile", "#C4A471", .95, noise=.25, scale=3)
    gravel = mat("gravel pile", "#7E7B74", .95, noise=.35, scale=6)
    machine = mat("yellow equipment", "#E0A61B", .5, .1, noise=.1)

    pieces = {"side south": (0, 8), "main south": (8, 10), "main centre": (10, 18), "main north": (18, 20), "side north": (20, n)}
    joint_i, face = 10, -1          # node U10 on the near truss (y < 0): drawn apart, in detail
    parts, traffic = {}, {}
    for name, (i0, i1) in pieces.items():
        b, cars_b = Builder(name), Builder(name + " traffic")
        root = empty(name); parts[name] = root
        for side_y in (-apart / 2, apart / 2):
            near = side_y * face > 0
            for i in range(i0, i1):
                u0, u1 = (xs[i], side_y, top), (xs[i + 1], side_y, top)
                l0, l1 = (xs[i], side_y, low[i]), (xs[i + 1], side_y, low[i + 1])
                diag = (u0, l1) if i % 2 == 0 else (l0, u1)
                if not (near and i in (joint_i - 1, joint_i)):
                    beam(b, steel, u0, u1, .6, .62)
                    beam(b, steel, *diag, .55, .6)
                beam(b, steel, l0, l1, .62, .66)
                if not (near and i == joint_i):
                    beam(b, steel, u0, l0, .42, .48)
            beam(b, steel, (xs[i1], side_y, top), (xs[i1], side_y, low[i1]), .42, .48)
        for i in range(i0, i1):
            x, a = xs[i], apart / 2
            beam(b, steel2, (x, -a, low[i]), (x, a, low[i]), .3)
            beam(b, steel2, (x, -a, low[i]), (x, a, top), .22); beam(b, steel2, (x, a, low[i]), (x, -a, top), .22)
            beam(b, steel2, (x, -a, low[i]), (xs[i + 1], a, low[i + 1]), .2)
            # floor truss carrying the deck, cantilevered past both main trusses
            beam(b, steel2, (x, -deck_w / 2, deck_z - .55), (x, deck_w / 2, deck_z - .55), .3, .34)
            for yy in np.linspace(-a, a, 5):
                beam(b, steel2, (x, float(yy), top), (x, float(yy), deck_z - .55), .18)
            for sgn in (-1, 1):
                if not (sgn * face > 0 and i == joint_i):
                    beam(b, steel2, (x, sgn * a, top - 1.4), (x, sgn * deck_w / 2, deck_z - .6), .2)
        x_a, x_b = xs[i0], xs[i1]
        box(b, concrete, ((x_a + x_b) / 2, 0, deck_z - .28), (x_b - x_a - .06, deck_w, .45))
        box(b, road, ((x_a + x_b) / 2, 0, deck_z - .02), (x_b - x_a - .06, deck_w - 1.6, .08))
        for yy in np.linspace(-deck_w / 2 + 2.6, deck_w / 2 - 2.6, 8):
            for x in np.arange(x_a + 2, x_b - 2, 9.0):
                box(b, line, (float(x) + 1.5, float(yy), deck_z + .03), (3.0, .15, .012))
        for yy in (-deck_w / 2 + .35, 0, deck_w / 2 - .35):
            box(b, concrete, ((x_a + x_b) / 2, yy, deck_z + .45), (x_b - x_a - .06, .45, .9))
        b.make(root)
        lanes = [-14.0, -10.4, -6.8, -3.2, 3.2, 6.8, 10.4, 14.0]
        shut = {0, 1, 4, 5}         # two outside lanes of one roadway and two inside lanes of the other are closed
        g = np.random.default_rng(100 + i0)
        for li, y in enumerate(lanes):
            if li in shut:
                for x in np.arange(x_a + 3, x_b - 2, 7.0):
                    cars_b.tube(cone, (float(x), y + (1.75 if li in (1, 5) else -1.75), deck_z), (float(x), y + (1.75 if li in (1, 5) else -1.75), deck_z + .8), .22, 8, r1=.03, caps=True)
                continue
            for x in np.arange(x_a + 5 + float(g.uniform(0, 6)), x_b - 4, 12.5):
                cars(cars_b, m, float(x) + float(g.uniform(-2, 2)), y, deck_z, int(g.integers(0, 6)), 1 if y < 0 else -1)
        t_root = empty(name + " traffic root"); t_root.parent = root
        cars_b.make(t_root); traffic[name] = t_root
    # sand, gravel and machines parked over node U10 (NTSB: construction load on the deck above the joint)
    g = np.random.default_rng(5)
    for name, x_mid, items in (("main south", xs[10] - 6, 3), ("main centre", xs[10] + 8, 4)):
        b = Builder("stockpile " + name)
        for k in range(items):
            x = x_mid + (k - items / 2) * 4.6
            r = float(g.uniform(1.9, 2.5))
            b.tube(sand if k % 2 else gravel, (x, -12.2, deck_z), (x, -12.2, deck_z + r * .85), r, 18, r1=.15, caps=True)
        box(b, machine, (x_mid + 1, -6.2, deck_z + 1.2), (4.6, 2.2, 1.5)); box(b, m["glass"], (x_mid - .2, -6.2, deck_z + 2.4), (1.5, 1.7, 1.0))
        beam(b, machine, (x_mid + 3, -6.2, deck_z + 1.9), (x_mid + 7, -6.2, deck_z + 3.1), .35)
        for dx in (-1.6, 1.6):
            for dy in (-1.2, 1.2):
                b.tube(m["dark"], (x_mid + 1 + dx, -6.2 + dy - .2, deck_z + .6), (x_mid + 1 + dx, -6.2 + dy + .2, deck_z + .6), .6, 12, caps=True)
        b.make(parts[name])
    # piers and the girder approaches: these stay standing
    b = Builder("piers and approaches")
    for i in (1, 8, 20, n - 1):
        for y in (-apart / 2, apart / 2):
            b.tube(concrete, (xs[i], y, -3), (xs[i], y, low[i] - .6), 2.2 if i in (8, 20) else 1.6, 20, r1=1.7 if i in (8, 20) else 1.3, caps=True)
            box(b, concrete, (xs[i], y, low[i] - .35), (2.2, 2.2, .6))
        box(b, concrete, (xs[i], 0, low[i] * .55), (1.4, apart, 1.8))
    for s in (-1, 1):
        a, c = abs(x0), abs(x0) + 240
        box(b, concrete, (s * (a + c) / 2, 0, deck_z - .6), (c - a, deck_w, 1.1)); box(b, road, (s * (a + c) / 2, 0, deck_z), (c - a, deck_w - 1.6, .1))
        for yy in (-deck_w / 2 + .35, 0, deck_w / 2 - .35):
            box(b, concrete, (s * (a + c) / 2, yy, deck_z + .45), (c - a, .45, .9))
        for x in np.arange(a + 30, c, 34):
            for y in (-10, 10):
                b.tube(concrete, (s * float(x), y, -2), (s * float(x), y, deck_z - 1), 1.1, 14, caps=True)
    g = np.random.default_rng(9)
    for s in (-1, 1):
        for y in (-6.8, -3.2, 10.4, 14.0):
            for x in np.arange(abs(x0) + 6, abs(x0) + 230, 15):
                cars(b, m, s * float(x + g.uniform(-3, 3)), y, deck_z + .05, int(g.integers(0, 6)), 1 if y < 0 else -1)
    b.make()
    landscape(m, deck_z, abs(x0), main / 2 + side * .62)

    # ------------------------- node U10, near truss: two plates, five members, rivets
    N = Vector((xs[joint_i], face * apart / 2, top))
    dir_l9 = (Vector((xs[9], N.y, low[9])) - N).normalized()
    dir_l11 = (Vector((xs[11], N.y, low[11])) - N).normalized()
    outline = [(-1.85, .42), (1.85, .42), (1.85, -.5), (1.2, -2.0), (.45, -2.3), (-.45, -2.3), (-1.2, -2.0), (-1.85, -.5)]

    def inside(x, z):
        hit = False
        for (ax, az), (bx, bz) in zip(outline, outline[1:] + outline[:1]):
            if (az > z) != (bz > z) and x < ax + (z - az) * (bx - ax) / (bz - az):
                hit = not hit
        return hit

    def tear_z(x):          # the corner the compression diagonal drives into
        return -.62 - .95 * (x + 1.85) * .62 + .07 * math.sin(x * 23) + .05 * math.sin(x * 51)

    def below_tear(x, z):
        return z < tear_z(x)

    def span_z(x):
        """The plate's lower and upper edge above one point of its width (the outline is convex)."""
        cuts = [az + (x - ax_) * (bz - az) / (bx - ax_) for (ax_, az), (bx, bz) in zip(outline, outline[1:] + outline[:1])
                if bx != ax_ and min(ax_, bx) - 1e-9 <= x <= max(ax_, bx) + 1e-9]
        return min(cuts), max(cuts)

    stress = bpy.data.materials.new("gusset plate"); stress.use_nodes = True
    nt, ln = stress.node_tree.nodes, stress.node_tree.links
    bs = nt.get("Principled BSDF"); bs.inputs["Metallic"].default_value = .55; bs.inputs["Roughness"].default_value = .42
    bs.inputs["Base Color"].default_value = (.22, .3, .29, 1)
    att = nt.new("ShaderNodeAttribute"); att.attribute_name = "stress"
    amount = nt.new("ShaderNodeValue"); amount.outputs[0].default_value = 0
    mul = nt.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; ln.new(att.outputs["Fac"], mul.inputs[0]); ln.new(amount.outputs[0], mul.inputs[1])
    bs.inputs["Emission Color"].default_value = (1.0, .16, .02, 1); ln.new(mul.outputs[0], bs.inputs["Emission Strength"])

    plates, rows = [], 70
    columns_x = sorted({round(float(x), 4) for x in np.linspace(-1.85, 1.85, 150)} | {p_[0] for p_ in outline})
    for y_off in (face * .33, -face * .33):
        for torn in (False, True):
            verts, faces, prev = [], [], None
            for x in columns_x:
                lo, hi = span_z(x)
                cut = min(hi, max(lo, tear_z(x)))
                a_, c_ = (lo, cut) if torn else (cut, hi)
                ids = list(range(len(verts), len(verts) + rows + 1))
                verts += [(x, 0, a_ + (c_ - a_) * k / rows) for k in range(rows + 1)]
                if prev:
                    faces += [(prev[0][k], ids[k], ids[k + 1], prev[0][k + 1]) for k in range(rows) if c_ - a_ > 1e-4 or prev[1] > 1e-4]
                prev = (ids, c_ - a_)
            me = bpy.data.meshes.new("gusset"); me.from_pydata(verts, [], faces); me.materials.append(stress)
            base = np.array(verts)
            s = np.exp(-(((base[:, 0] + .75) / .6) ** 2 + ((base[:, 2] + 1.15) / .6) ** 2))
            me.attributes.new("stress", "FLOAT", "POINT").data.foreach_set("value", s.astype(np.float32))
            o = bpy.data.objects.new("gusset", me); bpy.context.scene.collection.objects.link(o)
            o.location = (N.x, N.y + y_off, N.z)
            mod = o.modifiers.new("thickness", "SOLIDIFY"); mod.thickness = t_plate; mod.offset = 0
            plates.append((me, base, torn, o))

    def bulge(x, z, amp):
        return face * amp * np.exp(-(((x + .75) / .62) ** 2 + ((z + 1.15) / .66) ** 2))

    # where the free edge stood before it bowed: a thin line, so the bow reads with the sound off
    was = Builder("edge as drawn")
    y_was = N.y + face * .33
    for a_, c_ in (((-1.85, -.5), (-1.2, -2.0)), ((-1.85, .42), (-1.85, -.5)), ((-1.2, -2.0), (-.45, -2.3))):
        beam(was, mat("drawn line", "#FFFFFF", glow=1.6), (N.x + a_[0], y_was, N.z + a_[1]), (N.x + c_[0], y_was, N.z + c_[1]), .012)
    was = was.make()
    rivet = mat("rivet head", "#9AA8A4", .35, .7)
    rivets = []
    me = bpy.data.meshes.new("rivet"); bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=.036, radius2=.022, depth=.03); bm.to_mesh(me); bm.free(); me.materials.append(rivet)
    spots = []
    for x in np.arange(-1.65, 1.7, .22):
        spots += [(float(x), .16), (float(x), -.16)]
    for v, first in ((dir_l9, .55), (dir_l11, .55), (Vector((0, 0, -1)), .6)):
        perp = Vector((-v.z, 0, v.x))
        for r in np.arange(first, 2.35, .18):
            for e in (-.17, .17):
                q = v * float(r) + perp * e
                if inside(q.x, q.z):
                    spots.append((q.x, q.z))
    for x, z in spots:
        for y_off in (face * (.33 + t_plate), -face * (.33 + t_plate)):
            o = bpy.data.objects.new("rivet", me); bpy.context.scene.collection.objects.link(o)
            o.rotation_euler = (math.pi / 2 * (-1 if y_off * face > 0 else 1) * face, 0, 0)
            rivets.append((o, x, y_off, z, below_tear(x, z)))

    member = mat("joint member steel", "#5E716C", .5, .35, noise=.22, scale=2.5)

    def built_member(name, v, length, w, deep):
        """An H-shaped built-up member from the node along v: two flanges and a web."""
        b = Builder(name)
        a, c = v * .34, v * length
        perp = Vector((-v.z, 0, v.x)) * (deep / 2)
        for sgn in (-1, 1):
            p0, p1 = a + perp * sgn, c + perp * sgn
            q = [p + Vector((0, yy, 0)) + perp.normalized() * e for p in (p0, p1) for yy, e in ((-w / 2, -.025), (w / 2, -.025), (w / 2, .025), (-w / 2, .025))]
            b.add(member, [tuple(p) for p in q], [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
        beam(b, member, a, c, .05, deep)
        o = empty(name, tuple(N)); b.make(o)
        return o

    lengths = lambda i: (Vector((xs[i], N.y, low[i])) - N).length
    m_l9 = built_member("diagonal L9-U10", dir_l9, lengths(9) - .4, .6, .56)
    m_l11 = built_member("diagonal U10-L11", dir_l11, lengths(11) - .4, .6, .52)
    m_v = built_member("vertical U10-L10", Vector((0, 0, -1)), top - low[10] - .3, .58, .36)
    m_w = built_member("chord U9-U10", Vector((-1, 0, 0)), panel, .6, .6)
    m_e = built_member("chord U10-U11", Vector((1, 0, 0)), panel, .6, .6)

    hot = mat("compression arrow", ORANGE, glow=2.5)
    cold = mat("tension arrow", BLUE, glow=2.5)
    front = face * .42
    P = lambda v, r: tuple(N + v * r + Vector((0, front, 0)))
    flows = [flow(hot, 9, P(dir_l9, 5.2), P(dir_l9, .45), .075), flow(cold, 9, P(dir_l11, .45), P(dir_l11, 5.2), .075),
             flow(hot, 6, tuple(N + Vector((-4.4, front, .02))), tuple(N + Vector((-.5, front, .02))), .065),
             flow(cold, 6, tuple(N + Vector((.5, front, .02))), tuple(N + Vector((4.4, front, .02))), .065)]
    fill = lamp((N.x - 2.5, N.y + face * 4.5, N.z - .2), 0, (1.0, .86, .68), 2.5, "AREA", tuple(N + Vector((0, 0, -1))))

    chips = Bits(rivet, 46, 31, tuple(N + Vector((-1.0, face * .42, -1.2))), (.6, .08, .6), (2.2, 2.6, 2.2), (.03, .09), 1.55, .5, 0.0)
    spray = puffs(22, puff_mat("river spray", (.86, .9, .93), .16), 3)
    dust = puffs(16, puff_mat("concrete dust", (.72, .66, .55), .11), 4)
    crumbs = Bits(concrete, 260, 8, (0, 0, 2.5), (60, 16, 1), (6, 6, 15), (.4, 1.8), 1.9, 1.2, 0.0)

    sky((.78, .52, .34), (.11, .22, .45), 1.0, (1.2, .55, .18), (-.75, -.55, .12))
    sun((-.62, -.7, .36), 4.2, (1.0, .74, .48))
    ripple = water(0.0, (.018, .032, .03), 5000, .3)

    def update(t, shot):
        s = t - sum(x["seconds"] for x in spec["shots"][:shot])
        ripple(t)
        fall = shot == 5
        broke = ease(1.5, 4.6, s) if shot == 4 else (1.0 if fall else 0.0)
        amp = {0: 0.0, 1: .015, 2: .02 + .03 * ease(1, 5.5, s), 3: .05 + .21 * ease(.3, 5.0, s), 4: .26 + .12 * ease(0, 1.5, s) + .5 * broke, 5: 0.0}[shot]
        heat = {0: 0.0, 1: 0.0, 2: .5 * ease(.4, 3.5, s), 3: .45 + .5 * ease(0, 4, s), 4: 1.1 * (1 - ease(1.6, 3.0, s)), 5: 0.0}[shot]
        amount.outputs[0].default_value = heat
        node_drop = 1.15 * ease(2.3, 5.5, s) ** 2 if shot == 4 else 0.0
        slide = Vector((.5, 0, .25)) * broke     # it stays between the two plates
        fallen = Vector((-.22, face * .14, -.5)) * broke   # the torn corner drops out     # the squeezed diagonal is driven on, past the torn corner
        for me, base, torn, o in plates:
            v = base.copy()
            v[:, 1] = bulge(v[:, 0], v[:, 2], amp)
            if torn and broke:
                v[:, 0] += fallen.x; v[:, 1] += fallen.y; v[:, 2] += fallen.z
            me.vertices.foreach_set("co", v.astype(np.float32).reshape(-1)); me.update()
            o.location.z = N.z - node_drop
            o.hide_render = fall
        for o, x, y_off, z, torn in rivets:
            dx, dy, dz = tuple(fallen) if torn else (0, 0, 0)
            o.location = (N.x + x + dx, N.y + y_off + float(bulge(x, z, amp)) + dy, N.z + z + dz - node_drop)
            o.hide_render = fall or (torn and broke > .35 and (int(abs(x * 37)) % 3 == 0))
        # L9 turns about its far end: its top follows the bowing plate, then runs into the joint
        turn = math.atan2(amp * .35, lengths(9))
        m_l9.rotation_euler = (0, 0, turn * (-face) * (1 if dir_l9.x < 0 else -1))
        m_l9.location = N + Vector((slide.x, 0, slide.z - node_drop))
        for o in (m_l11, m_v, m_w, m_e):
            o.location = N - Vector((0, 0, node_drop))
        m_e.rotation_euler = (0, .07 * broke if shot == 4 else 0, 0)
        for o in (m_l9, m_l11, m_v, m_w, m_e):
            for c in o.children:
                c.hide_render = fall
        for i, fl in enumerate(flows):
            fl(s * (.16 if i < 2 else .2), shot == 2 or (shot == 3 and s < 2.0))
        fill.data.energy = 0 if shot in (0, 5) else 170
        for o in was:
            o.hide_render = shot != 3
        chips.at(s, shot == 4)
        # traffic: present in the whole view; no vehicle is ever on a span that moves
        for name, root in traffic.items():
            for c in root.children:
                c.hide_render = shot not in (0, 1)
            root.location.x = 0
        # the spans go down: centre first, its south end leading (NTSB), then the rest; time compressed
        def dropped(start, depth_, g=9.0):
            return min(depth_, .5 * g * max(0.0, s - start) ** 2) if fall else 0.0
        c_s, c_n = dropped(.45, deck_z - 5.5, 11), dropped(.75, deck_z - 6.5, 11)
        span_len = xs[18] - xs[10]
        pose(parts["main centre"], (0, 0, deck_z), (c_s + c_n) / 2, ry=-math.atan2(c_s - c_n, span_len), rx=.04 * ease(.6, 2.5, s) if fall else 0)
        a1 = math.asin(min(.98, dropped(.4, xs[10] - xs[8] - 1, 10) / (xs[10] - xs[8]))) if fall else 0
        pose(parts["main south"], (xs[8], 0, low[8]), ry=a1)
        a3 = math.asin(min(.98, dropped(.85, xs[20] - xs[18] - 1, 10) / (xs[20] - xs[18]))) if fall else 0
        pose(parts["main north"], (xs[20], 0, low[20]), ry=-a3)
        pose(parts["side south"], (xs[8], 0, deck_z), dropped(1.5, 12, 8), ry=-(.11 * ease(1.5, 3.0, s)) if fall else 0)
        pose(parts["side north"], (xs[20], 0, deck_z), dropped(1.9, 15, 8), ry=(.14 * ease(1.9, 3.4, s)) if fall else 0, rx=-.05 * ease(2, 3.5, s) if fall else 0)
        for i, o in enumerate(spray):
            age = s - (2.6 + (i % 5) * .12)
            o.hide_render = not fall or age < 0
            if not o.hide_render:
                x = -48 + (i % 11) * 9.4; y = (-1) ** i * (9 + (i % 3) * 5)
                r = 3 + 9 * (1 - math.exp(-age * 2)); h = 3 + 15 * math.sin(min(math.pi, age * 1.5)) * .6
                o.location = (x, y, h * .5); o.scale = (r, r, max(1.5, h * .7 - age))
        for i, o in enumerate(dust):
            age = s - (1.9 + (i % 4) * .2)
            o.hide_render = not fall or age < 0
            if not o.hide_render:
                x = (-118 if i % 2 else 108) + (i % 5) * 9; y = (i % 3 - 1) * 14
                r = 5 + 15 * (1 - math.exp(-age * .9))
                o.location = (x + age * 2.2, y, 9 + age * 2.4); o.scale = (r, r, r * .7)
        crumbs.at(s, fall)
        if fall:
            for i, o in enumerate(crumbs.obs):
                o.hide_render = o.hide_render or o.location.z <= .2

    x = N.x
    cams = [
        [(0, -215, -335, 88, 0, 0, 22, 34), (5.5, -150, -312, 66, 6, 0, 22, 36)],
        [(0, x - 95, -175, 66, x, -11, 24, 40), (2.6, x - 22, -52, 38, x, -11, 30, 45), (5.5, x - 2.6, N.y - 8.6, N.z + .2, x - .2, N.y, N.z - .85, 38)],
        [(0, x - 2.6, N.y - 8.6, N.z + .2, x - .2, N.y, N.z - .85, 38), (5.5, x + 1.2, N.y - 7.4, N.z - .5, x, N.y, N.z - 1.0, 40)],
        [(0, x - 3.6, N.y - 1.5, N.z + .95, x - .95, N.y - .35, N.z - 1.3, 46), (5.5, x - 3.1, N.y - .95, N.z + .92, x - 1.05, N.y - .42, N.z - 1.35, 48)],
        [(0, x + 2.4, N.y - 5.4, N.z - .5, x - .45, N.y, N.z - 1.15, 45), (2.5, x + 2.9, N.y - 5.9, N.z - .7, x - .45, N.y, N.z - 1.3, 45),
         (5.5, x + 4.0, N.y - 9.5, N.z - 1.6, x - .3, N.y, N.z - 1.9, 40)],
        [(0, -118, -232, 34, -6, 0, 20, 32), (2.4, -122, -240, 36, -6, 0, 14, 32), (5.5, -158, -292, 60, -4, 0, 10, 33)],
    ]
    return cams, update


# ------------------------------------------------------------------------------------------------ eyebar chain
def eyebar(spec):
    d = spec["dimensions"]
    main, side = d["mainSpanM"], d["sideSpanM"]
    road, deck_z, tower_h, truss_h = d["deckWidthM"], d["deckHeightM"], d["towerAboveDeckM"], d["trussDepthM"]
    L, W, T, hole, limb = d["eyebarLengthM"], d["eyebarWidthM"], d["eyebarThicknessM"], d["eyeHoleM"] / 2, d["eyeLimbM"]
    R = hole + limb
    m = base_mats()
    silver = mat("aluminium paint", "#B4BABD", .5, .18, noise=.2, scale=.9)
    brace = mat("aluminium paint bracing", "#868E93", .55, .5, noise=.2, scale=.9)
    concrete = mat("stone piers", "#9A9386", .9, noise=.25, scale=.3)
    asphalt = mat("roadway", "#43464A", .85, noise=.12, scale=.4)
    half, top_z = road / 2, deck_z + truss_h
    xt, xa, peak = main / 2, main / 2 + side, deck_z + tower_h
    low_z = top_z + .35

    def chain_z(x):
        a = abs(x)
        if a <= xt:
            return low_z + (peak - low_z) * (a / xt) ** 2
        u = (a - xt) / side
        return peak - (peak - deck_z) * (1.45 * u - .45 * u * u)

    # joints along the chain, one eyebar length apart, counted from the two towers
    def walk(x_from, x_to):
        pts, x = [(x_from, chain_z(x_from))], x_from
        dx = math.copysign(.02, x_to - x_from)
        while (x_to - x) * dx > 0:
            x += dx
            if math.hypot(x - pts[-1][0], chain_z(x) - pts[-1][1]) >= L:
                pts.append((x, chain_z(x)))
        pts.append((x_to, chain_z(x_to)))
        return pts
    west_out, west_in = walk(-xt, -xa), walk(-xt, 0)
    joint = Vector((west_out[1][0], half + .25, west_out[1][1]))        # C13N: first chain joint west of the Ohio (west) tower
    far = Vector((west_out[2][0], half + .25, west_out[2][1]))

    spans = {"side west": (-xa, -xt), "main": (-xt, xt), "side east": (xt, xa)}
    parts, traffic = {}, {}
    for name, (a, c) in spans.items():
        b, cars_b = Builder(name), Builder(name + " traffic")
        root = empty(name); parts[name] = root
        npan = max(2, round((c - a) / 7.6))
        xx = [a + (c - a) * i / npan for i in range(npan + 1)]
        for sgn in (-1, 1):
            y = sgn * (half + .25)
            for i in range(npan):
                x0_, x1_ = xx[i], xx[i + 1]
                beam(b, silver, (x0_, y, deck_z), (x1_, y, deck_z), .32, .45)
                beam(b, silver, (x0_, y, top_z), (x1_, y, top_z), .3, .34)
                beam(b, silver, (x0_, y, deck_z), (x0_, y, top_z), .22)
                beam(b, brace, (x0_, y, deck_z if i % 2 == 0 else top_z), (x1_, y, top_z if i % 2 == 0 else deck_z), .2)
            beam(b, silver, (xx[-1], y, deck_z), (xx[-1], y, top_z), .22)
            for x in xx[1:-1]:      # hangers from the chain
                if chain_z(x) > top_z + .6:
                    beam(b, brace, (x, y, top_z), (x, y, chain_z(x)), .12)
        for x in xx:
            beam(b, brace, (x, -half - .25, deck_z - .35), (x, half + .25, deck_z - .35), .3, .5)
        box(b, asphalt, ((a + c) / 2, 0, deck_z + .02), (c - a - .05, road, .18))
        box(b, concrete, ((a + c) / 2, -half - 1.1, deck_z + .06), (c - a - .05, d["sidewalkM"], .14))
        for x in np.arange(a + 2, c - 2, 6.0):
            box(b, m["head"] if False else concrete, (float(x), 0, deck_z + .12), (2.4, .12, .01))
        b.make(root)
        g = np.random.default_rng(int(abs(a)))
        for y, heading in ((-road / 4, 1), (road / 4, -1)):
            for x in np.arange(a + 3.5, c - 3, 5.9):        # bumper to bumper at the rush hour
                cars(cars_b, m, float(x) + float(g.uniform(-.35, .35)), y, deck_z + .1, int(g.integers(0, 6)), heading)
        t_root = empty(name + " traffic root"); t_root.parent = root
        cars_b.make(t_root); traffic[name] = t_root

    # the two chains, link by link; the links at joint C13N on the near (north) chain are drawn apart, in detail
    def link_bars(b, p, q, y, m_, skip_sister=False):
        p, q = Vector((p[0], y, p[1])), Vector((q[0], y, q[1]))
        for off in (-.07, .07):
            o = Vector((0, off, 0))
            beam(b, m_, p + o, q + o, W, T * .94)
            for c_, e in ((p, q), (q, p)):
                ax = (e - c_).normalized()
                b.tube(m_, c_ + o + Vector((0, -T / 2, 0)), c_ + o + Vector((0, T / 2, 0)), R * .93, 14, caps=True)
    chains = {}
    for name, pts in (("side west", west_out), ("main west", west_in), ("main east", [(-x, z) for x, z in west_in]), ("side east", [(-x, z) for x, z in west_out])):
        for sgn in (-1, 1):
            b = Builder(f"chain {name} {sgn}")
            y = sgn * (half + .25)
            root = empty(f"chain {name} {sgn}"); chains[name, sgn] = root
            for i, (p, q) in enumerate(zip(pts, pts[1:])):
                if not (sgn > 0 and name == "side west" and i in (0, 1)):
                    link_bars(b, p, q, y, silver)
                if not (sgn > 0 and name == "side west" and i == 0):
                    b.tube(silver, (q[0], y - .17, q[1]), (q[0], y + .17, q[1]), hole * .6, 12, caps=True)
            b.make(root)

    # towers: rocker towers, two legs each, free at the foot
    towers = {}
    for name, x in (("west", -xt), ("east", xt)):
        b = Builder("tower " + name)
        for sgn in (-1, 1):
            y = sgn * (half + .25)
            for dx in (-1.25, 1.25):
                beam(b, silver, (x + dx * 1.5, y, deck_z - 1.0), (x + dx * .35, y, peak - .6), .5, .6)
            for k in range(8):
                f0, f1 = k / 8, (k + 1) / 8
                z0, z1 = deck_z - 1 + f0 * (tower_h + .4), deck_z - 1 + f1 * (tower_h + .4)
                w0, w1 = 1.25 * (1.5 - 1.15 * f0), 1.25 * (1.5 - 1.15 * f1)
                beam(b, brace, (x - w0, y, z0), (x + w1, y, z1), .16); beam(b, brace, (x + w0, y, z0), (x - w1, y, z1), .16)
                beam(b, brace, (x - w1, y, z1), (x + w1, y, z1), .18)
            box(b, silver, (x, y, peak - .3), (1.5, .8, .7))
        for z in (deck_z + 9, deck_z + tower_h * .62, peak - 1.4):
            beam(b, silver, (x, -half, z), (x, half, z), .5, .8)
        beam(b, brace, (x, -half, deck_z + 9), (x, half, deck_z + tower_h * .62), .2); beam(b, brace, (x, half, deck_z + 9), (x, -half, deck_z + tower_h * .62), .2)
        root = empty("tower " + name); b.make(root); towers[name] = root
    b = Builder("piers and approaches")
    for s in (-1, 1):
        box(b, concrete, (s * xt, 0, (deck_z - 1.4) / 2 - 1.5), (6.5, road + 4.0, deck_z + 1.6))
        box(b, concrete, (s * (xa + 5), 0, deck_z / 2 - 2), (10, road + 5, deck_z + 2))
        box(b, asphalt, (s * (xa + 70), 0, deck_z - .25), (130, road, .5))
        for x in np.arange(xa + 30, xa + 135, 22):
            box(b, concrete, (s * float(x), 0, deck_z / 2 - 1), (2.2, road, deck_z))
        g = np.random.default_rng(3)
        for y, heading in ((-road / 4, 1), (road / 4, -1)):
            for x in np.arange(xa + 4, xa + 120, 6.2):
                cars(b, m, s * float(x), y, deck_z + .02, int(g.integers(0, 6)), heading)
    b.make()
    landscape(m, deck_z, xa, xt + side * .7)

    # ------------------------- joint C13N: eyebar 330 (outer, cracked), its sister, the next link's bars, the pin
    steel = mat("eyebar steel", "#8E969A", .42, .75, noise=.28, scale=7)
    sister_m = mat("sister eyebar steel", "#767F84", .45, .75, noise=.28, scale=7)
    rust = mat("stain at the flaw", "#6E3A1E", .85, .1, noise=.4, scale=60)
    black = mat("crack", "#060504", 1.0)
    face_m = mat("fresh brittle face", "#C9CDD0", .65, .6, noise=.5, scale=90)
    ax = (far - joint).normalized()                 # along eyebar 330, away from the joint
    up = Vector((-ax.z, 0, ax.x))
    up = up if up.z > 0 else -up
    length = (far - joint).length

    def arc(name, m_, y, a0, a1, r_in=hole, r_out=R, steps=30):
        verts, faces = [], []
        for i in range(steps + 1):
            a = math.radians(a0 + (a1 - a0) * i / steps)
            u = ax * math.cos(a) + up * math.sin(a)
            for r in (r_in, r_out):
                for yy in (-T / 2, T / 2):
                    verts.append(tuple(u * r + Vector((0, yy, 0))))
        for i in range(steps):
            j = i * 4
            faces += [(j, j + 2, j + 6, j + 4), (j + 1, j + 5, j + 7, j + 3), (j + 2, j + 3, j + 7, j + 6), (j, j + 4, j + 5, j + 1)]
        faces += [(0, 1, 3, 2), (steps * 4, steps * 4 + 2, steps * 4 + 3, steps * 4 + 1)]
        me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.materials.append(m_)
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
        o.location = joint + Vector((0, y, 0))
        return o

    def bar_body(name, m_, y, far_end=True):
        b = Builder(name)
        beam(b, m_, ax * (R * .72), ax * (length - R * .72), W, T * .94)
        if far_end:
            b.tube(m_, ax * length + Vector((0, -T / 2, 0)), ax * length + Vector((0, T / 2, 0)), R, 28, caps=True)
        o = empty(name, tuple(joint + Vector((0, y, 0)))); b.make(o)
        return o

    y330, ysis = .075, -.075
    # the arc is split where the metal parts: 270 degrees (lower limb of the eye), 90 degrees (upper limb)
    low_a = arc("eye 330 lower near", steel, y330, 270, 330)
    low_b = arc("eye 330 lower far", steel, y330, 180, 270)
    up_a = arc("eye 330 upper near", steel, y330, 30, 90)
    up_b = arc("eye 330 upper far", steel, y330, 90, 180)
    neck = arc("eye 330 neck", steel, y330, -30, 30)
    body = bar_body("eyebar 330", steel, y330)
    sis = [arc("sister eye", sister_m, ysis, 0, 360), bar_body("sister eyebar", sister_m, ysis)]
    back = Vector((west_out[0][0], joint.y, west_out[0][1]))
    inner = []
    for y in (-.0, -.15):
        b = Builder(f"inner link {y}")
        v = back - joint
        u = v.normalized()
        beam(b, sister_m, u * (R * .72), v, W, T * .94)
        for c_ in (Vector((0, 0, 0)), v):
            ring = [(c_ + (ax * math.cos(a) + up * math.sin(a)) * r + Vector((0, yy, 0))) for a in np.linspace(0, 2 * math.pi, 37)[:-1] for r in (hole, R) for yy in (-T / 2, T / 2)]
            faces = []
            for i in range(36):
                j, k = i * 4, ((i + 1) % 36) * 4
                faces += [(j, j + 2, k + 2, k), (j + 1, k + 1, k + 3, j + 3), (j + 2, j + 3, k + 3, k + 2), (j, k, k + 1, j + 1)]
            b.add(sister_m, [tuple(p) for p in ring], faces)
        o = empty(f"inner link {y}", tuple(joint + Vector((0, y, 0)))); b.make(o); inner.append(o)
    b = Builder("pin C13N")
    pin_m = mat("pin steel", "#5C646A", .35, .85, noise=.15, scale=20)
    b.tube(pin_m, (0, -.18, 0), (0, .118, 0), hole * .985, 32, caps=True)
    b.tube(pin_m, (0, .11, 0), (0, .135, 0), hole * .62, 6, caps=True)
    beam(b, brace, (0, -.04, -hole), (0, -.04, -(joint.z - top_z)), .13)
    pin = empty("pin", tuple(joint)); b.make(pin)

    # the flaw: rust at the hole edge of the lower limb, then a running line across the limb
    def ribbon(name, m_, pts, widths, y):
        verts, faces = [], []
        for (p, w) in zip(pts, widths):
            verts += [tuple(p + ax * w + Vector((0, y, 0))), tuple(p - ax * w + Vector((0, y, 0)))]
        for i in range(len(pts) - 1):
            faces.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
        me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.materials.append(m_)
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.location = joint
        return o
    jag = [0, .006, -.005, .008, -.003, .007, -.006, .004, -.002, .003, 0, .002, 0]
    crack_pts = [(-up) * (hole + limb * i / 12) + ax * jag[i] for i in range(13)]
    y_face = y330 + T / 2 + .0015
    stain = ribbon("rust stain", rust, crack_pts[:5], [.035, .028, .018, .009, .002], y_face - .0004)
    cracks = [ribbon(f"crack {n_}", black, crack_pts[:n_], [.011 * (1 - i / n_) + .002 for i in range(n_)], y_face + .0006) for n_ in range(2, 14)]
    faces_ = []
    for sgn in (1, -1):
        faces_.append(ribbon("break face", face_m, [(-up) * (hole + limb * i / 12) + ax * (jag[i] + .0) for i in range(13)], [.007] * 13, y_face + .001))

    cold = mat("tension arrow", BLUE, glow=2.2)
    front = Vector((0, y330 + .09, 0))
    flows = [flow(cold, 7, joint + ax * .45 + front, joint + ax * 4.2 + front, .055),
             flow(cold, 5, joint + (back - joint).normalized() * .45 + front, joint + (back - joint).normalized() * 3.4 + front, .055),
             flow(cold, 4, joint + front - Vector((0, .1, .45)), joint + front - Vector((0, .1, 2.6)), .022)]
    fill = lamp(tuple(joint + Vector((-1.4, 2.6, 1.0))), 0, (1.0, .84, .64), 1.6, "AREA", tuple(joint))
    rim = lamp(tuple(joint + Vector((2.0, -1.4, .6))), 0, (.55, .7, 1.0), 1.0, "AREA", tuple(joint))
    chips = Bits(face_m, 30, 41, tuple(joint - up * (hole + limb * .5) + Vector((0, y330, 0))), (.02, .02, .08), (.8, 1.2, .8), (.006, .03), 1.0, .08, -1e9, 4.0)
    spray = puffs(26, puff_mat("river spray", (.8, .86, .95), .14), 13)
    sky((.55, .24, .14), (.018, .04, .13), 1.0, (1.1, .38, .1), (-.8, -.5, .04))
    sun((-.75, -.55, .2), 2.4, (1.0, .56, .32))
    sun((.4, .8, .6), .55, (.5, .65, 1.0))
    ripple = water(0.0, (.006, .016, .028), 5000, .22)
    for s in (-1, 1):                               # street lamps on the approaches: it is dusk in December
        for x in np.arange(xa + 8, xa + 120, 24):
            lamp((s * float(x), -half - 1, deck_z + 6), 500)

    def update(t, shot):
        s = t - sum(x["seconds"] for x in spec["shots"][:shot])
        ripple(t)
        fall = shot == 5
        close = shot in (2, 3, 4)
        fill.data.energy = 60 if close else 0
        rim.data.energy = 35 if close else 0
        # crack: a speck of rust, then it runs; the lower limb parts, the upper limb bends and tears, the sister slips off
        grow = {0: 0, 1: 0, 2: 0, 3: ease(1.6, 5.4, s) * .38, 4: .4 + .6 * ease(.25, .85, s), 5: 1}[shot]
        open_ = ease(.85, 2.4, s) if shot == 4 else (1.0 if fall else 0.0)
        torn = ease(2.7, 3.3, s) if shot == 4 else (1.0 if fall else 0.0)
        slip = ease(3.1, 4.3, s) if shot == 4 else (1.0 if fall else 0.0)
        gone = max(0.0, s - 3.35) if shot == 4 else 0.0
        n_ = int(round(grow * (len(cracks) - 1)))
        stain.hide_render = shot < 3 or open_ > .05 or not close
        for i, c in enumerate(cracks):
            c.hide_render = shot not in (3, 4) or i != n_ or (shot == 3 and s < .8) or open_ > .02
        # eyebar 330 swings about its far pin once the eye is open, and stretches the upper limb first
        swing = .055 * open_ + .14 * torn + min(.9, .35 * gone * gone)
        from mathutils import Matrix
        pivot = joint + ax * length + Vector((0, y330, 0))
        Rm = Matrix.Rotation(swing if up.x * ax.z - up.z * ax.x < 0 else -swing, 4, "Y")
        dropped_end = (Rm @ (joint + Vector((0, y330, 0)) - pivot)) + pivot
        sign = 1 if dropped_end.z < joint.z else -1
        Rm = Matrix.Rotation((swing if up.x * ax.z - up.z * ax.x < 0 else -swing) * sign, 4, "Y")
        M = Matrix.Translation(pivot) @ Rm @ Matrix.Translation(-pivot)
        for o, home in ((neck, None), (body, None), (low_b, None), (up_b, None)):
            o.matrix_world = M @ Matrix.Translation(joint + Vector((0, y330, 0)))
        # the halves still touching the pin stay, then the upper one bends after the bar and lets go
        for o, k_ in ((up_a, .5), (low_a, 0.0)):
            Rh = Matrix.Rotation((Rm.to_euler().y) * k_ * (1 - torn), 4, "Y")
            o.matrix_world = Matrix.Translation(joint + Vector((0, y330, 0))) @ Rh
        # when the lower limb parts, its far half drops away with the bar
        for i, f in enumerate(faces_):
            f.hide_render = not (shot == 4 and open_ > .02)
            if i == 0:
                f.matrix_world = Matrix.Translation(joint)
            else:
                f.matrix_world = M @ Matrix.Translation(joint)
        for o in sis:
            base = joint + Vector((0, ysis - .6 * slip ** 2, -1.4 * max(0, slip - .55) ** 2 * 4 - .5 * 9 * max(0, s - 4.2) ** 2 * (shot == 4)))
            o.location = base
        for o in [neck, body, low_a, low_b, up_a, up_b, stain, pin, *sis, *inner]:
            for c in (list(o.children) or [o]):
                if c.name.startswith(("eye", "sister", "inner", "pin", "rust")):
                    c.hide_render = fall or (c.name.startswith("rust") and (shot < 3 or shot == 4 and open_ > .05))
        pin.location = joint - Vector((0, 0, .5 * 3 * gone ** 2))
        for i, fl in enumerate(flows):
            fl(s * (.14 if i < 2 else .2), shot == 2)
        chips.at(s, shot == 4)
        for name, root in traffic.items():
            for c in root.children:
                c.hide_render = shot not in (0, 1)
            # stop-and-go: the queue creeps
            root.location.x = .5 * math.sin(t * .8) if shot == 0 else 0
        # the spans go down: Ohio side first, then the towers lean east and the rest follows (within about a minute)
        def down(start, most, g=8.0):
            return min(most, .5 * g * max(0.0, s - start) ** 2) if fall else 0.0
        dw = down(.3, deck_z - 2.5)
        pose(parts["side west"], (-(xa), 0, deck_z), dw * .75, ry=math.atan2(dw, side) * .55)
        tw = 1.34 * ease(.9, 3.4, s) ** 2 if fall else 0.0
        pose(towers["west"], (-xt, 0, deck_z - 1), drop=down(2.6, 7), ry=tw)
        dm = down(1.25, deck_z - 3)
        pose(parts["main"], (0, 0, deck_z), dm, rx=.05 * ease(1.3, 3, s) if fall else 0, ry=(.035 * ease(1.2, 2.4, s) - .02 * ease(2.4, 3.2, s)) if fall else 0)
        te = 1.2 * ease(1.9, 4.6, s) ** 2 if fall else 0.0
        pose(towers["east"], (xt, 0, deck_z - 1), drop=down(3.8, 6), ry=te)
        de = down(2.4, deck_z - 3)
        pose(parts["side east"], (xa, 0, deck_z), de * .8, ry=-math.atan2(de, side) * .45)
        for (name, sgn), root in chains.items():
            d_ = {"side west": down(.25, deck_z + 6, 9), "main west": down(.9, deck_z + 8, 9), "main east": down(1.6, deck_z + 8, 9), "side east": down(2.2, deck_z + 5, 9)}[name]
            if shot == 4 and name == "side west" and sgn > 0:
                d_ = .5 * 5 * gone ** 2
            root.location.z = -d_
        for i, o in enumerate(spray):
            when = (1.55, 2.4, 3.1, 3.4)[i % 4]
            age = s - when - (i % 3) * .08
            o.hide_render = not fall or age < 0
            if not o.hide_render:
                x = (-165, -55, 50, 165)[i % 4] + (i % 7 - 3) * 13; y = (-1) ** i * (4 + (i % 3) * 5)
                r = 3 + 10 * (1 - math.exp(-age * 2)); h = 2 + 16 * math.sin(min(math.pi, age * 1.4)) * .6
                o.location = (x, y, h * .45); o.scale = (r, r, max(1.2, h * .65 - age * .8))

    J = joint
    cams = [
        [(0, -295, 252, 70, -20, 0, 30, 38), (5.5, -245, 268, 56, -18, 0, 30, 39)],
        [(0, J.x - 120, 185, 60, J.x + 30, 0, 36, 42), (2.7, J.x - 26, 52, J.z + 10, J.x, J.y, J.z, 45), (5.5, J.x - 1.9, J.y + 4.4, J.z + .7, J.x - .1, J.y, J.z - .05, 48)],
        [(0, J.x - 1.9, J.y + 4.4, J.z + .7, J.x - .1, J.y, J.z - .05, 48), (5.5, J.x + .7, J.y + 3.6, J.z + .25, J.x, J.y, J.z - .1, 52)],
        [(0, J.x - .7, J.y + 2.9, J.z + .1, J.x, J.y, J.z - .12, 65), (5.5, J.x - .25, J.y + 2.1, J.z - .15, J.x, J.y, J.z - .2, 75)],
        [(0, J.x - .6, J.y + 2.1, J.z + .05, J.x - .05, J.y, J.z - .12, 52), (2.8, J.x - .8, J.y + 2.5, J.z + .2, J.x - .15, J.y, J.z - .15, 48),
         (5.5, J.x - 2.2, J.y + 4.8, J.z + .5, J.x - .7, J.y, J.z - .9, 40)],
        [(0, -268, 226, 44, -20, 0, 30, 36), (2.6, -270, 232, 44, -20, 0, 20, 36), (5.5, -305, 272, 66, -18, 0, 12, 37)],
    ]
    return cams, update


def build(spec):
    return truss(spec) if spec["form"] == "steel deck truss" else eyebar(spec)


if __name__ == "__main__":
    run(validate, build)
