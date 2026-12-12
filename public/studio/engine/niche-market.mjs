/**
 * The niche market ledger (W7): which Engineering Disasters & Megaprojects topics and angles do best, and the
 * ranked next topics for the owner's channel. Pure (browser + Node): rows in, data out.
 *
 * Everything is measured from the public reference rows already collected
 * (docs/research/data/engineering-reference-videos.json: title, channel, views, age, length, title formulas)
 * and the thumbnail tags of the top risers (top200-thumbnail-tags.json). The only opinion is the candidate list
 * itself (engine/data/niche-topic-seeds.json): a topic is DATA, so another niche only needs another seed file.
 * No view count is ever promised: "views/day" here describes OTHER channels' films, never ours.
 */
import { median } from "./craft-ledger.mjs";
import { topRisers, risePatterns, RISE_PATTERNS } from "./reference-prior.mjs";

export const MARKET_VERSION = 1;
/** Topic score weights (sum 1). Demand and outliers are measured; gap = few strong rivals; proof = how many films back the reading. */
export const MARKET_WEIGHTS = Object.freeze({ demand: 0.35, outlier: 0.25, gap: 0.2, proof: 0.2 });
/** Fewest matching reference films for a topic to count as "measured"; below this it is ranked on its angle only. */
export const MIN_PROOF = 3;

/** The ledger's one median (craft-ledger.mjs); an empty list is 0 here. @param {number[]} xs */
const med = (xs) => median(xs) ?? 0;
const round = (/** @type {number} */ x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
const clamp01 = (/** @type {number} */ x) => Math.max(0, Math.min(1, x));
const kw = (/** @type {string} */ k) => new RegExp(`(^|[^a-z0-9])${k.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);

/** Niche long-form rows only: no shorts, no reference-only channels. @param {any[]} rows */
export function nicheRows(rows) {
  return rows.filter((r) => r.channelFit !== "reference" && (r.pillar || r.channelFit === "core") && Number(r.durationSeconds) >= 480 && Number(r.views) > 0);
}

/**
 * Rows whose title names the topic (any keyword at a word start).
 * @param {{ keywords: string[] }} seed @param {any[]} rows
 */
export function matchTopic(seed, rows) {
  const res = (seed.keywords ?? []).map(kw);
  return rows.filter((r) => res.some((re) => re.test(String(r.title ?? "").toLowerCase())));
}

/**
 * Score one topic against the niche. demand = its median views/day against the niche median (log scale, 1x -> 0.5, 4x -> 1);
 * outlier = median "views vs the channel's normal" (1.0 normal, 2.0+ is a clear winner);
 * gap = few big rivals on the same event; proof = number of films behind the reading.
 * @param {any} seed @param {any[]} rows niche rows @param {{ nicheMedianVpd: number }} ctx
 */
export function scoreSeed(seed, rows, ctx) {
  const hits = matchTopic(seed, rows);
  const vpd = med(hits.map((h) => Number(h.viewsPerDay)));
  const out = med(hits.map((h) => Number(h.outlier)));
  const channels = new Set(hits.map((h) => h.channel)).size;
  const ratio = ctx.nicheMedianVpd > 0 && vpd > 0 ? vpd / ctx.nicheMedianVpd : 0;
  // Shrink toward a cautious 0.4 when few films back the number: one big film must not outrank a pattern.
  const trust = hits.length / (hits.length + 3);
  const demand = hits.length ? trust * clamp01(0.5 + Math.log2(Math.max(ratio, 0.05)) / 4) + (1 - trust) * 0.4 : 0.3;
  const outlier = hits.length ? trust * clamp01(out / 2) + (1 - trust) * 0.4 : 0.3;
  const gap = hits.length ? clamp01(1 - Math.max(0, hits.length - 2) / 12) : 0.9;
  const proof = clamp01(hits.length / 8);
  const w = MARKET_WEIGHTS;
  const total = 100 * (w.demand * demand + w.outlier * outlier + w.gap * gap + w.proof * proof);
  const best = [...hits].sort((a, b) => b.viewsPerDay * b.outlier - a.viewsPerDay * a.outlier)[0] ?? null;
  return { hits, films: hits.length, channels, medianViewsPerDay: Math.round(vpd), vsNiche: round(ratio, 2), medianOutlier: round(out, 2), demand, outlier, gap, proof, total: round(total), measured: hits.length >= MIN_PROOF, best };
}

/** The sentence that says why a topic is on the list, built only from the numbers. @param {any} seed @param {ReturnType<typeof scoreSeed>} s */
export function reasonFor(seed, s) {
  if (!s.films) return `No film on this event in the ledger yet: an open lane (${seed.angle}). Unmeasured; check demand before filming.`;
  const bits = [`${s.films} ledger film${s.films === 1 ? "" : "s"} from ${s.channels} channel${s.channels === 1 ? "" : "s"}`, `median ${s.medianViewsPerDay.toLocaleString("en-US")} views/day (${s.vsNiche}x the niche median)`, `${s.medianOutlier}x its channels' normal`];
  const lane = s.gap >= 0.75 ? "few rivals" : s.gap >= 0.45 ? "some rivals" : "crowded";
  const tail = s.measured ? "" : " (thin evidence)";
  return `${bits.join("; ")}; ${lane}. Angle: ${seed.angle}.${tail}`;
}

/** Length bucket of a film in minutes. @param {number} m */
export function lengthBucket(m) { return m < 12 ? "8-12 min" : m < 20 ? "12-20 min" : m < 30 ? "20-30 min" : m < 45 ? "30-45 min" : "45+ min"; }

/**
 * Winners vs all: how often each title formula, length bucket and thumbnail tag shows up among the niche winners
 * (outlier >= 1.5) compared with all niche films. lift 1.0 = no difference.
 * @param {any[]} rows niche rows @param {Record<string, string[]>} thumbTags id -> tags
 */
export function winningPatterns(rows, thumbTags = {}) {
  const winners = rows.filter((r) => r.outlier >= 1.5);
  /** @param {any[]} set @param {(r: any) => string[]} f */
  const share = (set, f) => { const c = new Map(); for (const r of set) for (const k of new Set(f(r))) c.set(k, (c.get(k) ?? 0) + 1); return c; };
  /** @param {(r: any) => string[]} f @param {any[]} base @param {any[]} win */
  const lift = (f, base, win) => {
    const a = share(base, f), b = share(win, f);
    return [...b.entries()].filter(([, n]) => n >= 3).map(([name, n]) => ({ name, winners: n, shareWinners: round(n / win.length, 3), shareAll: round((a.get(name) ?? 0) / base.length, 3), lift: round(n / win.length / Math.max((a.get(name) ?? 0) / base.length, 0.001), 2) })).sort((x, y) => y.lift - x.lift);
  };
  const tagged = rows.filter((r) => thumbTags[r.id]);
  const taggedWin = tagged.filter((r) => r.outlier >= 1.5);
  return {
    films: rows.length,
    winners: winners.length,
    titleFormulas: lift((r) => r.formulas ?? [], rows, winners),
    lengths: lift((r) => [lengthBucket(r.minutes)], rows, winners),
    thumbnails: tagged.length >= 20 ? lift((r) => thumbTags[r.id], tagged, taggedWin) : [],
    thumbnailSample: tagged.length,
    titleChars: { winnersMedian: Math.round(med(winners.map((r) => String(r.title).length))), allMedian: Math.round(med(rows.map((r) => String(r.title).length))) },
  };
}

/**
 * Which pillar and which rise pattern bring the most views/day.
 * @param {any[]} rows niche rows
 */
export function pillarTable(rows) {
  /** @type {Map<string, any[]>} */
  const m = new Map();
  for (const r of rows) { const k = r.pillar ?? "other"; m.set(k, [...(m.get(k) ?? []), r]); }
  return [...m.entries()].map(([pillar, list]) => ({ pillar, films: list.length, medianViewsPerDay: Math.round(med(list.map((r) => r.viewsPerDay))), medianOutlier: round(med(list.map((r) => r.outlier)), 2), medianMinutes: round(med(list.map((r) => r.minutes)), 1) })).sort((a, b) => b.medianViewsPerDay - a.medianViewsPerDay);
}

/**
 * Build the whole ledger.
 * @param {{ rows: any[], seeds: any, thumbTags?: Record<string, string[]>, builtFrom?: string, top?: number }} o
 */
export function buildMarket(o) {
  const rows = nicheRows(o.rows ?? []);
  const ctx = { nicheMedianVpd: med(rows.map((r) => r.viewsPerDay)) };
  /** @type {any[]} */
  const seeds = (o.seeds?.seeds ?? []).filter((/** @type {any} */ s) => !s.filmed);
  const scored = seeds.map((/** @type {any} */ seed) => ({ seed, s: scoreSeed(seed, rows, ctx) }));
  scored.sort((/** @type {any} */ a, /** @type {any} */ b) => (b.s.total - a.s.total) || a.seed.id.localeCompare(b.seed.id));
  const n = o.top ?? 40;
  const topics = scored.slice(0, n).map((/** @type {{ seed: any, s: ReturnType<typeof scoreSeed> }} */ { seed, s }, /** @type {number} */ i) => ({
    rank: i + 1, id: seed.id, title: seed.title, pillar: seed.pillar, angle: seed.angle, score: s.total, measured: s.measured,
    films: s.films, channels: s.channels, medianViewsPerDay: s.medianViewsPerDay, vsNiche: s.vsNiche, medianOutlier: s.medianOutlier,
    reason: reasonFor(seed, s),
    example: s.best ? { title: s.best.title, channel: s.best.channel, views: s.best.views, ageDays: s.best.ageDays, minutes: s.best.minutes, id: s.best.id, titleFormulas: s.best.formulas ?? [], thumbnail: o.thumbTags?.[s.best.id] ?? null } : null,
  }));
  const risers = topRisers(rows.map((r) => ({ ...r, channelFit: r.channelFit })), 200);
  const rise = risePatterns(risers).map((p) => ({ ...p, says: RISE_PATTERNS.find((x) => x.id === p.id)?.says ?? "" }));
  return {
    version: MARKET_VERSION,
    niche: o.seeds?.niche ?? "engineering-disasters-megaprojects",
    builtFrom: o.builtFrom ?? "docs/research/data/engineering-reference-videos.json",
    honesty: "Measured from public view counts of OTHER channels' films. It ranks topics against each other; it never predicts or promises views for the owner's channel. The candidate list is the Boss's opinion (engine/data/niche-topic-seeds.json).",
    // the niche's own upload-kit tags (data, from the seed file): the kit adds them to every film's tags and hashtags
    kitTags: o.seeds?.kitTags ?? [],
    kitHashtags: o.seeds?.kitHashtags ?? [],
    weights: MARKET_WEIGHTS,
    nicheMedianViewsPerDay: Math.round(ctx.nicheMedianVpd),
    nicheFilms: rows.length,
    patterns: winningPatterns(rows, o.thumbTags ?? {}),
    pillars: pillarTable(rows),
    risePatterns: rise,
    topics,
  };
}

/** The top rows the studio shows the owner. @param {{ topics: any[] }} market @param {number} n */
export function topTen(market, n = 10) {
  return (market?.topics ?? []).slice(0, n).map((t) => ({ rank: t.rank, title: t.title, score: t.score, reason: t.reason, measured: t.measured }));
}
