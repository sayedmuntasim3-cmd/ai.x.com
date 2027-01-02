"""Native metre-scale bridge/ship sequence; original procedural illustration.
Only explicit sourced topology is accepted. No historical camera/trajectory,
impact loads, incident time or victim depiction. Uses existing Blender builder,
camera interpolation, Cinema QC and daylight/haze material facilities.
"""
import argparse,json,math,sys,time
from pathlib import Path
import numpy as np
import bpy
from mathutils import Vector, Matrix
HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE.parent/"three-d"),str(HERE)]
from build_scene import reset_scene,material,mesh_object,assign,box_mesh,cylinder_mesh,srgb
from camera_path import camera_at
from failure_place import camera_haze,grid,noise_material
from ship_pier_spec import validate
from ship_pier_geometry import layout,state,span_motion,ease

class Batch:
    def __init__(self):self.v=[];self.f=[]
    def mesh(self,v,f,center=(0,0,0),rotation=None):
        n=len(self.v);c=Vector(center)
        self.v.extend(tuple(c+(rotation@Vector(p) if rotation is not None else Vector(p))) for p in v)
        self.f.extend(tuple(n+i for i in p) for p in f)
    def box(self,p,sz,rot=None):self.mesh(*box_mesh(sz),p,rot)
    def bar(self,a,b,w,d=None):
        a,b=Vector(a),Vector(b);v=b-a
        if v.length<.001:return
        self.box((a+b)/2,(w,d or w,v.length),v.to_track_quat("Z","Y").to_matrix())
    def cyl(self,p,r,h,n=16):self.mesh(*cylinder_mesh(r,h,n),p)
    def ob(self,n,m):
        return assign(mesh_object(n,self.v,self.f),m) if self.v else None

def plain(name,col,rough=.65,metal=0,ambient=.16,haze=False):
    m=material(name,col,metallic=metal,rough=rough)
    b=m.node_tree.nodes.get("Principled BSDF")
    # Stable indirect fill rather than noisy stochastic sky rays.
    b.inputs["Emission Color"].default_value=(*srgb(col),1)
    b.inputs["Emission Strength"].default_value=ambient
    b.inputs["Specular IOR Level"].default_value=0
    b.inputs["Metallic"].default_value=0
    if haze:camera_haze(m,(.37,.49,.56),800,3600)
    return m

def sky():
    sc=bpy.context.scene
    w=bpy.data.worlds.new("soft bay horizon");w.use_nodes=True;sc.world=w
    n=w.node_tree.nodes;l=w.node_tree.links
    bg=n.get("Background");out=n.get("World Output")
    tex=n.new("ShaderNodeTexCoord");sep=n.new("ShaderNodeSeparateXYZ");l.new(tex.outputs["Normal"],sep.inputs[0])
    ramp=n.new("ShaderNodeMapRange");ramp.clamp=True;ramp.inputs["From Min"].default_value=-.02;ramp.inputs["From Max"].default_value=.55;neg=n.new("ShaderNodeMath");neg.operation="MULTIPLY";neg.inputs[1].default_value=-1;l.new(sep.outputs["Z"],neg.inputs[0]);l.new(neg.outputs[0],ramp.inputs[0])
    col=n.new("ShaderNodeMixRGB");col.inputs[1].default_value=(.62,.74,.80,1);col.inputs[2].default_value=(.16,.38,.64,1);l.new(ramp.outputs[0],col.inputs[0]);l.new(col.outputs[0],bg.inputs[0]);bg.inputs["Strength"].default_value=.75
    dark=n.new("ShaderNodeBackground");dark.inputs[0].default_value=(.28,.39,.47,1);dark.inputs[1].default_value=0
    path=n.new("ShaderNodeLightPath");mix=n.new("ShaderNodeMixShader");l.new(path.outputs["Is Camera Ray"],mix.inputs[0]);l.new(dark.outputs[0],mix.inputs[1]);l.new(bg.outputs[0],mix.inputs[2]);l.new(mix.outputs[0],out.inputs["Surface"])
    d=bpy.data.lights.new("bay sun","SUN");d.energy=2.65;d.angle=0;d.color=(1,.94,.85)
    ob=bpy.data.objects.new("bay sun",d);sc.collection.objects.link(ob)
    ob.rotation_euler=Vector((.45,.60,-.72)).to_track_quat("-Z","Y").to_euler()

def mats():
    return {
      "steel":plain("weathered marine bridge steel","#627B78",.64,.18,.20,True),
      "dark":plain("dark girder shadow","#39494B",.72,.05,.20,True),
      "concrete":plain("pale cast concrete","#A5A69A",.8,0,.20,True),
      "road":plain("asphalt","#4B5257",.82,0,.16,True),
      "line":plain("road markings","#E5D9AE",.8,0,.24,True),
      "rail":plain("galvanized guardrail","#B1B4AE",.63,.12,.18,True),
      "hull":plain("deep blue ship steel","#354B56",.60,.04,.24),
      "red":plain("antifouling red oxide","#954B3B",.73,0,.17),
      "deck":plain("weathered ship deck","#526C63",.83,0,.19),
      "house":plain("off white accommodation","#E0DFD2",.64,0,.20),
      "glass":plain("bridge windows","#263F50",.37,.10,.26),
      "rebar":plain("exposed reinforcement","#66574C",.62,.15,.20),
      "earth":plain("low shoreline","#596F65",.9,0,.25,True),
      "sand":plain("tidal shore","#A49D86",.9,0,.25,True),
      "buoyR":plain("red navigation marker","#A34B41",.67,0,.12),
      "buoyG":plain("green navigation marker","#3F7460",.67,0,.12),
      "containers":[plain("cargo "+str(i),c,.72,0,.20) for i,c in enumerate(("#9C6248","#B8A980","#476A69","#758891","#7F5344","#AAB3B1","#576472"))]
    }

def deck_height(s,L,x):
    a=min(r[0] for r in L["spans"] if r[2]!="girder")
    b=max(r[1] for r in L["spans"] if r[2]!="girder")
    d=max(a-x,x-b,0)
    return max(5,L["deckZ"]-d*.055)

def span_objects(s,L,span,m,y=0,independent=False):
    a,b,kind,fall,delay=span;w=s["bridge"]["deckWidthM"];length=b-a
    z0=deck_height(s,L,a);z1=deck_height(s,L,b)
    # Mesh local coordinates centered at the span centroid, enabling rigid plate
    # motion and consistent material layers without hundreds of separate objects.
    cx=(a+b)/2;z=(z0+z1)/2
    G={k:Batch() for k in ("concrete","road","steel","dark","rail","line")}
    d=Vector((length,0,z1-z0));R=d.to_track_quat("X","Z").to_matrix()
    for k,p,sz in [("concrete",(0,0,-.55),(d.length,w,1.15)),
                   ("road",(0,0,.04),(d.length,w*.92,.14)),
                   ("dark",(0,-w*.31,-1.3),(d.length,.60,1.15)),
                   ("dark",(0,w*.31,-1.3),(d.length,.60,1.15))]:
        G[k].box(p,sz,R)
    for sign in (-1,1):
        G["rail"].bar((-length/2,sign*w*.49,z0-z+.75),(length/2,sign*w*.49,z1-z+.75),.16)
        for x in np.arange(-length/2+2,length/2,5.5):
            zz=(z1-z0)*x/length
            G["rail"].box((x,sign*w*.49,zz+.45),(.12,.12,.9))
    lanes=4 if s["bridge"]["type"]=="continuous-through-truss" else 2
    for lane in range(1,lanes):
        yy=-w*.46+w*.92*lane/lanes
        for x in np.arange(-length/2+4,length/2-2,12):
            zz=(z1-z0)*x/length
            G["line"].box((x,yy,zz+.125),(4.7,.14,.012),R)
    if kind!="girder":
        panels=max(4,round(length/13));xx=np.linspace(-length/2,length/2,panels+1)
        def depth(i):
            u=i/panels
            if kind=="arch":return 27+25*math.sin(math.pi*u)**.85
            if kind=="deck-truss":return -10.5
            if kind=="cantilever":return 15+18*(1-u if b<=L["channel"] else u)
            if kind=="suspended":return 14
            return 12+14*(u if (a+b)/2<0 else 1-u)
        for side in (-1,1):
            yy=side*w*.47
            for i in range(panels+1):
                x=float(xx[i]);zz=(z1-z0)*x/length;h=depth(i)
                G["steel"].bar((x,yy,zz),(x,yy,zz+h),.85)
                if i<panels:
                    nx=float(xx[i+1]);nz=(z1-z0)*nx/length;nh=depth(i+1)
                    G["steel"].bar((x,yy,zz+h),(nx,yy,nz+nh),1.20)
                    G["steel"].bar((x,yy,zz),(nx,yy,nz),1.08)
                    G["steel"].bar((x,yy,zz+h if i%2==0 else zz),(nx,yy,nz if i%2==0 else nz+nh),.65)
                    if kind in ("arch","through"):G["steel"].bar((x,yy,zz),(nx,yy,nz+nh),.40)
            # steel end frames are clearly visible at the gap.
        for i,x in enumerate(xx):
            zz=(z1-z0)*x/length;h=depth(i)
            G["steel"].bar((x,-w*.47,zz+h),(x,w*.47,zz+h),.51)
            G["steel"].bar((x,-w*.47,zz),(x,w*.47,zz),.52)
            if i<panels:
                nx=float(xx[i+1]);nz=(z1-z0)*nx/length;nh=depth(i+1)
                G["steel"].bar((x,-w*.47,zz+h),(nx,w*.47,nz+nh),.28)
    obs=[]
    for k,g in G.items():
        ob=g.ob("independent twin" if independent else f"{kind} span {k}",m[k])
        if ob:ob.location=(cx,y,z);obs.append(ob)
    return obs,(cx,y,z)

def pier(s,L,x,kind,m,y=0,failed=False):
    w=s["bridge"]["pierWidthM"];h=deck_height(s,L,x)-1.1;deckw=s["bridge"]["deckWidthM"]
    base=Batch();top=Batch();lower=Batch();bars=Batch()
    if kind=="four-column-rigid-frame":
        starts=[(sx*w*.61,sy*w*.54,1.1) for sx in (-1,1) for sy in (-1,1)]
        ends=[(sx*w*.26,sy*deckw*.30,h) for sx in (-1,1) for sy in (-1,1)]
        thick=3.8
    else:
        starts=[(0,sy*deckw*.32,1.1) for sy in (-1,1)]
        ends=[(0,sy*deckw*.32,h) for sy in (-1,1)]
        thick=3.0 if kind=="two-column-anchor" else 2.7
    base.box((0,0,-.1),(w*1.45,deckw*1.2,2.6))
    if kind=="four-column-rigid-frame":
        for sy in (-1,1):base.box((0,sy*deckw*.65,1.1),(w*1.55,1.35,2.2))
    split=13.8 if kind=="four-column-rigid-frame" else 15.8
    for a,b in zip(starts,ends):
        if failed:
            mid=tuple(np.asarray(a)+(np.asarray(b)-a)*((split-a[2])/(b[2]-a[2])))
            lower.bar(a,mid,thick)
            top.bar(mid,b,thick)
            # Rebar is exposed only as the upper frame separates.
            for xo in (-1,1):
                for yo in (-1,1):
                    bars.bar((mid[0]+xo*thick*.3,mid[1]+yo*thick*.3,mid[2]-.6),
                             (mid[0]+xo*thick*.31,mid[1]+yo*thick*.29,mid[2]+1.4),.11)
        else:base.bar(a,b,thick)
    target=top if failed else base
    target.box((0,0,h),(w*.85+1,deckw+1.2,2.1))
    if kind!="two-column-anchor":
        target.box((0,0,h*.62),(w*.76,deckw*.84,1.6))
    obs=[]
    for g,label,mat in ((base,"footing and intact pier",m["concrete"]),(lower,"pier fractured lower stumps",m["concrete"]),(top,"pier upper frame",m["concrete"]),(bars,"exposed reinforcement",m["rebar"])):
        o=g.ob(label,mat)
        if o:o.location=(x,y,0);obs.append((label,o))
    return obs,split

def hull(s,m):
    L=s["ship"]["lengthM"];B=s["ship"]["breadthM"];D=s["ship"]["draftM"];F=s["ship"]["freeboardM"]
    # Cross sections from stern to raked bow. Deck and hull are one connected
    # mesh, with separate antifouling and painted steel material slots.
    stations=[(-1,.46),(-.95,.75),(-.84,.99),(-.67,1),(-.38,1),(-.23,.94),(-.11,.65),(-.035,.28),(0,.035)]
    rings=[];verts=[];faces=[];mi=[]
    for u,w in stations:
        # Deck-level bow overhang is deliberate; lower bow is slightly aft.
        for a,z,shrink in [(-1,F,1),(-1,0,.98),(-.82,-D*.60,.90),(-.46,-D,.80),(.46,-D,.80),(.82,-D*.60,.90),(1,0,.98),(1,F,1)]:
            y=u*L-(1-abs(u))*max(0,-z)*.24
            verts.append((a*B/2*w*shrink,y,z))
    n=8
    for i in range(len(stations)-1):
        for j in range(n):
            faces.append((i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j));mi.append(1 if j in (1,2,3,4,5) else (2 if j==7 else 0))
    faces+=[tuple(range(7,-1,-1)),tuple(range((len(stations)-1)*n,len(stations)*n))];mi += [0,0]
    o=mesh_object("continuous raked steel hull",verts,faces)
    for k in ("hull","red","deck"):o.data.materials.append(m[k])
    for p,i in zip(o.data.polygons,mi):p.material_index=i
    # Roof houses, bridges, railings, hatch covers and container rows all scale
    # from supplied vessel length/breadth. No logo or exact cargo identity.
    G={k:Batch() for k in ("house","glass","rail","deck","dark","red")}
    cargo=[Batch() for _ in m["containers"]]
    rng=np.random.default_rng(113)
    con=s["ship"]["type"]=="containership"
    if con:
        for row in range(15):
            y=-L*.86+row*L*.049
            if -.55*L<y<-.48*L:continue
            columns=8;dx=B*.095
            for c in range(columns):
                x=(c-(columns-1)/2)*dx
                if y>-.16*L and abs(x)>B*.23:continue
                levels=int(rng.integers(3,7))
                for k in range(levels):
                    mat=int(rng.integers(0,len(cargo)))
                    cargo[mat].box((x,y,F+1.3+2.6*k),(dx*.93,L*.045,2.5))
        houses=[(-L*.55,B*.78,18),(-L*.82,B*.46,12)]
    else:
        # Broad, separated cargo hatch covers rather than container stacks.
        for j in range(5):
            y=-L*.72+j*L*.121
            G["deck"].box((0,y,F+1.2),(B*.76,L*.098,1.7))
            for x in (-B*.36,B*.36):G["dark"].box((x,y,F+1.3),(.38,L*.10,1.9))
        houses=[(-L*.82,B*.76,13)]
    for y,w,h in houses:
        G["house"].box((0,y,F+h/2),(w,L*.076,h))
        G["house"].box((0,y,F+h+.4),(w*1.12,L*.09,.8))
        G["glass"].box((0,y+L*.039,F+h-1.6),(w*.86,.12,1.25))
        for sx in (-1,1):
            G["glass"].box((sx*w*.50,y,F+h-1.6),(.12,L*.065,1.25))
            # A few rows of real-scale accommodation windows and external
            # walkways give the block a recognizably maritime silhouette.
            for zz in np.arange(F+3.3,F+h-2,3.0):
                for yy in np.linspace(y-L*.025,y+L*.025,5):
                    G["glass"].box((sx*(w*.5+.04),float(yy),float(zz)),(.11,1.3,.74))
            G["rail"].bar((sx*w*.55,y-L*.041,F+h+.8),(sx*w*.55,y+L*.041,F+h+.8),.11)
        for xx in np.linspace(-w*.38,w*.38,7):
            for zz in np.arange(F+3.3,F+h-2,3.0):
                G["glass"].box((float(xx),y+L*.0385,float(zz)),(1.0,.11,.65))
        G["dark"].box((0,y-L*.03,F+h+3),(w*.18,L*.025,5))
        G["rail"].bar((0,y,F+h),(0,y,F+h+7),.25)
    for u,w in stations[1:-1]:
        for sign in (-1,1):
            G["rail"].box((sign*B/2*w,u*L,F+.7),(.15,.15,1.4))
    for (u,w),(u2,w2) in zip(stations,stations[1:]):
        for sign in (-1,1):
            G["rail"].bar((sign*B/2*w,u*L,F+1.25),(sign*B/2*w2,u2*L,F+1.25),.11)
    G["dark"].box((0,-L*.055,F+.55),(B*.22,L*.035,1.1))
    for sx in (-1,1):
        G["deck"].cyl((sx*B*.17,-L*.065,F+.45),.78,.90,16)
        G["rail"].bar((sx*B*.12,-L*.09,F+.5),(sx*B*.23,-L*.038,F+.5),.18)
    # Subtle container perimeter channels, not a cloned commercial design.
    if con:
        for j in range(15):
            yy=-L*.86+j*L*.049
            if -.55*L<yy<-.48*L or yy>-.16*L:continue
            for sx in (-1,1):
                xx=sx*(B*.095*3.5+B*.095*.47+.03)
                for z in (F+1.3,F+3.9,F+6.5):
                    G["dark"].box((xx,yy,z+1.2),(.055,L*.041,.09))
                    for a in (-.017,.017):
                        G["dark"].box((xx,yy+a*L,z),(.055,.10,2.32))
    obs=[o]
    for k,g in G.items():
        ob=g.ob("vessel "+k,m[k])
        if ob:obs.append(ob)
    for k,g in enumerate(cargo):
        ob=g.ob("container stowage "+str(k),m["containers"][k])
        if ob:obs.append(ob)
    return obs

def sea_material():
    m=material("moving bay water","#365C65",rough=.32,metallic=.06)
    n=m.node_tree.nodes;l=m.node_tree.links;b=n.get("Principled BSDF")
    geo=n.new("ShaderNodeNewGeometry");pos=geo.outputs["Position"]
    noise=n.new("ShaderNodeTexNoise");noise.inputs["Scale"].default_value=.11;noise.inputs["Detail"].default_value=2.2;l.new(pos,noise.inputs["Vector"])
    col=n.new("ShaderNodeValToRGB");col.color_ramp.elements[0].position=.12;col.color_ramp.elements[0].color=(.025,.085,.115,1);col.color_ramp.elements[1].position=.86;col.color_ramp.elements[1].color=(.10,.21,.26,1);l.new(noise.outputs["Fac"],col.inputs[0])
    foam=n.new("ShaderNodeAttribute");foam.attribute_name="foam"
    micro=n.new("ShaderNodeTexNoise");micro.inputs["Scale"].default_value=.52;micro.inputs["Detail"].default_value=2.0;l.new(pos,micro.inputs["Vector"])
    mul=n.new("ShaderNodeMath");mul.operation="MULTIPLY";l.new(foam.outputs["Fac"],mul.inputs[0]);l.new(micro.outputs["Fac"],mul.inputs[1])
    ramp=n.new("ShaderNodeMapRange");ramp.clamp=True;ramp.inputs["From Min"].default_value=.07;ramp.inputs["From Max"].default_value=.38;l.new(mul.outputs[0],ramp.inputs[0])
    mix=n.new("ShaderNodeMixRGB");mix.inputs[2].default_value=(.82,.88,.87,1);l.new(col.outputs[0],mix.inputs[1]);l.new(ramp.outputs[0],mix.inputs[0]);l.new(mix.outputs[0],b.inputs["Base Color"]);l.new(mix.outputs[0],b.inputs["Emission Color"]);b.inputs["Emission Strength"].default_value=.40;b.inputs["Specular IOR Level"].default_value=0;b.inputs["Metallic"].default_value=0
    bump=n.new("ShaderNodeBump");bump.inputs["Distance"].default_value=.15;bump.inputs["Strength"].default_value=.19;l.new(micro.outputs["Fac"],bump.inputs["Height"]);l.new(bump.outputs[0],b.inputs["Normal"])
    camera_haze(m,(.38,.54,.59),800,4200)
    return m

def water(s,L,m):
    # Connected detailed surface in the working bay plus enormous outer skirt.
    xs=np.linspace(-720,460,241);ys=np.linspace(-660,440,221)
    X,Y=np.meshgrid(xs,ys);Z=X*0
    ob=grid("continuous moving wake surface",X,Y,Z,m,True)
    attr=ob.data.color_attributes.new(name="foam",type="FLOAT_COLOR",domain="POINT")
    # Outer sea shares material, joins at the detail mesh boundary with no hole.
    outer=Batch()
    for a,b,c,d in [(-16000,-720,-16000,16000),(460,16000,-16000,16000),(-720,460,-16000,-660),(-720,460,440,16000)]:
        outer.mesh([(a,c,0),(b,c,0),(b,d,0),(a,d,0)],[(0,1,2,3)])
    outer.ob("bay to horizon",m)
    fade=np.clip(np.minimum.reduce(((X+720)/48,(460-X)/48,(Y+660)/48,(440-Y)/48)),0,1)
    return ob,attr,X,Y,fade

def animate_water(s,L,sea,t,ship):
    ob,attr,X,Y,fade=sea;bx,by,yaw=ship
    dx=X-bx;dy=Y-by
    qx=dx*math.cos(yaw)+dy*math.sin(yaw);qy=-dx*math.sin(yaw)+dy*math.cos(yaw)
    length=s["ship"]["lengthM"];beam=s["ship"]["breadthM"]
    # Wave fronts fan from the moving hull; foam is a material field, not
    # floating white particle cards. All fields advect with the moving bow.
    base=.18*np.sin(.092*X+.14*Y-t*1.4)+.11*np.sin(-.18*X+.20*Y-t*1.9)+.07*np.sin(.42*X+.31*Y-t*2.3)
    u=np.clip(-qy/length,0,1);width=beam/2*np.clip(np.minimum(u*4,(1-u)*4+.42),.02,1)
    side=np.exp(-((np.abs(qx)-width-1.4)/3.5)**2)*((qy<2)&(qy>-length-6))
    bowr=np.sqrt((qx/.85)**2+(qy+2)**2)
    bow=.80*np.exp(-((bowr-(4+np.maximum(-qy,0)*.26))/3.8)**2)*(qy>-beam*.9)*(qy<beam*.45)
    aft=np.maximum(0,-qy-length)
    wake=np.exp(-((np.abs(qx)-(beam*.3+aft*.19))/(5+aft*.055))**2)*np.exp(-aft/(length*.82))*(qy<-length)
    ripples=(side+bow+wake)*(.48+.30*np.sin(.35*qy+.6*np.abs(qx)-t*2))
    foam=np.clip((side*.76+bow+wake*.72)*(.65+.35*np.sin(.35*qy+.18*qx-t*1.7)),0,1)
    # Contact turbulence and broad expanding fronts from falling bridge spans.
    for cx,cy,when,strength in [(0,-5,15.0,.9),(-65,0,24.9,1.0),(36,0,25.9,.9),(-170,0,26.6,1.)]:
        age=t-when
        if age<=0:continue
        r=np.sqrt(((X-cx)*.75)**2+(Y-cy)**2)
        front=np.exp(-((r-(4+age*8))/(2.5+age*.8))**2)*math.exp(-age*.10)
        ripples+=strength*front*(1.5 if when>20 else .8)*np.sin(r*.45-age*2.8)
        ripples+=strength*2.4*np.exp(-((r-(3+age*6))/(2.8+age*.6))**2)*math.exp(-age*.36)
        foam+=strength*front*.95*(.6+.4*np.sin(.38*X+.21*Y+t))
    z=(base+ripples*.55)*fade
    v=np.stack((X,Y,z),axis=-1).astype(np.float32)
    ob.data.vertices.foreach_set("co",v.reshape(-1))
    f=np.clip(foam*fade,0,1).astype(np.float32)
    rgba=np.stack((f,f,f,np.ones_like(f)),axis=-1)
    attr.data.foreach_set("color",rgba.reshape(-1))
    ob.data.update()

def shore(s,L,m):
    # Original modest coastal silhouette, not a geographic reconstruction.
    rng=np.random.default_rng(7);g=Batch()
    for sign in (-1,1):
        edge=L["channel"]+sign*s["bridge"]["totalM"]/2
        for k in range(20):
            yy=-2400+k*250
            g.box((edge+sign*(150+float(rng.uniform(-30,70))),yy,-.6),(350,290,5+float(rng.uniform(0,9))))
    g.ob("low shore at bridge abutments",m["earth"])
    # Distant coastal silhouette breaks horizon without implying exact skyline.
    g=Batch()
    for i in range(65):
        x=float(rng.uniform(-3100,3100));y=1450+float(rng.uniform(-80,150))
        g.box((x,y,-2), (float(rng.uniform(80,220)),300,float(rng.uniform(6,23))))
    g.ob("distant hazy shoreline",m["earth"])

def marker_buoys(s,L,m):
    groups={-1:Batch(),1:Batch()}
    for side in (-1,1):
        x=L["channel"]+side*s["bridge"]["channelM"]/2
        for y in (-70,-190,-340,-520):
            groups[side].cyl((x,y,.45),.9,.9)
            groups[side].bar((x,y,.6),(x,y,2.1),.32)
            groups[side].box((x,y,2.05),(.65,.65,.40))
        groups[side].ob("schematic channel markers",m["buoyR" if side==1 else "buoyG"])

def cars(s,L,m):
    # Scale cues only, on surviving approaches well outside every falling span.
    # They remain on intact deck; no drivers, occupants or car falls.
    groups=[Batch() for _ in m["containers"]];win=Batch()
    for j,span in enumerate([v for v in L["spans"] if v[2]=="girder"]):
        a,b,*_=span
        if abs((a+b)/2)>1000 or j%2:continue
        x=a+(b-a)*.42;w=s["bridge"]["deckWidthM"];y=w*.24 if j%3 else -w*.24
        z=deck_height(s,L,x)+.18
        groups[j%len(groups)].box((x,y,z+.55),(4.4,1.75,.95))
        groups[j%len(groups)].box((x-.1,y,z+1.08),(2.45,1.55,.62))
        win.box((x+.95,y,z+1.12),(.16,1.46,.42))
    for i,g in enumerate(groups):g.ob("safe approach scale cars",m["containers"][i])
    win.ob("scale car windows",m["glass"])

def transform_group(obs,p,drop,angle,roll):
    R=Matrix.Rotation(angle,3,"Y")@Matrix.Rotation(roll,3,"X")
    for o in obs:
        o.location=(p[0],p[1],p[2]-drop);o.rotation_euler=R.to_euler()

def camera(s,L,shot,t,ship):
    # Every shot uses a spatially motivated camera; framing is normalized from
    # the actual ship length and main-span length rather than story labels.
    f=s["ship"]["lengthM"]/300
    target=L["channel"]*.62
    pairs=[
      ((380*f,-680*f,215*f),(target,-72,32),28,(330*f,-590*f,195*f),(target,-65,31),29),
      ((265*f,-470*f,142*f),(target*.7,-125*f,21),31,(214*f,-410*f,112*f),(target*.6,-95*f,20),34),
      ((107*f,-108*f,39*f),(0,-8,16),48,(83*f,-82*f,30*f),(0,-5,15),46),
      ((92*f,-82*f,40*f),(0,-1,25),45,(110*f,-92*f,47*f),(0,2,29),42),
      ((255*f,-330*f,145*f),(target*.62,0,27),37,(285*f,-355*f,156*f),(target*.7,4,22),35),
      ((320*f,-490*f,170*f),(target,6,20),35,(370*f,-535*f,190*f),(target,6,20),35)
    ]
    a,b,l,c,d,l2=pairs[shot]
    return camera_at([(0,*a,*b,l),(5.5,*c,*d,l2)],t-shot*5.5)

def impact_debris(m):
    # Concrete fragments are rounded irregular chunks, not bright cards.
    rng=np.random.default_rng(82);obs=[]
    for i in range(32):
        g=Batch();sx=float(rng.uniform(.45,2.0));sy=float(rng.uniform(.5,1.8));sz=float(rng.uniform(.5,1.5))
        v,f=box_mesh((sx,sy,sz));v=[tuple(np.asarray(p)+rng.uniform(-.16,.16,3)) for p in v]
        g.mesh(v,f);o=g.ob("concrete break fragment",m["concrete"]);o.hide_render=True
        obs.append((o,float(rng.uniform(-6,6)),float(rng.uniform(-7,6)),float(rng.uniform(13,19)),float(rng.uniform(1.0,3.0)),float(rng.uniform(0,2))))
    return obs

def main():
    p=argparse.ArgumentParser();p.add_argument("--spec",required=True);p.add_argument("--out",required=True);p.add_argument("--size",default="1920x1080");p.add_argument("--fps",type=int,default=8);p.add_argument("--samples",type=int,default=4);p.add_argument("--threads",type=int,default=8);p.add_argument("--frames");p.add_argument("--stills",action="store_true");p.add_argument("--still-shot",action="append",type=int,choices=range(1,7))
    o=p.parse_args(sys.argv[sys.argv.index("--")+1:]);s=json.loads(Path(o.spec).read_text());validate(s)
    w,h=map(int,o.size.split("x"));out=Path(o.out);out.mkdir(parents=True,exist_ok=True)
    sc=reset_scene(dict(samples=o.samples,width=w,height=h,fps=o.fps))
    sc.cycles.max_bounces=1;sc.cycles.diffuse_bounces=0;sc.cycles.glossy_bounces=0;sc.cycles.use_light_tree=False
    sc.cycles.use_adaptive_sampling=False;sc.render.threads_mode="FIXED";sc.render.threads=max(1,o.threads)
    sc.view_settings.view_transform="AgX";sc.view_settings.look="AgX - Medium High Contrast";sc.view_settings.exposure=.3
    sc.render.image_settings.file_format="JPEG";sc.render.image_settings.quality=92
    sky();m=mats();L=layout(s);shore(s,L,m);marker_buoys(s,L,m);cars(s,L,m)
    spans=[]
    for span in L["spans"]:
        obs,center=span_objects(s,L,span,m);spans.append((span,obs,center))
    fail=None
    for x,kind in L["piers"]:
        obs,split=pier(s,L,x,kind,m,failed=abs(x)<.01)
        if abs(x)<.01:fail=(obs,split)
    if s["bridge"]["type"]=="cantilever-through-truss":
        # Independently supported parallel roadway remains intact, with spacing
        # deliberately schematic. Its existence is documented in MAR-81-3.
        y=73
        for span in L["spans"]:span_objects(s,L,span,m,y,True)
        for x,k in L["piers"]:pier(s,L,x,k,m,y)
    vessel=hull(s,m);sea=water(s,L,sea_material());debris=impact_debris(m)
    bpy.ops.object.camera_add();cam=bpy.context.object;sc.camera=cam;cam.data.clip_start=.1;cam.data.clip_end=22000
    if o.stills:
        frames=[int(t*o.fps) for t in (2.75,8.0,14.6,19.6,25.2,31.5)]
        if o.still_shot:frames=[frames[i-1] for i in sorted(set(o.still_shot))]
    else:
        a,b=map(int,o.frames.split(":")) if o.frames else (0,33*o.fps);frames=range(a,b)
    start=time.monotonic()
    for frame in frames:
        t=frame/o.fps;shot=min(5,int(t/5.5));st=state(s,t);bx,by,yaw=st["ship"]
        for ob in vessel:ob.location=(bx,by,.0);ob.rotation_euler=(0,0,yaw)
        animate_water(s,L,sea,t,st["ship"])
        for span,obs,piv in spans:
            if span[3]:
                z,angle,roll,q=span_motion(s,span,t);transform_group(obs,piv,z,angle,roll)
        for name,ob in fail[0]:
            q=st["fracture"];split=fail[1]
            if name=="pier upper frame":
                ang=-.70*q;rot=Matrix.Rotation(ang,3,"X")
                ob.rotation_euler=rot.to_euler();ob.location=Vector((0,0,split))+Vector((-.7*q,12*q,-(split+7)*q*q))-rot@Vector((0,0,split))
            elif name=="exposed reinforcement":ob.hide_render=q<.04 or q>.92
        for ob,x,y,z,vel,delay in debris:
            a=t-15.1-delay
            ob.hide_render=a<0 or a>3.8
            if not ob.hide_render:
                ob.location=(x+vel*.5*a,y+vel*1.4*a,max(-.8,z+vel*a-5*a*a));ob.rotation_euler=(a*.7,a*.29,a*.5)
        k=camera(s,L,shot,t,st["ship"]);cam.location=k[:3];cam.rotation_euler=(Vector(k[3:6])-cam.location).to_track_quat("-Z","Y").to_euler();cam.data.lens=k[6]
        sc.render.filepath=str(out/(f"{shot+1:02d}-{s['shots'][shot]['id']}.jpg" if o.stills else f"{frame:05d}.jpg"))
        bpy.ops.render.render(write_still=True)
        print("FAILURE_FRAME",frame,round(time.monotonic()-start,2),flush=True)
    print("FAILURE_RECEIPT",json.dumps({"frames":len(frames),"renderSeconds":round(time.monotonic()-start,2),"size":[w,h],"fps":o.fps,"schematic":True}),flush=True)
if __name__=="__main__":main()
