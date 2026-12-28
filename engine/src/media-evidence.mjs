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
  const attributionRequired = Boolean(licence?.attributionRequired) || licenseId === "CC-BY" || licenseId === "CC-BY-SA";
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

/** The scene-shot ID of a media row or a planned shot. @param {any} x */
const shotId = (x) => (x?.scene != null ? `${x.scene}-${x.shot ?? 1}` : x?.id != null ? String(x.id) : null);

/**
 * Does the picture's place agree with the film's place? The picker's `place`
 * is a probability over its place prompts; a film that names a city also
 * measures its own city against its country (`city`). The city check is proof
 * only when both prompts were measured: with the country alone, the city is
 * unproven, never assumed.
 * @param {any} why the row's `why`
 * @returns {{ verdict: MatchVerdict, score: number | null, level: "city" | "country", name: string | null, countryScore: number | null }}
 */
export function placeEvidence(why) {
  const level = /** @type {"city" | "country"} */ (why?.placeLevel === "city" ? "city" : "country");
  const name = why?.placeName ? String(why.placeName) : null;
  const countryScore = num(why?.score?.place) ?? num(why?.place);
  if (level === "city") {
    const score = num(why?.city) ?? num(why?.score?.city);
    if (score === null) return { verdict: "UNKNOWN", score: null, level, name, countryScore };
    return { verdict: score >= MATCH_FLOOR ? "AGREE" : "UNKNOWN", score, level, name, countryScore };
  }
  if (countryScore === null) return { verdict: "UNKNOWN", score: null, level, name, countryScore };
  return { verdict: countryScore >= MATCH_FLOOR ? "AGREE" : "UNKNOWN", score: countryScore, level, name, countryScore };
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

/** Picture shot types: these need a real picture (footage or a photograph). Every other type is
 * drawn by the editor (a map, a counter, a kinetic card), so it needs no stock evidence. */
export const PICTURE_TYPES = Object.freeze(["live-video", "archival-video", "photo-2.5D", "photo-designed"]);

/** The number in a scene ID ("SC0012" -> 12), or null. @param {unknown} scene */
function sceneNumber(scene) {
  const m = /^SC(\d+)$/i.exec(String(scene ?? "").trim());
  return m ? Number(m[1]) : null;
}

/**
 * The chapter a scene belongs to, from the film plan's own scene ranges. Null when no chapter
 * claims it: an unplaced shot is a hole in the plan, not a free pass.
 * @param {unknown} scene @param {{ id: string, firstScene?: string, lastScene?: string }[]} chapters
 */
export function chapterOfScene(scene, chapters) {
  const n = sceneNumber(scene);
  if (n === null) return null;
  for (const c of chapters ?? []) {
    const a = sceneNumber(c?.firstScene);
    const b = sceneNumber(c?.lastScene);
    if (a !== null && b !== null && n >= a && n <= b) return c.id;
  }
  return null;
}

/** The scene-shot ID of a media row or a planned shot. @param {any} x */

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

/**
 * The picture shots the film plan requires, chapter by chapter. A shot whose type is not a
 * picture (a map, a counter, a kinetic card) is drawn by the editor: it is classified as
 * designed and never demands stock evidence.
 * @param {{ id: string, firstScene?: string, lastScene?: string }[]} chapters
 * @param {{ shots?: any[] } | null | undefined} shotPlan shots.json
 * @returns {{ byChapter: Map<string, { id: string, type: string }[]>, designed: Map<string, { id: string, type: string | null }[]>, unplaced: { id: string, type: string | null }[] } | null}
 */
export function plannedPictureShots(chapters, shotPlan) {
  const list = Array.isArray(shotPlan?.shots) ? shotPlan.shots : null;
  if (!list || !list.length) return null;
  /** @type {Map<string, { id: string, type: string }[]>} */
  const byChapter = new Map((chapters ?? []).map((c) => [c.id, []]));
  /** @type {Map<string, { id: string, type: string | null }[]>} */
  const designed = new Map((chapters ?? []).map((c) => [c.id, []]));
  /** @type {{ id: string, type: string | null }[]} */
  const unplaced = [];
  for (const s of list) {
    const id = shotId(s);
    if (!id) continue;
    const type = s.type == null ? null : String(s.type);
    const chapter = chapterOfScene(s.scene, chapters) ?? ((chapters ?? []).length === 1 ? chapters[0].id : null);
    if (!chapter || !byChapter.has(chapter)) { unplaced.push({ id, type }); continue; }
    if (type && PICTURE_TYPES.includes(type) && !s.gap) byChapter.get(chapter)?.push({ id, type });
    else designed.get(chapter)?.push({ id, type });
  }
  return { byChapter, designed, unplaced };
}

/** The count keys of a chapter, in one place. */
const COUNT_KEYS = Object.freeze(["expected", "designed", "shots", "placed", "verified", "unreviewed", "rejected", "notFree", "rightsIncomplete", "placeUnknown", "eraUnknown", "eraMismatch", "missing", "missingRecords", "duplicate", "unplanned"]);

/**
 * The whole film's evidence, checked against the film plan itself. This is the one place that
 * answers "may these pictures stand for this film?": every planned chapter must be accounted
 * for, every required picture shot must have exactly one media record, and no record may be
 * duplicated, unplanned or missing. A missing plan, chapter or record is BLOCKED; a record that
 * exists but is unreviewed, refused, not free or an era mismatch is FAIL.
 * @param {{ chapters?: { id: string, firstScene?: string, lastScene?: string }[], shotPlan?: { shots?: any[] } | null, media?: Record<string, any> }} o
 */
export function filmEvidence(o = {}) {
  const chapters = Array.isArray(o.chapters) ? o.chapters : [];
  const media = o.media ?? {};
  /** @type {any[]} */
  const findings = [];
  /** @param {string} code @param {"incomplete" | "invalid"} cause @param {Record<string, any>} [extra] */
  const add = (code, cause, extra = {}) => { findings.push({ code, cause, ...extra }); };
  if (!chapters.length) add("visual.noChapters", "incomplete");
  const plan = plannedPictureShots(chapters, o.shotPlan);
  if (!plan) add("visual.noShotPlan", "incomplete");
  /** @type {Record<string, any>} */
  const byChapter = {};
  /** @type {ReturnType<typeof shotEvidence>[]} */
  const shots = [];
  /** @type {Map<string, string>} */
  const placedIn = new Map();
  for (const c of chapters) {
    const doc = media[c.id] ?? null;
    const rows = Array.isArray(doc?.shots) ? doc.shots : null;
    const required = plan ? plan.byChapter.get(c.id) ?? [] : [];
    const designed = plan ? plan.designed.get(c.id) ?? [] : [];
    const evidence = mediaEvidence([{ chapter: c.id, shots: rows ?? [] }]);
    shots.push(...evidence.shots);
    const allowed = new Set([...required, ...designed].map((x) => x.id));
    const seen = new Set();
    /** @type {string[]} */
    const duplicate = [];
    /** @type {string[]} */
    const ids = [];
    for (const row of rows ?? []) {
      const id = shotId(row);
      if (!id) continue;
      ids.push(id);
      if (seen.has(id) && !duplicate.includes(id)) duplicate.push(id);
      seen.add(id);
      if (placedIn.has(id) && placedIn.get(id) !== c.id) add("visual.shotConflict", "incomplete", { chapter: c.id, shot: id, other: placedIn.get(id) });
      else placedIn.set(id, c.id);
    }
    const missingRecords = required.map((x) => x.id).filter((id) => !seen.has(id));
    const unplanned = ids.filter((id) => !allowed.has(id));
    byChapter[c.id] = {
      chapter: c.id,
      expected: required.length,
      designed: designed.length,
      ...evidence.totals,
      duplicate: duplicate.length,
      unplanned: unplanned.length,
      missingRecords: missingRecords.length,
    };
    if (!rows && required.length) add("visual.chapterNoMedia", "incomplete", { chapter: c.id, expected: required.length });
    if (rows && missingRecords.length) add("visual.shotMissing", "incomplete", { chapter: c.id, count: missingRecords.length, shots: missingRecords.slice(0, 10) });
    if (duplicate.length) add("visual.shotDuplicate", "incomplete", { chapter: c.id, count: duplicate.length, shots: duplicate.slice(0, 10) });
    if (unplanned.length) add("visual.shotUnplanned", "incomplete", { chapter: c.id, count: unplanned.length, shots: unplanned.slice(0, 10) });
    const t = evidence.totals;
    /** @param {(e: any) => boolean} pick @returns {string[]} */
    const idsOf = (pick) => evidence.shots.filter(pick).map((e) => String(e.shot ?? "")).filter(Boolean).slice(0, 8);
    // A record that says "missing" or "no-query" is a record with no picture: the shot is not placed, so the
    // film has a hole where the plan asks for a picture. It is never counted as evidence.
    if (t.missing) add("visual.shotNoPicture", "incomplete", { chapter: c.id, count: t.missing, placed: t.placed, shots: idsOf((e) => e.review.verdict === "NO_MEDIA") });
    if (t.unreviewed) add("visual.unreviewed", "invalid", { chapter: c.id, count: t.unreviewed, placed: t.placed, shots: idsOf((e) => e.review.verdict === "UNREVIEWED") });
    if (t.rejected) add("visual.rejected", "invalid", { chapter: c.id, count: t.rejected, placed: t.placed, shots: idsOf((e) => e.review.verdict === "REJECTED") });
    if (t.notFree + t.rightsIncomplete) add("visual.licence", "invalid", { chapter: c.id, count: t.notFree + t.rightsIncomplete, placed: t.placed, shots: idsOf((e) => e.rights.verdict !== "FREE") });
    if (t.eraMismatch) add("visual.eraMismatch", "invalid", { chapter: c.id, count: t.eraMismatch, placed: t.placed, shots: idsOf((e) => e.era.verdict === "MISMATCH") });
  }
  if (plan && plan.unplaced.length) add("visual.shotUnplaced", "incomplete", { count: plan.unplaced.length, shots: plan.unplaced.map((x) => x.id).slice(0, 10) });
  const totals = Object.fromEntries(COUNT_KEYS.map((k) => [k, 0]));
  for (const c of Object.values(byChapter)) for (const k of COUNT_KEYS) totals[k] += Number(c[k] ?? 0);
  const incomplete = findings.some((f) => f.cause === "incomplete");
  const invalid = findings.some((f) => f.cause === "invalid");
  /** @type {"PASS" | "FAIL" | "BLOCKED" | "NOT APPLICABLE"} */
  let status;
  if (!chapters.length || !plan || incomplete) status = "BLOCKED";
  else if (invalid) status = "FAIL";
  else if (!totals.expected) status = "NOT APPLICABLE";
  else status = "PASS";
  const lines = Object.values(byChapter).map((c) => `${c.chapter}: ${c.verified} of ${c.placed} placed shot(s) verified; ${c.expected} required picture shot(s), ${c.missingRecords} with no media record, ${c.duplicate} duplicated, ${c.unplanned} unplanned; ${c.unreviewed} unreviewed, ${c.rejected} refused by their own critic, ${c.notFree + c.rightsIncomplete} with an incomplete licence, ${c.eraMismatch} era mismatch.`);
  return {
    status,
    findings,
    totals,
    byChapter,
    shots,
    lines,
    plan: {
      chapters: chapters.map((c) => ({ chapter: c.id, firstScene: c.firstScene ?? null, lastScene: c.lastScene ?? null, expected: plan?.byChapter.get(c.id)?.length ?? 0, designed: plan?.designed.get(c.id)?.length ?? 0 })),
      shots: plan ? [...plan.byChapter.entries()].flatMap(([chapter, list]) => list.map((x) => ({ id: x.id, chapter, type: x.type, required: true }))).concat([...plan.designed.entries()].flatMap(([chapter, list]) => list.map((x) => ({ id: x.id, chapter, type: x.type ?? "", required: false })))) : [],
    },
  };
}

/**
 * Check a written media evidence file without trusting its own totals: it must carry its film
 * plan and one record for every required shot, and its counts must agree with its records.
 * Used by render/release-gate.mjs, so the gate and Bossism apply the same rules.
 * @param {any} doc the parsed run/media-evidence.json
 */
export function verifyEvidence(doc) {
  /** @type {any[]} */
  const findings = [];
  /** @param {string} code @param {Record<string, any>} [extra] */
  const add = (code, extra = {}) => { findings.push({ code, cause: "incomplete", ...extra }); };
  const chapters = Array.isArray(doc?.plan?.chapters) ? doc.plan.chapters : [];
  const planned = Array.isArray(doc?.plan?.shots) ? doc.plan.shots : null;
  const rows = Array.isArray(doc?.shots) ? doc.shots : null;
  if (!chapters.length) add("visual.noChapters");
  if (!planned || !planned.length) add("visual.noShotPlan");
  if (!rows) add("evidence.noRecords");
  const required = (planned ?? []).filter((/** @type {any} */ s) => s && s.required === true);
  /** @type {Map<string, any[]>} */
  /** @type {Map<string, any[]>} */
  const byChapterRows = new Map(chapters.map((/** @type {any} */ c) => [String(c.chapter), []]));
  for (const r of rows ?? []) if (byChapterRows.has(String(r?.chapter))) byChapterRows.get(String(r.chapter))?.push(r);
  /** @type {Map<string, string[]>} */
  const allowed = new Map();
  for (const s of planned ?? []) {
    const ch = String(s?.chapter);
    if (!allowed.has(ch)) allowed.set(ch, []);
    allowed.get(ch)?.push(String(s?.id));
  }
  const totals = Object.fromEntries(COUNT_KEYS.map((k) => [k, 0]));
  for (const c of chapters) {
    const ch = String(c.chapter);
    const list = byChapterRows.get(ch) ?? [];
    const ids = list.map((r) => String(r?.shot));
    const seen = new Set();
    const duplicate = ids.filter((id, i) => ids.indexOf(id) !== i && (seen.has(id) ? true : (seen.add(id), false)));
    const need = required.filter((/** @type {any} */ s) => String(s.chapter) === ch);
    const missing = need.filter((/** @type {any} */ s) => !ids.includes(String(s.id)));
    const unplanned = ids.filter((id) => !(allowed.get(ch) ?? []).includes(id));
    /** @type {Record<string, number>} */
    const counts = {
      expected: Number(c.expected ?? need.length), designed: Number(c.designed ?? 0),
      shots: list.length,
      placed: list.filter((r) => r?.review?.verdict !== "NO_MEDIA").length,
      verified: list.filter((r) => r?.verified === true).length,
      unreviewed: list.filter((r) => r?.review?.verdict === "UNREVIEWED").length,
      rejected: list.filter((r) => r?.review?.verdict === "REJECTED").length,
      notFree: list.filter((r) => r?.rights?.verdict === "NOT_FREE").length,
      rightsIncomplete: list.filter((r) => r?.rights?.verdict === "INCOMPLETE").length,
      placeUnknown: list.filter((r) => r?.place?.verdict === "UNKNOWN").length,
      eraUnknown: list.filter((r) => r?.era?.verdict === "UNKNOWN").length,
      eraMismatch: list.filter((r) => r?.era?.verdict === "MISMATCH").length,
      missing: list.filter((r) => r?.review?.verdict === "NO_MEDIA").length,
      missingRecords: missing.length,
      duplicate: duplicate.length,
      unplanned: unplanned.length,
    };
    if (missing.length) add("visual.shotMissing", { chapter: ch, count: missing.length, shots: missing.map((/** @type {any} */ s) => s.id).slice(0, 10) });
    if (counts.missing) add("visual.shotNoPicture", { chapter: ch, count: counts.missing, placed: counts.placed, shots: list.filter((/** @type {any} */ r) => r?.review?.verdict === "NO_MEDIA").map((/** @type {any} */ r) => String(r?.shot ?? "")).filter(Boolean).slice(0, 8) });
    if (duplicate.length) add("visual.shotDuplicate", { chapter: ch, count: duplicate.length, shots: duplicate.slice(0, 10) });
    if (unplanned.length) add("visual.shotUnplanned", { chapter: ch, count: unplanned.length, shots: unplanned.slice(0, 10) });
    const t = counts;
    if (t.unreviewed) add("visual.unreviewed", { chapter: ch, count: t.unreviewed, placed: t.placed, cause: "invalid" });
    if (t.rejected) add("visual.rejected", { chapter: ch, count: t.rejected, placed: t.placed, cause: "invalid" });
    if (t.notFree + t.rightsIncomplete) add("visual.licence", { chapter: ch, count: t.notFree + t.rightsIncomplete, placed: t.placed, cause: "invalid" });
    if (t.eraMismatch) add("visual.eraMismatch", { chapter: ch, count: t.eraMismatch, placed: t.placed, cause: "invalid" });
    for (const k of COUNT_KEYS) totals[k] += Number(counts[k] ?? 0);
  }
  // A chapter the file does not list cannot hide work: a planned shot, or a record, that names a chapter outside
  // the file's own chapter list is a hole, never a silent skip.
  const known = new Set(chapters.map((/** @type {any} */ c) => String(c.chapter)));
  const strayPlanned = (planned ?? []).filter((/** @type {any} */ s) => s && !known.has(String(s?.chapter)));
  if (strayPlanned.length) add("visual.shotUnplaced", { count: strayPlanned.length, shots: strayPlanned.map((/** @type {any} */ s) => s.id).slice(0, 10) });
  const strayRows = (rows ?? []).filter((/** @type {any} */ r) => !known.has(String(r?.chapter)));
  if (strayRows.length) add("evidence.unknownChapter", { count: strayRows.length, chapters: [...new Set(strayRows.map((/** @type {any} */ r) => String(r?.chapter)))].slice(0, 6).join(", ") });
  // The file's own totals must agree with its records: a file that was not rebuilt as a whole is not a proof.
  const claimed = doc?.totals ?? null;
  if (claimed) {
    for (const k of ["expected", "shots", "placed", "verified", "unreviewed", "rejected", "eraMismatch", "missingRecords", "duplicate", "unplanned"]) {
      if (Number(claimed[k] ?? 0) !== totals[k]) add("evidence.conflict", { key: k, file: Number(claimed[k] ?? 0), records: totals[k] });
    }
  }
  const incomplete = findings.some((f) => f.cause === "incomplete");
  const invalid = findings.some((f) => f.cause === "invalid");
  /** @type {"PASS" | "FAIL" | "BLOCKED" | "NOT APPLICABLE"} */
  let status;
  if (!chapters.length || !planned || !rows || incomplete) status = "BLOCKED";
  else if (invalid) status = "FAIL";
  else if (!totals.expected) status = "NOT APPLICABLE";
  else status = "PASS";
  return {
    status,
    findings,
    totals,
    lines: chapters.map((/** @type {any} */ c) => {
      const ch = String(c.chapter);
      const t = byChapterRows.get(ch) ?? [];
      return `${ch}: ${t.filter((r) => r?.verified === true).length} of ${t.filter((r) => r?.review?.verdict !== "NO_MEDIA").length} placed shot(s) verified; ${c.expected} required`;
    }),
  };
}
