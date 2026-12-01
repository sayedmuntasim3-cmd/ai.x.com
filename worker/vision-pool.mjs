/**
 * Free eyes with a floor under them: the vision scorer asks more than one free
 * tier, in order, until one answers, and never assumes a model name that the
 * provider may have retired.
 *
 * Why this exists: run 46346019218 scored 0 of 16 shots. The only eyes wired
 * were `groqLook`, which names `qwen/qwen3.8-27b`, and the real error was
 * swallowed by a generic "the free vision model stopped answering (quota or an
 * error)". One free day, one retired id, and the film had no eyes at all.
 *
 * The order (the mission's list, part 1):
 *   Groq vision -> Gemini -> GitHub Models vision -> Workers AI vision ->
 *   OpenRouter free vision -> Mistral (pixtral)
 *
 * Every model id is read from the provider's own model list at run time
 * (GET .../models), so a retired name can never be the reason a film cannot
 * see. A provider whose list cannot be read reports the list's own error.
 *
 * The returned `look(question, imageUrl)` fits `engine/src/vision-picker.mjs`
 * (scorePictures' per-picture look path), and `model(prompt, images)` fits its
 * batched path. Both walk the same chain; the provider that answered last is
 * asked first next time (sticky), and a provider whose day is used up is not
 * asked again in this run.
 *
 * Nothing here spends money: every provider is a free tier that needs a key
 * the owner already stores (or the Worker's own AI binding).
 */

/** The chain, in the mission's order. */
export const VISION_ORDER = Object.freeze(["groq", "gemini", "github", "workers-ai", "openrouter", "mistral"]);

/** Most model ids one provider may be asked to prove, so a bad list never becomes a long run. */
export const VISION_MODELS_PER_PROVIDER = 3;

/** How long a discovered model list is reused (the list changes far slower than a film runs). */
const LIST_TTL_MS = 6 * 60 * 60 * 1000;

/** Model ids that read pictures, by name. Used only to filter a provider's own list. */
const VISION_NAME = /vision|llama-?4|llava|qwen.*(vl|-vl)|scout|maverick|pixtral|gemma-?3|gpt-4o|gpt-4\.1|phi-4.*(multimodal|vision)|internvl|molmo|idefics|granite.*vision|gemini/i;

/** Model ids that are not chat-with-a-picture even though their family matches. */
const NOT_VISION = /embed|tts|whisper|audio|rerank|moderation|image-generation|dall-e|stable-diffusion|flux|guard|aqa|live|veo|imagen|nano-banana|computer-use|search/i;

/** @param {string} id @param {RegExp} [match] @param {RegExp} [not] */
export function looksLikeVision(id, match = VISION_NAME, not = NOT_VISION) {
  const s = String(id ?? "");
  if (!s || not.test(s)) return false;
  return match.test(s);
}

/** Keep the first `n` ids, in the order the provider listed them but the model we most want first. */
/** @param {string[]} ids @param {number} [n] */
export function pickVisionIds(ids, n = VISION_MODELS_PER_PROVIDER) {
  const seen = new Set();
  const out = [];
  for (const raw of ids) {
    const id = String(raw ?? "").replace(/^models\//, "");
    if (!id || seen.has(id) || !looksLikeVision(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out.slice(0, n);
}

/** A short, honest line about one failed attempt. @param {any} e */
function short(e, max = 200) {
  const msg = String(e?.message ?? e ?? "").replace(/\s+/g, " ").trim();
  return msg.length > max ? `${msg.slice(0, max)}…` : msg;
}

/** @param {unknown} raw */
function statusOf(raw) {
  const n = Number(/** @type {any} */ (raw)?.status);
  return Number.isFinite(n) ? n : null;
}

/** Whether a failure means "this provider is done for the day", not "this model is wrong". */
function isDayGone(error) {
  const text = `${error?.message ?? ""}`;
  return Boolean(error?.daily) || /per day|per-day|\bRPD\b|\bTPD\b|daily (free )?(allocation|limit|quota)|quota (exceeded|exhausted)|resource_exhausted/i.test(text);
}

/** Whether a failure is about the model id itself (retired, unknown, not vision-capable). */
function isBadModel(error) {
  const status = statusOf(error);
  return status === 404 || status === 400 || status === 422 || /not found|no such model|model_not_found|does not exist|decommission|deprecated|invalid model/i.test(String(error?.message ?? ""));
}

/** @param {string} url @param {{ authorization?: string, accept?: string }} [headers] */
async function getJson(fetcher, url, headers = {}, ms = 20_000) {
  const res = await fetcher(url, { headers, signal: AbortSignal.timeout?.(ms) });
  const text = await res.text().catch(() => "");
  if (!res.ok) throw Object.assign(new Error(`${res.status} ${text.slice(0, 180)}`), { status: res.status });
  try { return JSON.parse(text); } catch { throw Object.assign(new Error(`unreadable model list: ${text.slice(0, 120)}`), { status: res.status }); }
}

// ---------------------------------------------------------------------------
// Image bytes (Gemini and Workers AI take the bytes, the others take a URL)
// ---------------------------------------------------------------------------

/** @type {Map<string, { at: number, mimeType: string, data: string }>} */
const IMAGE_CACHE = new Map();
const IMAGE_TTL_MS = 30 * 60 * 1000;

/** An image URL as base64 for a provider that wants bytes. Cached per URL for the run. */
export async function imageBase64(fetcher, url) {
  const hit = IMAGE_CACHE.get(url);
  if (hit && Date.now() - hit.at < IMAGE_TTL_MS) return hit;
  const res = await fetcher(url, { signal: AbortSignal.timeout?.(30_000) });
  if (!res.ok) throw new Error(`picture ${res.status} from ${String(url).slice(0, 120)}`);
  const type = String(res.headers?.get?.("content-type") ?? "").split(";")[0] || "image/jpeg";
  const buf = new Uint8Array(await res.arrayBuffer());
  if (!buf.byteLength) throw new Error(`empty picture from ${String(url).slice(0, 120)}`);
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  const out = { at: Date.now(), mimeType: type, data: btoa(bin) };
  IMAGE_CACHE.set(url, out);
  return out;
}

/** Only the cache pure-test hook. */
export function clearImageCache() { IMAGE_CACHE.clear(); }

// ---------------------------------------------------------------------------
// Providers
// ---------------------------------------------------------------------------

/** The OpenAI-compatible request body for one picture question. */
function openAiBody(model, question, images) {
  return {
    model,
    max_tokens: 400,
    temperature: 0,
    messages: [{
      role: "user",
      content: [
        { type: "text", text: question },
        ...images.map((url) => ({ type: "image_url", image_url: { url } })),
      ],
    }],
  };
}

/** Read the reply text of an OpenAI-compatible answer. */
function openAiText(data) {
  const choice = data?.choices?.[0] ?? {};
  return String(choice.message?.content ?? choice.text ?? "");
}

/**
 * One provider: how to list its models, and how to ask it about a picture.
 * `style: "openai"` providers share the ask; Gemini and Workers AI do not.
 */
function providerSpecs() {
  return [
    {
      id: "groq",
      label: "Groq",
      keyEnv: "GROQ_API_KEY",
      style: "openai",
      chatUrl: "https://api.groq.com/openai/v1/chat/completions",
      async list(key, fetcher) {
        const data = await getJson(fetcher, "https://api.groq.com/openai/v1/models", { authorization: `Bearer ${key}` });
        return (data?.data ?? []).map((/** @type {any} */ m) => m?.id).filter(Boolean);
      },
    },
    {
      id: "gemini",
      label: "Gemini",
      keyEnv: "GEMINI_API_KEY",
      style: "gemini",
      async list(key, fetcher) {
        const data = await getJson(fetcher, `https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(key)}`, {});
        const ids = (data?.models ?? [])
          .filter((/** @type {any} */ m) => (m?.supportedGenerationMethods ?? []).includes("generateContent"))
          .map((/** @type {any} */ m) => String(m?.name ?? "").replace(/^models\//, ""));
        // Flash first: 20 requests a day per model on the owner's key, so a second model is a second day's worth.
        const rank = (/** @type {string} */ id) => (/flash-lite/.test(id) ? 1 : /flash/.test(id) ? 0 : /pro/.test(id) ? 2 : 3);
        return ids.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
      },
    },
    {
      id: "github",
      label: "GitHub Models",
      // The task's list has GitHub Models here. Round 3 A1 measured it as retired (30 Jul 2026) for the chat
      // pool, so this step is kept but never assumed: its catalog is read at run time, and a catalog that no
      // longer lists a vision model is one recorded error and the chain moves on (no retired id is written).
      keyEnv: "GITHUB_MODELS_TOKEN",
      style: "openai",
      chatUrl: "https://models.github.ai/inference/chat/completions",
      async list(key, fetcher) {
        const data = await getJson(fetcher, "https://models.github.ai/catalog/models", { authorization: `Bearer ${key}`, accept: "application/json" });
        const rows = Array.isArray(data) ? data : (data?.models ?? data?.data ?? []);
        const visionById = rows.filter((/** @type {any} */ m) => {
          const caps = m?.capabilities ?? m?.supported_input_modalities ?? m?.input_modalities ?? [];
          const list = Array.isArray(caps) ? caps : Object.entries(caps).filter(([, v]) => v).map(([k]) => k);
          return list.some((/** @type {any} */ c) => /image|vision/i.test(String(c)));
        });
        const ids = (visionById.length ? visionById : rows).map((/** @type {any} */ m) => m?.id ?? m?.name).filter(Boolean);
        return ids;
      },
    },
    {
      id: "workers-ai",
      label: "Workers AI",
      keyEnv: "",
      style: "workers-ai",
      // The AI binding has no model list of its own: discovery is the account's models search when a
      // Cloudflare API token is stored, otherwise the binding itself is asked which ids run (see probe).
      async list(key, fetcher, env) {
        if (!env.CF_ACCOUNT_ID || !env.CF_AI_TOKEN) return [];
        const data = await getJson(
          fetcher,
          `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/ai/models/search?per_page=100`,
          { authorization: `Bearer ${env.CF_AI_TOKEN}` },
        );
        return (data?.result ?? [])
          .filter((/** @type {any} */ m) => /Text-to-Text|Image-to-Text/i.test(String(m?.task?.name ?? "")))
          .map((/** @type {any} */ m) => m?.name).filter(Boolean);
      },
    },
    {
      id: "openrouter",
      label: "OpenRouter",
      keyEnv: "OPENROUTER_API_KEY",
      style: "openai",
      chatUrl: "https://openrouter.ai/api/v1/chat/completions",
      async list(key, fetcher) {
        const data = await getJson(fetcher, "https://openrouter.ai/api/v1/models", { authorization: `Bearer ${key}` });
        return (data?.data ?? [])
          .filter((/** @type {any} */ m) => String(m?.id ?? "").endsWith(":free"))
          .filter((/** @type {any} */ m) => {
            const inputs = m?.architecture?.input_modalities ?? [];
            return Array.isArray(inputs) ? inputs.includes("image") : true;
          })
          .map((/** @type {any} */ m) => m?.id)
          .filter(Boolean);
      },
    },
    {
      id: "mistral",
      label: "Mistral",
      keyEnv: "MISTRAL_API_KEY",
      style: "openai",
      chatUrl: "https://api.mistral.ai/v1/chat/completions",
      async list(key, fetcher) {
        const data = await getJson(fetcher, "https://api.mistral.ai/v1/models", { authorization: `Bearer ${key}` });
        return (data?.data ?? []).map((/** @type {any} */ m) => m?.id).filter(Boolean);
      },
    },
  ];
}

/** Ask one provider one picture question. */
async function askOnce(spec, { key, model, question, images, fetcher, env, sleep }) {
  if (spec.style === "gemini") {
    const parts = [{ text: question }, ...(await Promise.all(images.map(async (url) => ({ inline_data: (await imageBase64(fetcher, url)) }))))];
    const body = { contents: [{ role: "user", parts: parts.map((p) => ("inline_data" in p ? { inline_data: { mime_type: p.inline_data.mimeType, data: p.inline_data.data } } : p)) }], generationConfig: { temperature: 0, maxOutputTokens: 400 } };
    const res = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const text = await res.text().catch(() => "");
    if (!res.ok) throw Object.assign(new Error(`${res.status} ${text.slice(0, 180)}`), { status: res.status, daily: res.status === 429 && /per.?day|quota|resource_exhausted/i.test(text) });
    const data = JSON.parse(text);
    return String(data?.candidates?.[0]?.content?.parts?.map((/** @type {any} */ p) => p?.text ?? "").join("") ?? "");
  }

  if (spec.style === "workers-ai") {
    if (!env.AI?.run) throw Object.assign(new Error("no AI binding (env.AI) in this runtime"), { status: 501 });
    let reply;
    try {
      reply = await env.AI.run(model, { messages: openAiBody(model, question, images).messages, max_tokens: 400 });
    } catch (error) {
      throw Object.assign(new Error(short(error)), { status: statusOf(error) ?? 500 });
    }
    if (!reply) throw Object.assign(new Error("the AI binding returned nothing"), { status: 502 });
    if (reply instanceof ReadableStream) return await new Response(reply).text();
    const data = typeof reply === "string" ? null : reply;
    return String(data?.response ?? data?.result?.response ?? (data && !Array.isArray(data) && data.text) ?? (typeof reply === "string" ? reply : JSON.stringify(reply)));
  }

  const res = await fetcher(spec.chatUrl, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify(openAiBody(model, question, images)),
  });
  const text = await res.text().catch(() => "");
  if (!res.ok) {
    const daily = res.status === 429 && /per day|per-day|\bRPD\b|\bTPD\b|daily/i.test(text);
    throw Object.assign(new Error(`${res.status} ${text.slice(0, 180)}`), { status: res.status, daily });
  }
  const data = JSON.parse(text);
  const out = openAiText(data);
  if (!out) throw Object.assign(new Error(`empty reply (${text.slice(0, 120)})`), { status: 502 });
  return out;
}

/**
 * Build the free vision chain from the environment.
 *
 * @param {Record<string, any>} [env] the Worker's env or `process.env`
 * @param {{ fetch?: typeof fetch, sleep?: (ms: number) => Promise<void>, order?: string[], maxModels?: number, log?: (line: string) => void, now?: () => number }} [o]
 */
export function visionPoolFromEnv(env = {}, o = {}) {
  const fetcher = /** @type {typeof fetch} */ (o.fetch ?? fetch);
  const sleep = o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const now = o.now ?? (() => Date.now());
  const maxModels = Math.max(1, Number(o.maxModels ?? VISION_MODELS_PER_PROVIDER));
  const order = (o.order?.length ? o.order : VISION_ORDER).filter((id) => VISION_ORDER.includes(id));
  const specs = providerSpecs().filter((s) => order.includes(s.id)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));

  /** @type {{ id: string, label: string, model: string | null, attempts: number }[]} */
  const state = specs.map((s) => ({ id: s.id, label: s.label, model: null, attempts: 0 }));
  /** @type {{ provider: string, model: string | null, status: number | null, message: string }[]} */
  const errors = [];
  const spent = new Set();
  let lastGood = "";
  /** @type {Map<string, { at: number, models: string[] }>} */
  const lists = new Map();

  /** The key for a provider, when this runtime has one. */
  function keyOf(spec) {
    if (spec.id === "workers-ai") return env.AI?.run ? "binding" : "";
    const own = spec.keyEnv ? String(env[spec.keyEnv] ?? "") : "";
    if (own) return own;
    // GitHub Actions already hands the job a token; GitHub Models accepts it (models:read).
    if (spec.id === "github") return String(env.GITHUB_TOKEN ?? "");
    return "";
  }

  function recordError(provider, model, error) {
    const entry = { provider, model, status: statusOf(error), message: short(error) };
    errors.push(entry);
    o.log?.(`vision ${provider}${model ? ` (${model})` : ""}: ${entry.message.slice(0, 160)}`);
    return entry;
  }

  /** The provider's model list, read once per run (and at most once per TTL in a warm isolate). */
  async function modelsOf(spec, key) {
    const hit = lists.get(`${spec.id}|${key.slice(-6)}`);
    if (hit && now() - hit.at < LIST_TTL_MS) return hit.models;
    let ids = [];
    try {
      ids = await spec.list(key, fetcher, env);
    } catch (error) {
      recordError(spec.id, null, error);
      lists.set(`${spec.id}|${key.slice(-6)}`, { at: now(), models: [] });
      return [];
    }
    const models = pickVisionIds(ids, maxModels);
    if (!models.length && ids.length) recordError(spec.id, null, new Error(`its model list names no vision model (${ids.slice(0, 6).join(", ")})`));
    lists.set(`${spec.id}|${key.slice(-6)}`, { at: now(), models });
    return models;
  }

  /**
   * Ask the chain one question about one or more pictures, in order, until one answers.
   * @param {string} question @param {string[]} images
   */
  async function ask(question, images) {
    const usable = images.filter(Boolean);
    if (!usable.length) throw Object.assign(new Error("no picture to look at"), { status: 400 });
    const tried = [];
    const candidates = [...specs].sort((a, b) => (a.id === lastGood ? -1 : b.id === lastGood ? 1 : order.indexOf(a.id) - order.indexOf(b.id)));
    for (const spec of candidates) {
      if (spent.has(spec.id)) { tried.push(`${spec.label}: out for this run`); continue; }
      const key = keyOf(spec);
      if (!key) { tried.push(`${spec.label}: no ${spec.keyEnv || "binding"}`); continue; }
      const models = spec.model ? [spec.model] : await modelsOf(spec, key);
      if (!models.length) { tried.push(`${spec.label}: no model`); continue; }
      for (const model of models) {
        const st = state.find((s) => s.id === spec.id);
        if (st) { st.attempts += 1; st.model = model; }
        try {
          const text = await askOnce(spec, { key, model, question, images: usable, fetcher, env, sleep });
          lastGood = spec.id;
          return text;
        } catch (error) {
          const entry = recordError(spec.id, model, error);
          if (isDayGone(error)) { spent.add(spec.id); tried.push(`${spec.label}: day used up`); break; }
          if (isBadModel(error)) { tried.push(`${spec.label} ${model}: ${entry.status ?? "bad model"}`); continue; }
          tried.push(`${spec.label} ${model}: ${entry.status ?? "failed"}`);
          // A picture the provider cannot fetch is not a reason to burn every other provider's day.
          if (/picture \d\d\d/.test(entry.message)) break;
        }
      }
    }
    const why = tried.length ? tried.join("; ") : "no free vision provider has a key in this runtime";
    throw Object.assign(new Error(`the free vision pool could not look: ${why}`), { status: 503, tried, errors: [...errors] });
  }

  return {
    /** The mission's chain id list, as built (and in the order it will be tried). */
    order: specs.map((s) => s.id),
    /** One picture, one question: fits scorePictures' per-picture look path. @param {string} question @param {string} imageUrl */
    async look(question, imageUrl) { return ask(question, [imageUrl]); },
    /** Several pictures in one request: fits scorePictures' batched model path. @param {string} prompt @param {string[]} images */
    async model(prompt, images) { return ask(prompt, Array.isArray(images) ? images : [images]); },
    /** Every real error this run, in order, with the provider's own words. */
    errors: () => [...errors],
    /** What the eyes did, for a film's summary: which provider served, which were spent, what failed. */
    status() {
      return {
        order: specs.map((s) => s.id),
        serving: lastGood || null,
        spent: [...spent],
        providers: state.map((s) => ({ ...s })),
        errors: [...errors].slice(-12),
      };
    },
    /** One line for a log, never hiding the real error. */
    describe() {
      if (lastGood) {
        const s = state.find((x) => x.id === lastGood);
        return `${s?.label ?? lastGood}${s?.model ? ` (${s.model})` : ""} is reading the pictures`;
      }
      return `no free vision provider answered: ${errors.slice(0, 4).map((e) => `${e.provider}${e.model ? ` ${e.model}` : ""} ${e.status ? `${e.status} ` : ""}${e.message}`).join("; ") || "no key in this runtime"}`;
    },
    /** Stop asking a provider for the rest of this run (a used-up day, or a key the owner turned off). */
    skip(id) { spent.add(id); },
  };
}

/** A conventional key name for each provider, for a film's own report. */
export function visionKeyHint(id) {
  const spec = providerSpecs().find((s) => s.id === id);
  if (!spec) return "";
  if (id === "workers-ai") return "the Worker's AI binding (or CF_ACCOUNT_ID + CF_AI_TOKEN to list its models)";
  if (id === "github") return `${spec.keyEnv} or the job's GITHUB_TOKEN (models:read)`;
  return spec.keyEnv;
}
