/**
 * Audience retention doctor (BIG-4 Part 3): classifies each retention dip from
 * the film's own data. Pure: the caller passes the dip's scene, shot, picture
 * and narration line; the doctor returns a classification and a suggested cause.
 *
 * Classifications:
 *   - picture-mismatch: the picture does not match what is said
 *   - long-hold: a shot stays too long
 *   - text-card: a text card is on screen
 *   - slow-line: the narration is slow
 *   - music-drop: the music drops or stops
 *   - promise-unpaid: a promise made earlier is not paid
 */

/** @typedef {{ code: string, label: { en: string, bn: string } }} Classification */

export const CLASSIFICATIONS = Object.freeze({
  "unknown": { code: "unknown", label: { en: "cause unverified", bn: "কারণ অযাচাইকৃত" } },
  "picture-mismatch": { code: "picture-mismatch", label: { en: "picture mismatch", bn: "ছবি মিল নেই" } },
  "long-hold": { code: "long-hold", label: { en: "long hold", bn: "দীর্ঘ ধরে রাখা" } },
  "text-card": { code: "text-card", label: { en: "text card", bn: "টেক্সট কার্ড" } },
  "slow-line": { code: "slow-line", label: { en: "slow line", bn: "ধীর লাইন" } },
  "music-drop": { code: "music-drop", label: { en: "music drop", bn: "সংগীত পড়ে যাওয়া" } },
  "promise-unpaid": { code: "promise-unpaid", label: { en: "promise unpaid", bn: "প্রতিশ্রুতি অপূর্ণ" } },
});

/**
 * Classify a single dip.
 * @param {{
 *   shotSeconds?: number | null,
 *   shotType?: string | null,
 *   hasTextCard?: boolean,
 *   narrationWordsPerSec?: number | null,
 *   musicGain?: number | null,
 *   openLoopUnpaid?: boolean,
 *   pictureMatchesSubject?: boolean | null,
 * }} o
 * @returns {string} classification code
 */
export function classifyDip(o = {}) {
  if (o.pictureMatchesSubject === false) return "picture-mismatch";
  if (o.openLoopUnpaid) return "promise-unpaid";
  if (o.hasTextCard) return "text-card";
  if (o.musicGain !== null && o.musicGain !== undefined && o.musicGain < 0.1) return "music-drop";
  if (o.shotSeconds !== null && o.shotSeconds !== undefined && o.shotSeconds > 8) return "long-hold";
  if (o.narrationWordsPerSec !== null && o.narrationWordsPerSec !== undefined && o.narrationWordsPerSec < 2.0) return "slow-line";
  return "unknown";
}

/**
 * Classify a list of dips (from retentionReport drops).
 * @param {Array<{ scene: string, start: number, end: number, lossPct: number, perMinute: number, said: string, seen: string, trans: string, fx: string }>} dips
 * @param {(dip: any) => any} [contextFor] - returns extra context for a dip (shotSeconds, hasTextCard, etc.)
 * @returns {Array<{ dip: any, classification: string, label: { en: string, bn: string } }>}
 */
export function classifyDips(dips, contextFor) {
  return (dips ?? []).map((dip) => {
    const ctx = contextFor ? contextFor(dip) : {};
    const code = classifyDip(ctx);
    return { dip, classification: code, label: CLASSIFICATIONS[/** @type {keyof typeof CLASSIFICATIONS} */ (code)].label };
  });
}

/**
 * Build a lesson entry for the craft ledger from a classified dip.
 * @param {{ classification: string, dip: { scene: string, start: number, lossPct: number, perMinute: number } }} o
 * @returns {{ type: string, at: number, lossPct: number, perMinute: number, lesson: { en: string, bn: string } }}
 */
export function lessonFromDip(o) {
  const cls = CLASSIFICATIONS[/** @type {keyof typeof CLASSIFICATIONS} */ (o.classification)] ?? CLASSIFICATIONS["unknown"];
  return {
    type: o.classification,
    at: o.dip.start,
    lossPct: o.dip.lossPct,
    perMinute: o.dip.perMinute,
    lesson: {
      en: `Observed watch-ratio drop around ${Math.round(o.dip.start)}s: ${cls.label.en} (possible factor, not proven cause; ${o.dip.lossPct} percentage points, ${o.dip.perMinute} points/min).`,
      bn: `${Math.round(o.dip.start)} সেকেন্ডের কাছে দেখার অনুপাত কমেছে: ${cls.label.bn} (সম্ভাব্য কারণ, প্রমাণিত নয়; ${o.dip.lossPct} শতাংশ পয়েন্ট)।`,
    },
  };
}
