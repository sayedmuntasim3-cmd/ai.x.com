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

import { readFileSync } from "node:fs";

/** What a shot says about its picture. Never its timing or its identity: those stay the plan's. */
const PICTURE = Object.freeze(["type", "url", "sourceIn", "still", "sourceTitle", "sourcePageUrl", "licence", "credit", "creditTop", "chip", "author",
  "relevance", "held", "text", "style", "shotType", "motion", "speed", "move", "frame", "focus", "crop", "playsOn", "fileHash", "graphic", "ai", "aiGenerated"]);

/** A shot's picture record now, to travel with its segment or its part. @param {any} v */
export const pictureOf = (v) => Object.fromEntries(PICTURE.filter((k) => v[k] !== undefined).map((k) => [k, v[k]]));

/** Give a shot the picture record another draw of it ended with. @param {any} v changed in place @param {any} picture */
export function wearPicture(v, picture) {
  if (!picture || (picture.type !== "clip" && picture.type !== "card")) return;
  for (const k of PICTURE) { if (picture[k] === undefined) delete v[k]; else v[k] = picture[k]; }
  if (v.type === "card") delete v.spares;
}

/**
 * The shots whose picture is no longer the planned one (a spare, a held neighbour, a stand-in card).
 * @param {any[]} video @param {{ url: any, type: any }[]} planned @param {{ start: number, end: number }} range
 */
export function pictureChanges(video, planned, range) {
  const out = [];
  for (let i = range.start; i < range.end; i += 1) {
    const v = video[i];
    if (v.url !== planned[i].url || v.type !== planned[i].type) out.push({ id: String(v.id), from: planned[i].url, picture: pictureOf(v) });
  }
  return out;
}

/** The join draws no shot: it takes what each part really drew. @param {any[]} video changed in place @param {any[]} changes @returns {number} */
export function applyPictureChanges(video, changes) {
  const shots = new Map((video ?? []).map((v) => [String(v.id), v]));
  let applied = 0;
  for (const c of changes ?? []) {
    const v = shots.get(String(c?.id));
    if (!v || v.url !== c.from) continue;
    wearPicture(v, c.picture);
    applied += 1;
  }
  return applied;
}

/** Counters of work done by one render: the join does none of it, so it does not inherit them. */
const NOT_MERGED = new Set(["segmentsRendered", "segmentsCached"]);

/**
 * Per-shot readings the parts measured, gathered whole (W8): `exposure` is each picture's measured mid-tone
 * (render/render-film.mjs), which the finish card reads for the brightness jump at every cut. The join draws no shot,
 * so before this its card measured nothing and said "0 jumps" on every film rendered in parts.
 */
const READINGS = Object.freeze(["exposure", "pictureChanges", "spareSwaps", "drawingReceipts", "designedCards"]);

/** Numbers added key by key, nested objects too; lists joined. @param {any} to @param {any} from @returns {any} */
function sumCounts(to, from) {
  const out = { ...to };
  for (const [k, v] of Object.entries(from ?? {})) {
    if (typeof v === "number") out[k] = (Number(out[k]) || 0) + v;
    else if (Array.isArray(v)) out[k] = [...(Array.isArray(out[k]) ? out[k] : []), ...v];
    else if (v && typeof v === "object") out[k] = sumCounts(out[k] ?? {}, v);
  }
  return out;
}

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
    if (Number.isFinite(Number(report?.stats?.sparesUsed))) stats.sparesUsed ??= 0;
    for (const key of Object.keys(stats)) {
      if (NOT_MERGED.has(key) || READINGS.includes(key)) continue;
      const counted = Number(report?.stats?.[key]);
      if (Number.isFinite(counted)) stats[key] += counted;
    }
    for (const key of READINGS) {
      const list = report?.stats?.[key];
      if (Array.isArray(list) && list.length) stats[key] = [...(Array.isArray(stats[key]) ? stats[key] : []), ...list];
    }
    // The colourist's pass (render/grade-match.mjs) ran on each part: its counts are summed, so the film's report says what it did.
    if (report?.stats?.gradeMatch && typeof report.stats.gradeMatch === "object") stats.gradeMatch = sumCounts(stats.gradeMatch ?? {}, report.stats.gradeMatch);
    for (const line of Array.isArray(report?.warnings) ? report.warnings : []) {
      const text = String(line);
      if (!warnings.includes(text)) warnings.push(text);
    }
    reports.push(beside);
  }
  return reports;
}
