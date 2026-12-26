"""One runner's part of one shot (PART, SIZE, SAMPLES from the workflow)."""
import json, os, subprocess, sys
p = json.loads(os.environ["PART"])
film = "rooms.py" if json.load(open(sys.argv[1])).get("rooms") else "scene.py"  # indoors, or the real ground
here = os.path.dirname(os.path.abspath(__file__))
sys.exit(subprocess.call([sys.executable, f"{here}/{film}", sys.argv[1], sys.argv[2], p["shot"], f"{sys.argv[3]}/{p['shot']}",
                          "--frames", f"{p['from']}:{p['to']}", "--step", str(p["step"]), "--size", os.environ["SIZE"], "--samples", os.environ["SAMPLES"]]))
