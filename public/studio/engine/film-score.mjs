/**
 * E6: the film's own score out of 10 and its 5 weakest moments, from what the run measured.
 *
 * It needs no model and no Gemini day: every number comes from a file the film already wrote (the picture-match
 * agent, sync-audit, attention, hold, sound score). "Ready" is 8/10 or more; the score is never rounded up.
 * Pure: the caller passes the parsed files by name (the same shape as agents-report.mjs).
 */

import { shownMatch } from "./match-score.mjs";
import { resolvedOnScreen } from "./source-lines.mjs";
import { curiosityDevice } from "./thumbnail-style.mjs";
import { msg } from "./messages.mjs";

export const READY_SCORE = 8;

/** @param {number} v */
const clamp = (v) => Math.max(0, Math.min(10, v));
/** @param {number} v */
const r1 = (v) => Math.round(v * 10) / 10;

/**
 * @param {Record<string, any>} files parsed JSON by file name (agents.json, sync-audit.json, attention.json, hold.json, sound-score.json, shots.json)
 * @returns {{ score: number|null, ready: boolean, parts: { id: string, label: string, score: number, of: string }[], behind: string[], weakest: { at: number, kind: string, why: string }[], measured: number }}
 */
export function scoreFilm(files) {
  const f = (/** @type {string} */ n) => files[n] ?? files["film." + n] ?? null;
  /** @type {{ id: string, label: string, score: number, of: string }[]} */
  const parts = [];
  const match = (f("agents.json")?.agents ?? []).find((/** @type {any} */ a) => a.role === "quality-picture-match");
  const pct = /\((\d+) ?%\)/.exec(String(match?.note ?? ""));
  if (pct) parts.push({ id: "picture-match", label: "pictures that name their line", score: r1(clamp((Number(pct[1]) / 85) * 10)), of: `${pct[1]} % against the 85 % floor` });
  const sync = f("sync-audit.json");
  if (typeof sync?.share === "number") parts.push({ id: "sync", label: "cuts and cards on his words", score: r1(clamp((sync.share / 0.95) * 10)), of: `${Math.round(sync.share * 100)} % within 0.3 s against 95 %` });
  const attSeen = f("attention-seen.json");
  const att = f("attention.json");
  if (typeof attSeen?.outOf10 === "number") parts.push({ id: "attention", label: "attention every 5 s, as rendered, against the winners", score: r1(clamp(attSeen.outOf10)), of: `${attSeen.score} of 100 against the winners' ${attSeen.winner}` });
  else if (typeof att?.score === "number") parts.push({ id: "attention", label: "attention every 5 s", score: r1(clamp(att.score / 10)), of: `${att.score} of 100` });
  const hold = f("hold-seen.json") ?? f("hold.json"); // the film as rendered first (phase 3), else the plan's prediction
  if (hold && hold.points?.length && hold.target) {
    const ratio = Math.min(1, Number(hold.first30) / Number(hold.target.first30 || 70), Number(hold.midpoint) / Number(hold.target.midpoint || 50));
    parts.push({ id: "hold", label: "predicted holding", score: r1(clamp(ratio * 10)), of: `first 30 s ${hold.first30}/${hold.target.first30}, middle ${hold.midpoint}/${hold.target.midpoint}` });
  }
  const sound = f("sound-score.json");
  if (typeof sound?.score === "number") parts.push({ id: "sound", label: "sound", score: r1(clamp(sound.score)), of: `${sound.score} of 10` });
  const score = parts.length ? r1(parts.reduce((s, p) => s + p.score, 0) / parts.length) : null;
  const behind = parts.filter((p) => p.score < READY_SCORE).sort((a, b) => a.score - b.score).map((p) => `${p.label}: ${p.of}`);

  /** @type {{ at: number, kind: string, why: string, weight: number }[]} */
  const cand = [];
  const starts = new Map((f("shots.json")?.shots ?? f("shots.json") ?? []).map((/** @type {any} */ s) => [s.id, s.start]));
  for (const x of match?.findings ?? []) {
    const at = starts.get(x.shot);
    if (at !== undefined && x.severity !== "block") cand.push({ at, kind: "picture", why: String(x.reason ?? "").slice(0, 140), weight: 3 });
  }
  for (const x of sync?.worst ?? []) cand.push({ at: Number(x.at), kind: "sync", why: `${x.kind} ${x.off} s off his words`, weight: Math.min(5, 1 + Number(x.off) / 2) });
  for (const w of att?.weak ?? []) if (!w.changed) cand.push({ at: Number(w.start), kind: "attention", why: (w.reasons ?? []).join(", ") || "nothing new on screen", weight: 4 });
  for (const t of hold?.below ?? []) cand.push({ at: Number(t), kind: "hold", why: "predicted holding below the floor", weight: 4 });
  cand.sort((a, b) => b.weight - a.weight);
  /** @type {{ at: number, kind: string, why: string }[]} */
  const weakest = [];
  for (const c of cand) {
    if (weakest.some((w) => Math.abs(w.at - c.at) < 10)) continue;
    weakest.push({ at: Math.round(c.at * 10) / 10, kind: c.kind, why: c.why });
    if (weakest.length === 5) break;
  }
  return { score, ready: score !== null && score >= READY_SCORE, parts, behind, weakest, measured: parts.length };
}

/** @param {ReturnType<typeof scoreFilm>} r */
export function filmScoreMarkdown(r) {
  const clock = (/** @type {number} */ s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
  const L = [`# Film score: ${r.score === null ? "not measurable" : `${r.score}/10`} (${r.ready ? "Ready, 8 or more" : "not Ready: 8 is the floor"})`, ""];
  for (const p of r.parts) L.push(`- ${p.label}: ${p.score}/10 (${p.of})`);
  if (r.weakest.length) { L.push("", "## The 5 weakest moments"); for (const w of r.weakest) L.push(`- ${clock(w.at)} ${w.kind}: ${w.why}`); }
  return L.join("\n") + "\n";
}

/**
 * The 13-dimension scorecard: every judge the film already ran, read together in one place (no new measurement).
 * Readers: frame-judge (render/frame-judge.mjs), the reference judge (render/film-judge.mjs), proof numbers
 * (local/film-proof.mjs), hold, attention, sync, the finish card, the sound score, thumbnails, the upload kit with its
 * safety findings, the style/arc/licence report and the agents' findings. Each dimension takes its WEAKEST reading, so one
 * good number cannot hide a bad one. A dimension with no reading is "not measured" (score null), never 0 and never a pass.
 * Ready: all 13 measured, an average of 8 or more, and none below 7.
 * Readings that turn a count into a score are house rules and say so in `of`.
 */
export const SCORECARD = Object.freeze({ mean: 8, min: 7, failedProofCap: 6 });

/** The 13 dimensions, each with the file that owns its fix. */
export const SCORECARD_DIMENSIONS = Object.freeze([
  { id: "thumbnail", owner: "render/thumb-guarantee.mjs" },
  { id: "title", owner: "engine/src/packaging.mjs" },
  { id: "hook", owner: "engine/src/script-agents.mjs (audience-first-minute)" },
  { id: "retention", owner: "engine/src/attention.mjs" },
  { id: "script", owner: "engine/src/story-arch.mjs" },
  { id: "pictures", owner: "engine/src/picture-engine.mjs" },
  { id: "animation", owner: "render/render-film.mjs (cards)" },
  { id: "motion", owner: "render/render-film.mjs (motion)" },
  { id: "grade", owner: "engine/src/finish-report.mjs" },
  { id: "sound", owner: "engine/src/sound-score.mjs" },
  { id: "sync", owner: "engine/src/sync-audit.mjs" },
  { id: "safety", owner: "engine/src/film-safety.mjs" },
  { id: "packaging", owner: "render/kit-finish.mjs" },
]);

/** Proof numbers (engine/src/proof-numbers.mjs) by the dimension they bound: a failed one caps that dimension. */
const PROOF_DIM = /** @type {Record<string, string>} */ ({
  distinctPictures: "pictures", softPictures: "pictures", repeatsWithin60: "pictures", wordsUnderPictures: "pictures",
  stillsWithMotionShare: "motion", longestStillSeconds: "motion", freezes: "motion",
  avgShotSeconds: "retention", longestShotSeconds: "retention", patternBreaksPerMinute: "retention",
  coldOpenHook: "hook", firstThirtyCuts: "hook", openingTitleCard: "hook",
  blackFrames: "grade", masterGate: "grade", cardsDrawn: "animation", syncOffsets: "sync", soundScore: "sound", masterLoudness: "sound",
});

/** Frame-judge dimensions (engine/src/frame-judge.mjs DIMENSIONS) by scorecard dimension. */
const FRAME_DIM = /** @type {Record<string, string>} */ ({
  hook: "hook", pictureWord: "pictures", archive: "pictures", variety: "pictures", motion: "motion",
  mechanism: "animation", textPages: "animation", sound: "sound", thumbnail: "thumbnail", title: "title",
});

/** Reference-judge checks (engine/src/film-judge.mjs) by scorecard dimension. */
const REF_DIM = /** @type {Record<string, string>} */ ({ hook: "hook", pacing: "script", shape: "script", ending: "script", cuts: "retention", graphics: "animation", sound: "sound", lra: "sound" });

/** Script agents whose findings are fact problems (engine/src/script-agents.mjs). */
export const FACT_ROLES = ["quality-hallucination", "research-peer-review", "research-freshness", "quality-defamation"];

/**
 * One delivered thumbnail against the house rules (engine/data/thumbnail-style.json) and the niche's top thumbnails as
 * measured (topBaseline: subject box, contrast, saturation, tools/research/thumb-drift.mjs): 10, minus what it misses. Pure.
 * @param {any} t a thumbnails.json entry (words, source, subjectPct, capHeightPct, onTopicChecked, measured)
 * @param {any} [base] thumbnails.json `baseline`
 * @returns {{ score: number, of: string }}
 */
export function thumbReading(t, base) {
  const misses = [];
  let s = 10;
  const words = String(t?.words ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 4) { s -= 2; misses.push(`${words.length} words (2-4)`); }
  if (!(Number(t?.capHeightPct) >= 15)) { s -= 1.5; misses.push(`letters ${t?.capHeightPct ?? "not measured"}% tall (15+)`); }
  if (curiosityDevice(words.join(" ")) === null) { s -= 1; misses.push("no claim, number or question (no stake)"); }
  // 22 Dec: a Hoover Dam photograph scored 9.5 as the Teton film's thumbnail. A picture nobody could tie to the event is no thumbnail.
  if (t?.onTopicChecked === false) { s -= 5; misses.push("the picture is not checked to be the subject"); }
  if (t?.source !== "hero" && t?.source !== "archive-picture") { s -= 1; misses.push("not a true picture of the subject"); }
  const m = t?.measured;
  const sal = Number(t?.salientPct ?? m?.subjectPct);
  if (base && (m || Number.isFinite(sal))) {
    const tol = { subjectPct: 10, contrast: 8, saturation: 8, ...(base.tolerance ?? {}) };
    // A1 (31 Dec 2026): read the saliency subject box (salientPct), the same measure as the niche baseline.
    if (!(sal >= Number(base.subjectPct) - tol.subjectPct)) { s -= 1; misses.push(`salientPct ${Number.isFinite(sal) ? sal : "not measured"}% (top ${base.subjectPct}%)`); }
    if (!m) { s -= 0.5; misses.push("colour and contrast not measured"); }
    else {
      if (Number(m.contrast) < Number(base.contrast) - tol.contrast) { s -= 1; misses.push(`contrast ${m.contrast} (top ${base.contrast})`); }
      if (Number(m.saturation) < 9) { s -= 2; misses.push("black and white (1-3% of 680 niche thumbnails)"); }
      else if (Math.abs(Number(m.saturation) - Number(base.saturation)) > tol.saturation) { s -= 0.5; misses.push(`saturation ${m.saturation} (top ${base.saturation})`); }
    }
  } else { s -= 0.5; misses.push("colour and contrast not measured"); }
  return { score: Math.max(0, s), of: misses.length ? `${t?.id ?? "chosen"} "${words.join(" ")}": ${misses.join("; ")}` : `${t?.id ?? "chosen"} "${words.join(" ")}" meets every rule and the top thumbnails' measures` };
}

/**
 * @param {Record<string, any>} files parsed JSON by file name, from the film's out/ and run/ folders together
 * (film.frame-judge.json, film.judge.json, film.proof.json, hold.json, attention.json, sync-audit.json, film.finish.json,
 * film.sound-score.json, thumbnails.json, upload-kit.json, film.quality.json, agents.json, shots.json)
 */
export function scorecard(files) {
  const f = (/** @type {string} */ n) => files[n] ?? files["film." + n] ?? null;
  /** @type {Record<string, { from: string, score: number, of: string }[]>} */
  const readings = {};
  /** @type {Record<string, { from: string, cap: number, why: string }[]>} */
  const caps = {};
  const read = (/** @type {string} */ dim, /** @type {string} */ from, /** @type {number} */ score, /** @type {string} */ of) => { if (Number.isFinite(score)) (readings[dim] ??= []).push({ from, score: r1(clamp(score)), of }); };
  const cap = (/** @type {string} */ dim, /** @type {string} */ from, /** @type {number} */ at, /** @type {string} */ why) => (caps[dim] ??= []).push({ from, cap: at, why });

  const fj = f("frame-judge.json");
  for (const d of fj?.dimensions ?? []) if (FRAME_DIM[d?.id] && typeof d.score === "number") read(FRAME_DIM[d.id], `frame judge: ${d.id}`, d.score, `${d.measure ?? ""}; target ${d.target ?? "?"}`);

  const ref = f("judge.json");
  for (const c of ref?.checks ?? []) if (REF_DIM[c?.id] && typeof c.earned === "number" && c.max > 0) read(REF_DIM[c.id], `reference judge: ${c.id}`, (10 * c.earned) / c.max, `${c.value ?? "?"} ${c.unit ?? ""} against the winners' ${c.target ?? "?"}`);

  // Hold and sync on the same scale as scoreFilm above: the house floor (70 at 0:30, 50 in the middle, 95 % sync) is 10.
  const hold = f("hold-seen.json") ?? f("hold.json"); // the film as rendered first (phase 3), else the plan's prediction
  if (hold && hold.target && typeof hold.first30 === "number") read("hook", "predicted hold at 0:30", (10 * hold.first30) / Number(hold.target.first30 || 70), `${hold.first30} of 100 against the floor ${hold.target.first30 || 70}`);
  if (hold && hold.target && typeof hold.midpoint === "number") read("retention", "predicted hold in the middle", (10 * hold.midpoint) / Number(hold.target.midpoint || 50), `${hold.midpoint} of 100 against the floor ${hold.target.midpoint || 50}`);
  // The film as rendered against the winners first (retention-proxy.mjs renderedAttention); the plan's curve only when it is missing.
  const attSeen = f("attention-seen.json");
  const att = f("attention.json");
  if (typeof attSeen?.outOf10 === "number") read("retention", "attention every 5 s, as rendered, against the winners", attSeen.outOf10, `${attSeen.score} of 100 against the winners' ${attSeen.winner}${attSeen.lacking?.length ? `; short on ${attSeen.lacking.join(", ")}` : ""}${attSeen.unmeasured?.length ? `; ${attSeen.unmeasured.join(", ")}: not measured, counted as none` : ""}`);
  else if (typeof att?.score === "number") read("retention", "attention every 5 s", att.score / 10, `${att.score} of 100`);
  const sync = f("sync-audit.json");
  if (typeof sync?.share === "number") read("sync", "sync audit", (10 * sync.share) / 0.95, `${Math.round(sync.share * 100)} % within 0.3 s against 95 %`);
  const snd = f("sound-score.json");
  if (typeof snd?.score === "number") read("sound", "sound score", snd.score, `${snd.score} of 10 over ${snd.measuredParts ?? "?"} measured part(s)`);

  const fin = f("finish.json");
  if (fin && Array.isArray(fin.findings)) {
    const block = fin.findings.filter((/** @type {any} */ x) => x.severity === "block").length;
    const warn = fin.findings.length - block;
    read("grade", "finish card", 10 - 3 * block - warn, `house rule: 10, minus 3 a blocking finding (${block}), minus 1 a warning (${warn})`);
    if (typeof fin.cards?.share === "number" && fin.cards.cards > 0) read("animation", "cards that move", 10 * fin.cards.share, `${fin.cards.animated ?? "?"} of ${fin.cards.cards} cards animated (house rule: all of them is 10)`);
  }

  const thumbs = f("thumbnails.json");
  if (thumbs && Array.isArray(thumbs.thumbnails) && thumbs.thumbnails.length < 3) cap("thumbnail", "thumbnails.json", 5, `${thumbs.thumbnails.length} of 3 thumbnails made`);
  // 16 Dec self-test: three plain frames of text cards read 8.7 from the style gate. What each thumbnail is made from
  // caps it: a plain frame with no words is no thumbnail (3), words on a frame or an archive picture that failed the
  // hero rules is a fallback (7); only hero thumbnails (every rule measured) go higher.
  const list = Array.isArray(thumbs?.thumbnails) ? thumbs.thumbnails : [];
  const plain = list.filter((/** @type {any} */ t) => t.source === "plain-frame").length;
  const fallback = list.filter((/** @type {any} */ t) => t.source === "film-frame" || t.source === "archive-picture").length;
  // 18 Dec dam self-test: the chosen (uploaded) thumbnail was a hero on the broken dam itself, yet one wordless test
  // variant capped the whole dimension at 3. A wordless variant still loses a third of a thumbnail test, so it caps at 7,
  // and at 3 only when no hero was chosen.
  const chosenHero = list.some((/** @type {any} */ t) => t.chosen && t.source === "hero");
  if (plain && chosenHero) cap("thumbnail", "thumbnails.json", 7, `${plain} of ${list.length} test variants are plain frames with no words; the chosen one is a hero thumbnail`);
  else if (plain) cap("thumbnail", "thumbnails.json", 3, `${plain} of ${list.length} thumbnails are plain frames with no words`);
  else if (fallback) {
    // The chosen thumbnail is the one uploaded; a fallback among the test variants costs half a point each, not the cap.
    const chosenFallback = list.some((/** @type {any} */ t) => t.chosen && (t.source === "film-frame" || t.source === "archive-picture"));
    if (chosenFallback || !list.some((/** @type {any} */ t) => t.chosen)) cap("thumbnail", "thumbnails.json", 7, `${fallback} of ${list.length} thumbnails are fallbacks (words on a frame or an archive picture), the chosen one among them`);
    else cap("thumbnail", "thumbnails.json", 10 - 0.5 * fallback, `${fallback} of ${list.length} test variants are fallbacks; the chosen one is a hero thumbnail`);
  }
  const chosenThumb = list.find((/** @type {any} */ t) => t.chosen);
  if (chosenThumb) {
    const old = thumbReading(chosenThumb, thumbs?.baseline);
    // Lane T (31 Dec 2026): the ten points read on the finished picture (engine/src/thumb-score.mjs) are the thumbnail's score where they exist.
    // The rule list alone gave 7.8 to 8.7 to fifteen thumbnails with halos, dead black and one line three times; its reading stays in the detail.
    const s10 = Number(chosenThumb.score10);
    const m = Number.isFinite(s10) && chosenThumb.score10 !== null && chosenThumb.score10 !== undefined
      ? { score: s10, of: `${chosenThumb.id ?? "chosen"} "${chosenThumb.words ?? ""}": ${(chosenThumb.misses ?? []).join("; ") || "nothing wrong measured"} (no forecast of clicks); the older rule reading ${old.score}: ${old.of}` } : old;
    // A2/A4 (31 Dec 2026): the thumbnail line says the salientPct and the distinctness result.
    const key = (/** @type {any} */ t) => `${String(t.picture ?? "").trim().replace(/^https?:\/\/commons\.wikimedia\.org\/wiki\/File:/i, "commons:").replace(/_/g, " ").toLowerCase()}|${String(t.words ?? "").toUpperCase().replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim()}|${t.view ?? "photo"}`;
    const dup = list.find((/** @type {any} */ t, /** @type {number} */ i) => list.findIndex((/** @type {any} */ x) => key(x) === key(t)) < i);
    const distinct = dup ? `distinctness FAIL: repeated idea in ${dup.id} "${dup.words}"` : `distinctness PASS: ${list.length} of ${list.length} different ideas`;
    const sal = chosenThumb.salientPct ?? chosenThumb.measured?.subjectPct;
    read("thumbnail", "chosen thumbnail against the niche's top thumbnails", m.score, `${m.of}; ${Number.isFinite(Number(sal)) ? `salientPct ${sal}%` : "salientPct not measured"}; ${distinct}`);
  }

  const kit = f("upload-kit.json");
  if (kit) {
    const chapters = Array.isArray(kit.chapters) ? kit.chapters.length : 0;
    const tags = Array.isArray(kit.tags) ? kit.tags.length : 0;
    const titles = Array.isArray(kit.titles) ? kit.titles.length : kit.title ? 1 : 0;
    const desc = typeof kit.description === "string" ? kit.description.trim().length : 0;
    const kthumbs = Array.isArray(kit.thumbnails) ? kit.thumbnails.length : 0;
    const have = [desc >= 200, chapters >= 3, tags >= 5, titles >= 2, kthumbs >= 3];
    read("packaging", "upload kit", (10 * have.filter(Boolean).length) / have.length, `house rule: description 200+ characters, 3+ chapters, 5+ tags, 2+ titles, 3+ thumbnails; has ${desc} characters, ${chapters} chapters, ${tags} tags, ${titles} titles, ${kthumbs} thumbnails`);
  }
  const q = f("quality.json");
  if (q?.licence?.measured && q.licence.total > 0) read("safety", "picture licences", (10 * q.licence.safe) / q.licence.total, `${q.licence.safe} of ${q.licence.total} pictures under a safe licence`);
  if (q?.arc?.measured) read("script", "story arc", 10 - 2 * (q.arc.problems?.length ?? 0), `house rule: 10, minus 2 a problem (${q.arc.problems?.length ?? 0})`);
  const agents = f("agents.json")?.agents;
  // Sync is also the picture on the spoken word (engine/src/visual-sync.mjs), not only cuts and cards against the voice:
  // Deepwater 794 read sync 10/10 (99 % within 0.3 s) while its pictures showed only 53 % of spoken things (28 Dec audit).
  const vs = Array.isArray(agents) ? agents.find((/** @type {any} */ a) => a?.role === "visual-sync") : null;
  const vsShare = /visual sync (\d+)%/.exec(String(vs?.note ?? ""));
  if (vsShare) read("sync", "pictures on the spoken words", (10 * Number(vsShare[1])) / 60, `${vsShare[1]} % of spoken things on screen within 0.5 s against the 60 % floor`);
  const claims = safetyClaims(files);
  if (claims) read("safety", "claims", claims.score, claims.of);
  if (Array.isArray(agents)) {
    // The planner's guess, read only when the eyes' final picks were not measured: agents.json is written before
    // render/asset-rank/rerank.mjs looks at the pictures, so in test film 20 (18 Dec) it judged pictures the film never
    // showed (4 of 9 lines, 44 %) while the shown picks named their line in 6 of 19 shots (31.6 %, match-score.json).
    const match = agents.find((/** @type {any} */ a) => a?.role === "quality-picture-match");
    const pct = /\((\d+) ?%\)/.exec(String(match?.note ?? ""));
    if (pct && typeof f("match-score.json")?.share !== "number" && !shownMatch(f("timeline.json"))) read("pictures", "pictures that name their line (planned)", (10 * Number(pct[1])) / 85, `${pct[1]} % against the 85 % floor`);
  }
  const onFilm = shownMatch(f("timeline.json"));
  const shown = f("match-score.json");
  if (onFilm) read("pictures", onFilm.few ? "pictures the judges say show their line: too few judged" : "pictures the judges say show their line (the film as it plays)", (10 * onFilm.share) / 85, `${onFilm.matched} of ${onFilm.shots} pictures (${Math.round(onFilm.share)} %), ${onFilm.refused} refused, ${onFilm.unseen} not judged and counted as no, against the 85 % floor${onFilm.showsLine + onFilm.onlyTopic ? `; asked apart: ${onFilm.showsLine} show the line itself, ${onFilm.onlyTopic} only the story` : ""}`);
  else if (typeof shown?.share === "number" && Number(shown.shots) > 0) read("pictures", "pictures that name their line (as shown)", (10 * Number(shown.share)) / 85, `${shown.matched} of ${shown.shots} shown pictures name their line (${Math.round(shown.share)} %) against the 85 % floor`);
  if (f("rank-failed.json")) {
    read("pictures", "NOT RANKED: the picture ranking stopped, no reading of these pictures counts", 0, String(f("rank-failed.json").why ?? "").slice(0, 160));
    cap("pictures", "NOT RANKED", 0, "the picture ranking stopped");
  }
  for (const p of f("proof.json")?.numbers ?? []) if (PROOF_DIM[p?.id] && p.ok === false) cap(PROOF_DIM[p.id], `proof: ${p.id}`, SCORECARD.failedProofCap, `${p.value} against ${p.target}`);

  const dimensions = SCORECARD_DIMENSIONS.map(({ id, owner }) => {
    const rs = readings[id] ?? [];
    const cs = caps[id] ?? [];
    if (!rs.length) return { id, owner, score: null, measured: false, readings: rs, caps: cs, weakest: null };
    const low = rs.reduce((a, b) => (b.score < a.score ? b : a));
    const lowCap = cs.length ? cs.reduce((a, b) => (b.cap < a.cap ? b : a)) : null;
    const score = lowCap && lowCap.cap < low.score ? lowCap.cap : low.score;
    return { id, owner, score, measured: true, readings: rs, caps: cs, weakest: lowCap && lowCap.cap < low.score ? `${lowCap.from} (${lowCap.why})` : `${low.from} (${low.of})` };
  });
  const scored = dimensions.filter((d) => d.score !== null);
  const score = scored.length ? r1(scored.reduce((s, d) => s + Number(d.score), 0) / scored.length) : null;
  const lowest = scored.length ? Math.min(...scored.map((d) => Number(d.score))) : null;
  // A part nobody could read is no pass: the film is not Ready on it.
  const unread = /** @type {string[]} */ (attSeen?.unmeasured ?? []);
  const ready = !unread.length && scored.length === dimensions.length && score !== null && score >= SCORECARD.mean && lowest !== null && lowest >= SCORECARD.min;
  const below = scored.filter((d) => Number(d.score) < SCORECARD.mean).sort((a, b) => Number(a.score) - Number(b.score));
  const notes = [
    ...below.map((d) => msg("scorecard.weak", { dimension: d.id, score: Number(d.score), from: String(d.weakest), owner: d.owner })),
    ...dimensions.filter((d) => !d.measured).map((d) => msg("scorecard.unmeasured", { dimension: d.id, owner: d.owner })),
    ...unread.map((part) => msg("scorecard.partUnmeasured", { part, dimension: "retention" })),
  ];
  const verdict = msg("scorecard.verdict", { ready: ready ? 1 : 0, score: score ?? "", measured: scored.length, mean: SCORECARD.mean, min: SCORECARD.min });
  // The same average without the dimensions whose weakest reading is a house rule (a count turned into a score, e.g. title,
  // script, safety, packaging): those read 10 on nearly every film, so the plain average hides the weak ones (28 Dec audit).
  const measuredOnly = scored.filter((d) => !/house rule/.test(String(d.weakest ?? "")));
  const withoutHouseRules = measuredOnly.length ? r1(measuredOnly.reduce((t, d) => t + Number(d.score), 0) / measuredOnly.length) : null;
  return { score, withoutHouseRules, withoutHouseRulesOf: measuredOnly.length, outOf: 10, ready, measured: scored.length, of: dimensions.length, lowest, floor: { mean: SCORECARD.mean, min: SCORECARD.min }, dimensions, verdict, notes };
}

/** The safety rule: a real false statement or accusation holds the score at this or lower; open wording warnings cost by their rate. */
export const CLAIM_RULE = Object.freeze({ seriousMax: 3, perMinutes: 10 });

/**
 * Safety from the film's claims, by severity and by rate (31 Dec 2026: "10 minus 2 a warning" gave a 22-minute film 2/10 for
 * four superlatives, the same as a 4-minute film carrying twelve times their rate).
 * Serious: an accusation with no finding, a graphic death, a figure the run's sources show to be wrong (fact-check.json).
 * One holds the score at 3, each more takes another point. Otherwise each open warning (unsourced superlative, unnamed
 * source, undated "today", bare number) costs one point per ten minutes of film, a film counting as ten minutes at least.
 * A finding answered by a source line on the rendered film (source-lines.mjs) is not open.
 * @param {Record<string, any>} files @returns {{ score: number, serious: number, open: number, minutes: number, of: string } | null}
 */
export function safetyClaims(files) {
  const f = (/** @type {string} */ n) => files[n] ?? files["film." + n] ?? null;
  const warnings = f("upload-kit.json")?.safety;
  const agents = f("agents.json")?.agents;
  const facts = Array.isArray(agents) ? agents.filter((/** @type {any} */ a) => FACT_ROLES.includes(a?.role)) : [];
  if (!Array.isArray(warnings) && !facts.length) return null;
  const timeline = f("timeline.json");
  const findings = (/** @type {boolean} */ accusation) => facts.filter((/** @type {any} */ a) => (a.role === "quality-defamation") === accusation)
    .flatMap((/** @type {any} */ a) => (Array.isArray(a.findings) ? a.findings : []).filter((/** @type {any} */ x) => !resolvedOnScreen(x, a.role, timeline)));
  const warned = (Array.isArray(warnings) ? warnings : []).filter((/** @type {any} */ x) => x?.severity === "warn");
  const grave = (/** @type {any} */ x) => x.role === "quality-defamation" || x.code === "graphic-death";
  // The kit and the agents may both carry the same accusation: the larger count, not the sum.
  const accused = Math.max(warned.filter((/** @type {any} */ x) => x.role === "quality-defamation").length, findings(true).length);
  const wrong = (f("fact-check.json")?.findings ?? []).filter((/** @type {any} */ x) => x?.verdict === "wrong").length;
  const serious = accused + wrong + warned.filter((/** @type {any} */ x) => x.code === "graphic-death").length;
  const open = warned.filter((/** @type {any} */ x) => !grave(x)).length + findings(false).length;
  const seconds = Number(timeline?.durationSeconds) || Number(f("understanding.json")?.scenes?.at(-1)?.end) || 0;
  const minutes = Math.max(CLAIM_RULE.perMinutes, seconds / 60);
  const byRate = Math.max(0, 10 - (open * CLAIM_RULE.perMinutes) / minutes);
  const score = serious ? Math.max(0, Math.min(byRate, CLAIM_RULE.seriousMax - (serious - 1))) : byRate;
  return { score: r1(score), serious, open, minutes: r1(minutes), of: `house rule: ${serious} serious (${wrong} wrong figure(s), ${serious - wrong} accusation or graphic line), ${open} open warning(s) over ${r1(seconds / 60)} min` };
}

/** @param {ReturnType<typeof scorecard>} r */
export function scorecardMarkdown(r) {
  const L = [`# ${r.verdict.en}`, "", r.verdict.bn, ...(r.withoutHouseRules != null ? ["", `Without house-rule scores: ${r.withoutHouseRules}/10 over ${r.withoutHouseRulesOf} dimensions.`] : []), "", "| Dimension | Score | Weakest reading |", "|---|---|---|"];
  for (const d of r.dimensions) L.push(`| ${d.id} | ${d.score === null ? "not measured" : `${d.score}/10`} | ${d.weakest ?? "no reading in this film"} |`);
  if (r.notes.length) { L.push("", "## What keeps it below 8"); for (const n of r.notes) L.push(`- ${n.en}`, `  - ${n.bn}`); }
  L.push("", "Each dimension takes its weakest reading; a count turned into a score is marked as a house rule. Nothing here is guessed: an absent reading is \"not measured\".");
  return L.join("\n") + "\n";
}
