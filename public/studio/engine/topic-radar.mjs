/**
 * Topic radar: find topics with proven demand before writing. A video that
 * earns many times its channel's usual views (an "outlier") shows a topic the
 * audience wants, independent of the channel's size. The radar ranks such
 * videos for a niche, so the owner picks a topic with demand and the engine
 * writes its own, better film on it (never a copy of the video).
 *
 * Pure functions; the YouTube Data API calls live in worker/youtube.mjs.
 */

/**
 * @typedef {{ id: string, title: string, channelId: string, channelTitle: string, publishedAt: string, views: number, durationSeconds: number }} RadarVideo
 * @typedef {{ id: string, subscribers: number, views: number, videos: number }} RadarChannel
 * @typedef {RadarVideo & { channelAverage: number, outlier: number, perDay: number, score: number }} RadarPick
 */

/**
 * ISO 8601 duration ("PT1H2M3S") in seconds.
 * @param {string} iso
 */
export function isoSeconds(iso) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(String(iso ?? ""));
  if (!m) return 0;
  return (Number(m[1] ?? 0) * 86400) + (Number(m[2] ?? 0) * 3600) + (Number(m[3] ?? 0) * 60) + Number(m[4] ?? 0);
}

/**
 * Rank videos by how far they beat their own channel, weighted by fresh demand.
 * - outlier = views / the channel's average views per video;
 * - perDay = views per day since publishing (demand that is still alive);
 * - score = outlier, dampened for tiny channels whose average is noise, times a gentle freshness bonus.
 * Shorts (under 3 minutes) are left out unless asked for.
 * @param {RadarVideo[]} videos @param {RadarChannel[]} channels
 * @param {{ now?: number, minSeconds?: number, minViews?: number, limit?: number }} [o]
 * @returns {RadarPick[]}
 */
export function rankOutliers(videos, channels, o = {}) {
  const now = o.now ?? Date.now();
  const byId = new Map(channels.map((c) => [c.id, c]));
  /** @type {RadarPick[]} */
  const picks = [];
  for (const v of videos) {
    if (v.durationSeconds < (o.minSeconds ?? 180)) continue;
    if (v.views < (o.minViews ?? 10000)) continue;
    const c = byId.get(v.channelId);
    if (!c || !(c.videos > 0)) continue;
    const channelAverage = Math.max(1, c.views / c.videos);
    const outlier = v.views / channelAverage;
    const days = Math.max(1, (now - Date.parse(v.publishedAt)) / 86_400_000);
    const perDay = v.views / days;
    // A channel with a handful of videos has a noisy average: its outliers count for less.
    const confidence = Math.min(1, Math.log10(1 + c.videos) / 1.5);
    const freshness = 1 + 0.5 * Math.min(1, 365 / days);
    picks.push({ ...v, channelAverage: Math.round(channelAverage), outlier: Math.round(outlier * 10) / 10, perDay: Math.round(perDay), score: Math.round(outlier * confidence * freshness * 10) / 10 });
  }
  return picks.sort((a, b) => b.score - a.score).slice(0, o.limit ?? 20);
}

/**
 * Box 14 (BIG-12 Part 1): famous engineering disasters with their dates, for the anniversary part of the radar. Dates are the
 * day of the event as the usual record gives it; `ours` marks the ones the studio already has a shot script and bank for.
 */
export const FAMOUS_DISASTERS = Object.freeze([
  { id: "hyatt-regency-walkway", title: "Hyatt Regency walkway collapse", date: "1981-07-17", ours: true },
  { id: "tacoma-narrows", title: "Tacoma Narrows Bridge collapse", date: "1940-11-07", ours: true },
  { id: "st-francis-dam", title: "St. Francis Dam failure", date: "1928-03-12", ours: true },
  { id: "teton-dam", title: "Teton Dam failure", date: "1976-06-05", ours: true },
  { id: "silver-bridge", title: "Silver Bridge collapse", date: "1967-12-15", ours: true },
  { id: "i-35w-bridge", title: "I-35W Mississippi River bridge collapse", date: "2007-08-01", ours: true },
  { id: "champlain-towers", title: "Champlain Towers South collapse", date: "2021-06-24", ours: true },
  { id: "boston-molasses-flood", title: "Great Boston Molasses Flood", date: "1919-01-15", ours: true },
  { id: "oroville-dam", title: "Oroville Dam spillway crisis", date: "2017-02-07", ours: true },
  { id: "johnstown-flood", title: "Johnstown Flood", date: "1889-05-31", ours: true },
  { id: "deepwater-horizon", title: "Deepwater Horizon explosion", date: "2010-04-20", ours: true },
  { id: "challenger", title: "Space Shuttle Challenger disaster", date: "1986-01-28", ours: false },
  { id: "columbia", title: "Space Shuttle Columbia disaster", date: "2003-02-01", ours: false },
  { id: "chernobyl", title: "Chernobyl disaster", date: "1986-04-26", ours: false },
  { id: "quebec-bridge", title: "Quebec Bridge collapse", date: "1907-08-29", ours: false },
  { id: "ronan-point", title: "Ronan Point collapse", date: "1968-05-16", ours: false },
  { id: "sampoong", title: "Sampoong Department Store collapse", date: "1995-06-29", ours: false },
  { id: "banqiao-dam", title: "Banqiao Dam failure", date: "1975-08-08", ours: false },
]);

/**
 * The disasters whose anniversary falls in the next `days` days, soonest first, with the anniversary number.
 * @param {{ now?: number | Date, days?: number, list?: readonly { id: string, title: string, date: string, ours?: boolean }[] }} [o]
 * @returns {{ id: string, title: string, date: string, ours: boolean, inDays: number, years: number, on: string }[]}
 */
export function anniversariesAhead(o = {}) {
  const now = new Date(o.now ?? Date.now());
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const days = o.days ?? 60;
  /** @type {{ id: string, title: string, date: string, ours: boolean, inDays: number, years: number, on: string }[]} */
  const out = [];
  for (const d of o.list ?? FAMOUS_DISASTERS) {
    const [y, m, day] = d.date.split("-").map(Number);
    for (const year of [now.getUTCFullYear(), now.getUTCFullYear() + 1]) {
      const at = Date.UTC(year, m - 1, day);
      const inDays = Math.round((at - start) / 86_400_000);
      if (inDays >= 0 && inDays <= days) { out.push({ id: d.id, title: d.title, date: d.date, ours: d.ours === true, inDays, years: year - y, on: new Date(at).toISOString().slice(0, 10) }); break; }
    }
  }
  return out.sort((a, b) => a.inDays - b.inDays);
}

/**
 * The radar's suggestions: anniversaries (a reason with its measured number) and outlier videos (views, their channel's
 * usual views, the competing film's length and age). Nothing is guessed; each carries its numbers. The owner picks.
 * @param {{ anniversaries?: ReturnType<typeof anniversariesAhead>, outliers?: RadarPick[] | null, now?: number }} o
 * @returns {{ kind: "anniversary" | "outlier", title: string, score: number, why: Record<string, any>, ours: boolean }[]}
 */
export function radarSuggestions(o) {
  const now = o.now ?? Date.now();
  /** @type {{ kind: "anniversary" | "outlier", title: string, score: number, why: Record<string, any>, ours: boolean }[]} */
  const out = [];
  for (const a of o.anniversaries ?? []) out.push({ kind: "anniversary", title: a.title, score: Math.round((100 - a.inDays) * 10) / 10, ours: a.ours, why: { years: a.years, inDays: a.inDays, on: a.on } });
  for (const p of o.outliers ?? []) out.push({ kind: "outlier", title: p.title, score: p.score, ours: false, why: { outlier: p.outlier, views: p.views, channelAverage: p.channelAverage, perDay: p.perDay, minutes: Math.round(p.durationSeconds / 6) / 10, ageDays: Math.max(0, Math.round((now - Date.parse(p.publishedAt)) / 86_400_000)), channel: p.channelTitle } });
  return out.sort((a, b) => b.score - a.score);
}
