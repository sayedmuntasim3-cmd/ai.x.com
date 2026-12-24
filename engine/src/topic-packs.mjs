// Topic packs index loader (BIG-14 Part 1). Data lives in engine/data/topic-packs/index.json;
// the engine (browser + Node) cannot import ../data, so the same data is mirrored here as a module.
// Regenerate with: node scripts/build-topic-packs-index.mjs (or sync).
import { TOPIC_PACKS_INDEX_DATA } from "./topic-packs-data.mjs";

export const TOPIC_PACKS_VERSION = 1;

/** @returns {any[]} */
export function topicPackIndex() {
  const d = TOPIC_PACKS_INDEX_DATA;
  if (Array.isArray(d)) return d;
  if (Array.isArray(d?.topics)) return d.topics;
  return [];
}

/** @param {string} slugOrName */
export function topicPackBySlug(slugOrName) {
  const key = String(slugOrName ?? "").toLowerCase().trim();
  if (!key) return null;
  for (const t of topicPackIndex()) {
    if (String(t?.slug ?? "").toLowerCase() === key) return t;
    if (String(t?.name ?? "").toLowerCase() === key) return t;
  }
  return null;
}

/** A query without its years and the words for a kind of event: what is left names the subject. @param {string} t lower case */
const subjectOnly = (t) => t.replace(/\b(?:1[5-9]|20)\d\d\b|\b(?:the|disaster|accident|explosion|collapse|failure|fire|flood|crash|story|documentary|of)\b/g, " ").replace(/[^\p{L}\p{N}-]+/gu, " ").trim();

/** @param {string} text */
export function topicPackForQuery(text) {
  const t = String(text ?? "").toLowerCase().replace(/\s+/g, " ").trim();
  if (!t) return null;
  let best = null, bestScore = 0;
  for (const topic of topicPackIndex()) {
    const names = [topic?.slug, topic?.name, ...(topic?.aliases ?? [])].filter(Boolean).map((n) => String(n).toLowerCase());
    let score = 0;
    for (const name of names) {
      // A one-word pack ("Flood", "BP", "Baltimore") is the topic only when the query is that word, give or take the year and the kind of
      // event ("Chernobyl disaster 1986"): "Old River Control Structure 1973 flood" took the pack "Flood", and the film was locked to any flood.
      if (name && (name.includes(" ") || name.includes("-") ? t.includes(name) : name === t || name === subjectOnly(t))) score = Math.max(score, name.length);
    }
    if (score > bestScore) { best = topic; bestScore = score; }
  }
  return best;
}

/**
 * The topic pack a whole narration is about, when no topic was typed: of the pack files on disk (their slugs, "teton-dam",
 * "1975-banqiao-dam-failure"), the one whose name the film says most often, at least `min` times and clearly more than any
 * other (a dam film that names another disaster once is not about it). Null when none stands out.
 * @param {string} text @param {string[]} slugs pack file names without ".json" @param {{ min?: number }} [o]
 * @returns {string | null} the slug
 */
export function packSlugForNarration(text, slugs, o = {}) {
  const t = ` ${String(text ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  const min = o.min ?? 3;
  /** @type {{ slug: string, hits: number }[]} */
  const scored = [];
  for (const slug of slugs ?? []) {
    const name = ` ${String(slug).toLowerCase().replace(/^\d{4}-/, "").replace(/[^a-z0-9]+/g, " ").trim()} `;
    if (name.trim().split(" ").length < 2) continue;
    // "teton dam failure": the film says "Teton Dam"; its first two words are the name it uses.
    const short = ` ${name.trim().split(" ").slice(0, 2).join(" ")} `;
    const hits = Math.max(t.split(name).length - 1, t.split(short).length - 1);
    if (hits) scored.push({ slug: String(slug), hits });
  }
  scored.sort((a, b) => b.hits - a.hits);
  const [first, second] = scored;
  if (!first || first.hits < min || (second && second.hits * 2 > first.hits)) return null;
  return first.slug;
}

/** @param {number} [n] */
export function topTopicPacks(n = 10) {
  return topicPackIndex().slice().sort((a, b) => (b?.demand ?? 0) - (a?.demand ?? 0)).slice(0, Math.max(1, n));
}

/** Pure helpers for Part 4 learning: extend a pack's known-bad / known-good lists without duplicating picture memory. */
/** @param {any} pack @param {any} urls */
export function markKnownBad(pack, urls) {
  if (!pack || !Array.isArray(urls)) return pack;
  const set = new Set(pack.knownBad ?? []);
  for (const u of urls) if (u) set.add(String(u));
  return { ...pack, knownBad: [...set] };
}
/** @param {any} pack @param {any} urls */
export function markKnownGood(pack, urls) {
  if (!pack || !Array.isArray(urls)) return pack;
  const set = new Set(pack.knownGood ?? []);
  for (const u of urls) if (u) set.add(String(u));
  return { ...pack, knownGood: [...set] };
}

/**
 * Box 4: a pack picture is real only when its url is a direct picture or video file (never a search page).
 * @param {any} pic
 */
export function isRealPackPicture(pic) {
  const url = String(pic?.url ?? "");
  if (!/^https:\/\//i.test(url) || /Special:Search|[?&]search=/i.test(url)) return false;
  try { return /\.(jpe?g|png|webp|tiff?|gif|mp4|webm|mov|ogv)$/i.test(new URL(url).pathname); } catch { return false; }
}

/**
 * Box 4: the pack's real pictures as a media provider, asked before any network search (layer 0, no rate limit).
 * Each picture is ranked by the words its caption shares with the query; a picture with no shared word is not offered.
 * @param {any} pack @param {{ limit?: number }} [o]
 * @returns {any}
 */
export function packProvider(pack, o = {}) {
  /** @type {any[]} */
  const pics = (Array.isArray(pack?.pictures) ? pack.pictures : []).filter(isRealPackPicture);
  const words = (/** @type {string} */ t) => new Set(String(t ?? "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3));
  return {
    id: "topic-pack",
    layer: 0,
    kinds: ["image", "video"],
    cacheTtlSeconds: 86_400,
    rate: { capacity: 600, windowSeconds: 60 },
    /** @param {string} query @param {"image" | "video"} kind */
    async search(query, kind) {
      const q = words(query);
      return pics
        .filter((p) => (/\.(mp4|webm|mov|ogv)$/i.test(new URL(p.url).pathname) ? "video" : "image") === kind)
        .map((p) => ({ p, hit: [...words(`${p.caption} ${p.title ?? ""}`)].filter((w) => q.has(w)).length }))
        .filter((x) => x.hit > 0)
        .sort((a, b) => b.hit - a.hit)
        .slice(0, o.limit ?? 24)
        .map(({ p }) => ({
          id: `topic-pack:${pack.slug}:${p.id ?? p.url}`,
          source: "topic-pack",
          mediaType: kind,
          title: p.title ?? p.caption,
          caption: String(p.caption ?? "").slice(0, 400),
          categories: Array.isArray(p.categories) ? p.categories : [],
          previewUrl: p.thumb ?? p.url,
          mediaUrl: p.url,
          sourcePageUrl: p.sourcePage ?? p.url,
          creator: p.credit ?? null,
          license: p.licenceLabel ?? "Public domain",
          licenseUrl: p.licenceUrl ?? "https://creativecommons.org/publicdomain/mark/1.0/",
          attributionRequired: /CC BY/i.test(String(p.licenceLabel ?? "")),
          durationSeconds: null,
          width: Number(p.width) || null,
          height: Number(p.height) || null,
          bankTopic: pack.topic ?? pack.slug,
          bankTrusted: p.bankTrusted === true,
          assetKind: String(p.kind ?? ""),
        }));
    },
  };
}

/**
 * The pack file (without .json) that holds an index topic. The index slug and the file name can differ
 * ("hyatt-regency-walkway-collapse" in the index, hyatt-regency-walkway.json on disk): a file whose slug starts the
 * index slug (or the other way round) is the same topic; the longest such name wins.
 * @param {string[]} names pack file names without .json @param {string} slug the index slug
 * @returns {string | null}
 */
export function packFileFor(names, slug) {
  const s = String(slug ?? "");
  if (names.includes(s)) return s;
  return names.filter((n) => s.startsWith(n + "-") || n.startsWith(s + "-")).sort((a, b) => b.length - a.length)[0] ?? null;
}
