"""The two ends of failure-3d.yml: which frames each runner draws, and the finished shots as library clips.

  python failure_clips.py plan <sequence> <shots> <parts>          -> matrix lines for GitHub Actions
  python failure_clips.py join <sequence> <frames-dir> <clips-dir>  -> <shot>-<hash>.mp4 and manifest.json
"""
import json, os, sys, tempfile
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
FPS = int(os.environ.get("FPS") or 24)


def spec_of(sequence):
    return json.loads((HERE / "failures" / f"{sequence}.json").read_text())


def ranges(sequence, shots, parts):
    """Each chosen shot's frames on the sequence's own clock, cut into parts of near equal length."""
    out, at = [], 0
    for n, s in enumerate(spec_of(sequence)["shots"], 1):
        a, b = at, at + round(s["seconds"] * FPS)
        at = b
        if str(n) not in shots and s["id"] not in shots:
            continue
        cut = [a + (b - a) * i // parts for i in range(parts + 1)]
        out += [{"shot": s["id"], "part": i, "frames": f"{cut[i]}:{cut[i + 1]}"} for i in range(parts)]
    return out


def join(sequence, frames, out):
    import join as cinema
    spec = spec_of(sequence)
    place, work = f"failure-{sequence}", Path(tempfile.mkdtemp())
    at, made = 0, []
    for s in spec["shots"]:
        a, b = at, at + round(s["seconds"] * FPS)
        at = b
        have = [Path(frames) / f"{i:05d}.jpg" for i in range(a, b)]
        if not any(f.exists() for f in have):
            continue
        # A missing frame leaves the folder short, and join.py's own check leaves the shot out.
        (work / s["id"]).mkdir()
        for k, f in enumerate(x for x in have if x.exists()):
            Image.open(f).save(work / s["id"] / f"{k:05d}.png")
        made.append(s)
    cinema.FPS = FPS
    one = work / "spec.json"
    one.write_text(json.dumps({"id": place, "title": spec["title"], "shots": made}))
    cinema.main(str(one), str(work), out)
    m = json.loads((Path(out) / "manifest.json").read_text())
    record = {"schematic": True, "kind": spec["kind"], "cause": spec["cause"], "sequence": sequence}
    m.update(record)
    for shot, c in m["clips"].items():
        c.update(record, shot=shot)
    (Path(out) / "manifest.json").write_text(json.dumps(m, indent=1))


def sheet(sequence, frames, to):
    """The stills of one sequence on one small page, to be looked at (and kept beside the work)."""
    files = sorted(Path(frames).glob("*.jpg"))
    w, h = 800, 450
    page = Image.new("RGB", (w * 2, h * ((len(files) + 1) // 2)))
    for i, f in enumerate(files):
        page.paste(Image.open(f).convert("RGB").resize((w, h), Image.LANCZOS), ((i % 2) * w, (i // 2) * h))
    Path(to).mkdir(parents=True, exist_ok=True)
    page.save(Path(to) / f"{sequence}.jpg", quality=86)


if __name__ == "__main__":
    what, sequence, *rest = sys.argv[1:]
    if what == "sheet":
        sheet(sequence, *rest)
    elif what == "plan":
        print("matrix=" + json.dumps(ranges(sequence, rest[0].split(","), int(rest[1]))))
    else:
        join(sequence, *rest)
