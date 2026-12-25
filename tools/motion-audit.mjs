// Motion audit of one finished film: where the motion grammar breaks and why. Read only; prints a report.
// node tools/motion-audit.mjs <dir with film.timeline.json> [dir with run/edit-C*.json]
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { filmMotion, shotRegister, stillHasMotion } from "../engine/src/film-motion.mjs";
import { filmLaws, templateOf } from "../render/film-laws.mjs";

/** @param {string} dir @param {(f: string) => boolean} want @returns {string[]} */
function find(dir, want, out = []) {
  if (!existsSync(dir)) return out;
  for (const n of readdirSync(dir)) { const p = join(dir, n); const s = statSync(p); if (s.isDirectory()) find(p, want, out); else if (want(p)) out.push(p); }
  return out;
}
const [filmDir = "film", runDir = "prep"] = process.argv.slice(2);
const tlFile = find(filmDir, (p) => /film\.timeline\.json$/.test(p))[0] ?? find(filmDir, (p) => /timeline\.json$/.test(p))[0];
if (!tlFile) { console.log("no timeline"); process.exit(0); }
const t = JSON.parse(readFileSync(tlFile, "utf8"));
const video = [...(t.video ?? [])].sort((a, b) => a.start - b.start);
const len = (v) => Math.round((v.end - v.start) * 100) / 100;
const r = (n) => Math.round(n * 100) / 100;
console.log(`timeline ${tlFile}: ${video.length} shots, ${r(t.durationSeconds ?? 0)} s`);
const m = filmMotion(video, { captions: t.captions ?? [], sfx: t.sfx ?? [] });
console.log(`filmMotion: ${JSON.stringify({ ...m, misses: m.misses })}`);

// 1. Length by register.
const reg = {};
for (const v of video) { const k = shotRegister(v); (reg[k] ??= []).push(len(v)); }
for (const [k, a] of Object.entries(reg)) { a.sort((x, y) => x - y); const q = (p) => a[Math.min(a.length - 1, Math.floor(p * a.length))]; console.log(`register ${k}: n=${a.length} median ${q(0.5)} p90 ${q(0.9)} max ${a[a.length - 1]} over6=${a.filter((x) => x > 6).length} under2=${a.filter((x) => x < 2).length}`); }
const pick = (v) => ({ id: v.id, scene: v.scene, type: v.type, shotType: v.shotType, still: v.still, len: len(v), at: r(v.start), move: v.move?.kind, amt: v.move?.amount, locked: v.move?.locked, tr: v.transition, url: String(v.url ?? "").split("/").pop()?.slice(0, 60), speed: v.speed, held: v.held, tpl: templateOf(v), notes: v.joined ?? v.split ?? v.pass });
console.log("\n== shots over 6 s ==");
for (const v of video.filter((v) => len(v) > 6)) console.log(JSON.stringify(pick(v)));
// keys present on long shots, to see which pass made them
for (const v of video.filter((v) => len(v) > 6).slice(0, 5)) console.log("keys:", Object.keys(v).join(","));

// 2. Moves.
const stills = video.filter((v) => v.still === true);
const kinds = {};
for (const v of stills) kinds[v.move?.kind ?? "none"] = (kinds[v.move?.kind ?? "none"] ?? 0) + 1;
console.log(`\n== still moves == ${stills.length} stills, with motion ${stills.filter(stillHasMotion).length}; kinds ${JSON.stringify(kinds)}`);
let sameRun = 0; for (let i = 1; i < video.length; i += 1) if (video[i].still && video[i - 1].still && video[i].move?.kind && video[i].move?.kind === video[i - 1].move?.kind && video[i].move?.dir === video[i - 1].move?.dir) sameRun += 1;
console.log(`back-to-back stills, same move kind+dir: ${sameRun}`);
const amts = stills.map((v) => Number(v.move?.amount)).filter(Number.isFinite).sort((a, b) => a - b);
if (amts.length) console.log(`move amount median ${amts[Math.floor(amts.length / 2)]} min ${amts[0]} max ${amts[amts.length - 1]}`);
console.log("sample move records:", JSON.stringify(stills.slice(0, 4).map((v) => v.move)));
const footage = video.filter((v) => shotRegister(v) === "footage");
console.log(`footage shots ${footage.length}; with move ${footage.filter((v) => v.move && v.move.kind !== "hold").length}; speed!=1 ${footage.filter((v) => v.speed && v.speed !== 1).length}`);

// 3. Transitions.
const tk = {}; for (const v of video) tk[v.transition ?? "cut"] = (tk[v.transition ?? "cut"] ?? 0) + 1;
console.log(`\n== transitions in film == ${JSON.stringify(tk)}; finish.transitions ${JSON.stringify(t.finish?.transitions ?? null).slice(0, 400)}`);
const editFiles = find(runDir, (p) => /edit-C\d+\.json$/.test(p));
console.log(`edit plans: ${editFiles.length}`);
const scenesInFilm = new Map(); for (const v of video) if (!scenesInFilm.has(String(v.scene))) scenesInFilm.set(String(v.scene), v);
const lostWhy = {};
for (const f of editFiles) for (const s of JSON.parse(readFileSync(f, "utf8")).scenes ?? []) {
  if (!s?.transition || s.transition === "cut") continue;
  const first = scenesInFilm.get(String(s.scene));
  const all = video.filter((v) => String(v.scene) === String(s.scene));
  const anyHas = all.find((v) => v.transition === s.transition);
  let why;
  if (!first) why = "scene not in film";
  else if (first.transition === s.transition) why = "kept";
  else if (anyHas) why = "on a later shot of the scene";
  else if (first.fadeIn) why = "dip at scene start";
  else if (first.transition) why = `replaced by ${first.transition}`;
  else if (video.indexOf(first) === 0) why = "first shot of film";
  else why = "dropped";
  (lostWhy[why] ??= []).push(`${s.scene}:${s.transition}${first ? `(${first.id},${first.type},${first.shotType ?? ""},${len(first)}s)` : ""}`);
}
for (const [k, a] of Object.entries(lostWhy)) console.log(`  ${k}: ${a.length}  ${a.slice(0, 12).join(" ")}`);

// 4. Laws (template runs etc).
const laws = filmLaws(t, {});
for (const f of laws.findings) console.log(`law ${f.code} ${f.severity}: ${JSON.stringify(f.value).slice(0, 500)}`);
let tplRuns = []; for (let i = 1; i < video.length; i += 1) { const a = templateOf(video[i - 1]), b = templateOf(video[i]); if (a && a === b) tplRuns.push(`${video[i - 1].id}>${video[i].id}:${a}`); }
console.log(`template twice in a row: ${tplRuns.length} ${tplRuns.slice(0, 15).join(" ")}`);

// 5. Pacing variety: cut rate per minute through the film.
const perMin = []; for (const v of video) { const k = Math.floor(v.start / 60); perMin[k] = (perMin[k] ?? 0) + 1; }
console.log(`\ncuts per minute: ${perMin.map((n) => n ?? 0).join(" ")}`);

// 6. Replay of the transition restore on this film (engine/src/transitions.mjs restoreAskedTransitions), before vs after.
const tr = await import("../engine/src/transitions.mjs").catch(() => null);
if (tr?.restoreAskedTransitions && editFiles.length) {
  const edits = editFiles.map((f) => JSON.parse(readFileSync(f, "utf8")));
  const lostOf = (vid) => { const first = new Map(); for (const v of [...vid].sort((a, b) => a.start - b.start)) if (!first.has(String(v.scene))) first.set(String(v.scene), v);
    let req = 0, lost = 0; for (const e of edits) for (const s of e.scenes ?? []) if (s?.transition && s.transition !== "cut") { req += 1; const f = first.get(String(s.scene)); if (!f || (f.transition !== s.transition && f.governed !== s.transition)) lost += 1; } return { req, lost }; };
  const copy = video.map((v) => ({ ...v }));
  const before = lostOf(copy);
  const { restored } = tr.restoreAskedTransitions(copy, edits);
  const after = lostOf(copy);
  console.log(`\n== transition restore replay == before ${before.lost} of ${before.req} lost; after ${after.lost} of ${after.req}; restored ${restored.length}: ${restored.map((r) => `${r.shot} ${r.kind}`).join(", ")}`);
  const left = []; const first = new Map(); for (const v of copy) if (!first.has(String(v.scene))) first.set(String(v.scene), v);
  for (const e of edits) for (const s of e.scenes ?? []) if (s?.transition && s.transition !== "cut") { const f = first.get(String(s.scene)); if (!f || (f.transition !== s.transition && f.governed !== s.transition)) left.push(`${s.scene}:${s.transition}->${f ? `${f.id} has ${f.transition ?? "none"}${f.fadeIn ? " dip" : ""}${f.governed ? " governed " + f.governed : ""}` : "missing"}`); }
  console.log(`still lost: ${left.join(" ")}`);
  const named = copy.filter((v) => v.transition && v.transition !== "cut").length;
  console.log(`named transitions after: ${named} in ${Math.round((t.durationSeconds ?? 0) / 60)} min (${(named / ((t.durationSeconds ?? 60) / 60)).toFixed(2)} a minute)`);
}
