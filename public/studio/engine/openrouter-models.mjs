/**
 * OpenRouter free model picker (BIG-7 Part 4): pick a live free model slug from
 * OpenRouter's /models list at run time, instead of hard-coding one that may
 * have been retired. Free only: only models whose pricing is 0 for both prompt
 * and completion are considered.
 *
 * Pure: the network call is injected, so the picker is testable without a key.
 */

/**
 * @typedef {{ id: string, pricing?: { prompt?: string, completion?: string } | null }} OpenRouterModel
 */

/**
 * Filter OpenRouter's model list to the free ones (prompt and completion price 0).
 * @param {OpenRouterModel[]} models
 * @returns {OpenRouterModel[]}
 */
export function freeModels(models) {
  return (models ?? []).filter((m) => {
    const p = m?.pricing;
    if (!p) return false;
    const prompt = Number(p.prompt);
    const completion = Number(p.completion);
    return Number.isFinite(prompt) && Number.isFinite(completion) && prompt === 0 && completion === 0;
  });
}

/**
 * Pick one free model slug. Prefers models whose id contains a hint (e.g. a
 * known-good family), then falls back to the first free model. Returns null
 * when no free model is available.
 * @param {OpenRouterModel[]} models
 * @param {{ prefer?: string[] }} [o]
 * @returns {string | null}
 */
export function pickFreeModel(models, o = {}) {
  const free = freeModels(models);
  if (!free.length) return null;
  const prefer = o.prefer ?? [];
  for (const hint of prefer) {
    const found = free.find((m) => String(m.id).toLowerCase().includes(String(hint).toLowerCase()));
    if (found) return found.id;
  }
  return free[0].id;
}

/**
 * Fetch the model list from OpenRouter and pick a free slug. Inject `fetch` for
 * tests. Returns { ok, slug, count, freeCount, error }.
 * @param {{ fetch?: typeof fetch, apiKey?: string, prefer?: string[] }} [o]
 */
export async function pickLiveFreeModel(o = {}) {
  const fetchFn = o.fetch ?? fetch;
  const headers = o.apiKey ? { Authorization: `Bearer ${o.apiKey}` } : undefined;
  try {
    const res = await fetchFn("https://openrouter.ai/api/v1/models", { headers });
    if (!res.ok) return { ok: false, slug: null, count: 0, freeCount: 0, error: `HTTP ${res.status}` };
    const body = await res.json();
    const models = Array.isArray(body?.data) ? body.data : [];
    const slug = pickFreeModel(models, { prefer: o.prefer });
    return { ok: slug !== null, slug, count: models.length, freeCount: freeModels(models).length, error: slug ? null : "no free model in the list" };
  } catch (e) {
    const err = /** @type {any} */ (e);
    return { ok: false, slug: null, count: 0, freeCount: 0, error: String(err?.message ?? err).slice(0, 200) };
  }
}
