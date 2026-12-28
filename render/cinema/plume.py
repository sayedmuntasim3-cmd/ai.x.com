"""Cinema 3D, moving matter: our own small gas solver for fire, smoke, gas, mud mist and oil. (Blender's own cannot bake
headless in bpy 5.2.) Fuel burns into heat and soot; heat rises; vorticity confinement keeps the billows.

Every frame must stand alone on its runner, so a runner steps the whole history up to its frame: the grid is small
enough that this takes a minute or two, and the same numbers come out on every machine (no unordered sums).
"""
import math
import numpy as np
from numba import njit, prange


@njit(parallel=True, fastmath=True, cache=False)
def _advect(f, u, v, w, dt, out):
    """Where each cell's matter came from, read between eight neighbours. Outside the box is empty air."""
    nz, ny, nx = f.shape
    for k in prange(nz):
        for j in range(ny):
            for i in range(nx):
                x = i - dt * u[k, j, i]; y = j - dt * v[k, j, i]; z = k - dt * w[k, j, i]
                x = min(max(x, 0.0), nx - 1.001); y = min(max(y, 0.0), ny - 1.001); z = min(max(z, 0.0), nz - 1.001)
                i0 = int(x); j0 = int(y); k0 = int(z); a = x - i0; b = y - j0; c = z - k0
                out[k, j, i] = (((f[k0, j0, i0] * (1 - a) + f[k0, j0, i0 + 1] * a) * (1 - b) + (f[k0, j0 + 1, i0] * (1 - a) + f[k0, j0 + 1, i0 + 1] * a) * b) * (1 - c)
                                + ((f[k0 + 1, j0, i0] * (1 - a) + f[k0 + 1, j0, i0 + 1] * a) * (1 - b) + (f[k0 + 1, j0 + 1, i0] * (1 - a) + f[k0 + 1, j0 + 1, i0 + 1] * a) * b) * c)


@njit(parallel=True, fastmath=True, cache=False)
def _project(u, v, w, p, div, swell, its):
    nz, ny, nx = u.shape
    for k in prange(1, nz - 1):
        for j in range(1, ny - 1):
            for i in range(1, nx - 1):
                div[k, j, i] = 0.5 * (u[k, j, i + 1] - u[k, j, i - 1] + v[k, j + 1, i] - v[k, j - 1, i] + w[k + 1, j, i] - w[k - 1, j, i]) - swell[k, j, i]
    for it in range(its):
        for colour in range(2):
            for k in prange(1, nz - 1):
                for j in range(1, ny - 1):
                    for i in range(1 + (k + j + colour) % 2, nx - 1, 2):
                        s = p[k, j, i - 1] + p[k, j, i + 1] + p[k, j - 1, i] + p[k, j + 1, i] + p[k - 1, j, i] + p[k + 1, j, i]
                        p[k, j, i] += 1.6 * ((s - div[k, j, i]) / 6.0 - p[k, j, i])
    for k in prange(1, nz - 1):
        for j in range(1, ny - 1):
            for i in range(1, nx - 1):
                u[k, j, i] -= 0.5 * (p[k, j, i + 1] - p[k, j, i - 1]); v[k, j, i] -= 0.5 * (p[k, j + 1, i] - p[k, j - 1, i]); w[k, j, i] -= 0.5 * (p[k + 1, j, i] - p[k - 1, j, i])


@njit(parallel=True, fastmath=True, cache=False)
def _curl(u, v, w, cx, cy, cz, m):
    nz, ny, nx = u.shape
    for k in prange(1, nz - 1):
        for j in range(1, ny - 1):
            for i in range(1, nx - 1):
                a = 0.5 * (w[k, j + 1, i] - w[k, j - 1, i] - v[k + 1, j, i] + v[k - 1, j, i])
                b = 0.5 * (u[k + 1, j, i] - u[k - 1, j, i] - w[k, j, i + 1] + w[k, j, i - 1])
                c = 0.5 * (v[k, j, i + 1] - v[k, j, i - 1] - u[k, j + 1, i] + u[k, j - 1, i])
                cx[k, j, i] = a; cy[k, j, i] = b; cz[k, j, i] = c; m[k, j, i] = math.sqrt(a * a + b * b + c * c)


@njit(parallel=True, fastmath=True, cache=False)
def _confine(u, v, w, cx, cy, cz, m, e):
    nz, ny, nx = u.shape
    for k in prange(2, nz - 2):
        for j in range(2, ny - 2):
            for i in range(2, nx - 2):
                gx = m[k, j, i + 1] - m[k, j, i - 1]; gy = m[k, j + 1, i] - m[k, j - 1, i]; gz = m[k + 1, j, i] - m[k - 1, j, i]
                l = math.sqrt(gx * gx + gy * gy + gz * gz) + 1e-6
                gx /= l; gy /= l; gz /= l
                u[k, j, i] += e * (gy * cz[k, j, i] - gz * cy[k, j, i])
                v[k, j, i] += e * (gz * cx[k, j, i] - gx * cz[k, j, i])
                w[k, j, i] += e * (gx * cy[k, j, i] - gy * cx[k, j, i])


def _noise(shape, cell, rng):
    """Smooth random lumps, `cell` cells across."""
    from scipy.ndimage import zoom
    small = rng.random([int(s / cell) + 4 for s in shape]).astype(np.float32)
    return zoom(small, cell, order=1)[: shape[0], : shape[1], : shape[2]]


class Plume:
    """A box of air, sizes in cells: nx × ny × nz, z up. `source` = [x, y, z, radius] in cells.
    or a list of them (an uneven mouth burns unevenly). expand: how much burning gas swells.
    buoy/weight in cells per step², speeds in cells per step."""
    def __init__(self, n, source, seed=3, buoy=0.09, weight=0.012, jet=(0.0, 0.0, 0.9), wind=(0.0, 0.0), swirl=0.35,
                 burn=0.12, cool=0.965, fade=0.996, soot=1.0, fuel=1.0, rough=0.9, start=0, stop=10_000, grow=8, expand=0.0, reach=0.0):
        nx, ny, nz = n
        self.shape = (nz, ny, nx)
        z = lambda: np.zeros(self.shape, np.float32)
        self.u, self.v, self.w, self.d, self.t, self.f, self.p, self.div = z(), z(), z(), z(), z(), z(), z(), z()
        self.cx, self.cy, self.cz, self.m = z(), z(), z(), z()
        self.a = dict(buoy=buoy, weight=weight, jet=jet, wind=wind, swirl=swirl, burn=burn, cool=cool, fade=fade, soot=soot, fuel=fuel, rough=rough, start=start, stop=stop, grow=grow, expand=expand, reach=reach)
        self.swell = z()
        self.i = 0
        self.rng = np.random.default_rng(seed)
        balls = source if isinstance(source[0], (list, tuple)) else [source]
        r = max(q[3] for q in balls)
        K, J, I = np.mgrid[0:nz, 0:ny, 0:nx].astype(np.float32)
        self.src = z()
        for x0, y0, z0, q in balls:
            d = np.sqrt((I - x0) ** 2 + (J - y0) ** 2 + ((K - z0) * 1.6) ** 2)
            np.maximum(self.src, np.clip((q - d) / max(1.0, q * 0.35), 0, 1).astype(np.float32), out=self.src)
        self.box = tuple(slice(*np.flatnonzero(self.src.any(axis=ax))[[0, -1]] + (0, 1)) for ax in ((1, 2), (0, 2), (0, 1)))
        # reach: a jet under pressure keeps its speed for this many cells past its mouth, in a slowly widening core
        self.core = None
        if reach:
            jv = np.array(jet, np.float32); jv = jv / np.linalg.norm(jv)
            x0, y0, z0, q = balls[0]
            along = (I - x0) * jv[0] + (J - y0) * jv[1] + (K - z0) * jv[2]
            off = np.sqrt(np.maximum((I - x0) ** 2 + (J - y0) ** 2 + (K - z0) ** 2 - along ** 2, 0))
            wide = q * 0.7 + along * 0.14
            self.core = (np.clip(1 - off / wide, 0, 1) * ((along > 0) & (along < reach)) * np.clip(2 * (1 - along / reach), 0, 1)).astype(np.float32)
        sub = self.src[self.box].shape
        self.lumps = [_noise(sub, max(2.0, r * 0.55), self.rng) for _ in range(12)]
        self.side = [_noise(sub, max(2.0, r * 0.7), self.rng) - 0.5 for _ in range(12)]

    def _feed(self):
        a, i = self.a, self.i
        if not a["start"] <= i < a["stop"]:
            return
        k = min(1.0, (i - a["start"] + 1) / a["grow"])
        s = self.src[self.box]
        # the mouth boils: its lumps change every few steps, blended so nothing pops
        q = i / 3.0; f = q - int(q); a0, a1 = int(q) % 12, (int(q) + 1) % 12
        lump = self.lumps[a0] * (1 - f) + self.lumps[a1] * f
        on = s * np.clip(0.5 + (lump - 0.5) * 2.2 * a["rough"], 0, 1) * k
        self.f[self.box] = np.maximum(self.f[self.box], on * a["fuel"])
        if a["fuel"] == 0:
            self.d[self.box] = np.maximum(self.d[self.box], on * a["soot"])
            self.t[self.box] = np.maximum(self.t[self.box], on)
        m = on > 0.05
        jx, jy, jz = a["jet"]
        sx = (self.side[a0] * (1 - f) + self.side[a1] * f) * a["rough"] * max(0.4, jz)
        sy = (self.side[(a0 + 5) % 12] * (1 - f) + self.side[(a1 + 5) % 12] * f) * a["rough"] * max(0.4, jz)
        self.u[self.box][m] = jx + sx[m]; self.v[self.box][m] = jy + sy[m]; self.w[self.box][m] = jz

    def step(self):
        a = self.a
        self._feed()
        # burning: fuel turns into heat and soot
        if a["fuel"]:
            burnt = self.f * a["burn"]
            self.f -= burnt
            self.swell = burnt * a["expand"]
            self.t += burnt * 2.4
            np.minimum(self.t, 2.0, out=self.t)
            self.d += burnt * a["soot"] * np.clip(1.35 - self.t, 0.15, 1.0)
        self.w += a["buoy"] * self.t - a["weight"] * self.d
        if self.core is not None and a["start"] <= self.i < a["stop"]:
            k = self.core * 0.3
            for q, v in zip((self.u, self.v, self.w), a["jet"]):
                q += (v - q) * k
        wx, wy = a["wind"]
        if wx or wy:
            up = np.clip(self.w * 2 + self.d, 0, 1)
            self.u += (wx - self.u) * 0.06 * up; self.v += (wy - self.v) * 0.06 * up
        _curl(self.u, self.v, self.w, self.cx, self.cy, self.cz, self.m)
        _confine(self.u, self.v, self.w, self.cx, self.cy, self.cz, self.m, np.float32(a["swirl"]))
        np.clip(self.u, -2.5, 2.5, out=self.u); np.clip(self.v, -2.5, 2.5, out=self.v); np.clip(self.w, -2.5, 3.0, out=self.w)
        self.p *= 0.9
        _project(self.u, self.v, self.w, self.p, self.div, self.swell, 30)
        old = (self.u.copy(), self.v.copy(), self.w.copy())
        for name, q in (("u", old[0]), ("v", old[1]), ("w", old[2]), ("d", self.d), ("t", self.t), ("f", self.f)):
            out = np.empty_like(self.p)
            _advect(q, old[0], old[1], old[2], np.float32(1.0), out)
            setattr(self, name, out)
        self.t *= a["cool"]; self.d *= a["fade"]
        # open lid and sides: what reaches the rim is gone
        for q in (self.d, self.t, self.f):
            q[-2:] = 0; q[:, :1] = 0; q[:, -1:] = 0; q[:, :, :1] = 0; q[:, :, -1:] = 0
        self.i += 1

    def to(self, steps):
        while self.i < steps:
            self.step()
        return self
