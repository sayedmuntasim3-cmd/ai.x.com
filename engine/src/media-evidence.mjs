/**
 * M3/M6 shared media evidence: what was placed in a shot, who it belongs to,
 * what its licence allows, whether eyes actually looked at it, and whether its
 * place and era agree with the narration.
 *
 * This module is the ONE place that decides those verdicts. The picture picker
 * writes a snapshot of it beside each pick (render/asset-rank/rerank.mjs), and
 * the release review reads it back through the same functions
 * (engine/src/bossism.mjs, the `visual` gate). Two vocabularies for "was this
 * picture checked" is what let an unreviewed picture pass as release-approved
 * before: the picker wrote "eyes", the gate only counted "fit", and the gate
 * that did count it was a note.
 *
 * Fail-closed rules, all tested in engine/test/media-evidence.test.mjs:
 *  - A pick is VERIFIED only when a recorded verdict says it shows the line:
 *    a vision score, a critic's `fits: true`, a judge's order, or a text
 *    decision. A review word alone is not proof.
 *  - A missing verdict is UNREVIEWED, never VERIFIED.
 *  - A licence is free only from FREE_LICENCES with a page and an asset URL.
 *  - Place and era are unknown unless measured; a historical shot whose era
 *    score says "modern" is a MISMATCH.
 */

import { FREE_LICENCES } from "./film-media.mjs";

/**
 * How a placed picture was checked.
 * @typedef {"VERIFIED" | "UNREVIEWED" | "REJECTED" | "NO_MEDIA"} ReviewVerdict
 * @typedef {"FREE" | "INCOMPLETE" | "NOT_FREE"} RightsVerdict
 * @typedef {"AGREE" | "MISMATCH" | "UNKNOWN"} MatchVerdict
 */

/** Review words that mean a real check ran (the picker's and the judge's). */
export const VERIFIED_REVIEWS = Object.freeze(["fit", "eyes", "text", "verified"]);

/** Review words that mean a check ran and refused the picture. */
export const REJECTED_REVIEWS = Object.freeze(["none-fit", "critic-miss"]);

/** The lowest place/era score that counts as agreement. Both are softmax
 * probabilities over the prompt groups (0.5 = this prompt group wins), so 0.5
 * is "the picture agrees more than any competing prompt", not an invented
 * similarity floor. */
export const MATCH_FLOOR = 0.5;

/** @param {unknown} n @returns {number | null} */
const num = (n) => (Number.isFinite(Number(n)) && n !== null && n !== "" ? Number(n) : null);

/**
 * Did eyes, the critic, the judge or a text decision really read this pick?
 * @param {any} row one media row (media-C1.json `shots[]`)
 * @returns {{ verdict: ReviewVerdict, by: string, score: number | null, reason: string }}
 */
export function reviewEvidence(row) {
  if (!row) return { verdict: "NO_MEDIA", by: "none", score: null, reason: "no shot row" };
  if (row.status !== "found" && row.status !== "illustration") {
    return { verdict: "NO_MEDIA", by: "none", score: null, reason: `status ${row.status ?? "unknown"}` };
  }
  const word = String(row.review ?? "").trim().toLowerCase();
  const why = row.why ?? {};
  const score = num(why?.vision?.best) ?? num(why?.vision?.score) ?? num(row.vision?.best);
  const critic = why?.critic ?? null;
  if (REJECTED_REVIEWS.includes(word) || critic?.fits === false) {
    return { verdict: "REJECTED", by: critic?.by ?? word, score, reason: String(critic?.why ?? why?.vision?.reason ?? "its own critic refused it").slice(0, 240) };
  }
  if (word === "text") return { verdict: "VERIFIED", by: "text", score, reason: "decided by its own words, nothing else came close" };
  if (row.status === "illustration") return { verdict: "VERIFIED", by: "illustration", score, reason: "a labelled illustration, marked in the picture" };
  if (word === "fit") return { verdict: "VERIFIED", by: "judge", score, reason: "the footage judge answered and kept it" };
  if (VERIFIED_REVIEWS.includes(word) && (score !== null || critic?.fits === true)) {
    return { verdict: "VERIFIED", by: word, score, reason: String(why?.vision?.reason ?? critic?.why ?? "scored for this sentence").slice(0, 240) };
  }
  // Everything else (unreviewed, bank, film-pool, before, held, designed-moment, no word at all) is not a check.
  return { verdict: "UNREVIEWED", by: word || "none", score, reason: word ? `review "${word}" is not a verdict on this picture` : "no review was recorded" };
}

/**
 * The licence record of a pick: the id, its page, the asset itself, the
 * creator and whether a credit is required.
 * @param {any} pick
 * @returns {{ verdict: RightsVerdict, licenseId: string | null, licenseUrl: string | null, pageUrl: string | null, assetUrl: string | null, creator: string | null, attributionRequired: boolean, missing: string[] }}
 */
export function rightsEvidence(pick) {
  const licence = pick?.licence ?? null;
  const licenseId = licence?.licenseId ? String(licence.licenseId) : null;
  const pageUrl = pick?.sourcePageUrl ? String(pick.sourcePageUrl) : null;
  const assetUrl = pick?.mediaUrl ? String(pick.mediaUrl) : pick?.previewUrl ? String(pick.previewUrl) : null;
  const creator = pick?.creator ? String(pick.creator) : licence?.creator ? String(licence.creator) : null;
  const attributionRequired = Boolean(licence?.attributionRequired) || licenseId === "CC-BY";
  /** @type {string[]} */
  const missing = [];
  if (!licenseId) missing.push("licence id");
  if (!pageUrl) missing.push("source page");
  if (!assetUrl) missing.push("asset URL");
  if (attributionRequired && !creator) missing.push("creator (a credit is required)");
  /** @type {RightsVerdict} */
  const verdict = licenseId === null ? "NOT_FREE" : !FREE_LICENCES.includes(licenseId) ? "NOT_FREE" : missing.length ? "INCOMPLETE" : "FREE";
  return { verdict, licenseId, licenseUrl: licence?.licenseUrl ? String(licence.licenseUrl) : null, pageUrl, assetUrl, creator, attributionRequired, missing };
}

/**
 * Does the picture's place agree with the film's place? The picker's `place`
 * is a probability over its place prompts.
 * @param {any} why the row's `why`
 * @returns {{ verdict: MatchVerdict, score: number | null }}
 */
export function placeEvidence(why) {
  const score = num(why?.score?.place) ?? num(why?.place);
  if (score === null) return { verdict: "UNKNOWN", score: null };
  return { verdict: score >= MATCH_FLOOR ? "AGREE" : "UNKNOWN", score };
}

/**
 * Does the picture's era agree with the shot? Only a historical shot has an
 * era to check; `why.era` is the probability that the historical prompt won.
 * A historical shot whose modern prompt wins is a mismatch, not "unknown".
 * @param {any} why @param {boolean} historic
 * @returns {{ verdict: MatchVerdict, score: number | null }}
 */
export function eraEvidence(why, historic) {
  if (!historic) return { verdict: "AGREE", score: num(why?.score?.era) ?? num(why?.era) };
  const score = num(why?.score?.era) ?? num(why?.era);
  if (score === null) return { verdict: "UNKNOWN", score: null };
  return { verdict: score >= MATCH_FLOOR ? "AGREE" : "MISMATCH", score };
}

/**
 * One shot's whole evidence record: the picture's identity, its page and
 * asset, its licence, who looked at it, and its place and era.
 * @param {any} row @param {{ chapter?: string | null, historic?: boolean }} [o]
 */
export function shotEvidence(row, o = {}) {
  const review = reviewEvidence(row);
  const rights = rightsEvidence(row?.pick);
  const place = placeEvidence(row?.why);
  const era = eraEvidence(row?.why, Boolean(o.historic));
  const pick = row?.pick ?? null;
  /** @type {string[]} */
  const problems = [];
  if (review.verdict === "UNREVIEWED") problems.push("unreviewed");
  if (review.verdict === "REJECTED") problems.push("rejected");
  if (review.verdict === "NO_MEDIA") problems.push("no-media");
  if (rights.verdict !== "FREE") problems.push(rights.verdict === "NOT_FREE" ? "not-free" : "rights-incomplete");
  if (era.verdict === "MISMATCH") problems.push("era-mismatch");
  return {
    shot: row?.scene != null ? `${row.scene}-${row.shot ?? 1}` : null,
    chapter: o.chapter ?? null,
    status: row?.status ?? "unknown",
    review,
    rights,
    place,
    era,
    source: {
      mediaId: pick?.id ? String(pick.id) : null,
      provider: pick?.source ? String(pick.source) : null,
      pageUrl: rights.pageUrl,
      assetUrl: rights.assetUrl,
      creator: rights.creator,
      checksum: pick?.checksum ? String(pick.checksum) : null,
      query: typeof row?.query === "string" ? row.query : Array.isArray(row?.queries) ? row.queries.join(" | ") : null,
    },
    reason: String(row?.why?.by ?? "").slice(0, 120) || null,
    problems,
    verified: review.verdict === "VERIFIED" && rights.verdict === "FREE" && era.verdict !== "MISMATCH",
  };
}

/**
 * The evidence of one chapter or of a whole film. `chapters` is
 * `[{ chapter, shots }]`; a missing picture is not counted as placed, and
 * every count carries its denominator so no zero hides a hole.
 * @param {{ chapter?: string | null, shots?: any[] }[]} chapters
 * @param {{ historic?: (shot: any) => boolean }} [o]
 */
export function mediaEvidence(chapters, o = {}) {
  /** @type {ReturnType<typeof shotEvidence>[]} */
  const shots = [];
  /** @type {Record<string, any>} */
  const byChapter = {};
  for (const c of chapters ?? []) {
    const list = Array.isArray(c?.shots) ? c.shots : [];
    /** @type {Record<string, number>} */
    const counts = { shots: 0, placed: 0, verified: 0, unreviewed: 0, rejected: 0, notFree: 0, rightsIncomplete: 0, placeUnknown: 0, eraUnknown: 0, eraMismatch: 0, missing: 0 };
    for (const row of list) {
      const e = shotEvidence(row, { chapter: c?.chapter ?? null, historic: o.historic ? o.historic(row) : Boolean(row?.historic) });
      counts.shots += 1;
      if (e.review.verdict === "NO_MEDIA") counts.missing += 1;
      else counts.placed += 1;
      if (e.verified) counts.verified += 1;
      if (e.review.verdict === "UNREVIEWED") counts.unreviewed += 1;
      if (e.review.verdict === "REJECTED") counts.rejected += 1;
      // A shot with no picture has no licence, place or era to measure: its hole is counted once, as missing.
      if (e.review.verdict !== "NO_MEDIA") {
        if (e.rights.verdict === "NOT_FREE") counts.notFree += 1;
        if (e.rights.verdict === "INCOMPLETE") counts.rightsIncomplete += 1;
        if (e.place.verdict === "UNKNOWN") counts.placeUnknown += 1;
        if (e.era.verdict === "UNKNOWN") counts.eraUnknown += 1;
        if (e.era.verdict === "MISMATCH") counts.eraMismatch += 1;
      }
      shots.push(e);
    }
    byChapter[c?.chapter ?? "?"] = counts;
  }
  /** @type {Record<string, number>} */
  const totals = { shots: 0, placed: 0, verified: 0, unreviewed: 0, rejected: 0, notFree: 0, rightsIncomplete: 0, placeUnknown: 0, eraUnknown: 0, eraMismatch: 0, missing: 0 };
  for (const c of Object.values(byChapter)) for (const k of Object.keys(totals)) totals[k] += Number(c[k] ?? 0);
  return {
    totals,
    byChapter,
    shots,
    // The same numbers as readable lines, for a report or a log.
    lines: Object.entries(byChapter).flatMap(([chapter, c]) => [
      `${chapter}: ${c.verified} of ${c.placed} placed shot(s) verified (${c.unreviewed} unreviewed, ${c.rejected} refused by their own critic, ${c.notFree + c.rightsIncomplete} with an incomplete licence, ${c.eraMismatch} era mismatch on a historical shot, ${c.eraUnknown} era unknown, ${c.placeUnknown} place unknown)`,
    ]),
  };
}
