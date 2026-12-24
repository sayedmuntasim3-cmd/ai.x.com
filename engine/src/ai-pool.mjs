/**
 * The owner's AI illustrations as a niche-wide pool, vetted before use (W13, photo-poor strategy).
 *
 * Finding (Champlain voice 80764ef1, run 49092343416): the strategy re-chose 0 of 54 plain cards because its two candidate lists were empty:
 * the Champlain bank holds 163 archive pictures and no AI illustration (the owner library was added to the Hyatt bank only), and the
 * library's pictures carry no title or keyword, so nothing says which are scenes of an engineering disaster. A sample of the Hyatt
 * bank's AI pictures showed rescue crews, a flood under a bridge, a collapsed overpass, and also a flower shop and a metro platform.
 * So: (1) the pool is the topic's own AI pictures (another topic's pool was allowed until 24 Dec 2026); (2) every picture is looked at once by the
 * free eyes (Groq) with one yes/no question before it may be used; with no eyes the pool is empty (never an unlooked-at picture).
 * Pure parts only here; the voice-film run supplies the manifests and the `look` function.
 */

export const VET_QUESTION = "Does this picture show an engineering disaster or its aftermath or response: a collapsed or damaged building, bridge, dam, road or structure, a flood, fire, explosion or landslide, rescue or emergency crews, heavy construction or inspection of a structure, or a memorial for such an event? Answer Yes or No first, then at most six words saying what it shows. Answer No for shops, street life, portraits, food, interiors with no damage or anything unrelated.";

/** @param {any} a */
export const isAiAsset = (a) => a?.aiGenerated === true || a?.kind === "ai-illustration";

/**
 * The AI illustrations to consider: the topic's own, never another topic's. Until 24 Dec 2026 a bank with none borrowed the first other
 * bank's: 38 pictures drawn for the Hyatt walkway stood in the owner's Teton Dam film (run 51515395274).
 * @param {string} topic @param {{ topic: string, manifest: any }[]} manifests
 * @returns {{ asset: any, from: string }[]}
 */
export function aiCandidates(topic, manifests) {
  for (const m of manifests ?? []) {
    if (!topic || m?.topic !== topic) continue;
    const list = (Array.isArray(m?.manifest?.assets) ? m.manifest.assets : []).filter(isAiAsset);
    if (list.length) return list.map((/** @type {any} */ asset) => ({ asset, from: String(m.topic) }));
  }
  return [];
}

/** An even spread of `n` items over a list (deterministic: the same film always looks at the same pictures). @template T @param {T[]} list @param {number} n @returns {T[]} */
export function spread(list, n) {
  const l = list ?? [];
  if (l.length <= n) return [...l];
  return Array.from({ length: n }, (_, i) => l[Math.floor((i * l.length) / n)]);
}

/** "Yes, collapsed bridge in flood" -> { ok: true, what: "collapsed bridge in flood" }; anything but a leading yes is not ok. @param {string} text */
export function parseVet(text) {
  const t = String(text ?? "").trim();
  const ok = /^yes\b/i.test(t);
  return { ok, what: t.replace(/^(yes|no)\b[\s,.:;-]*/i, "").slice(0, 60) };
}

/**
 * A look that answers from what was already seen (one answer a picture id, kept as data) and asks the eyes only for a new picture.
 * @param {Record<string, string>} known picture id -> the eyes' answer to VET_QUESTION
 * @param {(url: string) => string} idOf @param {((question: string, url: string) => Promise<string>) | null} look
 * @returns {(question: string, url: string) => Promise<string>}
 */
export function knownLook(known, idOf, look) {
  return async (question, url) => {
    const seen = question === VET_QUESTION ? known?.[idOf(url)] : undefined;
    if (seen) return seen;
    if (!look) throw new Error("this picture was never looked at and no eyes are here now");
    return look(question, url);
  };
}

/**
 * Look at the sampled pictures and keep those the eyes call an engineering-disaster scene. Never throws: a picture whose look fails is left out.
 * @param {{ asset: any, from: string }[]} cands @param {(question: string, url: string) => Promise<string>} look
 * @param {{ url: (c: { asset: any, from: string }) => string, n?: number, keep?: number, concurrency?: number }} o
 * @returns {Promise<{ kept: { asset: any, from: string, what: string }[], looked: number, failed: number }>}
 */
export async function vetPool(cands, look, o) {
  const sample = spread(cands, o.n ?? 48);
  /** @type {{ asset: any, from: string, what: string }[]} */ const kept = [];
  let failed = 0, looked = 0, next = 0;
  const worker = async () => {
    while (next < sample.length && kept.length < (o.keep ?? 36)) {
      const c = sample[next++];
      try { const v = parseVet(await look(VET_QUESTION, o.url(c))); looked += 1; if (v.ok) kept.push({ ...c, what: v.what }); } catch { failed += 1; if (failed >= 4 && !looked) return; }
    }
  };
  await Promise.all(Array.from({ length: o.concurrency ?? 3 }, worker));
  return { kept, looked, failed };
}
