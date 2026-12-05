/**
 * Scores a thumbnail plan against engine/data/thumbnail-style.json ("The Seam").
 * Pure: the caller passes the style object, so this runs in a browser and in Node.
 * Since 5 Dec 2026 (BIG-7 PART 2) it also measures the hero rules: the subject box >= 50 % of the frame, the words
 * never over the subject, their cap height, the ring on a visible failure, no edge-detect drawing, no map frame
 * unless the map is the story, sharp sources; `checkThumbnailSet` adds "three different pictures". A hero rule the
 * plan carries no measurement for FAILS ("not measured"): a number nobody took is never a pass.
 */

/**
 * @typedef {{ words: string, wordHeightPct: number, subjectPct: number, focalPoints: number, ringCount: number,
 *   textPairs: { fg: string, bg: string }[], title: string, datum?: { text: string, source?: string },
 *   redYellowText?: boolean, curvedArrow?: boolean, face?: boolean, cornerLogo?: boolean, addedFx?: boolean, fakeCounter?: boolean,
 *   phone?: { words: boolean, seam: boolean, ring: boolean },
 *   layout?: "hero" | "seam", frame?: { w: number, h: number }, subjectBox?: Box, wordsBox?: Box, capHeightPct?: number,
 *   ring?: { x: number, y: number } | null, failureBox?: Box | null, edgeDrawing?: boolean, mapFrame?: boolean, mapIsStory?: boolean,
 *   sourcePx?: number, upscaled?: boolean, picture?: string }} ThumbnailPlan
 * @typedef {{ x0: number, y0: number, x1: number, y1: number }} Box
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

/** @param {Box} b */
const area = (b) => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);
/** @param {Box} a @param {Box} b */
const overlap = (a, b) => area({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) }) * (Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.y1, b.y1) > Math.max(a.y0, b.y0) ? 1 : 0);

/**
 * The hero rules (BIG-7 PART 2). Each one present in the style is measured or fails as "not measured".
 * @param {ThumbnailPlan} plan @param {(id: string) => any} rule @param {(id: string, why: string) => void} fail
 */
function heroRules(plan, rule, fail) {
  const W = plan.frame?.w ?? 1280, H = plan.frame?.h ?? 720;
  const sb = rule("subject-box");
  if (sb) {
    if (!plan.subjectBox) fail("subject-box", "not measured: no subject box");
    else { const pct = Math.round((area(plan.subjectBox) / (W * H)) * 1000) / 10; if (pct < sb.limitPct) fail("subject-box", `the subject box fills ${pct}% of the frame, need ${sb.limitPct}%`); }
  }
  if (rule("words-off-subject")) {
    if (!plan.subjectBox || !plan.wordsBox) fail("words-off-subject", "not measured: no subject box or words box");
    else { const o = overlap(plan.subjectBox, plan.wordsBox); if (o > 0) fail("words-off-subject", `the words cover ${Math.round((o / area(plan.subjectBox)) * 1000) / 10}% of the subject`); }
  }
  const ch = rule("cap-height");
  if (ch) {
    if (!Number.isFinite(plan.capHeightPct)) fail("cap-height", "not measured: no cap height");
    else if (Number(plan.capHeightPct) < ch.limitPctOfHeight) fail("cap-height", `the words' cap height is ${plan.capHeightPct}% of the frame, need ${ch.limitPctOfHeight}%`);
  }
  if (rule("ring-on-failure") && plan.ringCount > 0) {
    if (!plan.ring || !plan.failureBox) fail("ring-on-failure", "not measured: no ring position or no visible failure marked");
    else if (!(plan.ring.x >= plan.failureBox.x0 && plan.ring.x <= plan.failureBox.x1 && plan.ring.y >= plan.failureBox.y0 && plan.ring.y <= plan.failureBox.y1)) fail("ring-on-failure", `the ring at ${plan.ring.x},${plan.ring.y} is not on the failure the picture shows`);
    else if (plan.subjectBox && !(plan.ring.x >= plan.subjectBox.x0 && plan.ring.x <= plan.subjectBox.x1 && plan.ring.y >= plan.subjectBox.y0 && plan.ring.y <= plan.subjectBox.y1)) fail("ring-on-failure", "the ring is outside the subject");
  }
  const sp = rule("source-sharp");
  if (sp) {
    if (!Number.isFinite(plan.sourcePx)) fail("source-sharp", "not measured: no source width");
    else if (Number(plan.sourcePx) < sp.limit && !plan.upscaled) fail("source-sharp", `the picture gives ${plan.sourcePx} source px across the frame, need ${sp.limit} (or a real upscale)`);
  }
}

/**
 * The rules over a film's whole set: 3 thumbnails from 3 different pictures (YouTube's Test & Compare needs a real
 * choice). Pure.
 * @param {ThumbnailPlan[]} plans @param {ThumbnailStyle} style
 */
export function checkThumbnailSet(plans, style) {
  const r = style.rules.find((x) => x.id === "three-pictures");
  /** @type {{ id: string, why: string, reason: string }[]} */
  const broken = [];
  if (r) {
    const need = r.limit ?? 3;
    const pics = new Set(plans.map((p) => String(p.picture ?? "")).filter(Boolean));
    if (plans.length < need) broken.push({ id: r.id, why: `${plans.length} thumbnails, need ${need}`, reason: r.reason });
    else if (pics.size < need) broken.push({ id: r.id, why: `${pics.size} different pictures across ${plans.length} thumbnails, need ${need}`, reason: r.reason });
  }
  return { ok: broken.length === 0, broken };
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
  // The seam is only checked where there is one (a hero thumbnail has none since 5 Dec, BIG-7 PART 2).
  const mustSurvive = plan.layout === "hero" ? ["words", "ring"] : ["words", "seam", "ring"];
  if (plan.phone && !mustSurvive.every((k) => (/** @type {Record<string, boolean>} */ (plan.phone))[k])) fail("phone-test", `at 168x94 missing: ${mustSurvive.filter((k) => !(/** @type {Record<string, boolean>} */ (plan.phone))[k]).join(", ")}`);
  heroRules(plan, rule, fail);
  /** @type {[string, boolean | undefined][]} */
  const flags = [["red-yellow-text", plan.redYellowText], ["curved-arrow", plan.curvedArrow], ["shock-face", plan.face], ["corner-logo", plan.cornerLogo], ["added-fx", plan.addedFx], ["fake-counter", plan.fakeCounter]];
  for (const [id, on] of flags) if (on) fail(id, "banned look present");
  if (ban("edge-drawing") && plan.edgeDrawing !== false) fail("edge-drawing", plan.edgeDrawing ? "an edge-detect drawing is in the frame" : "not measured: the plan does not say whether an edge-detect drawing is used");
  if (ban("map-frame") && plan.mapFrame && !plan.mapIsStory) fail("map-frame", "the picture is a map or satellite frame and the map is not the story");
  const total = style.rules.length + style.banned.length;
  return { ok: broken.length === 0, score: Math.round(100 * (1 - new Set(broken.map((b) => b.id)).size / total)), broken };
}
