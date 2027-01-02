"""One runner's part of one shot (PART, SIZE, SAMPLES from the workflow)."""
import json, os, subprocess, sys
p = json.loads(os.environ["PART"])
spec = json.load(open(sys.argv[1]))
film = "rooms.py" if spec.get("rooms") else "sea.py" if spec.get("sea") else "scene.py"  # indoors, at sea, or the real ground
film = next((x.get("film") for x in spec["shots"] if x["id"] == p["shot"]), None) or film  # a shot may have scenes of its own
here = os.path.dirname(os.path.abspath(__file__))
sys.exit(subprocess.call([sys.executable, f"{here}/{film}", sys.argv[1], sys.argv[2], p["shot"], f"{sys.argv[3]}/{p['shot']}",
                          "--frames", f"{p['from']}:{p['to']}", "--step", str(p["step"]), "--size", os.environ["SIZE"], "--samples", os.environ["SAMPLES"]]))
