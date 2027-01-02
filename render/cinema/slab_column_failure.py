"""A flat slab on columns: the slab punches through around a column, the deck hangs and pulls, and the part of the building
tied to it comes down. Drawn from NIST's published technical findings on Champlain Towers South; what NIST calls open
(which connection first, the order of the columns) is schematic and never labelled as settled. Nobody is drawn.
Layout, sizes not in the sources, weather and timing are schematic. +x is the sea side, the tower stands north (+y)."""
import math
import numpy as np
import bpy
from mathutils import Vector, Matrix
from failure_kit import (Bits, Builder, beam, box, ease, empty, lamp, mat, pose, puff_mat, puffs, run, sky, sun, water)
from slab_column_spec import validate


def build(spec):
    d = spec["dimensions"]
    t_slab, bay, col, gh, story, floors = d["slabThicknessM"], d["bayM"], d["columnM"], d["garageHeightM"], d["storyM"], int(d["storeys"])
    deck_top = -.15
    under = deck_top - t_slab
    concrete = mat("cast concrete", "#A7A296", .85, noise=.22, scale=1.6)
    column_m = mat("column concrete", "#9B968A", .85, noise=.28, scale=3)
    floor_m = mat("garage floor", "#55524C", .7, noise=.25, scale=.8)
    stucco = mat("pale stucco", "#C9C2B2", .85, noise=.12, scale=.3)
    slabedge = mat("floor edge", "#DDD7C8", .8)
    glass = mat("dark window", "#14222E", .12, .35)
    warm = mat("lit window", "#FFCB7A", glow=2.6)
    rail = mat("balcony rail", "#8FA2AC", .35, .5)
    pavers = mat("pavers", "#A98D74", .8, noise=.25, scale=2.2)
    sand = mat("sand bed", "#C7B28A", .95, noise=.2, scale=8)
    soil = mat("planter soil", "#4A3524", .95, noise=.35, scale=9)
    leaf = mat("planting", "#35583A", .8, noise=.35, scale=6)
    steel = mat("rebar", "#6C5F57", .5, .6, noise=.25, scale=14)
    tube = mat("garage tube light", "#EAF2FF", glow=9)
    pool_w = mat("pool water", "#1FB8C4", .05, .1, glow=1.6)
    beach = mat("beach sand", "#8C7C5E", .95, noise=.2, scale=.4)
    crack = mat("crack", "#0A0907", 1.0)
    paving = mat("street", "#2E3033", .8, noise=.15, scale=.5)

    xs_col = [-24 + bay * i for i in range(8)]
    ys_col = [-24 + bay * j for j in range(4)] + [3.6]
    K = (xs_col[3], ys_col[2])            # the column the close shots stand beside (which one went first NIST calls likely, not settled)
    deck_x0, deck_x1, deck_y0, deck_y1 = -27.0, 28.0, -27.5, 4.0
    # ------------------------------------------------------------------------------- ground, beach, sea
    b = Builder("ground")
    box(b, floor_m, (.5, -11.75, under - gh - .2), (deck_x1 - deck_x0, deck_y1 - deck_y0, .4))
    for lo, hi in (((-650, deck_y1, -.5), (60, 650, -.05)), ((-650, -650, -.5), (deck_x0, deck_y1, -.05)),
                   ((deck_x1, -650, -.5), (60, deck_y1, -.05)), ((deck_x0, -650, -.5), (deck_x1, deck_y0, -.05))):
        b.box(paving, lo, hi)
    b.box(beach, (60, -900, -1.6), (96, 900, -.7))
    b.box(paving, (-200, -900, -4.5), (-199, 900, -.05))
    for x in (deck_x0 - .2, deck_x1 + .2):
        box(b, concrete, (x, -11.75, under - gh / 2), (.4, deck_y1 - deck_y0, gh))
    garage_south = Builder("south wall")
    box(garage_south, concrete, (.5, deck_y0 - .2, under - gh / 2), (deck_x1 - deck_x0, .4, gh))
    south = garage_south.make()
    box(b, concrete, (.5, deck_y1 + .2, under - gh / 2), (deck_x1 - deck_x0, .4, gh))
    g = np.random.default_rng(4)
    for x in range(-110, 60, 24):         # street lamps
        b.tube(rail, (x, -48, 0), (x, -48, 7), .12, 8)
        box(b, warm, (x, -48, 7.1), (1.0, .5, .18))
    for _ in range(70):                   # neighbouring blocks far off, a few windows lit
        x, y = float(g.uniform(-420, 40)), float(g.uniform(90, 520)) * (1 if g.random() < .6 else -1.0)
        w, h = float(g.uniform(14, 34)), float(g.uniform(9, 46))
        box(b, concrete, (x, y, h / 2), (w, w, h))
        for z in np.arange(3, h, 3.1):
            for dx in np.arange(-w / 2 + 2, w / 2 - 1, 3.4):
                if g.random() < .1:
                    box(b, warm, (x + float(dx), y - math.copysign(w / 2 + .05, y), float(z)), (1.5, .08, 1.3))
    for x in range(44, 60, 6):
        for y in range(-70, 60, 17):      # palms along the beach walk
            h = float(g.uniform(5, 8))
            b.tube(soil, (x, y, -.3), (x + .6, y, h), .22, 8, r1=.14)
            for k in range(9):
                a = k * math.tau / 9
                mid = (x + .6 + 1.7 * math.cos(a), y + 1.7 * math.sin(a), h + .5)
                b.tube(leaf, (x + .6, y, h), mid, .16, 5, r1=.1); b.tube(leaf, mid, (x + .6 + 3.2 * math.cos(a), y + 3.2 * math.sin(a), h - .6), .1, 5, r1=.02)
    b.make()
    ripple = water(-1.0, (.004, .012, .022), 6000, .45)
    bpy.data.objects["water"].location.x = 6000 + 88
    tubes = Builder("tubes")
    for x in xs_col[1:-1]:
        for y in (-20.5, -13.5, -6.5, .5):
            box(tubes, tube, (x + bay / 2 - 1.2, y, under - gh + 2.38), (1.3, .12, .07))
    tube_obs = tubes.make()
    garage_lamps = [lamp((x, y, under - .62), 85, (.86, .92, 1.0), .25) for x in (-13.5, -6.5, .5, 7.5) for y in (-20.5, -13.5, -6.5, .5)]

    work_light = lamp((K[0] + 2.6, K[1] - 1.6, under - 1.9), 0, (1.0, .88, .7), 1.2, "AREA", (K[0], K[1], under - .5))

    # ------------------------------------------------------------------------------- columns (they stand when the slab goes)
    b = Builder("columns")
    for x in xs_col:
        for y in ys_col:
            box(b, column_m, (x, y, under - gh / 2), (col, col, gh))
            for dx in (-1, 1):
                for dy in (-1, 1):
                    beam(b, steel, (x + dx * col * .3, y + dy * col * .3, under - .02), (x + dx * col * .3, y + dy * col * .3, under + t_slab * .75), .025)
    b.make()

    # ------------------------------------------------------------------------------- the pool deck: one fine sheet that can punch
    step = .22
    nx, ny = int((deck_x1 - deck_x0) / step), int((deck_y1 - deck_y0) / step)
    gx = np.linspace(deck_x0, deck_x1, nx + 1); gy = np.linspace(deck_y0, deck_y1, ny + 1)
    X, Y = np.meshgrid(gx, gy)
    V = np.stack((X, Y, np.zeros_like(X)), -1).reshape(-1, 3)

    def ragged(a, x):
        return .72 + .1 * np.sin(5 * a + x) + .07 * np.sin(11 * a + x * 1.7)
    for x in xs_col:                        # pull the grid onto each punching ring, so its edge is not a staircase
        for y in ys_col[:-1]:
            dx, dy = V[:, 0] - x, V[:, 1] - y
            r, a = np.hypot(dx, dy), np.arctan2(dy, dx)
            near = np.abs(r - ragged(a, x)) < step * .5
            k = ragged(a[near], x) / np.maximum(r[near], 1e-6)
            V[near, 0], V[near, 1] = x + dx[near] * k, y + dy[near] * k
    cx, cy = (gx[:-1] + gx[1:]) / 2, (gy[:-1] + gy[1:]) / 2
    CX, CY = np.meshgrid(cx, cy)
    cone = np.zeros(CX.shape, bool)
    columns = [(x, y) for x in xs_col for y in ys_col[:-1]]
    for (x, y) in columns:
        a = np.arctan2(CY - y, CX - x)
        cone |= np.hypot(CX - x, CY - y) < ragged(a, x)
    pool = (7.0, 17.0, -17.0, -9.0)
    in_pool = (CX > pool[0]) & (CX < pool[1]) & (CY > pool[2]) & (CY < pool[3])
    idx = np.arange((nx + 1) * (ny + 1)).reshape(ny + 1, nx + 1)
    quads = np.stack((idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]), -1)

    def sheet(name, faces, m_top, m_side, z, thick):
        used = np.unique(faces); back = -np.ones(len(V), int); back[used] = np.arange(len(used))
        me = bpy.data.meshes.new(name); me.from_pydata((V[used] + (0, 0, z)).tolist(), [], back[faces].tolist())
        me.materials.append(m_top); me.materials.append(m_side)
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
        mod = o.modifiers.new("t", "SOLIDIFY"); mod.thickness = thick; mod.offset = -1; mod.material_offset_rim = 1
        return o, me, V[used] + (0, 0, z), used

    # the cones stay on their columns; the rest of the sheet is what falls
    fresh = mat("broken concrete", "#D6CBB4", .95, noise=.35, scale=11)
    slab = sheet("pool deck slab", quads[~cone & ~in_pool], concrete, fresh, deck_top, t_slab)
    finish = sheet("pavers", quads[~cone & ~in_pool], pavers, pavers, 0.0, .14)
    caps = sheet("punched cones", quads[cone], concrete, fresh, deck_top, t_slab)
    capfin = sheet("cone pavers", quads[cone], pavers, pavers, 0.0, .14)

    order = {c: .15 + .16 * math.hypot(c[0] - K[0], c[1] - K[1]) / bay + .03 * ((i * 7) % 5) for i, c in enumerate(columns)}

    def field(px, py, state):
        """How far the deck has fallen at (px, py): nothing at a column that still holds, the whole way beside one that punched."""
        drop = np.zeros_like(px)
        for c, p_ in state.items():
            if p_ <= 0:
                continue
            r = np.hypot(px - c[0], py - c[1])
            drop = np.maximum(drop, p_ * np.clip(1 - (r / (bay * 1.45)) ** 2, 0, 1))
        return drop

    def move_deck(state, depth, sag=1.0):
        for o, me, v, used in (slab, finish):
            px, py = v[:, 0], v[:, 1]
            f = field(px, py, state)
            held = np.clip((deck_y1 - py) / 5.0, 0, 1) ** .7          # still tied to the tower along its north edge
            z = -depth * f * held
            wave = .03 * np.sin(px * 1.1 + py * .6) + .018 * np.sin(px * 2.3 - py * 1.7)
            z += wave * np.clip(f * 3, 0, 1) * min(1.0, depth)
            z = np.maximum(z, -(gh - .25) - (v[:, 2] - deck_top) * 0)
            p = v.copy(); p[:, 2] += z
            me.vertices.foreach_set("co", p.astype(np.float32).reshape(-1)); me.update()
        for o, me, v, used in (caps, capfin):
            px, py = v[:, 0], v[:, 1]
            p = v.copy()
            for c, p_ in state.items():
                near = np.hypot(px - c[0], py - c[1]) < 1.1
                p[near, 2] -= .06 * min(1.0, p_ * 3)
            me.vertices.foreach_set("co", p.astype(np.float32).reshape(-1)); me.update()

    # the top bars over the columns, draped by the same fall
    bar_lines = []
    for c in columns:
        if math.hypot(c[0] - K[0], c[1] - K[1]) > bay * 2.1:
            continue
        for k in (-.33, 0.0, .33):
            for horizontal in (True, False):
                pts = [(c[0] + u, c[1] + k) if horizontal else (c[0] + k, c[1] + u) for u in np.linspace(-2.6, 2.6, 27)]
                cu = bpy.data.curves.new("top bar", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = .022; cu.bevel_resolution = 1
                sp = cu.splines.new("POLY"); sp.points.add(len(pts) - 1); cu.materials.append(steel)
                o = bpy.data.objects.new("top bar", cu); bpy.context.scene.collection.objects.link(o)
                bar_lines.append((o, sp, np.array(pts), c))

    def move_bars(state, depth, show):
        for o, sp, pts, c in bar_lines:
            o.hide_render = not (show and state.get(c, 0) > .03)
            if o.hide_render:
                continue
            f = field(pts[:, 0], pts[:, 1], state)
            r = np.hypot(pts[:, 0] - c[0], pts[:, 1] - c[1])
            z = under + t_slab * .6 - depth * f * np.clip((r - .45) / .6, 0, 1)
            z = np.maximum(z, under - gh + .3)
            sp.points.foreach_set("co", np.column_stack((pts, z, np.ones(len(pts)))).astype(np.float32).reshape(-1))

    # cracks ringing the column head, on the underside
    crack_obs = []
    rng = np.random.default_rng(6)
    for i in range(34):
        a = i / 34 * math.tau
        p = Vector((K[0] + math.cos(a) * .74, K[1] + math.sin(a) * .74, under - .004))
        q = Vector((K[0] + math.cos(a + .2) * .74, K[1] + math.sin(a + .2) * .74, under - .004)) + Vector((float(rng.uniform(-.05, .05)), float(rng.uniform(-.05, .05)), 0))
        bb = Builder("ring crack"); beam(bb, crack, p, q, .014, .006)
        out = p + Vector((math.cos(a), math.sin(a), 0)) * float(rng.uniform(.2, .9)) + Vector((float(rng.uniform(-.15, .15)), float(rng.uniform(-.15, .15)), 0))
        if i % 3 == 0:
            beam(bb, crack, p, out, .008, .006)
        crack_obs += bb.make()

    # ------------------------------------------------------------------------------- planters, pool, deck furniture
    planters = []
    for px, py in ((-16.5, -13.5), (-9.5, -20.5), (-2.5, -6.5), (K[0] + 1.6, K[1] + 1.4), (18.5, -20.5), (-16, -2), (21, -4)):
        bb = Builder("planter")
        for sx, sy, w, dp in ((0, -.75, 2.4, .14), (0, .75, 2.4, .14), (-1.13, 0, .14, 1.36), (1.13, 0, .14, 1.36)):
            box(bb, stucco, (px + sx, py + sy, .36), (w, dp, .72))
        box(bb, soil, (px, py, .42), (2.15, 1.36, .5))
        for k in range(16):
            q = (px + float(rng.uniform(-.9, .9)), py + float(rng.uniform(-.5, .5)))
            h = float(rng.uniform(.5, 1.2))
            bb.tube(leaf, (*q, .6), (q[0], q[1], .6 + h), float(rng.uniform(.16, .36)), 7, r1=.03, caps=True)
        root = empty("planter root"); bb.make(root); planters.append((root, px, py))
    bb = Builder("pool basin")
    x0, x1, y0, y1 = pool
    bb.box(concrete, (x0, y0, -1.35), (x1, y1, -1.15))
    for lo, hi in (((x0 - .2, y0, -1.35), (x0, y1, .06)), ((x1, y0, -1.35), (x1 + .2, y1, .06)), ((x0, y0 - .2, -1.35), (x1, y0, .06)), ((x0, y1, -1.35), (x1, y1 + .2, .06))):
        bb.box(slabedge, lo, hi)
    pool_root = empty("pool root"); bb.make(pool_root)
    bb = Builder("pool surface"); bb.box(pool_w, (x0, y0, -.22), (x1, y1, -.12))
    surf = empty("pool water root"); bb.make(surf); surf.parent = pool_root
    glow_pool = lamp((12, -13, .9), 260, (.35, .95, 1.0), 2.5)

    # ------------------------------------------------------------------------------- the building: west leg, middle, east
    parts = {"west": (-45.0, -27.0, -24.0, 22.0), "middle": (-27.0, 4.0, 4.0, 22.0), "east": (4.0, 28.0, 4.0, 22.0)}
    storeys = {k: [] for k in parts}
    g = np.random.default_rng(12)
    for name, (ax0, ax1, ay0, ay1) in parts.items():
        for i in range(floors + 1):
            z = i * story
            inset = 2.0 if i == floors else 0.0          # the penthouse
            x0_, x1_, y0_, y1_ = ax0 + inset, ax1 - inset, ay0 + inset, ay1 - inset
            bb = Builder(f"{name} floor {i}")
            bb.box(slabedge, (x0_, y0_ - (1.4 if not inset else 0), z + story - .22), (x1_, y1_ + (1.4 if not inset else 0), z + story))
            bb.box(stucco, (x0_ + .1, y0_ + 1.0, z), (x1_ - .1, y1_ - 1.0, z + story - .22))
            for side_y, sgn in ((y0_ + 1.0, -1), (y1_ - 1.0, 1)):
                for x in np.arange(x0_ + 1.6, x1_ - 1.0, 3.2):
                    lit = g.random() < .12
                    box(bb, warm if lit else glass, (float(x), side_y + sgn * .03, z + 1.25), (2.2, .06, 2.1))
                    box(bb, stucco, (float(x) + 1.6, side_y + sgn * .6, z + 1.3), (.2, 1.2, 2.5))
                if not inset:
                    edge = side_y + sgn * 2.35
                    box(bb, rail, ((x0_ + x1_) / 2, edge, z + 1.05), (x1_ - x0_, .05, .07))
                    box(bb, glass, ((x0_ + x1_) / 2, edge, z + .6), (x1_ - x0_, .025, .75))
                    for x in np.arange(x0_, x1_, 1.6):
                        box(bb, rail, (float(x), edge, z + .52), (.05, .05, 1.05))
            for side_x, sgn in ((x0_ + .1, -1), (x1_ - .1, 1)):
                for y in np.arange(y0_ + 2.6, y1_ - 2.0, 3.4):
                    lit = g.random() < .1
                    box(bb, warm if lit else glass, (side_x + sgn * .03, float(y), z + 1.3), (.06, 1.9, 1.7))
            root = empty(f"{name} floor {i}"); bb.make(root)
            storeys[name].append((root, ((ax0 + ax1) / 2, (ay0 + ay1) / 2, z)))
    lamp((-6, -6, 3.0), 500, (1.0, .82, .58), 1.0)        # lobby and terrace lights
    lamp((14, -2, 3.0), 400, (1.0, .82, .58), 1.0)
    for x, y in ((50, -40), (-30, -48), (20, -48)):
        lamp((x, y, 8), 2600, (1.0, .76, .45), .6)
    site_light = [lamp((x, y, 14), 0, (1.0, .8, .55), 3.0, "AREA", (0, 8, 6)) for x, y in ((45, -25), (-20, -40))]

    # ------------------------------------------------------------------------------- the section (weight and water), drawn apart
    SX = -900.0
    conc_cut = mat("cut concrete", "#BFB8A6", .9, noise=.2, scale=7)
    water_drop = mat("seeping water", "#5FC7FF", .1, glow=3.2)
    force = mat("weight arrow", "#FF8A2A", glow=6)
    rust = mat("rusting steel", "#6C5F57", .55, .6, noise=.25, scale=20)
    rust_node = rust.node_tree.nodes.get("Principled BSDF")
    bb = Builder("section")
    bb.box(conc_cut, (SX - 4.2, 0, under), (SX + 4.2, 2.4, deck_top))
    bb.box(sand, (SX - 4.2, 0, deck_top), (SX + 4.2, 2.4, -.08)); bb.box(pavers, (SX - 4.2, 0, -.08), (SX + 4.2, 2.4, .0))
    bb.box(column_m, (SX - col / 2, .1, under - gh), (SX + col / 2, .1 + col, under))
    bb.box(concrete, (SX - 9, 3.4, -3.6), (SX + 9, 3.7, 1.4))
    bb.box(floor_m, (SX - 9, -6, under - gh - .3), (SX + 9, 3.4, under - gh))
    for lo, hi in (((SX - 3.5, .2, 0), (SX - 1.3, .35, .72)), ((SX - 3.5, 1.5, 0), (SX - 1.3, 1.65, .72)), ((SX - 3.5, .35, 0), (SX - 3.35, 1.5, .72)), ((SX - 1.45, .35, 0), (SX - 1.3, 1.5, .72))):
        bb.box(stucco, lo, hi)
    bb.box(soil, (SX - 3.35, .02, .02), (SX - 1.45, 1.5, .6))
    for k in range(20):
        q = (SX - 2.4 + float(rng.uniform(-.8, .8)), float(rng.uniform(.3, 1.3)))
        bb.tube(leaf, (*q, .58), (*q, .8 + float(rng.uniform(.1, .6))), float(rng.uniform(.12, .26)), 7, r1=.02, caps=True)
    bb.box(slabedge, (SX + 1.3, 0, 0), (SX + 1.48, 2.4, .7)); bb.box(pool_w, (SX + 1.48, .02, .02), (SX + 4.2, 2.4, .58))
    for x in np.arange(SX - 3.9, SX + 4.0, .33):        # bar ends seen in the cut, then the bars running along it
        for z in (deck_top - .055, under + .045):
            bb.tube(rust, (float(x), -.015, z), (float(x), .3, z), .018, 8, caps=True)
    for z in (deck_top - .08, under + .07):
        bb.tube(rust, (SX - 4.2, -.02, z), (SX + 4.2, -.02, z), .016, 8, caps=True)
    sec = bb.make()
    sec_cracks = []
    for k, x in enumerate((-.62, -.3, .34, .66, -1.35, 1.4)):
        bb = Builder("water crack")
        p = Vector((SX + x, -.024, deck_top - .01))
        for s_ in range(5):
            q = p + Vector((float(rng.uniform(-.05, .05)) - x * .012, 0, -(t_slab - .03) / 5))
            beam(bb, crack, p, q, .012, .008); p = q
        sec_cracks += bb.make()
    drop_me = Builder("drop"); drop_me.box(water_drop, (-.007, -.007, -.026), (.007, .007, .026))
    seed_drop = drop_me.make()[0]
    first = seed_drop.data
    bpy.data.objects.remove(seed_drop)
    drops = []
    for i in range(90):
        o = bpy.data.objects.new("drop", first); bpy.context.scene.collection.objects.link(o)
        drops.append((o, float(rng.uniform(-3.9, 3.9)), float(rng.uniform(0, 1))))
    arrows = []
    for x in (-2.4, 2.4):
        for k in range(4):
            bb = Builder("arrow")
            bb.tube(force, (0, 0, .34), (0, 0, .08), .035, 8, caps=True); bb.tube(force, (0, 0, .09), (0, 0, -.1), .1, 12, r1=.005, caps=True)
            root = empty("arrow"); bb.make(root); arrows.append((root, x, k))
    sec_lamps = [lamp((SX - 2.5, -3.5, 1.4), 0, (1.0, .9, .75), 2.0, "AREA", (SX, 0, -.5)),
                 lamp((SX + 3.0, -2.0, -1.6), 0, (.75, .85, 1.0), 1.5, "AREA", (SX, 1, -.8)),
                 lamp((SX, 2.2, under - .5), 0, (.85, .92, 1.0), .3)]

    # ------------------------------------------------------------------------------- dust, rubble
    grains = Bits(concrete, 220, 21, (K[0], K[1], under - .45), (1.0, 1.0, .25), (.5, .5, .15), (.008, .045), 1.05, 2.6, under - gh + .05, 2.2)
    gdust = puffs(14, puff_mat("garage dust", (.66, .62, .55), .18), 21)
    dust = puffs(46, puff_mat("collapse dust", (.62, .58, .52), .16), 22)
    rubble = Bits(concrete, 420, 23, (.5, 13, 2.0), (28, 9, 1.5), (6, 7, 5), (.35, 1.9), 1.1, 2.4, -.1)
    chunks = Bits(concrete, 130, 24, (K[0], K[1], under - .05), (.75, .75, .03), (.9, .9, .25), (.03, .22), 1.0, 1.6, under - gh + .08, 6.0)

    sky((.035, .06, .12), (.004, .008, .028), 1.0, (.22, .26, .36), (.8, -.35, .35), stars=True)
    sun((.75, -.35, .55), .75, (.62, .74, 1.0))
    sun((-.4, -.8, .5), .16, (.8, .7, .6))

    def update(t, shot):
        s = t - sum(x["seconds"] for x in spec["shots"][:shot])
        ripple(t)
        state, depth = {}, 0.0
        if shot == 3:                                   # punching at one column
            state = {K: ease(1.1, 2.2, s)}
            depth = .04 * ease(.5, 1.1, s) + .42 * ease(1.1, 2.2, s) + .3 * ease(2.2, 5.5, s)
        elif shot == 4:                                 # it spreads; the deck hangs from the tower edge
            state = {c: 1.0 if c == K else ease(order[c], order[c] + 2.0, s) for c in columns}
            depth = .9 + 1.55 * ease(0, 4.6, s)
        elif shot == 5:
            state = {c: 1.0 for c in columns}
            depth = 2.5
        move_deck(state, depth)
        move_bars(state, depth, shot in (3, 4))
        show_cracks = (shot == 1 and s > 2.6) or (shot == 3 and s < 1.5)
        for i, o in enumerate(crack_obs):
            o.hide_render = not (show_cracks and (shot == 3 or i < (s - 2.6) / 2.6 * len(crack_obs)))
        for root, px, py in planters:
            f = float(field(np.array([px]), np.array([py]), state)[0]) if state else 0.0
            root.location = (0, 0, max(-depth * f, -(gh - .6)))
            root.hide_render = shot == 2
        pf = float(field(np.array([12.0]), np.array([-13.0]), state)[0]) if state else 0.0
        pose(pool_root, (12, -13, 0), min(2.2, depth * pf), ry=.12 * pf * min(1.0, depth), rx=-.06 * pf)
        surf.location.z = -1.0 * pf * min(1.0, depth / 1.5)
        glow_pool.data.energy = 260 * (1 - min(1.0, pf * depth / 1.2))
        for o in south:
            o.hide_render = shot in (4,)
        inside_ = shot in (1, 3, 4)
        for l in garage_lamps:
            l.data.energy = 85 if inside_ else (25 if shot == 0 else 0)
        for i, l in enumerate(garage_lamps):            # a lamp rides down with the slab above it, and dims
            f = float(field(np.array([l.location.x]), np.array([l.location.y]), state)[0]) * depth if state else 0.0
            l.location.z = max(under - gh + .4, under - .62 - f)
            if f > 1.2:
                l.data.energy = 30
        work_light.data.energy = 70 if shot == 3 else 0
        for o in tube_obs:
            o.hide_render = shot >= 4
        # section: weight on top, water finding its way down to the steel
        for o in sec + sec_cracks:
            o.hide_render = shot != 2
        for l, e in zip(sec_lamps, (170, 60, 30)):
            l.data.energy = e if shot == 2 else 0
        wet = ease(1.2, 5.0, s) if shot == 2 else 0.0
        grey, orange = np.array((.15, .115, .095)), np.array((.5, .13, .015))
        rust_node.inputs["Base Color"].default_value = (*(grey + (orange - grey) * wet), 1)
        for link in list(rust.node_tree.links):
            if link.to_socket == rust_node.inputs["Base Color"]:
                rust.node_tree.links.remove(link)
        for i, o in enumerate(sec_cracks):
            o.hide_render = shot != 2 or wet < .18 + i * .11
        for o, x, ph in drops:
            u = (ph + s * .16) % 1.0
            below = u > .72
            z = .02 - (u / .72) * (-.02 - under + .02) if not below else under - ((u - .72) / .28) ** 2 * (gh - .1)
            xx = SX + (x if not below else (x * .22))
            o.location = (xx, -.04 if not below else .06 + col * .1, z)
            o.hide_render = shot != 2 or ph > .25 + .75 * ease(0, 3.5, s) or (below and int(ph * 100) % 3 != 0)
        for root, x, k in arrows:
            u = (s * .45 + k / 4) % 1.0
            root.location = (SX + x * (1 - .82 * max(0, u - .35) / .65), -.1, .95 - 1.15 * min(u, .35) / .35 - .02 * u)
            for c in root.children:
                c.hide_render = shot != 2 or s < .4
        chunks.at(s, shot == 3)
        grains.at(s, shot == 3)          # grit raining off the break: a cloud in front of the lens costs minutes a frame
        for i, o in enumerate(gdust):
            age = s - (.4 + (i % 7) * .45) if shot == 4 else -1
            o.hide_render = age < 0
            if not o.hide_render:
                c = columns[(i * 5) % len(columns)]
                r = .8 + 3.0 * (1 - math.exp(-age))
                o.location = (c[0], min(3.0, c[1] + (i % 3)), -.6 + age * .45); o.scale = (r, r, r * .6)
        # the building comes down: the middle first, then the east part leans west and follows; the west part stays
        falling = shot == 5
        for i, l in enumerate(site_light):
            l.data.energy = 14000 if falling else 0
        for name in ("middle", "east"):
            for i, (root, c) in enumerate(storeys[name]):
                if not falling:
                    pose(root, c)
                    continue
                if name == "middle":
                    a = max(0.0, s - .8 - .015 * i)
                    fall_ = min(.5 * 13.0 * a ** 2, c[2] - i * .42)
                    land = fall_ / max(1e-3, c[2] - i * .42) if i else ease(.8, 1.5, s)
                    pose(root, c, fall_, rx=(((i * 37) % 7) - 3) * .018 * land, ry=(((i * 53) % 5) - 2) * .016 * land)
                else:
                    lean = .11 * ease(1.9, 3.2, s)
                    a = max(0.0, s - 2.9 - .02 * i)
                    fall_ = min(.5 * 11.0 * a ** 2, c[2] - i * .48)
                    base = Vector((c[0], c[1], 0))
                    shift = Vector((-math.sin(lean) * c[2] - 1.4 * ease(3.0, 4.2, s), 0, 0))
                    pose(root, c, fall_, shift=tuple(shift), ry=-lean - (((i * 29) % 5) - 2) * .02 * ease(3.0, 4.2, s))
        rubble.at(s, falling)
        for i, o in enumerate(dust):
            starts = .9 + (i % 9) * .12 if i < 26 else 3.0 + (i % 7) * .14
            age = s - starts
            o.hide_render = not falling or age < 0
            if not o.hide_render:
                cx_ = (-24 + (i % 9) * 3.4) if i < 26 else (2 + (i % 8) * 3.6)
                cy_ = 13 + ((i * 7) % 11 - 5) * 2.2
                grow = 1 - math.exp(-age * 1.1)
                r = 3 + 11 * grow
                o.location = (cx_ + (cx_ + 10) * .35 * grow, cy_ + (cy_ - 13) * 1.9 * grow, 1.5 + r * .35 + (i % 4) * age * 1.3)
                o.scale = (r, r, r * .72)

    k0, k1 = K
    inside_z = under - gh + 1.35
    cams = [
        [(0, 112, -112, 30, -6, 2, 15, 36), (5.5, 88, -92, 22, -6, 3, 16, 37)],
        [(0, k0 - 4.9, k1 - 5.6, inside_z - .5, k0 + .2, k1, under - .75, 22), (5.5, k0 - 2.7, k1 - 3.4, inside_z - .2, k0, k1, under - .45, 24)],
        [(0, SX - .9, -7.0, .45, SX, 0, -.55, 48), (5.5, SX + .4, -4.6, -.05, SX, 0, -.5, 50)],
        [(0, k0 + 2.4, k1 - 2.9, under - 1.4, k0, k1, under - .25, 28), (5.5, k0 + 1.9, k1 - 3.2, under - 1.75, k0, k1, under - .55, 27)],
        [(0, k0 + 14, -54, 15, k0 + 1, -8, -1.2, 40), (5.5, k0 + 5, -47, 12, k0, -6, -1.5, 40)],
        [(0, 132, -150, 30, -4, 8, 16, 47), (5.5, 150, -172, 38, -4, 8, 13, 47)],
    ]
    return cams, update


if __name__ == "__main__":
    run(validate, build)
