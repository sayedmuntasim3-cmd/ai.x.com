#!/usr/bin/env node
/**
 * Read-only live check of the free brain pool (worker/brain-pool.mjs, task A1).
 *
 * Nothing is generated for a film and nothing is written to storage. It makes one small real call per
 * provider whose key is in the environment, records the limits the provider's own response headers
 * report, then proves the two behaviours task A1 needs, against the real APIs:
 *
 *   1. Groq switched off (GROQ=off): the same call is answered by the next provider in the pool.
 *   2. A request over Groq's free limit: Groq refuses it, and the pool carries the call to another
 *      provider that answers it (the failover a used-up day needs, with a real provider refusal).
 *
 * Keys come from the environment (in GitHub Actions, from the repository secrets). No key is printed.
 *
 *   GROQ_API_KEY=... GEMINI_API_KEY=... node local/pool-check.mjs
 */
import { freeBrainPool, healthDigest, PROVIDERS } from "../worker/brain-pool.mjs";

/** Providers asked directly, one call each, when their key is set. */
const PROVIDER_KEYS = Object.freeze([
  { id: "groq", key: "GROQ_API_KEY" },
  { id: "gemini", key: "GEMINI_API_KEY" },
  { id: "cerebras", key: "CEREBRAS_API_KEY" },
  { id: "mistral", key: "MISTRAL_API_KEY" },
  { id: "openrouter", key: "OPENROUTER_API_KEY" },
  { id: "sambanova", key: "SAMBANOVA_API_KEY" },
]);

/** The free-limit headers a provider may send back, kept verbatim (they are the measured limits). */
const LIMIT_HEADERS = Object.freeze([
  "x-ratelimit-limit-requests",
  "x-ratelimit-remaining-requests",
  "x-ratelimit-limit-tokens",
  "x-ratelimit-remaining-tokens",
  "x-ratelimit-reset-requests",
  "retry-after",
]);

const ASK = Object.freeze({
  stage: "pool-check",
  system: [{ text: "You are a health check. Answer with one word." }],
  messages: [{ role: "user", content: [{ text: "Reply with the single word: ready" }] }],
  maxTokens: 16,
  webSearch: false,
});

/** No single request may hold the check: a provider that never answers is a failed provider, not a hung job. */
const REQUEST_TIMEOUT_MS = 45_000;

/** A fetch that records each response's status and free-limit headers, and passes it on unchanged. */
function recordingFetch(seen) {
  return async (input, init) => {
    const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
    const res = await fetch(input, init?.signal ? { ...init, signal: AbortSignal.any([init.signal, timeout]) } : { ...init, signal: timeout });
    /** @type {Record<string, string>} */
    const headers = {};
    for (const name of LIMIT_HEADERS) {
      const value = res.headers.get(name);
      if (value) headers[name] = value;
    }
    seen.push({ host: new URL(String(input)).host, status: res.status, headers });
    return res;
  };
}

const seconds = (start) => `${((Date.now() - start) / 1000).toFixed(1)}s`;
const line = (/** @type {any} */ o) => JSON.stringify(o);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** A provider's 503/429/broken connection can pass: give it one more try before calling it unavailable. */
async function twice(fn, gapMs = 20_000) {
  const first = await fn();
  if (first.ok) return first;
  await wait(gapMs);
  const second = await fn();
  return { ...second, firstTry: { status: first.status ?? null, error: first.error ?? null } };
}

/** The Gemini models this key may use, from Google's own list (a 503 on one model is not a dead key). */
async function listGeminiModels(apiKey, get = fetch) {
  try {
    const res = await get("https://generativelanguage.googleapis.com/v1beta/models?pageSize=50", { headers: { "x-goog-api-key": apiKey }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    const body = await res.text();
    if (!res.ok) return { ok: false, status: res.status, error: body.slice(0, 200) };
    const models = JSON.parse(body).models ?? [];
    const generate = models.filter((m) => (m.supportedGenerationMethods ?? []).includes("generateContent"));
    return { ok: true, count: models.length, generate: generate.map((m) => ({ id: String(m.name ?? "").replace(/^models\//, ""), inputTokenLimit: m.inputTokenLimit ?? null })).slice(0, 40) };
  } catch (e) {
    return { ok: false, status: null, error: String(/** @type {any} */ (e)?.message ?? e).slice(0, 200) };
  }
}

/** One call through a pool pinned to one provider. @param {string} id @param {Record<string, any>} env @param {typeof fetch} fetch */
async function askProvider(id, env, fetch) {
  const pool = freeBrainPool({ env, fetch, preferProvider: id, retries: 1, pace: false, maxRetries: 1 });
  const start = Date.now();
  try {
    const reply = await pool.call(/** @type {any} */ (ASK));
    return { provider: id, ok: true, servedBy: reply.model ?? null, text: String(reply.text ?? "").trim().slice(0, 40), seconds: seconds(start) };
  } catch (e) {
    const error = /** @type {any} */ (e);
    return { provider: id, ok: false, status: error?.status ?? null, error: String(error?.message ?? error).slice(0, 240), seconds: seconds(start) };
  }
}

/** A prompt far over the free per-minute limit, to make a provider refuse for real. */
const overLimitText = () => "The pool check sends this line to fill the request well past a free per-minute limit.\n".repeat(2600);

console.log(`# Free brain pool live check, ${new Date().toISOString()}`);
const env = process.env;
const present = PROVIDER_KEYS.filter((p) => String(env[p.key] ?? "").trim());
console.log(`## Providers with a key: ${present.map((p) => p.id).join(", ") || "none"}`);
console.log(`## Providers in the module: ${PROVIDERS.map((p) => p.id).join(", ")}`);
console.log(`## healthDigest: ${line(healthDigest({ env, ai: env.AI, accountId: env.CLOUDFLARE_ACCOUNT_ID, accountToken: env.CLOUDFLARE_API_TOKEN }).providers.map((p) => ({ id: p.id, free: p.free, limit: p.limit, date: p.date })))}`);

/** @type {ReturnType<typeof recordingFetch> extends any ? any[] : never} */
const seen = [];
const fetchSeen = recordingFetch(seen);
/** @type {{ provider: string, ok: boolean, servedBy?: string | null, text?: string, status?: number | null, error?: string, seconds: string }[]} */
const direct = [];
for (const p of present) direct.push(await twice(() => askProvider(p.id, env, fetchSeen)));
console.log("## One real call per provider");
for (const r of direct) console.log(line(r));
if (String(env.GEMINI_API_KEY ?? "").trim()) {
  console.log("## Gemini models this key may use (Google's own list)");
  console.log(line(await listGeminiModels(String(env.GEMINI_API_KEY))));
}
console.log("## Limits the providers' own headers reported");
for (const s of seen) console.log(line(s));

// 1. Groq switched off: the same call must be answered by another provider.
const groqKey = String(env.GROQ_API_KEY ?? "").trim();
let failoverOff = { attempted: false, ok: false, detail: "no GROQ_API_KEY in this environment" };
if (groqKey) {
  failoverOff = await twice(async () => {
    const offPool = freeBrainPool({ env: { ...env, GROQ: "off" }, fetch: fetchSeen, retries: 1, pace: false, maxRetries: 1 });
    const start = Date.now();
    try {
      const reply = await offPool.call(/** @type {any} */ (ASK));
      return { attempted: true, ok: Boolean(reply.model) && !/groq/i.test(String(reply.model)), servedBy: reply.model ?? null, text: String(reply.text ?? "").trim().slice(0, 40), seconds: seconds(start) };
    } catch (e) {
      return { attempted: true, ok: false, error: String(/** @type {any} */ (e)?.message ?? e).slice(0, 240), seconds: seconds(start) };
    }
  });
}
console.log("## Groq off (GROQ=off): the pool answered from another provider");
console.log(line(failoverOff));

// 2. A request over Groq's free limit: Groq refuses, another provider answers.
let failoverTooLarge = { attempted: false, ok: false, detail: "needs GROQ_API_KEY and one other provider key" };
if (groqKey && present.some((p) => p.id !== "groq")) {
  failoverTooLarge = await twice(async () => {
    const pool = freeBrainPool({ env, fetch: fetchSeen, retries: 1, pace: false, maxRetries: 1 });
    const start = Date.now();
    try {
      const reply = await pool.call(/** @type {any} */ ({ ...ASK, maxTokens: 512, system: [{ text: overLimitText() }] }));
      return { attempted: true, ok: Boolean(reply.model) && !/groq|gpt-oss|qwen/i.test(String(reply.model)), servedBy: reply.model ?? null, text: String(reply.text ?? "").trim().slice(0, 40), seconds: seconds(start) };
    } catch (e) {
      return { attempted: true, ok: false, error: String(/** @type {any} */ (e)?.message ?? e).slice(0, 240), seconds: seconds(start) };
    }
  });
}
console.log("## A request over Groq's free limit: the pool carried it to another provider");
console.log(line(failoverTooLarge));

const answered = direct.filter((r) => r.ok).length;
const failed = direct.filter((r) => !r.ok).map((r) => r.provider);
console.log("## Summary");
console.log(line({ providersChecked: present.length, answered, failed, totalRequests: seen.length, groqOffFallover: failoverOff, overLimitFallover: failoverTooLarge }));
process.exitCode = answered > 0 && failed.length === 0 ? 0 : 1;
