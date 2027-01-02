"""Cinema sequence using the established Blender mesh/camera path.

blender -b --factory-startup --python render/cinema/earth_dam_failure.py -- \
  --spec render/cinema/failures/earth-dam.json --out /tmp/earth-dam --fps 12 --size 640x360
"""
import argparse, json, sys, time
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/'three-d'))
sys.path.insert(0, str(HERE))
from build_scene import reset_scene, material, mesh_object, assign
from camera_path import camera_at
from earth_dam_geometry import embankment, profile, section, smooth, surface_mesh


SHOTS = (
    ((-42,-63,39),(-4,0,2),33,(-37,-55,34),(-4,0,2),33),
    ((-11,-47,19),(-5,1,2.6),37,(-8,-42,15),(-3,0,2.7),37),
    ((9,-22,7),(6,0,1.8),47,(7,-20,6),(4,0,1.9),45),
    ((2,-38,15),(-5,1,2.8),37,(-3,-34,13),(-4,0,2.7),38),
    ((22,-47,30),(0,0,3),35,(18,-41,25),(0,0,2.8),36),
    ((29,-52,35),(2,0,2),32,(35,-60,41),(3,0,2),32),
)


from earth_dam_spec import validate

def textured(name, hexcol, light, scale, rough, bump):
    m=material(name,hexcol,rough=rough)
    n=m.node_tree.nodes; l=m.node_tree.links; bs=n.get("Principled BSDF")
    tex=n.new("ShaderNodeTexNoise"); tex.inputs["Scale"].default_value=scale; tex.inputs["Detail"].default_value=4
    ramp=n.new("ShaderNodeValToRGB")
    from build_scene import srgb
    ramp.color_ramp.elements[0].position=.18; ramp.color_ramp.elements[0].color=(*srgb(hexcol),1)
    ramp.color_ramp.elements[1].position=.83; ramp.color_ramp.elements[1].color=(*srgb(light),1)
    co=n.new("ShaderNodeTexCoord"); l.new(co.outputs["Object"],tex.inputs["Vector"])
    l.new(tex.outputs["Fac"],ramp.inputs[0]); l.new(ramp.outputs[0],bs.inputs["Base Color"])
    b=n.new("ShaderNodeBump"); b.inputs["Strength"].default_value=.25; b.inputs["Distance"].default_value=bump
    l.new(tex.outputs["Fac"],b.inputs["Height"]); l.new(b.outputs[0],bs.inputs["Normal"])
    return m


def box(name,loc,scale,mat):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc)
    o=bpy.context.object; o.name=name; o.scale=scale; assign(o,mat); return o


def stick(name,a,b,r,mat):
    bpy.ops.mesh.primitive_cylinder_add(vertices=10,radius=r,depth=(Vector(b)-Vector(a)).length,location=(Vector(a)+Vector(b))/2)
    o=bpy.context.object; o.name=name; o.rotation_euler=(Vector(b)-Vector(a)).to_track_quat("Z","Y").to_euler()
    assign(o,mat); return o


def human(mat):
    # Neutral scale figure only; no injury or historical person.
    x,y,z=0.,-10.,8.
    for dx in [-.13,.13]:
        stick("scale figure leg",(x+dx,y,z),(x+dx*.8,y,z+.79),.075,mat)
    stick("scale figure torso",(x,y,z+.76),(x,y,z+1.32),.17,mat)
    for dx in [-1,1]:
        stick("scale figure arm",(x+dx*.15,y,z+1.25),(x+dx*.27,y,z+.82),.05,mat)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=8,radius=.14,location=(x,y,z+1.49))
    assign(bpy.context.object,mat)


def lighting():
    world=bpy.data.worlds.new("soft neutral studio"); world.use_nodes=True
    world.node_tree.nodes.get("Background").inputs[0].default_value=(.035,.055,.075,1)
    world.node_tree.nodes.get("Background").inputs[1].default_value=.65
    bpy.context.scene.world=world
    for name,loc,power,size,color in [
        ("large warm key",(-20,-28,35),29000,30,(1,.85,.67)),
        ("cold soft fill",(20,-12,18),11000,25,(.69,.84,1)),
        ("rim",(-8,25,25),22000,24,(.76,.87,1))]:
        d=bpy.data.lights.new(name,"AREA"); d.energy=power; d.size=size; d.color=color
        o=bpy.data.objects.new(name,d); bpy.context.scene.collection.objects.link(o)
        o.location=loc; o.rotation_euler=(Vector((0,0,0))-o.location).to_track_quat("-Z","Y").to_euler()


def water_sheet(t,cut,water,mud,foam,rock):
    objs=[]
    xs=np.linspace(-37,-3,100)
    ys=np.linspace(0 if cut else -19,19,65)
    # Reservoir water terminates against the upstream face; it retreats as the gap grows.
    level=6.35-2.15*smooth(23,33,t)
    shore=-20+level/.46
    xs=np.linspace(-37,shore,84)
    X,Y=np.meshgrid(xs,ys)
    zz=level+.045*np.sin(X*2.4+Y*.7-t*3)+.023*np.sin(Y*3.7+X*.5+t*2)
    objs.append(surface_mesh("reservoir",xs,ys,zz,water))
    # Closed cut face: water occupies only the volume upstream of the sloping earth.
    for y,j in ((ys[0],0),(ys[-1],-1)):
        verts=[(float(x),float(y)-.005 if j==0 else float(y)+.005,float(z)) for x,z in zip(xs,zz[j])]
        verts += [(-20.,float(y),0.),(-37.,float(y),0.)]
        objs.append(assign(mesh_object("reservoir section",verts,[tuple(range(len(verts)))]),water))
    if cut:
        xx=np.linspace(max(-20,14-32*smooth(7,22,t)),22,100)
        if t>7:
            _,lo,hi,live=section(t,0,xx)
            # Water sits in the lower part of the visible cavity; beyond the toe it runs on the ground.
            hh=np.where(xx<=14,lo+.16*np.maximum(live,.1),.12)
            verts=[(float(x),float(y),float(z)) for x,z in zip(xx,hh) for y in (-.02,.65)]
            fs=[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(xx)-1)]
            objs.append(assign(mesh_object("sediment laden seepage",verts,fs),mud))
            # A small number of visible grains, drawn at the exposed cut rather than
            # decorative arrows. They travel toward the outlet only after soil is lost.
            if t>10:
                for k in range(14):
                    x=xx[0]+(xx[-1]-xx[0])*((t*.19+k/14)%1)
                    z=float(np.interp(x,xx,hh))+.04
                    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.065+.027*(k%3),location=(x,-.04,z))
                    ob=bpy.context.object; ob.name="entrained soil"; assign(ob,rock); objs.append(ob)

    elif t>=24:
        amount=smooth(23,27,t)
        # Widening channel across the actual lowering of the breach; a water surface
        # with flow-aligned waves, widening downstream rather than floating particles.
        xs=np.linspace(shore,32,115)
        u=np.linspace(-1,1,35)
        w=(.7+5.8*smooth(21,32,t))*(.59+.47*np.clip((xs+4)/32,0,1))
        w*=1+.09*np.sin(.83*xs)+.05*np.sin(2.1*xs+.5*t)
        X=np.broadcast_to(xs,(len(u),len(xs))); Y=u[:,None]*w[None,:]-.4+.15*np.sin(xs*.5)
        # The actual notch depth varies along the curved channel.
        bed=np.stack([np.array([section(t,y,x)[0] for x,y in zip(xs,row)]) for row in Y])
        # Smooth, descending hydraulic envelope, clipped by the embankment bed.
        head=level*np.clip((17-X)/(17-shore),0,1)
        surface=np.maximum(bed+.06,head*(.18+.82*amount)+.18)
        surface+=amount*(.14*np.sin(X*3.2-t*12+Y*.8)+.08*np.sin(X*7.7-t*15-Y*1.4)+.05*np.sin(X*13.7-t*21+Y*3.2))*np.maximum(0,1-u[:,None]**2)
        # A thick water body, not a strip levitating above the terrain.
        surface=np.maximum(bed+.10,surface)
        v=[(float(x),float(y),float(z)) for x,y,z in zip(X.flat,Y.flat,surface.flat)]
        n=len(xs); faces=[(j*n+i,j*n+i+1,(j+1)*n+i+1,(j+1)*n+i) for j in range(len(u)-1) for i in range(n-1)]
        objs.append(assign(mesh_object("muddy discharge",v,faces),mud))
        for j in (0,len(u)-1):
            side=[(float(x),float(y),float(z)) for x,y,z in zip(X[j],Y[j],surface[j])]
            side += [(float(x),float(y),float(z)) for x,y,z in zip(X[j,::-1],Y[j,::-1],bed[j,::-1])]
            objs.append(assign(mesh_object("water volume bank",side,[tuple(range(len(side)))]),mud))
        # Close downstream edge too; the thick muddy section has a visible face.
        end=[(float(x),float(y),float(z)) for x,y,z in zip(X[:,-1],Y[:,-1],surface[:,-1])]
        end += [(float(x),float(y),float(z)) for x,y,z in zip(X[::-1,-1],Y[::-1,-1],bed[::-1,-1])]
        objs.append(assign(mesh_object("water volume front",end,[tuple(range(len(end)))]),mud))
        # Thin whitening streaks ride the same channel surface; no spray hanging in air.
        for j in (5,8,11,15,18,21,24,28):
            for k in range(4):
                i=int((t*(14+j*.21)+k*27+j*3)%(n-12))
                pts=[(float(X[j,q]),float(Y[j,q]),float(surface[j,q]+.04)) for q in range(i,i+8)]
                cu=bpy.data.curves.new("surface foam","CURVE"); cu.dimensions="3D"; cu.bevel_depth=(.022+.01*(k%3))*amount; cu.bevel_resolution=0
                spl=cu.splines.new("POLY"); spl.points.add(len(pts)-1)
                for p,co in zip(spl.points,pts): p.co=(*co,1)
                ob=bpy.data.objects.new("surface foam",cu); bpy.context.scene.collection.objects.link(ob); assign(ob,foam); objs.append(ob)
    return objs


def scene_at(t, mats):
    shot=min(5,int(t/5.5)); cut=shot in (1,2,3)
    soil,face,rock,water,mud,foam,figure=mats
    objs=embankment(t,cut,soil,face,rock)+water_sheet(t,cut,water,mud,foam,rock)
    # The static foundation is a section block, with no implied bedrock strata.
    objs.append(box("foundation section",(-2,9.5 if cut else 0,-.65),(71,19 if cut else 38,1.3),rock))
    if shot==0:
        before=set(bpy.data.objects); human(figure); objs.extend(set(bpy.data.objects)-before)
    # Short-lived falling clods, accelerated downward and resting on the slope.
    if shot>=4 and t>21:
        rng=np.random.default_rng(29)
        for i in range(32):
            birth=21+rng.uniform(0,4); x=rng.uniform(-3,5); y=rng.uniform(-5,5); sz=rng.uniform(.13,.57)
            age=t-birth
            if age<0 or age>2.5: continue
            x+=age*rng.uniform(.7,2); y+=age*rng.uniform(-.8,.8)
            z=max(float(section(t,y,x)[0])+sz,7.9-2.0*age**2)
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=sz,location=(x,y,z))
            ob=bpy.context.object; ob.name="eroded earth clod"; ob.scale=(1,.75,.6); ob.rotation_euler=(age,age*.6,i)
            assign(ob,soil); objs.append(ob)
    return shot,objs


def main():
    p=argparse.ArgumentParser()
    p.add_argument("--spec",required=True); p.add_argument("--out",required=True)
    p.add_argument("--size",default="640x360"); p.add_argument("--fps",type=int,default=12)
    p.add_argument("--samples",type=int,default=4); p.add_argument("--stills",action="store_true")
    p.add_argument("--frames",help="half-open frame range, e.g. 0:12")
    p.add_argument("--still-shot",type=int,choices=range(1,7))
    o=p.parse_args(sys.argv[sys.argv.index("--")+1:])
    spec=json.loads(Path(o.spec).read_text()); validate(spec)
    width,height=map(int,o.size.split("x")); out=Path(o.out); out.mkdir(parents=True,exist_ok=True)
    sc=reset_scene(dict(samples=o.samples,width=width,height=height,fps=o.fps))
    sc.view_settings.view_transform="AgX"; sc.cycles.max_bounces=2
    sc.render.threads_mode="FIXED"; sc.render.threads=8
    sc.render.image_settings.file_format="JPEG"; sc.render.image_settings.quality=88
    lighting()
    mats=(textured("dry compacted earth","#4B3E2F","#827450",2.3,.89,.12),
          textured("exposed earth","#513526","#9A6842",4.3,.9,.08),
          textured("foundation","#353B3D","#77766C",2.9,.86,.12),
          textured("reservoir","#10343D","#356A78",1.3,.46,.035),
          textured("muddy water","#563719","#9E7241",3.2,.46,.045),
          material("foam","#DBD9BB",rough=.62),
          material("scale figure","#ECE0C7",rough=.8))
    bpy.ops.object.camera_add(); cam=bpy.context.object; sc.camera=cam
    if o.stills:
        frames=[int(x*o.fps) for x in (2.75,8.25,13.75,19.25,24.75,30.25)]
        if o.still_shot: frames=[frames[o.still_shot-1]]
    else:
        a,b=map(int,o.frames.split(":")) if o.frames else (0,33*o.fps)
        frames=range(a,b)
    start=time.monotonic()
    for index,f in enumerate(frames):
        t=f/o.fps; shot,obs=scene_at(t,mats)
        a,b,l,c,d,m=SHOTS[shot]; key=camera_at([(0,*a,*b,l),(5.5,*c,*d,m)],t-shot*5.5)
        cam.location=key[:3]; cam.rotation_euler=(Vector(key[3:6])-cam.location).to_track_quat("-Z","Y").to_euler()
        cam.data.lens=key[6]; cam.data.clip_end=200
        sc.render.filepath=str(out/(f"{shot+1:02d}-{spec['shots'][shot]['id']}.jpg" if o.stills else f"{f:05d}.jpg"))
        bpy.ops.render.render(write_still=True)
        for ob in obs:
            data=ob.data; bpy.data.objects.remove(ob,do_unlink=True)
            if data.users==0:
                if isinstance(data,bpy.types.Mesh): bpy.data.meshes.remove(data)
                elif isinstance(data,bpy.types.Curve): bpy.data.curves.remove(data)
        print("FAILURE_FRAME",f,round(time.monotonic()-start,2),flush=True)
    print("FAILURE_RECEIPT",json.dumps({"frames":len(frames),"renderSeconds":round(time.monotonic()-start,2),"size":[width,height],"fps":o.fps,"schematic":True}),flush=True)


if __name__=="__main__": main()
