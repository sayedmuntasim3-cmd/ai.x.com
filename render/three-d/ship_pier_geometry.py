"""Metre-scale topology and time-compressed illustrative motion, not a failure solver.
Coordinates: bridge across X, vessel advances in +Y, impacted pier at X=0.
No event clock, ship speed, impact force, or exact historical trajectory claimed.
"""
import math

def ease(a,b,t):
    q=max(0,min(1,(t-a)/(b-a)));return q*q*(3-2*q)

def layout(s):
    b=s["bridge"];L=b["spanM"];A=b["sideSpanM"]; h=b["clearanceM"]+2.6
    if b["type"]=="continuous-through-truss":
        spans=[(-L-A,-L,"through",True,0.55),(-L,0,"arch",True,0.),(0,A,"through",True,.2)]
        piers=[(-L-A,"two-column"),(-L,b["pier"]),(0,b["pier"]),(A,"two-column")]
        channel=-L/2
    else:
        C=b["cantileverM"];S=b["suspendedM"];D=b["deckTrussM"]
        spans=[(-2*A-L,-A-L,"through",False,0),(-A-L,-A-L+C,"cantilever",False,0),(-A-L+C,-A-C,"suspended",True,.7),(-A-C,-A,"cantilever",True,.35),(-A,0,"through",True,.15),(0,D,"deck-truss",True,0)]
        piers=[(-2*A-L,"two-column"),(-A-L,"two-column"),(-A,"two-column"),(0,b["pier"]),(D,"two-column")]
        channel=-A-L/2
    left=spans[0][0];right=spans[-1][1]
    # Exact report lengths for main spans, normalized repetitive approach bays.
    # Approach count/height varies from this simplified bridge and is not evidence.
    for direction in (-1,1):
        x=left if direction<0 else right
        target=channel+direction*b["totalM"]/2
        while (target-x)*direction>1:
            nxt=x+direction*min(b["approachSpanM"],abs(target-x))
            lo,hi=sorted((x,nxt))
            spans.append((lo,hi,"girder",False,0))
            piers.append((nxt,"two-column"))
            x=nxt
    return dict(spans=spans,piers=piers,channel=channel,deckZ=h,left=channel-b["totalM"]/2,right=channel+b["totalM"]/2)

def ship_pose(s,t):
    """Bow position, not a measured ship track; monotonic forward travel."""
    l=s["ship"]["lengthM"];b=s["ship"]["breadthM"];p=s["bridge"]["pierWidthM"]
    # Camera time is explanatory: the approach is compressed, then contact
    # is held in slow motion. It continues moving after contact and slows.
    x=layout(s)["channel"]*.75*(1-ease(0,10.8,t))
    if t<12.9:
        y=-p*.62-l*.48*(1-t/12.9)
    else:
        q=max(0,t-12.9)
        y=-p*.62+l*.21*(1-math.exp(-q/8.0))
    # Bow steers slightly toward the channel side after impact, not a bounce.
    x-=.12*b*ease(14,30,t)
    yaw=-.35*(1-ease(0,11,t))+.07*ease(15,30,t)
    return x,y,yaw

def state(s,t):
    # Stage: contact, brittle frame fracture, loss of bearing, slow motion
    # descent then water impact. These are explanatory beats, not event time.
    contact=ease(12.9,16.8,t)
    fracture=ease(15.0,20.1,t)
    deck=ease(20.0,27.5,t)
    return dict(contact=contact,fracture=fracture,deck=deck,ship=ship_pose(s,t))

def span_motion(s,span,t):
    a,b,kind,falls,delay=span
    if not falls:return (0.,0.,0.,0.)
    h=layout(s)["deckZ"]
    q=ease(18.0+delay*3,27.4+delay,t)
    # Connected deck dips toward lost bearing first, then falls and rotates.
    sign=1 if (a+b)/2<0 else -1
    drop=(h+1.5)*q
    # The central span lies partly across the bow at the end; no car is on it.
    if s["bridge"]["type"]=="continuous-through-truss" and kind=="arch":
        drop=(h-5)*q
    angle=sign*.12*math.sin(math.pi*q)-sign*.075*q*q if kind=="arch" else sign*.12*math.sin(math.pi*q)+sign*.035*q
    roll=(1.22 if sign>0 else -1.18)*q
    return (drop,angle,roll,q)
