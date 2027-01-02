"""Which runner films which frames. Reads the form (ASK) or, on a push, .github/cinema-request.json."""
import json, os
FPS = 24
DEFAULT = {"place": "teton-dam", "shots": "", "size": "1920x1080", "samples": "16", "step": "1", "runners": "18"}


def parts(spec, shots, step, runners):
    """Whole runs of neighbouring frames: a runner keeps its scene and only moves the water on."""
    want = [x.strip() for x in shots.split(",") if x.strip()]
    chosen = [s for s in spec["shots"] if not want or s["id"] in want]
    if want and len(chosen) != len(set(want)):
        raise SystemExit(f"unknown shot in {want}")
    total = sum(round(s["seconds"] * s.get("fps", FPS)) for s in chosen)
    size = max(1, -(-total // runners))
    out = []
    for s in chosen:
        n = round(s["seconds"] * s.get("fps", FPS))
        k = max(1, round(n / size))
        edges = [round(i * n / k / step) * step for i in range(k)] + [n]
        out += [{"shot": s["id"], "from": a, "to": b, "step": step} for a, b in zip(edges, edges[1:]) if b > a]
    return out


if __name__ == "__main__":
    ask = {**DEFAULT, **{k: v for k, v in (json.loads(os.environ.get("ASK") or "null") or {}).items() if v}}
    if os.environ.get("GITHUB_EVENT_NAME") == "push":
        ask = {**DEFAULT, **json.load(open(".github/cinema-request.json"))}
    named = os.path.join(os.environ.get("RUNNER_TEMP") or "/tmp", "named.json")
    if ask.get("name") and os.path.exists(named):
        ask["place"] = json.load(open(named))["id"]
    if not ask["place"].replace("-", "").isalnum():
        raise SystemExit("place must be a spec id")
    spec = json.load(open(f"engine/data/cinema/{ask['place']}.json"))
    print("plan=" + json.dumps(parts(spec, ask["shots"], int(ask["step"]), min(20, max(1, int(ask["runners"]))))))
    if spec.get("today"):  # the other machines have no copy of a plan made just now
        print("spec=" + json.dumps(spec))
    print("ask=" + json.dumps({k: str(v) for k, v in ask.items()}))
