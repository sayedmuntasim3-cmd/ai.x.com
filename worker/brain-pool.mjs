/**
 * One free brain pool that every brain call goes through.
 *
 * Price: the pool is free (runs on the owner's free provider keys or the Workers AI free allocation).
 * The model it returns carries price = 0 so the run's cost estimate and per-call cost are $0, matching
 * the existing free-brain behaviour (Gemini's free tier and Groq's free models are priced at $0 in
 * engine/src/film-run.mjs PRICES and FREE_MODEL).
 */

/** Free price for a brain that costs nothing per token. */
const FREE_POOL_PRICE = Object.freeze({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });

import { groqModel, GROQ_MODELS, GROQ_PROMPT_LIMIT } from "./groq.mjs";
import { geminiPool } from "./gemini-pool.mjs";
import { geminiModel, GEMINI_DEFAULT } from "./gemini.mjs";
import { textNeurons, tokensOf } from "./neuron-meter.mjs";

// ---------------------------------------------------------------------------
// Provider facts (read from each provider's own docs page; date read appended).
// ---------------------------------------------------------------------------

/** @type {{ id: string, name: string, kind: "openai" | "gemini" | "workers-ai", free: boolean | "trial" | "uncertain", limits: string, date: string, models: readonly string[], class: ("long" | "fast" | "vision" | "any")[] }} */
export const PROVIDERS = Object.freeze([
  {
    id: "groq",
    name: "Groq",
    kind: "openai",
    free: true,
    limits: "about 1,000 requests/day and 8,000 tokens/minute per model; prompts over ~7,200 tokens are refused (413). Measured on the owner's key 20 Nov 2026 (worker/groq.mjs).",
    date: "2026-11-20",
    models: GROQ_MODELS,
    class: ["long", "fast"],
  },
  {
    id: "gemini",
    name: "Gemini (Google, free tier)",
    kind: "gemini",
    free: true,
    limits: "20 requests/day per model, free tier, resets at midnight Pacific. Measured on the owner's key 19 Nov 2026 (worker/gemini-pool.mjs).",
    date: "2026-11-19",
    models: [], // discovered from models.list at runtime; GEMINI_MODELS can name them
    class: ["long", "fast"],
  },
  {
    id: "workers-ai",
    name: "Cloudflare Workers AI (ai binding)",
    kind: "workers-ai",
    free: true,
    limits: "10,000 Neurons/day free per account, resets 00:00 UTC; text generation 300 requests/minute. Neurons per model differ (for example @cf/meta/llama-3.1-8b-instruct ~25,608/M Tok in). Source: developers.cloudflare.com/workers-ai/platform/pricing and /workers-ai/platform/limits, read 2026-11-28.",
    date: "2026-11-28",
    models: ["@cf/meta/llama-3.1-8b-instruct", "@cf/meta/llama-3.2-1b-instruct", "@cf/openai/gpt-oss-120b", "@cf/qwen/qwen3-32b", "@cf/meta/gemini-2.0-flash-lite"], // a starting list; the pool lists the binding's model at runtime when it can
    class: ["long", "fast"],
  },
  {
    id: "cerebras",
    name: "Cerebras (one-time $5 trial, not a renewing free tier)",
    kind: "openai",
    free: "trial",
    limits: "$5 in trial credits, expire 30 days after grant; Free Trial = 5 RPM, 30K uncached TPM, 90K total TPM, 1M tokens/day on gpt-oss-120b and qwen-3.8-27b. No permanently free tier. Source: inference-docs.cerebras.ai/support/rate-limits, read 2026-11-28.",
    date: "2026-11-28",
    models: ["gpt-oss-120b", "qwen-3.8-27b"],
    class: ["long", "fast"],
  },
  {
    id: "mistral",
    name: "Mistral (free API access currently uncertain)",
    kind: "openai",
    free: "uncertain",
    limits: "Current docs say Free mode does not include API access; billing activation + pay-as-you-go required to create keys (docs.mistral.ai, read 2026-11-28). Older help article says free mode has the lowest API limits. Included only when MISTRAL_API_KEY exists; treat asuncertain until a real call succeeds. Source: docs.mistral.ai/admin/billing-usage/usage-limits and help.mistral.ai, read 2026-11-28.",
    date: "2026-11-28",
    models: ["mistral-small-latest", "mistral-large-latest", "pixtral-large-latest"],
    class: ["long", "fast"],
  },
  {
    id: "openrouter",
    name: "OpenRouter (free models, :free)",
    kind: "openai",
    free: true,
    limits: "Model IDs ending :free cost $0/token; 20 requests/minute and 50 requests/day, rising to 1,000/day after buying ≥$10 of credits. Source: openrouter.ai/docs/api_reference/limits and /pricing, read 2026-11-28. Use only models whose ID ends :free.",
    date: "2026-11-28",
    models: [], // listed from OpenRouter at runtime; only :free ids are used
    class: ["long", "fast"],
  },
  {
    id: "sambanova",
    name: "SambaNova Cloud (free tier, per model)",
    kind: "openai",
    free: true,
    limits: "Free Tier (no payment method linked): 20 requests/minute, 20 requests/day, 200,000 tokens/day per model (gpt-oss-120b, gemma-4-31B-it, DeepSeek-V3.1, Meta-Llama-3.3-70B-Instruct). Source: docs.sambanova.ai/docs/en/models/rate-limits, read 2026-11-28.",
    date: "2026-11-28",
    models: ["gpt-oss-120b", "gemma-4-31B-it", "DeepSeek-V3.1", "Meta-Llama-3.3-70B-Instruct"],
    class: ["long", "fast"],
  },
]);

/** Provider ids, in the order the pool tries them for a class. Groq and Gemini stay first (they are the ones the owner already has keys for); the new ones follow. */
const PROVIDER_ORDER = ["groq", "gemini", "workers-ai", "openrouter", "sambanova", "cerebras", "mistral"];

// ---------------------------------------------------------------------------
// Per-provider counters
// ---------------------------------------------------------------------------

/** A daily counter for one provider, in one process. Requests only (tokens best-effort, where the provider reports them). */
function dailyCounter(o = {}) {
  const now = o.now ?? Date.now;
  const day = () => {
    const d = new Date(now());
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  };
  const buckets = /** @type {Map<string, { day: string, n: number, tokens: number }>} */ (new Map());
  return {
    /** How many requests this provider has made today. */
    used(id) {
      const b = buckets.get(id);
      return b && b.day === day() ? b.n : 0;
    },
    /** How many tokens this provider has used today (best-effort; 0 where unknown). */
    tokensUsed(id) {
      const b = buckets.get(id);
      return b && b.day === day() ? b.tokens : 0;
    },
    /** Record one request (and optional tokens). */
    add(id, tokens = 0) {
      const b = buckets.get(id) ?? { day: day(), n: 0, tokens: 0 };
      if (b.day !== day()) { b.day = day(); b.n = 0; b.tokens = 0; }
      b.n += 1;
      b.tokens += Math.max(0, Number(tokens) || 0);
      buckets.set(id, b);
    },
    /** The day string for the last access of one provider (for the digest). */
    lastDay(id) {
      return (buckets.get(id) ?? { day: "" }).day;
    },
  };
}

// ---------------------------------------------------------------------------
// OpenAI-compatible provider adapter
// ---------------------------------------------------------------------------

/** An OpenAI-compatible free provider. */
function openAiProvider(o) {
  const get = o.fetch ?? fetch;
  const sleep = o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const counter = o.counter ?? dailyCounter();
  const { baseUrl, authHeader, modelList, modelOfClass, name, providerId, free, maxTokensDefault = 8192, tooLargePatterns = [] } = o;
  return {
    name,
    providerId,
    free,
    capabilities: { vision: false, webSearch: false },
    /** Whether this provider has any model that fits the requested class. */
    hasClass(cls) {
      return modelOfClass(cls).length > 0;
    },
    /** Models that fit the requested class, in preference order. */
    modelsFor(cls) {
      return modelOfClass(cls);
    },
    /** The request as this provider sees it. */
    body(req) {
      const messages = [
        ...(req.system ?? []).map((b) => ({ role: "system", content: typeof b === "string" ? b : b.text })),
        ...req.messages.map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: typeof m.content === "string" ? m.content : (Array.isArray(m.content) ? m.content.map((c) => (c.image ? { type: "image_url", image_url: { url: c.image } } : { type: "text", text: c.text })).filter((c) => !c.image) : m.content) })),
      ];
      return {
        model: req.model,
        messages,
        max_tokens: Math.min(req.maxTokens ?? maxTokensDefault, 16384),
        ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
        ...(req.topP !== undefined ? { top_p: req.topP } : {}),
      };
    },
    async call(req) {
      const body = JSON.stringify(this.body(req));
      const res = await get(baseUrl, {
        method: "POST",
        headers: { "content-type": "application/json", ...(authHeader ? authHeader : {}) },
        body,
      });
      if (res.ok) {
        const data = (await res.json().catch(() => ({})));
        const choice = data.choices?.[0] ?? {};
        const text = String(choice.message?.content ?? "");
        const usage = data.usage ?? null;
        counter.add(providerId, (usage?.prompt_tokens ?? 0) + (usage?.completion_tokens ?? 0));
        return {
          text,
          stopReason: choice.finish_reason === "length" ? "max_tokens" : choice.finish_reason === "content_filter" ? "refusal" : "end_turn",
          model: data.model ?? req.model,
          usage: { input_tokens: Number(usage?.prompt_tokens ?? 0), output_tokens: Number(usage?.completion_tokens ?? 0) },
        };
      }
      const raw = await res.text().catch(() => "");
      const daily = /per day|RPD|TPD|requests per day|daily limit|quotaValue.*0\b|used up/i.test(raw) || res.status === 429 && tooLargePatterns.some((p) => p.test(raw));
      // An OpenAI-compatible 413 usually means the prompt is too large for this provider.
      if (res.status === 413 || tooLargePatterns.some((p) => p.test(raw))) {
        throw Object.assign(new Error(`${name} 413/limit: ${raw.slice(0, 200)}`), { status: 413, tooLarge: true });
      }
      if (res.status === 429) {
        if (daily) {
          throw Object.assign(new Error(`${name}: the free day is used up (${raw.slice(0, 200)})`), { status: 429, permanent: `The free day is used up on ${name}.`, daily: true });
        }
        throw Object.assign(new Error(`${name}: busy (429: ${raw.slice(0, 200)})`), { status: 429, busy: true });
      }
      throw Object.assign(new Error(`${name}: ${res.status} ${raw.slice(0, 200)}`), { status: res.status });
    },
    /** List the provider's models (for discovery and the health digest). Returns the known list when listing is not available. */
    async listModels() {
      if (!modelList) return modelOfClass("long");
      try {
        const res = await get(modelList.url, { headers: modelList.headers });
        if (!res.ok) return modelOfClass("long");
        const data = await res.json().catch(() => ({}));
        const ids = Array.isArray(data.data) ? data.data.map((m) => String(m.id ?? "")) : Array.isArray(data.models) ? data.models.map((m) => String(m.name ?? "")).map((n) => n.startsWith("models/") ? n.slice(8) : n) : [];
        // OpenRouter: keep only :free models.
        if (providerId === "openrouter") return ids.filter((id) => id.endsWith(":free"));
        // SambaNova / Cerebras / Mistral: keep the known free/trial models that exist in the listing.
        return ids.filter((id) => o.knownIds.includes(id));
      } catch {
        return modelOfClass("long");
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Cloudflare Workers AI adapter (ai binding)
// ---------------------------------------------------------------------------

/**
 * Cloudflare Workers AI through the Worker's `ai` binding. The binding exposes `AI.run(model, input)`
 * natively; for a chat model the binding also offers an OpenAI-compatible completion path through the
 * Workers AI REST API (`https://api.cloudflare.com/v4/accounts/{id}/ai/run/{model}` with a Bearer
 * account API token) — but inside the Worker the binding is the zero-config path.
 *
 * We use the native binding when it exists (env.AI), and otherwise fall back to the OpenAI-compatible
 * proxy the binding documents (env.AI_API_TOKEN + the account endpoint) when the Worker is run in a
 * context that only has the token. For tests we inject a fetch.
 *
 * Free: 10,000 Neurons/day. Neurons are not tokens, so the pool counts requests and the tokens the
 * binding reports in its response when available; otherwise tokens are unknown.
 */
function workersAiProvider(o) {
  const get = o.fetch ?? fetch;
  const counter = o.counter ?? dailyCounter();
  const ai = o.ai; // the Workers `ai` binding (env.AI), if present
  const accountToken = o.accountToken; // an account API token for the REST proxy, if the binding is absent
  const accountId = o.accountId;
  const bindingModels = o.models; // starting model list, best first
  const meter = o.meter; // worker/neuron-meter.mjs: without it Workers AI stays off, so it can never be billed
  /** @param {string} msg @param {boolean} daily */
  const refuse = (msg, daily) => Object.assign(new Error(`Workers AI: ${msg}`), { status: 429, daily, ownSpent: daily });
  return {
    name: "Cloudflare Workers AI",
    providerId: "workers-ai",
    free: true,
    capabilities: { vision: false, webSearch: false },
    hasClass(cls) {
      return bindingModels.some((m) => modelOfWorkersAi(m, cls));
    },
    modelsFor(cls) {
      return bindingModels.filter((m) => modelOfWorkersAi(m, cls));
    },
    async call(req) {
      const model = req.model ?? bindingModels[0];
      const messages = [
        ...(req.system ?? []).map((b) => ({ role: "system", content: typeof b === "string" ? b : b.text })),
        ...req.messages.map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: typeof m.content === "string" ? m.content : m.content.filter((c) => !c.image).map((c) => c.text).join("\n\n") })),
      ];
      const maxTokens = Math.min(req.maxTokens ?? 4096, 8192);
      if (!meter) throw refuse("off: no Neuron meter, so it is not used (it must never cost money)", true);
      const inTokens = tokensOf(messages.map((m) => m.content).join("\n"));
      const booking = await meter.reserve(textNeurons(model, inTokens, maxTokens), "brain");
      if (!booking.ok) throw refuse(`${model}: ${booking.reason}; nothing is billed, the next free brain takes over`, true);
      const body = { messages, max_tokens: maxTokens, stream: false };
      /** @type {any} */
      let result;
      if (ai) {
        try {
          result = await ai.run(model, body);
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          const daily = /daily free allocation|Neuron|4006/i.test(msg);
          if (/429|rate limit/i.test(msg) || daily) throw refuse(msg.slice(0, 200), daily);
          throw Object.assign(new Error(`Workers AI: ${msg.slice(0, 200)}`), { status: 502 });
        }
      } else {
        // REST path: POST https://api.cloudflare.com/client/v4/accounts/{accountId}/ai/run/{model}
        if (!accountToken || !accountId) throw new Error("Workers AI: no ai binding and no account token; the pool cannot call Workers AI.");
        const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${encodeURIComponent(model)}`;
        const res = await get(url, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${accountToken}` }, body: JSON.stringify(body) });
        if (!res.ok) {
          const raw = await res.text().catch(() => "");
          const daily = /daily free allocation|10,000|Neuron|4006/i.test(raw);
          if (res.status === 429 || daily) throw refuse(raw.slice(0, 200), daily);
          throw Object.assign(new Error(`Workers AI: ${res.status} ${raw.slice(0, 200)}`), { status: res.status });
        }
        const data = await res.json().catch(() => ({}));
        result = data?.result ?? data;
      }
      const text = workersAiText(result);
      const usage = result?.usage ?? {};
      const inUsed = Number(usage.prompt_tokens ?? usage.input_tokens) || inTokens;
      const outUsed = Number(usage.completion_tokens ?? usage.output_tokens) || tokensOf(text);
      await meter.settle(booking.key, textNeurons(model, inUsed, outUsed));
      counter.add("workers-ai", inUsed + outUsed);
      if (!text.trim()) throw Object.assign(new Error(`Workers AI: ${model} returned no text`), { status: 502 });
      return { text, stopReason: result?.choices?.[0]?.finish_reason === "length" ? "max_tokens" : "end_turn", model, usage: { input_tokens: inUsed, output_tokens: outUsed } };
    },
    async listModels() {
      return bindingModels;
    },
  };
}

/** The reply text from a Workers AI result, whatever shape the model answers in (never the raw JSON). @param {any} r */
export function workersAiText(r) {
  if (typeof r === "string") return r;
  if (typeof r?.response === "string") return r.response;
  const choice = r?.choices?.[0];
  if (typeof choice?.message?.content === "string") return choice.message.content;
  if (typeof choice?.text === "string") return choice.text;
  if (typeof r?.output_text === "string") return r.output_text;
  if (Array.isArray(r?.output)) {
    return r.output.flatMap((o) => (Array.isArray(o?.content) ? o.content : [])).filter((c) => typeof c?.text === "string" && (!c.type || c.type === "output_text" || c.type === "text")).map((c) => c.text).join("");
  }
  if (typeof r?.content === "string") return r.content;
  if (typeof r?.text === "string") return r.text;
  return "";
}

/** Whether a Workers AI model id fits a class. Most text models fit "long" and "fast". */
function modelOfWorkersAi(modelId, cls) {
  if (cls === "vision") return false;
  return true; // the starting list is all text chat models
}

// ---------------------------------------------------------------------------
// Model lists per class
// ---------------------------------------------------------------------------

/** Groq models by class. Groq has no vision writer today beyond the eyes model (used separately). */
function groqModelsOf(cls) {
  if (cls === "vision") return []; // vision uses groqLook, not the chat pool
  return [...GROQ_MODELS]; // all Groq chat models are writers; gpt-oss-120b is the long choice
}

/** Gemini models by class. All discovered Gemini writers are "long"/"fast"; vision is separate. */
function geminiModelsOf(cls, discovered) {
  if (cls === "vision") return [];
  return discovered; // geminiPool.rankModels already filters to writers
}

/** OpenRouter :free models by class. All :free text models are writers; avoid reasoning-heavy free ids if known. */
function openrouterModelsOf(cls, listed) {
  if (cls === "vision") return [];
  // Prefer lighter free models for fast jobs; the list is re-fetched at runtime.
  return listed;
}

// ---------------------------------------------------------------------------
// The pool
// ---------------------------------------------------------------------------

/**
 * Build the free brain pool from the environment.
 *
 * On the Worker this is called from worker/brain.mjs (replacing the Groq + Gemini withGroq chain) and
 * from the /api/voice/:id/brain route (replacing its Groq-only call). On GitHub jobs, the same module
 * is imported by render/voice-runner.mjs and render/daily-script.mjs, with a fetch that goes direct to
 * the providers when their key exists, falling back to the Worker's /brain route when it does not.
 *
 * @param {{
 *   env: Record<string, any>,
 *   fetch?: typeof fetch,
 *   sleep?: (ms: number) => Promise<void>,
 *   now?: () => number,
 *   log?: (line: string) => void,
 *   kv?: { put: (k: string, v: string) => Promise<any>, get: (k: string) => Promise<any> },   // Worker KV for counters
 *   ai?: any,                                                                              // Workers `ai` binding (Workers AI)
 *   accountId?: string,
 *   accountToken?: string,
 *   brainRoute?: { site: string, id: string, ticket: string, fetch?: typeof fetch },            // GitHub job: fallback to the Worker's /brain route
 *   cacheFile?: string,                                                                    // GitHub job: per-job counter cache file
 *   preferProvider?: string,                                                              // when set, only this provider is used (BRAIN=groq|gemini)
 *   strict?: boolean,                                                                     // with preferProvider: no other provider is tried on a failure
 *   meter?: ReturnType<typeof import("./neuron-meter.mjs").neuronMeter> | null,           // Workers AI books its Neurons here; without one it stays off
 *   preferModel?: string,                                                                 // when set, that model is used if the provider has it (runner pacing)
 *   preferClass?: string,                                                                 // when set, only this class is used
 *   retries?: number,                                                                     // Groq retries on a busy minute (default 3; the Worker route uses 1 so it returns fast)
 *   pace?: boolean,                                                                      // Groq per-minute token bucket (default true; the Worker route turns it off)
 *   maxRetries?: number,                                                                 // Gemini + Groq max retries on a busy/minor error (default 6; the Worker route uses 1 so it returns fast)
 * }} o
 */
export function freeBrainPool(o = {}) {
  const env = o.env;
  const get = o.fetch ?? fetch;
  const sleep = o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const now = o.now ?? (() => Date.now());
  const log = o.log ?? ((l) => console.log(l));
  const counter = dailyCounter({ now });
  const stats = { calls: 0, byProvider: /** @type {Record<string, number>} */ ({}), localFallbacks: 0 };
  const brainRoute = o.brainRoute;
  const preferProvider = (o.preferProvider ?? "").toLowerCase().trim();
  const preferModel = (o.preferModel ?? "").trim();
  const preferClass = (o.preferClass ?? "").toLowerCase().trim();
  // strict: with preferProvider, a failure is returned to the caller instead of trying the other providers.
  const strict = Boolean(o.strict && preferProvider);
  const retries = Math.max(1, o.retries ?? 3);
  const pace = o.pace !== false;
  const maxRetries = Math.max(0, o.maxRetries ?? 6);
  // Gemini is included in the pool only when its key is set and GROQ_FALLBACK is not "off" (the owner can
  // pin Groq-only with GROQ_FALLBACK=off, which excludes Gemini as the fallback).
  const geminiOn = Boolean(env.GEMINI_API_KEY) && String(env.GROQ_FALLBACK ?? "").toLowerCase() !== "off";
  const geminiWebSearch = geminiOn && String(env.GEMINI_SEARCH ?? "").toLowerCase() !== "off";
  const groqOn = Boolean(env.GROQ_API_KEY) && String(env.GROQ ?? "").toLowerCase() !== "off";

  // ---- Build each provider that is on (its key/env exists) ----

  /** @type {Array<{ provider: ReturnType<typeof openAiProvider> | ReturnType<typeof workersAiProvider>, id: string, models: string[], discovered: string[] }>} */
  const providers = [];

  // Groq (existing groqModel). Used only when GROQ_API_KEY is set and GROQ is not "off".
  if (env.GROQ_API_KEY && String(env.GROQ ?? "").toLowerCase() !== "off") {
    const raw = typeof env.GROQ_MODELS === "string" && env.GROQ_MODELS.trim() ? env.GROQ_MODELS : null;
    const models = raw ? raw.split(",").map((m) => m.trim()).filter(Boolean) : null;
    const list = models || [...GROQ_MODELS];
    const groq = groqModel({ apiKey: env.GROQ_API_KEY, models: list, fetch: get, sleep, now, log, retries: maxRetries, pace });
    providers.push({ provider: groq, id: "groq", models: list.length ? [...list] : [...GROQ_MODELS], discovered: list.length ? [...list] : [...GROQ_MODELS] });
  }

  // Gemini pool (existing geminiPool). Used only when GEMINI_API_KEY is set and GROQ_FALLBACK is not
  // "off" (the owner can pin Groq-only with GROQ_FALLBACK=off, which excludes Gemini as the fallback).
  if (geminiOn) {
    const g = {
      apiKey: env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL || undefined,
      webSearch: geminiWebSearch,
      fetch: get,
      sleep,
      max: 6,
      budget: 30,
      log: (l) => log(`[gemini] ${l}`),
    };
    const raw = typeof env.GEMINI_MODELS === "string" && env.GEMINI_MODELS.trim() ? env.GEMINI_MODELS : null;
    const models = raw ? raw.split(",").map((m) => m.trim()).filter(Boolean) : null;
    const list = (models && models.length) ? models : [GEMINI_DEFAULT];
    const pool = list.length ? geminiPool({ ...g, models: list, maxRetries: maxRetries }) : geminiPool(g);
    providers.push({ provider: pool, id: "gemini", models: [...list], discovered: [] });
  }

  // Cloudflare Workers AI (ai binding). Used when the binding exists, or an account token + id exists.
  if (o.ai || (o.accountId && o.accountToken)) {
    // Best first, and only models with a known Neuron price (worker/neuron-meter.mjs TEXT_RATES): a model the
    // meter cannot price is never called, so it can never be billed.
    const models = ["@cf/openai/gpt-oss-120b", "@cf/openai/gpt-oss-20b", "@cf/qwen/qwen3-30b-a3b-fp8", "@cf/meta/llama-3.1-8b-instruct"];
    const p = workersAiProvider({ ai: o.ai, accountId: o.accountId, accountToken: o.accountToken, models, fetch: get, counter, meter: o.meter });
    providers.push({ provider: p, id: "workers-ai", models: [...models], discovered: [...models] });
  }

  // Cerebras (one-time trial). Used only when CEREBRAS_API_KEY is set.
  if (env.CEREBRAS_API_KEY) {
    const p = openAiProvider({
      name: "Cerebras",
      providerId: "cerebras",
      free: "trial",
      baseUrl: "https://api.cerebras.ai/v1/chat/completions",
      authHeader: { authorization: `Bearer ${env.CEREBRAS_API_KEY}` },
      modelList: { url: "https://api.cerebras.ai/v1/models" },
      knownIds: ["gpt-oss-120b", "qwen-3.8-27b"],
      modelOfClass: (cls) => cls === "vision" ? [] : ["gpt-oss-120b", "qwen-3.8-27b"],
      maxTokensDefault: 8192,
      tooLargePatterns: [/request is too large|maximum context/i],
      fetch: get, sleep, counter, log,
    });
    providers.push({ provider: p, id: "cerebras", models: ["gpt-oss-120b", "qwen-3.8-27b"], discovered: [] });
  }

  // Mistral (uncertain free API access). Used only when MISTRAL_API_KEY is set.
  if (env.MISTRAL_API_KEY) {
    const p = openAiProvider({
      name: "Mistral",
      providerId: "mistral",
      free: "uncertain",
      baseUrl: "https://api.mistral.ai/v1/chat/completions",
      authHeader: { authorization: `Bearer ${env.MISTRAL_API_KEY}` },
      modelList: { url: "https://api.mistral.ai/v1/models" },
      knownIds: ["mistral-small-latest", "mistral-large-latest", "pixtral-large-latest"],
      modelOfClass: (cls) => cls === "vision" ? ["pixtral-large-latest"] : ["mistral-small-latest", "mistral-large-latest"],
      maxTokensDefault: 8192,
      tooLargePatterns: [/maximum context length|request is too large/i],
      fetch: get, sleep, counter, log,
    });
    providers.push({ provider: p, id: "mistral", models: ["mistral-small-latest", "mistral-large-latest"], discovered: [] });
  }

  // OpenRouter (free :free models). Used only when OPENROUTER_API_KEY is set.
  if (env.OPENROUTER_API_KEY) {
    const listed = /** @type {string[]} */ ([]);
    const p = openAiProvider({
      name: "OpenRouter (free models)",
      providerId: "openrouter",
      free: true,
      baseUrl: "https://openrouter.ai/api/v1/chat/completions",
      authHeader: { authorization: `Bearer ${env.OPENROUTER_API_KEY}` },
      modelList: { url: "https://openrouter.ai/api/v1/models", headers: { authorization: `Bearer ${env.OPENROUTER_API_KEY}` } },
      knownIds: [],
      modelOfClass: (cls) => cls === "vision" ? [] : (listed.length ? [...listed] : ["openai/gpt-oss-120b:free", "google/gemini-2.5-flash:lite:free"]), // fallback known :free ids when listing fails
      maxTokensDefault: 8192,
      tooLargePatterns: [/rate limit|you have hit your limit|too many requests/i],
      fetch: get, sleep, counter, log,
    });
    // OpenRouter needs the listed :free ids; capture the list at runtime.
    providers.push({
      provider: {
        ...p,
        async listModels() {
          if (!listed.length) {
            try {
              const res = await get("https://openrouter.ai/api/v1/models", { headers: { authorization: `Bearer ${env.OPENROUTER_API_KEY}` } });
              if (res.ok) {
                const data = await res.json().catch(() => ({}));
                listed.push(...(Array.isArray(data.data) ? data.data.filter((m) => { const id = String(m.id ?? ""); return id.endsWith(":free") && !id.includes(":free-depth") && !id.includes(":free-thinking"); }) : []));
              }
            } catch { /* keep the fallback */ }
          }
          return listed.length ? [...listed] : p.modelsOfClass("long");
        },
        modelsFor(cls) { return p.modelsOfClass(cls); },
      },
      id: "openrouter",
      models: ["openai/gpt-oss-120b:free", "google/gemini-2.5-flash:lite:free"],
      discovered: [],
    });
  }

  // SambaNova (free tier, per model). Used only when SAMBANOVA_API_KEY is set.
  if (env.SAMBANOVA_API_KEY) {
    const p = openAiProvider({
      name: "SambaNova",
      providerId: "sambanova",
      free: true,
      baseUrl: "https://api.sambanova.ai/v1/chat/completions",
      authHeader: { authorization: `Bearer ${env.SAMBANOVA_API_KEY}` },
      modelList: { url: "https://api.sambanova.ai/v1/models" },
      knownIds: ["gpt-oss-120b", "gemma-4-31B-it", "DeepSeek-V3.1", "Meta-Llama-3.3-70B-Instruct"],
      modelOfClass: (cls) => cls === "vision" ? [] : ["gpt-oss-120b", "gemma-4-31B-it", "DeepSeek-V3.1", "Meta-Llama-3.3-70B-Instruct"],
      maxTokensDefault: 8192,
      tooLargePatterns: [/maximum context|request is too large|token limit/i],
      fetch: get, sleep, counter, log,
    });
    providers.push({ provider: p, id: "sambanova", models: ["gpt-oss-120b", "gemma-4-31B-it", "DeepSeek-V3.1", "Meta-Llama-3.3-70B-Instruct"], discovered: [] });
  }

  // ---- Known model lists per provider (used for routing; no network call). ----
  // Async discovery is done only by pool() (for the health digest) and is not used for routing, so a
  // brain call never pays for a model list.

  /** Models for one provider and class, from the known list. */
  function modelsFor(id, cls) {
    const known = providers.find((p) => p.id === id);
    if (!known) return [];
    if (cls === "vision") {
      // Vision today: only Groq's eyes model, via groqLook (not this pool's chat call).
      return id === "groq" ? [import("./groq.mjs").then((m) => m.GROQ_EYES_MODEL)] : [];
    }
    if (id === "groq") return groqModelsOf(cls);
    if (id === "gemini") return geminiModelsOf(cls, known.models);
    if (id === "openrouter") return openrouterModelsOf(cls, known.models);
    // workers-ai, cerebras, mistral, sambanova: the known list, filtered by class.
    return known.models.filter((m) => {
      if (cls === "long" || cls === "fast") return true; // all are writers
      return false;
    });
  }

  // ---- Class → preferred model order ----
  /**
   * Pick the best model for a class across all providers, in provider order.
   * "long"   prefers the largest writer (gpt-oss-120b on Groq/Cerebras/SambaNova, Gemini flash, Workers AI gpt-oss-120b).
   * "fast"   prefers a small fast model (Groq gpt-oss-20b / qwen3.8-27b, Gemini flash-lite, Workers AI llama-3.2-1b / 3.1-8b).
   * "vision" returns the Groq eyes model only (separate call path).
   */
  /** Preferred models for a class (known ids; no network call). */
  function preferredFor(cls) {
    if (cls === "long") return ["gpt-oss-120b", "openai/gpt-oss-120b", "@cf/openai/gpt-oss-120b", "gemma-4-31B-it", "DeepSeek-V3.1", "mistral-large-latest", "google/gemini-2.5-flash:free"];
    return ["gpt-oss-20b", "qwen3.8-27b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b", "@cf/meta/llama-3.2-1b-instruct", "@cf/meta/llama-3.1-8b-instruct", "mistral-small-latest", "google/gemini-2.5-flash:lite:free", "gpt-oss-120b", "openai/gpt-oss-120b", "gemma-4-31B-it", "Meta-Llama-3.3-70B-Instruct"];
  }

  function pickModel(cls) {
    if (cls === "vision") {
      // Vision is Groq eyes only; the caller must use groqLook, not this pool's call.
      if (!providers.some((p) => p.id === "groq")) return null;
      return { providerId: "groq", model: "qwen/qwen3.8-27b", vision: true };
    }
    const preferred = preferredFor(cls);
    const candidates = preferProvider
      ? [preferProvider].filter((id) => providers.some((p) => p.id === id))
      : PROVIDER_ORDER;
    // When the caller names a model (for example a runner pacing one Groq model), try that exact model first.
    if (preferModel) {
      for (const id of candidates) {
        const list = modelsFor(id, cls);
        if (!list.length) continue;
        if (list.includes(preferModel) || list.some((m) => m.startsWith(preferModel) || preferModel.startsWith(m))) {
          return { providerId: id, model: preferModel, vision: false };
        }
      }
    }
    for (const id of candidates) {
      const list = modelsFor(id, cls);
      if (!list.length) continue;
      // Prefer a model in the preferred list; otherwise the first available.
      for (const pref of preferred) {
        const found = list.find((m) => m === pref || m.startsWith(pref));
        if (found) return { providerId: id, model: found, vision: false };
      }
      return { providerId: id, model: list[0], vision: false };
    }
    return null;
  }

  /** The failure repair() saw from the providers it tried (null when none was tried). @type {any} */
  let lastRepairError = null;

  // ---- Main call ----
  /**
   * Call the pool with a request. The request is the same shape the existing brains use:
   *   { stage?: string, system?: ({ text: string, image?: string } | string)[], messages?: { role: string, content: { text: string, image?: string }[] }[], maxTokens?: number, temperature?: number, topP?: number, webSearch?: boolean, jsonSchema?: object }
   *
   * Returns { text, stopReason, model, usage }.
   */
  async function call(req) {
    const cls = req.cls ?? (req.jsonSchema ? "fast" : (preferClass || "long"));
    const pick = pickModel(cls);
    stats.calls += 1;
    if (pick) stats.byProvider[pick.providerId] = (stats.byProvider[pick.providerId] ?? 0) + 1;
    if (!pick) {
      throw Object.assign(new Error(`The free brain pool has no provider that can do "${cls}". Add a key (GROQ_API_KEY, GEMINI_API_KEY, CEREBRAS_API_KEY, MISTRAL_API_KEY, OPENROUTER_API_KEY, SAMBANOVA_API_KEY) or enable the Workers AI ai binding.`), { status: 503 });
    }
    if (pick.vision) {
      // Vision is Groq eyes only; the caller must have provided an image question via the separate path.
      throw Object.assign(new Error("The free brain pool cannot call a vision model through call(); use the provider's eyes path (groqLook) directly."), { status: 413 });
    }
    const provider = providers.find((p) => p.id === pick.providerId);
    if (!provider) throw new Error(`The free brain pool picked an unknown provider ${pick.providerId}.`);

    // Groq cannot take this request at all (the prompt, or the reply it asks for, does not fit its 7,200-token
    // minute): it would only answer 413 tooLarge again. Hand it straight to the next free provider that has
    // room, instead of sending it to Groq first or handing the caller a 413 while another provider could serve it.
    if (pick.providerId === "groq" && typeof provider.provider.fits === "function" && !provider.provider.fits(req)) {
      const served = await repair(req, "groq", cls);
      if (served) return served;
      throw lastRepairError ?? Object.assign(new Error(`The prompt is too big for Groq and no other free provider is on to take it.`), { status: 413, tooLarge: true });
    }

    // Count this request against the provider's day (before the call, so the digest reads it even on failure).
    counter.add(pick.providerId);

    // Gemini uses its own call signature; route it specially.
    if (pick.providerId === "gemini") {
      const g = providers.find((p) => p.id === "gemini");
      // Build the Gemini request: system as the prompt prefix, messages as usual; Gemini pool expects the same ModelRequest shape geminiModel uses.
      return g.provider.call(req);
    }

    // OpenAI-compatible providers: pick the model and call.
    const modelReq = { ...req, model: pick.model };
    try {
      const reply = await provider.provider.call(modelReq);
      // JSON schema check: if the stage declared a schema and the reply is not valid JSON, allow one repair try on a different model.
      if (req.jsonSchema && !reply.text.trim()) {
        throw Object.assign(new Error("The free brain pool returned an empty reply."), { status: 400 });
      }
      if (req.jsonSchema) {
        let parsed;
        try { parsed = JSON.parse(reply.text); } catch {
          parsed = null;
        }
        if (parsed === null || !matchesSchema(parsed, req.jsonSchema)) {
          // JSON-repair step: one retry on the same provider with a stricter instruction.
          try {
            const retryReq = { ...req, system: [...(req.system ?? []), "Answer only with valid JSON. No prose, no markdown fences."] };
            const retryReply = await provider.provider.call({ ...retryReq, model: pick.model });
            let retryParsed;
            try { retryParsed = JSON.parse(retryReply.text); } catch { retryParsed = null; }
            if (retryParsed !== null && matchesSchema(retryParsed, req.jsonSchema)) return retryReply;
          } catch { /* fall through to cross-provider repair */ }
          // Repair: try one more model (the next provider that has the class).
          const repaired = await repair(req, pick.providerId, cls);
          if (repaired) return repaired;
          throw Object.assign(new Error(`The free brain pool's reply did not match the stage's JSON schema.`), { status: 400 });
        }
      }
      return reply;
    } catch (error) {
      const e = /** @type {any} */ (error);
      // A 429 (used-up day or busy), a 413 (prompt too large for this provider) or a 5xx: try the next
      // provider that has the class. The pool never loops on the same one; one repair try per provider.
      if (e?.status === 429 || e?.status === 413 || e?.status >= 500) {
        const repaired = await repair(req, pick.providerId, cls);
        if (repaired) return repaired;
        // Local fallback brain: when every remote provider is out, run a small open instruct model on CPU
        // (Qwen2.5-1.5B-Instruct or similar) so the film's text stages never go silent.
        if (o.localBrain?.url && o.localBrain?.model) {
          try {
            const lb = o.localBrain;
            const url = String(lb.url).replace(/\/$/, "") + "/v1/chat/completions";
            const res = await get(url, { method: "POST", headers: { "content-type": "application/json", ...(lb.apiKey ? { authorization: `Bearer ${lb.apiKey}` } : {}) }, body: JSON.stringify({ model: lb.model, messages: [
              ...(req.system ?? []).map((b) => ({ role: "system", content: typeof b === "string" ? b : b.text })),
              ...req.messages.map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: typeof m.content === "string" ? m.content : (Array.isArray(m.content) ? m.content.map((c) => c.text ?? "").join("\n") : "") })),
            ], max_tokens: Math.min(req.maxTokens ?? 1000, 4096) }) });
            if (res.ok) {
              const data = await res.json().catch(() => ({}));
              const text = String(data?.choices?.[0]?.message?.content ?? "");
              if (text.trim()) {
                stats.localFallbacks += 1;
                log(`brains: fell back to local model ${lb.model}`);
                return { text, stopReason: "end_turn", model: lb.model, usage: { input_tokens: 0, output_tokens: Math.ceil(text.length / 3.8) } };
              }
            }
          } catch { /* local unavailable; fall through */ }
        }
        // The others were tried too: a busy or used-up one is the more useful answer (the caller waits or stops
        // with its reason); a prompt too big for all of them stays tooLarge.
        if (e?.tooLarge && lastRepairError && !lastRepairError.tooLarge) throw lastRepairError;
      }
      throw error;
    }
  }

  /**
   * One repair try: pick the next provider that has the class (after the failed one) and try once.
   */
  async function repair(req, failedProviderId, cls) {
    lastRepairError = null;
    if (strict) return null;
    const order = PROVIDER_ORDER.filter((id) => id !== failedProviderId);
    for (const id of order) {
      const list = modelsFor(id, cls);
      if (!list.length) continue;
      const provider = providers.find((p) => p.id === id);
      if (!provider) continue;
      // A provider that can say a request does not fit (Groq) is skipped when it does not.
      if (typeof provider.provider.fits === "function" && !provider.provider.fits(req)) continue;
      const model = list[0];
      try {
        const reply = await provider.provider.call({ ...req, model });
        if (req.jsonSchema) {
          let parsed;
          try { parsed = JSON.parse(reply.text); } catch { parsed = null; }
          if (parsed === null || !matchesSchema(parsed, req.jsonSchema)) continue;
        }
        return reply;
      } catch (err) {
        // Remember the most useful failure: a busy/used-up provider (429/5xx) beats a too-large one.
        const x = /** @type {any} */ (err);
        if (!lastRepairError || (lastRepairError.tooLarge && !x?.tooLarge)) lastRepairError = x;
      }
    }
    return null;
  }

  // ---- Small model / fast-path helpers ----
  /** A small, fast model for a short JSON or text answer. Used by callers that want a cheap short answer. */
  async function small(req) {
    return call({ ...req, cls: "fast", maxTokens: Math.min(req.maxTokens ?? 1000, 1000) });
  }

  /** The current model name the pool would use for a class (for logs/health), without calling. */
  function likelyModel(cls) {
    const pick = pickModel(cls);
    return pick ? pick.model : null;
  }

  return {
    name: "zupona-free-brain-pool",
    capabilities: { vision: false, webSearch: geminiWebSearch, ...(groqOn ? { promptLimitTokens: GROQ_PROMPT_LIMIT } : {}) },
    price: FREE_POOL_PRICE,
    call,
    small,
    stats: () => ({ calls: stats.calls, byProvider: { ...stats.byProvider }, localFallbacks: stats.localFallbacks }),
    likelyModel,
    /** @returns {Promise<{ providers: { id: string, name: string, free: any, models: string[], used: number, tokens: number, lastDay: string }[], totalUsed: number }>} */
    async pool() {
      // Enrich the known lists with a real list from each provider, for the health digest only.
      const d = new Map();
      for (const p of providers) {
        try {
          const list = await p.provider.listModels();
          d.set(p.id, list.filter((m) => m));
        } catch {
          d.set(p.id, p.models);
        }
      }
      const rows = providers.map((p) => ({
        id: p.id,
        name: (PROVIDERS.find((q) => q.id === p.id) ?? {}).name ?? p.id,
        free: (PROVIDERS.find((q) => q.id === p.id) ?? {}).free ?? true,
        models: d.get(p.id) ?? p.models,
        used: counter.used(p.id),
        tokens: counter.tokensUsed(p.id),
        lastDay: counter.lastDay(p.id),
      }));
      return { providers: rows, totalUsed: providers.reduce((n, p) => n + counter.used(p.id), 0) };
    },
  };
}

// ---------------------------------------------------------------------------
// JSON schema check (lightweight; enough for the stage schemas used today)
// ---------------------------------------------------------------------------

/** Whether a parsed JSON value matches a simple stage schema. The stage schema is a plain object: { type?: "object"|"array", required?: string[], properties?: Record<string, { type?: string, enum?: any[] }> }. */
function matchesSchema(value, schema) {
  if (schema.type === "object" && (typeof value !== "object" || value === null || Array.isArray(value))) return false;
  if (schema.type === "array" && !Array.isArray(value)) return false;
  if (schema.required) {
    if (schema.type === "object") {
      for (const k of schema.required) if (!(k in value)) return false;
    }
  }
  if (schema.properties && schema.type === "object") {
    for (const [k, s] of Object.entries(schema.properties)) {
      if (k in value) {
        const v = value[k];
        if (s.type === "string" && typeof v !== "string") return false;
        if (s.type === "number" && typeof v !== "number") return false;
        if (s.type === "boolean" && typeof v !== "boolean") return false;
        if (s.enum && !s.enum.includes(v)) return false;
        if (s.type === "object" && (typeof v !== "object" || v === null || Array.isArray(v))) return false;
        if (s.type === "array" && !Array.isArray(v)) return false;
      }
    }
  }
  return true;
}

// ---------------------------------------------------------------------------
// Health digest for the pool
// ---------------------------------------------------------------------------

/** The pool's daily use, for health-digest. */
export function healthDigest(o = {}) {
  // health-digest already reads Groq and Gemini from run logs; the pool adds the new providers' counters
  // when they are on. This function is called by the Worker's health route and by the local collector.
  const kv = o.kv;
  const accountId = o.accountId;
  const providersOn = [];
  if (o.env?.GROQ_API_KEY) providersOn.push({ id: "groq", name: "Groq", free: true, limit: "1,000 req/day/model, 8,000 tokens/min/model", date: "2026-11-20" });
  if (o.env?.GEMINI_API_KEY) providersOn.push({ id: "gemini", name: "Gemini (free tier)", free: true, limit: "20 req/day/model, resets midnight Pacific", date: "2026-11-19" });
  if (o.ai || (accountId && o.accountToken)) providersOn.push({ id: "workers-ai", name: "Cloudflare Workers AI", free: true, limit: "10,000 Neurons/day, 300 req/min text gen; resets 00:00 UTC", date: "2026-11-28" });
  if (o.env?.CEREBRAS_API_KEY) providersOn.push({ id: "cerebras", name: "Cerebras (trial)", free: "trial", limit: "$5 one-time trial, 5 RPM, 30K uncached TPM, 1M tokens/day; expires 30 days", date: "2026-11-28" });
  if (o.env?.MISTRAL_API_KEY) providersOn.push({ id: "mistral", name: "Mistral (uncertain)", free: "uncertain", limit: "free API access uncertain; needs billing per current docs", date: "2026-11-28" });
  if (o.env?.OPENROUTER_API_KEY) providersOn.push({ id: "openrouter", name: "OpenRouter (free models)", free: true, limit: "20 req/min, 50 req/day (:free); 1,000/day after ≥$10 credits", date: "2026-11-28" });
  if (o.env?.SAMBANOVA_API_KEY) providersOn.push({ id: "sambanova", name: "SambaNova (free tier)", free: true, limit: "20 RPM, 20 req/day, 200,000 tokens/day per model", date: "2026-11-28" });
  return {
    providers: providersOn,
    note: "GitHub Models was retired 30 Jul 2026 and is not in the pool. Cerebras is a one-time trial, not a renewing free tier. Mistral free API access is uncertain per current docs.",
  };
}
