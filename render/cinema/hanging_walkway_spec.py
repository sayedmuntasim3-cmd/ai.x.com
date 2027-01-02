"""Explicit fact gate; not a story planner."""
FACTS=(
    "Two steel channels were welded toe to toe to form the box beam.",
    "A separate lower hanger transferred the lower walkway load into the upper box beam.",
    "The insufficient box beam hanger connection failed as the nut and washer pulled through.",
    "The upper walkway fell onto the lower walkway; the offset third walkway remained suspended."
)
SHOTS=("whole","connection","loadpath","deform","pullthrough","aftermath")


def validate(spec):
    if (spec.get("kind"),spec.get("part"),spec.get("cause"))!=("hanging walkway","box beam hanger connection","insufficient connection capacity"):
        raise ValueError("fallback: not an explicitly supported hanging-walkway connection")
    if spec.get("schematic") is not True or not all(spec.get("dimensionSources",{}).get(k) for k in ("atrium","clearWidth","beam","offset","rod","span")):
        raise ValueError("fallback: missing source-backed proportions or schematic qualifier")
    if not all(f in spec.get("facts",[]) for f in FACTS):
        raise ValueError("fallback: hanger load/failure evidence incomplete")
    if tuple(s["id"] for s in spec["shots"])!=SHOTS or any(s["seconds"]!=5.5 for s in spec["shots"]):
        raise ValueError("fallback: invalid sequence schedule")
