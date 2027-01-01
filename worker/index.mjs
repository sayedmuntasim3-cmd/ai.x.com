/**
 * Zupona AI Studio on Cloudflare: the static site (public/) plus the film
 * API. A film is a durable Workflow, so a 45-minute run of many long model
 * calls survives restarts and never pays twice for a finished stage.
 *
 * Routes
 *   GET  /api/health                 what is connected (no secrets shown)
 *   GET  /api/estimate?minutes=45    cost estimate before a run
 *   GET  /api/ideas?q=niche&months=12  proven topics: videos that beat their own channel   (Bearer STUDIO_TOKEN)
 *   POST /api/films                  { topic, minutes, versionId?, notes? } -> { id }   (Bearer STUDIO_TOKEN)
 *   GET  /api/films                  my films, newest first   (Bearer STUDIO_TOKEN)
 *   GET  /api/films/:id              run state: stages, usage, cost, gaps
 *   GET  /api/films/:id/files/:name  one output file (s5-C1.md, qa.json, edit-C1.json, ...)
 *   GET  /api/films/:id/page         the readable page: script, shots with clips and licences, sources, cost
 *   GET  /api/films/:id/script       the narration script for recording it yourself (one line per scene file)
 *   POST /api/films/:id/scenes/:sc   { instruction } -> re-make one scene, checked in code, with fresh footage   (Bearer STUDIO_TOKEN)
 *   POST /api/films/:id/pictures     { shot: "SC0012-1", url } -> the owner's own picture for a shot (empty url removes it); the render downloads it   (Bearer STUDIO_TOKEN)
 *   GET  /api/videos?ids=a,b | ?handle=@x | ?channel=UC…  -> read-only video metadata with chapters (Bearer STUDIO_TOKEN)
 *   GET  /api/videos?comments=ID     a video's top comments, text and counts only  (Bearer STUDIO_TOKEN)
 *   GET  /api/youtube/connect        -> { url } Google sign-in for read-only YouTube Analytics   (Bearer STUDIO_TOKEN)
 *   GET  /api/youtube/callback       Google returns here; the refresh token is kept in R2
 *   POST /api/films/:id/retention    { video } -> learn where viewers left the published film   (Bearer STUDIO_TOKEN)
 *   POST /api/films/:id/render       start the GitHub render (MP4, Shorts, thumbnails)   (Bearer STUDIO_TOKEN)
 *   POST /api/coach                  { text, topic? } -> the script coach's one free-brain pass on the owner's draft
 *                                    (the code itself runs in the studio page; nothing is rewritten)   (Bearer STUDIO_TOKEN)
 *   POST /api/illustrate             { prompt } -> a labelled-style documentary illustration from Workers AI
 *                                    FLUX.1 schnell (task D3; free daily allocation)      (Bearer STUDIO_TOKEN)
 *   POST /api/films/:id/resume       { budgetUsd? } -> continue a failed or budget-stopped film; finished stages are kept   (Bearer STUDIO_TOKEN)
 *   POST /api/films { ..., runOn: "worker" }   the film is made by one of the owner's machines (its own brain) instead of the Workflow
 *   POST /api/films/:id/render { on: "worker", resolution? }   a cleared film rendered on the owner's machine (nothing published)
 *   /api/voice...                    voiceover films: upload a finished recording, get a film (worker/voice-api.mjs)
 *   /api/tts...                      Text → Voice: a script and a narrator in, an MP3 out (worker/tts-api.mjs)
 *   /api/jobs..., /api/worker/...    the job queue for the owner's machines (worker/jobs-api.mjs)
 *
 * Needs (set by the owner when Cloudflare is connected):
 *   a brain (worker/brain.mjs, docs/BRAIN.md): the owner's own free model
 *   (vars BRAIN_URL, BRAIN_MODEL ...), or the GEMINI_API_KEY secret (free tier),
 *   or the ANTHROPIC_API_KEY secret (paid); secret STUDIO_TOKEN; R2 bucket FILMS; Workflow FILM_RUN.
 *   Optional vars: BRAIN (local | claude | gemini), MODEL (Claude, default claude-opus-5-5), BUDGET_USD (default 60).
 *   Optional var SEARXNG_URL: the owner's own SearXNG, for the research desk of a brain that cannot search the web.
 *   Optional secrets PEXELS_API_KEY, PIXABAY_API_KEY: the media step (free
 *   stock footage per shot, media-C1.json ...). Without them it is skipped.
 *   Optional GITHUB_TOKEN secret + GITHUB_REPO and SITE_URL vars: a finished
 *   film starts the "Render a film" GitHub workflow by itself (render.json).
 *   Optional YOUTUBE_API_KEY secret: the topic radar (/api/ideas), cached a day in R2.
 *   Optional GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET secrets: YouTube Analytics retention, so new films learn from published ones.
 *   Optional SMITHSONIAN_API_KEY secret (api.data.gov): Smithsonian Open Access (CC0) in the media step.
 */
import { WorkflowEntrypoint } from "cloudflare:workers";
import { checkDrawing, drawPicture } from "./illustrate.mjs";
import { checkGithubOidc } from "./github-oidc.mjs";
import { NonRetryableError } from "cloudflare:workflows";
import { quotaAwareStep, watchFetch } from "./quota-step.mjs";
import { siteLock } from "./site-lock.mjs";

/** Nights a film may sleep for Gemini's free daily quota before it stops. */
const MAX_QUOTA_NIGHTS = 7;
import { mediaProviders } from "../engine/src/film-media.mjs";
import { archiveKeys } from "../engine/src/open-archives.mjs";
import { updatePictureLinks } from "../engine/src/picture-links.mjs";
import { estimateRun, newFilm, runFilm } from "../engine/src/film-run.mjs";
import { loadFilmPage, PAGE_CSP, renderFilmPage, renderScriptPage } from "../engine/src/film-page.mjs";
import { remakeScene } from "../engine/src/scene-remake.mjs";
import MANUAL from "../prompts/1-zupona-master-engine-full.txt";
import { researchProviders } from "../engine/src/research-desk.mjs";
import { cleared, GATES_VERSION, ownerOverride, preflight, productionGraph, recordDecision, reviewRun, understand } from "../engine/src/bossism.mjs";
import { superviseFilm } from "../engine/src/supervise.mjs";
import { windowNeeds } from "../engine/src/bossism.mjs";
import { renderNeed } from "../engine/src/device-profile.mjs";
import { msg } from "../engine/src/messages.mjs";
import { DOCTOR_SYSTEM } from "../engine/src/script-doctor.mjs";
import { coachWithBrain } from "../engine/src/script-coach.mjs";
import { handleJobs, studioQueue, summary } from "./jobs-api.mjs";
import { anthropicBatchModel, permanentError, savingModel } from "./anthropic.mjs";
import { brainFromEnv, brainHealth } from "./brain.mjs";
import { healthDigest } from "./brain-pool.mjs";
import { dispatchRender, prepareBank } from "./github.mjs";
import { listFilms } from "./films.mjs";

/** The old advanced studio's pages, closed on 28 Dec 2026 (one studio): they send the browser to Tools. */
export const OLD_STUDIO_PAGES = new Set(["/studio", "/studio/", "/studio/index.html", "/studio/app.js", "/studio/film.js", "/studio/studio.css", "/studio/voice-upload.js", "/studio/audio-worker.js"]);
import { handleHealthReport } from "./health-api.mjs";
import { handleYoutubeWatch } from "./youtube-watch-api.mjs";
import { radarSearch, videoDetails, videoComments } from "./youtube.mjs";
import { authUrl, exchangeCode, learnFromVideo, signState, verifyState } from "./youtube-analytics.mjs";
import { lessonsText } from "../engine/src/retention.mjs";
import REFERENCE_PRIOR from "../engine/data/reference-prior.json";
import { handleVoice, ledgerAudience } from "./voice-api.mjs";
import { handleTts } from "./tts-api.mjs";
import { runFilmDoctor } from "./film-doctor.mjs";
import { handleMedia } from "./media-api.mjs";
import { handleBanks } from "./banks-api.mjs";
import { githubTokenState } from "./github-token.mjs";
import { BANK_TOPICS } from "../engine/src/topic-banks.mjs";

const FILE_NAME = /^[a-z0-9][a-z0-9.-]{0,60}$/i;
const TYPES = { md: "text/markdown; charset=utf-8", json: "application/json; charset=utf-8" };

/**
 * @param {any} bucket R2 bucket
 * @param {string} id
 */
function r2Store(bucket, id) {
  return {
    /** @param {string} key */
    async get(key) {
      const obj = await bucket.get(`films/${id}/${key}`);
      return obj ? obj.text() : null;
    },
    /** @param {string} key @param {string} text */
    async put(key, text) {
      await bucket.put(`films/${id}/${key}`, text);
    },
  };
}

/**
 * The status of a film's current Workflow instance (the first run, or its latest resume).
 * @param {any} env @param {string} id
 * @returns {Promise<any>}
 */
async function currentInstance(env, id) {
  try {
    const record = JSON.parse((await r2Store(env.FILMS, id).get("workflow.json")) ?? "null");
    return await (await env.FILM_RUN.get(record?.instanceId ?? id)).status();
  } catch {
    return null;
  }
}

/** @param {unknown} body @param {number} [status] */
function json(body, status = 200) {
  return new Response(JSON.stringify(body, null, 1), { status, headers: { "content-type": TYPES.json, "cache-control": "no-store" } });
}

/** Constant-time comparison for the studio token. @param {string} a @param {string} b */
function sameToken(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** The page reader the research desk and the source desk share. @type {(url: string, init?: RequestInit) => Promise<Response>} */
const webFetch = (url, init) => fetch(url, init);

/** The research desk for a brain that cannot search the web: Wikipedia, and the owner's SearXNG when set. @param {any} env */
// Besides Wikipedia, the Library of Congress and the Internet Archive (free, no key): two test films rested on
// two sites (20 Nov 2026). RESEARCH_SOURCES names others (crossref, europepmc, pubmed, archive, loc); "none": Wikipedia only.
const researchDesk = (env) => ({ providers: researchProviders({ fetch: webFetch, searxngUrl: env.SEARXNG_URL || undefined, sources: env.RESEARCH_SOURCES === "none" ? undefined : env.RESEARCH_SOURCES || "loc,archive" }), fetch: webFetch });

/**
 * Bossism's preflight for a new film with this deployment's connections.
 * @param {any} env @param {import("../engine/src/film-run.mjs").Film} film
 */
function planFor(env, film) {
  const graph = productionGraph(understand({ film }));
  return preflight(graph, {
    brain: brainHealth(env),
    researchDesk: true,
    mediaProviders: mediaProviders({ pexelsKey: env.PEXELS_API_KEY, pixabayKey: env.PIXABAY_API_KEY, smithsonianKey: env.SMITHSONIAN_API_KEY , archiveEnv: archiveKeys(/** @type {any} */ (env)) }).length,
    youtube: Boolean(env.YOUTUBE_API_KEY),
    autoRender: Boolean(env.GITHUB_TOKEN && env.GITHUB_REPO && env.SITE_URL),
    minutes: film.durationSeconds / 60,
    manualChars: MANUAL.length,
  });
}

/**
 * The film's latest review, made now from its files when there is none yet
 * (a film finished before reviews existed).
 * @param {any} env @param {string} id
 */
async function latestReview(env, id) {
  const store = r2Store(env.FILMS, id);
  const saved = JSON.parse((await store.get("review.json")) ?? "null");
  // A review by older gates is redone, so a film is never released on checks that have since become stricter.
  if (saved && saved.gatesVersion === GATES_VERSION) return { store, review: saved };
  const film = JSON.parse((await store.get("film.json")) ?? "null");
  if (!film) return { store, review: null };
  const review = await reviewRun({ store, film });
  await store.put("review.json", JSON.stringify(review, null, 1));
  await recordDecision(store, { actor: "bossism", action: review.release.allowed ? "release-allowed" : "release-blocked", message: review.release.message });
  return { store, review };
}

/** The estimate for the connected brain (Claude's prices when none is connected yet). @param {any} env @param {number} seconds */
function estimateFor(env, seconds) {
  const b = brainFromEnv(env);
  return b.ok ? estimateRun(seconds, b.model.name, b.model) : estimateRun(seconds, env.MODEL || "claude-opus-5-5");
}

export class FilmRunWorkflow extends WorkflowEntrypoint {
  /** @param {any} event @param {any} step */
  async run(event, step) {
    // Every fetch of this run reports Cloudflare's request limit to the step wrapper (worker/quota-step.mjs).
    watchFetch();
    const /** @type {any} */ env = this.env;
    const film = event.payload.film;
    const brain = brainFromEnv(env);
    if (!brain.ok) throw new NonRetryableError(brain.error);
    const fast = brain.model;
    // Half-price mode (Claude only): the writing stages go through the Batch API; batch ids live in the film's own storage.
    const model = film.saving && brain.kind === "claude" ? savingModel(fast, anthropicBatchModel({ apiKey: env.ANTHROPIC_API_KEY, model: env.MODEL || "claude-opus-5-5", baseURL: env.ANTHROPIC_BASE_URL || undefined, store: r2Store(env.FILMS, film.id) })) : fast;
    // A resume may raise the budget for this film; otherwise the deployment's BUDGET_USD applies.
    const budget = Number(event.payload.budgetUsd ?? env.BUDGET_USD);
    const store = r2Store(env.FILMS, film.id);
    // Each revision round redoes stages under new step names: a Workflow returns a finished step's stored result by name.
    const runOnce = (/** @type {number} */ round) => runFilm({
      film,
      manual: MANUAL,
      model,
      store,
      budgetUsd: Number.isFinite(budget) && budget > 0 ? budget : 60,
      // The outside market's packaging prior (titles, thumbnails, length), refreshed weekly by .github/workflows/reference-prior.yml.
      referencePrior: REFERENCE_PRIOR,
      // The emergency stop, asked before every model call: the key control/stop in the films bucket stops every running film.
      halt: async () => ((await env.FILMS.get("control/stop")) ? "the key control/stop is set in storage" : null),
      media: { providers: mediaProviders({ pexelsKey: env.PEXELS_API_KEY, pixabayKey: env.PIXABAY_API_KEY, smithsonianKey: env.SMITHSONIAN_API_KEY , archiveEnv: archiveKeys(/** @type {any} */ (env)) }) },
      // What the channel's published films taught (where viewers left and stayed), for the writers and the editor.
      lessons: { load: async () => { const o = await env.FILMS.get("channel/lessons.json"); return o ? lessonsText(JSON.parse(await o.text())) : ""; } },
      // The source desk opens every page the research cites.
      sources: { fetch: webFetch },
      // A brain that cannot search the web researches through the code desk.
      research: researchDesk(env),
      // The market desk: proven videos on this topic (YouTube Data API, about 102 quota units, cached a day).
      market: env.YOUTUBE_API_KEY ? {
        find: async (/** @type {string} */ topic) => {
          const cache = { get: async (/** @type {string} */ k) => { const o = await env.FILMS.get(k); return o ? o.text() : null; }, put: async (/** @type {string} */ k, /** @type {string} */ t) => { await env.FILMS.put(k, t); } };
          const r = await radarSearch({ apiKey: env.YOUTUBE_API_KEY, query: topic.slice(0, 200), months: 12, cache });
          if (!r.ok) throw new Error(r.error);
          return r.picks;
        },
      } : undefined,
      channel: {
        // One channel per deployment for now; a per-client channel key comes with client accounts.
        load: async () => { const obj = await env.FILMS.get("channel/fingerprints.json"); return obj ? JSON.parse(await obj.text()) : []; },
        save: async (list) => { await env.FILMS.put("channel/fingerprints.json", JSON.stringify(list)); },
      },
      log: (line) => console.log(`[${film.id}] ${line}`),
      // A long chapter (64k output tokens, up to four continued parts) can take well over 30 minutes; a timeout would pay for it twice.
      // In half-price mode a step can wait hours for its batch: each attempt polls for up to an hour, and a retry polls the same batch again.
      // A step stopped by Gemini's free daily limit sleeps until the quota resets and runs again
      // (worker/quota-step.mjs, at most 7 nights); other stops end the film as before.
      step: quotaAwareStep({
        step,
        prefix: round ? `r${round}:` : "",
        options: film.saving ? { retries: { limit: 30, delay: "1 minute", backoff: "constant" }, timeout: "1 hour" } : { retries: { limit: 2, delay: "1 minute", backoff: "exponential" }, timeout: "1 hour" },
        permanent: permanentError,
        stop: (message) => new NonRetryableError(message),
        maxNights: MAX_QUOTA_NIGHTS,
        // QUOTA_MODE=pause (the default): a free daily limit pauses the film with its reset time, shown as
        // "paused-quota" with every finished stage kept, instead of holding the Workflow open for a day.
        // QUOTA_MODE=wait keeps the older sleep-until-reset behaviour.
        pauseOnQuota: String(env.QUOTA_MODE ?? "pause").toLowerCase() !== "wait",
        log: (line) => console.log(`[${film.id}] ${line}`),
      }),
    });
    // Bossism reviews the evidence, sends what failed back (bounded), and decides the release.
    const maxRevisions = Number(env.MAX_REVISIONS ?? 1);
    const { review } = await superviseFilm({
      film, store, runOnce,
      maxRevisions: Number.isFinite(maxRevisions) && maxRevisions >= 0 ? Math.min(3, maxRevisions) : 1,
      step: (name, fn) => step.do(`boss:${name}`, { retries: { limit: 2, delay: "30 seconds", backoff: "exponential" }, timeout: "10 minutes" }, fn),
      log: (line) => console.log(`[${film.id}] ${line}`),
    });
    // Only a film that passed its critical checks goes to the renderer by itself; a blocked one waits for the owner.
    if (env.GITHUB_TOKEN && env.GITHUB_REPO && env.SITE_URL) {
      if (review.release.allowed) {
        const result = await step.do("render", async () => dispatchRender({ token: env.GITHUB_TOKEN, repo: env.GITHUB_REPO, filmId: film.id, site: String(env.SITE_URL).replace(/\/$/, "") }));
        await store.put("render.json", JSON.stringify({ ...result, at: new Date().toISOString() }, null, 1));
      } else {
        await store.put("render.json", JSON.stringify({ ok: false, blocked: true, blockedBy: review.release.blockedBy, message: review.release.message, at: new Date().toISOString() }, null, 1));
      }
    }
  }
}

export default {
  /** The film doctor (worker/film-doctor.mjs): every 30 minutes, with no Claude session, failed voice films are started again. @param {any} _event @param {any} env @param {any} ctx */
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(runFilmDoctor(env).then((r) => console.log("film doctor", JSON.stringify(r))).catch((e) => console.log("film doctor failed:", String(e?.message ?? e))));
  },
  /** @param {Request} request @param {any} env */
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // The site lock (worker/site-lock.mjs): every page asks for the studio key while SITE_LOCK is not "off".
    const locked = await siteLock(request, url, env);
    if (locked instanceof Response) return locked;
    if (OLD_STUDIO_PAGES.has(url.pathname) && !(locked instanceof Response)) return Response.redirect(`${url.origin}/#/tools`, 301);
    if (locked?.renew && !url.pathname.startsWith("/api/")) {
      const page = await env.ASSETS.fetch(request);
      const renewed = new Response(page.body, page);
      renewed.headers.append("set-cookie", locked.renew);
      return renewed;
    }
    // 28 Dec 2026 (owner): one studio. The old advanced studio's page is closed; its tools live at #/tools.
    // Its data files (/studio/engine/, /studio/data/, /studio/facts/) stay, because Tools reads them.
    if (OLD_STUDIO_PAGES.has(url.pathname)) return Response.redirect(`${url.origin}/#/tools`, 301);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      const media = await handleMedia(request, url, env, { waitUntil: ctx?.waitUntil ? (p) => ctx.waitUntil(p) : undefined });
      if (media) return media;
      const jobs = await handleJobs(request, env, url);
      if (jobs) return jobs;
      const voice = await handleVoice(request, env, url);
      if (voice) return voice;
      const tts = await handleTts(request, env, url);
      if (tts) return tts;
      const healthReport = await handleHealthReport(request, env, url, { sameToken, json });
      if (healthReport) return healthReport;
      const ytWatch = await handleYoutubeWatch(request, env, url, { sameToken, json });
      if (ytWatch) return ytWatch;
      // B1 part 2: the topic picture banks (worker/banks-api.mjs) — read by every film, written only
      // by scripts/build-bank.mjs with the studio key.
      const banks = await handleBanks(request, env, url, { findTopics: () => BANK_TOPICS });
      if (banks) return banks;
      if (url.pathname === "/api/health") {
        const brain = brainHealth(env);
        // The media step's real provider list: the archives that need no key, plus each stock provider whose
        // free key is set. The owner can see at a glance whether Pexels is connected, instead of reading code.
        const media = mediaProviders({ pexelsKey: env.PEXELS_API_KEY, pixabayKey: env.PIXABAY_API_KEY, smithsonianKey: env.SMITHSONIAN_API_KEY });
        // The free brain pool's providers, each with its free limit and the date that limit was read
        // (worker/brain-pool.mjs healthDigest): monitoring sees which providers are on, without a secret.
        const pool = healthDigest({ env, ai: env.AI, accountId: env.CLOUDFLARE_ACCOUNT_ID, accountToken: env.CLOUDFLARE_API_TOKEN });
        // Not just "a secret exists": GitHub is asked (cached), so an expired token shows as github: false.
        const github = await githubTokenState(env);
        return json({ brain, pool, claude: Boolean(env.ANTHROPIC_API_KEY), gemini: Boolean(env.GEMINI_API_KEY), localBrain: Boolean(env.BRAIN_URL), searxng: Boolean(env.SEARXNG_URL), storage: Boolean(env.FILMS), workflow: Boolean(env.FILM_RUN), illustration: Boolean(env.AI), token: Boolean(env.STUDIO_TOKEN), pexels: Boolean(env.PEXELS_API_KEY), pixabay: Boolean(env.PIXABAY_API_KEY), github: github === "ok" || github === "unknown", githubToken: github, youtube: Boolean(env.YOUTUBE_API_KEY), smithsonian: Boolean(env.SMITHSONIAN_API_KEY), model: brain.connected ? brain.model : null, media: { providers: media.map((p) => p.id), stock: media.filter((p) => p.id === "pexels" || p.id === "pixabay").map((p) => p.id), videoFirst: true, quotaMode: String(env.QUOTA_MODE ?? "pause").toLowerCase() }, banks: { topics: BANK_TOPICS.length, manifest: true } });
      }
      if (url.pathname === "/api/estimate" && request.method === "GET") {
        const minutes = Number(url.searchParams.get("minutes") ?? "45");
        if (!(minutes >= 1 && minutes <= 300)) return json({ error: "Length must be 1 to 300 minutes." }, 400);
        return json(estimateFor(env, Math.round(minutes * 60)));
      }
      if (url.pathname === "/api/ideas" && request.method === "GET") {
        if (!env.STUDIO_TOKEN) return json({ error: "Set the STUDIO_TOKEN secret first, so nobody else can spend your YouTube quota." }, 503);
        if (!sameToken((request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""), env.STUDIO_TOKEN)) return json({ error: "Wrong studio token." }, 401);
        const cache = env.FILMS ? {
          /** @param {string} key */
          get: async (key) => { const obj = await env.FILMS.get(key); return obj ? obj.text() : null; },
          /** @param {string} key @param {string} text */
          put: async (key, text) => { await env.FILMS.put(key, text); },
        } : undefined;
        const result = await radarSearch({ apiKey: env.YOUTUBE_API_KEY, query: url.searchParams.get("q"), months: url.searchParams.get("months") ?? undefined, language: url.searchParams.get("lang") ?? undefined, cache });
        return result.ok ? json(result) : json({ error: result.error }, result.status);
      }
      if (url.pathname === "/api/videos" && request.method === "GET") {
        // Read-only video metadata (ids or a @handle), same key and same studio token as /api/ideas.
        if (!env.STUDIO_TOKEN) return json({ error: "Set the STUDIO_TOKEN secret first, so nobody else can spend your YouTube quota." }, 503);
        if (!sameToken((request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""), env.STUDIO_TOKEN)) return json({ error: "Wrong studio token." }, 401);
        if (url.searchParams.has("comments")) {
          const found = await videoComments({ apiKey: env.YOUTUBE_API_KEY, id: url.searchParams.get("comments"), max: url.searchParams.get("max") ?? undefined });
          return found.ok ? json(found) : json({ error: found.error }, found.status);
        }
        const result = await videoDetails({ apiKey: env.YOUTUBE_API_KEY, ids: url.searchParams.get("ids") ?? undefined, handle: url.searchParams.get("handle") ?? undefined, channelId: url.searchParams.get("channel") ?? undefined, max: url.searchParams.get("max") ?? undefined, pageToken: url.searchParams.get("pageToken") ?? undefined });
        return result.ok ? json(result) : json({ error: result.error }, result.status);
      }
      if (url.pathname === "/api/films" && request.method === "GET") {
        if (!env.FILMS || !env.STUDIO_TOKEN) return json({ error: "The studio is not connected yet." }, 503);
        if (!sameToken((request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""), env.STUDIO_TOKEN)) return json({ error: "Wrong studio token." }, 401);
        return json({ films: await listFilms(env.FILMS) });
      }
      if (url.pathname === "/api/films" && request.method === "POST") {
        if (!env.STUDIO_TOKEN) return json({ error: "Set the STUDIO_TOKEN secret first, so nobody else can spend your credits." }, 503);
        const auth = request.headers.get("authorization") ?? "";
        if (!sameToken(auth.replace(/^Bearer\s+/i, ""), env.STUDIO_TOKEN)) return json({ error: "Wrong studio token." }, 401);
        const body = await request.json().catch(() => null);
        if (!body || typeof body !== "object") return json({ error: "Send JSON: { topic, minutes }." }, 400);
        const id = crypto.randomUUID();
        const made = newFilm(/** @type {any} */ (body), id);
        if (!made.ok) return json({ error: made.error }, 400);
        // B1 part 2: the film's topic bank is built in the background (a build job, not this film's runner)
        // so the pictures stage of the next film on this subject asks the bank first. Never blocks the film.
        void prepareBank(env, made.film.topic, { ref: env.GITHUB_REF || "main" }).catch(() => null);
        if (/** @type {any} */ (body).runOn === "worker") {
          // Made by one of the owner's own machines with its own brain: queued; the machine checks its brain itself.
          if (!env.FILMS) return json({ error: "Storage is not connected yet." }, 503);
          if (!env.WORKER_TOKEN) return json({ error: "Set the WORKER_TOKEN secret and start a worker on your computer first (docs/ARCHITECTURE.md)." }, 503);
          const queue = studioQueue(env);
          const health = await queue.health();
          const plan = preflight(productionGraph(understand({ film: made.film })), { brain: { connected: true, kind: "worker" }, researchDesk: true, mediaProviders: 1, youtube: false, autoRender: false, minutes: made.film.durationSeconds / 60, manualChars: MANUAL.length });
          const degradations = [...plan.degradations.filter((d) => d.code !== "plan.noMedia"), ...(health.workers.some((w) => w.alive && w.capabilities.includes("brain")) ? [] : [msg("plan.waitWorker")])];
          const store = r2Store(env.FILMS, id);
          await store.put("film.json", JSON.stringify({ ...made.film, createdAt: new Date().toISOString(), runOn: "worker" }, null, 1));
          await store.put("preflight.json", JSON.stringify({ ...plan, degradations }, null, 1));
          const job = await queue.enqueue({ kind: "film", filmId: id, title: made.film.topic, input: { filmId: id, maxRevisions: Number(env.MAX_REVISIONS ?? 1) }, requires: { capabilities: ["brain"], minContextTokens: windowNeeds(made.film.durationSeconds / 60, { manualChars: MANUAL.length }).perChapter }, timeoutMs: 24 * 3_600_000 });
          return json({ id, film: made.film, runOn: "worker", job: summary(job), degradations }, 202);
        }
        const brain = brainFromEnv(env);
        if (!brain.ok) return json({ error: brain.error }, 503);
        if (!env.FILMS || !env.FILM_RUN) return json({ error: "The studio is not connected yet (R2 bucket or Workflow missing)." }, 503);
        // Bossism checks before anything is spent: a film that cannot be made is refused with its reasons.
        const plan = planFor(env, made.film);
        if (!plan.ok) return json({ error: plan.blockers.map((b) => b.en).join(" "), blockers: plan.blockers, degradations: plan.degradations }, 422);
        const store = r2Store(env.FILMS, id);
        await store.put("film.json", JSON.stringify({ ...made.film, createdAt: new Date().toISOString() }, null, 1));
        await store.put("preflight.json", JSON.stringify(plan, null, 1));
        await env.FILM_RUN.create({ id, params: { film: made.film } });
        return json({ id, film: made.film, brain: brain.kind, degradations: plan.degradations, window: plan.window, estimate: estimateRun(made.film.durationSeconds, brain.model.name, brain.model) }, 202);
      }
      const remake = /^\/api\/films\/([0-9a-f-]{36})\/scenes\/(SC\d{4,5})$/i.exec(url.pathname);
      if (remake && request.method === "POST") {
        const brain = brainFromEnv(env);
        if (!brain.ok) return json({ error: brain.error }, 503);
        if (!env.FILMS) return json({ error: "The studio is not connected yet (R2 bucket missing)." }, 503);
        if (!env.STUDIO_TOKEN) return json({ error: "Set the STUDIO_TOKEN secret first, so nobody else can spend your credits." }, 503);
        if (!sameToken((request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""), env.STUDIO_TOKEN)) return json({ error: "Wrong studio token." }, 401);
        const body = /** @type {any} */ (await request.json().catch(() => null));
        const result = await remakeScene({
          store: r2Store(env.FILMS, remake[1]),
          model: brain.model,
          manual: MANUAL,
          scene: remake[2],
          instruction: typeof body?.instruction === "string" ? body.instruction : "",
          providers: mediaProviders({ pexelsKey: env.PEXELS_API_KEY, pixabayKey: env.PIXABAY_API_KEY, smithsonianKey: env.SMITHSONIAN_API_KEY , archiveEnv: archiveKeys(/** @type {any} */ (env)) }),
        });
        return json(result, result.ok ? 200 : 422);
      }
      if (url.pathname === "/api/youtube/connect" && request.method === "GET") {
        if (!env.STUDIO_TOKEN) return json({ error: "Set the STUDIO_TOKEN secret first." }, 503);
        if (!sameToken((request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""), env.STUDIO_TOKEN)) return json({ error: "Wrong studio token." }, 401);
        if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.FILMS) return json({ error: "Connect Google first: the GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET secrets (docs/CONNECT.md)." }, 503);
        return json({ url: authUrl({ clientId: env.GOOGLE_CLIENT_ID, redirectUri: `${url.origin}/api/youtube/callback`, state: await signState(env.STUDIO_TOKEN) }) });
      }
      if (url.pathname === "/api/youtube/callback" && request.method === "GET") {
        const page = (/** @type {string} */ msg, /** @type {number} */ status) => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>YouTube</title><p style="font:18px system-ui;margin:40px">${msg}</p>`, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'" } });
        if (!env.STUDIO_TOKEN || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.FILMS) return page("The studio is not connected to Google yet.", 503);
        if (!(await verifyState(env.STUDIO_TOKEN, url.searchParams.get("state")))) return page("This sign-in did not start from your studio, or it took longer than 15 minutes. Start again from the studio.", 400);
        const code = url.searchParams.get("code");
        if (!code) return page("Google did not give access (it was refused or cancelled).", 400);
        try {
          const tokens = await exchangeCode({ clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, redirectUri: `${url.origin}/api/youtube/callback`, code });
          await env.FILMS.put("channel/youtube-oauth.json", JSON.stringify({ refreshToken: tokens.refreshToken, at: new Date().toISOString() }));
          return page("YouTube Analytics is connected (read-only). You can close this tab and go back to the studio.", 200);
        } catch (error) {
          return page(error instanceof Error ? error.message.replace(/[<>&]/g, "") : "Google sign-in failed.", 502);
        }
      }
      const retention = /^\/api\/films\/([0-9a-f-]{36})\/retention$/.exec(url.pathname);
      if (retention && request.method === "POST") {
        if (!env.FILMS || !env.STUDIO_TOKEN) return json({ error: "The studio is not connected yet." }, 503);
        if (!sameToken((request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""), env.STUDIO_TOKEN)) return json({ error: "Wrong studio token." }, 401);
        const body = /** @type {any} */ (await request.json().catch(() => null));
        const channel = { get: async (/** @type {string} */ k) => { const o = await env.FILMS.get(k); return o ? o.text() : null; }, put: async (/** @type {string} */ k, /** @type {string} */ v) => { await env.FILMS.put(k, v); } };
        const result = await learnFromVideo({ store: r2Store(env.FILMS, retention[1]), channel, filmId: retention[1], video: body?.video, clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET }).catch((error) => ({ ok: /** @type {const} */ (false), status: 502, error: error instanceof Error ? error.message : String(error) }));
        if (!result.ok) return json({ error: result.error }, result.status);
        // The audience signal for the Craft Ledger: a film the ledger holds gets its retention (a no-op note otherwise).
        const saved = await r2Store(env.FILMS, retention[1]).get("retention.json");
        const craft = saved ? await ledgerAudience(env.FILMS, retention[1], JSON.parse(saved), new Date().toISOString()).catch(() => null) : null;
        return json({ ...result, ...(craft ? { craft } : {}) });
      }
      const pictures = /^\/api\/films\/([0-9a-f-]{36})\/pictures$/.exec(url.pathname);
      if (pictures && request.method === "POST") {
        if (!env.FILMS) return json({ error: "Storage is not connected yet." }, 503);
        if (!env.STUDIO_TOKEN) return json({ error: "Set the STUDIO_TOKEN secret first." }, 503);
        if (!sameToken((request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""), env.STUDIO_TOKEN)) return json({ error: "Wrong studio token." }, 401);
        const store = r2Store(env.FILMS, pictures[1]);
        if ((await store.get("film.json")) === null && (await store.get("run.json")) === null) return json({ error: "Not found." }, 404);
        const body = /** @type {any} */ (await request.json().catch(() => null));
        const result = updatePictureLinks(JSON.parse((await store.get("pictures.json")) ?? "{}"), { shot: body?.shot, url: body?.url });
        if (!result.ok) return json({ error: result.error }, 400);
        await store.put("pictures.json", JSON.stringify(result.links, null, 1));
        return json({ ok: true, shot: result.shot, removed: result.removed, count: Object.keys(result.links).length });
      }
      const render = /^\/api\/films\/([0-9a-f-]{36})\/render$/.exec(url.pathname);
      if (render && request.method === "POST") {
        if (!env.STUDIO_TOKEN) return json({ error: "Set the STUDIO_TOKEN secret first." }, 503);
        if (!sameToken((request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""), env.STUDIO_TOKEN)) return json({ error: "Wrong studio token." }, 401);
        if (!env.FILMS) return json({ error: "Storage is not connected yet." }, 503);
        const asked = /** @type {any} */ (await request.clone().json().catch(() => ({})));
        const onWorker = asked?.on === "worker";
        if (!onWorker && (!env.GITHUB_TOKEN || !env.GITHUB_REPO)) return json({ error: "Connect GitHub first: the GITHUB_TOKEN secret and the GITHUB_REPO var (docs/CONNECT.md), or render on your own computer ({ on: \"worker\" })." }, 503);
        if (onWorker && !env.WORKER_TOKEN) return json({ error: "Set the WORKER_TOKEN secret and start a worker on your computer first." }, 503);
        // A film is rendered (and its release published) only when Bossism cleared it, or the owner approves it with a reason.
        const { store: filmStore, review } = await latestReview(env, render[1]);
        if (!review) return json({ error: "Not found." }, 404);
        const decisions = JSON.parse((await filmStore.get("decisions.json")) ?? "[]");
        if (!cleared(review, decisions).ok) {
          const body = /** @type {any} */ (await request.json().catch(() => ({})));
          if (body?.override !== true) return json({ error: review.release.message.en, message: review.release.message, blockedBy: review.release.blockedBy, gates: review.gates.map((/** @type {any} */ g) => ({ id: g.id, verdict: g.verdict, findings: g.findings.map((/** @type {any} */ f) => f.message) })), override: "To release anyway, send { override: true, reason } with your reason." }, 409);
          const approved = await ownerOverride(filmStore, review, body.reason);
          if (!approved.ok) return json({ error: approved.error }, 400);
        }
        if (onWorker) {
          const resolution = /^\d{3,4}x\d{3,4}$/.test(String(asked.resolution ?? "")) ? String(asked.resolution) : "1920x1080";
          const job = await studioQueue(env).enqueue({ kind: "render", filmId: render[1], title: `render ${resolution}`, input: { filmId: render[1], resolution }, requires: { capabilities: ["ffmpeg", renderNeed(resolution)] }, timeoutMs: 8 * 3_600_000 });
          await filmStore.put("render.json", JSON.stringify({ ok: true, on: "worker", job: job.id, at: new Date().toISOString() }, null, 1));
          return json({ ok: true, on: "worker", job: summary(job) }, 202);
        }
        const result = await dispatchRender({ token: env.GITHUB_TOKEN, repo: env.GITHUB_REPO, filmId: render[1], site: url.origin });
        if (env.FILMS && result.ok) await r2Store(env.FILMS, render[1]).put("render.json", JSON.stringify({ ...result, at: new Date().toISOString() }, null, 1));
        return json(result, result.ok ? 202 : 502);
      }
      const resume = /^\/api\/films\/([0-9a-f-]{36})\/resume$/.exec(url.pathname);
      if (resume && request.method === "POST") {
        const brain = brainFromEnv(env);
        if (!brain.ok) return json({ error: brain.error }, 503);
        if (!env.FILMS || !env.FILM_RUN) return json({ error: "The studio is not connected yet (R2 bucket or Workflow missing)." }, 503);
        if (!env.STUDIO_TOKEN) return json({ error: "Set the STUDIO_TOKEN secret first." }, 503);
        if (!sameToken((request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""), env.STUDIO_TOKEN)) return json({ error: "Wrong studio token." }, 401);
        const store = r2Store(env.FILMS, resume[1]);
        const saved = JSON.parse((await store.get("film.json")) ?? "null");
        if (!saved) return json({ error: "Not found." }, 404);
        const run = JSON.parse((await store.get("run.json")) ?? "null");
        if (run?.status === "done" || run?.status === "done-with-gaps") return json({ error: "This film is finished; nothing to resume." }, 409);
        const current = await currentInstance(env, resume[1]);
        if (current && ["queued", "running", "waiting", "paused", "waitingForPause"].includes(current.status)) return json({ error: "This film is still running." }, 409);
        const body = /** @type {any} */ (await request.json().catch(() => ({})));
        const asked = Number(body?.budgetUsd);
        const budgetUsd = Number.isFinite(asked) && asked >= 1 && asked <= 500 ? asked : undefined;
        const { createdAt: _created, ...film } = saved;
        const instanceId = `${resume[1]}-r${(run?.resumes ?? 0) + 1}-${Date.now().toString(36)}`;
        await env.FILM_RUN.create({ id: instanceId, params: { film, ...(budgetUsd ? { budgetUsd } : {}) } });
        await store.put("workflow.json", JSON.stringify({ instanceId, at: new Date().toISOString() }, null, 1));
        return json({ ok: true, instanceId, budgetUsd: budgetUsd ?? null }, 202);
      }
      // D3: an honest illustration for a sentence no real picture fits. Free: Workers AI FLUX.1 schnell
      // through the `ai` binding, inside the free daily allocation. The caller (render/asset-rank/rerank.mjs)
      // burns the "Illustration" label into the picture, keeps it under 15 % of the film and lists the prompt
      // in the rights report; this route only draws.
      // The script coach's optional free-brain pass (BIG-4 part 1): the studio's Script coach tab
      // runs the code itself in the browser; this route adds one free brain's advice on the owner's
      // draft and never rewrites his words.
      if (url.pathname === "/api/coach" && request.method === "POST") {
        if (!env.STUDIO_TOKEN) return json({ error: "Set the STUDIO_TOKEN secret first." }, 503);
        if (!sameToken((request.headers.get("authorization") ?? "").replace(/^Bearer\\s+/i, ""), env.STUDIO_TOKEN)) return json({ error: "Wrong studio token." }, 401);
        const body = /** @type {any} */ (await request.json().catch(() => ({})));
        // The story doctor (engine/src/script-doctor.mjs) runs in the studio page, guards included; only the brain's key is here.
        if (typeof body?.doctor === "string") {
          const brain = brainFromEnv(env);
          if (!brain.ok) return json({ error: "No free brain is connected.", detail: brain.error }, 503);
          if (!body.doctor.trim() || body.doctor.length > 24000) return json({ error: "Give one part of the script." }, 400);
          try {
            const res = await brain.model.call({ stage: "DOCTOR", system: [{ text: DOCTOR_SYSTEM, cache: true }], messages: [{ role: "user", content: [{ text: body.doctor }] }], maxTokens: 2600, effort: "low" });
            return json({ text: String(res?.text ?? "") });
          } catch (e) { return json({ error: String(/** @type {any} */ (e)?.message ?? e).slice(0, 200) }, 502); }
        }
        const text = String(body?.text ?? "").slice(0, 120000);
        if (!text.trim()) return json({ error: "Give the draft." }, 400);
        const brain = brainFromEnv(env);
        if (!brain.ok) return json({ error: "No free brain is connected.", detail: brain.error }, 503);
        const report = await coachWithBrain({ text, topic: String(body?.topic ?? "").slice(0, 300), brain: brain.model, maxCalls: 1 });
        return json({ report });
      }
      if (url.pathname === "/api/illustrate" && request.method === "POST") {
        // The studio key, or (Phase 2, Dec 16) GitHub's own identity token of voice-film.yml on main: the film self-test
        // has no voice ticket, and without this its drawings could never be made or judged on a rendered film.
        const bearer = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
        const studio = Boolean(env.STUDIO_TOKEN) && sameToken(bearer, env.STUDIO_TOKEN);
        const selftest = !studio && bearer.split(".").length === 3 && Boolean(env.GITHUB_REPO) && Boolean(await checkGithubOidc(bearer, { repo: env.GITHUB_REPO, workflow: "voice-film.yml", audience: "zupona-illustrate" }));
        if (!studio && !selftest) return json({ error: env.STUDIO_TOKEN ? "Wrong studio token." : "Set the STUDIO_TOKEN secret first." }, env.STUDIO_TOKEN ? 401 : 503);
        if (!env.AI) return json({ error: "The Workers AI binding (AI) is not set on this Worker; add it in wrangler.jsonc." }, 503);
        const body = /** @type {any} */ (await request.json().catch(() => ({})));
        const prompt = String(body?.prompt ?? "").trim().slice(0, 1000);
        if (!prompt) return json({ error: "Give a prompt." }, 400);
        try {
          const drawn = await drawPicture(env, { prompt, width: body?.width, height: body?.height, reference: typeof body?.reference === "string" ? body.reference : null });
          const answer = typeof body?.check === "string" && body.check.trim() ? await checkDrawing(env, drawn.image, body.check) : undefined;
          return json({ prompt, ...drawn, ...(answer === undefined ? {} : { answer }) });
        } catch (e) { return json({ error: `No model drew the picture: ${String(/** @type {any} */ (e)?.message ?? e).slice(0, 400)}` }, 502); }
      }
      const page = /^\/api\/films\/([0-9a-f-]{36})\/(page|script)$/.exec(url.pathname);
      if (page && request.method === "GET") {
        if (!env.FILMS) return json({ error: "Storage is not connected yet." }, 503);
        const data = await loadFilmPage(r2Store(env.FILMS, page[1]));
        if (!data) return json({ error: "Not found." }, 404);
        return new Response(page[2] === "script" ? renderScriptPage(data) : renderFilmPage(data), {
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-security-policy": PAGE_CSP, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" },
        });
      }
      const m = /^\/api\/films\/([0-9a-f-]{36})(?:\/files\/([^/]+))?$/.exec(url.pathname);
      if (m && request.method === "GET") {
        if (!env.FILMS) return json({ error: "Storage is not connected yet." }, 503);
        const store = r2Store(env.FILMS, m[1]);
        if (m[2]) {
          if (!FILE_NAME.test(m[2])) return json({ error: "Bad file name." }, 400);
          const text = await store.get(m[2]);
          if (text === null) return json({ error: "Not found." }, 404);
          const ext = /** @type {keyof typeof TYPES} */ (m[2].split(".").pop());
          return new Response(text, { headers: { "content-type": TYPES[ext] ?? "text/plain; charset=utf-8", "cache-control": "no-store" } });
        }
        const run = (await store.get("run.json")) ?? (await store.get("film.json"));
        if (run === null) return json({ error: "Not found." }, 404);
        const review = JSON.parse((await store.get("review.json")) ?? "null");
        const plan = JSON.parse((await store.get("preflight.json")) ?? "null");
        return json({
          run: JSON.parse(run),
          workflow: await currentInstance(env, m[1]),
          review: review ? { at: review.at, release: review.release, gates: review.gates.map((/** @type {any} */ g) => ({ id: g.id, verdict: g.verdict, critical: g.critical, findings: g.findings.map((/** @type {any} */ f) => ({ severity: f.severity, message: f.message })) })) } : null,
          degradations: plan?.degradations ?? [],
          // The film's jobs on the owner's machines, with their last message in both languages.
          jobs: (await studioQueue(env).list({ filmId: m[1] }).catch(() => [])).map(summary),
        });
      }
      return json({ error: "Not found." }, 404);
    } catch (error) {
      console.error(error);
      return json({ error: "Something went wrong on the server." }, 500);
    }
  },
};
