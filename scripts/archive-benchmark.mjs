#!/usr/bin/env node
/**
 * Archive reach benchmark (worker "Archive A", 18 Dec 2026). Replays shot-style archive searches against the REAL archives and reports,
 * per provider: searches asked / skipped / seconds, and for the whole pass: candidates found, on-topic candidates, queries that got at least
 * one on-topic record, distinct records. `before` = one live search per shot query through the rate limiter with the 30 s lane wait (the way
 * runs 49996811846 and 50233509756 did it); `after` = harvest once, answer every shot from the pool.
 * The queries are representative archive-style lines for the Golden Gate and Jeddah Tower films (the runs' logs keep counts, not the
 * lines). Usage: node scripts/archive-benchmark.mjs before|after [limit]
 */
import { createRateLimiter, fetchShotMedia } from "../engine/src/documentary-media-fetch.mjs";
import { mediaProviders, verifyArchiveItem } from "../engine/src/film-media.mjs";
import { harvestLine, startHarvest } from "../engine/src/archive-harvest.mjs";
import { keyTerms } from "../engine/src/open-archives-recipes.mjs";

const GOLDEN_GATE = ["Golden Gate Bridge construction 1935", "Golden Gate Bridge fog San Francisco", "Joseph Strauss chief engineer portrait", "Charles Ellis structural engineer Golden Gate", "Leon Moisseiff suspension bridge theory", "Golden Gate Bridge south tower foundation fender", "Golden Gate Bridge cable spinning wire", "Golden Gate Bridge main cable compaction", "suspension bridge cable anchorage concrete", "Golden Gate Bridge safety net workers", "Golden Gate Bridge opening day 1937 pedestrians", "Marin Headlands Golden Gate Strait 1930s", "San Francisco Bay ferry before the bridge", "Golden Gate strait tidal current", "Golden Gate Bridge deck steel truss", "Golden Gate Bridge art deco tower", "Golden Gate Bridge International Orange paint", "Roebling Brooklyn Bridge suspension cable", "Bay Bridge San Francisco Oakland construction", "Tacoma Narrows Bridge collapse 1940", "Golden Gate Bridge approach viaduct Presidio", "San Francisco Fort Point arch bridge", "Golden Gate Bridge toll plaza 1937", "Golden Gate Bridge seismic retrofit", "bridge caisson underwater foundation workers", "steel fabrication bridge riveters", "Golden Gate Bridge and Highway District board", "San Francisco 1906 earthquake ruins", "Alcatraz island view from bridge", "Golden Gate Bridge aerial photograph"];
const JEDDAH = ["Jeddah Tower construction site", "Kingdom Tower Jeddah skyscraper", "Burj Khalifa construction cranes", "skyscraper foundation piles concrete pour", "Jeddah Saudi Arabia skyline", "Jeddah Red Sea corniche", "Adrian Smith architect tall building", "tall building core wall slip form", "high rise tower crane steel erection", "Saudi Binladin Group construction", "Burj Khalifa tuned mass damper wind tunnel", "world's tallest building elevator shaft", "skyscraper wind tunnel model testing", "Sears Tower Chicago construction", "Empire State Building construction 1931 steel", "Petronas Towers construction", "Taipei 101 damper", "concrete pumping high-rise record height", "Mecca Hajj pilgrims Saudi Arabia 1960s", "Saudi Arabia oil boom Jeddah port 1970s", "Jeddah old city Al-Balad coral houses", "Dubai Burj Khalifa spire", "skyscraper structural steel frame worker lunch", "reinforced concrete column rebar cage", "Shanghai Tower twisting facade", "foundation raft mat concrete thick", "Jeddah airport Hajj terminal", "Kingdom Holding Prince Alwaleed", "geotechnical soil boring Jeddah coastal", "tower under construction abandoned stalled project"];
const QUERIES = [...GOLDEN_GATE, ...JEDDAH];

const mode = process.argv[2] === "after" ? "after" : "before";
const limit = Number(process.argv[3]) || QUERIES.length;
const queries = QUERIES.slice(0, limit);
const IDS = new Set(["wikimedia", "nasa", "internet-archive", "loc", "open-archives", "engineering-archives"]);
let providers = mediaProviders({ bank: false, fetch: (u, i) => fetch(u, i) }).filter((p) => IDS.has(p.id));
if (mode === "before") providers = providers.filter((p) => p.id !== "engineering-archives");
const topic = "Golden Gate Bridge";
const harvesters = [];
if (mode === "after") {
  const wikimedia = providers.filter((p) => p.id === "wikimedia");
  const rest = providers.filter((p) => p.id !== "wikimedia");
  const { plan, harvesters: hs } = startHarvest(rest, { topic, queries });
  harvesters.push(...hs);
  console.log(`harvest plan: ${plan.length} questions`);
  providers = [...wikimedia, ...rest];
}
const limiter = createRateLimiter();
const per = {};
const tally = (id) => (per[id] ??= { asked: 0, skipped: 0, seconds: 0, cands: 0 });
const t0 = Date.now();
const found = new Map(); // query -> candidates
const queue = queries.flatMap((q) => providers.flatMap((p) => p.kinds.map((kind) => ({ q, p, kind }))));
const workers = 12;
await Promise.all(Array.from({ length: workers }, async () => {
  for (let j = queue.shift(); j; j = queue.shift()) {
    const t = tally(j.p.id); const began = Date.now();
    const r = await fetchShotMedia({ shotId: j.q, query: j.q, kind: j.kind }, { providers: [j.p], limiter, verifyItem: verifyArchiveItem, minCandidates: 999, maxWaitMs: 30_000, minWidthOverride: undefined }).catch(() => ({ candidates: [], trace: [] }));
    t.asked += 1; t.seconds += (Date.now() - began) / 1000; t.cands += r.candidates.length;
    for (const x of r.trace ?? []) if (x.outcome === "skipped_busy" || x.outcome === "rate_limited") t.skipped += 1;
    found.set(j.q, [...(found.get(j.q) ?? []), ...r.candidates]);
  }
}));
const wall = (Date.now() - t0) / 1000;
const stem = (w) => w.slice(0, 5);
let total = 0, onTopic = 0, queriesHit = 0; const distinct = new Set();
for (const [q, list] of found) {
  const terms = keyTerms(q).map(stem); const need = terms.length >= 3 ? 2 : 1;
  const good = list.filter((c) => { const hay = `${c.title ?? ""} ${(c.tags ?? []).join(" ")} ${c.creator ?? ""}`.toLowerCase(); return terms.filter((s) => hay.includes(s)).length >= need; });
  total += list.length; onTopic += good.length; if (good.length) queriesHit += 1; for (const c of list) distinct.add(c.id);
}
const bySource = {}; for (const list of found.values()) for (const c of list) bySource[c.source] = (bySource[c.source] ?? 0) + 1;
console.log(JSON.stringify({ mode, queries: queries.length, wallSeconds: Math.round(wall), candidates: total, distinct: distinct.size, onTopic, queriesWithOnTopic: queriesHit, bySource, perProvider: Object.fromEntries(Object.entries(per).map(([k, v]) => [k, { ...v, seconds: Math.round(v.seconds) }])) }, null, 1));
for (const h of harvesters) console.log(harvestLine(h.stats()));
