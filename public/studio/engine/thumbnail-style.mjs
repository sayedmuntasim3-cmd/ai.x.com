/**
 * Scores a thumbnail plan against engine/data/thumbnail-style.json ("The Seam").
 * Pure: the caller passes the style object, so this runs in a browser and in Node.
 * Since 5 Dec 2026 (BIG-7 PART 2) it also measures the hero rules: the subject box >= 40 % of the frame, the words
 * never over the subject, their cap height, the ring on a visible failure, no edge-detect drawing, no map frame
 * unless the map is the story, sharp sources; `checkThumbnailSet` adds "three different pictures". A hero rule the
 * plan carries no measurement for FAILS ("not measured"): a number nobody took is never a pass.
 * Since 15 Dec 2026 (market study, THUMBNAIL-STYLE.md section 8) it also checks the words' click device: 2-4 words
 * (`words-min`), and words that open a gap (a number, a question, a turn or a short claim) instead of a bare label
 * of the subject's name, place or year (`curiosity-gap`); and that the picture is a true photograph or film frame,
 * never an AI scene, render or illustration (`ai-or-render-picture`, measured for every hero).
 */

/**
 * @typedef {{ words: string, wordHeightPct: number, subjectPct: number, focalPoints: number, ringCount: number,
 *   textPairs: { fg: string, bg: string }[], title: string, datum?: { text: string, source?: string },
 *   redYellowText?: boolean, curvedArrow?: boolean, face?: boolean, cornerLogo?: boolean, addedFx?: boolean, fakeCounter?: boolean,
 *   phone?: { words: boolean, seam: boolean, ring: boolean },
 *   layout?: "hero" | "seam" | "pop", coversPct?: number, wordsProof?: string, frame?: { w: number, h: number }, subjectBox?: Box, wordsBox?: Box, capHeightPct?: number,
 *   ring?: { x: number, y: number } | null, failureBox?: Box | null, edgeDrawing?: boolean, mapFrame?: boolean, mapIsStory?: boolean,
 *   sourcePx?: number, upscaled?: boolean, picture?: string, topic?: string,
 *   view?: "photo" | "drawn-part" | "closer-look", pictureSignature?: number[],
 *   pictureKind?: "photo" | "film-frame" | "render" | "ai" | "illustration", labelledDrawing?: boolean }} ThumbnailPlan
 * @typedef {{ x0: number, y0: number, x1: number, y1: number }} Box
 * @typedef {{ rules: { id: string, limit?: number, limitPct?: number, limitPctOfHeight?: number, reason: string }[], banned: { id: string, reason: string }[], prefer?: { id: string, reason: string }[] }} ThumbnailStyle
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
  // The 22 Dec layout sets its words on the picture itself: they may touch the wide subject, never sit on the failure.
  const cover = rule("words-off-failure");
  if (plan.layout === "pop") {
    if (cover) {
      if (!Number.isFinite(plan.coversPct)) fail("words-off-failure", "not measured: how much of the failure the words cover");
      else if (Number(plan.coversPct) > cover.limitPct) fail("words-off-failure", `the words cover ${plan.coversPct}% of the failure, at most ${cover.limitPct}%`);
    }
  } else if (rule("words-off-subject")) {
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
    // A drawn-part window is a different kind of view on a cause film (A2, 31 Dec 2026): two pictures plus that view are 3.
    const drawn = plans.some((p) => p.view === "drawn-part");
    if (plans.length < need) broken.push({ id: r.id, why: `${plans.length} thumbnails, need ${need}`, reason: r.reason });
    else if (pics.size + (drawn ? 1 : 0) < need) broken.push({ id: r.id, why: `${pics.size} different pictures${drawn ? " and 1 drawn view" : ""} across ${plans.length} thumbnails, need ${need}`, reason: r.reason });
  }
  const idea = style.rules.find((x) => x.id === "distinct-ideas");
  if (idea) {
    /** @param {ThumbnailPlan} p */
    const pic = (p) => String(p.picture ?? "").trim().replace(/^https?:\/\/commons\.wikimedia\.org\/wiki\/File:/i, "commons:").replace(/_/g, " ").toLowerCase();
    /** @param {ThumbnailPlan} p @param {ThumbnailPlan} q */
    const samePic = (p, q) => {
      if (pic(p) && pic(p) === pic(q)) return true;
      if (!p.pictureSignature || !q.pictureSignature || p.pictureSignature.length !== q.pictureSignature.length) return false;
      let d = 0; for (let i = 0; i < p.pictureSignature.length; i += 1) d += Math.abs(p.pictureSignature[i] - q.pictureSignature[i]);
      return d / p.pictureSignature.length < 9;
    };
    /** @param {ThumbnailPlan} p */
    const words = (p) => String(p.words ?? "").toUpperCase().replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
    /** @param {ThumbnailPlan} p */
    const view = (p) => p.view ?? "photo";
    for (let i = 0; i < plans.length; i += 1) for (let j = i + 1; j < plans.length; j += 1) {
      const a = plans[i], b = plans[j];
      if (samePic(a, b) && words(a) === words(b) && view(a) === view(b)) broken.push({ id: idea.id, why: `variants ${i + 1} and ${j + 1} are the same idea: same picture and same words "${words(a)}"`, reason: idea.reason });
    }
  }
  return { ok: broken.length === 0, broken };
}

/** @param {string} s */
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);

/** A word that opens the words as a question ("WHY IT FAILED", "DID THIS KILL EVERYONE"). */
const ASK = /^(why|how|what|who|when|where|which|did|was|were|is|are|can|could|will|would)$/;
/** A turn: the words say something went otherwise than expected ("A SMALL CHANGE", "NEVER CHECKED", "ONLY 60%"). */
const TURN = /^(not|no|never|nobody|nothing|only|one|just|still|already|almost|missed|ignored|warned|lied|wrong|small|tiny|hidden|last|final|before|after|later|too|every|everyone|all)$/;
/** Words every disaster shares, and filler: on their own they name nothing and open nothing. */
const BARE = /^(the|a|an|of|in|on|at|and|to|for|disaster|collapse|collapsed|failure|explosion|fire|crash|accident|tragedy|incident|sinking|flood|spill|story|history|documentary|film|full)$/;
const YEAR = /^(1[89]\d\d|20\d\d)$/;

/**
 * The words' click device (15 Dec 2026 market study): "number" (a figure that is not only a year: "114 DEAD",
 * "1,400 vs 0"), "question", "turn" or "claim"; null for a bare label, i.e. words that only repeat the subject's
 * name, place or year ("HYATT 1981", "KANSAS CITY 1981", "WALKWAY COLLAPSE") or only generic words. Pure.
 * @param {string} words @param {string} [topic] the film's subject ("Hyatt Regency walkway collapse, Kansas City, 1981")
 * @returns {"number" | "question" | "turn" | "claim" | null}
 */
export function curiosityDevice(words, topic = "") {
  const raw = String(words ?? "");
  const toks = raw.toLowerCase().replace(/[^\p{L}\p{N}$%,.: ]+/gu, " ").split(/\s+/).map((t) => t.replace(/^[,.:]+|[,.:]+$/g, "")).filter(Boolean);
  if (!toks.length) return null;
  if (raw.includes("?") || ASK.test(toks[0])) return "question";
  if (toks.some((t) => /\d/.test(t) && !YEAR.test(t))) return "number";
  if (toks.some((t) => TURN.test(t))) return "turn";
  const content = toks.filter((t) => !BARE.test(t) && !YEAR.test(t));
  if (!content.length) return null;
  const known = new Set(String(topic ?? "").toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").split(/\s+/).filter(Boolean));
  if (known.size && content.every((t) => known.has(t))) return null;
  return "claim";
}

/**
 * The rules about the words alone (count, title, click device), so a renderer can drop a candidate before it draws
 * it. Pure.
 * @param {string} text @param {ThumbnailStyle} style @param {{ title?: string, topic?: string }} [o]
 * @returns {{ ok: boolean, broken: { id: string, why: string, reason: string }[] }}
 */
export function checkThumbnailWords(text, style, o = {}) {
  /** @param {string} id */
  const rule = (id) => style.rules.find((r) => r.id === id);
  /** @type {{ id: string, why: string, reason: string }[]} */
  const broken = [];
  /** @param {string} id @param {string} why */
  const fail = (id, why) => broken.push({ id, why, reason: rule(id)?.reason ?? "" });
  const words = String(text ?? "").trim().split(/\s+/).filter(Boolean);
  const wm = rule("words-max");
  if (wm?.limit !== undefined && words.length > wm.limit) fail("words-max", `${words.length} words, at most ${wm.limit}`);
  const wn = rule("words-min");
  if (wn?.limit !== undefined && words.length < wn.limit) fail("words-min", `${words.length} word${words.length === 1 ? "" : "s"}, at least ${wn.limit}`);
  const t = new Set(norm(String(o.title ?? "")));
  if (words.length > 0 && norm(words.join(" ")).every((w) => t.has(w))) fail("title-differs", "the title already contains every thumbnail word");
  if (rule("curiosity-gap") && words.length > 0 && curiosityDevice(words.join(" "), o.topic) === null) fail("curiosity-gap", `"${words.join(" ")}" only names the subject: no number, question, turn or claim`);
  return { ok: broken.length === 0, broken };
}

/** The picture kinds that are not a true photograph or a frame of real footage. */
const MADE_KINDS = new Set(["render", "ai", "illustration"]);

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
  // Count, title and click device (words-max, words-min, title-differs, curiosity-gap).
  for (const b of checkThumbnailWords(plan.words, style, { title: plan.title, topic: plan.topic }).broken) broken.push(b);
  const wl = rule("words-large");
  if (wl?.limitPctOfHeight !== undefined && words.length > 0 && plan.wordHeightPct < wl.limitPctOfHeight) fail("words-large", `words are ${plan.wordHeightPct}% of frame height, need ${wl.limitPctOfHeight}%`);
  const sm = rule("subject-min");
  if (sm?.limitPct !== undefined && plan.subjectPct < sm.limitPct) fail("subject-min", `subject fills ${plan.subjectPct}%, need ${sm.limitPct}%`);
  const cm = rule("contrast-min");
  if (cm?.limit !== undefined) for (const p of plan.textPairs) { const c = contrastRatio(p.fg, p.bg); if (c < cm.limit) fail("contrast-min", `${p.fg} on ${p.bg} is ${c.toFixed(1)}:1, need ${cm.limit}:1`); }
  const ff = rule("one-focal-point");
  if (ff?.limit !== undefined && plan.focalPoints > ff.limit) fail("one-focal-point", `${plan.focalPoints} focal points`);
  const ring = rule("one-ring");
  if (plan.layout !== "pop" && ring?.limit !== undefined && plan.ringCount !== ring.limit) fail("one-ring", `${plan.ringCount} rings, exactly ${ring.limit} needed`);
  if (plan.datum && !plan.datum.source) fail("no-datum-without-source", `read-out "${plan.datum.text}" has no source`);
  // The seam is only checked where there is one (a hero thumbnail has none since 5 Dec, BIG-7 PART 2).
  const mustSurvive = plan.layout === "pop" ? ["words"] : plan.layout === "hero" ? ["words", "ring"] : ["words", "seam", "ring"];
  if (plan.phone && !mustSurvive.every((k) => (/** @type {Record<string, boolean>} */ (plan.phone))[k])) fail("phone-test", `at 168x94 missing: ${mustSurvive.filter((k) => !(/** @type {Record<string, boolean>} */ (plan.phone))[k]).join(", ")}`);
  heroRules(plan, rule, fail);
  if (plan.layout === "pop" && rule("claim-proof") && !plan.wordsProof) fail("claim-proof", "the words carry no sentence of the film that proves them");
  /** @type {[string, boolean | undefined][]} */
  const flags = [["red-yellow-text", plan.redYellowText], ["curved-arrow", plan.curvedArrow], ["shock-face", plan.face], ["corner-logo", plan.cornerLogo], ["added-fx", plan.addedFx], ["fake-counter", plan.fakeCounter]];
  for (const [id, on] of flags) if (on) fail(id, "banned look present");
  if (ban("edge-drawing") && plan.edgeDrawing !== false) fail("edge-drawing", plan.edgeDrawing ? "an edge-detect drawing is in the frame" : "not measured: the plan does not say whether an edge-detect drawing is used");
  if (ban("map-frame") && plan.mapFrame && !plan.mapIsStory) fail("map-frame", "the picture is a map or satellite frame and the map is not the story");
  // A drawing that says "DRAWING" on its face shows how a part failed and passes for no photograph (the launch sheet, 1 Jan 2027).
  if (ban("ai-or-render-picture") && !plan.labelledDrawing) {
    if (plan.pictureKind && MADE_KINDS.has(plan.pictureKind)) fail("ai-or-render-picture", `the picture is ${plan.pictureKind === "ai" ? "an AI scene" : `a ${plan.pictureKind}`}, not a true photograph or film frame`);
    else if (!plan.pictureKind && plan.layout !== "seam" && plan.layout) fail("ai-or-render-picture", "not measured: the plan does not say what kind of picture this is");
  }
  const total = style.rules.length + style.banned.length;
  return { ok: broken.length === 0, score: Math.round(100 * (1 - new Set(broken.map((b) => b.id)).size / total)), broken };
}
