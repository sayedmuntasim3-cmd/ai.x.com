/**
 * Our own eyes, served once a job (docs/CAPACITY.md, milestone 2): a small open vision model (Qwen3-VL-2B, Apache-2.0)
 * behind a llama.cpp server on the runner's CPU, started by scripts/own-models.sh, which exports ZUPONA_OWN_VISION_URL.
 * No key and no daily quota; every film has its own, so films running at once do not starve each other.
 *
 * Same two questions and same answer shape as the SmolVLM eyes (local-eyes.py), so eyes.mjs `decide` is unchanged:
 *   yn    does it show the subject? Read from the model's own probability of "Yes" (one token), not from a sentence.
 *   kind  the main thing shown, in a few words. Asked once a picture.
 * `ownLook` answers the other stages' questions (the critic, the self-check, the drawings) for the eyes pool.
 * Every answer is kept in ZUPONA_EYES_CACHE (one JSON line each), so the next film that meets the same picture reuses it.
 */
import { createHash } from "node:crypto";
import { appendFile, mkdir, readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { dirname } from "node:path";

/** Names the model in the cache and the verdict file: change it with the model in scripts/own-models.sh. */
export const OWN_EYES = "Qwen3-VL-2B-Instruct-Q4_K_M";
/** "Yes" from this probability on. Measured on the 50 labelled pairs of docs/research/data/eyes-pairs.json (own-eyes-bench). */
export const OWN_YES = 0.3;
export const KIND_QUESTION = "Name the main thing shown in this picture, in at most four words.";
/** @param {string} subject */
export const matchQuestion = (subject) => `Does this image show: ${String(subject ?? "").replace(/\s+/g, " ").trim().slice(0, 240)}? Answer with one word, Yes or No.`;

const UA = "Mozilla/5.0 (compatible; documentary-picture-check/1.0)";
const key = (/** @type {string[]} */ ...parts) => createHash("sha1").update(parts.join("\n")).digest("hex");

/** The server's address when this job has one, without a trailing slash. @param {Record<string, string | undefined>} [env] */
export const ownVisionUrl = (env = process.env) => String(env.ZUPONA_OWN_VISION_URL ?? "").trim().replace(/\/+$/, "");

/** P(yes) / (P(yes) + P(no)) from the first token's candidates; null when the model said neither. @param {any} reply */
export function yesShare(reply) {
  const top = reply?.choices?.[0]?.logprobs?.content?.[0]?.top_logprobs;
  if (!Array.isArray(top)) return null;
  const sum = (/** @type {string} */ w) => top.reduce((/** @type {number} */ n, /** @type {any} */ t) => n + (String(t?.token ?? "").trim().toLowerCase() === w ? Math.exp(Number(t.logprob)) : 0), 0);
  const y = sum("yes"), n = sum("no");
  return y + n > 0 ? y / (y + n) : null;
}

/** The picture as a small JPEG data URL (webp, gif and huge files too: the server reads JPEG and PNG only). @param {string} url @param {{ fetch?: typeof fetch, size?: number }} [o] */
export async function smallPicture(url, o = {}) {
  let bytes;
  if (/^https?:/i.test(url)) {
    const res = await (o.fetch ?? fetch)(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(40_000) });
    if (!res.ok) throw new Error(`picture ${res.status}`);
    bytes = Buffer.from(await res.arrayBuffer());
  } else if (url.startsWith("data:")) bytes = Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
  else bytes = await readFile(url);
  const size = o.size ?? 448;
  const jpg = await new Promise((resolve, reject) => {
    const p = spawn("ffmpeg", ["-v", "error", "-i", "pipe:0", "-vf", `scale='min(${size},iw)':'min(${size},ih)':force_original_aspect_ratio=decrease`, "-frames:v", "1", "-q:v", "4", "-f", "mjpeg", "pipe:1"]);
    /** @type {Buffer[]} */ const out = [];
    p.stdout.on("data", (d) => out.push(d));
    p.on("error", reject);
    p.on("close", (code) => (code === 0 && out.length ? resolve(Buffer.concat(out)) : reject(new Error(`ffmpeg could not read the picture (${code})`))));
    p.stdin.on("error", () => {});
    p.stdin.end(bytes);
  });
  return `data:image/jpeg;base64,${jpg.toString("base64")}`;
}

/** The picture goes first, so the server keeps it and a second question on it costs a tenth of the first. */
async function askOwn(base, question, image, extra, fetcher, ms) {
  const res = await fetcher(`${base}/chat/completions`, {
    method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(ms),
    body: JSON.stringify({ messages: [{ role: "user", content: [{ type: "image_url", image_url: { url: image } }, { type: "text", text: question }] }], temperature: 0, cache_prompt: true, ...extra }),
  });
  if (!res.ok) throw Object.assign(new Error(`own eyes ${res.status} ${(await res.text().catch(() => "")).slice(0, 160)}`), { status: res.status });
  return res.json();
}

/** From this probability on, a stage's own sentence question counts as a yes; under OWN_DOUBT it is a no; between them, a doubt. */
export const OWN_FITS = 0.5;
export const OWN_DOUBT = 0.2;

/**
 * A question a stage wrote for a large model, turned into the one this small model answers well. Asked for JSON with reasons,
 * it said "fits" to 24 of 25 wrong pictures; asked the same thing for one word and read by its probability, to 4 of 25
 * (local/own-eyes-bench.mjs). So the format line is taken off here and the answer is written back in the stage's format.
 * @param {string} question
 * @returns {{ ask: string, as: "fits" | "partly" | "yes" } | null} null: not a yes/no question about one picture
 */
export function plainQuestion(question) {
  const q = String(question ?? "").trim();
  const cut = (/** @type {RegExp} */ r) => `${q.replace(r, "").trim()}\nAnswer with one word, Yes or No.`;
  if (/\{"fits":\s*true or false/.test(q)) return { ask: cut(/Answer only JSON:[\s\S]*$/), as: "fits" };
  if (/\{"fits":\s*"yes"\|"partly"\|"no"/.test(q)) return { ask: cut(/Reply with JSON only:[\s\S]*$/), as: "partly" };
  const yes = /(?:Answer|Reply|Start)[^.]*\bYes or No\b[^.]*\.?/i;
  if (yes.test(q) && !/json/i.test(q)) return { ask: cut(yes), as: "yes" };
  return null;
}

/**
 * One stage's question about one picture, answered in the format the stage reads. A question this model cannot answer
 * reliably (scores for many pictures, JSON it was never measured on) is refused, so the pool asks the next eyes.
 * @param {string} question @param {string} url
 * @param {{ env?: Record<string, string | undefined>, url?: string, fetch?: typeof fetch, picture?: (url: string) => Promise<string> }} [o]
 */
export async function ownLook(question, url, o = {}) {
  const base = o.url ?? ownVisionUrl(o.env), fetcher = o.fetch ?? fetch;
  const plain = plainQuestion(question);
  if (!plain && /json/i.test(question)) throw Object.assign(new Error("not a question our own eyes answer reliably"), { status: 501, single: true });
  const image = await (o.picture ?? smallPicture)(url);
  const text = async (/** @type {string} */ q, /** @type {number} */ n) => String((await askOwn(base, q, image, { max_tokens: n }, fetcher, 120_000))?.choices?.[0]?.message?.content ?? "").replace(/\s+/g, " ").trim();
  if (!plain) return text(question, 120);
  const p = yesShare(await askOwn(base, plain.ask, image, { max_tokens: 1, logprobs: true, top_logprobs: 12 }, fetcher, 120_000));
  if (p === null) throw Object.assign(new Error("our own eyes gave no yes or no"), { status: 502 });
  const saw = (await text(KIND_QUESTION, 12)).replace(/["\\]/g, "").replace(/\.$/, "");
  if (plain.as === "fits") return JSON.stringify({ fits: p >= OWN_FITS, sees: saw, why: `own eyes, ${Math.round(p * 100)}% sure of yes` });
  if (plain.as === "partly") return JSON.stringify({ fits: p >= OWN_FITS ? "yes" : p >= OWN_DOUBT ? "partly" : "no", saw });
  return `${p >= OWN_FITS ? "Yes" : "No"}, ${saw}`;
}

/** @param {string} file @returns {Promise<Map<string, any>>} */
async function readCache(file) {
  const m = new Map();
  if (!file) return m;
  const text = await readFile(file, "utf8").catch(() => "");
  for (const line of text.split("\n")) { if (!line) continue; try { const r = JSON.parse(line); m.set(r.k, r.v); } catch { /* a half-written last line */ } }
  return m;
}

/**
 * @param {{ id: string, url: string, subject: string }[]} items
 * @param {{ url?: string, env?: Record<string, string | undefined>, fetch?: typeof fetch, picture?: (url: string) => Promise<string>, timeoutSeconds?: number, cache?: string, ahead?: number, now?: () => number, stats?: any }} [o]
 * @returns {Promise<Map<string, { yn: string, kind: string, ok: boolean, p?: number }>>} a picture that was not reached is absent
 */
export async function runOwnEyes(items, o = {}) {
  const env = o.env ?? process.env, base = (o.url ?? ownVisionUrl(env)).replace(/\/+$/, "");
  if (!base) throw new Error("our own eyes have no server in this job");
  const now = o.now ?? Date.now, fetcher = o.fetch ?? fetch;
  const ends = o.timeoutSeconds ? now() + (o.timeoutSeconds - 15) * 1000 : Infinity;
  const file = o.cache ?? String(env.ZUPONA_EYES_CACHE ?? "");
  const known = await readCache(file);
  if (file) await mkdir(dirname(file), { recursive: true });
  const stats = Object.assign(o.stats ?? {}, { asked: 0, reused: 0, unreadable: 0 });
  /** @type {Map<string, { yn: string, kind: string, ok: boolean, p?: number }>} */
  const out = new Map();
  const answer = (/** @type {string} */ id, /** @type {number} */ p, /** @type {string} */ kind) => out.set(id, { yn: p >= OWN_YES ? "Yes." : "No.", kind, ok: true, p });
  const keep = async (/** @type {string} */ k, /** @type {any} */ v) => { known.set(k, v); if (file) await appendFile(file, JSON.stringify({ k, v }) + "\n").catch(() => {}); };

  // The same picture for several shots is looked at in a row, so it is sent and read once.
  /** @type {Map<string, typeof items>} */
  const byUrl = new Map();
  for (const it of items) byUrl.set(it.url, [...(byUrl.get(it.url) ?? []), it]);
  const queue = [];
  for (const [url, list] of byUrl) {
    const kind = known.get(key(OWN_EYES, "kind", url));
    const left = list.filter((it) => {
      const p = known.get(key(OWN_EYES, "yes", url, it.subject));
      if (typeof p !== "number" || typeof kind !== "string") return true;
      answer(it.id, p, kind); stats.reused += 1;
      return false;
    });
    if (left.length) queue.push({ url, list: left, kind });
  }

  // Downloads run a few ahead of the model; the model itself takes one picture at a time (all its threads on it).
  const picture = o.picture ?? ((/** @type {string} */ u) => smallPicture(u, { fetch: fetcher }));
  const ahead = Math.max(1, o.ahead ?? 6);
  /** @type {(Promise<string | null> | undefined)[]} */
  const loading = [];
  const load = (/** @type {number} */ i) => { if (i < queue.length) loading[i] ??= picture(queue[i].url).catch(() => null); };
  let failedInARow = 0;
  for (let i = 0; i < queue.length; i += 1) {
    if (now() > ends) break;
    for (let k = i; k < i + ahead; k += 1) load(k);
    const q = queue[i], image = await loading[i];
    loading[i] = undefined;
    if (!image) { stats.unreadable += 1; for (const it of q.list) out.set(it.id, { yn: "", kind: "", ok: false }); continue; }
    try {
      /** @type {[any, number][]} */ const said = [];
      for (const it of q.list) {
        const p = yesShare(await askOwn(base, matchQuestion(it.subject), image, { max_tokens: 1, logprobs: true, top_logprobs: 12 }, fetcher, 120_000));
        if (p === null) { out.set(it.id, { yn: "", kind: "", ok: false }); continue; }
        await keep(key(OWN_EYES, "yes", q.url, it.subject), Math.round(p * 1000) / 1000);
        said.push([it, p]);
      }
      let kind = q.kind;
      if (typeof kind !== "string") {
        const r = await askOwn(base, KIND_QUESTION, image, { max_tokens: 12 }, fetcher, 120_000);
        kind = String(r?.choices?.[0]?.message?.content ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
        await keep(key(OWN_EYES, "kind", q.url), kind);
      }
      for (const [it, p] of said) answer(it.id, p, kind);
      stats.asked += q.list.length;
      failedInARow = 0;
    } catch (e) {
      for (const it of q.list) out.set(it.id, { yn: "", kind: "", ok: false });
      failedInARow += 1;
      // One bad picture is skipped; a server that is gone is said, so the caller can use the other eyes.
      if (failedInARow >= 3) { if (!stats.asked) throw e; break; }
    }
  }
  return out;
}
