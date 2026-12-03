/**
 * Scores a thumbnail plan against engine/data/thumbnail-style.json ("The Seam").
 * Pure: the caller passes the style object, so this runs in a browser and in Node.
 * Not wired into render/thumbnails.mjs or packaging.mjs yet.
 */

/**
 * @typedef {{ words: string, wordHeightPct: number, subjectPct: number, focalPoints: number, ringCount: number,
 *   textPairs: { fg: string, bg: string }[], title: string, datum?: { text: string, source?: string },
 *   redYellowText?: boolean, curvedArrow?: boolean, face?: boolean, cornerLogo?: boolean, addedFx?: boolean, fakeCounter?: boolean,
 *   phone?: { words: boolean, seam: boolean, ring: boolean } }} ThumbnailPlan
 * @typedef {{ rules: { id: string, limit?: number, limitPct?: number, limitPctOfHeight?: number, reason: string }[], banned: { id: string, reason: string }[] }} ThumbnailStyle
 */

/** @param {string} hex @returns {number} relative luminance */
function luminance(hex) {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
}

/** WCAG contrast ratio of two #rrggbb colours. @param {string} a @param {string} b */
export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** @param {string} s */
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);

/**
 * @param {ThumbnailPlan} plan
 * @param {ThumbnailStyle} style
 * @returns {{ ok: boolean, score: number, broken: { id: string, why: string, reason: string }[] }}
 */
export function checkThumbnailPlan(plan, style) {
  /** @param {string} id */
  const rule = (id) => style.rules.find((r) => r.id === id);
  /** @param {string} id */
  const ban = (id) => style.banned.find((r) => r.id === id);
  /** @type {{ id: string, why: string, reason: string }[]} */
  const broken = [];
  /** @param {string} id @param {string} why @param {string} [reason] */
  const fail = (id, why, reason) => broken.push({ id, why, reason: reason ?? rule(id)?.reason ?? ban(id)?.reason ?? "" });
  const words = plan.words.trim().split(/\s+/).filter(Boolean);
  const wm = rule("words-max");
  if (wm?.limit !== undefined && words.length > wm.limit) fail("words-max", `${words.length} words, at most ${wm.limit}`);
  const wl = rule("words-large");
  if (wl?.limitPctOfHeight !== undefined && words.length > 0 && plan.wordHeightPct < wl.limitPctOfHeight) fail("words-large", `words are ${plan.wordHeightPct}% of frame height, need ${wl.limitPctOfHeight}%`);
  const sm = rule("subject-min");
  if (sm?.limitPct !== undefined && plan.subjectPct < sm.limitPct) fail("subject-min", `subject fills ${plan.subjectPct}%, need ${sm.limitPct}%`);
  const cm = rule("contrast-min");
  if (cm?.limit !== undefined) for (const p of plan.textPairs) { const c = contrastRatio(p.fg, p.bg); if (c < cm.limit) fail("contrast-min", `${p.fg} on ${p.bg} is ${c.toFixed(1)}:1, need ${cm.limit}:1`); }
  const ff = rule("one-focal-point");
  if (ff?.limit !== undefined && plan.focalPoints > ff.limit) fail("one-focal-point", `${plan.focalPoints} focal points`);
  const ring = rule("one-ring");
  if (ring?.limit !== undefined && plan.ringCount !== ring.limit) fail("one-ring", `${plan.ringCount} rings, exactly ${ring.limit} needed`);
  const t = new Set(norm(plan.title));
  if (words.length > 0 && norm(plan.words).every((w) => t.has(w))) fail("title-differs", "the title already contains every thumbnail word");
  if (plan.datum && !plan.datum.source) fail("no-datum-without-source", `read-out "${plan.datum.text}" has no source`);
  if (plan.phone && !(plan.phone.words && plan.phone.seam && plan.phone.ring)) fail("phone-test", `at 168x94 missing: ${["words", "seam", "ring"].filter((k) => !(/** @type {Record<string, boolean>} */ (plan.phone))[k]).join(", ")}`);
  /** @type {[string, boolean | undefined][]} */
  const flags = [["red-yellow-text", plan.redYellowText], ["curved-arrow", plan.curvedArrow], ["shock-face", plan.face], ["corner-logo", plan.cornerLogo], ["added-fx", plan.addedFx], ["fake-counter", plan.fakeCounter]];
  for (const [id, on] of flags) if (on) fail(id, "banned look present");
  const total = style.rules.length + style.banned.length;
  return { ok: broken.length === 0, score: Math.round(100 * (1 - new Set(broken.map((b) => b.id)).size / total)), broken };
}
