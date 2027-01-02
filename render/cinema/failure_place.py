"""Reusable normalized landscape, daylight, material and particulate helpers.

The valley is an illustrative place, not mapped topography. Everything is
procedural/offline, created once for each cut mode. Dynamic water/spray is
batched in meshes so the free CPU renderer is not rebuilding hundreds of
objects per image. The camera-distance tint is an inexpensive aerial
perspective approximation; it is not meteorological data.
"""
import math
import numpy as np
import bpy
from mathutils import Vector
from build_scene import mesh_object, assign, material, srgb


def smoothstep(a,b,x):
    u=np.clip((x-a)/(b-a),0.,1.)
    return u*u*(3-2*u)


def river_center(x):
    x=np.asarray(x)
    d=np.maximum(x-16,0)
    return -.4+3.6*np.sin(d*.045)+.027*d


def valley_height(x,y):
    """Terrain rising into the two abutments, and a sinuous downstream floor."""
    x,y=np.broadcast_arrays(np.asarray(x,float),np.asarray(y,float))
    d=np.abs(y-river_center(x))
    # Narrow at the dam, broader into the downstream floodplain.
    base=-.23-.012*np.maximum(x-16,0)
    shoulder=12.4+2.8*np.sin(x*.037)**2+5*smoothstep(20,75,x)
    slope=np.maximum(d-shoulder,0)
    hills=1.25*slope/(1+slope*.018)
    broad=(2.8*np.sin(x*.047+y*.029)+2.1*np.sin(x*.117-y*.071)+.65*np.sin(x*.21+y*.41))
    rough=(.48*np.sin(x*.71+y*.43)+.42*np.sin(x*.29-y*.93)+.38*np.sin(x*.93+y*.75))
    return base+hills+(broad+rough)*smoothstep(11,30,d)+.15*np.sin(x*.26)*np.cos(y*.4)


def camera_haze(mat, colour=(.43,.56,.65), near=55, far=210):
    """Mix distant terrain toward the same cool haze as the daylight sky."""
    n=mat.node_tree.nodes; l=mat.node_tree.links
    bs=n.get("Principled BSDF")
    out=n.get("Material Output")
    if not bs or not out: return mat
    camera=n.new("ShaderNodeCameraData")
    rng=n.new("ShaderNodeMapRange"); rng.clamp=True; rng.interpolation_type="SMOOTHERSTEP"
    rng.inputs["From Min"].default_value=near; rng.inputs["From Max"].default_value=far
    rng.inputs["To Min"].default_value=0; rng.inputs["To Max"].default_value=.76
    l.new(camera.outputs["View Distance"],rng.inputs["Value"])
    # Blend the lit surface with a low-level distance tint, not a white billboard.
    em=n.new("ShaderNodeEmission"); em.inputs["Color"].default_value=(*colour,1); em.inputs["Strength"].default_value=.7
    mix=n.new("ShaderNodeMixShader"); l.new(rng.outputs["Result"],mix.inputs[0]); l.new(bs.outputs[0],mix.inputs[1]); l.new(em.outputs[0],mix.inputs[2]); l.new(mix.outputs[0],out.inputs["Surface"])
    return mat


def noise_material(name, colors, scale=1.0, rough=.8, bump=.07, layered=False, haze=False):
    """Earth/stone with large mottling, fine grains, and optional compaction strata."""
    m=material(name,colors[0],rough=rough)
    n=m.node_tree.nodes; l=m.node_tree.links; bs=n.get("Principled BSDF")
    pos=n.new("ShaderNodeNewGeometry").outputs["Position"]
    noise=n.new("ShaderNodeTexNoise"); noise.inputs["Scale"].default_value=scale; noise.inputs["Detail"].default_value=3.2
    l.new(pos,noise.inputs["Vector"])
    ramp=n.new("ShaderNodeValToRGB"); cr=ramp.color_ramp
    cr.elements[0].position=.12; cr.elements[0].color=(*srgb(colors[0]),1)
    cr.elements[1].position=.85; cr.elements[1].color=(*srgb(colors[-1]),1)
    for k,c in enumerate(colors[1:-1],1): cr.elements.new(.12+.73*k/(len(colors)-1)).color=(*srgb(c),1)
    l.new(noise.outputs["Fac"],ramp.inputs[0])
    base=ramp.outputs[0]
    if layered:
        # Bands are in the vertical coordinate, with jittered interbeds; no claim
        # that a specific real dam had these layers.
        sep=n.new("ShaderNodeSeparateXYZ"); l.new(pos,sep.inputs[0])
        mul=n.new("ShaderNodeMath"); mul.operation="MULTIPLY"; l.new(sep.outputs["Z"],mul.inputs[0]); mul.inputs[1].default_value=2.5
        detail=n.new("ShaderNodeMath"); detail.operation="MULTIPLY"; l.new(noise.outputs["Fac"],detail.inputs[0]); detail.inputs[1].default_value=.7
        add=n.new("ShaderNodeMath"); add.operation="ADD"; l.new(mul.outputs[0],add.inputs[0]); l.new(detail.outputs[0],add.inputs[1])
        wave=n.new("ShaderNodeMath"); wave.operation="PINGPONG"; l.new(add.outputs[0],wave.inputs[0]); wave.inputs[1].default_value=.5
        strata=n.new("ShaderNodeValToRGB"); strata.color_ramp.elements[0].color=(.35,.31,.25,1); strata.color_ramp.elements[0].position=.04
        strata.color_ramp.elements[1].color=(.94,.88,.76,1); strata.color_ramp.elements[1].position=.38
        l.new(wave.outputs[0],strata.inputs[0])
        mix=n.new("ShaderNodeMixRGB"); mix.blend_type="MULTIPLY"; mix.inputs[0].default_value=.64
        l.new(base,mix.inputs[1]); l.new(strata.outputs[0],mix.inputs[2]); base=mix.outputs[0]
    # Small grain / stone bump separate from the landscape colour.
    grain=n.new("ShaderNodeTexNoise"); grain.inputs["Scale"].default_value=15 if layered else 7
    grain.inputs["Detail"].default_value=2; l.new(pos,grain.inputs["Vector"])
    b=n.new("ShaderNodeBump"); b.inputs["Strength"].default_value=.38; b.inputs["Distance"].default_value=bump
    l.new(grain.outputs["Fac"],b.inputs["Height"]); l.new(b.outputs[0],bs.inputs["Normal"])
    l.new(base,bs.inputs["Base Color"])
    if haze: camera_haze(m)
    return m


def daylight():
    """Directional daylight and a physically motivated sky, no external HDRI."""
    sc=bpy.context.scene
    w=bpy.data.worlds.new("daylight with atmospheric horizon"); w.use_nodes=True
    n=w.node_tree.nodes; l=w.node_tree.links; bg=n.get("Background")
    sky=n.new("ShaderNodeTexSky"); sky.sky_type="NISHITA"; sky.sun_elevation=math.radians(37); sky.sun_rotation=math.radians(145)
    sky.sun_disc=False; sky.air_density=1.0; sky.dust_density=1.25; sky.ozone_density=1.0
    l.new(sky.outputs["Color"],bg.inputs["Color"]); bg.inputs["Strength"].default_value=.33
    sc.world=w
    d=bpy.data.lights.new("afternoon sun","SUN"); d.energy=2.8; d.angle=math.radians(3.5); d.color=(1,.92,.78)
    o=bpy.data.objects.new("afternoon sun",d); sc.collection.objects.link(o)
    o.rotation_euler=Vector((.42,.62,-.64)).to_track_quat("-Z","Y").to_euler()


def grid(name,X,Y,Z,mat,smooth=False,wet=None):
    r,c=Z.shape
    vs=np.stack((X,Y,Z),axis=-1).reshape(-1,3).tolist()
    fs=[(j*c+i,j*c+i+1,(j+1)*c+i+1,(j+1)*c+i) for j in range(r-1) for i in range(c-1) if wet is None or bool(wet[j,i] and wet[j,i+1] and wet[j+1,i] and wet[j+1,i+1])]
    ob=assign(mesh_object(name,vs,fs),mat)
    if smooth:
        for p in ob.data.polygons:p.use_smooth=True
    return ob


def landscape(mat,cut=False,section_mat=None):
    # Higher resolution close to the structure; large outskirts provide horizon.
    xs=np.unique(np.r_[np.linspace(-260,-65,24),np.linspace(-65,65,110),np.linspace(65,260,28)])
    ys=np.unique(np.r_[np.linspace(-180,-32,24),np.linspace(-32,32,85),np.linspace(32,180,24)])
    if cut: ys=ys[ys>=0]
    X,Y=np.meshgrid(xs,ys); Z=valley_height(X,Y)
    out=[grid("valley ground to horizon",X,Y,Z,mat,True)]
    if cut:
        # Section ground is exposed at y=0 only, terminating at a lower,
        # continuous foreground excavation plane rather than a floating block.
        front=valley_height(xs,np.zeros_like(xs))
        vs=[(float(x),-.08,float(h)) for x,z in zip(xs,front) for h in (-3.,z)]
        fs=[(2*i,2*i+2,2*i+3,2*i+1) for i in range(len(xs)-1)]
        out.append(assign(mesh_object("cut foundation",vs,fs),section_mat or mat))
        X,Y=np.meshgrid(xs,np.linspace(-180,0,8))
        out.append(grid("section apron",X,Y,np.full_like(X,-3.),mat))
    return out


def multi_facets(name,positions,sizes,mat,seed=0):
    """Batched irregular octahedra for airborne soil, stones and water drops."""
    g=np.random.default_rng(seed); vs=[]; fs=[]
    base=np.asarray([(1,0,0),(-1,0,0),(0,1,0),(0,-1,0),(0,0,1),(0,0,-1)],float)
    faces=[(0,2,4),(2,1,4),(1,3,4),(3,0,4),(2,0,5),(1,2,5),(3,1,5),(0,3,5)]
    for p,s in zip(positions,sizes):
        if np.isscalar(s): s=(s,s,s)
        v=base*np.asarray(s)*g.uniform(.8,1.22,(6,1))+np.asarray(p)
        k=len(vs); vs.extend(v.tolist()); fs.extend(tuple(k+i for i in f) for f in faces)
    if not vs:return None
    return assign(mesh_object(name,vs,fs),mat)


def trees(leaf,trunk,cut=False):
    """Hand-free, seed-repeatable trees along terraces and outside floodway."""
    rng=np.random.default_rng(421); verts=[]; faces=[]; bark_v=[]; bark_f=[]
    for k in range(650):
        x=rng.uniform(-100,145); sign=1 if cut else rng.choice((-1,1))
        y=float(river_center(x))+sign*rng.uniform(12,43)
        if cut and y<0: continue
        z=float(valley_height(x,y))
        if x<16 and z<7.5:continue
        h=rng.uniform(.9,2.8); w=h*rng.uniform(.21,.36)
        # Trunk and three overlapping irregular tapered crowns. The assets
        # merely establish scale and vegetation, not a species identification.
        k0=len(bark_v); r=h*.035
        bark_v.extend([(x-r,y-r,z),(x+r,y-r,z),(x+r,y+r,z),(x-r,y+r,z),
                        (x-r,y-r,z+h*.85),(x+r,y-r,z+h*.85),(x+r,y+r,z+h*.85),(x-r,y+r,z+h*.85)])
        bark_f.extend(tuple(k0+i for i in f) for f in ((0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)))
        # Ragged clusters around the trunk, not stacked toy cones. Each tier
        # has independent boughs with varied tips and crown widths.
        for j in range(6):
            f=j/6; mid=z+h*(.22+.65*f); rad=w*(1-.76*f)*rng.uniform(.83,1.14)
            rot=rng.uniform(0,2*math.pi)
            for i in range(9):
                a=rot+2*math.pi*i/9+rng.uniform(-.15,.15)
                d=rad*rng.uniform(.74,1.25); ux,uy=math.cos(a),math.sin(a); sx,sy=-uy,ux
                q=len(verts); hq=h*(.13+.03*rng.random()); lateral=d*.28
                bx=x+ux*d*.17; by=y+uy*d*.17
                tx=x+ux*d; ty=y+uy*d
                verts.extend(((bx,by,mid-hq*.35),(tx,ty,mid-hq*.22+rng.uniform(-.09,.02)*h),
                              (x+ux*d*.65+sx*lateral,y+uy*d*.65+sy*lateral,mid),
                              (x+ux*d*.65-sx*lateral,y+uy*d*.65-sy*lateral,mid),
                              (x+ux*d*.38,y+uy*d*.38,mid+hq),(x+ux*d*.52,y+uy*d*.52,mid-hq*.6)))
                faces.extend(tuple(q+n for n in v) for v in ((0,2,4),(2,1,4),(1,3,4),(3,0,4),(2,0,5),(1,2,5),(3,1,5),(0,3,5)))

    crown=assign(mesh_object("irregular valley foliage",verts,faces),leaf)
    for f in crown.data.polygons:f.use_smooth=True
    return [crown,assign(mesh_object("tree trunks",bark_v,bark_f),trunk)]


def outcrops(mat,cut=False):
    """A sparse batch of terrain boulders on the valley shoulders."""
    g=np.random.default_rng(287); pos=[]; sizes=[]
    for i in range(170):
        x=g.uniform(-35,90); y=float(river_center(x))+g.choice((-1,1))*g.uniform(16,39)
        if cut and y<0:continue
        z=float(valley_height(x,y))
        if x<16 and z<6.8:continue
        r=g.uniform(.14,.65);pos.append((x,y,z+r*.08));sizes.append((r*1.15,r*.86,r*.64))
    ob=multi_facets("valley boulder outcrops",pos,sizes,mat,41)
    return [ob] if ob else []


def splash(t,amount,center,bed,foam_mat,soil_mat):
    """Ballistic water and soil fragments: one batched mesh per material.
    No claim to measured discharge, grain sizes, or velocities.
    """
    g=np.random.default_rng(584)
    drops=[]; scales=[]; rocks=[]; rock_scales=[]
    for i in range(540):
        phase=(t*g.uniform(.57,1.25)+g.random())%1
        x0=g.uniform(-1.0,12.0); y0=center(x0)+g.normal(0,1.3)
        age=phase*.65; vx=g.uniform(3,11); vy=g.normal(0,2.7); vz=g.uniform(2.3,7.2)
        x=x0+vx*age; y=y0+vy*age; z=bed(x0,y0)+.5+vz*age-8.0*age*age
        if z<=bed(x,y)+.03 or g.random()>amount: continue
        s=g.uniform(.035,.11)*amount
        drops.append((x,y,z)); scales.append((s*1.6,s*.8,s*.9))
    for i in range(80):
        born=21.6+g.uniform(0,6.0); age=t-born
        if age<0 or age>2.5:continue
        sign=g.choice((-1,1)); x=g.uniform(-2,4)+age*g.uniform(1.3,3)
        y=center(x)+sign*(g.uniform(1.4,4.8)-age*g.uniform(.22,1.05))
        z0=g.uniform(5.7,8.0); z=max(bed(x,y)+.12,z0-4.9*age*age)
        s=g.uniform(.12,.49); rocks.append((x,y,z)); rock_scales.append((s,s*.74,s*.61))
    return [o for o in (multi_facets("airborne water droplets",drops,scales,foam_mat,14),multi_facets("falling bank fragments",rocks,rock_scales,soil_mat,41)) if o is not None]

def water_material(name,colors,scale,rough,foam=False):
    m=noise_material(name,colors,scale,rough,.045)
    n=m.node_tree.nodes; l=m.node_tree.links; bs=n.get("Principled BSDF")
    if foam:
        # Foam mask travels with the animated mesh. At the steep fall and
        # impact it lights up irregular ridges, not line-graphics.
        attr=n.new("ShaderNodeAttribute"); attr.attribute_name="aeration"
        noise=n.new("ShaderNodeTexNoise"); noise.inputs["Scale"].default_value=5.5; noise.inputs["Detail"].default_value=3.6
        l.new(n.new("ShaderNodeNewGeometry").outputs["Position"],noise.inputs["Vector"])
        mul=n.new("ShaderNodeMath"); mul.operation="MULTIPLY"; l.new(attr.outputs["Fac"],mul.inputs[0]); l.new(noise.outputs["Fac"],mul.inputs[1])
        ramp=n.new("ShaderNodeValToRGB"); ramp.color_ramp.elements[0].position=.30; ramp.color_ramp.elements[0].color=(0,0,0,1)
        ramp.color_ramp.elements[1].position=.64; ramp.color_ramp.elements[1].color=(1,1,1,1); l.new(mul.outputs[0],ramp.inputs[0])
        original=bs.inputs["Base Color"].links[0].from_socket
        mix=n.new("ShaderNodeMixRGB"); l.new(ramp.outputs[0],mix.inputs[0]); l.new(original,mix.inputs[1]); mix.inputs[2].default_value=(*srgb("#EBE5D5"),1)
        l.new(mix.outputs[0],bs.inputs["Base Color"])
    # Wet glints without a solid mirror or cartoon cyan.
    bs.inputs["Specular IOR Level"].default_value=.35
    return m


def dust_cloud(t, origins, dust_mat, intensity=1., seed=47):
    """Optional dry-failure grit; same batched particle path as wet spray.

    origins: (birth seconds, (x,y,z), spread) entries. Do not apply a large
    dust cloud to a wet failure; the dam uses sediment, spray and bank clods.
    """
    g=np.random.default_rng(seed); positions=[]; sizes=[]
    for birth,origin,spread in origins:
        age=t-birth
        if age<0 or age>2.2:continue
        for _ in range(max(0,int(90*intensity))):
            direction=g.normal(0,1,3); direction[2]=abs(direction[2])*.55
            p=np.asarray(origin)+direction*spread*(.25+.9*age)-np.array((0,0,age*.08))
            r=g.uniform(.012,.055)*(1+.18*age); positions.append(p);sizes.append((r,r,r*.6))
    return multi_facets("dry failure grit",positions,sizes,dust_mat,seed)
