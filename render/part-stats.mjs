/**
 * The counters of a film rendered in parts, gathered for the joined report.
 *
 * A part render writes its own report beside its picture (`parts/part-3.part.json`, uploaded with the
 * part), and the join runs on a fresh counter set because it renders no shot. The Apollo film of
 * 28 Nov 2026 (run 46144113525) therefore reported `transitions: 0, designedShots: 0` although its
 * timeline asked for three transitions and one designed moment — the numbers the release gate and the
 * critic read were the join's own zeros, not the film's. Every counter the parts produced is added
 * here, and a part's warnings travel into the film's report, so a black stretch inside one part is
 * named in the report the gate sees.
 *
 * Two counters are NOT added: `segmentsRendered` and `segmentsCached` count the work one render did.
 * The join renders no shot, so its own zero is the truth about the join; the parts' reports still carry
 * what each part rendered, and the joined report must not claim the join re-rendered the film
 * (render/render.test.mjs: "the join renders no shot").
 */

import { wearRecord } from "../engine/src/credit-chips.mjs";
import { readFileSync } from "node:fs";

/** Counters of work done by one render: the join does none of it, so it does not inherit them. */
const NOT_MERGED = new Set(["segmentsRendered", "segmentsCached"]);

/**
 * Per-shot readings the parts measured, gathered whole (W8): `exposure` is each picture's measured mid-tone
 * (render/render-film.mjs), which the finish card reads for the brightness jump at every cut. The join draws no shot,
 * so before this its card measured nothing and said "0 jumps" on every film rendered in parts.
 */
const READINGS = Object.freeze(["exposure", "spareSwaps", "pictureChanges"]);

/**
 * @param {Record<string, any>} stats the joined render's own counters (mutated)
 * @param {string[]} warnings the joined render's own warnings (mutated)
 * @param {string[]} parts the picture files given to `--join`
 * @param {(file: string, encoding: "utf8") => string} [read] reads a part report (injectable for a test)
 * @returns {string[]} the part reports that were read
 */
export function mergePartStats(stats, warnings, parts, read = readFileSync) {
  /** @type {string[]} */
  const reports = [];
  for (const part of parts ?? []) {
    const beside = String(part).replace(/\.mp4$/i, "") + ".part.json";
    /** @type {any} */
    let report;
    try {
      report = JSON.parse(read(beside, "utf8"));
    } catch {
      // A part without its report (an older artifact, a re-make from a saved film) adds nothing.
      continue;
    }
    if (Number.isFinite(report?.stats?.sparesUsed)) stats.sparesUsed ??= 0;
    for (const key of Object.keys(stats)) {
      if (NOT_MERGED.has(key) || READINGS.includes(key)) continue;
      const counted = Number(report?.stats?.[key]);
      if (Number.isFinite(counted)) stats[key] += counted;
    }
    for (const key of READINGS) {
      const list = report?.stats?.[key];
      if (Array.isArray(list) && list.length) stats[key] = [...(Array.isArray(stats[key]) ? stats[key] : []), ...list];
    }
    for (const line of Array.isArray(report?.warnings) ? report.warnings : []) {
      const text = String(line);
      if (!warnings.includes(text)) warnings.push(text);
    }
    reports.push(beside);
  }
  return reports;
}

/** Keep the single-render and chunked-render source records identical.
 * @param {any} shot @param {any} spare */
export function useSpare(shot, spare) {
  delete shot.fileHash; delete shot.held;
  shot.url = spare.url;
  wearRecord(shot, spare);
  shot.sourceIn = spare.sourceIn ?? 0;
  if (Number.isFinite(spare.relevance)) shot.relevance = spare.relevance;
  else delete shot.relevance;
  if (spare.still) { shot.still = true; delete shot.speed; }
  else { delete shot.still; delete shot.move; delete shot.frame; delete shot.focus; }
}

// Only picture metadata can change at join. Never take timing or shot identity from a part.
const fields = ["type", "url", "sourceIn", "still", "sourceTitle", "sourcePageUrl", "licence", "credit", "chip",
  "relevance", "held", "text", "style", "shotType", "motion", "speed", "move", "frame", "focus", "crop", "fileHash"];

/** Record the final picture after all retries, including a neighbour hold or card.
 * @param {any[]} video @param {any[]} plan @param {{start:number,end:number}} range */
export function pictureChanges(video, plan, range) {
  const changes = [];
  for (let i = range.start; i < range.end; i++) {
    const v = video[i];
    if (v.url === plan[i].url && v.type === plan[i].type) continue;
    delete v.fileHash;
    if (v.type === "card") {
      wearRecord(v, {});
      for (const k of ["still", "relevance", "sourceIn", "spares", "held"]) delete v[k];
    }
    changes.push({ id: v.id, from: plan[i].url, picture: Object.fromEntries(fields.map(k => [k, v[k]])) });
  }
  return changes;
}

/** @param {any[]} video @param {any} stats */
export function reconcilePictures(video, stats) {
  const shots = new Map(video.map(v => [v.id, v]));
  const final = new Set();
  for (const { id, from, picture } of stats.pictureChanges ?? []) {
    const v = shots.get(id);
    final.add(id);
    if (!v || v.url !== from || !picture || !["clip", "card"].includes(picture.type)) continue;
    for (const k of fields) {
      if (picture[k] === undefined) delete v[k];
      else v[k] = picture[k];
    }
    if (v.type === "card") delete v.spares;
  }
  // Older parts only logged spare attempts. Follow their chain when the plan matches.
  for (const swap of stats.spareSwaps ?? []) {
    const v = shots.get(swap.id);
    if (final.has(swap.id) || !v || v.url !== swap.from) continue;
    const spare = v.spares?.find(s => s.url === swap.to);
    if (spare) useSpare(v, spare);
  }
}
