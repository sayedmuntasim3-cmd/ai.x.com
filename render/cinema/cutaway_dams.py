"""Cutaways of things that hold water back: an earth dam, a concrete dam, a river with a control structure.
Section plane y = 0 faces the camera; water stands on the left. z is up."""
from cutaway import EVENT, ease

D = 14.0  # how far the models run back from the cut face


def label(key, at, off, on=0.2, force=False):
    return (key, at, off, on, force)


def earth_dam(k, spec):
    m = spec["measures"]
    H, C, up, down, w = m["height"], m["crest"] / 2, m["upstreamSlope"], m["downstreamSlope"], m["water"]
    toe_u, toe_d = -C - up * H, C + down * H
    top = H - .6  # the core stops under the crest
    face = lambda z: toe_u + up * z
    # the ground under it
    k.box((-36, 34), (0, D + 7), (-1.8, 0), "soil")
    k.box((-36, 34), (0, D + 7), (-3.8, -1.8), "rock")
    k.box((-36, 34), (0, D + 7), (-6.5, -3.8), "rock2")
    # the bank, zone by zone
    k.prism([(toe_u, 0), (-4.5, 0), (-1.2, top), (0, top), (0, H), (-C, H)], (0, D), "earth")
    k.prism([(5.7, 0), (toe_d, 0), (C, H), (0, H), (0, top), (2.0, top)], (0, D), "earth")
    k.prism([(-4.5, 0), (4.5, 0), (1.2, top), (-1.2, top)], (0, D), "core")
    k.prism([(4.5, 0), (5.7, 0), (2.0, top), (1.2, top)], (0, D), "sand")
    z0, z1 = w - 3.4, w + .9  # stone facing against the waves
    k.prism([(face(z0) - .45, z0), (face(z0) + .05, z0), (face(z1) + .05, z1), (face(z1) - .45, z1)], (0.02, D), "rock")
    k.box((-C + .2, C - .2), (0, D), (H, H + .12), "road")
    k.prism([(-36, 0), (toe_u, 0), (face(w), w), (-36, w)], (0.05, D + 6.5), "water")
    # the spillway beside it: a concrete chute that takes the water round, not over
    k.prism([(-5, 0), (-5, w - .3), (-2.5, w + .05), (15, .9), (toe_d + 5, .5), (toe_d + 5, 0)], (D + .8, D + 5.6), "concrete")
    for y in (D + .2, D + 5.6):
        k.prism([(-6, 0), (-6, H + .4), (-1, H + .4), (17, 2.4), (toe_d + 5, 1.6), (toe_d + 5, 0)], (y, y + .6), "concrete")
    with k.only("spillway"):
        sheet = [(-7, w), (-2.5, w + .25), (15, 1.1), (toe_d + 5, .7)]
        k.prism(sheet + [(x, z - .22) for x, z in reversed(sheet)], (D + .85, D + 5.55), "water")
        runs = [k.flow([(x, y, z + .35) for x, z in sheet], 9, .3, speed=.3) for y in (D + 1.8, D + 3.2, D + 4.6)]

    with k.only("core"):
        ring = k.line([(-4.5, -.15, .1), (-1.2, -.15, top), (1.2, -.15, top), (4.5, -.15, .1), (-4.5, -.15, .1)], .13)
        ring2 = k.line([(5.1, -.18, .1), (1.6, -.18, top), (1.25, -.18, top), (4.55, -.18, .1), (5.1, -.18, .1)], .09)
    path = [(face(w - .7), -.2, w - .7), (-3.4, -.2, 6.8), (-.6, -.2, 5.6), (2.2, -.2, 3.0), (5.4, -.2, 1.5), (11, -.2, .8), (toe_d - 2, -.2, .45)]
    under = [(toe_u + 3, -.2, -.4), (-9, -.2, -2.6), (2, -.2, -3.1), (13, -.2, -2.0), (toe_d + 1, -.2, -.25)]
    with k.only("seepage"):
        seep = k.line(path, .11); dots = k.flow(path, 14, .27, speed=.14)
        below = k.line(under, .08); dots2 = k.flow(under, 11, .22, speed=.11)

    def core(t):
        ring.data.bevel_factor_end = ease(EVENT, EVENT + 2.2, t)
        ring2.data.bevel_factor_end = ease(EVENT + 2.2, EVENT + 3.4, t)
        ring.scale = (1, 1, 1) if t >= EVENT else (0, 0, 0)
        ring2.scale = (1, 1, 1) if t >= EVENT + 2.2 else (0, 0, 0)

    def seepage(t):
        a, b = ease(EVENT, EVENT + 3.0, t), ease(EVENT + 1.2, EVENT + 3.8, t)
        seep.data.bevel_factor_end = a; below.data.bevel_factor_end = b
        seep.scale = (1, 1, 1) if a > 0 else (0, 0, 0); below.scale = (1, 1, 1) if b > 0 else (0, 0, 0)
        dots(t, a); dots2(t, b)

    def spill(t):
        for r in runs: r(t, ease(EVENT, EVENT + 1.6, t))

    return {
        "whole": {"cam": (((-26, -58, 30), (-2, 5, 3), 44), ((-10, -50, 20), (0, 3, 3.5), 47)),
                  "labels": [label("water", (-20, 0, w), (-.02, -.14), .4), label("dam", (0, 0, H), (.02, -.14), 1.5), label("foundation", (18, 0, -3), (.07, .11), 2.6)]},
        "core": {"cam": (((-6, -44, 15), (0, 0, 4), 50), ((-1, -27, 8), (.4, 0, 4.4), 52)), "anim": core,
                 "labels": [label("core", (-1.6, -.2, 5), (-.16, -.16), EVENT + 1, True), label("filter", (3.6, -.2, 4.6), (.17, -.14), EVENT + 2.8)]},
        "seepage": {"cam": (((-8, -38, 10), (1, 0, 2.5), 48), ((4, -30, 7), (4, 0, 2), 52)), "anim": seepage,
                    "labels": [label("seepage", (2.2, -.2, 3.0), (.14, -.18), EVENT + 1.8, True), label("under", (9, -.2, -2.5), (.10, .10), EVENT + 3)]},
        "spillway": {"cam": (((34, -12, 34), (3, D + 2, 2), 42), ((26, -2, 22), (4, D + 3, 3), 46)), "anim": spill,
                     "labels": [label("spillway", (6, D + 3, 5.4), (.14, -.14), EVENT + .6, True), label("dam", (0, D * .45, H), (-.14, -.10), 1.0)]},
    }


def concrete_dam(k, spec):
    m = spec["measures"]
    H, T, B, w = m["height"], m["crestWidth"], m["baseWidth"], m["water"]
    for z, mat in (((-2.4, 0), "rock"), ((-4.8, -2.4), "shale"), ((-8, -4.8), "rock2")):
        k.box((-28, 26), (0, D + 4), z, mat)
    k.prism([(0, 0), (B, 0), (T, H - 2.2), (T, H), (0, H)], (0, D), "concrete")
    for i in range(1, 4):  # the joints between the blocks it was poured in
        y = D * i / 4
        k.line([(-.02, y, H + .02), (T, y, H + .02), (T + .02, y, H - 2.2), (B + .02, y, .05)], .05, "dark")
    for z in range(2, int(H) - 1, 2):  # lifts of concrete on the cut face
        k.line([(.02, -.03, z), (B - (B - T) * z / (H - 2.2) if z < H - 2.2 else T, -.03, z)], .025, "dark")
    k.box((0, T), (0, D), (H, H + .15), "road")
    for y in range(1, int(D), 2):
        k.rod((T / 2 - .9, y, H), (T / 2 - .9, y, H + 1), .07, "steel")
    k.rod((T / 2 - .9, 0, H + 1), (T / 2 - .9, D, H + 1), .06, "steel")
    k.box((-28, 0), (0.05, D + 3), (0, w), "water")
    k.box((B + .1, 26), (0.05, D + 3), (0, 1.5), "water")
    with k.only("push"):
        zs = [w - 1.4 - i * (w - 2.2) / 5 for i in range(6)]
        push = [k.arrow((-(w - z) * .62 - 1.0, -.35, z), (-.1, -.35, z), .17) for z in zs]
        press = k.line([(-(w - zs[-1]) * .62 - 1.0, -.35, zs[-1]), (-1.0, -.35, w)], .06)
    with k.only("weight"):
        weight = k.arrow((B * .34, -.5, H * .80), (B * .34, -.5, H * .17), .36)
        shape = k.line([(0, -.12, 0), (B, -.12, 0), (T, -.12, H - 2.2), (T, -.12, H), (0, -.12, H), (0, -.12, 0)], .1)
    seep = [(-1.2, -.3, -.2), (.4, -.3, -5.0), (B * .5, -.3, -3.7), (B - .4, -.3, -1.7), (B + 1.2, -.3, -.1)]
    with k.only("uplift"):
        xs = [.7 + i * (B - 1.4) / 6 for i in range(7)]
        lift = [k.arrow((x, -.4, -(4.4 - 3.2 * x / B) - .15), (x, -.4, -.12), .16) for x in xs]
        wet = k.flow(seep, 12, .2, speed=.17)

    def push_in(t):
        for i, a in enumerate(push): a(ease(EVENT + i * .16, EVENT + 1.4 + i * .16, t))
        s = ease(EVENT + 1.6, EVENT + 2.6, t)
        press.data.bevel_factor_end = s; press.scale = (1, 1, 1) if s > 0 else (0, 0, 0)

    def hold(t):
        s = ease(EVENT, EVENT + 2.0, t)
        weight(s)
        a = ease(EVENT + 1.0, EVENT + 3.2, t)
        shape.data.bevel_factor_end = a; shape.scale = (1, 1, 1) if a > 0 else (0, 0, 0)

    def up(t):
        for i, a in enumerate(lift): a(ease(EVENT + i * .18, EVENT + 1.2 + i * .18, t))
        wet(t, ease(EVENT, EVENT + 2.0, t))

    return {
        "whole": {"cam": (((-26, -50, 28), (1, 4, 5), 44), ((-10, -44, 18), (3, 2, 5), 47)),
                  "labels": [label("water", (-14, 0, w), (-.04, -.12), .4), label("dam", (1.2, 0, H), (.08, -.10), 1.5), label("foundation", (14, 0, -3.5), (.08, .10), 2.6)]},
        "push": {"cam": (((-18, -36, 12), (-1, 0, 5), 46), ((-9, -29, 8), (-1, 0, 5.4), 50)), "anim": push_in,
                 "labels": [label("pressure", (-(w - 3) * .62, -.4, 3), (-.13, -.16), EVENT + 1.4, True)]},
        "weight": {"cam": (((11, -36, 13), (3.4, 0, 6), 48), ((6, -28, 9), (3.6, 0, 6), 52)), "anim": hold,
                   "labels": [label("weight", (B * .34, -.5, H * .42), (.20, -.05), EVENT + 1.4, True)]},
        "uplift": {"cam": (((-9, -34, 6), (4, 0, .5), 48), ((-2, -26, 2.5), (5, 0, -.5), 52)), "anim": up,
                   "labels": [label("uplift", (3.6, -.4, -2.6), (-.18, .10), EVENT + 1.2, True), label("dam", (3, 0, 7), (.16, -.14), .5)]},
    }


def control_structure(k, spec):
    m = spec["measures"]
    hi, lo = m["riverLevel"], m["lowerLevel"]
    W = 18.0
    sill = [(-7, -.2), (-2.4, 1.6), (2.0, 1.6), (6.4, -1.2), (10.5, -1.2), (10.5, -2.4), (-7, -2.4)]
    # sand and clay under both channels
    k.prism([(-30, -.2), (-7, -.2), (-7, -2.4), (10.5, -2.4), (10.5, -1.2), (28, -1.2), (28, -5), (-30, -5)], (0, W + 5), "sand")
    k.box((-30, 28), (0, W + 5), (-7.6, -5), "shale")
    k.box((-30, 28), (0, W + 5), (-10, -7.6), "rock2")
    k.prism(sill, (0, W), "concrete")
    for x in (-5.6, -3.6, -1.6, .4, 2.4, 4.4, 6.4, 8.4):  # the piles it stands on, shown at the cut
        k.rod((x, -.18, -2.4), (x, -.18, -6.6), .26, "steel")
    piers = [0, 6, 12, W - .9]
    pier = [(-3.2, 1.6), (2.4, 1.6), (2.4, 9.2), (-1.8, 9.2), (-1.8, 6.5), (-3.2, 5.0)]
    with k.only("whole", "drop", "scour"):  # the pier on the cut side is taken away while the gates are shown
        k.prism(pier, (piers[0], piers[0] + .9), "concrete")
    for y in piers[1:]:
        k.prism(pier, (y, y + .9), "concrete")
    k.box((-1.4, 2.6), (0, W), (9.2, 9.7), "concrete", .08)
    k.box((-1.2, 2.4), (0, W), (9.7, 9.8), "road")
    for x in (-1.3, 2.5):
        k.rod((x, 0, 10.6), (x, W, 10.6), .07, "steel")
        for y in range(1, int(W), 2): k.rod((x, y, 9.7), (x, y, 10.6), .06, "steel")
    gates = []
    for a, b in zip(piers, piers[1:]):
        g = [k.box((-.35, 0), (a + .95, b - .05), (1.6, 7.4), "paint", .04)]
        g += [k.box((-.55, -.35), (a + .95, b - .05), (z, z + .22), "dark") for z in (2.2, 3.8, 5.4, 6.8)]
        g += [k.rod((-.2, y, 7.4), (-.2, y, 9.2), .09, "steel") for y in (a + 1.8, b - .9)]
        gates.append(g)
    rest = [[o.location.copy() for o in g] for g in gates]
    river = [(-30, -.2), (-7, -.2), (-2.4, 1.6), (-.4, 1.6), (-.4, hi), (-30, hi)]
    k.prism(river, (0.06, W + 4.5), "water")
    k.prism([(.05, 1.62), (2.0, 1.6), (6.4, -1.2), (28, -1.2), (28, lo), (.05, lo)] if lo > 1.62 else [(3.2, .75), (6.4, -1.2), (28, -1.2), (28, lo), (2.0, lo)], (0.06, W + 4.5), "water")

    with k.only("drop"):
        la = k.line([(-16, -.3, hi), (9, -.3, hi)], .09)
        lb = k.line([(3, -.3, lo), (18, -.3, lo)], .09)
        d1 = k.arrow((7.5, -.35, (hi + lo) / 2), (7.5, -.35, hi), .18)
        d2 = k.arrow((7.5, -.35, (hi + lo) / 2), (7.5, -.35, lo), .18)
        want = k.flow([(-14, -.35, hi - 1.4), (-5, -.35, hi - 1.6), (-1.0, -.35, hi - 1.9)], 6, .3, speed=.25)
    through = [(-14, -.4, 3.4), (-4, -.4, 2.9), (-.2, -.4, 2.3), (2.2, -.4, 2.0), (6.4, -.4, lo - .45), (18, -.4, lo - .4)]
    with k.only("gates"):
        pour = [k.flow([(x, y, z) for x, _y, z in through], 14, .28, speed=.22) for y in (-.4, 3, 9)]
        jet = k.prism([(-.4, 1.62), (2.0, 1.62), (6.4, -.6), (9, -.6), (9, lo + .25), (3.4, 2.1), (-.4, 3.0)], (.95, W - .95), "water")
    with k.only("scour"):
        hole = k.prism([(-3.2, 0), (-1.6, -2.2), (.6, -3.5), (3.4, -2.6), (4.8, 0)], (-.12, -.06), "water")
        hole.location = (13.2, 0, -1.2)
        swirl = k.flow([(6.4, -.35, -.8), (11, -.35, -.5), (13.6, -.35, -1.8), (13.0, -.35, -3.9), (11.0, -.35, -3.2), (10.2, -.35, -1.7), (11, -.35, -.9)], 11, .26, speed=.28)
        edge = k.line([(9.9, -.3, -1.2), (11.6, -.3, -3.4), (13.8, -.3, -4.7), (16.6, -.3, -3.8), (18, -.3, -1.2)], .1)

    def drop(t):
        a = ease(EVENT, EVENT + 1.2, t)
        for line in (la, lb):
            line.data.bevel_factor_end = a; line.scale = (1, 1, 1) if a > 0 else (0, 0, 0)
        d1(ease(EVENT + 1.0, EVENT + 2.2, t)); d2(ease(EVENT + 1.0, EVENT + 2.2, t))
        want(t, ease(EVENT + 2.0, EVENT + 3.0, t))

    def open_(t):
        a = ease(EVENT, EVENT + 2.8, t)
        for g, was in zip(gates, rest):
            for o, p in zip(g, was): o.location = (p.x, p.y, p.z + 3.2 * a)
        s = ease(EVENT + .5, EVENT + 2.8, t)
        jet.scale = (1, 1, 1) if s > .05 else (0, 0, 0)
        for r in pour: r(t, s)

    def shut(t):
        for g, was in zip(gates, rest):
            for o, p in zip(g, was): o.location = p

    def scour(t):
        shut(t)
        a = ease(EVENT, EVENT + 3.5, t)
        hole.scale = (.25 + .75 * a, 1, .15 + .85 * a)
        edge.data.bevel_factor_end = ease(EVENT + 2.0, EVENT + 3.6, t); edge.scale = (1, 1, 1) if t > EVENT + 2.0 else (0, 0, 0)
        swirl(t, ease(EVENT, EVENT + 1.5, t))

    return {
        "whole": {"cam": (((-26, -52, 30), (-2, 6, 2), 44), ((-10, -46, 19), (0, 4, 2), 47)), "anim": shut,
                  "labels": [label("river", (-18, 0, hi), (-.02, -.14), .4), label("structure", (.5, 0, 9.8), (.03, -.11), 1.5), label("lower", (18, 0, lo), (.06, -.17), 2.6)]},
        "drop": {"cam": (((-2, -46, 9), (1, 0, 2), 50), ((2, -34, 6), (2, 0, 2.2), 52)), "anim": lambda t: (shut(t), drop(t)),
                 "labels": [label("river", (-10, -.3, hi), (-.04, -.14), EVENT + .6, True), label("lower", (14, -.3, lo), (.05, -.15), EVENT + .9, True), label("drop", (7.5, -.35, (hi + lo) / 2), (.15, -.08), EVENT + 1.8, True)]},
        "gates": {"cam": (((-22, -30, 17), (0, 5, 3.4), 46), ((-14, -24, 11), (0, 4, 3), 50)), "anim": open_,
                  "labels": [label("gates", (-.5, 3.4, 5.6), (-.17, -.13), EVENT, True), label("lower", (14, 0, lo), (.07, -.16), EVENT + 2.4)]},
        "scour": {"cam": (((1, -38, 5), (6, 0, -1), 50), ((9, -28, 2), (8, 0, -2), 54)), "anim": scour,
                  "labels": [label("scour", (14, -.3, -4.2), (.14, .07), EVENT + 2.2, True), label("piles", (2.4, -.2, -5.2), (-.16, .10), EVENT + .4)]},
    }


MODELS = {"earth-dam": earth_dam, "concrete-dam": concrete_dam, "control-structure": control_structure}
