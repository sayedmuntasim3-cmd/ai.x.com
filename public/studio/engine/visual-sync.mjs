/**
 * W10: every spoken thing shown when it is said. Content sync, not cut sync (sync-audit.mjs measures cuts against
 * word edges; this measures whether the picture on screen AT the word is the thing the word names).
 *
 * Steps (pure, browser + Node):
 *  1. visualWords(words): the concrete visual words with their own start time: objects, people/roles, years,
 *     numbers and capitalised names (OBJECT_WORDS / PERSON_WORDS from sentence-tags.mjs, plus a niche lexicon).
 *  2. describe(shot): everything the shot says about its picture (brief, subject, title, tags, text, and the eyes
 *     model's own words `seen` / `caption` when a judge wrote them).
 *  3. visualSync(): per visual word, the shot on screen at that word; matched or not; lag = seconds from the word
 *     to the nearest shot that does show it (0 when on screen).
 *  4. retimeToWords(): moves a cut so a matching neighbour shot starts at (word start - lead) when that lands the
 *     match within 0.5 s; never shortens a shot below minSeconds; the voice never moves.
 *  5. searchRequests: entities with no shot within the window; the existing search stage takes them as extra queries.
 */
import { searchAnchor, anchored } from "./search-anchor.mjs";
import { OBJECT_WORDS, PERSON_WORDS } from "./sentence-tags.mjs";

export const VISUAL_SYNC = Object.freeze({
  /** a word is "landed" when its picture is on screen within this many seconds of it */
  withinSeconds: 0.5,
  /** the gate: at least this share of visual words must be on screen on time */
  passShare: 0.6,
  /** how far around a word we look for a shot that shows it */
  window: 6,
  /** a retimed shot starts this long before its word, so the picture is there as the word lands */
  lead: 0.15,
});

const STOP = new Set(["the", "a", "an", "and", "of", "in", "on", "at", "to", "it", "its", "was", "were", "is", "this", "that", "they", "he", "she", "we", "but", "then", "there", "their", "his", "her", "one", "when", "what", "how", "why", "who", "if", "so", "as", "by", "for", "with", "from", "not", "no", "yes", "let", "lets", "still", "and", "or", "after", "before", "within", "today", "now", "every", "each", "some", "many", "most", "all", "i", "you", "can", "could", "would", "should", "did", "does", "do", "had", "has", "have", "be", "been", "are", "my", "our", "your", "these", "those", "here", "just", "only", "even", "also", "once", "first", "last", "next", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"]);

const NOT_NAMES = new Set(["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "american", "americans", "english"]);

/** @param {string} s */
const clean = (s) => String(s ?? "").toLowerCase().replace(/[^\p{L}\p{N}-]/gu, "");
/** crude singular so "rods" matches "rod". @param {string} w */
const stem = (w) => (w.length > 3 && w.endsWith("ies") ? w.slice(0, -3) + "y" : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);

/**
 * @typedef {{ word: string, key: string, kind: "object"|"person"|"year"|"number"|"name", start: number, end: number }} VisualWord
 */

/**
 * @param {any} wordsIn  [{ text|word, start, end }] or { words }
 * @param {{ objects?: string[], people?: string[] }} [lex]
 * @returns {VisualWord[]}
 */
export function visualWords(wordsIn, lex = {}) {
  const list = (Array.isArray(wordsIn) ? wordsIn : wordsIn?.words ?? [])
    .map((/** @type {any} */ w) => ({ raw: String(w.text ?? w.word ?? ""), start: Number(w.start), end: Number(w.end ?? w.start) }))
    .filter((/** @type {any} */ w) => w.raw && Number.isFinite(w.start));
  const objects = new Set([...OBJECT_WORDS, ...(lex.objects ?? [])].filter((x) => !x.includes(" ")).map((x) => stem(clean(x))));
  const people = new Set([...PERSON_WORDS, ...(lex.people ?? [])].filter((x) => !x.includes(" ")).map((x) => stem(clean(x))));
  // Words too generic to name a picture on their own.
  for (const g of ["problem", "design", "plant", "well", "lift", "party", "dance", "trial", "charges", "setbacks", "timeline", "report", "city", "company", "firm", "people", "owner", "owners", "manager", "managers", "plane", "train", "jack", "jacks", "saw", "saws", "gate", "gates", "accident", "investigation"]) { objects.delete(stem(g)); people.delete(stem(g)); }
  /** @type {VisualWord[]} */
  const out = [];
  let sentenceStart = true;
  for (let i = 0; i < list.length; i += 1) {
    const w = list[i];
    const c = clean(w.raw);
    const k = stem(c);
    const cap = /^[A-Z][a-z]/.test(w.raw.replace(/^[^\p{L}]+/u, ""));
    if (c && !STOP.has(c)) {
      if (/^\d{4}$/.test(c) && Number(c) >= 1500 && Number(c) <= 2100) out.push({ word: c, key: c, kind: "year", start: w.start, end: w.end });
      else if (/^\d/.test(c)) out.push({ word: c, key: c, kind: "number", start: w.start, end: w.end });
      else if (objects.has(k)) out.push({ word: c, key: k, kind: "object", start: w.start, end: w.end });
      else if (people.has(k)) out.push({ word: c, key: k, kind: "person", start: w.start, end: w.end });
      else if (cap && !sentenceStart && c.length > 2 && !NOT_NAMES.has(c)) out.push({ word: c, key: k, kind: "name", start: w.start, end: w.end });
    }
    sentenceStart = /[.!?]["')\]]*$/.test(w.raw);
  }
  // One entity said again within 2 s is one thing to show.
  return out.filter((v, i) => !out.slice(0, i).some((p) => p.key === v.key && v.start - p.start < 2));
}

/** Everything a shot says about the picture it holds. @param {any} shot */
export function describe(shot) {
  const parts = [shot?.brief, shot?.subject, shot?.title, shot?.sourceTitle, shot?.text, shot?.caption, shot?.seen, shot?.query, ...(Array.isArray(shot?.tags) ? shot.tags : []), ...(Array.isArray(shot?.seen) ? shot.seen : [])];
  return parts.filter(Boolean).join(" ").toLowerCase();
}

/** Does this shot's description show the visual word? @param {string} desc @param {VisualWord} v */
export function shows(desc, v) {
  if (!desc) return false;
  if (v.kind === "year" || v.kind === "number") return desc.includes(v.key);
  const toks = desc.split(/[^\p{L}\p{N}-]+/u).map(stem);
  return toks.includes(v.key);
}

/** @param {any[]} shots @param {number} t */
const shotAt = (shots, t) => shots.findIndex((s) => Number(s.start) <= t + 1e-6 && t < Number(s.end) - 1e-6);

/**
 * @param {{ words: any, shots: any[], lex?: { objects?: string[], people?: string[] }, within?: number, window?: number }} o
 */
export function visualSync(o) {
  const within = o.within ?? VISUAL_SYNC.withinSeconds;
  const window = o.window ?? VISUAL_SYNC.window;
  const vws = visualWords(o.words, o.lex);
  const descs = o.shots.map(describe);
  /** @type {any[]} */
  const items = [];
  for (const v of vws) {
    const at = shotAt(o.shots, v.start);
    let lag = null;
    let match = -1;
    // The matching shot closest to the word, in time (0 when the word falls inside it).
    for (let i = 0; i < o.shots.length; i += 1) {
      const s = o.shots[i];
      if (Number(s.end) < v.start - window || Number(s.start) > v.start + window) continue;
      if (!shows(descs[i], v)) continue;
      const d = v.start >= Number(s.start) && v.start < Number(s.end) ? 0 : Math.min(Math.abs(Number(s.start) - v.start), Math.abs(v.start - Number(s.end)));
      if (lag === null || d < lag) { lag = d; match = i; }
    }
    // A shot ending just before the word is on screen only if the word is not yet over its own span: lag stays as distance.
    items.push({ word: v.word, kind: v.kind, at: round(v.start), shot: at >= 0 ? o.shots[at].id ?? at : null, shotIndex: at, matchShotIndex: match, onScreen: lag === 0, lag: lag === null ? null : round(lag), landed: lag !== null && lag <= within });
  }
  const total = items.length;
  const onScreen = items.filter((x) => x.onScreen).length;
  const landed = items.filter((x) => x.landed).length;
  const lags = items.filter((x) => x.lag !== null).map((x) => x.lag).sort((a, b) => a - b);
  const missing = items.filter((x) => x.lag === null);
  return {
    total,
    onScreen,
    landed,
    /** the headline: share of visual words whose matching picture is on screen within 0.5 s */
    accuracy: total ? round(landed / total, 3) : null,
    exactAccuracy: total ? round(onScreen / total, 3) : null,
    meanLag: lags.length ? round(lags.reduce((a, b) => a + b, 0) / lags.length) : null,
    medianLag: lags.length ? lags[Math.floor(lags.length / 2)] : null,
    noPicture: missing.length,
    withinSeconds: within,
    passShare: VISUAL_SYNC.passShare,
    pass: total === 0 ? true : landed / total >= VISUAL_SYNC.passShare,
    items,
    searchRequests: searchRequests(missing),
  };
}

/** Entities no shot within the window shows: asked of the existing search stage as extra queries. @param {any[]} missing */
function searchRequests(missing) {
  const seen = new Set();
  /** @type {{ entity: string, kind: string, at: number }[]} */
  const out = [];
  for (const m of missing) {
    if (seen.has(m.word) || m.kind === "number") continue; // numbers are drawn as cards, not searched
    seen.add(m.word);
    out.push({ entity: m.word, kind: m.kind, at: m.at });
  }
  return out;
}

/**
 * Move a cut so a matching shot is on screen as its word lands. Only adjacent cuts move, only when the shot that
 * shows the word is the neighbour (previous: it ends too early; next: it starts too late), only within `reach`,
 * and no shot ends up shorter than minSeconds. The voice never moves.
 * @param {any[]} shotsIn @param {{ words: any, lex?: any, minSeconds?: number, reach?: number, lead?: number }} o
 * @returns {{ shots: any[], moved: number, before: any, after: any }}
 */
export function retimeToWords(shotsIn, o) {
  const shots = shotsIn.map((s) => ({ ...s }));
  const minLen = o.minSeconds ?? 1.0;
  const reach = o.reach ?? 3;
  const lead = o.lead ?? VISUAL_SYNC.lead;
  const before = visualSync({ words: o.words, shots, lex: o.lex });
  let moved = 0;
  const locked = new Set(); // a cut already placed for a word is not moved again for another
  const setCut = (/** @type {number} */ i, /** @type {number} */ t) => { // cut between shots[i-1] and shots[i]
    const a = shots[i - 1], b = shots[i];
    if (Math.abs(Number(a.end) - Number(b.start)) > 0.05) return false;
    if (t - Number(a.start) < minLen || Number(b.end) - t < minLen) return false;
    a.end = round(t, 3); b.start = round(t, 3);
    for (const s of [a, b]) if (Number.isFinite(Number(s.seconds))) s.seconds = round(Number(s.end) - Number(s.start), 3);
    return true;
  };
  for (const it of before.items) {
    if (it.landed || it.lag === null || it.shotIndex < 0) continue;
    const m = it.matchShotIndex;
    const w = it.at;
    if (m === it.shotIndex + 1 && !locked.has(m)) { // matching shot starts after the word: pull its cut earlier
      const t = Math.max(w - lead, Number(shots[m].start) - reach);
      if (Number(shots[m].start) - t <= reach && setCut(m, t)) { locked.add(m); moved += 1; }
    } else if (m === it.shotIndex - 1 && !locked.has(it.shotIndex)) { // matching shot ended before the word: push its cut later
      const t = Math.min(w + lead + 0.5, Number(shots[m].end) + reach);
      if (t - Number(shots[m].end) <= reach && setCut(it.shotIndex, t)) { locked.add(it.shotIndex); moved += 1; }
    }
  }
  const after = visualSync({ words: o.words, shots, lex: o.lex });
  return { shots, moved, before: { accuracy: before.accuracy, meanLag: before.meanLag }, after: { accuracy: after.accuracy, meanLag: after.meanLag } };
}

/** The gate's finding in the shape the crew report uses. @param {ReturnType<typeof visualSync>} r */
export function visualSyncFindings(r) {
  const findings = r.pass ? [] : [{ gate: "visual-sync", code: "critic.visualSync", severity: "block", note: `only ${Math.round((r.accuracy ?? 0) * 100)}% of spoken things are on screen within ${r.withinSeconds}s (need ${Math.round(r.passShare * 100)}%); ${r.noPicture} have no picture` }];
  return { role: "visual-sync", file: "engine/src/visual-sync.mjs", ran: true, ranBy: "code", pass: r.pass, found: findings.length, note: `visual sync ${r.accuracy === null ? "n/a" : Math.round(r.accuracy * 100) + "%"}, mean lag ${r.meanLag ?? "n/a"} s`, findings };
}

/** @param {number} n @param {number} [d] */
function round(n, d = 2) { const f = 10 ** d; return Math.round(n * f) / f; }

/**
 * Entities the scene's own words name that no seeable of the scene covers: returned as extra seeables with exact
 * queries, so the EXISTING search stage (prependSeeableQueries in research-crew.mjs) goes and finds a picture for
 * them. No new search stage, no network here.
 * @param {any[]} words the scene's words @param {{ kind: string, name: string }[]} seeables @param {string} subject the film's subject
 * @param {{ objects?: string[], people?: string[] }} [lex] @param {number} [max]
 * @returns {{ kind: "person"|"place"|"object", name: string, queries: string[] }[]}
 */
export function entityGaps(words, seeables, subject, lex = {}, max = 3) {
  const have = seeables.map((s) => String(s.name ?? "").toLowerCase());
  const out = [];
  for (const v of visualWords(words, lex)) {
    if (v.kind === "number" || v.kind === "year") continue;
    if (have.some((h) => h.split(/[^\p{L}\p{N}-]+/u).map(stem).includes(v.key))) continue;
    const subj = String(subject ?? "").trim();
    // Dec 17: the topic's anchor keeps the search on the film ("towers lighthouse"); the whole topic glued on found
    // nothing and the bare word ("towers") found any tower on Earth (engine/src/search-anchor.mjs).
    const anchor = searchAnchor(subj);
    const kind = v.kind === "name" ? "place" : v.kind === "person" ? "person" : "object";
    const queries = !anchor ? [v.word] : kind === "person" ? [anchored(v.word, anchor), v.word] : kind === "place" ? [anchored(v.word, anchor), v.word, anchor] : [anchored(v.word, anchor), anchor];
    out.push({ kind: /** @type {"person"|"place"|"object"} */ (kind), name: v.word, queries: [...new Set(queries)] });
    if (out.length >= max) break;
  }
  return out;
}
