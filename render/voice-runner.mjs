/**
 * The GitHub runner's side of a voiceover film (worker/voice-api.mjs,
 * .github/workflows/voice-film.yml). It never holds the studio key: it uses
 * the ticket the Worker gave this one recording.
 *
 *   node render/voice-runner.mjs fetch --out in.mp3
 *   node render/voice-runner.mjs own --out run/own          (the creator's own photos and clips: R2 voice/:id/own/)
 *   node render/voice-runner.mjs progress --stage words [--params '{"count":123}'] [--error "..."]
 *   node render/voice-runner.mjs summary --run voice-run [--stages pictures]   (intake, words, understand, master, pictures, from the run's files)
 *   node render/voice-runner.mjs deliver --file out/film.mp4 --report out/film.report.json [--review]
 *   node render/voice-runner.mjs editpack --file run/edit-pack.json   (save the finished film's edit pack)
 *   node render/voice-runner.mjs editpack --out pack.json            (read it back for a swap re-make)
 *   node render/voice-runner.mjs extras --out out --run run --shorts shorts   (thumbnails, kit, .srt, Shorts and the delivery checklist)
 *
 * Environment: SITE (https://...), VOICE_ID, VOICE_TICKET; RUN_URL (optional, the Actions run page);
 * VOICE_SELFTEST=1 sends nothing (the workflow's self-test).
 */
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { open } from "node:fs/promises";
import { dirname, join } from "node:path";
import { filmSignature, samenessCheck } from "../engine/src/sameness.mjs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { msg } from "../engine/src/messages.mjs";
import { emptyMemory, findingsToPictures, learnedFaults, mergeMemory, normalizeMemory, remember, rememberFaults, soundTargetFor, topicSlug } from "./picture-memory.mjs";
import { filmFaults, rememberFilmFaults } from "../engine/src/film-faults.mjs";
import { GROQ_MODELS } from "../worker/groq.mjs";
import { gatherDelivery, sendExtras, writeDelivery } from "./voice-delivery.mjs";
import { degradedWords } from "../engine/src/degraded-layers.mjs";
import { GROQ_RETRIES_PER_MODEL, GROQ_RETRY_WAIT_MS, promptTokensOf, retryAfterMs, tokenBucket, waitText } from "../worker/groq-pacing.mjs";

/** Must match PART_SIZE in worker/voice-api.mjs (the Worker says it again when an upload opens). */
const PART_SIZE = 16 * 1024 * 1024;

/** @param {string[]} argv */
export function parseArgs(argv) {
  /** @type {Record<string, string | boolean>} */
  const o = { _: argv[0] ?? "" };
  for (let i = 1; i < argv.length; i += 1) {
    if (!argv[i].startsWith("--")) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) o[argv[i].slice(2)] = true;
    else { o[argv[i].slice(2)] = next; i += 1; }
  }
  return o;
}

/** @param {{ site: string, id: string, ticket: string, fetch?: typeof fetch }} c @param {string} path */
const endpoint = (c, path) => `${c.site}/api/voice/${c.id}${path}${path.includes("?") ? "&" : "?"}ticket=${encodeURIComponent(c.ticket)}`;

/**
 * POST JSON to the Worker, retried a few times on a network error or a 5xx.
 * @param {{ site: string, id: string, ticket: string, fetch?: typeof fetch }} c @param {string} path @param {unknown} body @param {string} [method]
 */
/** The longest one request to the Worker may take (the brain pool may try several providers in one call). */
export const SEND_TIMEOUT_MS = 240_000;

export async function send(c, path, body, method = "POST") {
  const get = c.fetch ?? fetch;
  let last = "";
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      // A call that never answers must not hold the film: run 47137443424 waited 99 minutes on one /brain call.
      // The timeout covers the reply's body too; an abort is a transport fault and is retried like a 5xx.
      const signal = AbortSignal.timeout(Number(c.timeoutMs) || SEND_TIMEOUT_MS);
      const res = await get(endpoint(c, path), { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });
      const text = await res.text();
      if (res.ok) return JSON.parse(text || "{}");
      if (res.status < 500) {
        // A 4xx is the answer, not a transport fault: the caller decides (a 429 waits, or the next model takes it).
        // The status and the wait Groq named travel with the error.
        throw Object.assign(new Error(`${method} ${path} failed: ${res.status} ${text.slice(0, 300)}`), { status: res.status, headers: res.headers, body: text, retryAfterMs: retryAfterMs(res.headers) });
      }
      last = `${res.status} ${text.slice(0, 300)}`;
    } catch (e) {
      if (Number(/** @type {any} */ (e)?.status) && Number(/** @type {any} */ (e).status) < 500) throw e;
      last = e instanceof Error ? e.message : String(e);
    }
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
  throw new Error(`${method} ${path} failed: ${last}`);
}

/** A cached search is trusted this long: preview links of stock sites go stale. */
export const SEARCH_CACHE_DAYS = 14;
/** What one topic's cache may hold (bytes of JSON); older keys (first in the object) go first. */
export const SEARCH_CACHE_MAX_BYTES = 30 * 1024 * 1024;

/**
 * The topic-wide search cache through the Worker (R2 search-cache/<topic>.json), shared by every film and retry on the topic.
 * Read: merged UNDER the file's own entries (this run's checkpoint is newer). Save: this run's entries merged over the stored ones.
 * @param {{ site: string, id: string, ticket: string, fetch?: typeof fetch }} c
 * @param {{ topic: string, file: string, save?: boolean, now?: number }} o
 */
export async function searchCache(c, o) {
  const topic = topicSlug(o.topic);
  if (topic.length < 2) return { topic: "", entries: 0, skipped: "no topic" };
  const get = c.fetch ?? fetch;
  const path = `/search-cache?topic=${encodeURIComponent(topic)}`;
  const now = o.now ?? Date.now();
  const res = await get(endpoint(c, path)).catch(() => null);
  const stored = res?.ok ? await res.json().catch(() => null) : null;
  const fresh = stored?.savedAt && now - Date.parse(stored.savedAt) < SEARCH_CACHE_DAYS * 86_400_000;
  /** @type {Record<string, any[]>} */
  const theirs = fresh && stored.entries && typeof stored.entries === "object" ? stored.entries : {};
  /** @type {Record<string, any[]>} */
  let mine = {};
  try { if (existsSync(o.file)) mine = JSON.parse(readFileSync(o.file, "utf8")) || {}; } catch { mine = {}; }
  if (!o.save) {
    const merged = { ...theirs, ...mine };
    writeFileSync(o.file, JSON.stringify(merged));
    return { topic, entries: Object.keys(merged).length, fromR2: Object.keys(theirs).length };
  }
  // Only searches that found something are worth keeping (an empty answer may be a provider's bad minute).
  /** @type {Record<string, any[]>} */
  const all = {};
  for (const [k, v] of Object.entries({ ...theirs, ...mine })) if (Array.isArray(v) && v.length) all[k] = v;
  // Each entry is written out once and its length is counted. Writing the whole cache again for every entry dropped took 2 m 43 s in a
  // 23-minute film and over 15 minutes in a 47-minute one, which ran the finished pictures step out of time (run 53041218002).
  const head = JSON.stringify({ version: 1, topic, savedAt: new Date(now).toISOString() }).slice(0, -1) + ',"entries":{';
  const parts = Object.entries(all).map(([k, v]) => ({ k, s: `${JSON.stringify(k)}:${JSON.stringify(v)}` }));
  let size = head.length + 2 + parts.reduce((sum, p) => sum + p.s.length + 1, 0);
  let from = 0;
  while (from < parts.length && size > SEARCH_CACHE_MAX_BYTES) { size -= parts[from].s.length + 1; delete all[parts[from].k]; from += 1; }
  const text = `${head}${parts.slice(from).map((p) => p.s).join(",")}}}`;
  const put = await get(endpoint(c, path), { method: "PUT", headers: { "content-type": "application/json" }, body: text });
  if (!put.ok) throw new Error(`the Worker refused the search cache: ${put.status}`);
  return { topic, entries: Object.keys(all).length, bytes: text.length };
}

/**
 * Picture memory through the Worker (R2 picture-memory/<topic>.json): read before the pictures stage, written after the film.
 * Writing merges with what is stored now (counts never go down) and adds the critic's and agents' blocking findings,
 * each against the picture that was on the shot.
 * @param {{ site: string, id: string, ticket: string, fetch?: typeof fetch }} c
 * @param {{ topic: string, out?: string, save?: string, run?: string, report?: any, timeline?: any }} o
 */
export async function pictureMemory(c, o) {
  const topic = topicSlug(o.topic);
  if (topic.length < 2) return { topic: "", pictures: 0, skipped: "no topic" };
  const path = `/picture-memory?topic=${encodeURIComponent(topic)}`;
  const get = c.fetch ?? fetch;
  const res = await get(endpoint(c, path));
  const stored = res.ok ? normalizeMemory(await res.json().catch(() => null), topic) : emptyMemory(topic);
  if (!o.save) {
    if (o.out) writeFileSync(o.out, JSON.stringify(stored));
    return { topic, pictures: Object.keys(stored.pictures).length };
  }
  const mine = existsSync(o.save) ? normalizeMemory(JSON.parse(readFileSync(o.save, "utf8")), topic) : emptyMemory(topic);
  let findings = 0;
  /** @type {any} */
  let media = null;
  if (o.run && existsSync(join(o.run, "media-C1.json"))) media = JSON.parse(readFileSync(join(o.run, "media-C1.json"), "utf8"));
  if (o.report && media) {
    const results = [...(o.report?.agents?.results ?? []), { findings: o.report?.critic?.findings ?? [] }];
    for (const f of findingsToPictures(media, results)) { remember(mine, { url: f.url, topic, beat: f.beat, finding: f.finding }); findings += 1; }
  }
  // A burned-in logo the master check found (render/picture-taste.mjs; our own lower-thirds and chapter titles are no longer
  // read as one) is remembered against its file, so the next film on this topic refuses it before a download.
  for (const l of o.report?.taste?.logos ?? []) if (l?.url) { remember(mine, { url: String(l.url), topic, beat: String(l.id ?? ""), finding: `logo: a burned-in mark in the ${l.corner ?? "corner"}` }); findings += 1; }
  // T7 + F3: every fault the film teaches is written, not only two — black stretches and a clip that carried the film,
  // a picture the critic called weak or off-topic, a text card where the plan wanted a picture, and a sound score under 6.
  if (o.timeline?.video) {
    const learned = learnedFaults({ video: o.timeline.video, report: o.report, media });
    rememberFaults(mine, learned);
    findings += learned.pictures.length;
    if (learned.lessons.cards.length) console.log(`picture memory: ${learned.lessons.cards.length} card(s) where a picture was wanted are learned`);
    if (learned.lessons.sound) console.log(`picture memory: the sound scored ${learned.lessons.sound.score}/10; the next film is asked for ${soundTargetFor(mine)?.lufs ?? -14} LUFS`);
  }
  // B3: the film's own measured faults (black, off-topic, repeated, cards, long stills, sound) go into the memory
  // the next film reads, so it avoids them; a faulted picture is also refused before its next download.
  if (o.timeline?.video) {
    const measured = filmFaults(o.timeline.video, { report: o.report });
    for (const f of measured.faults) if (f.url) { remember(mine, { url: f.url, topic, beat: f.shot ?? "", finding: `${f.code}: ${f.detail}` }); findings += 1; }
    mine.filmFaults = rememberFilmFaults(mine.filmFaults, { filmId: String(o.report?.filmId ?? ""), faults: measured.faults });
  }
  const merged = mergeMemory(stored, mine);
  const done = await send(c, path, merged, "PUT");
  return { topic, pictures: Object.keys(merged.pictures).length, findings, bytes: done.bytes ?? 0 };
}

/**
 * The Craft Ledger through the Worker (R2 channel/craft-ledger.json). Without a report: read it to `out` for
 * the next shot plan. With a report: record the finished film's critic measures under this recording's id.
 * Only the critic's verdict and measures travel, never the timeline or licences.
 * @param {{ site: string, id: string, ticket: string, fetch?: typeof fetch }} c
 * With `loop` (out/film.quality-loop.json, engine/src/quality-loop.mjs loopRecord): its scores and fixes travel too,
 * so the next film learns what fixed what.
 * With `signature` (engine/src/sameness.mjs filmSignature): the film's opening, music, title formula, thumbnail and look.
 * @param {{ out?: string, report?: any, genre?: string, loop?: { scores?: any, fixes?: any } | null, signature?: any }} o
 */
export async function ledger(c, o) {
  if (o.report) {
    const critic = o.report?.critic ?? null;
    const loop = o.loop ? { ...(o.loop.scores ? { scores: o.loop.scores } : {}), ...(Array.isArray(o.loop.fixes) ? { fixes: o.loop.fixes } : {}) } : {};
    return send(c, "/ledger", { report: { critic: critic ? { verdict: critic.verdict, measures: critic.measures } : null, durationSeconds: o.report?.durationSeconds ?? null, ...loop, ...(o.signature ? { signature: o.signature } : {}) }, ...(o.genre ? { genre: o.genre } : {}) });
  }
  const get = c.fetch ?? fetch;
  const res = await get(endpoint(c, "/ledger"));
  if (!res.ok) throw new Error(`GET /ledger failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
  const got = /** @type {any} */ (await res.json());
  const text = JSON.stringify({ version: got.version, films: got.films ?? [] }, null, 1);
  if (o.out) writeFileSync(o.out, text + "\n");
  return { films: (got.films ?? []).length };
}

/**
 * The film's edit pack through the Worker ("My films", E1): the runner saves it when the film finishes
 * (--file), and reads it back for a re-make (--out). It is the studio's own data; the ticket is the key.
 * @param {{ site: string, id: string, ticket: string, fetch?: typeof fetch }} c
 * @param {{ file?: string, out?: string }} o
 */
export async function editPack(c, o) {
  if (o.file) {
    const pack = JSON.parse(readFileSync(o.file, "utf8"));
    const done = await send(c, "/edit", pack);
    return { saved: true, shots: Number(done.shots) || 0 };
  }
  const get = c.fetch ?? fetch;
  const res = await get(`${endpoint(c, "/edit")}`);
  if (!res.ok) throw new Error(`GET /edit failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
  const text = await res.text();
  if (o.out) writeFileSync(o.out, text);
  return { shots: (JSON.parse(text)?.shots ?? []).length };
}

/**
 * What the run folder says, as the stages the creator sees.
 * @param {string} dir
 * @returns {Array<{ stage: string, params: Record<string, string | number> }>}
 */
export function summarizeRun(dir) {
  const read = (/** @type {string} */ f) => (existsSync(join(dir, f)) ? JSON.parse(readFileSync(join(dir, f), "utf8")) : null);
  /** @type {Array<{ stage: string, params: Record<string, string | number> }>} */
  const out = [];
  const report = read("voice-report.json");
  if (report) out.push({ stage: "intake", params: { minutes: Math.round((report.durationSeconds / 60) * 10) / 10, lufs: Math.round((report.integratedLufs ?? report.lufs ?? 0) * 10) / 10 } });
  const words = read("words.json");
  // A recitation's failed takes (local/voice-film.mjs --retakes) are cut before this: say how many and how long.
  const retakes = read("retakes.json");
  if (words) out.push({ stage: "words", params: { count: (words.words ?? []).length, ...(retakes ? { retakes: (retakes.cuts ?? []).length, retakeSeconds: Math.round((retakes.removedSeconds ?? 0) * 10) / 10 } : {}) } });
  const u = read("understanding.json");
  // A recitation's scenes are its ayat (quranPlan.scenes); a narration's are its own scenes.
  if (u) out.push({ stage: "understand", params: { scenes: (u.scenes ?? u.quranPlan?.scenes ?? []).length } });
  if (existsSync(join(dir, "master"))) out.push({ stage: "master", params: {} });
  // The picture plan's own record (pictures-plan.json); pictures.json is only the owner's links now.
  const pics = read("pictures-plan.json") ?? read("pictures.json");
  // Narration: media.found shots got a licensed picture or clip. Quran: the media step runs later (quran-media.mjs).
  if (pics && pics.kind !== "quran") out.push({ stage: "pictures", params: { assets: Number(pics.media?.found ?? 0) } });
  // Quran: the adab-guarded media step writes manifest.json (each asset once); before it runs, nothing is reported.
  const manifest = read("manifest.json");
  if (pics?.kind === "quran" && manifest) out.push({ stage: "pictures", params: { assets: (manifest.assets ?? []).length } });
  // The owner's own links (pictures.json from the studio): only shot ids count, never a plan record's keys.
  const links = read("pictures.json");
  const linked = links ? Object.keys(links).filter((k) => /^SC\d{4,5}(-\d{1,2})?$/i.test(k) && typeof links[k]?.url === "string").length : 0;
  if (linked) out.push({ stage: "pictures", params: { ownLinks: linked } });
  return out;
}

/**
 * The words the studio's narrator read, when the voice was made from a script: the captions use them. No script is not
 * an error (an uploaded voice has none).
 * @param {{ site: string, id: string, ticket: string, fetch?: typeof fetch }} c @param {string} file
 */
export async function fetchScript(c, file) {
  try {
    const res = await (c.fetch ?? fetch)(endpoint(c, "/script"), { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) return false;
    writeFileSync(file, await res.text());
    return true;
  } catch { return false; }
}

/**
 * Download the creator's own photos and clips (uploaded to voice/<id>/own/ behind the studio key) into a
 * folder the render's --pictures path reads: own-1.jpg, own-2.mp4 ... The order is the order they were
 * added in (ownFiles in the record), so a second run of the same film fetches the same names. A file that
 * is already here at its right size is not downloaded again.
 * @param {{ site: string, id: string, ticket: string, fetch?: typeof fetch }} c @param {string} dir
 * @returns {Promise<{ files: { file: string, fileName: string, bytes: number }[], bytes: number }>}
 */
export async function fetchOwnMedia(c, dir) {
  const get = c.fetch ?? fetch;
  const res = await get(endpoint(c, "/own"));
  if (!res.ok) throw new Error(`GET /own failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
  const listed = /** @type {any} */ (await res.json());
  mkdirSync(dir, { recursive: true });
  const files = [];
  let bytes = 0;
  for (const f of Array.isArray(listed?.files) ? listed.files : []) {
    const name = `own-${Number(f.index)}.${String(f.ext ?? "jpg")}`;
    const path = join(dir, name);
    const size = Number(f.bytes) || 0;
    if (!(existsSync(path) && statSync(path).size === size)) {
      const one = await get(endpoint(c, `/own/${Number(f.index)}`));
      if (!one.ok || !one.body) throw new Error(`own file ${f.fileName} could not be fetched: ${one.status} ${(await one.text()).slice(0, 200)}`);
      await pipeline(Readable.fromWeb(/** @type {any} */ (one.body)), createWriteStream(path));
    }
    files.push({ file: name, fileName: String(f.fileName ?? name), bytes: size });
    bytes += size;
  }
  return { files, bytes };
}

/**
 * Upload the finished film in pieces, then say it is done.
 * @param {{ site: string, id: string, ticket: string, fetch?: typeof fetch }} c @param {string} file @param {{ seconds: number | null, review: boolean, report?: any, draft?: boolean, codes?: string[], blocks?: { code: string, en: string, bn: string }[] }} o
 */
export async function deliver(c, file, o) {
  const bytes = statSync(file).size;
  await send(c, "/progress", { stage: "deliver" });
  // A draft is uploaded like a film, but the record says so and carries the reasons: released and draft are
  // two different states, and a draft is never shown as a film that passed (render/autofix.mjs).
  const draft = o.draft === true;
  const opened = await send(c, "/film", { bytes, ...(draft ? { draft: true, blocks: (o.blocks ?? []).slice(0, 3), ...(o.codes?.length ? { codes: o.codes.slice(0, 40) } : {}) } : {}) });
  const parts = await uploadParts(c, file, opened, "/film/parts");
  await send(c, "/film/complete", { parts, seconds: o.seconds });
  // The caption track the render wrote beside the film (base.srt, base.vtt): the film's page offers both for
  // the YouTube upload. A documentary carries no burned-in captions, so this file is the only caption source.
  for (const ext of ["srt", "vtt"]) {
    const captions = file.replace(/\.mp4$/i, `.${ext}`);
    if (existsSync(captions)) await putText(c, `/captions/${ext}`, readFileSync(captions, "utf8"));
  }
  const minutes = o.seconds ? Math.max(1, Math.round(o.seconds / 60)) : 0;
  // W11: a layer that failed quietly (music, sound effects, sound check, picture clips) is named, never plain "done".
  const lost = degradedWords(o.fullReport ?? o.report);
  await send(c, "/progress", { stage: "done", params: { minutes, ...(o.review ? { review: 1 } : {}), ...(draft ? { draft: 1 } : {}), ...(lost.en && !o.review ? { degradedEn: lost.en, degradedBn: lost.bn } : {}) }, ...(o.report ? { report: o.report } : {}) });
}

/**
 * Everything a voiceover film comes with beside the MP4 (render/voice-delivery.mjs): the files are sent by name,
 * what is missing is written into out/delivery.json and sent last. Never throws for a file the studio refused.
 * @param {{ site: string, id: string, ticket: string, fetch?: typeof fetch }} c @param {{ out: string, run: string, shorts?: string, log?: (l: string) => void, sleep?: (ms: number) => Promise<void>, thumbnails?: any }} o
 */
export async function deliverExtras(c, o) {
  const first = gatherDelivery(o);
  const sent = await sendExtras(c, first.files, o);
  // A file the studio did not take is not "delivered": the checklist is measured again without it.
  const kept = sent.failed.length ? gatherDelivery({ ...o, exclude: sent.failed.map((f) => f.name) }) : first;
  const thumbs = existsSync(join(o.out, "thumbnails.json")) ? JSON.parse(readFileSync(join(o.out, "thumbnails.json"), "utf8")).thumbnails : undefined;
  const record = writeDelivery({ out: o.out, run: o.run, facts: kept.facts, thumbnails: thumbs, shorts: kept.shorts, shortDetails: kept.shortDetails, log: o.log });
  const last = await sendExtras(c, { "delivery.json": join(o.out, "delivery.json") }, o);
  return { record, sent: [...sent.sent, ...last.sent], failed: [...sent.failed, ...last.failed] };
}

/**
 * The thumbnails alone, sent before the film itself so the page never shows a film without one. The delivery checklist
 * is not sent here: its arrival is what tells the page that nothing more is coming.
 * @param {{ site: string, id: string, ticket: string, fetch?: typeof fetch }} c @param {{ out: string, log?: (l: string) => void, sleep?: any }} o
 */
export async function sendThumbs(c, o) {
  const names = ["thumb-A.jpg", "thumb-B.jpg", "thumb-C.jpg", "thumb-chosen.jpg", "thumbnails.json"].filter((n) => existsSync(join(o.out, n)));
  return sendExtras(c, Object.fromEntries(names.map((n) => [n, join(o.out, n)])), o);
}

/**
 * Send a small text file (a caption track) to the film's own record.
 * @param {{ site: string, id: string, ticket: string, fetch?: typeof fetch }} c @param {string} path @param {string} text
 */
async function putText(c, path, text) {
  const get = c.fetch ?? fetch;
  const res = await get(endpoint(c, path), { method: "PUT", headers: { "content-type": "text/plain; charset=utf-8" }, body: text }).catch(() => null);
  if (!res?.ok) throw new Error(`The ${path} file could not be saved (${res?.status ?? "no answer"}).`);
}

/**
 * Send a file in the pieces an opened upload asked for; returns the parts for "complete".
 * @param {{ site: string, id: string, ticket: string, fetch?: typeof fetch }} c @param {string} file @param {{ partSize?: number, parts: number }} opened @param {string} path
 */
async function uploadParts(c, file, opened, path) {
  const bytes = statSync(file).size;
  const size = Number(opened.partSize) || PART_SIZE;
  const fh = await open(file, "r");
  const parts = [];
  try {
    for (let n = 1; n <= opened.parts; n += 1) {
      const length = Math.min(size, bytes - (n - 1) * size);
      const buf = Buffer.alloc(length);
      await fh.read(buf, 0, length, (n - 1) * size);
      const get = c.fetch ?? fetch;
      let done = null;
      for (let attempt = 1; attempt <= 4 && !done; attempt += 1) {
        const res = await get(endpoint(c, `${path}/${n}`), { method: "PUT", body: buf }).catch(() => null);
        if (res?.ok) done = await res.json();
        else await new Promise((r) => setTimeout(r, 3000 * attempt));
      }
      if (!done) throw new Error(`piece ${n} of ${file} could not be sent`);
      parts.push({ partNumber: done.partNumber, etag: done.etag });
    }
  } finally { await fh.close(); }
  return parts;
}

/**
 * The daily film's narration goes up as the recording; "complete" starts voice-film.yml for it (the Worker).
 * @param {{ site: string, id: string, ticket: string, fetch?: typeof fetch }} c @param {string} file @param {string} [script] what the narrator read
 */
export async function sendVoice(c, file, script = "") {
  const parts = await uploadParts(c, file, await send(c, "/voice", { bytes: statSync(file).size, ...(script ? { script } : {}) }), "/parts");
  return send(c, "/complete", { parts });
}

/**
 * The free brain through the Worker (POST /api/voice/:id/brain), as a model for local/voice-film.mjs and
 * render/asset-rank/rerank.mjs. The Worker's /brain route now runs every call through the free brain pool
 * (worker/brain-pool.mjs): Groq, the Gemini pool, Workers AI, Cerebras, Mistral, OpenRouter :free and
 * SambaNova, each only when its key/env exists; GitHub Models was retired 30 Jul 2026 and is not used.
 * A prompt too big for the provider that serves the call comes back with tooLarge (the caller splits its
 * batch); every call's prompt tokens are logged. Text only and no web search, said in its capabilities, so
 * every stage takes its own path (canSee/canSearch).
 *
 * The pacing is here, on the runner, because the Worker cannot keep it across requests: each Worker request
 * forgets the last one, so a minute's budget and a retry's history live with the runner. A busy minute is
 * waited out for the time the provider names (Retry-After, else x-ratelimit-reset-*), up to three times on
 * the same model; after that the next model in GROQ_MODELS takes the call. A token bucket keeps each Groq
 * model under 8,000 prompt tokens a minute, so a 40-minute film's bursts never trip the limit. A used-up day
 * throws with daily and the reset time, and the run stops with a message instead of a half-planned film.
 * Because the Worker's route now fails over across providers inside one request, the runner's 429 answer may
 * already be the result of the pool trying several providers; the runner still paces Groq's per-minute limit.
 * @param {{ site: string, id: string, ticket: string, fetch?: typeof fetch }} c
 * @param {{ sleep?: (ms: number) => Promise<void>, waitMs?: number, log?: (line: string) => void, now?: () => number, bucket?: ReturnType<typeof tokenBucket>, models?: string[], retries?: number }} [o]
 */
export function workerBrain(c, o = {}) {
  const sleep = o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const now = o.now ?? (() => Date.now());
  const models = o.models?.length ? o.models : [...GROQ_MODELS];
  const retries = Math.max(1, o.retries ?? GROQ_RETRIES_PER_MODEL);
  /** The wait when Groq's answer names none (a test passes 0 to keep its clock fake). */
  const waitWhenUnnamed = o.waitMs === undefined ? GROQ_RETRY_WAIT_MS : Number(o.waitMs);
  const bucket = o.bucket ?? tokenBucket({ now });
  /** Models whose day the runner saw used up: never asked again in this run. */
  const spent = new Set();
  const calls = /** @type {{ stage: string, model: string, seconds: number, tokens?: number }[]} */ ([]);
  return {
    name: "zupona-free-brain (Groq, through the Worker)",
    capabilities: { vision: false, webSearch: false },
    calls,
    /** @param {any} req */
    async call(req) {
      const body = { req: { stage: req.stage, system: req.system, messages: req.messages, maxTokens: req.maxTokens } };
      const tokens = promptTokensOf(req);
      let last = "", status = 0, daily = false, resetMs = 0;
      // One call never waits longer than this in all (pacing, busy waits and retries together).
      const began = now();
      const cap = o.waitCapMs ?? 15 * 60_000;
      for (const model of models) {
        if (spent.has(model)) continue;
        if (now() - began >= cap) break;
        // The minute's tokens first: wait until this prompt fits, so a burst never crosses 8,000 in a minute.
        const waitForMinute = bucket.waitMs(model, tokens);
        if (waitForMinute > 0) {
          o.log?.(`free brain pacing: ${model} waits ${waitText(waitForMinute)} for its minute`);
          await sleep(waitForMinute + 250);
        }
        for (let attempt = 1; attempt <= retries; attempt += 1) {
          if (now() - began >= cap) break;
          const t0 = Date.now();
          try {
            const r = await send(c, "/brain", { ...body, model });
            // The minute is charged for the prompt and the reply both.
            bucket.spend(model, (Number(r.tokens) || tokens) + (Number(r.usage?.output_tokens) || 0));
            calls.push({ stage: String(req.stage ?? ""), model: String(r.model ?? model), seconds: Math.round((Date.now() - t0) / 1000), tokens: Number(r.tokens) || 0 });
            o.log?.(`free brain ${req.stage}: ${r.tokens ?? "?"} prompt tokens, ${r.model}`);
            return { text: String(r.text ?? ""), stopReason: r.stopReason ?? "end_turn", model: r.model, usage: r.usage ?? { input_tokens: 0, output_tokens: 0 } };
          } catch (e) {
            const err = /** @type {any} */ (e);
            last = e instanceof Error ? e.message : String(e);
            status = Number(err?.status) || 0;
            if (/ 413 /.test(last)) throw Object.assign(new Error(`The prompt is too big for the free brain: ${last.slice(0, 300)}`), { status: 413, tooLarge: true });
            if (err?.daily || (/day used up|per day|PerDay|RESOURCE_EXHAUSTED|daily/i.test(last) && !/busy/i.test(last))) {
              spent.add(model);
              daily = true;
              resetMs = Number(err?.resetMs) || Number(err?.retryAfterMs) || 0;
              o.log?.(`free brain: ${model}'s free day is used up${models.some((m) => !spent.has(m)) ? "; the next model takes the call" : ""}`);
              break;
            }
            if (status !== 429) throw Object.assign(new Error(last.slice(0, 300)), { status: 400 });
            const wait = Number(err?.retryAfterMs) || waitWhenUnnamed;
            if (attempt < retries) {
              o.log?.(`free brain busy (${req.stage}) on ${model}; waiting ${waitText(wait) || "a minute"}`);
              await sleep(Math.min(wait, 65_000) + 500);
            }
          }
        }
      }
      if (daily) throw Object.assign(new Error(`The free brains' daily limit is used up: ${last.slice(0, 300)}`), { status: 429, daily: true, resetMs, wait: waitText(resetMs) });
      throw Object.assign(new Error(`The free brain stayed busy: ${last.slice(0, 300)}`), { status: 503 });
    },
  };
}

/** Give broken delivery tracks priority in the studio's three visible reasons.
 * A missing or unreadable sidecar must not prevent private draft delivery.
 * @param {unknown} path @param {any} report
 */
export function draftReasons(path, report) {
  const reasons = new Map();
  if (typeof path === "string" && path.endsWith(".report.json")) {
    try {
      const gate = JSON.parse(readFileSync(path.replace(/\.report\.json$/, ".master-gate.json"), "utf8"));
      if (gate.status === "draft" && Array.isArray(gate.findings)) {
        for (const f of gate.findings) {
          if (f?.severity === "block" && f.message?.en && f.message?.bn)
            reasons.set(f.code, { code: f.code, en: f.message.en, bn: f.message.bn });
        }
      }
    } catch { /* Older runs may only have critic findings. */ }
  }
  for (const f of report?.critic?.findings ?? []) {
    if (f.severity === "block" && !reasons.has(f.code))
      reasons.set(f.code, { code: String(f.code), en: String(f.en ?? f.code), bn: String(f.bn ?? f.code) });
  }
  return { blocks: [...reasons.values()].slice(0, 3), codes: [...reasons.keys()] };
}

/** What a self-test that the studio took sends to its own record (nothing that teaches or counts). */
export const STUDIO_TEST_SENDS = new Set(["progress", "thumbs", "deliver", "extras", "editpack"]);

async function main() {
  const a = parseArgs(process.argv.slice(2));
  // The workflow's self-test (voice-film.yml, selftest: yes) has no studio recording: nothing is sent.
  // The self-test still prints this film's signature (nothing sent, nothing compared), so a test run shows it.
  if (process.env.VOICE_SELFTEST === "1" && a._ === "ledger" && typeof a.report === "string") {
    try { console.log(`sameness (self-test, not compared): ${JSON.stringify(signatureOf(a))}`); } catch (e) { console.log(`sameness: not measured (${e instanceof Error ? e.message.slice(0, 120) : e})`); }
  }
  // 28 Dec: a self-test that the studio took (voice-film.yml's finish job, POST /api/voice/selftest) is delivered to
  // "My films" marked TEST: the film and what it comes with go up; the ledger and memories stay as a self-test's.
  const studioTest = process.env.STUDIO_TEST === "1" && STUDIO_TEST_SENDS.has(String(a._));
  if (process.env.VOICE_SELFTEST === "1" && !studioTest) { console.log(`self-test, not sent to the studio: ${a._}${a.stage ? ` ${a.stage}` : ""}${a.error ? `: ${a.error}` : ""}`); return; }
  const c = studioTest
    ? { site: String(process.env.SITE ?? ""), id: String(process.env.STUDIO_TEST_ID ?? ""), ticket: String(process.env.STUDIO_TEST_TICKET ?? "") }
    : { site: String(process.env.SITE ?? ""), id: String(process.env.VOICE_ID ?? ""), ticket: String(process.env.VOICE_TICKET ?? "") };
  if (!/^https?:\/\/[\w.-]+(:\d+)?$/.test(c.site) || !/^[0-9a-f-]{36}$/.test(c.id) || !c.ticket) throw new Error("Set SITE, VOICE_ID and VOICE_TICKET.");
  const runUrl = process.env.RUN_URL || undefined;
  if (a._ === "fetch") {
    // Four tries with a limit on the wait for the answer, so a dropped connection does not stop the film.
    let res, why = "";
    for (let t = 1; t <= 4; t += 1) {
      try {
        res = await fetch(endpoint(c, "/audio"), { signal: AbortSignal.timeout(600_000) });
        if (res.ok && res.body) break;
        why = `${res.status} ${await res.text()}`;
        if (res.status < 500) break;
      } catch (e) { why = e instanceof Error ? e.message : String(e); res = undefined; }
      await new Promise((r) => setTimeout(r, 3000 * t));
    }
    if (!res || !res.ok || !res.body) throw new Error(`The recording could not be fetched: ${why}`);
    await pipeline(Readable.fromWeb(/** @type {any} */ (res.body)), createWriteStream(String(a.out)));
    console.log(`fetched ${statSync(String(a.out)).size} bytes`);
    if (typeof a.script === "string") console.log((await fetchScript(c, a.script)) ? "the narrator's script came with the recording" : "no script with this recording");
  } else if (a._ === "own") {
    const got = await fetchOwnMedia(c, String(a.out));
    console.log(got.files.length ? `own media: ${got.files.length} file(s), ${got.bytes} bytes (${got.files.map((f) => f.file).join(", ")})` : "own media: the creator added none");
  } else if (a._ === "beat") {
    // W15 watchdog: a sign of life every 5 minutes until the step ends (the workflow kills this on exit). Never fails a film.
    const every = Number(process.env.ZUPONA_BEAT_MS) || 300_000;
    for (;;) {
      await send({ ...c, timeoutMs: 20_000 }, "/progress", { stage: "beat", runUrl }).catch(() => {});
      await new Promise((r) => setTimeout(r, every));
    }
  } else if (a._ === "progress") {
    await send(c, "/progress", { stage: a.stage, params: typeof a.params === "string" ? JSON.parse(a.params) : {}, ...(typeof a.error === "string" ? { error: a.error } : {}), runUrl });
  } else if (a._ === "summary") {
    const only = typeof a.stages === "string" ? a.stages.split(",") : null;
    for (const s of summarizeRun(String(a.run))) if (!only || only.includes(s.stage)) await send(c, "/progress", s);
  } else if (a._ === "memory") {
    // node render/voice-runner.mjs memory --topic "<film topic>" --out run/picture-memory.json   (read, before the pictures)
    // node render/voice-runner.mjs memory --topic "<film topic>" --save run/picture-memory.json --run run --report out/film.report.json
    const report = typeof a.report === "string" && existsSync(a.report) ? JSON.parse(readFileSync(a.report, "utf8")) : null;
    const timelineFile = typeof a.report === "string" ? a.report.replace(/\.report\.json$/, ".timeline.json") : "";
    const done = await pictureMemory(c, { timeline: timelineFile && existsSync(timelineFile) ? JSON.parse(readFileSync(timelineFile, "utf8")) : null, topic: String(a.topic ?? ""), ...(typeof a.out === "string" ? { out: a.out } : {}), ...(typeof a.save === "string" ? { save: a.save } : {}), run: typeof a.run === "string" ? a.run : undefined, report });
    console.log(done.skipped ? `picture memory: ${done.skipped}` : `picture memory: ${done.pictures} picture(s) for "${done.topic}"${a.save ? `, ${done.findings} critic/agent finding(s) added` : " read"}`);
  } else if (a._ === "searchcache") {
    // node render/voice-runner.mjs searchcache --topic "<film topic>" --file run/search-cache.json [--save]   (W20c; never stops the film)
    const done = await searchCache(c, { topic: String(a.topic ?? ""), file: String(a.file ?? "run/search-cache.json"), save: a.save === true || a.save === "true" });
    console.log(done.skipped ? `search cache: ${done.skipped}` : `search cache: ${done.entries} search(es) for "${done.topic}"${a.save ? ` saved (${done.bytes} bytes)` : ` ready (${done.fromR2} from earlier films)`}`);
  } else if (a._ === "ledger") {
    // node render/voice-runner.mjs ledger --out run/craft-ledger.json            (read, before the shot plan)
    // node render/voice-runner.mjs ledger --report out/film.report.json --run run [--loop out/film.quality-loop.json]   (record, after the gate)
    if (typeof a.report === "string") {
      const report = JSON.parse(readFileSync(a.report, "utf8"));
      const targets = typeof a.run === "string" && existsSync(join(a.run, "craft-targets.json")) ? JSON.parse(readFileSync(join(a.run, "craft-targets.json"), "utf8")) : null;
      const loopFile = typeof a.loop === "string" && existsSync(a.loop) ? JSON.parse(readFileSync(a.loop, "utf8")) : null;
      // Different every time: this film's signature against the last ten films in the ledger (never stops the film).
      let signature = null;
      try {
        signature = signatureOf(a);
        const before = /** @type {any} */ (await (await (c.fetch ?? fetch)(endpoint(c, "/ledger"))).json().catch(() => ({})));
        const same = samenessCheck(signature, before?.films ?? []);
        console.log(`sameness: ${JSON.stringify(signature)}; against ${same.compared} recent film(s): ${same.closest ? `closest ${same.closest.filmId} shares ${same.closest.shared.length} of 5 (${same.closest.shared.join(", ") || "none"})` : "none to compare"}${same.repeat ? " -- a TEMPLATE REPEAT (YouTube pays nothing for mass-produced sameness)" : ""}`);
        if (same.repeat) console.log(`::warning::This film repeats ${same.closest?.shared.join(", ")} of film ${same.closest?.filmId}: vary them in the next film.`);
      } catch (e) { console.log(`sameness: not measured (${e instanceof Error ? e.message.slice(0, 120) : e})`); }
      const done = await ledger(c, { report, genre: targets?.genre ?? report?.critic?.craft?.genre, loop: loopFile?.record ?? null, signature });
      if (done.note) { const m = msg(done.note.code, done.note.params ?? {}); console.log(`${m.en}\n${m.bn}`); }
    } else {
      const done = await ledger(c, { out: String(a.out) });
      console.log(`craft ledger: ${done.films} film(s) read`);
    }
  } else if (a._ === "voice") {
    // node render/voice-runner.mjs voice --file narration.mp3   (the daily film's narration; the Worker starts the film)
    // --script run/script.json: the chapters the narrator read, as plain text.
    const said = typeof a.script === "string" ? (JSON.parse(readFileSync(a.script, "utf8")).chapters ?? []).map((/** @type {any} */ ch) => ch.text).join("\n\n") : "";
    const r = await sendVoice(c, String(a.file), said);
    console.log(`voice sent; the voiceover film is ${r.status ?? "started"}${r.run?.actionsUrl ? ` (${r.run.actionsUrl})` : ""}`);
  } else if (a._ === "editpack") {
    // node render/voice-runner.mjs editpack --file run/edit-pack.json   (the film is delivered; save its shots)
    // node render/voice-runner.mjs editpack --out pack.json            (a swap re-make reads them back)
    if (typeof a.file === "string") {
      const done = await editPack(c, { file: a.file });
      console.log(`edit pack saved: ${done.shots} shots`);
    } else {
      const done = await editPack(c, { out: String(a.out ?? "pack.json") });
      console.log(`edit pack read: ${done.shots} shots`);
    }
  } else if (a._ === "thumbs") {
    const r = await sendThumbs(c, { out: String(a.out ?? "out"), log: (l) => console.log(l) });
    console.log(`thumbnails sent before the film: ${r.sent.filter((n) => /^thumb-[ABC]/.test(n)).length} of 3`);
  } else if (a._ === "extras") {
    // node render/voice-runner.mjs extras --out out --run run --shorts shorts   (after the shorts: thumbnails, kit, .srt, Shorts, checklist)
    const done = await deliverExtras(c, { out: String(a.out ?? "out"), run: String(a.run ?? "run"), shorts: String(a.shorts ?? "shorts"), log: (l) => console.log(l) });
    console.log(done.record.ok ? "extras: complete" : `extras: ${done.record.line}`);
  } else if (a._ === "deliver") {
    const report = typeof a.report === "string" && existsSync(a.report) ? JSON.parse(readFileSync(a.report, "utf8")) : null;
    // Quran: the located ayat, so the studio can ask the reviewer for one tap at each ayah end.
    const located = typeof a.run === "string" && existsSync(join(a.run, "quran-location.json")) ? JSON.parse(readFileSync(join(a.run, "quran-location.json"), "utf8")) : null;
    const ayat = located?.ayat?.map((/** @type {any} */ x) => ({ ref: `${x.surah}:${x.ayah}`, start: x.start, end: x.end, sure: Boolean(x.sure) }));
    if (ayat && !report) {
      await deliver(c, String(a.file), { seconds: Number(a.seconds) || null, review: a.review === true, report: { ayat, timing: located.timing ?? null } });
      console.log("delivered");
      return;
    }
    const small = report ? { durationSeconds: report.durationSeconds ?? null, width: report.width ?? null, height: report.height ?? null, stats: report.stats ?? null, warnings: (report.warnings ?? []).slice(0, 20) } : undefined;
    const reasons = a.draft === true ? draftReasons(a.report, report) : {};
    await deliver(c, String(a.file), { seconds: report?.durationSeconds ?? (Number(a.seconds) || null), review: a.review === true, report: small, fullReport: report, ...(a.draft === true ? { draft: true, ...reasons } : {}) });
    console.log("delivered");
  } else throw new Error("Use fetch, progress, beat, summary, ledger, editpack, thumbs, extras or deliver.");
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });

/**
 * This film's signature (engine/src/sameness.mjs) from out/film.report.json, the timeline beside it and the upload kit
 * (the finished kit in the report's folder, else run/upload-kit.json).
 * @param {any} a parsed arguments: report, run
 */
function signatureOf(a) {
  const dir = dirname(String(a.report));
  const report = JSON.parse(readFileSync(String(a.report), "utf8"));
  const tl = readdirSync(dir).find((f) => f.endsWith(".timeline.json"));
  const kitFile = [join(dir, "upload-kit.json"), typeof a.run === "string" ? join(a.run, "upload-kit.json") : ""].find((f) => f && existsSync(f));
  return filmSignature({ timeline: tl ? JSON.parse(readFileSync(join(dir, tl), "utf8")) : null, report, kit: kitFile ? JSON.parse(readFileSync(kitFile, "utf8")) : null });
}
