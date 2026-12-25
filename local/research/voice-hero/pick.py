#!/usr/bin/env python3
"""The director's pick: of all readings of a line keep the best, then join the lines like render/documentary-voice.mjs.
A reading with more wrong words than the line's cleanest one is out. The rest are ranked by enjoyment and naturalness marks, by pitch movement (up to 9 st:
more is not better) and by how near the pace is to 145 words a minute, the middle of human narrators in our niche.
  python3 pick.py <folder with s<seed>-t<line>.flac|wav, takes.json> <marks.jsonl> <out.mp3>"""
import json, re, subprocess, sys, tempfile
from pathlib import Path

folder, marks, out = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
takes = json.loads((folder / "takes.json").read_text())
rows = [json.loads(l) for l in open(marks) if l.startswith("{")]
MASTER = "highpass=f=60,deesser=i=0.5:m=0.6:f=0.5,equalizer=f=220:t=q:w=0.9:g=1.2,highshelf=f=6000:g=-2,loudnorm=I=-16:TP=-1.5:LRA=11"
def value(r, pool):
    z = lambda k: (r[k] - sum(x[k] for x in pool) / len(pool)) / STEP[k]
    return z("ce") + z("mos") + min(r["pitch"], 9) / 2.5 - abs(r["wpm"] - 145) / 15
STEP = {"ce": .08, "mos": .2}
with tempfile.TemporaryDirectory() as tmp:
    parts = []
    for i, t in enumerate(takes):
        pool = [r for r in rows if "ce" in r and re.search(r"-t0*%d$" % i, r["id"])]
        clean = [r for r in pool if r["wer"] <= min(x["wer"] for x in pool) + .001]
        best = max(clean, key=lambda r: value(r, pool))
        print(i, best["id"], f"of {len(clean)}/{len(pool)} clean", {k: best[k] for k in ("ce", "mos", "wpm", "pitch", "wer")})
        src = next(folder.glob(best["id"] + ".*")); w = f"{tmp}/{i}.wav"
        trim = "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.12,areverse"
        # every line at the same loudness, so no line jumps out; then the silence that follows it
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-af", f"{trim},loudnorm=I=-18:TP=-2:LRA=11,apad=pad_dur={t['gap'] + .15}", "-ar", "44100", "-ac", "1", w], check=True); parts.append(f"file '{w}'")
    Path(f"{tmp}/l.txt").write_text("\n".join(parts) + "\n")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", f"{tmp}/l.txt", "-af", MASTER, "-ar", "44100", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "192k", out], check=True)
