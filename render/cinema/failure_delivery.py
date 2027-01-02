"""Standalone delivery of a rehearsed failure sequence via Cinema's existing join.py.

No film job, no upload, no external APIs. All files land in a new caller-owned
directory. The joiner's unmodified QC remains in force. A missing/failed frame
or deadline leaves no successful manifest for the caller to consume.
"""
import argparse
import json
import os
from pathlib import Path
import subprocess
import signal
import sys
import time

from PIL import Image, ImageDraw, ImageFont
from earth_dam_spec import validate as validate_dam
from hanging_walkway_spec import validate as validate_walkway
from ship_pier_spec import validate as validate_ship_pier
from bridge_member_spec import validate as validate_member
from slab_column_spec import validate as validate_slab

HERE = Path(__file__).resolve().parent
LABEL = "SCHEMATIC  /  TIME COMPRESSED"
BUDGET = 15 * 60


def select_renderer(spec):
    if spec.get("cutaway"):  # how a kind of structure works (cutaway.py), not one failure
        return "cutaway.py"
    if spec.get("kind") == "earth dam":
        validate_dam(spec)
        return "earth_dam_failure.py"
    if spec.get("kind") == "hanging walkway":
        validate_walkway(spec)
        return "walkway_failure.py"
    if spec.get("kind") == "ship striking bridge pier":
        validate_ship_pier(spec)
        return "ship_pier_failure.py"
    if spec.get("kind") == "bridge losing one member":
        validate_member(spec)
        return "bridge_member_failure.py"
    if spec.get("kind") == "flat slab on columns":
        validate_slab(spec)
        return "slab_column_failure.py"
    raise ValueError("fallback: unsupported failure sequence")


def prepare(spec, frames_dir, output, fps, expected_size, deadline):
    """Adapt full-sequence JPEG frame numbering to the existing shot folders."""
    if fps not in (8, 12, 24):
        raise ValueError("FPS must divide the Cinema 24 fps clock")
    expected = sum(round(s["seconds"]*fps) for s in spec["shots"])
    files = sorted(frames_dir.glob("*.jpg"))
    if [f.name for f in files] != [f"{i:05d}.jpg" for i in range(expected)]:
        raise ValueError("fallback: sampled frame sequence missing or out of order")
    font_path = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
    i = 0
    for shot in spec["shots"]:
        to = output / shot["id"]
        to.mkdir(parents=True, exist_ok=False)
        for k in range(round(shot["seconds"] * fps)):
            if time.monotonic()>deadline:
                raise TimeoutError("fallback: delivery deadline reached preparing frames")
            with Image.open(files[i]) as source:
                if source.size != expected_size:
                    raise ValueError("fallback: decoded frame raster does not match receipt")
                im = source.convert("RGB")
            font = ImageFont.truetype(font_path, max(10, round(im.width * .024)))
            draw = ImageDraw.Draw(im)
            pad = max(4, round(im.width*.008))
            x, y = pad*2, pad*2
            bbox = draw.textbbox((x+pad,y+pad), LABEL, font=font)
            draw.rectangle((x,y,bbox[2]+pad,bbox[3]+pad),fill=(12,22,30))
            draw.text((x+pad,y+pad),LABEL,font=font,fill=(235,236,230))
            im.save(to / f"{k:05d}.png")
            i += 1
    return expected


def bounded(command, timeout, env=None):
    """Kill the whole local renderer/encoder group when the budget expires."""
    with subprocess.Popen(command,env=env,start_new_session=True) as child:
        try:
            code=child.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            os.killpg(child.pid,signal.SIGKILL)
            child.wait()
            raise
        if code:
            raise subprocess.CalledProcessError(code,command)


def main():
    p=argparse.ArgumentParser()
    p.add_argument("--spec",type=Path,required=True)
    p.add_argument("--out",type=Path,required=True)
    p.add_argument("--fps",type=int,choices=(8,12,24),default=8)
    p.add_argument("--size",default="480x270")
    p.add_argument("--samples",type=int,default=4)
    p.add_argument("--rendered-frames",type=Path,help="reuse frames from a completed standalone Blender run")
    o=p.parse_args()
    o.out.mkdir(parents=True,exist_ok=False)
    start=time.monotonic()
    receipt={"ok":False,"schematic":True,"budgetSeconds":BUDGET,"fpsSampled":o.fps,"size":o.size}
    try:
        spec=json.loads(o.spec.read_text())
        renderer=select_renderer(spec)
        frames=o.rendered_frames or o.out/"frames"
        if not o.rendered_frames:
            bounded(["blender","-b","--factory-startup","--python",str(HERE/renderer),"--",
                            "--spec",str(o.spec),"--out",str(frames),"--fps",str(o.fps),"--size",o.size,"--samples",str(o.samples)],
                            timeout=BUDGET-120)
        receipt["frames"]=prepare(spec,frames,o.out/"shots",o.fps,tuple(map(int,o.size.split("x"))),start+BUDGET)
        # Reuse the existing Cinema joiner's clip naming, motion/black-frame
        # checks, codec settings, and bank-compatible manifest. Timeout the
        # child, including ffmpeg, so no unbounded film preparation.
        left=BUDGET-(time.monotonic()-start)
        if left<=0:
            raise TimeoutError("no time left for Cinema join")
        env={**os.environ,"STEP":str(24//o.fps)}
        clips=o.out/"clips.part"
        bounded([sys.executable,str(HERE/"join.py"),str(o.spec),str(o.out/"shots"),str(clips)],
                       env=env,timeout=left)
        manifest=json.loads((clips/"manifest.json").read_text())
        if len(manifest["clips"])!=len(spec["shots"]) or not all(x["ok"] for x in manifest["clips"].values()):
            raise ValueError("fallback: existing Cinema join QC refused one or more shots")
        # Independently inspect the actual encoded files; join.py checks source
        # frames. An unreadable or truncated clip must not be handed to the lead.
        for shot in spec["shots"]:
            clip=manifest["clips"][shot["id"]]
            probe=json.loads(subprocess.check_output(["ffprobe","-v","error","-select_streams","v:0",
                       "-show_entries","stream=duration,width,height,nb_frames","-of","json",str(clips/clip["file"])],
                       timeout=10))["streams"][0]
            if abs(float(probe["duration"])-shot["seconds"])>1.0/24+.0001:
                raise ValueError(f"fallback: encoded duration mismatch for {shot['id']}: {probe['duration']}")
            clip["decodedSeconds"]=float(probe["duration"])
            clip["decodedFrames"]=int(probe["nb_frames"])
        if time.monotonic()-start>BUDGET:
            raise TimeoutError("fallback: delivery deadline reached verifying clips")
        clips.rename(o.out/"clips")
        receipt["ok"]=True
        receipt["clips"]=manifest["clips"]
    except (ValueError, KeyError, OSError, subprocess.SubprocessError) as e:
        receipt["why"]=str(e)
        raise
    finally:
        receipt["elapsedSeconds"]=round(time.monotonic()-start,2)
        (o.out/"receipt.json").write_text(json.dumps(receipt,indent=2)+"\n")


if __name__=="__main__":
    main()
