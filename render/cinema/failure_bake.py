"""One-time offline bake of the earth-dam's two final shots.

The film runner's existing 900 s fallback is untouched. This explicitly
invoked offline tool has a separate 7200 s limit *per shot*, including
preparation, existing Cinema QC and encoding. No film jobs or upload.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import time
from PIL import Image, ImageDraw, ImageFont
from earth_dam_spec import validate
from failure_delivery import bounded, LABEL

HERE=Path(__file__).resolve().parent
BUDGET=7200


def remaining(start):
    limit=BUDGET-(time.monotonic()-start)
    if limit<=0:raise TimeoutError("offline bake exceeded shot budget")
    return limit


def bake(spec,shot_index,out,fps,size,samples):
    start=time.monotonic()
    shot=spec["shots"][shot_index]; name=shot["id"]; width,height=map(int,size.split("x"))
    first=round(sum(s["seconds"] for s in spec["shots"][:shot_index])*fps)
    count=round(shot["seconds"]*fps)
    work=out/(name+".work");work.mkdir()
    raw=work/"raw";raw.mkdir()
    bounded(["blender","-b","--factory-startup","--python",str(HERE/"earth_dam_failure.py"),"--",
             "--spec",str(HERE/"failures/earth-dam.json"),"--out",str(raw),"--size",size,"--fps",str(fps),
             "--samples",str(samples),"--frames",f"{first}:{first+count}"],remaining(start))
    render_seconds=round(time.monotonic()-start,2)
    frames=work/"shots"/name;frames.mkdir(parents=True)
    expected=[f"{i:05d}.jpg" for i in range(first,first+count)]
    if sorted(x.name for x in raw.glob("*.jpg"))!=expected:raise ValueError("missing or extra offline frames")
    font=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",max(10,round(width*.024)))
    for i,f in enumerate(expected):
        remaining(start)
        with Image.open(raw/f) as src:
            if src.size!=(width,height):raise ValueError("unexpected frame size")
            im=src.convert("RGB")
        draw=ImageDraw.Draw(im);pad=max(4,round(width*.008));x=y=pad*2
        bbox=draw.textbbox((x+pad,y+pad),LABEL,font=font)
        draw.rectangle((x,y,bbox[2]+pad,bbox[3]+pad),fill=(12,22,30));draw.text((x+pad,y+pad),LABEL,font=font,fill=(235,236,230))
        im.save(frames/f"{i:05d}.png")
    subset=work/"spec.json";subset.write_text(json.dumps({**spec,"shots":[shot]}))
    joined=work/"joined"
    bounded([sys.executable,str(HERE/"join.py"),str(subset),str(work/"shots"),str(joined)],
            remaining(start),{**os.environ,"STEP":str(24//fps)})
    m=json.loads((joined/"manifest.json").read_text())["clips"][name]
    if not m["ok"]:raise ValueError("Cinema QC refused "+name+": "+m["why"])
    compressed=work/"stored.mp4"
    # Spatial/temporal noise reduction on the actual native render; no
    # upscaling or frame interpolation. Keep the original QC and decode check.
    bounded(["ffmpeg","-v","error","-y","-i",str(joined/m["file"]),"-vf","hqdn3d=8:6:12:9",
             "-c:v","libx264","-crf","33","-preset","medium","-pix_fmt","yuv420p","-movflags","+faststart",str(compressed)],remaining(start))
    probe=json.loads(subprocess.check_output(["ffprobe","-v","error","-select_streams","v:0",
        "-show_entries","stream=duration,width,height,nb_frames","-of","json",str(compressed)],timeout=min(10,remaining(start))))["streams"][0]
    if int(probe["width"])!=width or int(probe["height"])!=height or abs(float(probe["duration"])-shot["seconds"])>1/24+.0001:
        raise ValueError("stored file geometry/duration mismatch")
    digest=hashlib.sha256(compressed.read_bytes()).hexdigest(); file=f"{name}-{digest[:10]}.mp4"
    if remaining(start)<=0:raise TimeoutError("shot deadline")
    compressed.rename(out/file)
    return {**m,"file":file,"bytes":(out/file).stat().st_size,"sha256":digest,"decodedSeconds":float(probe["duration"]),
            "decodedFrames":int(probe["nb_frames"]),"renderSeconds":render_seconds,"totalSeconds":round(time.monotonic()-start,2)}


def main():
    p=argparse.ArgumentParser();p.add_argument("--out",required=True,type=Path)
    p.add_argument("--fps",type=int,choices=(8,12,24),default=12)
    p.add_argument("--size",default="1280x720");p.add_argument("--samples",type=int,default=8)
    p.add_argument("--shot",type=int,choices=(5,6),action="append")
    o=p.parse_args();o.out.mkdir(parents=True,exist_ok=False)
    spec=json.loads((HERE/"failures/earth-dam.json").read_text());validate(spec)
    chosen=sorted(set(o.shot or [5,6]))
    receipt={"ok":False,"schematic":True,"budgetSecondsPerShot":BUDGET,"fpsSampled":o.fps,"size":o.size,"samples":o.samples,"clips":{}}
    try:
        for i in chosen:
            clip=bake(spec,i-1,o.out,o.fps,o.size,o.samples);receipt["clips"][spec["shots"][i-1]["id"]]=clip
            (o.out/"receipt.json").write_text(json.dumps(receipt,indent=2)+"\n")
        receipt["ok"]=True
        # Only publish a usable manifest when every requested shot passed.
        manifest={"place":spec["id"],"title":spec["title"],"schematic":True,"clips":receipt["clips"]}
        (o.out/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
    finally:
        (o.out/"receipt.json").write_text(json.dumps(receipt,indent=2)+"\n")


if __name__=="__main__":main()
