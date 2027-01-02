"""Evidence gate for the schematic earth-dam sequence; no story planner."""

def validate(spec):
    expected = ("whole","cutaway","erosion","cavity","break","outflow")
    if (spec.get("kind"),spec.get("part"),spec.get("cause")) != ("earth dam","embankment","internal erosion"):
        raise ValueError("fallback: not an explicitly supported internal-erosion embankment")
    if spec.get("schematic") is not True or spec.get("dimensionSources") != {}:
        raise ValueError("fallback: this normalized geometry cannot depict surveyed dimensions")
    if not all(v in spec.get("facts",[]) for v in (
        "Water seeps through the earth dam and carries soil out.",
        "Internal erosion enlarges the cavity.",
        "The embankment collapses and the reservoir discharges through the breach."
    )):
        raise ValueError("fallback: failure progression is not supported by the fact record")
    if tuple(s["id"] for s in spec["shots"]) != expected or any(s["seconds"]!=5.5 for s in spec["shots"]):
        raise ValueError("fallback: invalid sequence schedule")


