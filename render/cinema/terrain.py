"""Cinema 3D, step 1: the real ground of a place, free and public domain.

Heights: USGS 3DEP (1-10 m lidar). Colours: USGS NAIP / USGSImageryOnly aerial photographs. Both are works of the
U.S. government (public domain, credit "USGS"). Everything is stored in local metres: x east, y north, 0,0 at the place.

  python terrain.py <spec.json> <out-dir>
"""
import io, json, math, os, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
R = 6378137.0
DEM = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage"
NAIP = "https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage"
TILES = "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}"


def fetch(url, tries=9, timeout=90):
    err = None
    for n in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 film-terrain"})
            return urllib.request.urlopen(req, timeout=timeout).read()
        except Exception as e:  # noqa: BLE001 - a busy public server; tried again, then said
            err = e
            time.sleep(min(45, 3 * 1.6 ** n))
    raise RuntimeError(f"{url[:120]}: {err}")


def merc(lat, lon):
    return math.radians(lon) * R, math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * R


def bbox(lat, lon, half):
    x, y = merc(lat, lon)
    k = half / math.cos(math.radians(lat))
    return x - k, y - k, x + k, y + k


def export(base, box, size, **extra):
    q = dict(bbox=",".join(map(str, box)), bboxSR=3857, imageSR=3857, size=f"{size},{size}", f="image", **extra)
    return Image.open(io.BytesIO(fetch(base + "?" + urllib.parse.urlencode(q))))


def heights(lat, lon, half, size):
    d = np.array(export(DEM, bbox(lat, lon, half), size, format="tiff", pixelType="F32",
                        interpolation="RSP_BilinearInterpolation"), dtype=np.float32)
    bad = ~np.isfinite(d) | (d < -500) | (d > 9000)
    if bad.mean() > 0.02:
        raise RuntimeError(f"no USGS heights here ({bad.mean():.0%} empty)")
    d[bad] = np.median(d[~bad])
    return d


def photo_near(lat, lon, half, quads=4, size=2000):
    """The aerial photograph in quads x quads pieces, so the ground stays sharp close to the camera."""
    x0, y0, x1, y1 = bbox(lat, lon, half)
    s = (x1 - x0) / quads
    jobs = [(i, j) for i in range(quads) for j in range(quads)]
    out = Image.new("RGB", (size * quads, size * quads))
    with ThreadPoolExecutor(3) as p:
        for (i, j), im in zip(jobs, p.map(lambda t: export(NAIP, (x0 + t[0] * s, y1 - (t[1] + 1) * s, x0 + (t[0] + 1) * s, y1 - t[1] * s), size, format="jpg"), jobs)):
            out.paste(im.convert("RGB"), (i * size, j * size))
    return out


def photo_far(lat, lon, half, z):
    n = 2 ** z
    cx = (lon + 180) / 360 * n
    cy = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    k = half / math.cos(math.radians(lat)) / (2 * math.pi * R) * n
    x0, x1, y0, y1 = cx - k, cx + k, cy - k, cy + k
    ts = [(i, j) for i in range(int(x0), int(x1) + 1) for j in range(int(y0), int(y1) + 1)]
    im = Image.new("RGB", ((int(x1) - int(x0) + 1) * 256, (int(y1) - int(y0) + 1) * 256))
    with ThreadPoolExecutor(12) as p:
        for (i, j), b in zip(ts, p.map(lambda t: fetch(TILES.format(z=z, x=t[0], y=t[1])), ts)):
            im.paste(Image.open(io.BytesIO(b)).convert("RGB"), ((i - int(x0)) * 256, (j - int(y0)) * 256))
    return im.crop([round(v) for v in ((x0 - int(x0)) * 256, (y0 - int(y0)) * 256, (x1 - int(x0)) * 256, (y1 - int(y0)) * 256)])


def match(far, near, share):
    """The far photograph takes the near one's colours (they are from different days), measured where they overlap."""
    f = np.asarray(far, np.float32)
    n = f.shape[0]
    a, b = int(n * (0.5 - share / 2)), int(n * (0.5 + share / 2))
    c = f[a:b, a:b].reshape(-1, 3)
    m = np.asarray(near.resize((512, 512)), np.float32).reshape(-1, 3)
    g = (f - c.mean(0)) / (c.std(0) + 1) * m.std(0) + m.mean(0)
    return Image.fromarray(np.clip(g * 0.85 + f * 0.15, 0, 255).astype(np.uint8))


RELIEF = 100  # metres between low and high ground: under this a place seen from the air is a flat photograph


def flat(near):
    """Why a place nobody planned cannot be filmed from its ground alone, or nothing."""
    r = float(np.percentile(near, 95) - np.percentile(near, 5))
    return f"only {r:.0f} m between its low and high ground (needs {RELIEF}); its bridges and buildings are not in the heights" if r < RELIEF else ""


def main(spec_file, out, adopt=False):
    s = json.load(open(spec_file))
    os.makedirs(out, exist_ok=True)
    lat, lon, half = s["lat"], s["lon"], s["half"]
    fh, fz = s.get("far", {}).get("half", 16000), s.get("far", {}).get("zoom", 13)
    # The same ground is fetched once: a kept copy (the workflow's cache) is used while the place has not moved.
    want = json.dumps([lat, lon, half, fh, fz])
    if adopt:  # an earlier run's ground, of the same place by its own record
        g = np.load(f"{out}/ground.npz")
        if (float(g["half"]), float(g["farHalf"])) != (half, fh):
            raise RuntimeError("that run filmed another piece of ground")
        open(f"{out}/ground.json", "w").write(want)
    if os.path.exists(f"{out}/ground.json") and open(f"{out}/ground.json").read() == want and os.path.exists(f"{out}/far.jpg"):
        return print("ground kept from before")
    with ThreadPoolExecutor(4) as p:
        dn, df = p.submit(heights, lat, lon, half, 2048), p.submit(heights, lat, lon, fh, 1024)
        pn, pf = p.submit(photo_near, lat, lon, half), p.submit(photo_far, lat, lon, fh, fz)
        near, far = pn.result(), pf.result()
        np.savez_compressed(f"{out}/ground.npz", near=dn.result(), far=df.result(), half=half, farHalf=fh)
    near.save(f"{out}/near.jpg", quality=94)
    match(far, near, half / fh).save(f"{out}/far.jpg", quality=94)
    open(f"{out}/ground.json", "w").write(want)
    print("ground", near.size, far.size)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], adopt="--adopt" in sys.argv)
    if json.load(open(sys.argv[1])).get("today"):
        why = flat(np.load(f"{sys.argv[2]}/ground.npz")["near"])
        if why: raise SystemExit(f"::error::This place is not filmed: {why}.")
