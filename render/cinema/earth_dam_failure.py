"""Standalone Cinema internal-erosion sequence in a normalized illustrative valley."""
import argparse, json, sys, time, math
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'three-d')); sys.path.insert(0,str(HERE))
from build_scene import reset_scene, material, mesh_object, assign, srgb
from camera_path import camera_at
from earth_dam_geometry import embankment, section, smooth, breach_center, breach_width
from failure_place import (smoothstep,river_center,valley_height,noise_material,daylight,
                           grid,landscape,trees,outcrops,multi_facets,splash,water_material)
from earth_dam_spec import validate

# Whole valley, section, close erosion, enlarged void, low downstream failure,
# and wide downstream consequence. Camera does not fly through earth or water.
SHOTS=(
    ((45,-23,20),(-9,0,8),29,(40,-22,18.5),(-8,0,7.8),29),
    ((8,-40,13),(-5,0,3.7),34,(5,-35,11),(-4,0,3.5),35),
    ((9,-9.5,3.8),(6,0,1.45),42,(6.5,-8.4,3.3),(3.7,0,1.45),42),
    ((-1,-31,11),(-4,0,3),37,(-3,-28,9),(-4,0,2.8),37),
    ((27,-9,11),(0,0,4.8),30,(23,-7,8.7),(0,0,4.2),31),
    ((49,-15,13),(5,0,5),29,(56,-18,17),(10,0,5),29),
)


def box(name,loc,scale,mat):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc)
    o=bpy.context.object; o.name=name; o.scale=scale; assign(o,mat); return o


def truck(y,mats):
    """Illustrative road vehicle, static scale cue; not historical equipment."""
    body,glass,rubber,metal=mats
    z=8.0; obs=[]
    obs.append(box("truck chassis",(0,y,z+.31),(1.03,2.55,.22),metal))
    obs.append(box("truck cab",(0,y-.73,z+.85),(1.01,1.0,.88),body))
    obs.append(box("truck windscreen",(0,y-1.24,z+.98),(.84,.035,.37),glass))
    obs.append(box("truck load bed",(0,y+.59,z+.74),(1.06,1.43,.62),metal))
    obs.append(box("truck cargo rim",(0,y+.59,z+1.06),(1.08,1.44,.08),body))
    for x in (-.51,.51):
        for dy in (-.84,.48,.97):
            bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=.27,depth=.19,location=(x,y+dy,z+.27),rotation=(0,math.pi/2,0))
            o=bpy.context.object; o.name="truck tire"; assign(o,rubber); obs.append(o)
            bpy.ops.mesh.primitive_cylinder_add(vertices=12,radius=.12,depth=.20,location=(x,y+dy,z+.27),rotation=(0,math.pi/2,0))
            o=bpy.context.object; o.name="wheel hub"; assign(o,metal); obs.append(o)
    return obs


def crest_road(t,cut,mat):
    ys=np.linspace(0 if cut else -22,22,180)
    xs=np.linspace(-1.35,1.35,7); X,Y=np.meshgrid(xs,ys)
    z=section(t,Y,X)[0]+.065
    vs=np.stack((X,Y,z),-1).reshape(-1,3).tolist()
    n=len(xs); fs=[]
    for j in range(len(ys)-1):
        if min(z[j].min(),z[j+1].min())<7.73:continue  # road breaks, never bridges a void
        for i in range(n-1): fs.append((j*n+i,j*n+i+1,(j+1)*n+i+1,(j+1)*n+i))
    return assign(mesh_object("crest service road",vs,fs),mat)



def bed(t,x,y):
    v=valley_height(x,y)
    dam=np.where((np.asarray(x)>=-20)&(np.asarray(x)<=16)&(np.abs(y)<=22),section(t,y,x)[0]-.55*np.clip(1-section(t,y,x)[0]/1.1,0,1),v)
    return np.maximum(v,dam)


def stream_center(x):
    x=np.asarray(x)
    return np.where(x<=16,breach_center(x),river_center(x))


def reservoir(t,cut,water):
    level=6.35-1.6*smooth(26,33,t)
    shore=-20+level/.46
    # Lake surface continues into the real valley sides (terrain intersects the
    # plane), with a high-resolution portion near the upstream face.
    xs=np.unique(np.r_[np.linspace(-260,-42,27),np.linspace(-42,shore,78)])
    ys=np.linspace(0 if cut else -75,75,111)
    X,Y=np.meshgrid(xs,ys)
    # Move the reservoir shoreline into the torn opening; the upstream
    # surface joins the fall even after the dam face is gone.
    a=smooth(23,27,t)
    # Extend the free-surface plane across the whole wet opening. The intact
    # banks occlude it naturally; a guessed narrow mask would leave a dark gap.
    extension=max(0.,-3.65-shore)*a
    X=X+extension*smoothstep(shore-10,shore,X)
    # Radial convergence of small surface waves toward the developing breach.
    inflow=smooth(23,27,t)*np.exp(-((X-shore)/12)**2-(Y/8)**2)
    Z=level+.035*np.sin(X*.8+Y*.35-t*2.2)+.025*np.sin(Y*2.4+X*.45+t*1.3)
    Z+=.07*inflow*np.sin(np.hypot(X-shore,Y)*4+t*7)
    objs=[grid("upstream reservoir",X,Y,Z,water,True)]
    if cut:
        # Section of the lake, below the free surface only; exposed alongside earth.
        verts=[(float(x),-.012,float(z)) for x,z in zip(X[0],Z[0])]
        # Water lies against the sloping upstream face; don't hide the
        # section with a rectangular wall of blue.
        verts.append((-20.,-.012,float(valley_height(-20,0))))
        verts.extend((float(x),-.012,float(min(level,valley_height(x,0)))) for x in xs[xs<=-20][::-1])
        objs.append(assign(mesh_object("reservoir cut face",verts,[tuple(range(len(verts)))]),water))
    return level,shore,objs


def tunnel(t,mud,stone):
    if t<=7: return []
    xs=np.linspace(max(-20,14-32*smooth(7,22,t)),22,116)
    _,lo,hi,live=section(t,0,xs)
    z=np.where(xs<=14,np.minimum(hi-.012,lo+.16+.21*live),np.maximum(.04,valley_height(xs,0)+.045))
    # Wet stream, bounded by the irregular tunnel walls. Longitudinal ripples
    # and entrained grains advance downslope/outward rather than pulsing in place.
    w=.48+.22*smooth(10,22,t); Y=np.array([np.full_like(xs,-.04),np.full_like(xs,w)])
    X=np.broadcast_to(xs,Y.shape); Z=np.broadcast_to(z,Y.shape).copy()
    Z[1]+=.025*np.sin(xs*8-t*12)
    ob=grid("muddy seepage in cavity",X,Y,Z,mud,True); objs=[ob]
    # Visible muddy cross section, contiguous with the wet free surface.
    vs=[(float(x),-.05,float(v)) for x,b,c in zip(xs,lo,z) for v in (min(b,c),c)]
    fs=[(2*i,2*i+2,2*i+3,2*i+1) for i in range(len(xs)-1) if z[i]>lo[i]+.005]
    if fs: objs.append(assign(mesh_object("visible muddy water depth",vs,fs),mud))
    g=np.random.default_rng(614); pos=[]; sizes=[]
    for k in range(95):
        phase=(t*g.uniform(.13,.22)+g.random())%1
        x=xs[0]+(xs[-1]-xs[0])*phase
        _,floor,roof,wet=section(t,0,x)
        if x>14 or wet<.1:continue
        # Some grains detach from the roof and accelerate down, others travel in water.
        fall=(t*g.uniform(.55,1.5)+g.random())%1
        h=max(float(floor)+.035,float(roof)-fall*fall*(float(roof-floor)+.04))
        if k%3: h=float(np.interp(x,xs,z))+.05
        r=g.uniform(.032,.113); pos.append((x,g.uniform(-.035,.37),h)); sizes.append((r,r*.8,r*.7))
    grains=multi_facets("grains torn from tunnel wall",pos,sizes,stone,88)
    if grains:objs.append(grains)
    return objs


def flood(t,level,shore,mud,foam,soil):
    if t<23.85:return []
    amount=smooth(23.4,26.7,t)
    # Continuous free surface starts INSIDE the reservoir, turns down through
    # the steep torn opening and fans across the curving floor, to the horizon.
    xs=np.unique(np.r_[np.linspace(shore-4,17,120),np.linspace(17,65,75),np.linspace(65,260,55)])
    u=np.linspace(-1,1,51); X=np.broadcast_to(xs,(len(u),len(xs)))
    center=stream_center(xs)
    throat=(1.04-.29*smoothstep(-5,0,xs))*breach_width(t,xs)
    spread=smoothstep(11,45,xs)*((4.1+5.8*amount)-throat)
    width=np.maximum(.4,throat+spread)*(1+.08*np.sin(xs*.5)+.035*np.sin(xs*1.7-t*.8))
    Y=center+u[:,None]*width
    B=bed(t,X,Y)
    # Upstream head is continuous with reservoir. Over the lip a curved falling
    # surface develops into a thick turbulent toe and spreading shallow wave.
    fall=smoothstep(-4.2,10.2,X)**.72
    downstream=valley_height(X,Y)+.58+1.1*amount*np.exp(-((X-13)/13)**2)
    H=level*(1-fall)+downstream*fall
    wet=(B<=np.where(X<=-4.15,level,H)+.12)
    # Curve banks down into terrain; the center has visibly more mass.
    edge=np.clip((1-np.abs(u[:,None]))*6,0,1)
    shore_edge=(.86+.14*edge)*(1-smoothstep(-1,12,X))+(.25+.75*edge)*smoothstep(-1,12,X)
    H=B+(np.maximum(H,B+.055)-B)*shore_edge
    # For overlap with the lake, head matches its free surface instead of a black seam.
    H=np.where(X<=-4.15,level+.05,H)
    phases=(.19*X*X-10*t+Y*2.1)
    turbulence=np.exp(-((X-6)/12)**2)*amount
    H+=edge*(.05+.19*turbulence)*np.sin(phases)+edge*.11*turbulence*np.sin(X*11-Y*5-t*17)
    H=np.maximum(B+.035,H)
    ob=grid("continuous breach flood and downstream runout",X,Y,H,mud,True,wet=wet)
    aer=(.23+.83*turbulence+.29*np.exp(-((X-13)/22)**2))*amount
    aer*=(.60+.40*edge)*(.62+.38*np.sin(X*4.2-Y*3.1-t*11)**2)
    aer=np.clip(aer,.04,1.)
    attr=ob.data.attributes.new("aeration","FLOAT","POINT"); attr.data.foreach_set("value",aer.astype(np.float32).ravel())
    objs=[ob]
    # The side surfaces taper into the ground rather than levitating above it.
    for j in (0,len(u)-1):
        vs=[(float(x),float(y),float(z)) for x,y,z in zip(X[j],Y[j],H[j])]
        vs += [(float(x),float(y),float(z)-.025) for x,y,z in zip(X[j],Y[j],B[j])]
        n=len(xs)
        fs=[(i,i+1,n+i+1,n+i) for i in range(n-1) if wet[j,i] and wet[j,i+1]]
        if fs:objs.append(assign(mesh_object("submerged flood edge",vs,fs),mud))
    # White patches on the free surface, shaped as torn, streaking turbulence;
    # batched into one object rather than dozens of expensive curve objects.
    fv=[]; ff=[]; rng=np.random.default_rng(70)
    for k in range(270):
        j=int(rng.integers(4,len(u)-4)); v=(t*rng.uniform(.15,.42)+rng.random())%1
        i=int(v*min(len(xs)-6,170))
        if X[j,i]<shore+1 or not np.all(wet[j,i:i+5]):continue
        if rng.random()>max(.1,float(aer[j,i])):continue
        length=int(rng.integers(2,5)); start=len(fv)
        for q in range(i,min(i+length,len(xs)-1)):
            w=.027+rng.random()*.06
            for sy in (-1,1):fv.append((float(X[j,q]),float(Y[j,q]+sy*w),float(H[j,q]+.035)))
        for p in range((len(fv)-start)//2-1):ff.append((start+2*p,start+2*p+1,start+2*p+3,start+2*p+2))
    if ff:objs.append(assign(mesh_object("surface whitewater streaks",fv,ff),foam))
    def splash_surface(x,y):
        k=int(np.clip(np.searchsorted(xs,x),0,len(xs)-1)); j=int(np.clip(np.searchsorted(Y[:,k],y),0,len(u)-1))
        return float(max(bed(t,x,y),H[j,k]))
    objs.extend(splash(t,amount,stream_center,splash_surface,foam,soil))
    return objs


def exposed_stones(t,cut,stone):
    if not cut:return []
    g=np.random.default_rng(211); pos=[]; sizes=[]
    for k in range(155):
        x=g.uniform(-18,15); top,lo,hi,live=section(t,0,x)
        if top<=.35:continue
        z=g.uniform(.12,float(top)-.1)
        if live>.01 and lo-.05<z<hi+.08:continue
        r=g.uniform(.023,.14); pos.append((x,-.022,z)); sizes.append((r,r*.67,r*.72))
    o=multi_facets("stones in exposed compacted lifts",pos,sizes,stone,11)
    return [o] if o else []


def remove(obs):
    for ob in obs:
        data=ob.data; bpy.data.objects.remove(ob,do_unlink=True)
        if data and data.users==0:
            if isinstance(data,bpy.types.Mesh):bpy.data.meshes.remove(data)
            elif isinstance(data,bpy.types.Curve):bpy.data.curves.remove(data)


def main():
    p=argparse.ArgumentParser()
    p.add_argument("--spec",required=True);p.add_argument("--out",required=True)
    p.add_argument("--size",default="640x360");p.add_argument("--fps",type=int,default=12)
    p.add_argument("--samples",type=int,default=4);p.add_argument("--stills",action="store_true")
    p.add_argument("--frames");p.add_argument("--still-shot",type=int,choices=range(1,7),action="append")
    o=p.parse_args(sys.argv[sys.argv.index("--")+1:])
    spec=json.loads(Path(o.spec).read_text());validate(spec)
    width,height=map(int,o.size.split("x")); out=Path(o.out);out.mkdir(parents=True,exist_ok=True)
    sc=reset_scene(dict(samples=o.samples,width=width,height=height,fps=o.fps))
    sc.view_settings.view_transform="AgX";sc.view_settings.exposure=-.35;sc.view_settings.look="AgX - Medium High Contrast";sc.cycles.max_bounces=2
    sc.render.threads_mode="FIXED";sc.render.threads=8
    sc.render.image_settings.file_format="JPEG";sc.render.image_settings.quality=90
    daylight()
    ground=noise_material("valley terrain",["#293B25","#526C37","#8A8556","#AA9870"],.39,.94,.22,haze=True)
    soil=noise_material("compacted embankment",["#61513B","#8C7957","#AC966C","#C0AB85"],1.4,.93,.13,layered=False)
    face=noise_material("exposed compacted lifts",["#61442E","#90704C","#AE8B60","#CEAB82"],2.2,.93,.075,layered=True)
    stone=noise_material("embedded stones",["#493D2F","#8B8171","#B4A99A"],4,.85,.045)
    dark=noise_material("wet cavity",["#28251E","#5E4A35","#7C6244"],4,.85,.05,layered=True)
    water=water_material("reservoir water",["#264D49","#456A61","#78908A"],.43,.36)
    seep_mud=water_material("muddy tunnel water",["#38271A","#62452F","#8F704F"],3.5,.20)
    mud=water_material("sediment-heavy turbulent water",["#48301C","#795339","#A77B4E","#C3A575"],2.3,.23,True)
    foam=material("white turbulence and spray","#EEE9D8",rough=.34)
    road=noise_material("crest gravel road",["#706A60","#AAA594","#CDC5AB"],5,.95,.03)
    leaf=noise_material("valley vegetation",["#223520","#475A2D","#627443"],2,.88,.02,haze=True)
    trunk=material("bark","#504331",rough=.87)
    vehicle=[material("scale truck body","#A7B1B3",rough=.52),material("scale truck glass","#293C41",rough=.24),material("rubber","#252626",rough=.87),material("truck metal","#77776D",rough=.57)]
    places={}
    for cut in (False,True):
        places[cut]=landscape(ground,cut,stone)+trees(leaf,trunk,cut)+outcrops(stone,cut)
    trucks={False:truck(-10,vehicle),True:truck(10,vehicle)}
    bpy.ops.object.camera_add();cam=bpy.context.object;sc.camera=cam;cam.data.clip_end=600
    if o.stills:
        frames=[int(x*o.fps) for x in (2.75,8.25,15.25,19.25,26.25,30.25)]
        if o.still_shot:frames=[frames[i-1] for i in sorted(set(o.still_shot))]
    else:
        a,b=map(int,o.frames.split(":")) if o.frames else (0,33*o.fps);frames=range(a,b)
    start=time.monotonic()
    for f in frames:
        t=f/o.fps;shot=min(5,int(t/5.5));cut=shot in (1,2,3)
        for mode in (False,True):
            for ob in places[mode]:
                if ob.hide_render != (mode!=cut):ob.hide_render=(mode!=cut)
            for ob in trucks[mode]:
                if ob.hide_render != (mode!=cut or shot>=4):ob.hide_render=(mode!=cut or shot>=4)
        obs=embankment(t,cut,soil,face,dark)
        obs.append(crest_road(t,cut,road))
        level,shore,res=reservoir(t,cut,water);obs.extend(res)
        if cut:obs.extend(tunnel(t,seep_mud,stone));obs.extend(exposed_stones(t,True,stone))
        else:obs.extend(flood(t,level,shore,mud,foam,soil))
        a,b,l,c,d,m=SHOTS[shot];key=camera_at([(0,*a,*b,l),(5.5,*c,*d,m)],t-shot*5.5)
        cam.location=key[:3];cam.rotation_euler=(Vector(key[3:6])-cam.location).to_track_quat("-Z","Y").to_euler();cam.data.lens=key[6]
        sc.render.filepath=str(out/(f"{shot+1:02d}-{spec['shots'][shot]['id']}.jpg" if o.stills else f"{f:05d}.jpg"))
        bpy.ops.render.render(write_still=True);remove(obs)
        print("FAILURE_FRAME",f,round(time.monotonic()-start,2),flush=True)
    print("FAILURE_RECEIPT",json.dumps({"frames":len(frames),"renderSeconds":round(time.monotonic()-start,2),"size":[width,height],"fps":o.fps,"schematic":True}),flush=True)


if __name__=="__main__":main()
