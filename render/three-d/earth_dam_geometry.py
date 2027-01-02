"""Reusable sectional geometry for an illustrative internal-erosion failure.

Coordinates are normalized drawing units, never surveyed dimensions. The
cavity advances from the downstream face back toward the impounded water.
This is a kinematic illustration, not a geotechnical or hydraulic simulator.
"""

import numpy as np
from build_scene import mesh_object, assign


def smooth(a, b, t):
    x = max(0., min(1., (t-a)/(b-a)))
    return x*x*(3-2*x)


def profile(x):
    return np.maximum(0., np.minimum(8., np.minimum((x+20)*.46, (16-x)*.60)))


def section(t, y, x):
    """Return top of embankment and front-face cavity limits."""
    top = profile(x)
    width = .7 + 5.8*smooth(21, 32, t)
    depth = smooth(21, 27, t)
    # Widening, irregular notch; no single block translating through the dam.
    notch = np.exp(-((y + .4 + .13*np.sin(x*.8))/width)**4)
    top = top*(1-depth*notch)
    front = 14 - 32*smooth(7, 22, t)
    roof = .10 + 1.65*smooth(10, 22, t)
    live = np.clip((x-front)/2.7, 0, 1)*smooth(6, 10, t)
    center = .75+.045*(14-x)
    low = np.maximum(.04, center-roof*live*.54)
    high = np.minimum(top, center+roof*live*.65)
    return top, low, np.maximum(low, high), live


def surface_mesh(name, xs, ys, heights, mat):
    verts = [(float(x),float(y),float(heights[j,i])) for j,y in enumerate(ys) for i,x in enumerate(xs)]
    n = len(xs)
    faces = [(j*n+i,j*n+i+1,(j+1)*n+i+1,(j+1)*n+i) for j in range(len(ys)-1) for i in range(n-1)]
    return assign(mesh_object(name, verts, faces), mat)


def embankment(t, cut, soil, face, rock):
    xs = np.linspace(-20,16,91)
    ys = np.linspace(0 if cut else -19,19,65)
    z = np.stack([section(t,y,xs)[0] for y in ys])
    # A small deterministic irregular surface, restrained at the cut face.
    z += np.minimum(z,.11)*np.sin(xs[None,:]*1.37+ys[:,None]*1.8)*np.sin(ys[:,None]*.91)*.43
    objs = [surface_mesh("compacted embankment",xs,ys,z,soil)]
    for y, zz in ((ys[0],z[0]),(ys[-1],z[-1])):
        if cut and y==0:
            _, low, high, live = section(t,y,xs)
            lo = np.minimum(zz,low)
            hi = np.minimum(zz,high)
            lo = np.where(live>0,lo,hi)
            # Front face has a genuine opening between lower and upper soil bands.
            for name, bot, top in (("lower cut earth",np.zeros_like(zz),lo),("upper cut earth",hi,zz)):
                vs=[(float(x),float(y),float(h)) for x,b,c in zip(xs,bot,top) for h in (b,c)]
                fs=[(2*i,2*i+2,2*i+3,2*i+1) for i in range(len(xs)-1)]
                objs.append(assign(mesh_object(name,vs,fs),face))
            # Dark interior closes the section at depth; exposed cavity lips have depth.
            for name, hh in (("cavity floor",lo),("cavity roof",hi)):
                vs=[(float(x),float(yy),float(h)) for x,h in zip(xs,hh) for yy in (0.,1.3)]
                fs=[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(xs)-1) if live[i]>.01 or live[i+1]>.01]
                if fs: objs.append(assign(mesh_object(name,vs,fs),face))
            vs=[(float(x),1.3,float(h)) for x,b,c in zip(xs,lo,hi) for h in (b,c)]
            fs=[(2*i,2*i+2,2*i+3,2*i+1) for i in range(len(xs)-1) if live[i]>.01 or live[i+1]>.01]
            if fs: objs.append(assign(mesh_object("shadowed cavity interior",vs,fs),rock))
        else:
            vs=[(float(x),float(y),float(h)) for x,a in zip(xs,zz) for h in (0.,a)]
            fs=[(2*i,2*i+2,2*i+3,2*i+1) for i in range(len(xs)-1)]
            objs.append(assign(mesh_object("end slope",vs,fs),soil))
    return objs
