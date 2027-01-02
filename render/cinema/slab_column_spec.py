"""Explicit fact gate for the flat slab on columns; not a story planner. Unknown combinations reject."""
import math

SHOTS = ("whole", "below", "water", "punching", "hanging", "down")
FACTS = (
    "The flat pool deck slab punched through around columns of the garage.",
    "The falling deck damaged the connections of the tower, its columns dropped and that part of the building came down.",
)
NEEDS = ("slabThicknessM", "bayM", "columnM", "garageHeightM", "storyM", "storeys")


def validate(s):
    if (s.get("kind"), s.get("part"), s.get("cause"), s.get("schematic")) != ("flat slab on columns", "slab and column connection", "punching shear", True):
        raise ValueError("fallback: unsupported slab/column mechanism or missing schematic qualifier")
    if not all(f in s.get("facts", []) for f in FACTS):
        raise ValueError("fallback: slab failure evidence incomplete")
    d, src = s.get("dimensions", {}), s.get("dimensionSources", {})
    for k in NEEDS:
        v = d.get(k)
        if not isinstance(v, (int, float)) or isinstance(v, bool) or not math.isfinite(v) or v <= 0 or not str(src.get(k, "")).strip():
            raise ValueError("fallback: missing dimension/source " + k)
    if not (d["slabThicknessM"] < d["columnM"] < d["bayM"] and d["storeys"] == int(d["storeys"])):
        raise ValueError("fallback: inconsistent slab proportions")
    if tuple(x.get("id") for x in s.get("shots", [])) != SHOTS or any(x.get("seconds") != 5.5 for x in s["shots"]):
        raise ValueError("fallback: unsupported shot schedule")
