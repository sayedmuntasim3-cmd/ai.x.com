"""Opt-in, source-backed standalone sequence. Unknown combinations reject."""
import math
SHOTS=("whole","off-channel","contact","pier-failure","deck-drop","gap")
BRIDGES={
 "continuous-through-truss":("four-column-rigid-frame","containership",(
 "A containership left the navigational channel and struck a supporting concrete pier.",
 "The impact exceeded the lateral capacity of the pier columns, removing support from the continuous through-truss.",
 "The supported spans collapsed and portions fell onto the ship and into the water.")),
 "cantilever-through-truss":("two-column-anchor","bulk-carrier",(
 "A bulk carrier left the navigational channel and struck a concrete anchor pier.",
 "The impacted and opposite column failed, removing support from the deck truss and cantilever anchor arm.",
 "The affected cantilever arm and suspended span fell; the opposite cantilever stayed largely upright."))
}
BASE=("spanM","sideSpanM","clearanceM","totalM","channelM","deckWidthM","pierWidthM","approachSpanM")
VESSEL=("lengthM","breadthM","draftM","freeboardM")
EXTRA=("cantileverM","suspendedM","deckTrussM")
def validate(s):
    if (s.get("kind"),s.get("part"),s.get("cause"),s.get("schematic")) != ("ship striking bridge pier","bridge pier and supported spans","vessel impact removes support",True):
        raise ValueError("fallback: unsupported ship/pier mechanism or missing schematic qualifier")
    b=s.get("bridge",{});v=s.get("ship",{});k=b.get("type")
    if k not in BRIDGES:raise ValueError("fallback: unsupported bridge topology")
    pier,ship,facts=BRIDGES[k]
    if (b.get("pier"),v.get("type"))!=(pier,ship) or not all(f in s.get("facts",[]) for f in facts):
        raise ValueError("fallback: missing mechanism/topology evidence")
    src=s.get("dimensionSources",{})
    for data,keys in ((b,BASE+(EXTRA if k=="cantilever-through-truss" else ())), (v,VESSEL)):
        for field in keys:
            value=data.get(field)
            if not isinstance(value,(float,int)) or isinstance(value,bool) or not math.isfinite(value) or value<=0 or not isinstance(src.get(field),str) or not src[field].strip():
                raise ValueError("fallback: missing dimension/source "+field)
    if not (v["lengthM"]>3*v["breadthM"] and b["spanM"]>b["channelM"] and b["totalM"]>b["spanM"]+2*b["sideSpanM"] and b["clearanceM"]>v["freeboardM"]):
        raise ValueError("fallback: inconsistent structure proportions")
    if k=="cantilever-through-truss" and abs(b["spanM"]-2*b["cantileverM"]-b["suspendedM"])>.05:
        raise ValueError("fallback: inconsistent cantilever lengths")
    if tuple(x.get("id") for x in s.get("shots",[]))!=SHOTS or any(x.get("seconds")!=5.5 for x in s["shots"]):
        raise ValueError("fallback: unsupported shot schedule")
