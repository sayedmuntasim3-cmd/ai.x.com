/**
 * Facts for a topic from inside a browser: the pack kept with the studio when there is one, else a small pack read live
 * from Wikipedia (free, no key, answers any page). The film run opens far more (local/fact-pack.mjs); this is enough to
 * catch a wrong date or toll in a draft before it is recorded.
 */
import { buildFactPack, factWords } from "./fact-pack.mjs";

/** The entry whose subject or alias the topic names. @template {{ subject: string, aliases?: string[], slug?: string }} T @param {string} topic @param {T[]} list @returns {T | null} */
export function seedTopicFor(topic, list) {
  const t = ` ${String(topic ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
  if (t.trim().length < 4) return null;
  const hits = list.map((x) => ({ x, name: [x.subject, ...(x.aliases ?? [])].map((n) => n.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()).filter((n) => t.includes(` ${n} `)).sort((a, b) => b.length - a.length)[0] ?? "" })).filter((h) => h.name);
  return hits.sort((a, b) => b.name.length - a.name.length)[0]?.x ?? null;
}

/**
 * @param {{ topic: string, base: string, fetch: (url: string) => Promise<any> }} o `base` is where the studio serves its packs
 * @returns {Promise<{ pack: any, live: boolean, error: string }>}
 */
export async function lookupPack(o) {
  const json = async (/** @type {string} */ u) => { const r = await o.fetch(u); if (!r.ok) throw new Error(`http ${r.status}`); return r.json(); };
  const topic = String(o.topic ?? "").trim();
  if (topic.length < 4) return { pack: null, live: false, error: "no topic" };
  try {
    const seed = seedTopicFor(topic, (await json(`${o.base}/fact-sources.json`)).topics ?? []);
    const slug = seed?.slug ?? topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return { pack: await json(`${o.base}/${slug}.json`), live: false, error: "" };
  } catch { /* no kept pack: read it live */ }
  try {
    const api = (/** @type {Record<string, string>} */ q) => json(`https://en.wikipedia.org/w/api.php?${new URLSearchParams({ action: "query", format: "json", formatversion: "2", origin: "*", ...q })}`);
    const key = factWords(topic);
    const hits = ((await api({ list: "search", srsearch: topic, srlimit: "4" })).query?.search ?? []).filter((/** @type {any} */ h) => key.filter((k) => factWords(`${h.title} ${h.snippet}`).includes(k)).length >= Math.ceil(key.length * 0.6)).slice(0, 2);
    const pages = [];
    for (const h of hits) {
      const p = (await api({ prop: "extracts", explaintext: "1", titles: h.title })).query?.pages?.[0];
      if (p?.extract) pages.push({ url: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, "_"))}`, title: `${p.title} (Wikipedia)`, text: p.extract });
    }
    if (!pages.length) return { pack: null, live: true, error: "no page found" };
    return { pack: buildFactPack({ subject: topic, pages, keepAll: true }), live: true, error: "" };
  } catch (e) { return { pack: null, live: true, error: String(/** @type {any} */ (e)?.message ?? e).slice(0, 120) }; }
}
