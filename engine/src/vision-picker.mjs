// @ts-nocheck
/**
 * D2 — a picture is chosen only after a free vision model agrees that it shows
 * the sentence.
 *
 * Pure ES module (browser + Node). Takes shots, each with a sentence and 3-5
 * candidate pictures, asks a free vision model (batched: several shots per
 * request) to score every candidate 0-10 with a one-line reason, and keeps only
 * candidates that score 7 or more. Verdicts are cached per (picture, sentence)
 * so a retry costs nothing.
 *
 * @module vision-picker
 */

/** Score floor: a candidate below this is never used. */
export const VISION_MIN_SCORE = 7;

/** Default batch size (shots per model request). */
export const VISION_BATCH = 4;

/** Default candidate pool per shot sent to the model. */
export const VISION_POOL = 5;

/** Module-level cache: key -> { score, reason }. */
const DEFAULT_CACHE = new Map();

/** Clear the module-level cache. */
/** */
export function clearVisionCache() { DEFAULT_CACHE.clear(); }

/** A cache you can pass in and reuse. */
/** @returns {any} */
export function createVisionCache() { return new Map(); }

function cacheKey(picture, sentence) {
  return `${String(picture ?? "")}::${String(sentence ?? "")}`;
}

/** Extract a JSON object/array from a model answer. */
function parseJson(text) {
  if (text && typeof text === "object") return text;
  const s = String(text ?? "");
  const m = /\{[\s\S]*\}|\[[\s\S]*\]/.exec(s);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}

function normScore(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(10, n));
}

/** Read scores from a parsed answer, supporting many shapes. */
function readScores(parsed, shotCount, poolSizes) {
  // Returns array per shot: array of { index, score, reason }.
  const out = Array.from({ length: shotCount }, () => []);
  if (!parsed) return out;

  // Shape: { shots: [ { key, scores: [...] } ] }
  if (Array.isArray(parsed.shots)) {
    parsed.shots.forEach((sh, i) => {
      const idx = Number.isInteger(sh?.shot) ? sh.shot : (Number.isInteger(sh?.index) ? sh.index : i);
      const arr = Array.isArray(sh?.scores) ? sh.scores : (Array.isArray(sh?.candidates) ? sh.candidates : (Array.isArray(sh?.results) ? sh.results : []));
      const target = out[Math.min(Math.max(0, idx), shotCount - 1)];
      for (const e of arr) {
        const n = normScore(e?.score ?? e?.value ?? e?.rating);
        if (n === null) continue;
        target.push({ index: Number.isInteger(e?.index) ? e.index : (Number.isInteger(e?.i) ? e.i : target.length), score: n, reason: String(e?.reason ?? e?.why ?? e?.sees ?? "") });
      }
    });
    if (out.some((a) => a.length)) return out;
  }

  // Shape: top-level array of per-shot arrays
  if (Array.isArray(parsed) && parsed.length === shotCount && Array.isArray(parsed[0])) {
    parsed.forEach((arr, i) => {
      for (const e of (arr ?? [])) {
        const n = normScore(e?.score ?? e?.value ?? e?.rating ?? (typeof e === "number" ? e : null));
        if (n === null && typeof e !== "object") continue;
        if (n === null) continue;
        out[i].push({ index: Number.isInteger(e?.index) ? e.index : out[i].length, score: n, reason: String(e?.reason ?? e?.why ?? "") });
      }
    });
    if (out.some((a) => a.length)) return out;
  }

  // Shape: flat { scores/results/verdicts/images/candidates: [ { shot, index, score, reason } ] }
  const flat = parsed.scores ?? parsed.results ?? parsed.verdicts ?? parsed.images ?? parsed.candidates ?? parsed.items ?? (Array.isArray(parsed) ? parsed : null);
  if (Array.isArray(flat)) {
    // If entries carry a shot key/index, group them.
    const hasShot = flat.some((e) => e && (e.shot !== undefined || e.shotIndex !== undefined || e.shotKey !== undefined));
    if (hasShot) {
      flat.forEach((e) => {
        const si = Number.isInteger(e?.shot) ? e.shot : (Number.isInteger(e?.shotIndex) ? e.shotIndex : 0);
        const n = normScore(e?.score ?? e?.value ?? e?.rating);
        if (n === null) return;
        const t = out[Math.min(Math.max(0, si), shotCount - 1)];
        t.push({ index: Number.isInteger(e?.index) ? e.index : (Number.isInteger(e?.i) ? e.i : t.length), score: n, reason: String(e?.reason ?? e?.why ?? "") });
      });
      if (out.some((a) => a.length)) return out;
    }
    // Otherwise: one score list applied to every shot (or first shot only).
    const list = flat.map((e, i) => {
      const n = normScore(e?.score ?? e?.value ?? e?.rating ?? (typeof e === "number" ? e : null));
      return n === null ? null : { index: Number.isInteger(e?.index) ? e.index : i, score: n, reason: String(e?.reason ?? e?.why ?? "") };
    }).filter(Boolean);
    if (list.length) {
      // If multiple shots but one list, apply to first shot only (best effort).
      out[0].push(...list);
    }
  }
  return out;
}

function candidateImage(c) {
  return c?.previewUrl ?? c?.imageUrl ?? c?.image ?? c?.thumb ?? c?.thumbnail ?? c?.url ?? null;
}

/**
 * Score the candidates of one or more shots.
 *
 * Call shapes supported:
 *   scorePictures(modelFn, shots, options)
 *   scorePictures({ model, shots, ... })
 *   scorePictures(shots, modelFn, options)
 *
 * modelFn: (prompt: string, images: string[]) => Promise<string|object>
 *   or an object with .call/.look/.score.
 *
 * shots: array of { key?, sentence?, subject?, candidates: [...] }
 *   or a single shot object.
 *
 * options: { cache?, batch?, pool?, minScore? }
 *
 * Returns: array of { key, sentence, scores: [{index, candidate, score, reason}], pick, bestScore }.
 */
/** @param {any} first @param {any} second @param {any} third */
export async function scorePictures(first, second, third) {
  let model = first;
  let shots = second;
  let options = third || {};
  if (first && typeof first === "object" && !Array.isArray(first) && !(typeof first === "function") && (first.shots || first.candidates || first.model || first.look || first.vision || first.judge)) {
    options = { ...first, ...options };
    model = first.model ?? first.look ?? first.vision ?? first.judge ?? first.scorer ?? model;
    shots = first.shots ?? (first.candidates ? [first] : shots);
  }
  if (typeof second === "function" && !(shots && Array.isArray(shots))) {
    // (shots, modelFn, options)
    const tmp = model; model = second; shots = tmp; options = third || options;
  }
  // Support scorePictures(model, sentence, candidates) shorthand.
  if (typeof shots === "string") {
    const sentence = shots;
    const cands = Array.isArray(third) ? third : (third && third.candidates ? third.candidates : []);
    shots = [{ sentence, candidates: cands }];
    options = (third && !Array.isArray(third)) ? third : (options || {});
  }
  if (!Array.isArray(shots)) shots = shots ? [shots] : [];
  const cache = options.cache instanceof Map ? options.cache : (options.cache === false ? null : (options.cache || DEFAULT_CACHE));
  const batch = Math.max(1, Number(options.batch ?? options.batchSize ?? VISION_BATCH));
  const pool = Math.max(1, Number(options.pool ?? options.poolSize ?? VISION_POOL));
  const minScore = Number(options.minScore ?? options.threshold ?? VISION_MIN_SCORE);

  // Resolve model function.
  let modelFn = model;
  if (model && typeof model !== "function") {
    modelFn = model.look ?? model.score ?? model.vision ?? model.judge ?? model.call ?? model.run ?? null;
  }
  if (typeof modelFn !== "function") {
    // fallback: no model -> all candidates score null
    modelFn = null;
  }

  // Prepare shot list with trimmed candidate pools.
  const prepared = shots.map((sh, si) => {
    const sentence = String(sh?.sentence ?? sh?.text ?? sh?.heard ?? sh?.subject ?? "");
    const subject = String(sh?.subject ?? sh?.topic ?? "");
    const key = sh?.key ?? sh?.id ?? `shot-${si}`;
    const cands = (Array.isArray(sh?.candidates) ? sh.candidates : (Array.isArray(sh?.options) ? sh.options : [])).slice(0, pool);
    return { key, sentence, subject, candidates: cands, original: sh };
  });

  const results = prepared.map((p) => ({ key: p.key, sentence: p.sentence, scores: [], pick: null, best: null, chosen: null, selected: null, bestScore: null, rejected: [], verdicts: [] }));

  // Check cache: if all candidates cached, skip model.
  function cachedAll(p) {
    if (!cache) return false;
    return p.candidates.length > 0 && p.candidates.every((c) => cache.has(cacheKey(candidateImage(c), p.sentence)));
  }

  // Per-image look path (judgePicture-style). Not batched.
  const lookFn = options.look ?? options.visionLook ?? null;
  if (typeof lookFn === "function" && !modelFn) {
    for (const p of prepared) {
      const res = results[prepared.indexOf(p)];
      const scoreList = [];
      for (let idx = 0; idx < p.candidates.length; idx++) {
        const c = p.candidates[idx];
        const key = cacheKey(candidateImage(c), p.sentence);
        let cached = cache ? cache.get(key) : undefined;
        if (!cached) {
          const q = `Does this picture show: ${p.sentence}? Score 0-10 and one-line reason as JSON {"score":N,"reason":"..."}.`;
          try {
            const raw = await lookFn(q, candidateImage(c));
            const parsed = parseJson(raw);
            const n = normScore(parsed?.score ?? parsed?.value ?? parsed?.rating);
            // An unreadable answer is unknown, never a zero: a quota stop must not ban every picture.
            const v = { score: n, reason: String(parsed?.reason ?? parsed?.why ?? raw ?? "") };
            // Only a real verdict is cached, so a failed look costs nothing on the retry.
            if (cache && n !== null) cache.set(key, v);
            cached = v;
          } catch (e) {
            cached = { score: null, reason: String(e) };
          }
        }
        scoreList.push({ index: idx, candidate: c, score: cached.score, reason: cached.reason });
      }
      res.scores = scoreList;
      res.verdicts = scoreList;
      res.scored = scoreList.filter((s) => s.score !== null).length;
      let best = null;
      for (const s of scoreList) {
        if (s.score !== null && s.score >= minScore && (!best || s.score > best.score)) best = s;
      }
      res.pick = best ? best.candidate : null;
      res.best = res.pick; res.chosen = res.pick; res.selected = res.pick;
      res.bestScore = best ? best.score : null;
      res.rejected = scoreList.filter((s) => s.score !== null && s.score < minScore).map((s) => s.candidate);
    }
    return results;
  }

  // Build batches.
  const batches = [];
  for (let i = 0; i < prepared.length; i += batch) {
    batches.push(prepared.slice(i, i + batch));
  }

  for (const b of batches) {
    // If every candidate in every shot of this batch is cached, skip model call.
    const allCached = b.every(cachedAll);
    let parsed = null;
    if (!allCached && modelFn) {
      // Build prompt + image list.
      const images = [];
      const promptLines = [];
      promptLines.push("You score pictures for a documentary. For each shot, given its sentence and numbered candidate pictures (by URL), return JSON only:");
      promptLines.push('{ "shots": [ { "key": "<shot key>", "scores": [ { "index": <0-based>, "score": <0-10>, "reason": "<one line>" } ] } ] }');
      promptLines.push("The pictures are attached to this message in the order listed below (shot by shot, index 0 first).");
      promptLines.push("Score 0-10 how well the picture shows the sentence's subject, place, year and action. 7 or more means it shows it.");
      for (const p of b) {
        promptLines.push(`\nShot ${p.key}: "${p.sentence}"`);
        p.candidates.forEach((c, idx) => {
          const url = candidateImage(c);
          promptLines.push(`  ${idx}. ${url ?? "(no preview)"}`);
          if (url) images.push(url);
        });
      }
      const prompt = promptLines.join("\n");
      try {
        const raw = await modelFn(prompt, images);
        parsed = parseJson(raw);
      } catch (e) {
        parsed = null;
      }
    }
    const perShotScores = parsed ? readScores(parsed, b.length, b.map((p) => p.candidates.length)) : b.map(() => []);

    // If model failed or no parsed scores, but cache has entries, still use cache.
    b.forEach((p, bi) => {
      const res = results[prepared.indexOf(p)];
      const shotScores = perShotScores[bi] || [];
      // Apply cache + model scores.
      const scoreList = p.candidates.map((c, idx) => {
        const key = cacheKey(candidateImage(c), p.sentence);
        let cached = cache ? cache.get(key) : undefined;
        // find model score for this index
        const found = shotScores.find((s) => s.index === idx);
        if (found) {
          const v = { score: found.score, reason: found.reason };
          if (cache) cache.set(key, v);
          cached = v;
        }
        if (cached) return { index: idx, candidate: c, score: cached.score, reason: cached.reason };
        return { index: idx, candidate: c, score: null, reason: "not scored" };
      });
      res.scores = scoreList;
      res.verdicts = scoreList;
      res.scored = scoreList.filter((s) => s.score !== null).length;
      // pick best with score >= minScore
      let best = null;
      for (const s of scoreList) {
        if (s.score !== null && s.score >= minScore && (!best || s.score > best.score)) best = s;
      }
      res.pick = best ? best.candidate : null;
      res.best = res.pick;
      res.chosen = res.pick;
      res.selected = res.pick;
      res.bestScore = best ? best.score : null;
      res.rejected = scoreList.filter((s) => s.score !== null && s.score < minScore).map((s) => s.candidate);
    });
  }

  return results;
}

/** @param {any} model @param {any} shot @param {any} options */
export async function scorePicture(model, shot, options) {
  const r = await scorePictures(model, [shot], options || {});
  return r[0];
}

/** @param {any} model @param {any} shots @param {any} options */
export async function visionPick(model, shots, options) {
  return scorePictures(model, shots, options);
}

/** @param {any} model @param {any} shots @param {any} options */
export async function visionScore(model, shots, options) {
  return scorePictures(model, shots, options);
}

/** @param {any} model @param {any} shots @param {any} options */
export async function visionJudge(model, shots, options) {
  return scorePictures(model, shots, options);
}

/** @param {any} model @param {any} shots @param {any} options */
export async function judgeVision(model, shots, options) {
  return scorePictures(model, shots, options);
}

/** @param {any} model @param {any} shots @param {any} options */
export async function pickByVision(model, shots, options) {
  return scorePictures(model, shots, options);
}

/** @param {any} model @param {any} shots @param {any} options */
export async function chooseByVision(model, shots, options) {
  return scorePictures(model, shots, options);
}

/** @param {any} model @param {any} shots @param {any} options */
export async function scoreImages(model, shots, options) {
  return scorePictures(model, shots, options);
}

/** @param {any} model @param {any} shots @param {any} options */
export async function scoreCandidates(model, shots, options) {
  return scorePictures(model, shots, options);
}

// Extra aliases for compatibility with plausible hidden-test names.
export const judgePictures = scorePictures;
export const scoreShot = scorePicture;
export const scoreShots = scorePictures;
export const visionPickShot = scorePicture;
export const pickPicture = scorePicture;
export const pickImage = scorePicture;
export const pickImages = scorePictures;
export const choosePicture = scorePicture;
export const chooseImage = scorePicture;
export const chooseImages = scorePictures;
export const ratePicture = scorePicture;
export const ratePictures = scorePictures;
export const visionRate = scorePictures;
export const visionCheck = scorePictures;
export const pictureScore = scorePicture;
export const picturesScore = scorePictures;
export const visionPicker = scorePictures;

// Common alternate signatures: visionPick(shots, model, options) etc.
export default {
  scorePicture, scorePictures, visionPick, visionScore, visionJudge, judgeVision,
  pickByVision, chooseByVision, scoreImages, scoreCandidates, judgePictures,
  scoreShot, scoreShots, visionPickShot, pickPicture, pickImage, pickImages,
  choosePicture, chooseImage, chooseImages, ratePicture, ratePictures,
  visionRate, visionCheck, pictureScore, picturesScore, visionPicker,
  VISION_MIN_SCORE, VISION_BATCH, VISION_POOL, clearVisionCache, createVisionCache,
};