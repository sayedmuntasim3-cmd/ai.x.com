"""Geometry-only audit for the optional rigid lift in the existing 3D builder."""
import argparse
import json
from pathlib import Path
import sys
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_scene as builder


def main(argv):
    parser = argparse.ArgumentParser()
    parser.add_argument("--spec", required=True)
    parser.add_argument("--seconds", required=True, type=float)
    parser.add_argument("--fps", required=True, type=int)
    args = parser.parse_args(argv)
    if args.seconds <= 0 or args.fps <= 0:
        parser.error("positive duration and fps required")
    spec = json.loads(Path(args.spec).read_text())
    motion = spec["rigidMotion"]
    frames = round(args.seconds * args.fps)
    builder.OUTLINES = False
    builder.reset_scene({"samples":1,"width":1280,"height":720,"fps":args.fps})
    objects = {p["id"]:builder.build_part(p,spec["palette"],spec.get("surfaceStyle")) for p in spec["parts"]}
    parts = {p["id"]:p for p in spec["parts"]}
    moving, rod = objects[motion["part"]], objects[motion["rod"]]
    moving_spec, rod_spec = parts[motion["part"]], parts[motion["rod"]]
    a, b = Vector(rod_spec["from"]), Vector(rod_spec["to"])
    length = (b-a).length
    delta = Vector(motion["delta"])
    center = Vector(moving_spec["center"])
    builder.animate_rigid_lift(spec,objects,args.fps,frames)
    rows = []
    for f in range(1,frames+1):
        bpy.context.scene.frame_set(f)
        bpy.context.view_layer.update()
        fixed = rod.matrix_world @ Vector((0,0,-length/2))
        end = rod.matrix_world @ Vector((0,0,length/2))
        top = moving.matrix_world @ Vector((0,0,moving_spec["size"][2]/2))
        displacement = moving.matrix_world.translation - center
        rows.append({"frame":f,"time":(f-1)/args.fps,
                     "connectionError":(end-top).length,"anchorError":(fixed-a).length,
                     "scaleError":(moving.scale-Vector((1,1,1))).length,
                     "axisError":abs(displacement.x)+abs(displacement.y),
                     "rise":displacement.z})
    report={"frames":frames,"maxConnectionError":max(r["connectionError"] for r in rows),
            "maxAnchorError":max(r["anchorError"] for r in rows),
            "maxScaleError":max(r["scaleError"] for r in rows),
            "maxAxisError":max(r["axisError"] for r in rows),
            "preCueMaxRise":max(abs(r["rise"]) for r in rows if r["time"]<motion["actionAt"]),
            "maxBackwards":max([0]+[a["rise"]-b["rise"] for a,b in zip(rows,rows[1:])]),
            "finalRiseError":abs(rows[-1]["rise"]-delta.z)}
    report["passed"]=all(abs(v)<1e-5 for k,v in report.items() if k!="frames")
    print("RIGID_LIFT_AUDIT "+json.dumps(report))
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []))
