/**
 * "Gemini watches a film": the fixed question we ask about one public YouTube film, the check of the answer, and the
 * medians that become PRACTICE_TARGETS (pure; no network). The Worker route is worker/youtube-watch-api.mjs, the daily
 * job is .github/workflows/youtube-watch.yml + local/youtube-watch.mjs. Numbers come from the model WATCHING the video,
 * so each one is tagged measured only after validateWatch() passes; a bad answer is never stored.
 */

/** Models that accept a YouTube URL as video input, tried in this order (free tier, one request each). */
export const WATCH_MODELS = Object.freeze(["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
/** The medians replace the estimates only from this many measured films on. */
export const MIN_FILMS_FOR_TARGETS = 20;
/** @param {unknown} id */
export const isVideoId = (id) => typeof id === "string" && /^[A-Za-z0-9_-]{11}$/.test(id);
/** @param {string} id */
export const watchUrl = (id) => `https://www.youtube.com/watch?v=${id}`;

const num = (/** @type {string} */ d) => ({ type: "NUMBER", description: d });
const SHARE = (/** @type {string} */ d) => ({ type: "NUMBER", description: `${d} Fraction of the film's running time, 0 to 1.` });

/** Gemini's responseSchema for one film. */
export const WATCH_SCHEMA = Object.freeze({
  type: "OBJECT",
  required: ["lengthSeconds", "hookText", "firstNumberAtSec", "firstStakeAtSec", "wordsPerMinute", "avgShotSeconds", "shares", "chapterTurnsSec", "revealsSec", "musicStyle", "ending"],
  properties: {
    lengthSeconds: num("Total running time in seconds."),
    hookText: { type: "STRING", description: "The exact words spoken in the first 30 seconds, verbatim." },
    firstNumberAtSec: num("Second at which the narrator first says a concrete number, date or quantity."),
    firstStakeAtSec: num("Second at which the first stake is clear (deaths, money, danger, what could be lost)."),
    wordsPerMinute: num("Narration words per minute over the whole film (count what is spoken, ignore silence)."),
    avgShotSeconds: num("Average seconds per shot (cut to cut) over the whole film."),
    shares: {
      type: "OBJECT",
      required: ["archive", "mapsDiagramsAnimation", "onScreenText", "talkingHeads", "stock"],
      properties: {
        archive: SHARE("Archive or news footage and historical photos."),
        mapsDiagramsAnimation: SHARE("Maps, diagrams, charts, 3D animation and explainer graphics."),
        onScreenText: SHARE("Full-screen text, quotes, documents, counters."),
        talkingHeads: SHARE("People talking to camera or being interviewed, including the presenter."),
        stock: SHARE("Generic stock or B-roll footage."),
      },
    },
    chapterTurnsSec: { type: "ARRAY", items: { type: "NUMBER" }, description: "Seconds at which a new chapter or section begins (clear topic turns)." },
    revealsSec: { type: "ARRAY", items: { type: "NUMBER" }, description: "Seconds of the big reveals: the moments the film answers its central question or shows what really went wrong." },
    musicStyle: { type: "STRING", description: "Music in one short phrase (genre, mood, how loud against the voice)." },
    ending: { type: "STRING", description: "The last 30 seconds: what it says and how it closes, in one or two sentences." },
  },
});

/** The fixed prompt. */
export const WATCH_PROMPT = [
  "Watch this documentary film from start to end and measure it. Answer ONLY with the JSON that the schema asks for.",
  "Count, do not guess: use the timeline of the film. Seconds are from 0:00 of the film. Shares are fractions of running time and should add up to about 1 (use 0 for what is absent).",
  "hookText must be the exact words spoken in the first 30 seconds. If you cannot hear or see something, use 0 or an empty list rather than inventing it.",
].join("\n");

/** The request body for generateContent. @param {string} videoId */
export function buildWatchRequest(videoId) {
  return {
    contents: [{ role: "user", parts: [{ fileData: { fileUri: watchUrl(videoId) } }, { text: WATCH_PROMPT }] }],
    generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: WATCH_SCHEMA },
  };
}

const isNum = (/** @type {any} */ v) => typeof v === "number" && Number.isFinite(v);
const sec = (/** @type {any} */ v, /** @type {number} */ max) => isNum(v) && v >= 0 && v <= max;

/**
 * Check one answer. Returns the clean value (numbers only where plausible) or the list of problems.
 * @param {any} raw
 * @returns {{ ok: true, value: any } | { ok: false, errors: string[] }}
 */
export function validateWatch(raw) {
  /** @type {string[]} */
  const errors = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, errors: ["not an object"] };
  const len = raw.lengthSeconds;
  if (!isNum(len) || len < 60 || len > 4 * 3600) errors.push("lengthSeconds out of range");
  const max = isNum(len) ? len + 5 : 0;
  if (typeof raw.hookText !== "string" || raw.hookText.trim().split(/\s+/).length < 5) errors.push("hookText too short");
  if (!sec(raw.firstNumberAtSec, max)) errors.push("firstNumberAtSec out of range");
  if (!sec(raw.firstStakeAtSec, max)) errors.push("firstStakeAtSec out of range");
  if (!isNum(raw.wordsPerMinute) || raw.wordsPerMinute < 60 || raw.wordsPerMinute > 260) errors.push("wordsPerMinute implausible");
  if (!isNum(raw.avgShotSeconds) || raw.avgShotSeconds < 0.5 || raw.avgShotSeconds > 60) errors.push("avgShotSeconds implausible");
  const s = raw.shares;
  const keys = ["archive", "mapsDiagramsAnimation", "onScreenText", "talkingHeads", "stock"];
  if (!s || typeof s !== "object") errors.push("shares missing");
  else {
    for (const k of keys) if (!isNum(s[k]) || s[k] < 0 || s[k] > 1) errors.push(`shares.${k} not 0..1`);
    const total = keys.reduce((a, k) => a + (isNum(s[k]) ? s[k] : 0), 0);
    if (total > 1.2) errors.push("shares add up to more than 1");
  }
  for (const k of ["chapterTurnsSec", "revealsSec"]) {
    if (!Array.isArray(raw[k]) || !raw[k].every((/** @type {any} */ v) => sec(v, max))) errors.push(`${k} must be a list of seconds inside the film`);
  }
  if (typeof raw.musicStyle !== "string") errors.push("musicStyle missing");
  if (typeof raw.ending !== "string" || raw.ending.trim().length < 5) errors.push("ending missing");
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      lengthSeconds: Math.round(raw.lengthSeconds),
      hookText: raw.hookText.trim(),
      firstNumberAtSec: raw.firstNumberAtSec,
      firstStakeAtSec: raw.firstStakeAtSec,
      wordsPerMinute: raw.wordsPerMinute,
      avgShotSeconds: raw.avgShotSeconds,
      shares: Object.fromEntries(keys.map((k) => [k, s[k]])),
      chapterTurnsSec: [...raw.chapterTurnsSec].sort((a, b) => a - b),
      revealsSec: [...raw.revealsSec].sort((a, b) => a - b),
      musicStyle: raw.musicStyle.trim(),
      ending: raw.ending.trim(),
    },
  };
}

/** @param {number[]} xs @param {number} p 0..1 */
export function quantile(xs, p) {
  const a = xs.filter(isNum).sort((x, y) => x - y);
  if (!a.length) return null;
  const i = (a.length - 1) * p;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return a[lo] + (a[hi] - a[lo]) * (i - lo);
}
const med = (/** @type {number[]} */ xs) => quantile(xs, 0.5);
const r1 = (/** @type {number | null} */ v) => (v === null ? null : Math.round(v * 10) / 10);

/**
 * The medians over validated watches (each stored record carries the validated fields).
 * @param {any[]} watches
 */
export function summarizeWatches(watches) {
  const ok = watches.filter((w) => validateWatch(w).ok);
  /** @type {(f: (w: any) => number | null) => number[]} */
  const col = (f) => /** @type {number[]} */ (ok.map(f).filter((v) => isNum(v)));
  const gaps = ok.flatMap((w) => w.chapterTurnsSec.slice(1).map((/** @type {number} */ t, /** @type {number} */ i) => t - w.chapterTurnsSec[i]));
  const revealGaps = ok.flatMap((w) => w.revealsSec.slice(1).map((/** @type {number} */ t, /** @type {number} */ i) => t - w.revealsSec[i]));
  const graphics = col((w) => w.shares.mapsDiagramsAnimation);
  return {
    n: ok.length,
    lengthMinutes: r1(med(col((w) => w.lengthSeconds / 60))),
    wpm: { p25: r1(quantile(col((w) => w.wordsPerMinute), 0.25)), median: r1(med(col((w) => w.wordsPerMinute))), p75: r1(quantile(col((w) => w.wordsPerMinute), 0.75)) },
    shotSeconds: { p25: r1(quantile(col((w) => w.avgShotSeconds), 0.25)), median: r1(med(col((w) => w.avgShotSeconds))), p75: r1(quantile(col((w) => w.avgShotSeconds), 0.75)) },
    firstNumberAtSec: r1(med(col((w) => w.firstNumberAtSec))),
    firstStakeAtSec: r1(med(col((w) => w.firstStakeAtSec))),
    graphicsShare: { p25: quantile(graphics, 0.25), median: med(graphics), p75: quantile(graphics, 0.75) },
    shares: Object.fromEntries(["archive", "mapsDiagramsAnimation", "onScreenText", "talkingHeads", "stock"].map((k) => [k, med(col((w) => w.shares[k]))])),
    chapterGapSeconds: r1(med(gaps)),
    revealGapSeconds: r1(med(revealGaps)),
    firstRevealAtFraction: med(col((w) => (w.revealsSec.length ? w.revealsSec[0] / w.lengthSeconds : null))),
    lastRevealAtFraction: med(col((w) => (w.revealsSec.length ? w.revealsSec[w.revealsSec.length - 1] / w.lengthSeconds : null))),
  };
}

const r2 = (/** @type {number | null} */ v) => (v === null ? null : Math.round(v * 100) / 100);

/**
 * The target numbers that measured data replaces, only from MIN_FILMS_FOR_TARGETS films on; {} before that.
 * @param {ReturnType<typeof summarizeWatches>} s
 */
export function targetsFromSummary(s) {
  if (!s || s.n < MIN_FILMS_FOR_TARGETS) return {};
  /** @type {Record<string, any>} */
  const t = {};
  // A range narrower than 10% of its middle is a model repeating a default (12 films all said ~142 wpm), not a measurement: skip it.
  const range = (/** @type {number | null} */ lo, /** @type {number | null} */ hi) => (lo !== null && hi !== null && hi - lo >= 0.1 * ((lo + hi) / 2) ? [lo, hi] : null);
  const wpm = range(s.wpm.p25, s.wpm.p75);
  if (wpm) t.wpm = wpm.map(Math.round);
  const shot = range(s.shotSeconds.p25, s.shotSeconds.p75);
  if (shot) t.shotSeconds = shot.map((v) => Math.round(v * 10) / 10);
  const gfx = range(r2(s.graphicsShare.p25), r2(s.graphicsShare.p75));
  if (gfx) t.graphicsShare = gfx;
  if (s.firstNumberAtSec !== null) t.hookBySeconds = Math.min(30, Math.max(10, Math.ceil(s.firstNumberAtSec)));
  const rv = range(r2(s.firstRevealAtFraction), r2(s.lastRevealAtFraction));
  if (rv) t.revealAt = rv;
  return t;
}

/**
 * The base targets with measured numbers laid over them (the file engine/src/watch-measured.mjs is rewritten daily).
 * @template T @param {T} base @param {{ n?: number, targets?: Record<string, any> } | null | undefined} measured
 * @returns {T}
 */
export function applyMeasured(base, measured) {
  if (!measured || !measured.targets || (measured.n ?? 0) < MIN_FILMS_FOR_TARGETS) return base;
  return { ...base, ...measured.targets };
}

/** The data module's text. `hook` (W16) is the hook anatomy summary, or null before any hook is measured. @param {{ n: number, updated: string | null, summary: any, hook?: { summary: any, best?: any[] } | null }} m */
export function measuredModuleText(m) {
  const targets = targetsFromSummary(m.summary);
  const hook = m.hook?.summary?.n ? { n: m.hook.summary.n, targets: hookTargetsFromSummary(m.hook.summary), summary: m.hook.summary, best: m.hook.best ?? [] } : null;
  const body = JSON.stringify({ n: m.n, updated: m.updated, targets, summary: m.summary, hook }, null, 2);
  return `/** Written by local/youtube-watch.mjs (daily). Gemini watched n films; targets apply from ${MIN_FILMS_FOR_TARGETS} on (hook anatomy: from ${MIN_HOOKS_FOR_TARGETS} hook records). Do not edit by hand. */\nexport const WATCH_MEASURED = Object.freeze(${body});\n`;
}

// ---------------------------------------------------------------------------------------------------------------
// W16: the hook anatomy. A second, cheap question about the FIRST 75 SECONDS of a winner (one request, the video clipped
// with videoMetadata so only that stretch is read), stored once per film under research/youtube-hook/<id>.json and
// never asked twice. The medians become the hook half of the ONE recipe (engine/src/film-recipe.mjs).
// ---------------------------------------------------------------------------------------------------------------

/** What can be on screen. */
export const HOOK_VISUALS = Object.freeze(["climax-cold-open", "real-footage", "map", "diagram-animation", "number-on-screen", "title-card", "talking-head", "stock", "text-card", "other"]);
/** The four stretches of the first minute. */
export const HOOK_WINDOWS = Object.freeze([{ id: "w0", from: 0, to: 5 }, { id: "w1", from: 5, to: 15 }, { id: "w2", from: 15, to: 30 }, { id: "w3", from: 30, to: 60 }]);
/** Only the first 75 seconds are watched. */
export const HOOK_CLIP_SECONDS = 75;
/** The hook medians become targets from this many hook records on (one fewer than the film medians: the question is simpler). */
export const MIN_HOOKS_FOR_TARGETS = 10;
/** Prefix of the stored hook records in the Worker's bucket. */
export const HOOK_PREFIX = "research/youtube-hook/";

const WIN = { type: "OBJECT", required: ["visual", "what"], properties: { visual: { type: "STRING", enum: [...HOOK_VISUALS], description: "The main thing on screen in this stretch." }, what: { type: "STRING", description: "In one short sentence: what is shown and said." } } };
const AT = (/** @type {string} */ d) => num(`${d} Seconds from 0:00. Use -1 if it does not happen in the first 75 seconds.`);

/** Gemini's responseSchema for one hook. */
export const HOOK_SCHEMA = Object.freeze({
  type: "OBJECT",
  required: ["w0", "w1", "w2", "w3", "coldOpenIsClimax", "cutsFirst30", "musicStartsAtSec", "firstSfxAtSec", "firstMapAtSec", "firstRealFootageAtSec", "titlePromisePaidAtSec", "firstRehookAtSec", "spoken"],
  properties: {
    w0: { ...WIN, description: "0 to 5 seconds." },
    w1: { ...WIN, description: "5 to 15 seconds." },
    w2: { ...WIN, description: "15 to 30 seconds." },
    w3: { ...WIN, description: "30 to 60 seconds: the main thing on screen." },
    coldOpenIsClimax: { type: "BOOLEAN", description: "True if the film opens on its own climax or most dramatic moment (the disaster itself) before it explains anything." },
    cutsFirst30: num("Number of picture cuts (shot changes) between 0 and 30 seconds."),
    musicStartsAtSec: AT("When music is first heard."),
    firstSfxAtSec: AT("When the first sound effect (impact, whoosh, rumble, alarm) is heard."),
    firstMapAtSec: AT("When the first map, diagram or animation appears."),
    firstRealFootageAtSec: AT("When real archive, news or on-site footage first appears."),
    titlePromisePaidAtSec: AT("When the film first delivers on what its title promises (the thing the viewer clicked for is shown or said)."),
    firstRehookAtSec: AT("When the first re-hook happens after the opening: a new question, a twist or an open loop that pulls the viewer on."),
    spoken: { type: "STRING", description: "Every word spoken from 0 to 60 seconds, verbatim." },
  },
});

/** The fixed hook prompt. */
export const HOOK_PROMPT = [
  "You are watching only the first 75 seconds of a documentary film. Measure how it hooks. Answer ONLY with the JSON that the schema asks for.",
  "Seconds are from 0:00 of the film. Count, do not guess. Use -1 for a moment that does not happen in these 75 seconds, never an invented time.",
  "For each stretch (0-5, 5-15, 15-30, 30-60 seconds) choose the single main thing on screen from the allowed list and say in one short sentence what is shown and said.",
].join("\n");

/** The request body for the hook question: the same film, clipped to its first 75 seconds. @param {string} videoId */
export function buildHookRequest(videoId) {
  return {
    contents: [{ role: "user", parts: [{ fileData: { fileUri: watchUrl(videoId) }, videoMetadata: { startOffset: "0s", endOffset: `${HOOK_CLIP_SECONDS}s` } }, { text: HOOK_PROMPT }] }],
    generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: HOOK_SCHEMA },
  };
}

const AT_KEYS = ["musicStartsAtSec", "firstSfxAtSec", "firstMapAtSec", "firstRealFootageAtSec", "titlePromisePaidAtSec", "firstRehookAtSec"];

/**
 * Check one hook answer. A time of -1 (or less) is stored as null ("did not happen in the first 75 s"), never as a number.
 * @param {any} raw
 * @returns {{ ok: true, value: any } | { ok: false, errors: string[] }}
 */
export function validateHook(raw) {
  /** @type {string[]} */ const errors = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, errors: ["not an object"] };
  for (const w of HOOK_WINDOWS) {
    const x = raw[w.id];
    if (!x || typeof x !== "object" || !HOOK_VISUALS.includes(x.visual) || typeof x.what !== "string" || x.what.trim().length < 3) errors.push(`${w.id} needs a visual from the list and a sentence`);
  }
  if (typeof raw.coldOpenIsClimax !== "boolean") errors.push("coldOpenIsClimax must be true or false");
  if (!isNum(raw.cutsFirst30) || raw.cutsFirst30 < 0 || raw.cutsFirst30 > 60) errors.push("cutsFirst30 implausible");
  for (const k of AT_KEYS) if (!isNum(raw[k]) || raw[k] > HOOK_CLIP_SECONDS + 5) errors.push(`${k} out of range`);
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      ...Object.fromEntries(HOOK_WINDOWS.map((w) => [w.id, { visual: raw[w.id].visual, what: raw[w.id].what.trim() }])),
      coldOpenIsClimax: raw.coldOpenIsClimax,
      cutsFirst30: Math.round(raw.cutsFirst30),
      // Kept for study (hits against misses, 1 Jan 2027); records before that have none.
      ...(typeof raw.spoken === "string" && raw.spoken.trim() ? { spoken: raw.spoken.trim() } : {}),
      ...Object.fromEntries(AT_KEYS.map((k) => [k, raw[k] < 0 ? null : raw[k]])),
    },
  };
}

/**
 * The medians over validated hook records. `found` is the share of films where the moment happened inside the clip.
 * @param {any[]} hooks
 */
export function summarizeHooks(hooks) {
  const ok = hooks.filter((h) => validateHook({ ...h, ...Object.fromEntries(AT_KEYS.map((k) => [k, h?.[k] ?? -1])) }).ok);
  const n = ok.length;
  const at = Object.fromEntries(AT_KEYS.map((k) => {
    const v = /** @type {number[]} */ (ok.map((h) => h[k]).filter((x) => isNum(x)));
    return [k, { median: r1(med(v)), found: n ? r2(v.length / n) : null }];
  }));
  const windows = HOOK_WINDOWS.map((w) => {
    /** @type {Record<string, number>} */ const count = {};
    for (const h of ok) count[h[w.id].visual] = (count[h[w.id].visual] ?? 0) + 1;
    const top = Object.entries(count).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    return { id: w.id, from: w.from, to: w.to, visual: top[0]?.[0] ?? null, share: n && top[0] ? r2(top[0][1] / n) : null, mix: Object.fromEntries(top.map(([k, c]) => [k, r2(c / n)])) };
  });
  const cuts = ok.map((h) => h.cutsFirst30);
  return {
    n,
    windows,
    coldOpenClimaxShare: n ? r2(ok.filter((h) => h.coldOpenIsClimax).length / n) : null,
    cutsFirst30: { p25: r1(quantile(cuts, 0.25)), median: r1(med(cuts)), p75: r1(quantile(cuts, 0.75)) },
    at,
  };
}

/**
 * How well a hook is built (my opinion of "best", stated so it can be argued with): opens on the climax, cuts fast, pays the
 * title early, re-hooks inside the first minute, music early. Higher is better; used only to pick the examples shown.
 * @param {any} h
 */
export function hookScore(h) {
  const paid = isNum(h.titlePromisePaidAtSec) ? Math.max(0, 1 - h.titlePromisePaidAtSec / 60) : 0;
  const rehook = isNum(h.firstRehookAtSec) ? Math.max(0, 1 - h.firstRehookAtSec / 60) : 0;
  const music = isNum(h.musicStartsAtSec) ? Math.max(0, 1 - h.musicStartsAtSec / 30) : 0;
  return r2((h.coldOpenIsClimax ? 1 : 0) + Math.min(h.cutsFirst30 / 12, 1) + paid + rehook + 0.5 * music) ?? 0;
}

/** The best examples (up to 5) of the stored hooks. @param {any[]} hooks @param {number} k */
export function bestHooks(hooks, k = 5) {
  return hooks.filter((h) => validateHook({ ...h, ...Object.fromEntries(AT_KEYS.map((key) => [key, h?.[key] ?? -1])) }).ok)
    .map((h) => ({ videoId: h.videoId, score: hookScore(h), h }))
    .sort((a, b) => b.score - a.score || String(a.videoId).localeCompare(String(b.videoId)))
    .slice(0, k)
    .map(({ videoId, score, h }) => ({ videoId, score, coldOpenIsClimax: h.coldOpenIsClimax, cutsFirst30: h.cutsFirst30, titlePromisePaidAtSec: h.titlePromisePaidAtSec, firstRehookAtSec: h.firstRehookAtSec, musicStartsAtSec: h.musicStartsAtSec, opens: h.w0.what, first60: h.w3.what }));
}

/**
 * The hook targets the recipe uses, only from MIN_HOOKS_FOR_TARGETS records on; {} before that.
 * @param {ReturnType<typeof summarizeHooks>} s
 */
export function hookTargetsFromSummary(s) {
  if (!s || s.n < MIN_HOOKS_FOR_TARGETS) return {};
  /** @type {Record<string, any>} */ const t = { windows: s.windows.map((w) => ({ id: w.id, from: w.from, to: w.to, visual: w.visual, share: w.share })) };
  if (s.cutsFirst30.median !== null) t.cutsFirst30 = { lo: s.cutsFirst30.p25, median: s.cutsFirst30.median, hi: s.cutsFirst30.p75 };
  // A moment that happened in fewer than half of the films is not a rule.
  const by = (/** @type {string} */ k) => (s.at[k]?.median !== null && (s.at[k]?.found ?? 0) >= 0.5 ? Math.ceil(s.at[k].median) : null);
  for (const [name, k] of /** @type {const} */ ([["musicBySec", "musicStartsAtSec"], ["sfxBySec", "firstSfxAtSec"], ["mapBySec", "firstMapAtSec"], ["realFootageBySec", "firstRealFootageAtSec"], ["promisePaidBySec", "titlePromisePaidAtSec"], ["rehookBySec", "firstRehookAtSec"]])) {
    const v = by(k);
    if (v !== null) t[name] = v;
  }
  if (s.coldOpenClimaxShare !== null) t.coldOpenClimaxShare = s.coldOpenClimaxShare;
  return t;
}

// ---------------------------------------------------------------------------------------------------------------
// The visual mix (19 Dec, the owner: "old black-and-white archive does not feel world-class; the Japan disaster video
// looked real and present-day"). The same watch route, one more question: what KIND of picture fills the film's time.

/** Where a visual-mix answer is kept in R2 (one per film). */
export const MIX_PREFIX = "research/youtube-mix/";
/** The kinds of picture, as fractions of running time. */
export const MIX_KINDS = Object.freeze([
  ["archiveBlackWhite", "Real historical photographs or film in black and white or sepia, as found."],
  ["archiveColorized", "Real historical photographs or film that were colorized, restored or upscaled to look modern."],
  ["realFootage", "Real colour footage or photos of the actual event or place: news, phone, drone, on-site."],
  ["realisticRecreation", "Photorealistic scenes made for the film (AI images or video, CGI, film-like re-enactment) that look like real present-day footage of the event."],
  ["illustratedRecreation", "Drawn, painted or clearly stylised recreations (not photorealistic)."],
  ["stock", "Generic stock footage not of the event itself."],
  ["mapsGlobe", "Maps, globe or satellite zooms onto places."],
  ["diagrams3d", "Diagrams, 3D models, cutaways and explainer animation."],
  ["textCards", "Full-screen text, documents, numbers."],
  ["people", "Presenter or interviews on camera."],
]);
/** Gemini's responseSchema for the visual mix. */
export const MIX_SCHEMA = Object.freeze({
  type: "OBJECT",
  required: [...MIX_KINDS.map(([k]) => k), "lookInOneLine", "placeShots"],
  properties: {
    ...Object.fromEntries(MIX_KINDS.map(([k, d]) => [k, SHARE(d)])),
    lookInOneLine: { type: "STRING", description: "The film's overall picture look in one sentence (colour, era feel, realism)." },
    placeShots: { type: "STRING", description: "How the film shows a place when the narrator names it (e.g. a globe zoom from space, a map, a drone shot), in one sentence." },
  },
});
/** The fixed visual-mix prompt. */
export const MIX_PROMPT = [
  "Watch this documentary from start to end and measure what kind of pictures fill its running time. Answer ONLY with the JSON that the schema asks for.",
  "The shares are fractions of running time and should add up to about 1; use 0 for what is absent. Judge each shot by how it looks to a viewer.",
  "If you cannot tell whether a realistic scene is real footage or a recreation, count it as realFootage.",
].join("\n");
/** @param {string} videoId */
export function buildMixRequest(videoId) {
  return {
    contents: [{ role: "user", parts: [{ fileData: { fileUri: watchUrl(videoId) } }, { text: MIX_PROMPT }] }],
    generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: MIX_SCHEMA },
  };
}
/** @param {any} raw @returns {{ ok: true, value: any } | { ok: false, errors: string[] }} */
export function validateMix(raw) {
  /** @type {string[]} */ const errors = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, errors: ["not an object"] };
  for (const [k] of MIX_KINDS) if (!isNum(raw[k]) || raw[k] < 0 || raw[k] > 1) errors.push(`${k} must be a share from 0 to 1`);
  const sum = MIX_KINDS.reduce((s, [k]) => s + (isNum(raw[k]) ? raw[k] : 0), 0);
  if (!errors.length && (sum < 0.7 || sum > 1.3)) errors.push(`the shares add up to ${sum.toFixed(2)}, not about 1`);
  if (typeof raw.lookInOneLine !== "string" || raw.lookInOneLine.trim().length < 5) errors.push("lookInOneLine needs a sentence");
  if (typeof raw.placeShots !== "string") errors.push("placeShots needs a sentence");
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { ...Object.fromEntries(MIX_KINDS.map(([k]) => [k, Math.round((raw[k] / sum) * 1000) / 1000])), lookInOneLine: raw.lookInOneLine.trim().slice(0, 300), placeShots: String(raw.placeShots).trim().slice(0, 300) } };
}
/** Medians of the mix over the films watched. @param {any[]} mixes */
export function summarizeMix(mixes) {
  const med = (/** @type {number[]} */ a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
  return { films: mixes.length, ...Object.fromEntries(MIX_KINDS.map(([k]) => [k, med(mixes.map((m) => Number(m[k])).filter(Number.isFinite))])) };
}

// HOW the films show things (2 Jan 2027, owner: "learn from twenty of the best"): people, places, time, recreations,
// repeats. "show" asks the questions; "check" asks some again another way, so two answers per film can be compared.
export const SHOW_PREFIX = "research/youtube-show/";
export const CHECK_PREFIX = "research/youtube-check/";
/** The study is a one-off, so it may also use the other flash models (each has its own free daily quota). */
export const STUDY_MODELS = Object.freeze(["gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.6-flash", "gemini-3.5-flash", "gemini-3-flash-preview", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
const SHOWS = ["true-photo", "same-photo-again", "real-footage", "silhouette", "actor", "3d-figure", "drawing", "name-in-type", "generic-stock", "map", "diagram", "document", "a-different-person", "other"];
const S = { type: "STRING" }, N = { type: "NUMBER" };
const SEEN = { type: "STRING", enum: SHOWS };
const obj = (/** @type {Record<string, any>} */ properties) => ({ type: "OBJECT", required: Object.keys(properties), properties });
const list = (/** @type {Record<string, any>} */ p, /** @type {string} */ d) => ({ type: "ARRAY", description: d, items: obj(p) });
export const SHOW_SCHEMA = Object.freeze(obj({
  people: list({ name: S, role: S, firstMentionSec: N, firstShows: SEEN, later: list({ sec: N, shows: SEEN }, "Up to 5 later mentions.") }, "Every person the narration names, at most 8, the most mentioned first."),
  noPicture: list({ sec: N, narration: S, onScreen: S }, "Up to 8 sentences for which no real picture can exist (private moments, thoughts, what happened unseen): what is on screen."),
  repeats: list({ picture: S, times: { type: "ARRAY", items: N }, changed: S }, "Pictures that come back: every time in seconds, and how it is changed (crop, zoom, colour, label) or 'unchanged'."),
  howPlace: { type: "STRING", description: "How the viewer is told WHERE we are (map, caption, establishing shot...), with two times." },
  howTime: { type: "STRING", description: "How the viewer is told WHAT TIME or date it is (clock, card, timeline...), with two times." },
  recreations: obj({ used: S, labelled: { type: "STRING", enum: ["always", "sometimes", "never", "no-recreations"] }, labelText: S }),
  first30: list({ sec: N, onScreen: S }, "Each new picture in the first 30 seconds."),
  betterThanZoom: list({ sec: N, technique: S }, "Up to 6 moments where a still or fact is shown better than a plain photo with a slow zoom."),
}));
export const CHECK_SCHEMA = Object.freeze(obj({
  portraits: list({ sec: N, who: S, kind: SEEN }, "Every moment a picture of one particular human fills or shares the screen, at most 20, in time order."),
  mostRepeated: obj({ picture: S, times: { type: "ARRAY", items: N } }),
  placeAndTimeCards: list({ sec: N, text: S }, "Up to 12 on-screen words that name a place, date or clock time."),
  reconstructionLabels: { type: "STRING", description: "The exact words of any on-screen label saying a picture is a recreation, illustration or not the real thing, with a time; 'none seen' if none." },
  first30Pictures: { type: "NUMBER", description: "How many different pictures appear in the first 30 seconds." },
}));
const RULES = "Answer only from what you see and hear in this film. Times are seconds from 0:00. If you are not sure, leave the entry out; never invent a name, a time or a label.";
export const SHOW_PROMPT = `You are a picture editor studying how this documentary SHOWS things. ${RULES}\nFor every named person say what is on screen at the first mention and at later mentions. Use "true-photo" only for a photograph that is really of that person; "a-different-person" when someone else is shown while the name is spoken.`;
export const CHECK_PROMPT = `Watch the pictures of this documentary and log them. ${RULES}`;
/** @param {string} videoId @param {"show" | "check"} kind */
export function buildStudyRequest(videoId, kind) {
  const check = kind === "check";
  return {
    contents: [{ role: "user", parts: [{ fileData: { fileUri: watchUrl(videoId) } }, { text: check ? CHECK_PROMPT : SHOW_PROMPT }] }],
    generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: check ? CHECK_SCHEMA : SHOW_SCHEMA },
  };
}
/** @param {any} raw @param {"show" | "check"} kind */
export function validateStudy(raw, kind) {
  const need = (kind === "check" ? CHECK_SCHEMA : SHOW_SCHEMA).required;
  const errors = need.filter((/** @type {string} */ k) => raw?.[k] === undefined).map((/** @type {string} */ k) => `missing ${k}`);
  return errors.length ? { ok: /** @type {const} */ (false), errors } : { ok: /** @type {const} */ (true), value: Object.fromEntries(need.map((/** @type {string} */ k) => [k, raw[k]])), errors };
}
