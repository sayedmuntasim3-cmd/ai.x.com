/**
 * W20d: the picture search in lanes. Limits belong to PROVIDERS (Pexels 200 an hour = one slot every 18 s once its burst of
 * 199 is spent; Pixabay 100 a minute), so one query that asks both waited for the slowest and 12 workers queued behind it:
 * run 48689862552 spent 33 minutes in this stage. Here every provider has its own lane and runs at once, a slow provider is
 * asked only when the fast lanes found too little, and near-identical queries share one search.
 */

const STOP = new Set(["a", "an", "the", "of", "in", "on", "at", "to", "and", "or", "with", "for", "from", "by", "is", "are", "was", "were", "view", "shot", "footage", "video", "image", "photo", "stock"]);

/** A word reduced to a plain stem ("walkways" -> "walkway", "collapsing" -> "collaps", "collapsed" -> "collaps"). @param {string} w */
export function stem(w) {
  let s = w;
  if (s.length > 5 && s.endsWith("ing")) s = s.slice(0, -3);
  else if (s.length > 4 && s.endsWith("ed")) s = s.slice(0, -2);
  else if (s.length > 4 && s.endsWith("ies")) s = `${s.slice(0, -3)}y`;
  else if (s.length > 3 && s.endsWith("s") && !s.endsWith("ss")) s = s.slice(0, -1);
  if (s.length > 4 && s.endsWith("e")) s = s.slice(0, -1);
  return s;
}

/** The same words after stop-words and stemming, in a fixed order: two queries with the same key ask the same thing. @param {string} query */
export function canonicalQuery(query) {
  const words = String(query ?? "").toLowerCase().replace(/[^a-z0-9\s]+/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w)).map(stem);
  return [...new Set(words)].sort().join(" ");
}

/** Seconds between two requests a provider allows once its burst is spent. @param {{ rate: { capacity: number, windowSeconds: number } }} p */
export const intervalSeconds = (p) => (p.rate.capacity > 0 ? p.rate.windowSeconds / p.rate.capacity : 0);

/** Providers slower than this many seconds a request are the slow lane (Pexels 18 s; the rest are under 3 s). */
export const SLOW_SECONDS = 5;

/**
 * One search across providers in lanes. `fetchShot(providers, wait)` is fetchShotMedia bound to its deps.
 * Fast providers each run in their own lane at once; the slow ones are asked only when the fast lanes returned fewer than
 * `enough` candidates, and then only for a slot that is free within `slowWaitMs` (never a queue behind it).
 * Candidates keep fetchShotMedia's order: layer first, then the providers' order.
 * @param {any[]} providers @param {(providers: any[], maxWaitMs: number) => Promise<{ candidates: any[] }>} fetchShot
 * @param {{ enough?: number, slowWaitMs?: number, fastWaitMs?: number }} [o]
 */
export async function laneSearch(providers, fetchShot, o = {}) {
  const enough = o.enough ?? 6;
  const fast = providers.filter((p) => intervalSeconds(p) < SLOW_SECONDS);
  const slow = providers.filter((p) => intervalSeconds(p) >= SLOW_SECONDS);
  if (!fast.length) return (await fetchShot(providers, o.fastWaitMs ?? 900_000)).candidates;
  const lanes = await Promise.all(fast.map((p) => fetchShot([p], o.fastWaitMs ?? 900_000).then((r) => r.candidates, () => [])));
  let lists = fast.map((p, i) => ({ p, list: lanes[i] }));
  const have = new Set(lists.flatMap((x) => x.list.map((c) => c?.id)).filter(Boolean));
  if (slow.length && have.size < enough) {
    const more = await Promise.all(slow.map((p) => fetchShot([p], o.slowWaitMs ?? 20_000).then((r) => r.candidates, () => [])));
    lists = lists.concat(slow.map((p, i) => ({ p, list: more[i] })));
  }
  const order = new Map(providers.map((p, i) => [p, i]));
  lists.sort((a, b) => (a.list[0]?.layer ?? a.p.layer) - (b.list[0]?.layer ?? b.p.layer) || /** @type {number} */ (order.get(a.p)) - /** @type {number} */ (order.get(b.p)));
  const seen = new Set();
  const out = [];
  for (const { list } of lists) for (const c of list) if (c?.id && !seen.has(c.id)) { seen.add(c.id); out.push(c); }
  return out;
}
