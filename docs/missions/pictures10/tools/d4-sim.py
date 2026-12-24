import json, subprocess, sys, pathlib, collections, urllib.request
S = sys.argv[1]; REPO = "/home/user/ai.x.com"
def bankclips(topic):
    d = json.load(open(f"{S}/dwh.json"))
    return [{"id": x["id"], "url": f"https://ai-x-com.sayedmuntasim3.workers.dev/api/banks/{topic}/files/{x['file']}", "sec": x["durationSeconds"]} for x in d.get("assets", d.get("items")) if x["id"].startswith("dwh-clip")]
def mine(prefix):
    rows = json.load(open(f"{S}/cut/rows.json"))
    return [{"id": r["id"], "url": f"file://{S}/cut/{r['id']}.mp4", "sec": max(4, r["sec"])} for r in rows if r["id"].startswith(prefix)]
for name, timeline, clips in [("Teton", "runs/teton/out/film.timeline.json", mine("tet-")), ("Old River", "runs/orc/out/film.timeline.json", mine("orc-")), ("Deepwater", "runs/dwh/out/film.timeline.json", bankclips("deepwater-horizon"))]:
    v = json.load(open(f"{S}/{timeline}"))["video"]
    shots = [x for x in v if x.get("url") and x.get("said")]
    lines = sorted({x["said"] for x in shots}); urls = sorted({x["url"] for x in shots})
    req = {"texts": lines, "images": [{"id": u, "url": u} for u in urls] + [{"id": c["id"], "url": c["url"]} for c in clips], "vectors": True, "cache": f"{S}/emb", "fetch_workers": 8, "fetch_budget_seconds": 300, "budget_seconds": 1500}
    json.dump(req, open(f"{S}/req.json", "w"))
    subprocess.run([sys.executable, f"{REPO}/render/asset-rank/rank.py", "score", f"{S}/req.json", f"{S}/ans.json"], check=True, stdout=subprocess.DEVNULL)
    a = json.load(open(f"{S}/ans.json")); vec = a["vectors"]; tv = dict(zip(lines, a["textVectors"]))
    dot = lambda p, q: sum(i * j for i, j in zip(p, q))
    moving = lambda x: x.get("type") == "clip" and not x.get("still")
    event_now = lambda x: moving(x) and bool(x.get("url")) and "pixabay" not in x["url"] and "pexels" not in x["url"]
    total = sum(x["end"] - x["start"] for x in v)
    before_m = sum(x["end"] - x["start"] for x in v if moving(x)); before_c = [x for x in v if moving(x)]; before_e = [x for x in v if event_now(x)]
    pairs = []
    for x in shots:
        cur = vec.get(x["url"])
        if not cur: continue
        now = 10 * dot(tv[x["said"]], cur) + (0.5 if moving(x) else 0)
        for c in clips:
            if c["id"] in vec and x["end"] - x["start"] <= c["sec"] + 0.5:
                s = 10 * dot(tv[x["said"]], vec[c["id"]]) + 0.5
                if s > now: pairs.append((s - now, x["id"], c["id"]))
    byid = {x["id"]: x for x in shots}; used = collections.defaultdict(list); taken = {}
    for gain, sid, cid in sorted(pairs, reverse=True):
        x = byid[sid]
        if sid in taken or len(used[cid]) >= 2 or any(abs(x["start"] - t) < 600 for t in used[cid]): continue
        taken[sid] = cid; used[cid].append(x["start"])
    after_m = before_m; after_c = len(before_c); after_e = len(before_e)
    for sid in taken:
        x = byid[sid]
        if not moving(x): after_m += x["end"] - x["start"]; after_c += 1; after_e += 1
        elif not event_now(x): after_e += 1
    seen = sum(c["id"] in vec for c in clips)
    print(f"{name}: clips readable {seen}/{len(clips)}; shots that take one {len(taken)}; moving share {before_m/total:.1%} -> {after_m/total:.1%}; event/archive share of moving shots {len(before_e)}/{len(before_c)} -> {after_e}/{after_c} ({after_e/max(1,after_c):.0%})", flush=True)
    json.dump([(byid[s]["start"], byid[s]["said"], c) for s, c in sorted(taken.items(), key=lambda k: byid[k[0]]["start"])], open(f"{S}/taken-{name.split()[0]}.json", "w"))
