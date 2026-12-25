"""Raycast QA for semantic 3D leader endpoints, using the existing builder.

Run in Blender (no image render):
  blender -b --factory-startup --python render/three-d/anchor-audit.py -- \
    --spec normalized.json --targets targets.json --seconds 7 --fps 24

targets.json maps each annotation rod to {"part":"expected-part-id","endpoint":"from"|"to"}.
Both the fully displayed geometry across the camera path and the animated
geometry at every frame after each leader finishes appearing are checked.
Text placement and art quality still require decoded-clip inspection. No passing
visual review is written.
"""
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
    parser.add_argument("--targets", required=True)
    parser.add_argument("--seconds", type=float, required=True)
    parser.add_argument("--fps", type=int, default=24)
    parser.add_argument("--samples", type=int, default=8)
    args = parser.parse_args(argv)
    if args.seconds <= 0 or args.fps <= 0 or not 2 <= args.samples <= 120:
        parser.error("a positive duration/frame rate and 2–120 camera samples are required")
    spec = json.loads(Path(args.spec).read_text(encoding="utf-8"))
    targets = json.loads(Path(args.targets).read_text(encoding="utf-8"))
    if not isinstance(targets, dict) or not targets:
        parser.error("at least one explicit leader target is required")
    parts = {p["id"]: p for p in spec["parts"]}
    for leader, rule in targets.items():
        if not isinstance(rule, dict) or leader not in parts or parts[leader]["shape"] != "rod":
            parser.error("invalid annotation rod: " + leader)
        if rule.get("part") not in parts or rule["part"] in targets or rule.get("endpoint") not in ("from", "to"):
            parser.error("invalid geometry target or endpoint: " + leader)
    def audit(dynamic):
        builder.OUTLINES = False
        builder.reset_scene({"samples": 1, "width": 1280, "height": 720, "fps": args.fps})
        cam, frames = builder.build_camera(spec, args.seconds, args.fps)
        scene = bpy.context.scene
        n = max(1, len(spec["steps"]))
        for pid, p in parts.items():
            if pid in targets:
                continue
            ob = builder.build_part(p, spec["palette"])
            if dynamic and p["step"] > 0:
                window = builder.step_window(args.seconds, n, p["step"])
                a = round(window[0] * args.fps)
                if p.get("reveal") == "axial":
                    builder.key_axial_reveal(ob, p, a, round(window[1] * args.fps))
                else:
                    builder.key_visible(ob, a + round(p.get("delaySeconds", 0) * args.fps))
        rows = []
        selected=range(1, frames+1) if dynamic else sorted({1 + round((frames - 1) * i / (args.samples - 1)) for i in range(args.samples)})
        for frame in selected:
            scene.frame_set(frame)
            bpy.context.view_layer.update()
            depsgraph = bpy.context.evaluated_depsgraph_get()
            origin = cam.matrix_world.translation.copy()
            for leader, rule in targets.items():
                p=parts[leader]
                # key_visible's final scale is reached six frames after the
                # step, including an explicit delay to let material arrive.
                first=1 if p["step"]==0 else round(builder.step_window(args.seconds,n,p["step"])[0]*args.fps)+round(p.get("delaySeconds",0)*args.fps)+6
                if dynamic and frame<first:
                    continue
                point = Vector(p[rule["endpoint"]])
                direction = (point - origin).normalized()
                hit, loc, normal, index, obj, matrix = scene.ray_cast(depsgraph, origin, direction)
                actual = obj.get("spec_id", obj.name) if hit else None
                rows.append({"frame":frame,"leader":leader,"expected":rule["part"],"firstHit":actual,"pass":actual==rule["part"]})
        return rows

    static= audit(False)
    dynamic= audit(True)
    report={"checks":len(static),"pass":sum(x["pass"] for x in static),"rows":static,
            "dynamicChecks":len(dynamic),"dynamicPass":sum(x["pass"] for x in dynamic),
            "dynamicFailures":[x for x in dynamic if not x["pass"]],
            "scope":"geometry raycast; inspect decoded animation for text/art quality"}
    print("ANCHOR_AUDIT "+json.dumps(report))
    return 0 if report["pass"]==report["checks"] and report["dynamicChecks"]>0 and report["dynamicPass"]==report["dynamicChecks"] else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []))
