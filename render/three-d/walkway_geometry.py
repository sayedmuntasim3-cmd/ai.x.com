"""Schematic suspended walkway connection, based on the documented two-channel
box beam and split hanger arrangement. Dimensions with evidence live in the
failure spec. Deformation/time are illustrative, not a capacity calculation.
"""
import math
import numpy as np
from mathutils import Vector
from build_scene import mesh_object, assign, box_mesh, cylinder_mesh, orient_between

SPAN=36.576
WIDTH=2.5146
BHEIGHT=.2032
ROD_RADIUS=.015875
OFFSET=.1016
BEAM_LENGTH=3.12
Z2=4.55
Z3=7.75
Z4=10.95
ROOF=15.24
ROD_Y=1.42


def ease(a,b,t):
    q=max(0.,min(1.,(t-a)/(b-a)));return q*q*(3-2*q)


def state(t):
    # Slow motion explanatory insert, not incident timings.
    lower_open=ease(17.3,23.7,t)
    upper_open=ease(23.5,27.0,t)
    pull=.34*ease(22.1,27.1,t)
    # Connection pulls through before the decks descend. Upper reaches lower;
    # combined decks then descend without elastic bounce.
    a=max(0.,min(1.,(t-27.5)/1.8))
    b=max(0.,min(1.,(t-29.3)/2.2))
    upper=pull+(Z4-Z2-.48-pull)*a*a+(Z2-.60)*b*b
    lower=(Z2-.60)*b*b
    return dict(lower_open=lower_open,upper_open=upper_open,upper_drop=upper,lower_drop=lower)


def solid(name,loc,size,mat):
    v,f=box_mesh(size);return assign(mesh_object(name,[(p[0]+loc[0],p[1]+loc[1],p[2]+loc[2]) for p in v],f),mat)


def cylinder(name,loc,radius,depth,mat,segments=24,inner=0):
    v,f=cylinder_mesh(radius,depth,segments,inner)
    ob=assign(mesh_object(name,v,f),mat);ob.location=loc
    for p in ob.data.polygons:
        if len(p.vertices)==4:p.use_smooth=segments>8
    return ob


def bar(name,a,b,r,mat,segments=16):
    ob=cylinder(name,(0,0,0),r,(Vector(b)-Vector(a)).length,mat,segments)
    orient_between(ob,a,b);return ob


def washer_nut(x,y,z,steel,nut,below=True):
    # Nut and washer are separate hollow solids. z is bearing interface.
    sign=-1 if below else 1
    w=cylinder("bearing washer",(x,y,z+sign*.006),.042,.012,steel,32,ROD_RADIUS+.001)
    n=cylinder("hexagonal threaded nut",(x,y,z+sign*.024),.030,.025,nut,6,ROD_RADIUS+.001)
    return [w,n]


def threads(x,y,z,mat,turns=8):
    # A restrained helical ridge on the exposed end; pitch is illustrative.
    v=[];f=[];r=ROD_RADIUS+.0004
    count=turns*20
    for j in range(count+1):
        a=j*math.pi/10; zz=z+j*.0034/20
        for dr,dz in ((0,-.0008),(.0012,0),(0,.0008)):
            v.append((x+(r+dr)*math.cos(a),y+(r+dr)*math.sin(a),zz+dz))
    for j in range(count):
        for k in range(2):
            i=j*3+k;f.append((i,i+1,i+4,i+3))
    return assign(mesh_object("visible helical thread",v,f),mat)


def flange(x,y,z,sign,top,progress,mat,rod_positions,failure_positions):
    """Solid channel flange with round seam notches and progressive bow/split.
    Each web and its two flanges forms an inward-facing C channel. No solid
    cube or fictitious connecting bolt through the middle.
    """
    ys=np.unique(np.r_[np.linspace(-BEAM_LENGTH/2,BEAM_LENGTH/2,90),
                       *[np.linspace(p-.12,p+.12,68) for p in rod_positions]])
    ys=ys[(ys>=-BEAM_LENGTH/2)&(ys<=BEAM_LENGTH/2)]
    hole=np.zeros_like(ys);deform=np.zeros_like(ys)
    for yc in rod_positions:
        hole=np.maximum(hole,np.sqrt(np.maximum(0.,(.0195)**2-(ys-yc)**2)))
    for yc in failure_positions:
        deform=np.maximum(deform,np.exp(-((ys-yc)/.065)**2))
    sep=.0018+hole+progress*.095*deform
    # Bearing force bends the inner edge up relative to the channel web.
    bow=progress*.072*deform
    side=.103
    sep=np.minimum(sep,side-.007)
    zz=z+(BHEIGHT/2 if top else -BHEIGHT/2)
    thick=.011
    verts=[]
    for yy,g,d in zip(ys,sep,bow):
        verts.extend(((x+sign*side,y+yy,zz),(x+sign*g,y+yy,zz+d),
                      (x+sign*side,y+yy,zz-thick),(x+sign*g,y+yy,zz+d-thick)))
    faces=[]
    for j in range(len(ys)-1):
        k=4*j;faces.extend(((k,k+4,k+5,k+1),(k+2,k+3,k+7,k+6),(k,k+2,k+6,k+4),(k+1,k+5,k+7,k+3)))
    faces.extend(((0,1,3,2),(len(verts)-4,len(verts)-2,len(verts)-1,len(verts)-3)))
    return assign(mesh_object(("upper" if top else "lower")+" channel flange",verts,faces),mat)


def box_beam(x,y,z,steel,weld,lower_open=0.,upper_open=0.,detail=False,section=False):
    obs=[]
    failure_positions=[-ROD_Y,ROD_Y]
    positions=failure_positions.copy()
    # Adjacent lower hanger offsets are shown on the upper connection.
    positions += [p+ (OFFSET if p<0 else -OFFSET) for p in positions]
    for sign in (-1,1):
        if section and sign==1:
            # Forensic cut face only: remove local near web to expose the rods
            # and bearing path, leaving the structural flanges in view.
            a,b=-1.16,1.56
            obs.append(solid("sectioned channel web",(x+sign*.097,y+(a+b)/2,z),(.012,b-a,BHEIGHT),steel))
        else:
            obs.append(solid("channel vertical web",(x+sign*.097,y,z),(.012,BEAM_LENGTH,BHEIGHT),steel))
        obs.append(flange(x,y,z,sign,False,lower_open,steel,positions,failure_positions))
        obs.append(flange(x,y,z,sign,True,upper_open,steel,positions,failure_positions))
    # Welded seam follows the two channel toes, leaving the rod openings.
    # Segments retreat around the documented bearing failure.
    ys=np.linspace(-BEAM_LENGTH/2,BEAM_LENGTH/2,130)
    for top,progress in ((False,lower_open),(True,upper_open)):
        runs=[];start=None
        for yy in ys:
            ok=all(abs(yy-p)>.027+(.065*progress if p in failure_positions else 0) for p in positions)
            if ok and start is None:start=yy
            if not ok and start is not None:
                if yy-start>.02:runs.append((start,yy-.01))
                start=None
        if start is not None:runs.append((start,ys[-1]))
        for a,b in runs:
            if b-a>.02:
                obs.append(solid("toe weld seam",(x,y+(a+b)/2,z+(BHEIGHT/2 if top else -BHEIGHT/2)+.002),(.012,b-a,.007),weld))
    return obs


def connection(x,y,z,t,steel,nut,weld,detail=True,section=False):
    """An upper rod with fixed nut BELOW the fourth-floor box beam, and offset
    lower rod retained ABOVE it. The beam descends past the fixed washer/nut;
    the upper rod does not snap or magically grow.
    """
    s=state(t);obs=[]
    beamz=z-s["upper_drop"]
    obs.extend(box_beam(x,y,beamz,steel,weld,s["lower_open"],s["upper_open"],detail,section))
    for side in (-1,1):
        a=y+side*ROD_Y;b=a-side*OFFSET
        # Upper rod fixed to roof. Original nut position is not translated.
        obs.append(bar("upper roof hanger", (x,a,z-BHEIGHT/2-.077),(x,a,ROOF),ROD_RADIUS,steel))
        obs.extend(washer_nut(x,a,z-BHEIGHT/2,steel,nut,True))
        if detail:obs.append(threads(x,a,z-BHEIGHT/2-.066,weld))
        # Lower rod and its top hex nut move with the upper box beam.
        obs.append(bar("offset lower hanger",(x,b,Z2-s["lower_drop"]-BHEIGHT/2-.07),(x,b,beamz+BHEIGHT/2+.067),ROD_RADIUS,steel))
        obs.extend(washer_nut(x,b,beamz+BHEIGHT/2,steel,nut,False))
        if detail:obs.append(threads(x,b,beamz+BHEIGHT/2+.015,weld))
    return obs
