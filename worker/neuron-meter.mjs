/**
 * The no-cost guard for Cloudflare Workers AI: every call that runs on the account's own models (the own
 * brain in worker/brain-pool.mjs, the drawings in worker/illustrate.mjs) books its Neurons here first.
 *
 * Why: Workers AI gives 10,000 Neurons a day free (resets 00:00 UTC). On the free plan a call past that only
 * fails; on Workers Paid it is billed ($0.011 per 1,000). This code cannot see which plan the account is on,
 * so it never lets the day pass a cap below the free allowance, and a call it cannot price is refused.
 * Prices: developers.cloudflare.com/workers-ai/platform/pricing, read 17 Dec 2026.
 *
 * Storage: one small R2 object per booking, under neurons/<UTC day>/, with the Neurons in its metadata. The
 * day's use is the sum of that folder, so two calls at once never overwrite each other's count. A booking is
 * made at the worst case before the call and corrected to the measured size after it; a call that fails keeps
 * its worst-case booking (the safe side).
 */

/** The day's hard cap, under the free 10,000 with room for estimates and calls that book at the same moment. */
export const NEURON_CAP = 8500;
/** Of the cap, the most the brain may book, so the drawings (the films' pictures) always keep the rest. */
export const BRAIN_SHARE = 4000;
/** Characters per token, rounded down so a count errs on the large side. */
const CHARS_PER_TOKEN = 3.5;

/** Neurons per million tokens [input, output] for the text models the pool may call. */
export const TEXT_RATES = /** @type {Record<string, [number, number]>} */ ({
  "@cf/openai/gpt-oss-120b": [31818, 68182],
  "@cf/openai/gpt-oss-20b": [18182, 27273],
  "@cf/qwen/qwen3-30b-a3b-fp8": [4625, 30475],
  "@cf/meta/llama-3.1-8b-instruct": [25608, 75147],
});

/** Tokens in a text, on the large side. @param {string} text */
export function tokensOf(text) {
  return Math.ceil(String(text ?? "").length / CHARS_PER_TOKEN);
}

/**
 * Neurons for one text call, or Infinity for a model with no known price (refused).
 * @param {string} model @param {number} inTokens @param {number} outTokens
 */
export function textNeurons(model, inTokens, outTokens) {
  const r = TEXT_RATES[model];
  if (!r) return Infinity;
  return Math.ceil((Math.max(0, inTokens) * r[0] + Math.max(0, outTokens) * r[1]) / 1e6);
}

/** 512x512 tiles that cover a frame. @param {number} w @param {number} h */
const tiles = (w, h) => Math.ceil(w / 512) * Math.ceil(h / 512);

/**
 * Neurons for one drawing, or Infinity for a model with no known price (refused).
 * @param {string} model @param {number} width @param {number} height @param {boolean} [reference]
 */
export function imageNeurons(model, width, height, reference = false) {
  if (model === "@cf/black-forest-labs/flux-2-klein-4b") return Math.ceil(tiles(width, height) * 26.05 + (reference ? tiles(1024, 1024) * 5.37 : 0));
  // schnell is called with its own default size (1024x1024) and 8 steps (worker/illustrate.mjs).
  if (model === "@cf/black-forest-labs/flux-1-schnell") return Math.ceil(tiles(1024, 1024) * 4.8 + 8 * 9.6);
  if (model === "@cf/black-forest-labs/flux-2-klein-9b") {
    const mp = (width * height) / (1024 * 1024);
    return Math.ceil(1363.64 + Math.max(0, Math.ceil(mp) - 1) * 181.82 + (reference ? 181.82 : 0));
  }
  return Infinity;
}

/** The UTC day as YYYY-MM-DD. @param {number} ms */
export function utcDay(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * A meter on an R2 bucket (env.FILMS). kind is "brain" or "draw".
 * @param {{ list: Function, put: Function }} bucket
 * @param {{ now?: () => number, cap?: number, brainShare?: number }} [o]
 */
export function neuronMeter(bucket, o = {}) {
  const now = o.now ?? Date.now;
  // A setting can only lower the caps, never raise them past the free allowance.
  const cap = Math.min(NEURON_CAP, Math.max(0, Number(o.cap ?? NEURON_CAP) || 0));
  const brainShare = Math.min(BRAIN_SHARE, cap, Math.max(0, Number(o.brainShare ?? BRAIN_SHARE) || 0));
  /** @returns {Promise<{ total: number, brain: number }>} */
  async function used() {
    const prefix = `neurons/${utcDay(now())}/`;
    let total = 0, brain = 0, cursor;
    for (let page = 0; page < 20; page += 1) {
      const res = await bucket.list({ prefix, cursor, include: ["customMetadata"], limit: 1000 });
      for (const obj of res?.objects ?? []) {
        const n = Number(obj?.customMetadata?.n) || 0;
        total += n;
        if (String(obj.key).slice(prefix.length).startsWith("brain-")) brain += n;
      }
      if (!res?.truncated) break;
      cursor = res.cursor;
    }
    return { total, brain };
  }
  return {
    cap,
    brainShare,
    used,
    /**
     * Book n Neurons before a call. ok false: the call must not run (the day's free share is used).
     * @param {number} n @param {"brain" | "draw"} kind
     */
    async reserve(n, kind) {
      if (!Number.isFinite(n) || n <= 0) return { ok: false, reason: "no known price", used: null };
      const u = await used();
      if (u.total + n > cap) return { ok: false, reason: `the day's free share is used (${u.total} of ${cap} Neurons)`, used: u };
      if (kind === "brain" && u.brain + n > brainShare) return { ok: false, reason: `the brain's free share is used (${u.brain} of ${brainShare} Neurons)`, used: u };
      const key = `neurons/${utcDay(now())}/${kind}-${now()}-${Math.random().toString(36).slice(2, 10)}`;
      await bucket.put(key, "", { customMetadata: { n: String(Math.ceil(n)) } });
      return { ok: true, key, used: u };
    },
    /** Correct a booking to the measured size (never below zero). @param {string} key @param {number} n */
    async settle(key, n) {
      if (!key || !Number.isFinite(n)) return;
      await bucket.put(key, "", { customMetadata: { n: String(Math.max(0, Math.ceil(n))) } });
    },
  };
}

/** An in-memory bucket with the same list/put shape, for tests and local runs. */
export function memoryBucket() {
  const items = /** @type {Map<string, Record<string, string>>} */ (new Map());
  return {
    items,
    async put(/** @type {string} */ key, /** @type {any} */ _v, /** @type {any} */ opts) { items.set(key, { ...(opts?.customMetadata ?? {}) }); },
    async list(/** @type {any} */ q) {
      const objects = [...items].filter(([k]) => k.startsWith(q?.prefix ?? "")).map(([key, customMetadata]) => ({ key, customMetadata }));
      return { objects, truncated: false };
    },
  };
}
