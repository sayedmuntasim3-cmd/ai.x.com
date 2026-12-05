/**
 * The brain plug: which model writes the films, chosen from the deployment's
 * settings (Cloudflare vars and secrets, or the environment of the local
 * runner). Kept apart from worker/index.mjs so it runs and is tested in Node.
 *
 *   BRAIN           "local" | "groq" | "claude" | "gemini"; unset: the first free one configured (local,
 *                   then groq, then gemini). The paid brain (claude) is never chosen unless BRAIN names
 *                   it. A groq brain needs only GROQ_API_KEY: a film finishes on free Groq alone, and
 *                   Gemini is an optional fallback taken only when Groq cannot (GROQ_FALLBACK=off: never).
 *   local           BRAIN_URL (the owner's Ollama, llama.cpp, vLLM or LM Studio, reachable from
 *                   where the run happens), BRAIN_MODEL, optional BRAIN_KEY (secret),
 *                   BRAIN_API ("ollama" | "openai"; guessed from the URL), BRAIN_CONTEXT (tokens,
 *                   default 32768), BRAIN_MAX_OUTPUT (tokens), BRAIN_VISION ("true" when the
 *                   model can see pictures), BRAIN_PRICE_INPUT / BRAIN_PRICE_OUTPUT (US dollars per
 *                   million tokens, for a paid OpenAI-compatible service; default 0)
 *   claude          ANTHROPIC_API_KEY (secret), MODEL, ANTHROPIC_BASE_URL
 *   gemini          GEMINI_API_KEY (secret, free tier), GEMINI_MODEL, GEMINI_SEARCH ("off": no
 *                   Google Search; research through the code desk; Phase 0 arm B); with GROQ_API_KEY
 *                   (secret, free) Groq takes the calls that fit its limit first (GROQ=off: never)
 *
 * The free brain comes first when it is set up: the owner does not want to
 * depend on paid APIs (docs/VISION.md, master list item 4). Gemini is used
 * only when its key is set; Claude only when BRAIN=claude asks for it.
 */
import { anthropicModel } from "./anthropic.mjs";
import { localBrain } from "./local-brain.mjs";
import { freeBrainPool } from "./brain-pool.mjs";

/** @typedef {import("../engine/src/film-run.mjs").Model} Model */
/** @typedef {"local" | "groq" | "claude" | "gemini" | "pool"} BrainKind */

const KINDS = /** @type {const} */ (["local", "groq", "claude", "gemini", "pool"]);
/** The brains chosen without BRAIN, in this order: never a paid one. Local first, then the pool. */
const FREE_KINDS = /** @type {const} */ (["local", "pool"]);

/** @param {Record<string, any>} env */
const groqReady = (env) => Boolean(env.GROQ_API_KEY) && String(env.GROQ ?? "").toLowerCase() !== "off";

/** @param {unknown} v */
const num = (v) => {
  const n = Number(v);
  return v !== undefined && v !== null && v !== "" && Number.isFinite(n) && n >= 0 ? n : undefined;
};

/**
 * Which brain the settings choose, or why none can be used.
 * @param {Record<string, any>} env
 * @returns {{ ok: true, kind: BrainKind } | { ok: false, error: string }}
 */
export function chooseBrain(env) {
  const asked = String(env.BRAIN ?? "").trim().toLowerCase();
  if (asked && !KINDS.includes(/** @type {BrainKind} */ (asked))) return { ok: false, error: `BRAIN is "${asked}"; it must be local, groq, claude or gemini.` };
  const groqOn = Boolean(env.GROQ_API_KEY) && String(env.GROQ ?? "").toLowerCase() !== "off";
  const geminiOn = Boolean(env.GEMINI_API_KEY) && String(env.GROQ_FALLBACK ?? "").toLowerCase() !== "off";
  const workersAiOn = Boolean(env.AI) || (env.accountId && env.accountToken);
  const ready = {
    local: env.BRAIN_URL && env.BRAIN_MODEL ? null : !env.BRAIN_URL ? "the local brain needs BRAIN_URL (its server address)" : "the local brain needs BRAIN_MODEL (for example qwen3:32b)",
    groq: groqOn ? null : (env.GROQ_API_KEY ? "Groq is turned off (GROQ=off); set it so it is not off." : "Groq needs the GROQ_API_KEY secret (free)."),
    claude: env.ANTHROPIC_API_KEY ? null : "Claude needs the ANTHROPIC_API_KEY secret",
    gemini: env.GEMINI_API_KEY ? null : "Gemini needs the GEMINI_API_KEY secret",
    pool: (groqOn || geminiOn || workersAiOn || env.CEREBRAS_API_KEY || env.MISTRAL_API_KEY || env.OPENROUTER_API_KEY || env.SAMBANOVA_API_KEY) ? null : "the free brain pool needs at least one free provider key or binding (GROQ_API_KEY, GEMINI_API_KEY, CEREBRAS_API_KEY, MISTRAL_API_KEY, OPENROUTER_API_KEY, SAMBANOVA_API_KEY, or the Workers AI ai binding)",
  };
  if (asked && asked !== "pool") {
    const why = ready[/** @type {BrainKind} */ (asked)];
    return why ? { ok: false, error: `BRAIN is "${asked}", but ${why}.` } : { ok: true, kind: /** @type {BrainKind} */ (asked) };
  }
  if (asked === "pool") {
    const why = ready.pool;
    return why ? { ok: false, error: `BRAIN is "pool", but ${why}.` } : { ok: true, kind: "pool" };
  }
  // Without BRAIN only a free brain is chosen; the paid one (Claude) runs only when BRAIN=claude names it.
  for (const kind of FREE_KINDS) if (!ready[kind]) return { ok: true, kind };
  if (!ready.claude) return { ok: false, error: "Only the paid brain (Claude) is set up. It is never chosen automatically: set BRAIN=claude to use it, or set up a free brain (BRAIN_URL and BRAIN_MODEL for the local brain, or a free provider for the pool: GROQ_API_KEY, GEMINI_API_KEY, CEREBRAS_API_KEY, MISTRAL_API_KEY, OPENROUTER_API_KEY, SAMBANOVA_API_KEY, or the Workers AI ai binding)." };
  return { ok: false, error: "No brain is connected. Set up the free local brain (BRAIN_URL and BRAIN_MODEL, docs/BRAIN.md), a free provider for the pool, or an ANTHROPIC_API_KEY." };
}

/**
 * The brain the settings choose.
 * @param {Record<string, any>} env
 * @param {{ fetch?: typeof fetch }} [o]
 * @returns {{ ok: true, kind: BrainKind, model: Model } | { ok: false, error: string }}
 */
export function brainFromEnv(env, o = {}) {
  const chosen = chooseBrain(env);
  if (!chosen.ok) return chosen;
  if (chosen.kind === "claude") return { ok: true, kind: "claude", model: anthropicModel({ apiKey: env.ANTHROPIC_API_KEY, model: env.MODEL || "claude-opus-5-5", baseURL: env.ANTHROPIC_BASE_URL || undefined, ...(o.fetch ? { fetch: o.fetch } : {}) }) };
  if (chosen.kind === "local") {
    const api = String(env.BRAIN_API ?? "").toLowerCase();
    const input = num(env.BRAIN_PRICE_INPUT) ?? 0;
    const output = num(env.BRAIN_PRICE_OUTPUT) ?? 0;
    return {
      ok: true,
      kind: "local",
      model: localBrain({
        url: String(env.BRAIN_URL),
        model: String(env.BRAIN_MODEL),
        api: api === "ollama" || api === "openai" ? api : undefined,
        apiKey: env.BRAIN_KEY || undefined,
        vision: String(env.BRAIN_VISION ?? "").toLowerCase() === "true",
        contextTokens: num(env.BRAIN_CONTEXT),
        maxOutputTokens: num(env.BRAIN_MAX_OUTPUT),
        price: { input, output, cacheRead: input, cacheWrite: input },
        ...(o.fetch ? { fetch: o.fetch } : {}),
      }),
    };
  }
  // The free brain pool: every free brain call goes through it (Groq, Gemini pool, Workers AI, Cerebras,
  // Mistral, OpenRouter :free, SambaNova; each only when its key/env exists). BRAIN=groq or BRAIN=gemini
  // pins that provider inside the same pool instead of the whole chain.
  if (chosen.kind === "groq" || chosen.kind === "gemini" || chosen.kind === "pool") {
    const prefer = chosen.kind === "groq" ? "groq" : chosen.kind === "gemini" ? "gemini" : undefined;
    return {
      ok: true,
      kind: "pool",
      model: freeBrainPool({
        env,
        fetch: o.fetch,
        sleep: o.sleep,
        now: o.now,
        log: o.log,
        kv: o.kv,
        ai: o.ai,
        accountId: o.accountId,
        accountToken: o.accountToken,
        preferProvider: prefer,
        localBrain: env.BRAIN_URL && env.BRAIN_MODEL ? { url: env.BRAIN_URL, model: env.BRAIN_MODEL, apiKey: env.BRAIN_KEY } : undefined,
      }),
    };
  }
  return { ok: false, error: `Unknown brain kind.` };
}

/**
 * What /api/health shows about the brain: its kind, model and what it can
 * do. Never a key, and never the local brain's address.
 * @param {Record<string, any>} env
 */
export function brainHealth(env) {
  const b = brainFromEnv(env);
  if (!b.ok) return { connected: false, error: b.error };
  const caps = b.model.capabilities ?? {};
  const free = b.model.price?.input === 0 && b.model.price?.output === 0;
  const providers = [];
  if (env.GROQ_API_KEY && String(env.GROQ ?? "").toLowerCase() !== "off") providers.push("Groq");
  if (env.GEMINI_API_KEY && String(env.GROQ_FALLBACK ?? "").toLowerCase() !== "off") providers.push("Gemini");
  if (env.CEREBRAS_API_KEY) providers.push("Cerebras");
  if (env.MISTRAL_API_KEY) providers.push("Mistral");
  if (env.OPENROUTER_API_KEY) providers.push("OpenRouter (:free)");
  if (env.SAMBANOVA_API_KEY) providers.push("SambaNova");
  if (env.AI) providers.push("Workers AI");
  const model = b.kind === "pool" ? `zupona-free-brain-pool (${providers.join(", ") || "no provider"})` : b.model.name;
  return {
    connected: true,
    kind: b.kind,
    model,
    seesPictures: caps.vision !== false,
    searchesWeb: caps.webSearch !== false,
    ...(caps.contextTokens ? { contextTokens: caps.contextTokens } : {}),
    ...(caps.maxOutputTokens ? { maxOutputTokens: caps.maxOutputTokens } : {}),
    pricing: b.kind === "local" ? (free ? "free (runs on your own machine)" : "metered at BRAIN_PRICE_INPUT / BRAIN_PRICE_OUTPUT") : b.kind === "claude" ? "paid per token (Claude API)" : "free tier (daily limits apply)",
  };
}
