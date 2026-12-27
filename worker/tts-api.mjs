/**
 * Text → Voice (landing page, 18 Dec 2026): paste a script, pick the studio's Female or Male narrator,
 * get an MP3. The Worker cannot run Kokoro, so it keeps the text in R2 and starts the GitHub workflow
 * narrate-text.yml, which reads the text with render/daily-voice.mjs (the same narrator the films use)
 * and sends the MP3 back. Free only: the narrator is Kokoro-82M on a GitHub runner.
 *
 * Routes (all under /api/tts; the owner calls them with the same studio key as /api/voice):
 *   POST /api/tts            { text, narrator, style? } -> { id, status }   (Bearer STUDIO_TOKEN)   narrator: an id of TEXT_VOICE_LIBRARY (engine/src/voice-library.mjs), the five voices the page offers
 *   GET  /api/tts/:id        state: { status: queued|running|done|failed, message, seconds, words }   (Bearer STUDIO_TOKEN)
 *   GET  /api/tts/:id/audio  the finished MP3   (Bearer STUDIO_TOKEN)
 *   GET  /api/tts/:id/text   the text, for the runner   (ticket)
 *   POST /api/tts/:id/progress { status: "running" | "failed", error? }   (ticket)
 *   PUT  /api/tts/:id/audio  the MP3 bytes, header x-seconds   (ticket)
 *
 * R2 (bucket FILMS): tts/<id>/text.txt, tts/<id>/tts.json, tts/<id>/voice.mp3. The runner holds a ticket for one
 * id only (the same HMAC ticket as the voiceover films), never the studio key.
 */
import { msg } from "../engine/src/messages.mjs";
import { DEFAULT_ALLROUNDER_STYLE, isAllrounder, isAllrounderStyle } from "../engine/src/allrounder-voice.mjs";
import { NARRATORS } from "../engine/src/narrator.mjs";
import { PHONON_VOICE_IDS, QWEN_JISAN_ID, STUDIO_VOICE_IDS, TEXT_VOICE_LIBRARY } from "../engine/src/voice-library.mjs";
import { checkTicket, dispatchWorkflow, makeTicket } from "./voice-api.mjs";

/** Most words one voice takes (a 40-minute read; 3,500 words is the longest the owner asked for). */
export const TTS_MAX_WORDS = 6000;
/** The five voices the Voice page offers (25 Dec 2026). A page opened before the change that still sends another id is told to pick a voice again. */
const VOICE_LIBRARY_IDS = new Set([...TEXT_VOICE_LIBRARY.female, ...TEXT_VOICE_LIBRARY.male].map((v) => v.id));
/** A text is read at 2.4 words a second (the page's estimate). */
export const WORDS_PER_SECOND = 2.4;
/** A voice machine that has not answered in this long has failed. */
const TIMEOUT_MS = 100 * 60_000;
/** The big model takes 3 to 9 times real time, by the free machine it gets (Jisan (Qwen): jobs started before 24 Dec 2026). */
const SLOW = new Set([...STUDIO_VOICE_IDS, QWEN_JISAN_ID]);
const SLOW_TIMEOUT_MS = 345 * 60_000;
const MAX_MP3_BYTES = 95 * 1024 * 1024;
const ID = /^[0-9a-f-]{36}$/;
const WORKFLOW = "narrate-text.yml";

/** @param {unknown} body @param {number} [status] */
function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}

/** @param {string} a @param {string} b */
function same(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** @param {string} text */
export const wordsOf = (text) => text.split(/\s+/).filter(Boolean).length;

/**
 * The request, checked: text with at least one word and at most TTS_MAX_WORDS, and one of the studio's narrators.
 * @param {any} body
 * @returns {{ ok: true, text: string, narrator: string, words: number, style?: string } | { ok: false, error: { en: string, bn: string } }}
 */
export function checkTtsRequest(body) {
  const text = typeof body?.text === "string" ? body.text.replace(/\r\n?/g, "\n").trim() : "";
  const words = wordsOf(text);
  if (!words) return { ok: false, error: msg("tts.noText") };
  if (words > TTS_MAX_WORDS) return { ok: false, error: msg("tts.tooLong", { words: String(words), max: String(TTS_MAX_WORDS) }) };
  const narrator = String(body?.narrator ?? "");
  if (!VOICE_LIBRARY_IDS.has(narrator) || (!STUDIO_VOICE_IDS.includes(narrator) && !PHONON_VOICE_IDS.includes(narrator) && !Object.hasOwn(NARRATORS, narrator))) return { ok: false, error: msg("tts.badNarrator") };
  const variant = isAllrounder(narrator);
  const style = variant ? (body?.style ?? DEFAULT_ALLROUNDER_STYLE) : undefined;
  if ((variant && !isAllrounderStyle(style)) || (!variant && body?.style !== undefined)) {
    return { ok: false, error: { en: "Choose a valid delivery style for an all-rounder voice.", bn: "অলরাউন্ডার কণ্ঠের জন্য সঠিক বলার ধরন বেছে নিন।" } };
  }
  return { ok: true, text, narrator, words, ...(style ? { style } : {}) };
}

/** @param {string} id */
const key = (id) => ({ text: `tts/${id}/text.txt`, rec: `tts/${id}/tts.json`, mp3: `tts/${id}/voice.mp3` });

/** @param {any} bucket @param {string} id */
async function load(bucket, id) {
  const o = await bucket.get(key(id).rec);
  return o ? JSON.parse(await o.text()) : null;
}

/** @param {any} bucket @param {any} rec */
const save = (bucket, rec) => bucket.put(key(rec.id).rec, JSON.stringify(rec), { httpMetadata: { contentType: "application/json" } });

/** What the page sees. @param {any} rec */
function view(rec) {
  const m = rec.status === "done" ? msg("tts.done", { seconds: String(rec.seconds ?? 0) }) : rec.status === "failed" && rec.cause === "github-token" ? msg("tts.githubToken") : rec.status === "failed" ? msg("tts.failed", { error: rec.error ?? "" }) : msg(rec.status === "running" ? "tts.running" : "tts.queued");
  return { id: rec.id, status: rec.status, narrator: rec.narrator, ...(rec.style ? { style: rec.style } : {}), words: rec.words, seconds: rec.seconds ?? null, estimateSeconds: Math.round(rec.words / WORDS_PER_SECOND), createdAt: rec.createdAt, message: { en: m.en, bn: m.bn } };
}

/**
 * @param {Request} request @param {any} env @param {URL} url
 * @param {{ fetch?: typeof fetch, now?: () => number, uuid?: () => string }} [deps]
 * @returns {Promise<Response | null>}
 */
export async function handleTts(request, env, url, deps = {}) {
  if (url.pathname !== "/api/tts" && !url.pathname.startsWith("/api/tts/")) return null;
  if (!env.FILMS) return json({ error: "Storage is not connected yet (R2 bucket FILMS)." }, 503);
  if (!env.STUDIO_TOKEN) return json({ error: "Set the STUDIO_TOKEN secret first, so nobody else can use your storage." }, 503);
  const bucket = env.FILMS;
  const now = deps.now ?? Date.now;
  const bearer = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const owner = same(bearer, env.STUDIO_TOKEN);
  const ticket = url.searchParams.get("ticket") ?? request.headers.get("x-voice-ticket");
  const parts = url.pathname.split("/").slice(3); // ["", "api", "tts", ...]
  const method = request.method;

  if (parts.length === 0) {
    if (method !== "POST") return json({ error: "Not found." }, 404);
    if (!owner) return json({ error: "Wrong studio token." }, 401);
    const checked = checkTtsRequest(await request.json().catch(() => null));
    if (!checked.ok) return json({ error: checked.error.en, message: checked.error }, 400);
    const id = (deps.uuid ?? (() => crypto.randomUUID()))();
    /** @type {any} */
    const rec = { id, status: "queued", narrator: checked.narrator, ...(checked.style ? { style: checked.style } : {}), words: checked.words, createdAt: new Date(now()).toISOString() };
    await bucket.put(key(id).text, checked.text, { httpMetadata: { contentType: "text/plain; charset=utf-8" } });
    if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) {
      rec.status = "failed";
      rec.error = msg("tts.noGithub").en;
      await save(bucket, rec);
      return json({ ...view(rec), message: msg("tts.noGithub") }, 503);
    }
    const started = await dispatchWorkflow(
      { token: env.GITHUB_TOKEN, repo: env.GITHUB_REPO, site: env.SITE_URL || url.origin, ref: env.GITHUB_REF || "main", fetch: deps.fetch },
      WORKFLOW,
      { tts_id: id, site: env.SITE_URL || url.origin, ticket: await makeTicket(env.STUDIO_TOKEN, id, "runner", (STUDIO_VOICE_IDS.includes(checked.narrator) ? 6 : 3) * 3600, now()), narrator: checked.narrator, ...(checked.style ? { style: checked.style } : {}) },
    );
    if (!started.ok) {
      rec.status = "failed";
      rec.error = started.error;
      // A dead token gets its own plain words (the same case the film start reports).
      if (started.status === 401 || started.status === 403) rec.cause = "github-token";
    } else rec.run = { actionsUrl: started.actionsUrl };
    await save(bucket, rec);
    return json(view(rec), started.ok ? 202 : 502);
  }

  const id = parts[0];
  if (!ID.test(id)) return json({ error: "Not found." }, 404);
  const rec = await load(bucket, id);
  if (!rec) return json({ error: "Not found." }, 404);
  const runner = !owner && (await checkTicket(env.STUDIO_TOKEN, id, ticket, ["runner"], now()));
  const sub = parts.slice(1).join("/");

  if (sub === "" && method === "GET") {
    if (!owner) return json({ error: "Wrong studio token." }, 401);
    // A machine that never answered is a failure the page can say, not a spinner without end.
    if ((rec.status === "queued" || rec.status === "running") && now() - Date.parse(rec.createdAt) > (SLOW.has(rec.narrator) ? SLOW_TIMEOUT_MS : TIMEOUT_MS)) {
      rec.status = "failed";
      rec.error = msg("tts.timeout").en;
      await save(bucket, rec);
    }
    return json(view(rec));
  }
  if (sub === "audio" && method === "GET") {
    if (!owner) return json({ error: "Wrong studio token." }, 401);
    const o = await bucket.get(key(id).mp3);
    if (rec.status !== "done" || !o) return json({ error: "The voice is not ready yet." }, 404);
    return new Response(o.body, { headers: { "content-type": "audio/mpeg", "content-length": String(o.size), "cache-control": "private, no-store", "content-disposition": `inline; filename="zupona-voice-${id.slice(0, 8)}.mp3"` } });
  }
  if (sub === "text" && method === "GET") {
    if (!runner) return json({ error: "Wrong ticket." }, 401);
    const o = await bucket.get(key(id).text);
    return o ? new Response(await o.text(), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } }) : json({ error: "Not found." }, 404);
  }
  if (sub === "progress" && method === "POST") {
    if (!runner) return json({ error: "Wrong ticket." }, 401);
    const body = /** @type {any} */ (await request.json().catch(() => ({})));
    if (rec.status === "done") return json(view(rec));
    if (body.status === "failed") {
      rec.status = "failed";
      rec.error = String(body.error ?? "").slice(0, 300);
    } else rec.status = "running";
    await save(bucket, rec);
    return json(view(rec));
  }
  if (sub === "audio" && method === "PUT") {
    if (!runner) return json({ error: "Wrong ticket." }, 401);
    const size = Number(request.headers.get("content-length") ?? 0);
    if (size > MAX_MP3_BYTES) return json({ error: "The MP3 is too large." }, 413);
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (!bytes.byteLength || bytes.byteLength > MAX_MP3_BYTES) return json({ error: "The MP3 is empty or too large." }, 400);
    await bucket.put(key(id).mp3, bytes, { httpMetadata: { contentType: "audio/mpeg" } });
    rec.status = "done";
    rec.seconds = Math.max(0, Math.round(Number(request.headers.get("x-seconds") ?? 0)) || 0);
    rec.bytes = bytes.byteLength;
    delete rec.error;
    await save(bucket, rec);
    return json(view(rec));
  }
  return json({ error: "Not found." }, 404);
}
