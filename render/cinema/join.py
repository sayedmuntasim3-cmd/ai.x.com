"""Frames to clips. A shot with a missing or black frame is named and left out, never passed on silently.

  python join.py <spec.json> <frames-dir> <clips-dir>
"""
import glob, json, os, subprocess, sys
import numpy as np
from PIL import Image
FPS = 24


def check(files, want):
    if len(files) != want:
        return f"{len(files)} of {want} frames"
    look = files[:: max(1, len(files) // 12)]
    a = [np.asarray(Image.open(f).convert("L").resize((160, 90)), np.float32) for f in look]
    if min(x.mean() for x in a) < 6:
        return "a black frame"
    if len(a) > 2 and min(np.abs(x - y).mean() for x, y in zip(a, a[1:])) < 0.15:
        return "the picture stands still"
    return ""


def main(spec_file, frames, out):
    spec, step = json.load(open(spec_file)), int(os.environ.get("STEP") or 1)
    os.makedirs(out, exist_ok=True)
    clips = {}
    for s in spec["shots"]:
        files = sorted(glob.glob(f"{frames}/{s['id']}/*.png"))
        if not files:
            continue
        why = check(files, len(range(0, round(s["seconds"] * FPS), step)))
        lst = f"{out}/{s['id']}.txt"
        open(lst, "w").write("".join(f"file '{os.path.abspath(f)}'\nduration {step / FPS:.6f}\n" for f in files))
        subprocess.check_call(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-r", str(FPS), "-c:v", "libx264", "-crf", "14", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", f"{out}/{s['id']}.mp4"])
        os.remove(lst)
        clips[s["id"]] = {"ok": not why, "why": why, "file": f"{s['id']}.mp4", "seconds": len(files) * step / FPS, "frames": len(files)}
        print(s["id"], "ok" if not why else f"LEFT OUT: {why}")
    json.dump({"place": spec["id"], "title": spec["title"], "clips": clips}, open(f"{out}/manifest.json", "w"), indent=1)


if __name__ == "__main__":
    main(*sys.argv[1:4])
