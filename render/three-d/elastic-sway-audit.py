"""All-frame geometric proof for the schematic elastic tower motion.

This does not simulate wind or certify actual structural deflections.
Decoded images still need separate visual review.
"""
import argparse
import json
from pathlib import Path
import sys
import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_scene as builder


def main(argv):
    parser = argparse.ArgumentParser()
    parser.add_argument("--spec", required=True)
    parser.add_argument("--seconds", type=float, required=True)
    parser.add_argument("--fps", type=int, required=True)
    parser.add_argument("--rows")
    args = parser.parse_args(argv)
    if args.seconds <= 0 or args.fps <= 0:
        parser.error("positive duration and fps required")
    spec = json.loads(Path(args.spec).read_text())
    motion = spec["elasticSway"]
    builder.OUTLINES = False
    builder.reset_scene({"samples":1, "width":1280, "height":720, "fps":args.fps})
    camera, frames = builder.build_camera(spec,args.seconds,args.fps)
    parts = {p["id"]:p for p in spec["parts"]}
    obj = builder.build_part(parts[motion["part"]],spec["palette"])
    builder.animate_elastic_sway(spec,{motion["part"]:obj},frames)
    height=parts[motion["part"]]["height"]
    axis=0 if motion["axis"]=="X" else 1
    ref=[v.co.copy() for v in obj.data.vertices]
    base=[i for i,v in enumerate(ref) if abs(v.z)<1e-6]
    top=[i for i,v in enumerate(ref) if abs(v.z-height)<1e-6]
    assert len(base)==len(top)==4
    scene=bpy.context.scene
    rows=[]
    for f in range(1,frames+1):
        scene.frame_set(f)
        bpy.context.view_layer.update()
        evalobj=obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
        mesh=evalobj.to_mesh()
        points=[v.co.copy() for v in mesh.vertices]
        evalobj.to_mesh_clear()
        if len(points)!=len(ref):
            raise ValueError("elastic mesh topology changed")
        offsets=[p-r for p,r in zip(points,ref)]
        top_offset=sum(offsets[i][axis] for i in top)/4
        # Cross-section centres and straightness: the prescribed curved profile
        # is consistent at all intermediate elevations, no base tilt or scale.
        profile_error=max(abs(v[axis]-top_offset*(r.z/height)**2*(3-r.z/height)/2) for v,r in zip(offsets,ref))
        lateral=max(abs(v[1-axis])+abs(v.z) for v in offsets)
        base_error=max(offsets[i].length for i in base)
        uv=world_to_camera_view(scene,camera,obj.matrix_world @ (sum((points[i] for i in top),Vector())/4))
        # projected silhouette, conservative bounds: tower vertices only
        projected=[world_to_camera_view(scene,camera,obj.matrix_world @ p) for p in points]
        margin=min(min(p.x,p.y,1-p.x,1-p.y) for p in projected)
        rows.append({"frame":f,"time":(f-1)/args.fps,"baseError":base_error,"top":top_offset,
                     "profileError":profile_error,"offAxisError":lateral,"imageMargin":margin,"topX":uv.x*1280,"topY":(1-uv.y)*720})
    first=1+round(motion["at"]*(frames-1))
    peak=1+round(motion["peak"]*(frames-1))
    end=1+round(motion["end"]*(frames-1))
    report={"frames":frames,"preCueMax":max(abs(r["top"]) for r in rows[:first]),
            "maxBaseError":max(r["baseError"] for r in rows),
            "maxProfileError":max(r["profileError"] for r in rows),
            "maxOffAxisError":max(r["offAxisError"] for r in rows),
            "peakError":abs(rows[peak-1]["top"]-height*motion["amplitude"]),
            "recoveryError":max(abs(r["top"]) for r in rows[end-1:]),
            "maxPrematureReverse":max([0]+[a["top"]-b["top"] for a,b in zip(rows[:peak-1],rows[1:peak])]),
            "maxRecoveryReverse":max([0]+[b["top"]-a["top"] for a,b in zip(rows[peak-1:],rows[peak:])]),
            "minimumImageMargin":min(r["imageMargin"] for r in rows),
            "peakProjectedPixels":rows[peak-1]["topX"]-rows[0]["topX"],
            "firstMotionSeconds":next((r["time"] for r in rows if abs(r["top"])>1e-5),None)}
    report["passed"]=all(abs(report[k])<1e-5 for k in ["preCueMax","maxBaseError","maxProfileError","maxOffAxisError","peakError","recoveryError","maxPrematureReverse","maxRecoveryReverse"]) and report["minimumImageMargin"]>0.04 and abs(report["peakProjectedPixels"])>15 and report["firstMotionSeconds"] is not None
    if args.rows:
        Path(args.rows).write_text(json.dumps({"report":report,"rows":rows}))
    print("ELASTIC_SWAY_AUDIT "+json.dumps(report))
    return 0 if report["passed"] else 1


if __name__=="__main__":
    sys.exit(main(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []))
