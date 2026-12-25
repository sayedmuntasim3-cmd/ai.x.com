"""Cinema 3D, step 2: the water. A real dam-break calculation on the real ground.

Shallow-water equations (finite volume, HLL fluxes, hydrostatic reconstruction, Manning friction), the same kind of
calculation flood engineers use, on the USGS heights with the dam rebuilt from its published crest and levels.
The breach's growth is a schedule written in the spec: time is compressed for the screen, the ground and levels are not.

  python flood.py <spec.json> <ground-dir>      writes water/ (one small file per state)
"""
import json, math, os, sys, time
import numpy as np
from numba import njit, prange

G = 9.81


def sample(d, half, x, y):
    """Bilinear height at local metres."""
    n = d.shape[0]
    c = np.clip((x + half) / (2 * half) * n - 0.5, 0, n - 1.001)
    r = np.clip((half - y) / (2 * half) * n - 0.5, 0, n - 1.001)
    i, j = r.astype(int), c.astype(int)
    a, b = r - i, c - j
    return ((d[i, j] * (1 - b) + d[i, j + 1] * b) * (1 - a) + (d[i + 1, j] * (1 - b) + d[i + 1, j + 1] * b) * a)


def dam_axes(s, x, y):
    """Along the crest (0 at `a`) and across it (positive upstream when the bearing's left side is upstream)."""
    d = s["dam"]
    ux, uy = d["bearing"]
    k = math.hypot(ux, uy)
    ux, uy = ux / k, uy / k
    px, py = x - d["a"][0], y - d["a"][1]
    side = d.get("upstream", 1)
    return px * ux + py * uy, (-px * uy + py * ux) * side


def with_dam(s, z, x, y):
    """The ground with the dam standing on it, and where the dam's own surface is (0..1)."""
    if "dam" not in s:
        return z, np.zeros_like(z)
    d = s["dam"]
    a, c = dam_axes(s, x, y)
    w = d["crestWidth"] / 2
    fall = np.where(c > 0, (c - w).clip(0) / d["upSlope"], (-c - w).clip(0) / d["downSlope"])
    top = d["crest"] - fall
    if d["downSlope"] and d.get("berm", True):  # maintenance benches, as on every large embankment
        top = top + np.where((c < -w) & (np.mod(fall, 24) < 2.2), (2.2 - np.mod(fall, 24)), 0)
    over = np.maximum(np.maximum(d["from"] - a, a - d["to"]), 0)
    top = top - over * 0.6
    body = np.maximum(z, top)
    mask = np.clip((top - z) / 1.5, 0, 1)
    # Today's ruin pokes a little above the old shape in places (spoil, the 1976 investigators' cuts): shaved to it.
    core = (a > d["from"] + 90) & (a < d["to"] - 160) & (np.abs(c) < 130) & (z - top < d.get("shave", 9)) & (z > top)
    body, mask = np.where(core, top, body), np.where(core, 1.0, mask)
    g = d.get("gate")
    if g:
        on = (a > g["from"]) & (a < g["to"]) & (np.abs(c) < g["width"] / 2)
        body = np.where(on, np.maximum(body, g["top"]), body)
        mask = np.where(on, 1, mask)
    return body, mask


def breach_bed(s, bed, rough, a, c, t, natural):
    """The bed at time t: a notch that starts small at the crest and eats down and outwards."""
    b = s.get("breach")
    if not b or t <= b["start"]:
        return bed
    k = min(1.0, (t - b["start"]) / b["seconds"])
    down = 1 - (1 - k) ** b.get("ease", 1.25)
    width = b["width0"] + (b["width1"] - b["width0"]) * k ** 1.15
    floor = b["top"] - (b["top"] - b["bottom"]) * down
    off = np.maximum(np.abs(a - b["at"] + rough * 9) - width / 2, 0)
    cut = floor + off / b["side"] + np.abs(c) * 0.03 + rough * 3.5
    # The maintenance benches are steps in the face: the cut follows them, or its edge comes out as a comb.
    d = s["dam"]; w = d["crestWidth"] / 2
    if d["downSlope"] and d.get("berm", True):
        m = np.mod((-c - w).clip(0) / d["downSlope"], 24)
        cut = cut + np.where((c < -w) & (m < 2.2), 2.2 - m, 0)
    # Only the embankment goes: the canyon's own rock stays where it is.
    new = np.where(bed > natural + 0.5, np.minimum(bed, np.maximum(cut, natural)), bed)
    # One hole, not a spatter of pits: only what is joined to the main notch is gone.
    from scipy.ndimage import label
    gone = new < bed - 0.05
    lab, n = label(gone)
    if n > 1:
        new = np.where(gone & (lab != 1 + int(np.argmax(np.bincount(lab[gone])[1:]))), bed, new)
    return new


@njit(parallel=True, fastmath=True, cache=True)
def step(h, u, v, b, dx, dt, n, nh, nu, nv):
    ny, nx = h.shape
    for jp in prange(ny):
        j = np.int64(jp)
        for i in range(nx):
            fh = fu = fv = 0.0
            hc, uc, vc, bc = h[j, i], u[j, i], v[j, i], b[j, i]
            for k in range(4):
                jj, ii = j, i
                if k == 0: ii = i + 1
                elif k == 1: ii = i - 1
                elif k == 2: jj = j + 1
                else: jj = j - 1
                if ii < 0 or jj < 0 or ii >= nx or jj >= ny:
                    hn, un, vn, bn = hc, uc, vc, bc
                else:
                    hn, un, vn, bn = h[jj, ii], u[jj, ii], v[jj, ii], b[jj, ii]
                if hc < 1e-3 and hn < 1e-3:
                    continue
                s = 1.0 if (k == 0 or k == 2) else -1.0
                bm = max(bc, bn)
                hl, hr = max(0.0, hc + bc - bm), max(0.0, hn + bn - bm)
                if k < 2:
                    ql, qr, tl, tr = s * uc, s * un, vc, vn
                else:
                    ql, qr, tl, tr = s * vc, s * vn, uc, un
                cl, cr = math.sqrt(G * hl), math.sqrt(G * hr)
                sl, sr = min(ql - cl, qr - cr), max(ql + cl, qr + cr)
                if sl > 0: sl = 0.0
                if sr < 0: sr = 0.0
                w = sr - sl
                if w < 1e-6:
                    m = p = 0.0
                else:
                    m = (sr * hl * ql - sl * hr * qr + sl * sr * (hr - hl)) / w
                    p = (sr * (hl * ql * ql + 0.5 * G * hl * hl) - sl * (hr * qr * qr + 0.5 * G * hr * hr) + sl * sr * (hr * qr - hl * ql)) / w
                p += 0.5 * G * (hc * hc - hl * hl) - 0.5 * G * hc * hc
                tq = m * (tl if m > 0 else tr)
                fh += m
                if k < 2:
                    fu += s * p; fv += tq
                else:
                    fv += s * p; fu += tq
            a = dt / dx
            h1 = hc - a * fh
            if h1 < 2e-3:
                nh[j, i] = max(h1, 0.0); nu[j, i] = 0.0; nv[j, i] = 0.0
                continue
            hu, hv = hc * uc - a * fu, hc * vc - a * fv
            uu, vv = hu / h1, hv / h1
            sp = math.sqrt(uu * uu + vv * vv)
            f = 1.0 + dt * G * n * n * sp / max(h1, 0.05) ** 1.3333
            uu /= f; vv /= f
            if sp > 45.0:
                uu *= 45.0 / sp; vv *= 45.0 / sp
            nh[j, i] = h1; nu[j, i] = uu; nv[j, i] = vv


@njit(parallel=True, fastmath=True, cache=True)
def carry(q, u, v, dx, dt, out):
    """Semi-Lagrangian: the water carries its foam and its own texture along."""
    ny, nx = q.shape
    for j in prange(ny):
        for i in range(nx):
            x = min(max(i - u[j, i] * dt / dx, 0.0), nx - 1.001)
            y = min(max(j - v[j, i] * dt / dx, 0.0), ny - 1.001)
            a, b = int(x), int(y)
            fx, fy = x - a, y - b
            out[j, i] = (q[b, a] * (1 - fx) + q[b, a + 1] * fx) * (1 - fy) + (q[b + 1, a] * (1 - fx) + q[b + 1, a + 1] * fx) * fy


def smooth_noise(ny, nx, cell, seed):
    from scipy.ndimage import zoom
    r = np.random.default_rng(seed).standard_normal((ny // cell + 4, nx // cell + 4))
    return zoom(r, cell, order=3)[:ny, :nx].astype(np.float32)


def breach_rough(n):
    """How the broken edge wanders: wide bites with a little crumble, not a saw."""
    return smooth_noise(n, n, 15, 3) * 0.72 + smooth_noise(n, n, 5, 4) * 0.13


def main(spec_file, d):
    s = json.load(open(spec_file))
    os.makedirs(f"{d}/water", exist_ok=True)
    g = np.load(f"{d}/ground.npz")
    half, dx = float(g["half"]), s["sim"]["cell"]
    n = int(2 * half / dx)
    ax = -half + (np.arange(n) + 0.5) * dx
    x, y = np.meshgrid(ax, ax)  # row 0 = south
    natural = sample(g["near"], half, x, y)
    z0, _ = with_dam(s, natural, x, y)
    bed0 = z0.astype(np.float64)
    a, c = dam_axes(s, x, y)
    rough = breach_rough(n)
    # The full reservoir: what lies below its level, upstream of the crest and joined to the lake.
    from scipy.ndimage import label
    low = (bed0 < s["reservoir"]) & (c > 0)
    lab, _ = label(low)
    ids = np.bincount(lab[low].ravel(), minlength=1)
    lake = lab == int(np.argmax(ids))
    h = np.where(lake, s["reservoir"] - bed0, 0.0)
    u, v = np.zeros_like(h), np.zeros_like(h)
    nh, nu, nv = h.copy(), u.copy(), v.copy()
    foam, mud, tmp = np.zeros_like(h), np.zeros_like(h), np.zeros_like(h)
    disp = [np.zeros((2, n, n)) for _ in range(2)]
    edge = np.zeros_like(lake); edge[0] = edge[-1] = True; edge[:, 0] = edge[:, -1] = True
    hold = edge & lake
    hh = h.copy()
    t, out, T0, last = -s["sim"]["warm"], [], time.time(), 0.0
    bed = bed0.copy(); every = s["sim"]["every"]; nxt = 0.0; tick = 0.0; PHASE = 5.0; ph = [0.0, PHASE / 2]
    peak = 0.0
    bx, by = s["dam"]["bearing"]; bk = math.hypot(bx, by) * s["dam"].get("upstream", 1)
    nxd, nyd = -by / bk, bx / bk  # upstream direction
    while t < s["sim"]["seconds"]:
        dt = 0.42 * dx / max(5.0, float(np.max(np.sqrt(u * u + v * v) + np.sqrt(G * h))))
        dt = min(dt, 0.05, max(1e-4, nxt - t) if t >= 0 else 9)
        if t - last > 0.1:
            new = breach_bed(s, bed0, rough, a, c, t, natural)
            # Water on a falling bed keeps its depth; it then runs off by itself.
            bed = new; last = t
        step(h, u, v, bed, dx, dt, s["sim"]["manning"], nh, nu, nv)
        h, nh = nh, h; u, nu = nu, u; v, nv = nv, v
        h[hold] = hh[hold]
        t += dt; tick += dt
        if tick >= every / 2:
            sp = np.hypot(u, v)
            wet = h > 0.05
            gy, gx = np.gradient(np.where(wet, h + bed, 0) * 1.0, dx)
            steep = np.where(wet, np.hypot(gx, gy), 0).clip(0, 1.2)
            front = np.where(wet & (h < 2.5) & (sp > 4), 1.0, 0)
            src = ((sp - 5) / 22).clip(0, 1) ** 2 * (0.22 + steep * 1.0) + 0.25 * front
            carry(foam, u, v, dx, tick, tmp); foam, tmp = tmp, foam
            carry(mud, u, v, dx, tick, tmp); mud, tmp = tmp, mud
            mud = np.clip(mud + ((sp > 5) & (c < 6)) * tick * 0.45, 0, 1) * wet
            foam = np.clip(foam * math.exp(-tick / 6) + src * tick * 1.5, 0, 1) * wet
            for k in range(2):
                ph[k] += tick
                if ph[k] >= PHASE: ph[k] -= PHASE; disp[k][:] = 0
                for m, w in ((0, u), (1, v)):
                    carry(disp[k][m], u, v, dx, tick, tmp)
                    disp[k][m] = np.where(wet, tmp + w * tick, 0)
            tick = 0.0
        if t >= nxt - 1e-6 and t >= 0:
            q = float(np.where(np.abs(c + 60) < dx / 2, h * -(u * nxd + v * nyd), 0).sum() * dx)
            peak = max(peak, q)
            np.savez_compressed(f"{d}/water/{len(out):05d}.npz", h=h.astype(np.float16), foam=foam.astype(np.float16), speed=np.hypot(u, v).astype(np.float16), u=u.astype(np.float16), v=v.astype(np.float16),
                                mud=mud.astype(np.float16), d0=disp[0].astype(np.float16), d1=disp[1].astype(np.float16), phase=ph[0] / PHASE)
            out.append(t)
            nxt += every
            if len(out) % 60 == 1:
                print(f"t={t:.1f}s wet={int((h > .2).sum() * dx * dx / 1e4)} ha vmax={float(np.hypot(u, v).max()):.0f} m/s  {time.time() - T0:.0f}s", flush=True)
    json.dump({"t": out, "cell": dx, "n": n, "peak": round(peak)}, open(f"{d}/water/index.json", "w"))
    print(f"water {len(out)} states, {time.time() - T0:.0f}s, about {peak:,.0f} m3/s through the breach at the most")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
