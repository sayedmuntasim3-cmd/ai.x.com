"""Replay authorized historic film artifacts in the owner's GitHub repository.
No new full film, no external media, no synth, no service calls; source mix retained.
Only the named, digest-verified input files are extracted, not untrusted paths.
"""
import hashlib
import json
import os
import pathlib
import shutil
import subprocess
import sys
import zipfile

REPO = "sayedmuntasim3-cmd/ai.x.com"
SOURCES = {
    "teton": {
        "run": 51131939625,
        "film": (17598324673, "be3c72eae976fe5a3c2c187b30dd12e8f8daaa318d392c29447af7fd75bbe920"),
        "run_data": (17585529284, "7f4548393cc9bc4c18992e7670cb57508c88a0947cd90933ff9de25c73be0caa"),
        "baseline": (17603555052, "aa4fb371f4689bb0a38ed49750c961444541a1562864a8eaf59ae4808ddd2b83"),
    },
    "oldriver": {
        "run": 51360071052,
        "film": (17695556681, "81ceeed24de86297bea05a6186ea73cf62a35bfcc99ba97e90da567629227721"),
        "run_data": (17684989255, "531adea157b04f7110d6223c57beb3660ef702a439bfcd906afaa9d13599f4f8"),
        "baseline": (17695583125, "490f6d414318d6c454373a4d475c508c42498cf1e348b1cdccc707524e1bb708"),
    },
    # Third subject held out from Shorts tuning; no claim of a pristine blind
    # long-film benchmark, because separate film team already assessed it.
    "stfrancis": {
        "run": 51416961984,
        "film": (17713893132, "8e422d2128c4772a7432389511318cfa03faf0d08ce4a789643cf2b2740c18a0"),
        "run_data": (17708560612, "e10e1b7b1172e9b56cc4098176547144f4993b4e25c240684653647379018b86"),
        "baseline": (17716227048, "3e2401c768ab731657e15318d3b753c6fdbfb7d60d7318aa4466dd6f5b1a6e63"),
    },
}


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def extract_named(zf, suffix, out, required=True):
    members = [
        x for x in zf.infolist() if not x.is_dir()
        and (x.filename == suffix or x.filename.endswith("/" + suffix))
    ]
    if not members and not required:
        return False
    if len(members) != 1:
        raise ValueError(f"missing or ambiguous artifact member {suffix}: {len(members)}")
    out.parent.mkdir(parents=True, exist_ok=True)
    with zf.open(members[0]) as src, out.open("wb") as dst:
        shutil.copyfileobj(src, dst)
    return True


def download(artifact, expected, path):
    # gh follows the GitHub artifact API redirect without printing the token.
    with path.open("wb") as fp:
        subprocess.run(
            ["gh", "api", "--method", "GET", f"repos/{REPO}/actions/artifacts/{artifact}/zip"],
            stdout=fp, check=True, timeout=180,
        )
    got = digest(path)
    if got != expected:
        raise ValueError(f"archive checksum mismatch for artifact {artifact}")
    print(f"verified GitHub artifact {artifact}, {path.stat().st_size} bytes", flush=True)


def prepare(name):
    cfg = SOURCES[name]
    root = pathlib.Path("replay/input")
    result = pathlib.Path("replay/result")
    root.mkdir(parents=True, exist_ok=True)
    result.mkdir(parents=True, exist_ok=True)
    manifest = {"run": cfg["run"], "film": name, "archive_digests": {}, "inputs": {}, "release_ready": False}
    for kind in ("film", "run_data", "baseline"):
        artifact, expected = cfg[kind]
        archive = root / f"{kind}.zip"
        download(artifact, expected, archive)
        manifest["archive_digests"][kind] = {"id": artifact, "sha256": expected}
        with zipfile.ZipFile(archive) as zf:
            if kind == "film":
                extract_named(zf, "film.mp4", root / "film.mp4")
                extract_named(zf, "film.timeline.json", root / "run" / "final-timeline.json", required=False)
            elif kind == "run_data":
                for fn in ("words.json", "shots.json", "match-score.json", "understanding.json"):
                    extract_named(zf, fn, root / "run" / fn, required=fn in ("words.json", "shots.json"))
            else:
                extract_named(zf, "shorts.json", root / "baseline" / "shorts.json", required=False)
                for number in range(1, 4):
                    for extension in ("mp4", "ass"):
                        extract_named(zf, f"short-{number}.{extension}", root / "baseline" / f"short-{number}.{extension}", required=False)
        archive.unlink()
    for p in [root / "film.mp4", *sorted((root / "run").glob("*.json"))]:
        manifest["inputs"][p.name] = {"sha256": digest(p), "bytes": p.stat().st_size}
    # Container length alone can be audio length. Retain measured stream durations
    # and frame count of the original film so a short source video is visible.
    manifest["source_streams"] = json.loads(subprocess.check_output(
        ["ffprobe","-v","error","-show_entries","stream=codec_type,width,height,duration,nb_frames,avg_frame_rate,start_time:format=duration","-of","json",str(root/"film.mp4")],
        text=True, timeout=60,
    ))
    (result / "source-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print("Original source and run files verified; no new full film generated.", flush=True)


def summarize(name):
    root = pathlib.Path("replay/input")
    result = pathlib.Path("replay/result")
    new = result / "new"
    result.mkdir(parents=True, exist_ok=True)
    out = {"film": name, "run": SOURCES[name]["run"], "release_ready": False, "status": "missing"}
    path = new / "shorts.json"
    if path.exists():
        data = json.loads(path.read_text())
        out["status"] = "rendered_diagnostic_only"
        out["rendered_count"] = data.get("count")
        out["shorts"] = []
        for s in data.get("shorts", []):
            ident = s.get("id")
            if ident not in ("short-1", "short-2", "short-3"):
                raise ValueError("unexpected short ID")
            f = new / (ident + ".mp4")
            q = s.get("quality") or {}
            row = {k:s.get(k) for k in ("id","start","end","seconds","width","height","lufs","peak","mode","failed")}
            row.update(score=q.get("score"), ready=False, unknown=q.get("unknownChecks"), failed_checks=q.get("failedChecks"))
            if f.is_file() and s.get("failed"):
                # Do not publish a rejected file as if a successful short! Keep
                # it in the ephemeral input diagnostics, outside uploaded output.
                bad = root / "failed"
                bad.mkdir(exist_ok=True)
                f.rename(bad / f.name)
            if f.is_file():
                row["sha256"] = digest(f)
            out["shorts"].append(row)
        # Save actual opening contact frames for private diagnostic review in
        # the SAME repository already hosting these authorized source films.
        # Never upload full source, source run metadata, or new audio.
        for label, base in (("baseline",root / "baseline"), ("new",new)):
            for n in range(1,4):
                f=base / f"short-{n}.mp4"
                if not f.is_file():
                    continue
                dest=result / "first-second"
                dest.mkdir(exist_ok=True)
                for t in ("0.0","0.3","0.7","0.97"):
                    subprocess.run(["ffmpeg","-v","error","-y","-ss",t,"-i",str(f),"-an","-frames:v","1","-vf","scale=360:640",str(dest / f"{label}-{n}-{t}.jpg")],check=True,timeout=20)
    (result/"summary.json").write_text(json.dumps(out,indent=2)+"\n")
    print(json.dumps(out,indent=2),flush=True)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"],"a") as fp:
            fp.write(f"### {name}: {out['status']}\n\nDiagnostic replay only; not a publication/quality certificate.\n")
    if out.get("rendered_count") != 3:
        print("Three successful Shorts not verified.")
        return 1
    return 0


if __name__ == "__main__":
    cmd, name = sys.argv[1:3]
    if name not in SOURCES:
        raise SystemExit("unknown film")
    if cmd == "prepare":
        prepare(name)
    elif cmd == "summarize":
        raise SystemExit(summarize(name))
    else:
        raise SystemExit("unknown command")
