"""Audit the actual connected schematic tower mesh and camera, not engineering compliance."""
import argparse, json, sys
from pathlib import Path
import bpy, bmesh
from bpy_extras.object_utils import world_to_camera_view
sys.path.insert(0,str(Path(__file__).resolve().parent))
import build_scene as builder

def main(argv):
    p=argparse.ArgumentParser()
    p.add_argument("--spec",required=True)
    p.add_argument("--seconds",type=float,required=True)
    p.add_argument("--fps",type=int,required=True)
    a=p.parse_args(argv)
    s=json.loads(Path(a.spec).read_text())
    builder.OUTLINES=False
    builder.reset_scene({"samples":1,"width":1280,"height":720,"fps":a.fps})
    camera,frames=builder.build_camera(s,a.seconds,a.fps)
    part=next(q for q in s["parts"] if q.get("threeWing"))
    ob=builder.build_part(part,s["palette"])
    bm=bmesh.new(); bm.from_mesh(ob.data)
    bm.verts.ensure_lookup_table()
    seen=set(); pending=[bm.verts[0]]
    while pending:
        v=pending.pop()
        if v.index in seen: continue
        seen.add(v.index)
        pending.extend(e.other_vert(v) for e in v.link_edges)
    edges=[e for e in bm.edges if not e.is_manifold]
    coords=[v.co.copy() for v in ob.data.vertices]
    base=[v for v in coords if abs(v.z)<1e-5]
    top=[v for v in coords if abs(v.z-part["height"])<1e-5]
    ratio=max(v.xy.length for v in top)/max(v.xy.length for v in base)
    core=[f for f in ob.data.polygons if f.material_index==1]
    wing=[f for f in ob.data.polygons if f.material_index==2]
    scene=bpy.context.scene
    margins=[]
    for f in range(1,frames+1):
        scene.frame_set(f); bpy.context.view_layer.update()
        points=[world_to_camera_view(scene,camera,ob.matrix_world@v) for v in coords]
        margins.append(min(min(v.x,v.y,1-v.x,1-v.y) for v in points))
    report={"frames":frames,"vertices":len(coords),"connectedVertices":len(seen),"nonManifoldEdges":len(edges),"baseVertices":len(base),"topVertices":len(top),"coreFaces":len(core),"wingTopFaces":len(wing),"topBaseRadiusRatio":ratio,"minImageMargin":min(margins),"volume":bm.calc_volume(signed=False)}
    report["passed"]=len(coords)==len(seen)==18 and len(edges)==0 and len(base)==len(top)==9 and len(core)==1 and len(wing)==3 and abs(ratio-part["crest"])<1e-5 and min(margins)>0.04 and report["volume"]>0
    bm.free()
    print("THREE_WING_AUDIT "+json.dumps(report))
    return 0 if report["passed"] else 1

if __name__=="__main__":
    sys.exit(main(sys.argv[sys.argv.index("--")+1:]))
