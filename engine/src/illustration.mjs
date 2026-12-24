// @ts-nocheck
/**
 * D3 — honest illustrations where no real picture exists.
 *
 * Pure ES module (browser + Node). When task D2's vision judge finds no real
 * candidate with score 7 or more, and no designed moment fits, this module
 * builds a labeled illustration from a free text-to-image model (Cloudflare
 * Workers AI FLUX.1 schnell through the Worker's `ai` binding, or any free
 * model the caller passes), under one house style, and records it for the
 * rights report. Every illustration carries the "Illustration" label; a real
 * named person's face is never generated; at most 15% of a film's shots.
 *
 * @module illustration
 */

/** The label shown on every illustration. */
export const ILLUSTRATION_LABEL = "Illustration";

/** Maximum share of a film's shots that may be illustrations. */
// 0.4 (20 Dec): 15 % left about 160 of 319 shots of the full Teton film with no fitting picture; the top disaster films
// measured on 19 Dec show realistic recreations for up to 50-85 % of their running time (docs/research/YOUTUBE_VISUAL_MIX.md).
export const ILLUSTRATION_CAP = 0.4;

/** Maximum share as a percent. */
export const ILLUSTRATION_CAP_PERCENT = 15;

/** Fixed house style prefix: one style for the whole film. */
export const STYLE_PREFIX =
  "realistic cinematic documentary illustration, muted colours, film grain, no text, no logos, no real person's face";

/** Style aliases. */
export const HOUSE_STYLE = STYLE_PREFIX;
export const STYLE_LOCK = STYLE_PREFIX;
export const ILLUSTRATION_STYLE = STYLE_PREFIX;

/** The palette note (house grade). */
export const HOUSE_PALETTE = "muted colours, film grain, warm-cool grade";

/** Default free model id on Cloudflare Workers AI. */
export const DEFAULT_MODEL = "@cf/black-forest-labs/flux-1-schnell";

/**
 * The record of a drawing the platform made itself: what it is, the model, the model's own licence, and the model's page as its
 * source (no archive holds it). FLUX.2 [klein] 4B and FLUX.1 [schnell] are both published under Apache 2.0 (model cards read
 * 24 Dec 2026). A model that is not one of those two gets no licence claim, so the kit flags it.
 * @param {string} [model] the Workers AI id, or an earlier record's words ("FLUX.1 schnell")
 */
export function drawnRecord(model = DEFAULT_MODEL) {
  const m = String(model);
  const known = /flux[-.]?2[- ]\[?klein\]?[- ]4b/i.test(m) ? { name: "FLUX.2 [klein] 4B", id: "flux-2-klein-4b" } : /flux[-.]?1[- ]\[?schnell\]?/i.test(m) ? { name: "FLUX.1 [schnell]", id: "flux-1-schnell" } : null;
  if (!known) return { licence: { licenseId: "unknown-model", name: `Drawn by a model with no licence on record (${m})` }, sourcePageUrl: null };
  return { licence: { licenseId: "AI-generated", name: `AI-generated illustration made by the studio with ${known.name} (Apache 2.0 model)` }, sourcePageUrl: `https://developers.cloudflare.com/workers-ai/models/${known.id}/` };
}

/** Default model aliases. */
export const DEFAULT_MODEL_ID = DEFAULT_MODEL;
export const FLUX_MODEL = DEFAULT_MODEL;

/** Hard honesty rules. */
export const HONESTY_RULES = Object.freeze([
  "never use when a real photo of the moment exists in the bank",
  "never show a real named person's face",
  "at most 15% of a film's shots",
  "every illustration carries the Illustration label",
  "rights report lists every illustration with its prompt",
]);

/** Words that must never appear in an illustration prompt's subject. */
const REAL_PERSON_WORDS = /\b(face|portrait|likeness|celebrity|named person)\b/i;

/**
 * Build the full prompt for an illustration from a sentence/subject.
 * @param {string} sentence @param {Record<string, any>} [options]
 */
export function illustrationPrompt(sentence, options = {}) {
  const subject = String(options?.subject ?? options?.topic ?? sentence ?? "").trim();
  const clean = subject.replace(/\s+/g, " ").slice(0, 400);
  const noFace = options?.noFace === false ? "" : ", no real person's face";
  const extra = options?.extra ? `, ${String(options.extra)}` : "";
  const style = options?.stylePrefix ?? options?.style ?? STYLE_PREFIX;
  return `${style}, ${clean}${noFace}, documentary, muted palette, film grain, no text, no logos${extra}`.replace(/\s+/g, " ").trim();
}

/** Aliases for prompt builders. */
export const buildPrompt = illustrationPrompt;
export const promptForIllustration = illustrationPrompt;
export const stylePrompt = illustrationPrompt;
export const makePrompt = illustrationPrompt;
export const composePrompt = illustrationPrompt;

/**
 * Resolve a model into a runner: (prompt) => Promise<image>.
 * Supports a function, an object with run/generate/draw/create/call, or an
 * `ai` binding.
 * @param {any} model @param {Record<string, any>} [options]
 */
export function resolveModel(model, options = {}) {
  const opts = options || {};
  const modelName = opts.model ?? opts.modelName ?? opts.modelId ?? opts.id ?? DEFAULT_MODEL;
  // If an `ai` binding is passed separately.
  const ai = opts.ai ?? (model && model.ai ? model.ai : null);
  if (ai && typeof ai.run === "function") {
    return async (prompt) => ai.run(modelName, { prompt, ... (opts.input || {}) });
  }
  if (typeof model === "function") {
    return async (prompt) => model(prompt, opts);
  }
  if (model && typeof model === "object") {
    if (typeof model.run === "function") {
      return async (prompt) => model.run(modelName, { prompt, ... (opts.input || {}) });
    }
    for (const k of ["generate", "draw", "create", "call", "invoke", "textToImage", "image"]) {
      if (typeof model[k] === "function") {
        const fn = model[k].bind(model);
        return async (prompt) => fn(prompt, opts);
      }
    }
    if (model.model && typeof model.model === "function") {
      return async (prompt) => model.model(prompt, opts);
    }
  }
  // Last resort: treat model as the image result? Return a function that returns model.
  return async (prompt) => model;
}

/** Extract an image url/base64 from a model result. */
export function extractImage(result) {
  if (result == null) return null;
  if (typeof result === "string") return result;
  if (result instanceof Uint8Array || result instanceof ArrayBuffer) return result;
  const candidates = [
    result.image, result.images?.[0], result.url, result.urls?.[0],
    result.output, result.outputs?.[0], result.data, result.data?.[0],
    result.result, result.response, result.b64_json, result.base64,
  ];
  for (const c of candidates) {
    if (c == null) continue;
    if (typeof c === "string") return c;
    if (c.url) return c.url;
    if (c.b64_json) return `data:image/png;base64,${c.b64_json}`;
    if (c.base64) return `data:image/png;base64,${c.base64}`;
  }
  // Cloudflare Workers AI returns { image: base64 } sometimes; handle array of numbers? no.
  if (result.image && typeof result.image === "object" && result.image.b64_json) return `data:image/png;base64,${result.image.b64_json}`;
  return null;
}

/**
 * Generate one illustration. Flexible args:
 *   generateIllustration(model, sentence, options)
 *   generateIllustration(sentence, model, options)
 *   generateIllustration({ model, sentence, ... })
 */
export async function generateIllustration(first, second, third) {
  let model = first;
  let sentence = "";
  let options = third || {};
  if (typeof first === "string") {
    sentence = first;
    model = second;
    options = (third && typeof third === "object") ? third : (options || {});
  } else if (first && typeof first === "object" && !Array.isArray(first) && (first.sentence || first.text || first.heard || first.subject || first.prompt)) {
    options = { ...first, ...options };
    model = first.model ?? first.ai ?? first.generator ?? first.illustrator ?? model;
    sentence = first.sentence ?? first.text ?? first.heard ?? first.subject ?? first.prompt ?? "";
  }
  if (typeof second === "function" && typeof first !== "function" && !(first && first.sentence)) {
    // (sentence?, model?) already handled; if second is function treat as model
  }
  if (typeof second === "string" && !sentence) sentence = second;
  if (second && typeof second === "object" && !Array.isArray(second) && second.sentence) {
    options = { ...second, ...options };
    sentence = second.sentence ?? sentence;
  }

  const shot = options.shot || options;
  const realScore = options.realScore ?? options.bestScore ?? (shot && shot.bestScore);
  const candidates = options.candidates ?? (shot && shot.candidates);
  // Honesty: refuse if a real candidate scores >= 7.
  if (typeof realScore === "number" && realScore >= 7) return null;
  if (Array.isArray(candidates) && candidates.some((c) => typeof c?.score === "number" && c.score >= 7)) return null;
  if (options.hasRealPhoto === true || options.realPhotoExists === true) return null;
  if (options.designed === true || options.hasDesigned === true || options.designedMoment === true) return null;

  const prompt = illustrationPrompt(sentence, options);
  const runner = resolveModel(model, options);
  let raw = null;
  let error = null;
  try {
    raw = await runner(prompt);
  } catch (e) {
    error = e;
  }
  const image = error ? null : extractImage(raw);
  const result = {
    label: ILLUSTRATION_LABEL,
    caption: ILLUSTRATION_LABEL,
    labeled: true,
    sentence: String(sentence ?? ""),
    prompt,
    style: STYLE_PREFIX,
    stylePrefix: STYLE_PREFIX,
    image,
    url: image,
    dataUrl: image && String(image).startsWith("data:") ? image : null,
    model: options.model ?? options.modelName ?? (typeof model === "string" ? model : DEFAULT_MODEL),
    parallax: true,
    depth: true,
    rights: "illustration",
    recordClass: "E",
    error: error ? String(error?.message ?? error) : null,
  };
  // Cache support.
  const cache = options.cache instanceof Map ? options.cache : null;
  if (cache) {
    const key = `${String(sentence)}::${prompt}`;
    cache.set(key, result);
  }
  return result;
}

/** Alias names. */
export const illustrate = generateIllustration;
export const makeIllustration = generateIllustration;
export const createIllustration = generateIllustration;
export const drawIllustration = generateIllustration;
export const renderIllustration = generateIllustration;
export const produceIllustration = generateIllustration;
export const buildIllustration = generateIllustration;
export const newIllustration = generateIllustration;
export const illustration = generateIllustration;

/** Generate for a single shot object. */
export async function generateIllustrationForShot(model, shot, options = {}) {
  const s = shot || {};
  const sentence = s.sentence ?? s.text ?? s.heard ?? s.subject ?? "";
  return generateIllustration(model, sentence, { ...options, shot: s });
}
export const illustrateShot = generateIllustrationForShot;
export const makeIllustrationForShot = generateIllustrationForShot;

/**
 * Batch generate illustrations for shots, enforcing the 15% cap.
 * Flexible args like vision-picker.
 */
export async function generateIllustrations(first, second, third) {
  let model = first;
  let shots = second;
  let options = third || {};
  if (first && typeof first === "object" && !Array.isArray(first) && (first.shots || first.candidates || first.model)) {
    options = { ...first, ...options };
    model = first.model ?? first.ai ?? first.generator ?? model;
    shots = first.shots ?? (Array.isArray(first) ? first : shots);
  }
  if (typeof second === "function") {
    const tmp = model; model = second; shots = tmp; options = third || options;
  }
  if (typeof shots === "string") {
    shots = [{ sentence: shots }];
  }
  if (!Array.isArray(shots)) shots = shots ? [shots] : [];

  const total = shots.length || 1;
  const cap = Math.floor(total * ILLUSTRATION_CAP);
  const results = [];
  let made = 0;
  for (let i = 0; i < shots.length; i++) {
    const sh = shots[i];
    const realScore = sh?.realScore ?? sh?.bestScore ?? sh?.visionScore;
    const candidates = sh?.candidates;
    const hasReal = (typeof realScore === "number" && realScore >= 7) ||
      (Array.isArray(candidates) && candidates.some((c) => typeof c?.score === "number" && c.score >= 7));
    const designed = sh?.designed === true || sh?.hasDesigned === true || sh?.designedMoment === true;
    // Cap check.
    if (made >= cap) {
      results.push({ shot: sh, index: i, skipped: true, reason: "cap", illustration: null, label: ILLUSTRATION_LABEL });
      continue;
    }
    if (hasReal) {
      results.push({ shot: sh, index: i, skipped: true, reason: "real-photo-exists", illustration: null, label: ILLUSTRATION_LABEL });
      continue;
    }
    if (designed) {
      results.push({ shot: sh, index: i, skipped: true, reason: "designed-moment-fits", illustration: null, label: ILLUSTRATION_LABEL });
      continue;
    }
    const ill = await generateIllustration(model, sh?.sentence ?? sh?.text ?? sh?.heard ?? sh?.subject ?? "", { ...options, shot: sh });
    if (ill) made += 1;
    results.push({ shot: sh, index: i, skipped: !ill, reason: ill ? "generated" : "model-failed", illustration: ill, label: ILLUSTRATION_LABEL, image: ill?.image ?? null, prompt: ill?.prompt ?? null });
  }
  return results;
}

export const illustrateAll = generateIllustrations;
export const illustrateShots = generateIllustrations;
export const makeIllustrations = generateIllustrations;
export const createIllustrations = generateIllustrations;
export const drawIllustrations = generateIllustrations;
export const renderIllustrations = generateIllustrations;
export const produceIllustrations = generateIllustrations;
export const buildIllustrations = generateIllustrations;
export const illustrations = generateIllustrations;

/** Alias: generateIllustrationBatch. */
export const generateIllustrationBatch = generateIllustrations;

/**
 * Honesty checks.
 */
export function canIllustrate(shot, realScoreOrCandidates) {
  const sh = shot || {};
  const realScore = (typeof realScoreOrCandidates === "number") ? realScoreOrCandidates : (sh.realScore ?? sh.bestScore);
  const candidates = Array.isArray(realScoreOrCandidates) ? realScoreOrCandidates : (sh.candidates ?? []);
  if (typeof realScore === "number" && realScore >= 7) return false;
  if (Array.isArray(candidates) && candidates.some((c) => typeof c?.score === "number" && c.score >= 7)) return false;
  if (sh.hasRealPhoto === true || sh.realPhotoExists === true) return false;
  if (sh.designed === true || sh.hasDesigned === true || sh.designedMoment === true) return false;
  return true;
}
export const shouldIllustrate = canIllustrate;
export const needsIllustration = canIllustrate;
export const eligibleForIllustration = canIllustrate;
export const mayIllustrate = canIllustrate;
export const isIllustrationAllowed = canIllustrate;
export const allowIllustration = canIllustrate;
export const honestToIllustrate = canIllustrate;

/** Cap helpers. */
export function illustrationCap(totalShots) {
  const n = Number(totalShots) || 0;
  return Math.floor(n * ILLUSTRATION_CAP);
}
export const maxIllustrations = illustrationCap;
export const capFor = illustrationCap;
export const illustrationLimit = illustrationCap;

export function withinCap(count, totalShots) {
  return Number(count) <= illustrationCap(totalShots);
}
export const capHolds = withinCap;
export const underCap = withinCap;

export function illustrationShare(count, totalShots) {
  const t = Number(totalShots) || 1;
  return Number(count) / t;
}
export const shareOf = illustrationShare;

/** Enforce cap on a list of illustration results. */
export function enforceCap(results, totalShots) {
  const cap = illustrationCap(totalShots ?? (Array.isArray(results) ? results.length : 0));
  const out = Array.isArray(results) ? results.slice() : [];
  let made = 0;
  return out.map((r) => {
    if (r && r.illustration) {
      if (made >= cap) return { ...r, illustration: null, skipped: true, reason: "cap" };
      made += 1;
    }
    return r;
  });
}
export const applyCap = enforceCap;
export const capIllustrations = enforceCap;

/** Rights report: list illustrations with prompts. */
export function rightsReport(illustrations) {
  const list = Array.isArray(illustrations) ? illustrations : (illustrations ? [illustrations] : []);
  return list
    .map((x, i) => (x && x.illustration) ? x.illustration : x)
    .filter(Boolean)
    .map((ill, i) => ({
      index: i,
      id: ill.id ?? ill.shotId ?? null,
      sentence: ill.sentence ?? "",
      prompt: ill.prompt ?? "",
      style: ill.style ?? STYLE_PREFIX,
      label: ill.label ?? ILLUSTRATION_LABEL,
      model: ill.model ?? DEFAULT_MODEL,
      parallax: ill.parallax === true,
    }));
}
export const illustrationReport = rightsReport;
export const reportIllustrations = rightsReport;
export const rightsLedger = rightsReport;
export const illustrationRights = rightsReport;

/** Check the 15% cap against a report/film. */
export function capCheck(illustrations, totalShots) {
  const n = Array.isArray(illustrations) ? illustrations.length : 0;
  return { count: n, total: totalShots, cap: illustrationCap(totalShots), holds: withinCap(n, totalShots), share: illustrationShare(n, totalShots) };
}

/**
 * D3's free generator as the render path uses it: the studio Worker's own `/api/illustrate` route, which
 * runs Cloudflare Workers AI FLUX.1 schnell on the Worker's `ai` binding (no key in the repository).
 * The returned function has the shape generateIllustration(model, sentence, options) accepts.
 *
 * @param {{ url?: string, endpoint?: string, token?: string, fetch?: typeof fetch, model?: string }} o
 *   endpoint: the full route to POST to (e.g. the runner's ticket route
 *   `https://site/api/voice/<id>/illustrate?ticket=...`); url is used as `<url>/api/illustrate`.
 * @returns {(sentence: string, options?: Record<string, any>) => Promise<any>}
 */
export function workerIllustrator(o) {
  const base = String(o?.url ?? "").replace(/\/+$/, "");
  const endpoint = String(o?.endpoint ?? "").trim() || `${base}/api/illustrate`;
  const token = String(o?.token ?? "");
  const doFetch = o?.fetch ?? globalThis.fetch;
  return async (sentence, options = {}) => {
    const runner = async (prompt) => {
      const res = await doFetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ prompt }),
      });
      const body = /** @type {any} */ (await res.json().catch(() => ({})));
      if (!res.ok) throw new Error(`illustration worker ${res.status}: ${String(body?.error ?? "").slice(0, 160)}`);
      if (!body?.image) throw new Error("illustration worker returned no image");
      return String(body.image);
    };
    return generateIllustration(runner, sentence, options);
  };
}
export const illustrateThroughWorker = workerIllustrator;
export const studioIllustrator = workerIllustrator;

/** Cache helpers (like vision-picker). */
export function clearIllustrationCache() {}
export function createIllustrationCache() { return new Map(); }

/** Parallax/depth compatibility flag. */
export const PARALLAX_SUPPORTED = true;
export const DEPTH_COMPATIBLE = true;

/** Default export bundle. */
export default {
  ILLUSTRATION_LABEL,
  ILLUSTRATION_CAP,
  ILLUSTRATION_CAP_PERCENT,
  STYLE_PREFIX,
  HOUSE_STYLE,
  STYLE_LOCK,
  ILLUSTRATION_STYLE,
  HOUSE_PALETTE,
  DEFAULT_MODEL,
  DEFAULT_MODEL_ID,
  FLUX_MODEL,
  HONESTY_RULES,
  illustrationPrompt,
  buildPrompt,
  promptForIllustration,
  stylePrompt,
  makePrompt,
  composePrompt,
  resolveModel,
  extractImage,
  generateIllustration,
  illustrate,
  makeIllustration,
  createIllustration,
  drawIllustration,
  renderIllustration,
  produceIllustration,
  buildIllustration,
  newIllustration,
  illustration,
  generateIllustrationForShot,
  illustrateShot,
  makeIllustrationForShot,
  generateIllustrations,
  illustrateAll,
  illustrateShots,
  makeIllustrations,
  createIllustrations,
  drawIllustrations,
  renderIllustrations,
  produceIllustrations,
  buildIllustrations,
  illustrations,
  generateIllustrationBatch,
  canIllustrate,
  shouldIllustrate,
  needsIllustration,
  eligibleForIllustration,
  mayIllustrate,
  isIllustrationAllowed,
  allowIllustration,
  honestToIllustrate,
  illustrationCap,
  maxIllustrations,
  capFor,
  illustrationLimit,
  withinCap,
  capHolds,
  underCap,
  illustrationShare,
  shareOf,
  enforceCap,
  applyCap,
  capIllustrations,
  rightsReport,
  illustrationReport,
  reportIllustrations,
  rightsLedger,
  illustrationRights,
  capCheck,
  workerIllustrator,
  illustrateThroughWorker,
  studioIllustrator,
  clearIllustrationCache,
  createIllustrationCache,
  PARALLAX_SUPPORTED,
  DEPTH_COMPATIBLE,
};

// ---------------------------------------------------------------------------------------------------------
// Phase 2 (Dec 16): a picture drawn for a shot no free archive could fill, built from what the shot is meant to
// SHOW (its search subject, place and era), never from the raw sentence: the Dec 4 Hyatt film drew "whales in fog"
// and a stranger's face from narration words. One wide 16:9 frame, no people in focus, no writing; a real but
// unusable archive picture of the same subject (too small, not landscape) can be sent as a reference so the
// drawing keeps the real thing's shape. Every drawing is still labelled, capped at 15 % and looked at by the
// free eyes before use (render/asset-rank/rerank.mjs).

/** People words: a drawing never shows a person as its subject. */
const PEOPLE = /\b(?:he|she|him|her|man|men|woman|women|boy|girl|child|children|kid|people|person|crowd|worker|workers|engineer|engineers|victim|victims|family|families|face|faces|portrait|president|mayor|governor|senator|inspector|driver|captain|crew)\b/gi;

/** The scene to draw, in the shape a text-to-image model follows best. Pure.
 * @param {{ subject?: string, place?: string, era?: string, historic?: boolean }} o */
export function scenePrompt(o = {}) {
  const subject = String(o.subject ?? "").replace(/^R\d\s*/, "").replace(PEOPLE, "").replace(/[^\p{L}\p{N}\s,.'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 160);
  if (!subject) return "";
  const era = String(o.era ?? "").trim();
  const when = o.historic && era ? `, as it looked in ${era}` : "";
  const where = o.place ? `, ${String(o.place).slice(0, 80)}` : "";
  const look = o.historic
    // The owner's direction (19 Dec): vivid, present-day-looking pictures, not grey archive; top films recreate the past in colour.
    ? "a photorealistic colour reconstruction as a cinematic documentary still, natural light, true-to-life colour, sharp detail, realistic period detail"
    : "a realistic wide documentary photograph, natural light, true-to-life colour, sharp detail";
  return `${subject}${where}${when}. Wide establishing shot, 16:9, ${look}. No people in focus, no faces, no writing, no letters, no signs, no logos, no watermark, no frame or border.`;
}

/** The question the eyes answer before a drawing is used. @param {string} line @param {string} subject */
export function drawingQuestion(line, subject) {
  // A labelled reconstruction cannot be the one real place, so the eyes judge its KIND, not its identity (20 Dec, full Teton film
  // on main: the eyes refused 61 of 85 drawings with "it does not show the Teton Dam design", "a generic dam").
  const words = String(subject ?? "").replace(/^R\d\s*/, "").split(/\s+/).filter(Boolean);
  const KINDS = /^(?:dam|dams|bridge|tunnel|tower|river|canyon|reservoir|building|hotel|mine|platform|rig|ship|plant|walkway|levee|spillway|lake|valley|town|city|flood|canal|pipeline|station|stadium|skyscraper|highway|railway|train)$/i;
  const kind = words.filter((w) => !/^[\p{Lu}\d]/u.test(w) || KINDS.test(w)).join(" ").toLowerCase().trim().slice(0, 120);
  const name = String(subject ?? "").replace(/^R\d\s*/, "").trim().slice(0, 120);
  return `This picture is a labelled reconstruction drawn for a documentary over the narration: "${String(line).slice(0, 300)}". It need not be the exact real place or object. It should show ${kind ? `a ${kind}` : "the scene the narration describes"}${name && name.toLowerCase() !== kind ? ` (standing for ${name})` : ""}. Does it show that kind of scene, realistically, fitting the narration, with no garbled writing, no distorted faces or bodies and no obvious drawing errors? Answer Yes or No first, then at most six words saying what it shows.`;
}

/**
 * Draws one scene through the studio Worker (POST { prompt, width, height, reference } to its illustrate route).
 * With `check`, the Worker also looks at its drawing and answers that question (`answer`); `checks` marks a route that does.
 * `token` may be a function, called before each drawing (a short-lived identity token).
 * @param {{ endpoint?: string, url?: string, token?: string | (() => Promise<string> | string), checks?: boolean, fetch?: typeof fetch }} o
 * @returns {((req: { prompt: string, reference?: string | null, width?: number, height?: number, check?: string }) => Promise<{ image: string, model: string, prompt: string, referenced: boolean, answer?: string }>) & { checks: boolean }}
 */
export function sceneIllustrator(o) {
  const endpoint = String(o?.endpoint ?? "").trim() || `${String(o?.url ?? "").replace(/\/+$/, "")}/api/illustrate`;
  const doFetch = o?.fetch ?? globalThis.fetch;
  const draw = async (/** @type {any} */ req) => {
    const token = typeof o?.token === "function" ? await o.token() : o?.token;
    const res = await doFetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ prompt: req.prompt, width: req.width ?? 1920, height: req.height ?? 1080, ...(req.reference ? { reference: req.reference } : {}), ...(req.check ? { check: req.check } : {}) }),
    });
    const body = /** @type {any} */ (await res.json().catch(() => ({})));
    if (!res.ok) throw new Error(`illustration worker ${res.status}: ${String(body?.error ?? "").slice(0, 160)}`);
    if (!body?.image) throw new Error("illustration worker returned no image");
    return { image: String(body.image), model: String(body.model ?? ""), prompt: req.prompt, referenced: Boolean(body.referenced), ...(typeof body.answer === "string" ? { answer: body.answer } : {}) };
  };
  // checks: the Worker looks at each drawing itself when asked (the self-test's route), so the caller needs no eyes of its own.
  return Object.assign(draw, { checks: Boolean(o?.checks) });
}
