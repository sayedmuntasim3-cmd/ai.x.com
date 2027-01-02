"""Standalone documentary-style schematic of a suspended walkway connection.
No event footage, no occupants shown in the failure or its path.
"""
import argparse,json,math,sys,time
from pathlib import Path
import numpy as np
import bpy
from mathutils import Vector
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/"three-d"));sys.path.insert(0,str(HERE))
from build_scene import reset_scene,material,mesh_object,assign,box_mesh,cylinder_mesh
from camera_path import camera_at
from failure_place import daylight,noise_material
from walkway_geometry import (SPAN,WIDTH,BHEIGHT,ROD_RADIUS,OFFSET,Z2,Z3,Z4,ROOF,ROD_Y,
                             state,ease,solid,cylinder,bar,washer_nut,box_beam,connection)
from hanging_walkway_spec import validate

# Room spans and connection proportions are documented; cameras, decor,
# unrecorded floor levels and deformation timing are schematic.
SHOTS=(
 ((15.5,-16.2,6.7),(0,2.6,6.8),19,(12.6,-14.7,6.1),(0,2.1,6.9),20),
 ((4.5,-5.5,9.0),(0,-.9,10.6),33,(2.4,-3.5,10.1),(0,-1.3,10.85),39),
 ((.58,-1.78,10.99),(0,-1.365,10.94),30,(.52,-1.75,10.99),(0,-1.365,10.94),30),
 ((.54,-1.78,10.83),(0,-1.36,10.91),32,(.50,-1.74,10.86),(0,-1.36,10.90),32),
 ((.60,-1.82,10.99),(0,-1.36,10.89),30,(.62,-1.85,10.77),(0,-1.36,10.76),30),
 ((15.5,-18.1,9.4),(0,1.0,6.1),22,(12.9,-16.7,7.0),(0,1.0,4.2),22),
)

class Boxes:
    def __init__(self):self.v=[];self.f=[]
    def add(self,loc,size):
        v,f=box_mesh(size);n=len(self.v)
        self.v.extend(tuple(a+b for a,b in zip(p,loc)) for p in v)
        self.f.extend(tuple(n+i for i in q) for q in f)
    def object(self,name,mat):
        return assign(mesh_object(name,self.v,self.f),mat) if self.v else None

def area(name,loc,target,energy,size,color=(1,.92,.83)):
    d=bpy.data.lights.new(name,"AREA");d.energy=energy;d.shape="DISK";d.size=size;d.color=color
    ob=bpy.data.objects.new(name,d);bpy.context.scene.collection.objects.link(ob)
    ob.location=loc;ob.rotation_euler=(Vector(target)-ob.location).to_track_quat("-Z","Y").to_euler()
    return ob


def atrium(m):
    # Public hotel-like room. Tall glazing, limestone piers, warm balconies,
    # floor tile joints, roof purlins and skylight mullions. No logos or copied
    # period interior; geometry is an original schematic setting.
    stone,cream,rail,floor,dark,glass,wood,leaf=m
    groups={k:Boxes() for k in ("stone","cream","rail","floor","dark","glass","wood")}
    def a(k,loc,size):groups[k].add(loc,size)
    a("floor",(0,0,-.14),(39,45,.28))
    # Fine joints give depth and real human-scale rhythm.
    for x in np.arange(-19,19.1,1.4):a("dark",(float(x),0,.002),(.018,44,.006))
    for y in np.arange(-22,22.1,1.4):a("dark",(0,float(y),.003),(38,.018,.006))
    for y in (-22.05,22.05):
        a("cream",(0,y,7.6),(39,.35,15.2))
        for x in np.linspace(-18,18,10):
            a("stone",(float(x),y-math.copysign(.55,y),7.55),(.65,.9,15.1))
            for z in (2.0,5.2,8.4,11.6):
                a("wood",(float(x)+1.75,y-math.copysign(.24,y),z),(1.5,.14,2.15))
        for z in (Z2,Z3,Z4,14.45):
            a("stone",(0,y-math.copysign(2.3,y),z+.21),(38.6,4.2,.38))
            a("cream",(0,y-math.copysign(4.35,y),z+.07),(38.6,.20,.44))
            # Side balcony handrails.
            a("rail",(0,y-math.copysign(4.42,y),z+1.15),(38.6,.065,.07))
            a("glass",(0,y-math.copysign(4.42,y),z+.70),(38.6,.035,.72))
            for x in np.arange(-18,18.1,2.0):a("rail",(float(x),y-math.copysign(4.42,y),z+.73),(.052,.052,.86))
        # Wall strips and warm sconces.
        a("wood",(0,y-math.copysign(.17,y),.38),(38.6,.08,.70))
    for x in (-19.1,19.1):
        # Lower entrance, high glazing ending under broad skylight.
        a("stone",(x,0,.7),(.45,44,1.4))
        for y in np.arange(-21,21.1,2.6):
            a("rail",(x,float(y),8),(.16,.13,14))
            a("glass",(x,float(y)+1.3,8),(.035,2.45,12.5))
        for z in (3.4,7.0,10.6,14.6):a("rail",(x,0,z),(.15,44,.16))
    # Open skylight is implied by the steel grid and pale sky; no huge opaque roof.
    for x in np.arange(-18,18.1,4.5):
        a("rail",(float(x),0,ROOF),(.19,44,.28))
        a("cream",(float(x),0,ROOF+.27),(.06,44,.06))
    for y in np.arange(-20,20.1,4.4):
        a("rail",(0,float(y),ROOF-.16),(38,.15,.20))
    # Floor seating along safe lobby sides. Never under the deck.
    for x in (-12,-5,5,12):
        for y in (-14,-9.5,14):
            a("wood",(x,y,.45),(2.0,.68,.30))
            a("stone",(x-.74,y,.23),(.13,.58,.43));a("stone",(x+.74,y,.23),(.13,.58,.43))
    # Large planters, low evergreen clusters.
    obs=[]
    g=np.random.default_rng(174)
    for x,y in [(-14,-15),(14,-15),(-14,15),(14,15),(-5,16),(5,-16)]:
        obs.append(cylinder("stone planter",(x,y,.43),.65,.86,stone,24))
        for j in range(9):
            angle=g.uniform(0,2*math.pi);r=g.uniform(.12,.55);z=g.uniform(.94,1.58)
            ob=cylinder("plant stem",(x+r*math.cos(angle),y+r*math.sin(angle),z-.25),.023,.65,wood,8);obs.append(ob)
            # Rounded, tapering foliage at a natural hotel scale.
            bpy.ops.mesh.primitive_uv_sphere_add(segments=8,ring_count=5,radius=1,location=(x+r*math.cos(angle),y+r*math.sin(angle),z))
            o=bpy.context.object;o.name="plant leaves";o.scale=(.25,.21,.42);assign(o,leaf)
            for p in o.data.polygons:p.use_smooth=True
            obs.append(o)
    for k,mat in zip(("stone","cream","rail","floor","dark","glass","wood"),m[:7]):
        ob=groups[k].object("atrium "+k,mat)
        if ob:obs.append(ob)
    return obs


def glass_material():
    # Lightly tinted transparent panels with understated reflection.
    m=material("pale architectural glazing","#89B4BE",rough=.17)
    b=m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Alpha"].default_value=.20;b.inputs["Transmission Weight"].default_value=.25
    return m


def figure(x,y,z,height,shirt,pants,skin,hair):
    """Small, faceless human scale cues on safe side balconies only."""
    h=height;obs=[]
    for side in (-1,1):
        xx=x+side*.105
        obs.append(bar("scale person trouser leg",(xx,y,z+.12),(xx,y,z+h*.49),.074,pants,12))
        obs.append(solid("shoe",(xx,y-.035,z+.07),(.155,.23,.135),pants))
        obs.append(bar("scale person sleeve",(x+side*.16,y,z+h*.76),(x+side*.24,y+.02,z+h*.51),.055,shirt,12))
    # torso, neck and rounded head in natural dimensions rather than stick symbols.
    obs.append(cylinder("scale figure torso",(x,y,z+h*.62),.155,h*.28,shirt,16))
    obs.append(cylinder("scale figure neck",(x,y,z+h*.825),.045,.10,skin,12))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=7,radius=1,location=(x,y,z+h*.91))
    o=bpy.context.object;o.name="scale figure head";o.scale=(.092,.083,.128);assign(o,skin)
    for p in o.data.polygons:p.use_smooth=True
    obs.append(o)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10,ring_count=6,radius=1,location=(x,y,z+h*.95))
    o=bpy.context.object;o.name="scale figure hair";o.scale=(.096,.088,.075);assign(o,hair);obs.append(o)
    return obs


def deck(y,z,m,cut=False):
    concrete,steel,rail,glass=m
    obs=[]
    # The removable central slab strip exposes the bearing only in detail
    # shots. Whole atrium shows an intact concrete deck and rails.
    spans=[(-SPAN/2,-.70),(.70,SPAN/2)] if cut else [(-SPAN/2,SPAN/2)]
    for a,b in spans:
        obs.append(solid("concrete walkway deck",((a+b)/2,y,z+.23),(b-a,WIDTH+.25,.25),concrete))
        for yy in (y-.84,y+.84):
            obs.append(solid("longitudinal steel stringer",((a+b)/2,yy,z+.045),(b-a,.12,.21),steel))
    groups={k:Boxes() for k in ("rail","glass")}
    for yy in (y-WIDTH/2-.05,y+WIDTH/2+.05):
        for a,b in spans:
            groups["rail"].add(((a+b)/2,yy,z+1.34),(b-a,.060,.065))
            groups["glass"].add(((a+b)/2,yy,z+.86),(b-a,.034,.80))
        for x in np.arange(-SPAN/2+.3,SPAN/2,.95):
            if cut and abs(x)<.8:continue
            groups["rail"].add((float(x),yy,z+.85),(.045,.045,.97))
    obs.extend([groups["rail"].object("walkway rail",rail),groups["glass"].object("walkway glass",glass)])
    return [o for o in obs if o]


def shift_group(obs,dz):
    for o in obs:o.location.z+=dz


def cheap_beam(x,y,z,steel):
    # Away from the forensic close-up the hollow box is still two webs and
    # paired flanges, not a substitute rectangular solid.
    out=[]
    for sign in (-1,1):
        out.append(solid("channel web",(x+sign*.097,y,z),(.012,3.12,BHEIGHT),steel))
        for zz in (z-BHEIGHT/2,z+BHEIGHT/2):
            out.append(solid("channel flange",(x+sign*.052,y,zz),(.102,3.12,.011),steel))
    return out


def wider_rods(x,y,t,steel,nut,third=False):
    s=state(t);obs=[]
    if third:
        for side in (-1,1):
            yy=y+side*ROD_Y
            obs.append(bar("independent third walkway hanger",(x,yy,Z3-.14),(x,yy,ROOF),ROD_RADIUS,steel))
            obs.extend(washer_nut(x,yy,Z3-BHEIGHT/2,steel,nut))
        return obs
    for sign in (-1,1):
        a=y+sign*ROD_Y;b=a-sign*OFFSET
        obs.append(bar("fixed upper roof rod",(x,a,Z4-BHEIGHT/2-.077),(x,a,ROOF),ROD_RADIUS,steel))
        obs.extend(washer_nut(x,a,Z4-BHEIGHT/2,steel,nut))
        upper=Z4-s["upper_drop"];lower=Z2-s["lower_drop"]
        if t<29.3:
            # Slack lower hangers bow as the supported upper deck descends.
            p=(x,b,upper+BHEIGHT/2);q=(x,b,lower-BHEIGHT/2)
            mid=(x+.55*ease(27.5,29.3,t),b,(p[2]+q[2])/2)
            obs.extend((bar("lower hanger upper segment",p,mid,ROD_RADIUS,steel),bar("lower hanger lower segment",mid,q,ROD_RADIUS,steel)))
        else:
            # Once decks contact, no shrinking elastic rod hangs in the air.
            p=(x,b,lower+.18);q=(x+.95,b+sign*.35,lower+.16)
            obs.append(bar("displaced lower hanger",p,q,ROD_RADIUS,steel))
    return obs


def dusty_material():
    m=bpy.data.materials.new("soft concrete dust");m.use_nodes=True;n=m.node_tree.nodes;l=m.node_tree.links;n.clear()
    out=n.new("ShaderNodeOutputMaterial");v=n.new("ShaderNodeVolumePrincipled");v.inputs["Color"].default_value=(.61,.55,.44,1);v.inputs["Anisotropy"].default_value=.28
    tex=n.new("ShaderNodeTexCoord");dist=n.new("ShaderNodeVectorMath");dist.operation="DISTANCE";l.new(tex.outputs["Generated"],dist.inputs[0]);dist.inputs[1].default_value=(.5,.5,.5)
    rng=n.new("ShaderNodeMapRange");rng.clamp=True;rng.inputs["From Min"].default_value=.1;rng.inputs["From Max"].default_value=.5;rng.inputs["To Min"].default_value=.40;rng.inputs["To Max"].default_value=0
    l.new(dist.outputs["Value"],rng.inputs["Value"]);l.new(rng.outputs[0],v.inputs["Density"]);l.new(v.outputs[0],out.inputs["Volume"])
    return m


def dust(t,mat):
    if t<30.6:return []
    obs=[];a=ease(30.6,32.6,t)
    for x in (-10,0,10):
        o=solid("soft impact dust",(x,0,.7+.35*a),(6+8*a,4.5+5*a,1.4+1.8*a),mat)
        obs.append(o)
    return obs


def remove(obs):
    for o in obs:
        d=o.data;bpy.data.objects.remove(o,do_unlink=True)
        if d and d.users==0 and isinstance(d,bpy.types.Mesh):bpy.data.meshes.remove(d)


def main():
    p=argparse.ArgumentParser();p.add_argument("--spec",required=True);p.add_argument("--out",required=True)
    p.add_argument("--size",default="480x270");p.add_argument("--fps",type=int,default=8);p.add_argument("--samples",type=int,default=4)
    p.add_argument("--threads",type=int,default=8);p.add_argument("--frames");p.add_argument("--stills",action="store_true");p.add_argument("--still-shot",type=int,choices=range(1,7),action="append")
    o=p.parse_args(sys.argv[sys.argv.index("--")+1:]);spec=json.loads(Path(o.spec).read_text());validate(spec)
    w,h=map(int,o.size.split("x"));out=Path(o.out);out.mkdir(parents=True,exist_ok=True)
    sc=reset_scene(dict(samples=o.samples,width=w,height=h,fps=o.fps))
    sc.view_settings.view_transform="AgX";sc.view_settings.look="AgX - Medium High Contrast";sc.view_settings.exposure=.12
    sc.cycles.max_bounces=3;sc.render.threads_mode="FIXED";sc.render.threads=max(1,o.threads);sc.render.image_settings.file_format="JPEG";sc.render.image_settings.quality=92
    daylight()
    area("large overhead architectural fill",(0,0,14.8),(0,0,3),1800,12)
    area("warm interior bounce",(-15,-10,7),(0,0,7),1000,8,(1,.84,.67))
    area("window fill",(15,9,11),(0,0,7),1300,9,(.83,.91,1))
    stone=noise_material("warm limestone",["#A8957B","#D1C0A5","#E6DCC8"],1.8,.74,.025)
    cream=material("cafe plaster","#D2C5AA",rough=.78);rail=material("dark bronze rail","#514B43",metallic=.65,rough=.37)
    floor=noise_material("polished pale floor tiles",["#A8A39D","#C9C3B7","#DFD9CD"],1.3,.32,.013)
    dark=material("recessed stone grout","#81786D",rough=.8);glass=glass_material()
    wood=noise_material("warm wall panels",["#674A34","#947355","#B69B7B"],3.0,.54,.02)
    leaf=material("plant foliage","#526A3E",rough=.74)
    steel=noise_material("exposed rolled steel",["#525E67","#707B85","#929BA2"],12,.31,.005)
    steel.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value=.72
    nut=material("machined steel hex nut","#BBC1C4",metallic=.82,rough=.22)
    weld=material("dark steel seam and thread","#3C4246",metallic=.50,rough=.47)
    concrete=noise_material("walkway concrete",["#8D8E86","#B9B9B0","#CFCDC4"],2.7,.88,.018)
    dustmat=dusty_material();m=(concrete,steel,rail,glass)
    atrium((stone,cream,rail,floor,dark,glass,wood,leaf))
    # Additional close-up fill is intentionally architectural, not a black void.
    detail_light=area("connection bounce",(1.0,-2.4,11.25),(0,-1.35,10.85),55,1.2,(1,.93,.84))
    people=[]
    skin=material("scale skin","#BC967A",rough=.62);hair=material("scale hair","#484036",rough=.83)
    for i,(x,y,z) in enumerate([(-13,-7.5,0),(-6,-6.5,0),(5,-7.9,0),(9,-7.0,0),(-3,17.5,Z2+.4),(9,17.5,Z4+.4)]):
        shirt=material("scale jacket "+str(i),["#42566B","#7D6553","#69735E","#A59B86","#4F6364","#85736C"][i],rough=.83)
        pants=material("scale trousers "+str(i),["#484B50","#6C675F","#51575B"][i%3],rough=.88)
        people.extend(figure(x,y,z,1.64+.048*(i%4),shirt,pants,skin,hair))
    third=deck(8.2,Z3,m)
    for x in (-11,0,11):cheap_beam(x,8.2,Z3,steel);wider_rods(x,8.2,0,steel,nut,True)
    # Static whole deck groups can be reused. Detailed central slab is removed
    # in the forensic insert; all other room/deck objects retain context.
    wide_upper=deck(0,Z4,m);wide_lower=deck(0,Z2,m)
    cut_upper=deck(0,Z4,m,True);cut_lower=deck(0,Z2,m,True)
    sc.camera=None;bpy.ops.object.camera_add();cam=bpy.context.object;sc.camera=cam;cam.data.clip_start=.025;cam.data.clip_end=100
    if o.stills:
        frames=[int(t*o.fps) for t in (2.75,8.25,13.75,20.25,26.5,31.75)]
        if o.still_shot:frames=[frames[i-1] for i in sorted(set(o.still_shot))]
    else:
        a,b=map(int,o.frames.split(":")) if o.frames else (0,33*o.fps);frames=range(a,b)
    start=time.monotonic();prev=(0.,0.)
    for f in frames:
        t=f/o.fps;shot=min(5,int(t/5.5));s=state(t);detail=shot in (1,2,3,4)
        for ob in people:ob.hide_render=(shot!=0) # no persons during failure
        detail_light.hide_render=not detail
        for ob in wide_upper+wide_lower:ob.hide_render=detail
        for ob in cut_upper+cut_lower:ob.hide_render=not detail
        # Apply the absolute descent; no accumulation/reset drift.
        for obs,delta in ((wide_upper+cut_upper,prev[0]-s["upper_drop"]),(wide_lower+cut_lower,prev[1]-s["lower_drop"])):
            shift_group(obs,delta)
        if shot==5:
            crush=ease(29.3,31.4,t)
            for group,z,drop in ((wide_upper,Z4,s["upper_drop"]),(wide_lower,Z2,s["lower_drop"])):
                for ob in group:
                    if ob.name.startswith(("walkway rail","walkway glass")):
                        factor=1-.78*crush
                        ob.scale.z=factor
                        ob.location.z=(z+.35)*(1-factor)-drop
        prev=(s["upper_drop"],s["lower_drop"])
        dynamic=[]
        for x in (-11,0,11):
            if detail and x==0:
                dynamic.extend(connection(x,0,Z4,t,steel,nut,weld,True,section=shot>=2))
            else:
                dynamic.extend(cheap_beam(x,0,Z4-s["upper_drop"],steel));dynamic.extend(wider_rods(x,0,t,steel,nut))
            dynamic.extend(cheap_beam(x,0,Z2-s["lower_drop"],steel))
        if shot==5:
            dynamic.extend(dust(t,dustmat))
            # Small schematic concrete spalls settle at the edges after impact.
            # Nothing is ejected toward the viewer or toward any occupants.
            if t>30.6:
                rng=np.random.default_rng(311)
                a=ease(30.6,31.5,t)
                for i in range(30):
                    x=float(rng.uniform(-17,17)); y=float(rng.choice((-1,1))*(1.35+rng.uniform(.04,.72)*a))
                    dx,dy,dz=rng.uniform(.10,.36,3)
                    v,faces=box_mesh((dx,dy,dz*.65))
                    v=[(px+float(rng.uniform(-.035,.035)),py+float(rng.uniform(-.035,.035)),pz+float(rng.uniform(-.025,.025))) for px,py,pz in v]
                    ob=assign(mesh_object("schematic concrete edge spall",v,faces),concrete)
                    ob.location=(x,y,dz*.33+.03);ob.rotation_euler=(0,.25,float(rng.uniform(0,math.pi)))
                    dynamic.append(ob)
        a,b,l,c,d,m2=SHOTS[shot];k=camera_at([(0,*a,*b,l),(5.5,*c,*d,m2)],t-shot*5.5)
        cam.location=k[:3];cam.rotation_euler=(Vector(k[3:6])-cam.location).to_track_quat("-Z","Y").to_euler();cam.data.lens=k[6]
        sc.render.filepath=str(out/(f"{shot+1:02d}-{spec['shots'][shot]['id']}.jpg" if o.stills else f"{f:05d}.jpg"))
        bpy.ops.render.render(write_still=True);remove(dynamic)
        print("FAILURE_FRAME",f,round(time.monotonic()-start,2),flush=True)
    print("FAILURE_RECEIPT",json.dumps({"frames":len(frames),"renderSeconds":round(time.monotonic()-start,2),"size":[w,h],"fps":o.fps,"schematic":True}),flush=True)

if __name__=="__main__":main()
