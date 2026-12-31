/**
 * The photo-poor topic strategy (W13). Pure (browser + Node): no disk, no network.
 *
 * Many disasters have almost no free real photographs (Hyatt: 0 real event photos, 46 report figures, 354 owner AI
 * illustrations). The top channels still look cinematic. For every scene the picture is chosen in this order:
 *   real archive photo > report figure (a document: paper move, highlight) > mechanism (3D/2D) > map / route > owner AI illustration > kinetic type.
 * Variety is a rule on top of the ladder: never 3 shots of one kind in a row; AI illustrations at most 30 % of the film and never
 * for a line that makes a claim about a real person or a specific fact (a number, a date, a name, a quote).
 * An AI illustration is tagged (`ai: true`), carries the chip "Illustration", is counted for the upload kit's disclosure and is
 * never shown as a real record. Cards of Pack D (card share) and motion (W8) are not touched here: only a plain kinetic card
 * may give way to a picture, never the other way round.
 * Since 23 Dec 2026 one thing comes before the ladder on such a card: a library picture chosen for that very line and accepted by our eyes.
 */

import { isPlainTextCard, isVideoUrl } from "./split-shots.mjs";
import { REPEAT_RULE } from "./footage-variety.mjs";

export const LADDER = Object.freeze(["photo", "figure", "mechanism", "map", "ai", "kinetic"]);
export const STRATEGY_RULE = Object.freeze({ maxRun: 2, aiShareMax: 0.3, repeatSeconds: REPEAT_RULE.windowSeconds, aiChip: "Illustration" });

/** @param {any} v @returns {"photo" | "figure" | "mechanism" | "map" | "ai" | "kinetic" | "graphic" | "black"} */
export function strategyKind(v) {
  if (!v || v.type === "black") return "black";
  if (v.ai === true || v.aiGenerated === true || /owner-ai-/.test(String(v.url ?? ""))) return "ai";
  if (v.map) return "map";
  if (v.graphic?.template === "mechanism" || v.shotType === "diagram" || v.kit || /^(mechanism|3d)/i.test(String(v.graphic?.template ?? ""))) return "mechanism";
  if (v.type === "card") {
    if (v.shotType === "document" || v.graphic?.template === "document") return "figure";
    // One classifier for "a plain narrator card": split-shots.mjs isPlainTextCard (same rule as #406 blank-shots). Any other card is designed (a number, a date, a title...).
    return isPlainTextCard(v) || (!v.graphic && !v.chart && !v.counter && !v.split?.length && !v.highlight && !String(v.text ?? "").trim()) ? "kinetic" : "graphic";
  }
  if (/^figure\b|\bfig\.? ?\d|\b(nist|nbs)\b|report/i.test(String(v.sourceTitle ?? ""))) return "figure";
  return "photo";
}

/** A line that makes a claim about a real person or a specific fact: no AI illustration may stand for it. @param {string} text @param {string[]} [people] */
export function claimsFact(text, people = []) {
  const t = String(text ?? "");
  // A number or a date alone is not a claim about the picture (nearly every line of a documentary has one; the shot says "Illustration"): a quote is.
  if (/["“”]/.test(t)) return true;
  if (/\b(killed|died|dead|victims?|injured|survivors?|fatal\w*|blamed|negligen\w*|guilty|convicted|licen[sc]e)\b/i.test(t)) return true;
  if (/\b(mr|mrs|ms|dr|engineer|inspector|captain|president|mayor)\.?\s+[A-Z]/.test(t)) return true;
  const lower = t.toLowerCase();
  return people.some((p) => p && lower.includes(String(p).toLowerCase()));
}

/**
 * What the film looks like by kind, the longest same-kind run and the plain cards.
 * @param {any[]} video
 */
export function strategyMeasure(video) {
  const shots = (video ?? []).filter((v) => v && v.type !== "black");
  /** @type {Record<string, number>} */ const count = {};
  let longest = 0, run = 0, prev = "";
  for (const v of shots) { const k = strategyKind(v); count[k] = (count[k] ?? 0) + 1; run = k === prev ? run + 1 : 1; prev = k; longest = Math.max(longest, run); }
  const n = shots.length || 1;
  /** @type {Record<string, number>} */ const share = {};
  for (const [k, c] of Object.entries(count)) share[k] = Math.round((c / n) * 1000) / 10;
  return { shots: shots.length, count, share, longestSameKindRun: longest, plainCards: count.kinetic ?? 0, aiShare: share.ai ?? 0 };
}

/** Would placing `kind` at index i make a run of 3+ with its neighbours? @param {string[]} kinds @param {number} i @param {string} kind */
export function makesRun(kinds, i, kind) {
  const at = (/** @type {number} */ j) => (j === i ? kind : kinds[j]);
  let l = 0, r = 0;
  while (i - l - 1 >= 0 && at(i - l - 1) === kind) l += 1;
  while (i + r + 1 < kinds.length && at(i + r + 1) === kind) r += 1;
  return l + 1 + r > STRATEGY_RULE.maxRun;
}

/**
 * Library pictures onto the shots they were chosen for, before the empty shots are repaired. The repair (blank-shots.mjs) fills every empty
 * shot of a locked film with a bank picture even when no word fits, so by the time `applyStrategy` runs no plain card is left (Deepwater run
 * 51461947355: 75 empty -> 0, then "0 shots re-chosen"). Only an empty shot or a plain card is given one, or the very outside picture a
 * pick beat side by side (`replaces`); each picture is shown once.
 * Changes `video` in place. @param {any[]} video @param {any[]} picks entries with `for: {start, end}`
 * @param {{ empty?: Iterable<string>, bad?: Set<string>, people?: string[], narrationAt?: (a: number, b: number) => string, aiShareMax?: number }} [o]
 * @returns {{ id: string, url: string }[]}
 */
export function seatForLines(video, picks, o = {}) {
  const empty = new Set([...(o.empty ?? [])].map(String));
  const kinds = video.map((v) => (empty.has(String(v.id)) ? "kinetic" : strategyKind(v)));
  const max = Math.floor((kinds.filter((k) => k !== "black").length || 1) * (o.aiShareMax ?? STRATEGY_RULE.aiShareMax));
  let used = kinds.filter((k) => k === "ai").length;
  /** @type {{ id: string, url: string }[]} */ const seated = [];
  for (const p of picks ?? []) {
    if (used >= max) break;
    if (!p?.for || !p.url || o.bad?.has(String(p.url)) || video.some((v) => v.url === p.url)) continue;
    // A long shot may have been cut into parts since the picture was chosen: it takes the longest part that lies mostly inside its line.
    let at = -1, most = 0;
    for (let i = 0; i < video.length; i += 1) {
      const a = Number(video[i].start), b = Number(video[i].end), over = Math.min(b, p.for.end) - Math.max(a, p.for.start);
      // A pick that won the side-by-side test against the outside picture on this line (local/library-lines.mjs upgradeLines) takes
      // that picture's place; any other pick takes only an empty shot or a plain card.
      const mine = p.replaces ? kinds[i] === "photo" && (video[i].url === p.replaces || (p.replacesPage && video[i].sourcePageUrl === p.replacesPage)) : kinds[i] === "kinetic";
      if (!mine || over < (b - a) / 2 || over <= most || makesRun(kinds, i, "ai")) continue;
      if (claimsFact(o.narrationAt ? o.narrationAt(a, b) : String(video[i].text ?? ""), o.people)) continue;
      at = i; most = over;
    }
    if (at < 0) continue;
    const v = video[at];
    for (const f of ["text", "kinetic", "graphic", "split", "highlight", "counter", "chart", "style", "designFill", "spares"]) delete v[f];
    Object.assign(v, { type: "clip", url: p.url, sourcePageUrl: p.sourcePageUrl ?? null, licence: p.licence ?? null, sourceTitle: p.title ?? "", sourceIn: 0, still: !isVideoUrl(p.url), motion: isVideoUrl(p.url) ? "none" : "push", held: false, shotType: "reconstruction", ai: true, aiGenerated: true, chip: STRATEGY_RULE.aiChip });
    kinds[at] = "ai"; used += 1;
    seated.push({ id: String(v.id), url: String(p.url) });
  }
  return seated;
}

/**
 * Re-choose the pictures of a plan by the ladder and the variety rule. Only a plain kinetic card, or the 3rd+ shot of a run of one
 * kind, is replaced; a real photo, a figure, a mechanism or a map already in the plan is never taken away.
 * @param {any[]} video
 * @param {{ photos?: any[], figures?: any[], ai?: any[], people?: string[], narrationAt?: (a: number, b: number) => string, aiShareMax?: number }} [o]
 *   figures / ai: candidate pictures `{ url, sourcePageUrl, licence, title }`
 * @returns {{ video: any[], changes: { id: string, from: string, to: string, url?: string }[], before: ReturnType<typeof strategyMeasure>, after: ReturnType<typeof strategyMeasure> }}
 */
export function applyStrategy(video, o = {}) {
  const out = (video ?? []).map((v) => ({ ...v }));
  const before = strategyMeasure(out);
  const kinds = out.map(strategyKind);
  const live = out.filter((v) => v.type !== "black").length || 1;
  const aiMax = Math.floor(live * (o.aiShareMax ?? STRATEGY_RULE.aiShareMax));
  let aiUsed = kinds.filter((k) => k === "ai").length;
  /** @type {Map<string, number>} */ const lastAt = new Map();
  for (const v of out) if (v.url) lastAt.set(String(v.url), Math.max(lastAt.get(String(v.url)) ?? -Infinity, Number(v.start)));
  /** @type {Map<string, number>} */ const used = new Map();
  const fresh = (/** @type {any} */ p, /** @type {number} */ start) => p?.url && !out.some((x) => x.url === p.url && Math.abs(Number(x.start) - start) < STRATEGY_RULE.repeatSeconds);
  const pick = (/** @type {any[]} */ list, /** @type {number} */ start) => (list ?? []).filter((p) => fresh(p, start)).sort((a, b) => (used.get(a.url) ?? 0) - (used.get(b.url) ?? 0))[0] ?? null;
  // A picture chosen and checked for this very line (local/library-lines.mjs) goes first: the photos and figures below are taken by
  // least use, without reading the line. It stands only over its own words, never as a filler elsewhere.
  const forLine = (/** @type {any} */ v) => (o.ai ?? []).find((p) => p?.for && Math.min(Number(v.end), p.for.end) - Math.max(Number(v.start), p.for.start) >= (Number(v.end) - Number(v.start)) / 2 && fresh(p, Number(v.start))) ?? null;
  const anyLine = (o.ai ?? []).filter((p) => !p?.for);
  /** @type {{ id: string, from: string, to: string, url?: string }[]} */ const changes = [];
  for (let i = 0; i < out.length; i += 1) {
    const v = out[i], k = kinds[i];
    const runTooLong = (k === "figure" || k === "ai") && // a real photo is never taken away
       makesRun(kinds, i, k) && i > 0 && kinds[i - 1] === k && kinds[i - 2] === k;
    if (!(k === "kinetic" || runTooLong)) continue;
    const said = o.narrationAt ? o.narrationAt(Number(v.start), Number(v.end)) : String(v.text ?? "");
    // The ladder, skipping what the plan cannot offer here: photo (the picture step's job), figure, mechanism / map (made by their own steps), then AI, then keep.
    const matched = aiUsed < aiMax && !claimsFact(said, o.people) ? forLine(v) : null;
    for (const want of /** @type {("photo" | "figure" | "ai")[]} */ (matched ? ["ai", "photo", "figure"] : ["photo", "figure", "ai"])) {
      if (want === k || makesRun(kinds, i, want)) continue;
      const cand = want === "photo" ? pick(o.photos ?? [], Number(v.start)) : want === "figure" ? pick(o.figures ?? [], Number(v.start)) : (aiUsed < aiMax && !claimsFact(said, o.people) ? matched ?? pick(anyLine, Number(v.start)) : null);
      if (!cand) continue;
      // Only a clip picked for this line plays as one: everything else is chosen exactly as before the library.
      const moving = cand === matched && isVideoUrl(cand.url);
      const base = { type: "clip", url: cand.url, sourcePageUrl: cand.sourcePageUrl ?? null, licence: cand.licence ?? null, sourceTitle: cand.title ?? "", still: !moving, motion: moving ? "none" : "push", held: false, ...(moving ? { sourceIn: 0 } : {}) };
      for (const f of ["text", "kinetic", "graphic", "split", "highlight", "counter", "chart", "style", "designFill"]) delete v[f];
      Object.assign(v, base, want === "photo" ? { shotType: "archival-photo" } : want === "figure" ? { shotType: "document", frame: "print", style: "paper" } : { shotType: "reconstruction", ai: true, chip: STRATEGY_RULE.aiChip, aiGenerated: true });
      if (want === "ai") aiUsed += 1;
      used.set(cand.url, (used.get(cand.url) ?? 0) + 1);
      kinds[i] = want;
      changes.push({ id: String(v.id), from: k, to: want, url: cand.url });
      break;
    }
  }
  return { video: out, changes, before, after: strategyMeasure(out) };
}
