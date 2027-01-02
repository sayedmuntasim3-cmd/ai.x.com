"""Shared Cinema camera interpolation, independent of terrain and fluid simulation."""
import numpy as np

def ease(t):
    return t * t * (3 - 2 * t)


def camera_at(keys, t):
    """Keys: [second, x, y, z, target x, y, z, lens]. A smooth curve through them (Catmull-Rom), never a jerk."""
    k = np.array(keys, float)
    if len(k) == 1:
        return k[0, 1:]
    i = int(np.clip(np.searchsorted(k[:, 0], t, "right") - 1, 0, len(k) - 2))
    s = np.clip((t - k[i, 0]) / (k[i + 1, 0] - k[i, 0]), 0, 1)
    if len(k) == 2:
        s = 0.35 * ease(s) + 0.65 * s
        return k[0, 1:] * (1 - s) + k[1, 1:] * s
    p0, p1, p2, p3 = k[max(i - 1, 0), 1:], k[i, 1:], k[i + 1, 1:], k[min(i + 2, len(k) - 1), 1:]
    return 0.5 * (2 * p1 + (p2 - p0) * s + (2 * p0 - 5 * p1 + 4 * p2 - p3) * s ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * s ** 3)


