"""Explicit fact gate for the two bridge-member sequences; not a story planner. Unknown combinations reject."""
import math

SHOTS = {"steel deck truss": ("whole", "joint", "load", "bow", "break", "fall"),
         "eyebar chain": ("whole", "joint", "load", "crack", "break", "fall")}
PART = {"steel deck truss": "gusset plate", "eyebar chain": "eyebar"}
CAUSE = {"steel deck truss": "gusset plate too thin", "eyebar chain": "cracked eyebar"}
FACTS = {
    "steel deck truss": ("The gusset plates at node U10 were half an inch thick and needed to be about an inch.",
                         "The plates bowed, the diagonal they held lost its support and the centre span came down."),
    "eyebar chain": ("A crack in the lower limb of the eye of one eyebar broke the eye.",
                     "The sister eyebar slipped off the pin and the bridge collapsed."),
}
NEEDS = {
    "steel deck truss": ("mainSpanM", "sideSpanM", "cantileverM", "panelM", "trussSpacingM", "deckWidthM", "deckHeightM", "gussetThicknessM", "depthMidM", "depthPierM"),
    "eyebar chain": ("mainSpanM", "sideSpanM", "deckWidthM", "sidewalkM", "deckHeightM", "towerAboveDeckM", "trussDepthM", "eyebarLengthM", "eyebarWidthM", "eyebarThicknessM", "eyeHoleM", "eyeLimbM"),
}


def validate(s):
    form = s.get("form")
    if s.get("kind") != "bridge losing one member" or form not in SHOTS or (s.get("part"), s.get("cause")) != (PART[form], CAUSE[form]) or s.get("schematic") is not True:
        raise ValueError("fallback: unsupported bridge member mechanism or missing schematic qualifier")
    if not all(f in s.get("facts", []) for f in FACTS[form]):
        raise ValueError("fallback: member failure evidence incomplete")
    d, src = s.get("dimensions", {}), s.get("dimensionSources", {})
    for k in NEEDS[form]:
        v = d.get(k)
        if not isinstance(v, (int, float)) or isinstance(v, bool) or not math.isfinite(v) or v <= 0 or not str(src.get(k, "")).strip():
            raise ValueError("fallback: missing dimension/source " + k)
    if form == "steel deck truss":
        n = (d["mainSpanM"] + 2 * d["sideSpanM"] + 2 * d["cantileverM"]) / d["panelM"]
        if abs(n - round(n)) > .05 or d["depthPierM"] < d["depthMidM"]:
            raise ValueError("fallback: inconsistent truss proportions")
    if tuple(x.get("id") for x in s.get("shots", [])) != SHOTS[form] or any(x.get("seconds") != 5.5 for x in s["shots"]):
        raise ValueError("fallback: unsupported shot schedule")
