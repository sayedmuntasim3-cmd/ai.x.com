"""Camera paths for a place nobody has planned: read off its own ground, so any place can be filmed from its name alone.

A shot in a spec says "camera": "arrive" | "round" | "down" instead of keys. The path always clears the ground under and
ahead of it, and comes in along the most open side (down a valley, not through a hill).
"""
import math
import numpy as np
from flood import sample

CLEAR = 45  # metres kept over the highest ground near the camera


def sampler(near, half, far, fh):
    def at(x, y):
        inside = max(abs(x), abs(y)) < half * 0.98
        return float(sample(near if inside else far, half if inside else fh, np.float64(x), np.float64(y)))
    return at


def around(at, x, y, r=60):
    return max(at(x + dx, y + dy) for dx in (-r, 0, r) for dy in (-r, 0, r))


def open_side(at):
    """The bearing whose ground stands least in the way of a look at the middle."""
    best = None
    for k in range(24):
        b = k * math.pi / 12
        ground = [at(math.cos(b) * d, math.sin(b) * d) for d in (150, 300, 450, 600, 800, 950)]
        score = max(ground) + 0.3 * float(np.mean(ground))
        if best is None or score < best[0]: best = (score, b)
    return best[1]


def lifted(at, keys):
    """No key, and no point between two keys, comes nearer the ground than CLEAR."""
    k = [list(p) for p in keys]
    for a, b in zip(k, k[1:]):
        for s in np.linspace(0, 1, 9):
            x, y, z = (a[i] * (1 - s) + b[i] * s for i in (1, 2, 3))
            short = around(at, x, y) + CLEAR - z
            if short > 0: a[3] += short; b[3] += short
    return k


def path(kind, seconds, at):
    base, b = at(0, 0), open_side(at)
    p = lambda ang, d, h: (math.cos(ang) * d, math.sin(ang) * d, base + h)
    aim = (0, 0, base + 8)
    if kind == "arrive":  # in from far off, low enough to feel the ground go by
        keys = [[0, *p(b + 0.30, 950, 300), *aim, 28], [seconds / 2, *p(b + 0.14, 690, 205), *aim, 28], [seconds, *p(b, 470, 135), *aim, 28]]
    elif kind == "round":  # a slow quarter turn: the shape of the land shows itself
        keys = [[seconds * i / 4, *p(b - 0.55 + 1.1 * i / 4, 560, 190), *aim, 32] for i in range(5)]
    elif kind == "down":  # from the sky, turning slightly, nearly straight down
        keys = [[0, *p(b, 260, 1150), *aim, 34], [seconds, *p(b + 0.35, 170, 640), *aim, 34]]
    else:
        raise ValueError(f"no such camera: {kind}")
    return lifted(at, keys)
