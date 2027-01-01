#!/usr/bin/env node
/**
 * Hits against misses (1 Jan 2027). A niche is data (docs/research/data/hits-misses-niche.json); the code knows no niche.
 * Each video is compared with its own channel's uploads around it: views / median of the neighbours. hit >= 2x, miss <= 0.5x.
 * Only facts a creator fixes before publishing are tested (title, length, day, hour, chapters, subject).
 *
 *   node tools/research/hits-misses.mjs <pulled-dir>   compact the pulled /api/videos files into data/hits-misses-videos.json
 *   node tools/research/hits-misses.mjs                print the report and write data/hits-misses-result.json
 */
import { readFileSync, writeFileSync } from "node:fs";

const DATA = new URL("../../docs/research/data/", import.meta.url);
const read = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(f, DATA), "utf8"));
const cfg = read("hits-misses-niche.json");
const DAY = 86_400_000;

if (process.argv[2]) {
  const out = cfg.channels.map((c) => {
    const d = JSON.parse(readFileSync(`${process.argv[2]}/${c.handle}.json`, "utf8"));
    return { handle: c.handle, title: d.title, complete: d.complete, videos: d.videos.filter((v) => v.durationSeconds >= 60 * cfg.minMinutes).map((v) => [v.id, v.publishedAt, v.views, v.durationSeconds, v.chapters?.length ? 1 : 0, v.title]) };
  });
  writeFileSync(new URL("hits-misses-videos.json", DATA), JSON.stringify(out).replace(/\],\[/g, "],\n["));
  process.exit(0);
}

export const median = (/** @type {number[]} */ a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
const ET = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", hourCycle: "h23" });
/** The channel's own name after the last bar is not part of the promise. */
const bare = (/** @type {string} */ t, /** @type {string} */ ch) => t.split("|").filter((p, i) => i === 0 || !p.toLowerCase().includes(ch.toLowerCase().split(" ")[0])).join("|").trim();

export function has(f, v) {
  if (f.minLength) return v.title.length >= f.minLength;
  if (f.maxLength) return v.title.length <= f.maxLength;
  if (f.re) return new RegExp(f.re, f.caseSensitive ? "" : "i").test(v.title);
  if (f.minMinutes) return v.seconds >= f.minMinutes * 60;
  if (f.maxMinutes) return v.seconds < f.maxMinutes * 60;
  if (f.chapters) return v.chapters === 1;
  if (f.days) return f.days.includes(v.day);
  return v.hour >= f.hours[0] && v.hour < f.hours[1];
}

export function load() {
  const skip = new RegExp(cfg.skipTitle, "i"), raw = read("hits-misses-videos.json"), before = Date.parse(cfg.pulled) - cfg.minAgeDays * DAY;
  return raw.map((c) => {
    const conf = cfg.channels.find((x) => x.handle === c.handle), keep = conf.keepTitle ? new RegExp(conf.keepTitle, "i") : null;
    const vids = c.videos.map(([id, publishedAt, views, seconds, chapters, title]) => {
      const p = Object.fromEntries(ET.formatToParts(new Date(publishedAt)).map((x) => [x.type, x.value]));
      return { id, publishedAt, at: Date.parse(publishedAt), views, seconds, chapters, title: bare(title, c.title), day: p.weekday, hour: Number(p.hour) };
    }).filter((v) => v.at < before && !skip.test(v.title) && (!keep || keep.test(v.title)) && /^[\x20-\x7e’‘“”–—…£€é]+/.test(v.title.slice(0, 12))).sort((a, b) => a.at - b.at);
    const n = cfg.neighbours;
    for (let i = 0; i < vids.length; i++) {
      const lo = Math.max(0, Math.min(i - n, vids.length - 2 * n - 1));
      const near = vids.slice(lo, lo + 2 * n + 1).filter((v) => v !== vids[i]).map((v) => v.views);
      vids[i].ratio = vids[i].views / median(near);
    }
    return { handle: c.handle, title: c.title, size: conf.size, videos: vids };
  });
}

const lr = (/** @type {any} */ v) => Math.log(Math.max(v.ratio, 0.02));
/** One feature over a set of channels: in how many channels the videos with it did better, and hits against misses. */
export function measure(channels, f) {
  let up = 0, down = 0, hitWith = 0, hits = 0, missWith = 0, misses = 0, n = 0; const effects = [];
  for (const c of channels) {
    const a = c.videos.filter((v) => has(f, v)), b = c.videos.filter((v) => !has(f, v));
    for (const v of c.videos) {
      if (v.ratio >= cfg.hit) { hits++; if (has(f, v)) hitWith++; }
      if (v.ratio <= cfg.miss) { misses++; if (has(f, v)) missWith++; }
    }
    if (a.length < 4 || b.length < 4) continue;
    const e = median(a.map(lr)) - median(b.map(lr));
    effects.push({ e, w: Math.min(a.length, b.length) }); n += a.length;
    if (e > 0.02) up++; else if (e < -0.02) down++;
  }
  const w = effects.reduce((s, x) => s + x.w, 0);
  return { channels: effects.length, up, down, n, times: Math.exp(effects.reduce((s, x) => s + x.e * x.w, 0) / (w || 1)), inHits: hitWith / hits, inMisses: missWith / misses, hits, misses };
}

/** A rule: the same direction in at least `agree` of the channels that can test it, and 10 % or more. */
export function rulesFrom(channels, features, agree = 0.7) {
  return Object.entries(features).map(([name, f]) => ({ name, f, ...measure(channels, f) }))
    .filter((r) => r.channels >= 5 && Math.max(r.up, r.down) / r.channels >= agree && Math.abs(Math.log(r.times)) >= Math.log(1.1));
}
export const score = (rules, v) => rules.reduce((s, r) => s + (has(r.f, v) ? Math.log(r.times) : 0), 0);
/** Of every (hit, miss) pair inside one channel, the share the score orders rightly. A tie counts half, as a coin does. */
export function pairs(videos, fn) {
  const h = videos.filter((v) => v.ratio >= cfg.hit).map(fn), m = videos.filter((v) => v.ratio <= cfg.miss).map(fn);
  let right = 0;
  for (const a of h) for (const b of m) right += a > b ? 1 : a === b ? 0.5 : 0;
  return { right, n: h.length * m.length, hits: h.length, misses: m.length };
}
const add = (t, p) => { t.right += p.right; t.n += p.n; t.hits += p.hits; t.misses += p.misses; };

if (import.meta.url === `file://${process.argv[1]}`) {
  const chans = load();
  const F = { ...cfg.features, ...Object.fromEntries(Object.entries(cfg.topics).map(([k, re]) => [`subject: ${k}`, { re }])) };
  const out = { pulled: cfg.pulled, channels: chans.map((c) => ({ handle: c.handle, size: c.size, videos: c.videos.length, medianViews: median(c.videos.map((v) => v.views)), hits: c.videos.filter((v) => v.ratio >= cfg.hit).length, misses: c.videos.filter((v) => v.ratio <= cfg.miss).length })) };
  console.table(out.channels);
  out.features = Object.fromEntries(Object.entries(F).map(([k, f]) => { const m = measure(chans, f); return [k, { better: m.up, worse: m.down, channels: m.channels, times: +m.times.toFixed(2), inHits: +m.inHits.toFixed(3), inMisses: +m.inMisses.toFixed(3) }]; }));
  console.table(out.features);

  // Held out 1: rules learnt without a channel, tried on that channel.
  const loco = { right: 0, n: 0, hits: 0, misses: 0 }, perChannel = {};
  for (const c of chans) {
    const p = pairs(c.videos, (v) => score(rulesFrom(chans.filter((x) => x !== c), F), v));
    if (p.n) perChannel[c.handle] = +(p.right / p.n).toFixed(2);
    add(loco, p);
  }
  // Held out 2: rules learnt before the cut, tried on uploads after it.
  const cut = Date.parse("2026-04-01");
  const early = chans.map((c) => ({ ...c, videos: c.videos.filter((v) => v.at < cut) })), late = chans.map((c) => ({ ...c, videos: c.videos.filter((v) => v.at >= cut) }));
  const timeRules = rulesFrom(early, F), time = { right: 0, n: 0, hits: 0, misses: 0 };
  for (const c of late) add(time, pairs(c.videos, (v) => score(timeRules, v)));
  // What a channel's own past knows: how its earlier uploads on the same subject did.
  const own = { right: 0, n: 0, hits: 0, misses: 0 };
  for (const c of chans) {
    const past = (v) => { const s = Object.values(cfg.topics).filter((re) => new RegExp(re, "i").test(v.title)); const p = c.videos.filter((x) => x.at < v.at && s.some((re) => new RegExp(re, "i").test(x.title))); return p.length >= 3 ? median(p.map(lr)) : 0; };
    add(own, pairs(c.videos.filter((v) => v.at >= cut), past));
  }
  const share = (t) => ({ right: +(t.right / t.n).toFixed(3), hits: t.hits, misses: t.misses, pairs: t.n });
  out.heldOut = { unseenChannel: share(loco), perChannel, laterUploads: share(time), ownPastOnSubject: share(own), coin: 0.5 };
  out.rules = rulesFrom(chans, F).map((r) => ({ name: r.name, times: +r.times.toFixed(2), better: r.up, worse: r.down, channels: r.channels }));
  console.log(out.heldOut, out.rules, "early rules:", timeRules.map((r) => r.name));
  writeFileSync(new URL("hits-misses-result.json", DATA), JSON.stringify(out, null, 1));
}
