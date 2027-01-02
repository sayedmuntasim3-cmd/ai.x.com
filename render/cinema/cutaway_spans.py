"""Cutaways of things that carry a load across: a suspension bridge and a truss bridge."""
import numpy as np
from mathutils import Vector

from cutaway import EVENT, ease


def label(key, at, off, on=0.2, force=False):
    return (key, at, off, on, force)


def draw(line, a):
    line.data.bevel_factor_end = a
    line.scale = (1, 1, 1) if a > 0 else (0, 0, 0)


def truck(k, x, z, y=0.0):
    obs = [k.box((x - 1.7, x + .7), (y - .8, y + .8), (z + .55, z + 2.1), "white", .08),
           k.box((x + .85, x + 1.9), (y - .8, y + .8), (z + .55, z + 1.6), "hull", .15)]
    obs += [k.rod((x + dx, y - .9, z + .42), (x + dx, y + .9, z + .42), .42, "dark", 20) for dx in (-1.3, -.3, 1.4)]
    return obs


def suspension(k, spec):
    m = spec["measures"]
    half, side, Zt, Zd, sag = m["mainSpan"] / 2, m["sideSpan"], m["towerHeight"], m["deckHeight"], m["sagLow"]
    end = half + side
    k.box((-end - 8, end + 8), (-16, 22), (-7, -4.2), "rock")
    k.box((-end + 3.5, end - 3.5), (-16, 22), (-4.2, 0), "water")
    for s in (-1, 1):
        k.box(tuple(sorted((s * (end - 3.5), s * (end + 8)))), (-16, 22), (-4.2, 1.0), "soil")
        k.box(tuple(sorted((s * (end - 2), s * (end + 2.6)))), (-4.4, 4.4), (1.0, 3.6), "concrete", .25)  # anchorage
        k.box((s * half - 1.6, s * half + 1.6), (-4.6, 4.6), (-4.2, 1.2), "concrete", .2)                # pier
        for y in (-3.2, 3.2):
            k.box((s * half - .75, s * half + .75), (y - .6, y + .6), (1.2, Zt + .4), "paint", .12)
        for z in (Zd - 1.6, Zt - 4.5, Zt - .6):
            k.box((s * half - .6, s * half + .6), (-2.7, 2.7), (z, z + .8), "paint", .08)
    # the deck: slab, road, and the girders that stiffen it
    k.box((-end, end), (-2.7, 2.7), (Zd - .45, Zd), "concrete")
    k.box((-end, end), (-2.2, 2.2), (Zd, Zd + .06), "road")
    for y in (-2.65, 2.65):
        k.box((-end, end), (y - .1, y + .1), (Zd - 1.5, Zd - .45), "paint")
        k.rod((-end, y, Zd + .9), (end, y, Zd + .9), .05, "steel")
    z_main = lambda x: sag + (Zt - sag) * (x / half) ** 2
    pts = [(-end - .5, 2.6), (-half, Zt)] + [(x, z_main(x)) for x in np.linspace(-half, half, 49)[1:-1]] + [(half, Zt), (end + .5, 2.6)]
    for y in (-2.9, 2.9):
        k.line([(float(x), y, float(z)) for x, z in pts], .2, "cable")
    xs = np.arange(-half + 2.25, half - 1, 2.25)
    for x in xs:
        for y in (-2.9, 2.9):
            k.rod((float(x), y, Zd - .6), (float(x), y, float(z_main(x))), .06, "cable", 8)
    hx = float(xs[np.argmin(abs(xs + 6.5))])
    with k.only("hanger"):
        truck(k, hx + .9, Zd, -.6)
        down = k.arrow((hx + 1.2, -2.2, Zd + 4.6), (hx + 1.2, -2.2, Zd + 2.35), .16)
        hung = k.line([(hx, -3.05, Zd - .4), (hx, -3.05, float(z_main(hx)))], .17)
    arc = lambda a, b: [(float(x), -3.1, float(z_main(x))) for x in np.linspace(a, b, 24)]
    with k.only("cable"):
        truck(k, hx, Zd, -.6)
        k.line([(hx, -3.05, Zd - .4), (hx, -3.05, float(z_main(hx)))], .15)
        left, right = k.line(arc(hx, -half), .3), k.line(arc(hx, half), .3)
        pull = k.flow(arc(hx, -half), 6, .42, speed=.3)
    with k.only("tower"):
        press = k.line([(-half, -3.95, Zt + .3), (-half, -3.95, -3.6)], .28)
        push = [k.arrow((-half, -5.2, z), (-half, -5.2, z - 2.6), .26) for z in (Zt - 1.5, Zt - 6, Zd - .5)]
        stay = k.line([(-half, -3.1, Zt), (-end - .5, -3.1, 2.6)], .3)
        draw_in = k.flow([(-half, -3.1, Zt), (-end - .5, -3.1, 2.6)], 5, .42, speed=.3)

    def hanger(t):
        down(ease(EVENT - .5, EVENT + .5, t))
        draw(hung, ease(EVENT + .5, EVENT + 2.2, t))

    def cable(t):
        a = ease(EVENT, EVENT + 2.6, t)
        draw(left, a); draw(right, a); pull(t, a)

    def tower(t):
        draw(stay, ease(EVENT, EVENT + 1.5, t)); draw_in(t, ease(EVENT, EVENT + 1.5, t))
        draw(press, ease(EVENT + .8, EVENT + 2.8, t))
        for i, a in enumerate(push): a(ease(EVENT + 1.0 + i * .5, EVENT + 1.8 + i * .5, t))

    return {
        "whole": {"cam": (((-42, -78, 30), (0, 0, 6), 46), ((-20, -66, 17), (-2, 0, 7), 50)),
                  "labels": [label("deck", (4, -2.7, Zd), (.03, .16), .4), label("tower", (half, -3.4, Zt), (.04, -.07), 1.2), label("cable", (9, -2.9, float(z_main(9))), (-.02, -.18), 2.0),
                             label("hanger", (float(xs[3]), -2.9, Zd + 3), (-.12, -.10), 2.8), label("anchorage", (-end, -4.4, 3), (.02, .14), 3.6)]},
        "hanger": {"cam": (((hx - 12, -30, Zd + 7), (hx, 0, Zd + 3), 48), ((hx - 6, -21, Zd + 5), (hx, 0, Zd + 2.6), 52)), "anim": hanger,
                   "labels": [label("load", (hx + 1.2, -2.2, Zd + 3.8), (.13, -.10), EVENT, True), label("hanger", (hx, -3.05, (Zd + float(z_main(hx))) / 2), (-.15, -.06), EVENT + 1.4, True)]},
        "cable": {"cam": (((-4, -58, 14), (-6, 0, 9), 46), ((-14, -46, 17), (-9, 0, 10), 50)), "anim": cable,
                  "labels": [label("cable", (-half + 5, -3.1, float(z_main(-half + 5))), (.08, -.13), EVENT + 1.8, True), label("tower", (-half, -3.4, Zt), (-.08, -.08), EVENT + 2.6)]},
        "tower": {"cam": (((-half - 30, -46, 20), (-half - 3, 0, 7), 44), ((-half - 18, -40, 12), (-half - 3, 0, 6), 48)), "anim": tower,
                  "labels": [label("tower", (-half, -3.95, Zt - 7), (.15, -.10), EVENT + 1.6, True), label("anchorage", (-end, -4.4, 3), (-.04, .14), EVENT + 1.2, True)]},
    }


def truss(k, spec):
    m = spec["measures"]
    P, bay, depth, Zd, W = m["panels"], m["panel"], m["depth"], m["deckHeight"], 2.6
    half = P * bay / 2
    x = lambda i: -half + i * bay
    nodes = [(x(i), Zd) for i in range(P + 1)] + [(x(i), Zd - depth) for i in range(1, P)]
    B = lambda i: P + i  # bottom node under top node i
    bars = [(i, i + 1) for i in range(P)] + [(B(i), B(i + 1)) for i in range(1, P - 1)] + [(i, B(i)) for i in range(1, P)]
    bars += [(0, B(1)), (P, B(P - 1))] + [((B(i), i + 1) if i < P / 2 else (i, B(i + 1))) for i in range(1, P - 1)]
    # The real forces in this shape under an even load on the deck: joint by joint (+ pulled, - pushed).
    A, load = np.zeros((2 * len(nodes), len(bars) + 3)), np.zeros(2 * len(nodes))
    for j, (a, b) in enumerate(bars):
        d = np.subtract(nodes[b], nodes[a]); d = d / np.linalg.norm(d)
        A[2 * a:2 * a + 2, j] += d; A[2 * b:2 * b + 2, j] -= d
    A[0, -3] = A[1, -2] = A[2 * P + 1, -1] = 1
    for i in range(P + 1): load[2 * i + 1] = 1.0
    force = np.linalg.lstsq(A, load, rcond=None)[0][:len(bars)]
    at = lambda n, y: Vector((nodes[n][0], y, nodes[n][1]))
    for y in (-W, W):
        for a, b in bars:
            k.beam(at(a, y), at(b, y), .42, "paint")
        for n in range(len(nodes)):
            if n in (0, P): continue
            k.box((nodes[n][0] - .6, nodes[n][0] + .6), (y - .26, y + .26), (nodes[n][1] - .45, nodes[n][1] + .45), "steel", .12)
    for i in range(1, P):
        k.beam(at(i, -W), at(i, W), .25, "paint"); k.beam(at(B(i), -W), at(B(i), W), .25, "paint")
    for i in range(1, P - 1):
        k.beam(at(B(i), -W), at(B(i + 1), W), .14, "dark")
    k.box((-half - 9, half + 9), (-W - .7, W + .7), (Zd + .3, Zd + .8), "concrete")
    k.box((-half - 9, half + 9), (-W - .3, W + .3), (Zd + .8, Zd + .86), "road")
    for y in (-W - .6, W + .6):
        k.rod((-half - 9, y, Zd + 1.7), (half + 9, y, Zd + 1.7), .06, "steel")
    for s in (-1, 1):
        k.box((s * half - 1.1, s * half + 1.1), (-W - 1, W + 1), (-9, Zd - .35), "concrete", .25)
        k.box(tuple(sorted((s * (half + 8), s * (half + 14)))), (-9, 13), (-11, Zd - .2), "rock")
    k.box((-half - 14, half + 14), (-9, 13), (-11, -9), "rock")
    k.box((-half - 8, half + 8), (-9, 13), (-9, -6.5), "water")

    def marks(which, y):
        out = []
        for j, (a, b) in enumerate(bars):
            if force[j] * which <= .05: continue
            p, q = at(a, y), at(b, y)
            line = k.line([tuple(p), tuple(q)], .27)
            mid, d = (p + q) / 2, (q - p).normalized()
            side = Vector((0, -.55, 0))
            arrows = []
            if which > 0:  # pulled: the ends are drawn apart
                arrows = [k.arrow(mid + side + d * .15 * s, mid + side + d * 1.35 * s, .13) for s in (-1, 1)]
            else:  # pushed: the ends are pressed together
                arrows = [k.arrow(mid + side + d * 1.45 * s, mid + side + d * .2 * s, .13) for s in (-1, 1)]
            out.append((line, arrows))
        return out

    with k.only("pull"): pulled = marks(1, -W - .05)
    with k.only("push"): pushed = marks(-1, -W - .05)

    def show(group):
        def anim(t):
            for n, (line, arrows) in enumerate(group):
                a = ease(EVENT + n * .09, EVENT + 1.2 + n * .09, t)
                draw(line, a)
                for arrow in arrows: arrow(ease(EVENT + 1.4, EVENT + 2.4, t))
        return anim

    # one joint up close: the plate that holds the members, and its bolts
    mid = P // 2
    node = mid - 1  # a joint where a diagonal comes in too
    J = at(B(node), -W)
    meet = [(b if a == B(node) else a) for a, b in bars if B(node) in (a, b)]
    with k.only("joint"):
        ends = [J + (at(n, -W) - J).normalized() * 1.9 for n in meet]
        ring = sorted(ends, key=lambda p: np.arctan2(p.z - J.z - .5, p.x - J.x))
        corners = []
        for p in ring:
            d = (p - J).normalized(); s = Vector((-d.z, 0, d.x)) * .42
            corners += [(p - s), (p + s)]
        k.prism([(c.x, c.z) for c in corners], (-W - .36, -W - .25), "steel")
        for p in ring:
            d = (p - J).normalized(); s = Vector((-d.z, 0, d.x)) * .17
            for along_ in (.75, 1.15, 1.55):
                for side in (-1, 1):
                    c = J + d * along_ + s * side
                    k.rod((c.x, -W - .5, c.z), (c.x, -W - .34, c.z), .085, "dark", 10)
        flows = []
        for a, b in (bar for bar in bars if B(node) in bar):
            j = bars.index((a, b))
            start = at(B(node), -W - .65)
            d = (at(b if a == B(node) else a, -W - .65) - start).normalized()
            near, far = start + d * 2.1, start + d * 3.5
            flows.append(k.arrow(near, far, .11) if force[j] > .05 else k.arrow(far, near, .11) if force[j] < -.05 else None)
        edge = k.line([(c.x, -W - .38, c.z) for c in corners + corners[:1]], .07)

    def joint(t):
        for n, a in enumerate(f for f in flows if f): a(ease(EVENT + n * .25, EVENT + 1.0 + n * .25, t))
        draw(edge, ease(EVENT + 1.6, EVENT + 3.0, t))

    Zb = Zd - depth
    return {
        "whole": {"cam": (((-half - 22, -52, 17), (0, 0, 3), 44), ((-10, -46, 9), (0, 0, 3.5), 48)),
                  "labels": [label("deck", (x(2), -W - .7, Zd + .6), (-.04, -.15), .4), label("truss", (x(P - 3), -W, Zb), (.07, .15), 1.5), label("pier", (-half, -W - 1, -3), (-.10, .07), 2.6)]},
        "pull": {"cam": (((-9, -40, 7), (0, 0, 5), 50), ((-3, -33, 5), (0, 0, 4.4), 52)), "anim": show(pulled),
                 "labels": [label("pulled", (x(mid) - bay / 2, -W - .6, Zb), (-.08, .17), EVENT + 1.4, True)]},
        "push": {"cam": (((9, -40, 11), (0, 0, 5.5), 50), ((3, -33, 8), (0, 0, 5.6), 52)), "anim": show(pushed),
                 "labels": [label("pushed", (x(mid) - bay / 2, -W - .6, Zd), (-.07, -.17), EVENT + 1.4, True)]},
        "joint": {"cam": (((x(node) - 8, -26, Zb + 5), (x(node), -W, Zb + 1.2), 55), ((x(node) - 2.5, -17, Zb + 2), (x(node), -W, Zb + 1), 60)), "anim": joint,
                  "labels": [label("joint", (x(node), -W - .4, Zb - .35), (.02, .16), .5), label("plate", (x(node) - .9, -W - .4, Zb + .5), (-.18, -.17), EVENT + 1.8, True)]},
    }


MODELS = {"suspension-bridge": suspension, "truss-bridge": truss}
