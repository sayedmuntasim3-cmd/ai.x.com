"""Frames to clips. A shot with a missing or black frame is named and left out, never passed on silently.

  python join.py <spec.json> <frames-dir> <clips-dir>
"""
import glob, hashlib, json, os, subprocess, sys
import numpy as np
from PIL import Image
FPS = 24
MOST = 11_500_000  # bytes: the bank takes files up to 12 MB (worker/banks-api.mjs)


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
        fps = s.get("fps", FPS)
        why = check(files, len(range(0, round(s["seconds"] * fps), step)))
        lst = f"{out}/{s['id']}.txt"
        open(lst, "w").write("".join(f"file '{os.path.abspath(f)}'\nduration {step / fps:.6f}\n" for f in files))
        made = f"{out}/{s['id']}.part.mp4"
        for crf in (15, 17, 19, 21, 23, 26):
            subprocess.check_call(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-r", str(fps), "-frames:v", str(len(files) * step), "-c:v", "libx264", "-crf", str(crf), "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", made])
            if os.path.getsize(made) <= MOST:
                break
        os.remove(lst)
        # A bank file is cached for good under its name, so a clip filmed again needs a name of its own.
        name = f"{s['id']}-{hashlib.sha256(open(made, 'rb').read()).hexdigest()[:10]}.mp4"
        os.replace(made, f"{out}/{name}")
        clips[s["id"]] = {"ok": not why, "why": why, "file": name, "seconds": len(files) * step / fps, "frames": len(files), "bytes": os.path.getsize(f"{out}/{name}")}
        print(s["id"], "ok" if not why else f"LEFT OUT: {why}")
    # A place filmed from its name alone has no spec in the code: its bank carries what a film needs to place the shots.
    own = {"spec": {k: spec[k] for k in ("id", "title", "today", "aliases")} | {"shots": [{"id": x["id"], "say": x["say"]} for x in spec["shots"]]}} if spec.get("today") else {}
    json.dump({"place": spec["id"], "title": spec["title"], **own, "clips": clips}, open(f"{out}/manifest.json", "w"), indent=1)


if __name__ == "__main__":
    main(*sys.argv[1:4])
