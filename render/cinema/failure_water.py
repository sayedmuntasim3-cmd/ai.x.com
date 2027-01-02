"""Offline kinematic water surfaces for schematic failures, not a fluid solver.

The mesh is a single wet cross-section swept downstream. Foam is advected
inside the shader, and the edge is intersected with the terrain. Normalized
units and timing are illustrative, not hydraulic measurements.
"""
import math
import numpy as np
import bpy
from build_scene import mesh_object, assign, material, srgb
from failure_place import smoothstep, grid, noise_material, valley_height
from earth_dam_geometry import smooth, breach_width


def attr(ob,name,value,kind="FLOAT"):
    a=ob.data.attributes.new(name,kind,"POINT")
    a.data.foreach_set("vector" if kind=="FLOAT_VECTOR" else "value",np.asarray(value,np.float32).ravel())


def rounded_batch(name,positions,scales,mat,seed=0,rings=4,segments=8,rough=.14,directions=None):
    """Batched smooth asymmetric rounded solids; no square sprites/octahedra."""
    rng=np.random.default_rng(seed); vs=[]; faces=[]
    unit=[(0,0,1)]
    for j in range(1,rings):
        a=math.pi*j/rings
        unit.extend((math.sin(a)*math.cos(q*2*math.pi/segments),math.sin(a)*math.sin(q*2*math.pi/segments),math.cos(a)) for q in range(segments))
    unit.append((0,0,-1)); unit=np.asarray(unit)
    base=[]
    for q in range(segments):
        nxt=(q+1)%segments
        base.append((0,1+q,1+nxt))
        for j in range(rings-2):
            k=1+j*segments
            base.append((k+q,k+segments+q,k+segments+nxt,k+nxt))
        base.append((len(unit)-1,1+(rings-2)*segments+nxt,1+(rings-2)*segments+q))
    for i,(p,s) in enumerate(zip(positions,scales)):
        v=unit*(1+rng.uniform(-rough,rough,(len(unit),1)))*np.asarray(s)
        if directions is not None:
            u=np.asarray(directions[i],float); u/=max(1e-8,np.linalg.norm(u))
            ref=np.array([0,0,1.]) if abs(u[2])<.9 else np.array([0,1.,0])
            a=np.cross(ref,u); a/=np.linalg.norm(a); b=np.cross(u,a)
            v=v@np.stack([a,b,u])
        else:
            a=rng.uniform(0,2*math.pi); c,sn=math.cos(a),math.sin(a)
            v=v@np.array([[c,sn,0],[-sn,c,0],[0,0,1]])
        k=len(vs);vs.extend((v+np.asarray(p)).tolist());faces.extend(tuple(k+q for q in f) for f in base)
    if not vs:return None
    ob=assign(mesh_object(name,vs,faces),mat)
    for f in ob.data.polygons:f.use_smooth=True
    return ob


def flood_material():
    m=material("sediment water with advected surface foam","#8C6744",rough=.18)
    n=m.node_tree.nodes;l=m.node_tree.links;bs=n.get("Principled BSDF")
    def attribute(name):
        a=n.new("ShaderNodeAttribute");a.attribute_name=name;return a
    def noise(vec,scale,detail):
        a=n.new("ShaderNodeTexNoise");a.inputs["Scale"].default_value=scale;a.inputs["Detail"].default_value=detail;l.new(vec,a.inputs["Vector"]);return a.outputs["Fac"]
    def mathnode(op,a,b):
        q=n.new("ShaderNodeMath");q.operation=op
        for z,v in enumerate((a,b)):
            if isinstance(v,(float,int)):q.inputs[z].default_value=v
            else:l.new(v,q.inputs[z])
        return q.outputs[0]
    def ramp(src,stops):
        q=n.new("ShaderNodeValToRGB");cr=q.color_ramp
        for i,(p,c) in enumerate(stops):
            e=cr.elements[i] if i<2 else cr.elements.new(p);e.position=p;e.color=c
        l.new(src,q.inputs[0]);return q.outputs[0]
    def rgb(c):return (*srgb(c),1)
    v=attribute("advect").outputs["Vector"]; aer=attribute("aeration").outputs["Fac"]; muddy=attribute("muddy").outputs["Fac"]; opacity=attribute("opacity").outputs["Fac"]
    large=noise(v,.95,2.0); small=noise(v,5.0,2.2)
    earth=ramp(large,[(.08,rgb("#624329")),(.92,rgb("#B38C5F")),(.48,rgb("#8D633F"))])
    lake=ramp(large,[(.12,rgb("#264D49")),(.87,rgb("#78908A")),(.50,rgb("#456A61"))])
    base=n.new("ShaderNodeMixRGB");l.new(muddy,base.inputs[0]);l.new(lake,base.inputs[1]);l.new(earth,base.inputs[2])
    # Smooth threshold, elongated by the material coordinates, and lower-fall
    # mask. There are no overlay foam meshes.
    f=mathnode("MULTIPLY",aer,mathnode("ADD",mathnode("MULTIPLY",large,.72),mathnode("MULTIPLY",small,.28)))
    mask=ramp(f,[(.19,(0,0,0,1)),(.60,(.94,.94,.94,1)),(.38,(.24,.24,.24,1))])
    mix=n.new("ShaderNodeMixRGB");l.new(mask,mix.inputs[0]);l.new(base.outputs[0],mix.inputs[1]);mix.inputs[2].default_value=rgb("#DAD4BE");l.new(mix.outputs[0],bs.inputs["Base Color"])
    l.new(mathnode("ADD",mathnode("ADD",.065,mathnode("MULTIPLY",mathnode("SUBTRACT",1.,muddy),.29)),mathnode("MULTIPLY",aer,.30)),bs.inputs["Roughness"])
    bump=n.new("ShaderNodeBump");bump.inputs["Distance"].default_value=.036
    l.new(mathnode("ADD",.06,mathnode("MULTIPLY",aer,.23)),bump.inputs["Strength"]);l.new(small,bump.inputs["Height"]);l.new(bump.outputs[0],bs.inputs["Normal"])
    l.new(opacity,bs.inputs["Alpha"])
    bs.inputs["IOR"].default_value=1.333;bs.inputs["Specular IOR Level"].default_value=.65
    return m


def wet_soil(soil):
    m=soil.copy();m.name="compacted earth wet above flood line"
    n=m.node_tree.nodes;l=m.node_tree.links;bs=n.get("Principled BSDF")
    a=n.new("ShaderNodeAttribute");a.attribute_name="wetness"
    mix=n.new("ShaderNodeMixRGB");mix.blend_type="MULTIPLY"
    l.new(a.outputs["Fac"],mix.inputs[0]);l.new(bs.inputs["Base Color"].links[0].from_socket,mix.inputs[1]);mix.inputs[2].default_value=(.34,.28,.23,1)
    l.new(mix.outputs[0],bs.inputs["Base Color"])
    rough=n.new("ShaderNodeMapRange");rough.inputs["To Min"].default_value=.93;rough.inputs["To Max"].default_value=.40
    l.new(a.outputs["Fac"],rough.inputs["Value"]);l.new(rough.outputs[0],bs.inputs["Roughness"])
    return m


def front_x(t):return 17+76*smooth(23,33,t)


def head(t,x,level,center,bed):
    x=np.asarray(x)
    fall=smoothstep(-4.4,13.5,x)**1.20
    toe=valley_height(x,center(x))+.38+.82*smooth(23,27,t)*np.exp(-((x-14)/12)**2)
    h=level*(1-fall)+toe*fall
    # At opening, the remaining inclined bed is higher than the freely
    # falling envelope. Let a thin attached stream ride over it until erosion
    # lowers the bed. This prevents an isolated toe puddle below a dry gap.
    if t<26 and t>=23:
        bcenter=bed(t,x,center(x))
        contact=smoothstep(-4.4,-.8,x)*(1-smoothstep(12,17,x))
        h+=contact*np.maximum(0,bcenter+.14-h)
    # A shallow rolling front, with a round raised bore just behind it.
    front=front_x(t); d=front-x
    tail=smoothstep(0,5,d)
    h=np.where(x>20,valley_height(x,center(x))+(h-valley_height(x,center(x))+.76*np.exp(-((d-3.1)/2.0)**2))*tail,h)
    return h


def surface_geometry(t,level,shore,center,bed):
    xs=np.unique(np.r_[np.linspace(-260,-42,50),np.linspace(-42,shore-6,54),np.linspace(shore-6,18,154),np.linspace(18,front_x(t),120)])
    u=np.linspace(-1,1,73); X=np.broadcast_to(xs,(len(u),len(xs)))
    c=center(xs); h=head(t,xs,level,center,bed)
    # Intersect the embankment's actual section with the free surface (both
    # banks independently); a small buried overlap suppresses black seams.
    bounds=[]
    for sign in (-1,1):
        lo=np.zeros_like(xs);hi=breach_width(t,xs)*1.7+.25
        for _ in range(14):
            mid=(lo+hi)/2
            live=bed(t,xs,c+sign*mid)<h+.055
            lo=np.where(live,mid,lo);hi=np.where(live,hi,mid)
        bank=(lo+hi)/2+.035
        convergence=smoothstep(shore-3,shore+2,xs)
        bank=75*(1-convergence)+bank*convergence
        # Smooth asymmetrical floodplain margin, tapered at a moving front.
        downstream=(5.1+10.1*smooth(23,33,t)*smoothstep(13,46,xs))*(.93+.08*np.sin(xs*.19+sign)+.05*np.sin(xs*.67))
        downstream*=np.sqrt(np.clip((front_x(t)-xs)/8,0,1))
        # Blend throat and floodplain widths, with no visible hard shoulder.
        blend=smoothstep(11,19,xs)
        bounds.append(np.maximum(.06,bank*(1-blend)+downstream*blend))
    width=np.where(u[:,None]<0,bounds[0],bounds[1]);Y=c+u[:,None]*width
    # Lobed leading bore, not a straight cap. Advancing edge remains the
    # centerline front; off-axis lobes lag by an irregular small distance.
    delay=(np.abs(u[:,None])**1.7)*(2.0+.85*np.sin(u[:,None]*15+t*.65))
    X=X-delay*smoothstep(front_x(t)-10,front_x(t),X)
    b=bed(t,X,Y); edge=np.clip((1-np.abs(u[:,None]))*4.5,0,1)
    mud=smoothstep(shore-8,.8,X)
    aer=smoothstep(0.5,12,X)*(.45+.5*np.exp(-((X-13)/10)**2))
    aer*=.78+.22*edge
    aer*=smooth(23,26,t)
    aer*=smoothstep(0,2,front_x(t)-X)
    aer=np.maximum(aer,.92*np.exp(-((front_x(t)-X-3.3)/1.35)**2)*smoothstep(22,30,X))
    flare=smoothstep(-2,12,X)*(1-smoothstep(22,45,X))
    ripple=(.025+.16*flare)*np.sin(X*.97-Y*.54-t*8)+.07*flare*np.sin(X*2.9+Y*1.1-t*13)+.039*flare*np.sin(X*5.7-Y*2.4-t*19)
    H=head(t,X,level,center,bed)+edge*ripple
    if 23<=t<26:
        attached=(X>-.8)&(X<np.minimum(19.,front_x(t)-.8))&(edge>.65)
        H=np.where(attached,np.maximum(H,b+.22),H)
    # In the gorge the water meets/overlaps soil. Away from it, the margin
    # gently drops into the terrain instead of exposing a vertical water wall.
    floorblend=smoothstep(9.5,19,X)
    H=H*(1-floorblend*(1-edge))+ (b-.045)*floorblend*(1-edge)
    H=np.where(X>19,np.maximum(H,b-.055),H)
    H=np.where(X>=front_x(t)-.01,b-.05,H)
    # Shallow translucent water over the floodplain margin blends with
    # ground; the main sheet stays opaque sediment-laden water.
    opacity=1-floorblend*(1-edge**.65)
    opacity*=1-smoothstep(front_x(t)-1.8,front_x(t),X)*smoothstep(20,26,X)
    return X,Y,H,aer,mud,opacity


def wet_bank(t,embankment,level,center,bed,mat):
    if t<23:return
    for ob in embankment:
        if ob.name!="compacted embankment":continue
        v=np.array([p.co[:] for p in ob.data.vertices]);x,y,z=v.T
        h=head(t,x,level,center,bed)
        d=z-h
        # Only stain above/near the water line, restrained to the torn channel.
        w=np.exp(-np.maximum(d,0)**2/.88)*smoothstep(0.03,.55,d+0.14)
        w*=1-np.clip((np.abs(y-center(x))/breach_width(t,x)-1.02)/.63,0,1)**2
        w*=smoothstep(-8,-3,x)
        attr(ob,"wetness",w);ob.data.materials.clear();ob.data.materials.append(mat)


def mist_material():
    m=bpy.data.materials.new("fine impact mist volume");m.use_nodes=True
    n=m.node_tree.nodes;l=m.node_tree.links;n.clear()
    out=n.new("ShaderNodeOutputMaterial");vol=n.new("ShaderNodeVolumePrincipled")
    vol.inputs["Color"].default_value=(.72,.69,.61,1);vol.inputs["Anisotropy"].default_value=.35
    geo=n.new("ShaderNodeTexCoord");sep=n.new("ShaderNodeVectorMath");sep.operation="DISTANCE"
    l.new(geo.outputs["Generated"],sep.inputs[0]);sep.inputs[1].default_value=(.5,.5,.5)
    fade=n.new("ShaderNodeMapRange");fade.clamp=True;fade.interpolation_type="SMOOTHERSTEP";fade.inputs["From Min"].default_value=.07;fade.inputs["From Max"].default_value=.49;fade.inputs["To Min"].default_value=.46;fade.inputs["To Max"].default_value=0
    l.new(sep.outputs["Value"],fade.inputs["Value"])
    noise=n.new("ShaderNodeTexNoise");noise.inputs["Scale"].default_value=5;noise.inputs["Detail"].default_value=2;l.new(geo.outputs["Generated"],noise.inputs["Vector"])
    mul=n.new("ShaderNodeMath");mul.operation="MULTIPLY";l.new(fade.outputs[0],mul.inputs[0]);l.new(noise.outputs["Fac"],mul.inputs[1]);l.new(mul.outputs[0],vol.inputs["Density"]);l.new(vol.outputs[0],out.inputs["Volume"]);return m


def mist_box(name,loc,scale,mat):
    # True soft volumetric cloud, not a white polygon or billboard.
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc)
    o=bpy.context.object;o.name=name;o.scale=scale;assign(o,mat);return o


def debris_wood(t,front,center,bed,mat):
    rng=np.random.default_rng(411);vs=[];fs=[]
    def branch(a,b,r):
        a=np.asarray(a);b=np.asarray(b);d=b-a;d/=np.linalg.norm(d)
        e=np.cross(d,[0,0,1.]);e/=max(1e-6,np.linalg.norm(e));f=np.cross(d,e);k=len(vs)
        for p,rad in ((a,r),(b,r*.64)):
            vs.extend((p+rad*(e*np.cos(q*math.pi/3)+f*np.sin(q*math.pi/3))).tolist() for q in range(6))
        fs.extend((k+q,k+(q+1)%6,k+6+(q+1)%6,k+6+q) for q in range(6))
        fs.extend([(k,k+1,k+2,k+3,k+4,k+5),(k+11,k+10,k+9,k+8,k+7,k+6)])
    for i in range(15):
        born=rng.uniform(25,31);age=t-born
        if age<0:continue
        x= min(front-3.7,18+age*rng.uniform(4,8)+rng.uniform(0,12))
        y=center(x)+rng.uniform(-6,6);z=bed(t,x,y)+.57
        angle=rng.uniform(0,6.28)+age*.33;d=np.array([math.cos(angle),math.sin(angle),.06])
        a=np.array([x,y,z]);b=a+d*rng.uniform(1.3,3.7);branch(a,b,.082)
        for f in (.35,.68):
            p=a+(b-a)*f;side=np.array([-d[1],d[0],.15])*rng.choice([-1,1])
            branch(p,p+side*rng.uniform(.4,1.2),.043)
    if not vs:return None
    return assign(mesh_object("broken branches carried by runoff",vs,fs),mat)


def flood(t,level,shore,mud,foam,soil,center,bed,mist=None,wood=None):
    if t<23:return []
    X,Y,H,aer,muddy,opacity=surface_geometry(t,level,shore,center,bed)
    ob=grid("continuous fluid surface with embedded foam",X,Y,H,mud,True)
    # Stretched coordinates in the direction of flow; higher speed at the foot.
    adv=np.stack((X*(.67-.15*muddy)-t*(.08+2.32*muddy),Y*(.65+1.45*muddy),H*.32),axis=-1)
    attr(ob,"advect",adv,"FLOAT_VECTOR");attr(ob,"aeration",aer);attr(ob,"muddy",muddy);attr(ob,"opacity",opacity)
    objs=[ob];rng=np.random.default_rng(715)
    def surf(x,y):
        i=int(np.clip(np.searchsorted(X[0],x),0,X.shape[1]-1))
        return float(np.interp(y,Y[:,i],H[:,i]))
    # Fine round droplets use analytic shutter-length elongation along
    # velocity. The majority originate at the impinging foot, not high in the gap.
    positions=[];sizes=[];directions=[]
    amount=smooth(23,27,t)
    for k in range(680):
        age=((t*rng.uniform(.9,2)+rng.random())%1)*.48
        x0=rng.normal(12,3.2) if k%5 else rng.uniform(-1,10)
        y0=center(x0)+rng.normal(0,1.65);vx=rng.uniform(3,9);vy=rng.normal(0,2.1);vz=rng.uniform(1.1,4.7)
        x=x0+age*vx;y=y0+age*vy;z=surf(x0,y0)+.09+vz*age-5.5*age*age
        if z<=surf(x,y)+.03 or rng.random()>amount:continue
        r=rng.uniform(.008,.028);positions.append((x,y,z));sizes.append((r,r,r+rng.uniform(.014,.055)));directions.append((vx,vy,vz-11*age))
    drops=rounded_batch("tiny round shutter-streaked spray",positions,sizes,foam,23,rings=3,segments=6,rough=0.,directions=directions)
    if drops:objs.append(drops)
    # Pieces slide off a widening bank before accelerating into the stream.
    rocks=[];rs=[]; impact_p=[]; impact_s=[]; impact_d=[]; rng=np.random.default_rng(885)
    for k in range(54):
        born=rng.uniform(23.4,32.3);age=t-born
        if age<0 or age>1.55:continue
        sign=rng.choice((-1,1));x0=rng.uniform(-1,6);x=x0+age*rng.uniform(1.0,3.2)
        y=center(x)+sign*(breach_width(born,x0)*rng.uniform(.94,1.22)-age*rng.uniform(.5,1.75))
        z=bed(born,x0,center(x0)+sign*breach_width(born,x0)*1.18)-.3-3.8*age*age
        s=rng.uniform(.12,.46);sc=(s,s*rng.uniform(.6,1),s*rng.uniform(.6,1))
        h=surf(x,y)
        if z>=h-.18:
            rocks.append((x,y,z));rs.append(sc)
        elif z>h-1.7:
            for j in range(16):
                rr=np.random.default_rng(885+k*31+j)
                a=rr.uniform(0,6.28); speed=rr.uniform(.8,3.0)
                aa=min(.24,max(0,(h-z)/7))
                dx,dy=math.cos(a)*speed,math.sin(a)*speed
                impact_p.append((x+aa*dx,y+aa*dy,h+.04+aa*3-4.9*aa*aa))
                r=rr.uniform(.012,.028);impact_s.append((r,r,r+.018));impact_d.append((dx,dy,2.5))
    clods=rounded_batch("sliding irregular bank clods",rocks,rs,soil,43,rings=4,segments=8,rough=.21)
    if clods:objs.append(clods)
    imp=rounded_batch("fine droplets from sliding bank impacts",impact_p,impact_s,foam,64,rings=3,segments=6,rough=0.,directions=impact_d)
    if imp:objs.append(imp)
    if mist and amount>.12:
        for dx,dy,z,s in ((11,0,.65,1),(15,-.8,.65,.8),(18,.7,.55,.65)):
            xx=dx+.5*math.sin(t*2+dx);yy=center(xx)+dy
            objs.append(mist_box("diffuse spray at hydraulic impact",(xx,yy,surf(xx,yy)+z),(7*s,5*s,2.4*s*amount),mist))
    if wood:
        tree=debris_wood(t,front_x(t),center,bed,wood)
        if tree:objs.append(tree)
    return objs
