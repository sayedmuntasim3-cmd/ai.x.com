"""Cutaways that go up and down: a tall building, an oil well under the sea, a tunnel boring machine."""
import math

from mathutils import Vector

from cutaway import EVENT, ease


def label(key, at, off, on=0.2, force=False):
    return (key, at, off, on, force)


def draw(line, a):
    line.data.bevel_factor_end = a
    line.scale = (1, 1, 1) if a > 0 else (0, 0, 0)


def building(k, spec):
    m = spec["measures"]
    n, fh, W, D = m["floors"], m["floorHeight"], m["width"] / 2, m["depth"]
    H = n * fh
    k.box((-34, -W - 1), (0, D + 6), (-9, 0), "soil"); k.box((W + 1, 34), (0, D + 6), (-9, 0), "soil")
    k.box((-34, 34), (0, D + 6), (-11.5, -9), "rock")
    k.box((-W - 1, W + 1), (.4, D + 6), (-9, -1.6), "soil")
    k.box((-W - 1, W + 1), (0, D), (-1.6, 0), "concrete", .08)
    xs = [-W + i * (2 * W) / 4 for i in range(5)]
    for x in xs:
        k.rod((x, .05, -1.6), (x, .05, -9.6), .42, "concrete")
    moving = []  # (object, its height) — what the wind leans
    def add(ob, z): moving.append((ob, z, ob.location.copy())); return ob
    for i in range(n):
        z = i * fh
        add(k.box((-W, W), (0, D), (z + fh - .28, z + fh), "concrete"), z + fh)
        for x in xs:
            for y in (.35, D - .35):
                add(k.box((x - .22, x + .22), (y - .22, y + .22), (z, z + fh - .28), "paint"), z + fh / 2)
        add(k.box((-2.0, 2.0), (D * .42, D * .75), (z, z + fh - .28), "cement"), z + fh / 2)  # the core
        add(k.box((-W, W), (D - .12, D), (z + .25, z + fh - .4), "glass"), z + fh / 2)
        for x in (-W, W):
            add(k.box((x - .05, x + .05), (.4, D - .4), (z + .25, z + fh - .4), "glass"), z + fh / 2)
    for x in (-3.5, 0, 3.5):
        add(k.box((x - 1.1, x + 1.1), (2, 5), (H, H + .9), "paint", .1), H)

    def lean(a):
        for ob, z, was in moving: ob.location = (was.x + a * (max(z, 0) / H) ** 2, was.y, was.z)

    floor = n - 4
    zf = floor * fh
    col = xs[1]
    with k.only("load"):
        slab = [k.line([(-W, -.15, zf - .1), (W, -.15, zf - .1)], .16)]
        weights = [k.arrow((x, -.2, zf + 1.7), (x, -.2, zf + .1), .16) for x in (-6, -3, 0, 3, 6)]
        path = [(col, -.15, zf), (col, -.15, 0), (col, -.15, -9.4)]
        down = k.line(path, .24)
        dots = k.flow(path, 12, .34, speed=.22)
    with k.only("wind"):
        wind = [k.arrow((-W - 9 - (z / H) * 1, -.5, z), (-W - 1.4, -.5, z), .18 + .1 * z / H) for z in [fh * j for j in range(2, n + 1, 2)]]
    with k.only("base"):
        feet = [k.line([(x, -.45, -1.6), (x, -.45, -9.2)], .15) for x in xs]
        into = [k.arrow((x, -.5, -6.5), (x, -.5, -10.4), .24) for x in xs]
        top = [k.arrow((x, -.5, 4.6), (x, -.5, .2), .24) for x in xs]

    def load(t):
        lean(0)
        for a in weights: a(ease(EVENT - .4, EVENT + .6, t))
        for s in slab: draw(s, ease(EVENT + .3, EVENT + 1.2, t))
        a = ease(EVENT + 1.0, EVENT + 3.6, t)
        draw(down, a); dots(t, a)

    def blow(t):
        a = ease(EVENT, EVENT + 1.2, t)
        for i, arrow in enumerate(wind): arrow(ease(EVENT + i * .07, EVENT + .9 + i * .07, t))
        lean(1.5 * a * (.8 + .2 * math.sin((t - EVENT) * 2.4)))

    def base(t):
        lean(0)
        for i, a in enumerate(top): a(ease(EVENT + i * .12, EVENT + 1.0 + i * .12, t))
        for s in feet: draw(s, ease(EVENT + .8, EVENT + 2.4, t))
        for i, a in enumerate(into): a(ease(EVENT + 2.0 + i * .12, EVENT + 3.0 + i * .12, t))

    return {
        "whole": {"cam": (((-48, -92, 38), (0, 2, 11), 44), ((-28, -88, 28), (0, 2, 10.5), 46)), "anim": lambda t: lean(0),
                  "labels": [label("floor", (W, 0, fh * 11), (.12, -.04), .4), label("column", (xs[0], .2, fh * 7), (-.12, -.06), 1.2), label("core", (0, D * .42, fh * 13), (.16, -.14), 2.0), label("foundation", (W, 0, -1), (.13, .05), 2.8)]},
        "load": {"cam": (((-34, -80, zf + 12), (-2, 0, 11), 46), ((-24, -74, 20), (-3, 0, 9), 48)), "anim": load,
                 "labels": [label("load", (0, -.2, zf + 1.4), (.14, -.10), EVENT + .4, True), label("path", (col, -.15, 8), (-.17, -.04), EVENT + 2.4, True)]},
        "wind": {"cam": (((-6, -74, 20), (-3, 0, 15), 48), ((-2, -66, 17), (-3, 0, 16), 50)), "anim": blow,
                 "labels": [label("wind", (-W - 6, -.5, fh * 10), (-.06, -.12), EVENT + .4, True), label("sway", (W + 1.2, 0, H), (.12, -.05), EVENT + 1.8)]},
        "base": {"cam": (((-18, -40, 7), (0, 0, -2), 46), ((-8, -32, 3), (0, 0, -3.4), 50)), "anim": base,
                 "labels": [label("foundation", (xs[3], -.45, -5), (.16, -.06), EVENT + 1.4, True), label("column", (xs[0], .2, 3), (-.10, -.12), EVENT + .3)]},
    }


def well(k, spec):
    m = spec["measures"]
    sea, reservoir = -m["seaDepth"], -m["reservoirDepth"]
    k.box((-24, 24), (.06, 9), (sea, 0), "sea")
    tops = [sea, sea - 5, sea - 10.5, sea - 15.5, reservoir]
    for (a, b), mat in zip(zip(tops, tops[1:]), ("soil", "shale", "rock2", "rock")):
        k.box((-24, -2.0), (0, 10), (b, a), mat); k.box((2.0, 24), (0, 10), (b, a), mat); k.box((-2.0, 2.0), (.5, 10), (b, a), mat)
    k.box((-24, 24), (0, 10), (reservoir - 3.5, reservoir), "oil")
    k.box((-24, 24), (0, 10), (reservoir - 7, reservoir - 3.5), "shale")
    for x in (-2.0, 2.0):  # the wall of the hole, cut
        k.box((x - .04, x + .04), (-.02, .5), (reservoir, sea), "dark")
    end = reservoir - 1.6
    casing, cement = [], []
    for w, bottom in ((1.55, sea - 8), (1.15, sea - 15), (.75, end)):
        for s in (-1, 1):
            casing.append(k.box((s * w - .07, s * w + .07), (-.3, -.05), (bottom, sea), "steel"))
            cement.append(k.box((s * (w + .22) - .14, s * (w + .22) + .14), (-.18, .0), (bottom, bottom + 5.0), "cement"))
    mud = k.box((-.66, .66), (-.16, -.02), (end, sea), "mud")
    pipe = [k.box((x - .04, x + .04), (-.36, -.24), (end + .4, sea + 4), "dark") for x in (-.17, .17)]
    k.rod((-.8, 0, sea + 3.4), (-.8, 0, 2.2), .16, "white"); k.rod((.8, 0, sea + 3.4), (.8, 0, 2.2), .16, "white")
    # the valve stack on the sea floor
    for z, h, w, mat in ((sea, .5, 2.4, "dark"), (sea + .55, .85, 1.5, "paint"), (sea + 1.5, .85, 1.5, "paint"), (sea + 2.45, .7, 1.2, "hull")):
        for s in (-1, 1):
            k.box(tuple(sorted((s * .34, s * w))), (-.9, .9), (z, z + h), mat, .07)
        k.box((-.34, .34), (.15, .9), (z, z + h), mat)
    rams = []
    for z in (sea + .98, sea + 1.93):
        for s in (-1, 1):
            rams.append((k.box(tuple(sorted((s * 1.7, s * 3.0))), (-1.05, -.75), (z - .22, z + .22), "force", .06), s, z))
    # the rig on the surface
    for x in (-6, 6):
        k.box((x - 1.6, x + 1.6), (.5, 6), (-1.4, .4), "hull", .3)
        k.rod((x * .82, 2, .2), (x * .82, 2, 3.4), .45, "white")
    k.box((-6.5, 6.5), (.2, 6), (3.2, 4.2), "white", .12)
    for a, b in (((-2, 1, 4.2), (0, 2, 13)), ((2, 1, 4.2), (0, 2, 13)), ((-2, 4, 4.2), (0, 2, 13)), ((2, 4, 4.2), (0, 2, 13))):
        k.beam(a, b, .22, "paint")
    for z in (7, 10):
        s = 2 * (13 - z) / 8.8
        k.beam((-s, 1.3, z), (s, 1.3, z), .15, "paint")

    def grow(ob, bottom, top, a):
        """A part that is let down from the sea floor."""
        full = top - bottom
        ob.scale = (1, 1, max(a, .001))
        ob.location.z = top - full * a / 2

    sizes = [(ob.location.z - ob.dimensions.z / 2, ob.location.z + ob.dimensions.z / 2) for ob in casing + cement + [mud]]

    def rest():
        for ob, (b, t) in zip(casing + cement + [mud], sizes): grow(ob, b, t, 1)
        for ob, s, z in rams: ob.location.x = s * 2.35

    with k.only("casing"):
        pass
    with k.only("mud"):
        weigh = [k.arrow((x, -.6, sea - 10), (x, -.6, sea - 15.5), .22) for x in (-.4, .4)]
        rise = [k.arrow((x, -.6, reservoir - 2.6), (x, -.6, reservoir + .6 + abs(x) * .1), .24) for x in (-3.2, -1.6, 0, 1.6, 3.2)]
        circle = k.flow([(0, -.5, sea), (0, -.5, end + .4), (-.45, -.5, end), (-.45, -.5, sea)], 16, .2, mat="white", speed=.16)

    def layers(t): rest()

    def line_(t):
        rest()
        for i, (ob, (b, top)) in enumerate(zip(casing, sizes)):
            grow(ob, b, top, ease(EVENT + (i // 2) * .9, EVENT + 1.4 + (i // 2) * .9, t))
        for i, (ob, (b, top)) in enumerate(zip(cement, sizes[len(casing):])):
            a = ease(EVENT + 1.5 + (i // 2) * .9, EVENT + 2.4 + (i // 2) * .9, t)
            ob.scale = (1, 1, max(a, .001)); ob.location.z = b + (top - b) * a / 2

    def weight(t):
        rest()
        b, top = sizes[-1]
        a = ease(EVENT - .6, EVENT + 1.6, t)
        mud.scale = (1, 1, max(a, .001)); mud.location.z = b + (top - b) * a / 2
        circle(t, ease(EVENT, EVENT + .8, t))
        for x in weigh: x(ease(EVENT + 1.4, EVENT + 2.4, t))
        for i, x in enumerate(rise): x(ease(EVENT + 2.4 + i * .1, EVENT + 3.4 + i * .1, t))

    def shut(t):
        rest()
        a = ease(EVENT, EVENT + 1.3, t)
        for ob, s, z in rams: ob.location.x = s * (2.35 - 1.62 * a)

    return {
        "layers": {"cam": (((-30, -122, 8), (0, 0, -11), 46), ((-14, -108, -4), (0, 0, -13), 46)), "anim": layers,
                   "labels": [label("sea", (13, 0, -3), (.05, -.10), .4), label("seabed", (13, 0, sea), (.09, -.01), 1.2), label("rock", (-13, 0, sea - 8), (-.06, -.03), 2.0), label("oil", (12, 0, reservoir - 1.5), (.07, .05), 2.8)]},
        "casing": {"cam": (((-12, -66, sea - 6), (0, 0, sea - 10), 50), ((-5, -50, sea - 12), (0, 0, sea - 13), 52)), "anim": line_,
                   "labels": [label("casing", (-1.15, -.3, sea - 12), (-.17, -.06), EVENT + 1.4), label("cement", (1.0, -.2, end + 2.5), (.18, .02), EVENT + 3.6)]},
        "mud": {"cam": (((9, -52, sea - 11), (0, 0, sea - 14), 48), ((3, -44, sea - 15), (0, 0, sea - 16.5), 48)), "anim": weight,
                "labels": [label("mud", (.4, -.6, sea - 12), (.17, -.08), EVENT + 1.6, True), label("pressure", (-3.2, -.6, reservoir - 1.4), (-.14, -.07), EVENT + 2.8, True)]},
        "bop": {"cam": (((-11, -27, sea + 5), (0, 0, sea + 1.6), 52), ((-4, -17, sea + 2.6), (0, 0, sea + 1.5), 56)), "anim": shut,
                "labels": [label("bop", (-1.3, -.9, sea + 3.0), (-.17, -.14), .5), label("rams", (1.5, -1.05, sea + 1.93), (.18, -.08), EVENT + .6, True)]},
    }


def tunnel(k, spec):
    m = spec["measures"]
    R, face = m["radius"], 10.0
    # rock round the tunnel, cut along its axis; ahead of the machine it is still whole
    for z, mat in (((R + .35, R + 3), "rock"), ((R + 3, R + 7), "shale"), ((R + 7, R + 9), "soil"), ((-R - 4, -R - .35), "rock"), ((-R - 7, -R - 4), "rock2")):
        k.box((-32, 26), (0, 9), z, mat)
    k.box((face + .7, 26), (0, 9), (-R - .35, R + .35), "rock")
    k.box((-32, face + .7), (R + .45, 9), (-R - .35, R + .35), "rock2")

    def arc(x0, x1, r0, r1, a0, a1, mat):
        """A curved slab round the axis (x), from angle a0 to a1: 0 is up, 90 is away from the camera."""
        seg = 6
        v = []
        for x in (x0, x1):
            for r in (r0, r1):
                v += [(x, r * math.sin(a), r * math.cos(a)) for a in [a0 + (a1 - a0) * i / seg for i in range(seg + 1)]]
        s = seg + 1
        f = []
        for i in range(seg):
            f += [(i, i + 1, 2 * s + i + 1, 2 * s + i), (s + i, 3 * s + i, 3 * s + i + 1, s + i + 1),
                  (i, s + i, s + i + 1, i + 1), (2 * s + i, 2 * s + i + 1, 3 * s + i + 1, 3 * s + i)]
        f += [(0, 2 * s, 3 * s, s), (seg, s + seg, 3 * s + seg, 2 * s + seg)]
        return k.mesh("segment", v, f, mat)

    rad = math.radians
    angles = [(rad(a + .8), rad(a + 35.2)) for a in range(0, 180, 36)]
    for i in range(18):  # the lining already built, ring behind ring
        x1 = 1.6 - i * 1.85
        for a0, a1 in angles:
            arc(x1 - 1.75, x1, R - .1, R + .35, a0, a1, "concrete")
    for a0, a1 in angles:  # the shield
        arc(2.2, face - .6, R + .05, R + .38, a0, a1, "paint")
    fresh = []
    with k.only("rings"):
        for a0, a1 in angles:
            fresh.append(arc(1.68, 3.43, R - .1, R + .35, a0, a1, "cement"))
    jacks = []
    for a in (18, 54, 90, 126, 162):
        y, z = (R - .55) * math.sin(rad(a)), (R - .55) * math.cos(rad(a))
        k.rod((4.9, y, z), (6.6, y, z), .3, "paint")
        jacks.append((k.rod((1.75, y, z), (5.0, y, z), .17, "cable"), y, z))
    k.rod((6.6, 0, 0), (face - .6, 0, 0), 1.1, "dark", 24)                       # the drive
    k.box((face - .9, face - .6), (-.1, .6), (-R * .93, R * .93), "paint")
    head = [k.rod((face - .25, 0, 0), (face + .35, 0, 0), R - .05, "steel", 40)]
    tools = []
    for j in range(6):
        a = j * math.pi / 3
        head.append(k.beam((face + .45, 0, 0), (face + .45, (R - .3) * math.sin(a), (R - .3) * math.cos(a)), .42, "dark"))
        for r in (1.2, 2.2, 3.2):
            if r < R - .3: tools.append((k.rod((face + .55, r * math.sin(a), r * math.cos(a)), (face + .95, r * math.sin(a), r * math.cos(a)), .24, "cable", 14), r, a))
    spokes = head[1:]

    def turn(angle):
        for j, ob in enumerate(spokes):
            a = j * math.pi / 3 + angle
            end = Vector((face + .45, (R - .3) * math.sin(a), (R - .3) * math.cos(a)))
            ob.location = (Vector((face + .45, 0, 0)) + end) / 2
            ob.rotation_quaternion = (end - Vector((face + .45, 0, 0))).to_track_quat("Z", "Y")
        for ob, r, a in tools:
            ob.location = (face + .75, r * math.sin(a + angle), r * math.cos(a + angle))

    # the screw that lifts the broken rock out, and the belt that carries it back
    k.rod((face - .8, -.4, -R * .62), (3.0, -.4, -R * .12), .55, "paint")
    k.box((-30, 3.4), (-1.0, .2), (-R * .18 - .55, -R * .18 - .4), "dark")
    for x in range(-28, 3, 3):
        k.rod((x, -.4, -R + .1), (x, -.4, -R * .18 - .55), .09, "steel")
    k.box((-30, 2), (.6, 2.6), (-R + .1, -R + .35), "concrete")
    spoil = k.lumps(46, "soil", .24, "broken rock")
    route = [(face - .6, -.4, -R * .62), (3.0, -.4, -R * .12 + .55), (2.6, -.4, -R * .18 - .2), (-29, -.4, -R * .18 - .2)]
    lengths = [(Vector(b) - Vector(a)).length for a, b in zip(route, route[1:])]

    def carry(t, on):
        total = sum(lengths)
        for i, ob in enumerate(spoil):
            at = (i * total / len(spoil) + t * 3.6) % total
            for a, b, n in zip(route, route[1:], lengths):
                if at <= n: break
                at -= n
            p = Vector(a).lerp(Vector(b), at / n)
            ob.location = (p.x, p.y + .18 * math.sin(i * 7.1), p.z + .12 * math.sin(i * 3.3))
            ob.rotation_euler = (i * .7, i * 1.3, i * .4)
            ob.scale = (1, 1, 1) if on else (0, 0, 0)

    with k.only("head"):
        bite = [k.arrow((face - 2.6, -1.4, z), (face + .2, -1.4, z), .2) for z in (-2.4, 0, 2.4)]
        spin = k.line([(face + 1.25, 2.9 * math.sin(a), 2.9 * math.cos(a)) for a in [rad(d) for d in range(200, 481, 10)]], .14)
    with k.only("spoil"):
        way = k.line([(p[0], -1.15, p[2] + .15) for p in route], .09)
        dots = k.flow([(p[0], -1.15, p[2] + .15) for p in route], 16, .25, speed=.12)
    with k.only("rings"):
        thrust = [k.arrow((3.6, (R - .55) * math.sin(rad(a)) - .35, (R - .55) * math.cos(rad(a))), (6.4, (R - .55) * math.sin(rad(a)) - .35, (R - .55) * math.cos(rad(a))), .18) for a in (18, 162)]

    def work(t):
        turn(t * .9); carry(t, True)

    def cut(t):
        work(t)
        for a in bite: a(ease(EVENT, EVENT + 1.2, t))
        draw(spin, ease(EVENT + .8, EVENT + 2.4, t))

    def out(t):
        work(t)
        a = ease(EVENT, EVENT + 3.0, t)
        draw(way, a); dots(t, a)

    def ring(t):
        turn(0); carry(t, True)
        for i, ob in enumerate(fresh):
            a = ease(EVENT + i * .55, EVENT + .9 + i * .55, t)
            # lifted from inside the ring out to its place
            ob.scale = (1, .55 + .45 * a, .55 + .45 * a) if t > EVENT + i * .55 else (0, 0, 0)
        for x in thrust: x(ease(EVENT + 3.1, EVENT + 4.0, t))

    return {
        "whole": {"cam": (((-20, -54, 17), (-1, 0, 0), 44), ((-4, -40, 9), (2, 0, 0), 46)), "anim": work,
                  "labels": [label("machine", (6, 0, R - .2), (.03, -.18), .5), label("lining", (-9, R * .9, R * .6), (-.07, -.16), 1.6), label("rock", (18, 0, R + 1.6), (.04, -.07), 2.6)]},
        "head": {"cam": (((30, -24, 9), (9, 0, 0), 50), ((22, -17, 5), (9.5, 0, 0), 54)), "anim": cut,
                 "labels": [label("head", (face + .5, 0, R - .3), (-.14, -.11), EVENT + .4, True), label("rock", (face + 4, 0, -2), (.08, .14), EVENT + 1.6)]},
        "spoil": {"cam": (((-9, -30, 5), (1, 0, -1.6), 48), ((0, -22, 2), (2, 0, -1.8), 52)), "anim": out,
                  "labels": [label("spoil", (-5, -1.15, -R * .18), (-.07, .19), EVENT + 1.4, True)]},
        "rings": {"cam": (((-11, -24, 7), (2.5, 0, .3), 50), ((-5, -18, 4), (3, 0, .3), 54)), "anim": ring,
                  "labels": [label("lining", (2.5, R * .5, R * .82), (-.13, -.12), EVENT + 1.6), label("jacks", (4, -.4, R - .6), (.16, -.14), EVENT + 3.4, True)]},
    }


MODELS = {"tall-building": building, "oil-well": well, "tunnel-boring": tunnel}
