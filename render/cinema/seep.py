"""Cinema 3D: water that finds its own way down a slope: a leak in the face of a dam, a muddy spring at the foot of a wall.

One seep of a shot (spec: "seeps"): { "a", "c" where it comes out, on the dam's own axes; "width" metres; "open" the share of
its way already run when the shot begins, "seconds" until it has run all of it; "gully" metres it has eaten into
the ground; "mouth" how wide it starts (share); "soak" wet earth beside it; "plume" metres of mud in still water below }.
The way down is the ground's own steepest descent, so a leak never crosses a slope it could not cross.
"""
import numpy as np
import flood as F


def world_at(s, a, c):
    """The dam's own axes back to metres east and north."""
    d = s["dam"]; u = np.array(d["bearing"], float); u /= np.hypot(*u)
    p = np.array(d["a"], float) + u * a
    n = np.array([-u[1], u[0]])
    if F.dam_axes(s, *(p + n))[1] < 0: n = -n
    return p + n * c


def on_grid(xs, ys, z):
    """height(x, y) read off one ready grid: asking the whole survey again at each step took minutes."""
    from scipy.ndimage import map_coordinates
    def height(x, y):
        x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float))
        at = np.stack([(y.ravel() - ys[0]) / (ys[1] - ys[0]), (x.ravel() - xs[0]) / (xs[1] - xs[0])])
        return map_coordinates(z, at, order=1, mode="nearest").reshape(x.shape)
    return height


def way_down(height, p, reach=260.0, step=0.6):
    """Points from p along the steepest descent of height(x, y), smoothed; stops where the ground goes level."""
    out, v = [np.array(p, float)], np.zeros(2)
    for _ in range(int(reach / step)):
        x, y = out[-1]; e = 2.5
        g = np.array([height(x + e, y) - height(x - e, y), height(x, y + e) - height(x, y - e)], float).reshape(2) / (2 * e)
        if np.hypot(*g) < 0.03: break
        v = 0.8 * v - 0.2 * g / np.hypot(*g)
        if np.hypot(*v) < 0.05: break
        out.append(out[-1] + v / np.hypot(*v) * step)
    q = np.array(out)
    if len(q) > 30:
        k = np.ones(15) / 15
        q = np.stack([np.convolve(np.pad(q[:, i], 7, mode="edge"), k, "valid") for i in (0, 1)], -1)
    return q


class Seep:
    def __init__(self, s, spec, height, seed=5):
        self.spec = spec; self.path = way_down(height, world_at(s, spec["a"], spec["c"]))
        n = len(self.path); self.n = n; self.across = 15
        t = np.gradient(self.path, axis=0); t /= np.maximum(np.hypot(t[:, 0], t[:, 1]), 1e-6)[:, None]
        self.dir = t; side = np.stack([-t[:, 1], t[:, 0]], -1)
        g = np.random.default_rng(seed); wob = np.convolve(np.pad(g.normal(0, 1, n), 12, mode="edge"), np.ones(25) / 25, "valid") * 2.2
        self.half = spec["width"] / 2 * (spec.get("mouth", 0.2) + (1 - spec.get("mouth", 0.2)) * np.minimum(1, np.arange(n) / 26)) * (1 + 0.35 * wob).clip(0.5, 1.6)
        self.k = np.linspace(-1, 1, self.across)
        self.x = self.path[:, 0:1] + side[:, 0:1] * self.half[:, None] * self.k
        self.y = self.path[:, 1:2] + side[:, 1:2] * self.half[:, None] * self.k

    def front(self, t):
        """How far down it has run, as a share of the way."""
        o = self.spec.get("open", 1.0)
        return min(1.0, o + (1 - o) * t / max(self.spec.get("seconds", 1), 1e-3))

    def surface(self, ground, t):
        """The height of the water sheet at time t over the ground under it (same shape as x, y)."""
        run = np.arange(self.n) / max(self.n - 1, 1)
        there = ((self.front(t) - run) * 40).clip(0, 1)[:, None]
        thick = 0.12 + 0.05 * self.spec["width"]
        # Level from bank to bank over the middle of its bed, its edges under the ground: the ground cuts the shoreline.
        mid = ground[:, self.across // 2 - 2: self.across // 2 + 3].mean(1, keepdims=True)
        ends = (1 - ((run - 0.93) / 0.07).clip(0, 1))[:, None]  # it slips under the water it runs into
        return 0.5 * (mid + ground) + thick * (1.4 * ends - 0.4 - 1.6 * self.k ** 2) - (1 - there) * 6

    def flow(self, t, speed=5.0, life=2.4):
        """What water_mat reads: the texture rides the current, two copies fading in and out."""
        p = (t / life) % 1.0; d = np.repeat(self.dir[:, None, :], self.across, 1) * speed * life
        one = np.ones(self.x.shape); z = np.zeros(self.x.shape)
        ride = lambda q: np.stack([d[..., 0] * q, d[..., 1] * q, z], -1)
        return {"foam": one * self.spec.get("foam", 0.5), "mud": one * self.spec.get("mud", 1.0), "speed": one * speed, "blend": one * abs(2 * p - 1), "d0": ride(p), "d1": ride((p + 0.5) % 1.0), "drift": ride(p * 0)}

    def plume(self, X, Y, t):
        """The mud it carries into the still water below, 0..1: a soft brown cloud that spreads from where it runs in."""
        far = self.spec.get("plume", 0.0) * (0.8 + 0.2 * min(1.0, t / 6))
        if not far or self.front(t) < 0.98: return np.zeros_like(X)
        e, v = self.path[-1], self.path[-1] - self.path[max(0, self.n - 20)]; v = v / max(np.hypot(*v), 1e-6)
        s = (X - e[0]) * v[0] + (Y - e[1]) * v[1]; c = (X - e[0]) * -v[1] + (Y - e[1]) * v[0]
        c = c + 1.6 * np.sin(s * 0.21 + 0.5 * t) + 0.9 * np.sin(s * 0.53 + X * 0.2)
        w = self.spec["width"] * 0.6 + 0.42 * s.clip(0)
        return np.exp(-(c / w) ** 2) * (1 - s / far).clip(0, 1) ** 0.7 * ((s + 3) / 3).clip(0, 1)

    def soak(self, X, Y, t):
        """(wet 0..1, eaten metres) on a ground grid: dark soaked earth round the water, a gully under it."""
        live = self.path[:max(2, int(self.front(t) * self.n))]
        lo, hi = live.min(0) - 25, live.max(0) + 25
        m = (X > lo[0]) & (X < hi[0]) & (Y > lo[1]) & (Y < hi[1])
        wet, cut = np.zeros_like(X), np.zeros_like(X)
        if m.any():
            from scipy.spatial import cKDTree
            d = cKDTree(live).query(np.stack([X[m], Y[m]], -1))[0]; w = self.spec["width"]
            # Soaked earth has a ragged edge: some of it drinks more than the rest.
            rag = 1 + 0.45 * np.sin(X[m] * 0.31 + 1.7 * np.sin(Y[m] * 0.23)) * np.sin(Y[m] * 0.37 + 1.3 * np.sin(X[m] * 0.19))
            wet[m] = (1.25 - (d - w * 0.5) / ((w * self.spec.get("soak", 1.1) + 1) * rag)).clip(0, 1)
            cut[m] = self.spec.get("gully", 0.0) * np.exp(-(d / (w * 0.75)) ** 4)
        return wet, cut
