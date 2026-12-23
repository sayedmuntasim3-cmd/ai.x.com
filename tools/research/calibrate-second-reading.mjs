#!/usr/bin/env node
/**
 * The evidence behind engine/src/second-reading.mjs, recomputed from files in the repo (no network):
 *   node tools/research/calibrate-second-reading.mjs
 * Titles: docs/research/data/engineering-reference-videos.json (2734 real videos). Channels are split alternately:
 * the signals are looked at on one half, the other half is held back. A "winner" is 2x its channel's median or more,
 * "weak" 0.6x or less; pairs are compared inside one channel only.
 * Script timing: docs/research/YOUTUBE_WATCH_MEASURED.md (watched WINNERS only: it can test false alarms, not separation).
 */
import { readFileSync } from "node:fs";
import { SCRIPT_LIMITS, TITLE_SIGNALS, titleSignals } from "../../engine/src/second-reading.mjs";

const read = (/** @type {string} */ p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const median = (/** @type {number[]} */ a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const pct = (/** @type {number} */ n, /** @type {number} */ d) => (d ? Math.round((1000 * n) / d) / 10 : null);

export function calibrate() {
  const videos = JSON.parse(read("docs/research/data/engineering-reference-videos.json")).filter((/** @type {any} */ v) => v.minutes >= 8 && v.ageDays >= 60 && v.outlier > 0);
  const channels = [...new Set(videos.map((/** @type {any} */ v) => v.channel))].sort();
  const halves = { train: new Set(channels.filter((_, i) => i % 2 === 0)), held: new Set(channels.filter((_, i) => i % 2 === 1)) };
  const titles = Object.fromEntries(Object.entries(halves).map(([name, set]) => {
    const rows = videos.filter((/** @type {any} */ v) => set.has(v.channel)).map((/** @type {any} */ v) => ({ ...v, n: titleSignals(v.title).length }));
    let right = 0, pairs = 0;
    for (const c of set) {
      const g = rows.filter((/** @type {any} */ v) => v.channel === c);
      for (const w of g.filter((/** @type {any} */ v) => v.outlier >= 2)) for (const l of g.filter((/** @type {any} */ v) => v.outlier <= 0.6)) { pairs++; right += w.n > l.n ? 1 : w.n === l.n ? 0.5 : 0; }
    }
    const bySignals = [0, 1, 2, 3].map((k) => {
      const h = rows.filter((/** @type {any} */ v) => (k === 3 ? v.n >= 3 : v.n === k));
      return { signals: k, videos: h.length, median: median(h.map((/** @type {any} */ v) => v.outlier)), winners: pct(h.filter((/** @type {any} */ v) => v.outlier >= 2).length, h.length), weak: pct(h.filter((/** @type {any} */ v) => v.outlier <= 0.6).length, h.length) };
    });
    const each = TITLE_SIGNALS.map((s) => {
      const ratios = [...set].flatMap((c) => {
        const g = rows.filter((/** @type {any} */ v) => v.channel === c);
        const a = g.filter((/** @type {any} */ v) => s.re.test(v.title)), b = g.filter((/** @type {any} */ v) => !s.re.test(v.title));
        return a.length < 4 || b.length < 4 ? [] : [median(a.map((/** @type {any} */ v) => v.outlier)) / median(b.map((/** @type {any} */ v) => v.outlier))];
      });
      return { id: s.id, channelsUp: ratios.filter((x) => x > 1).length, channels: ratios.length, ratio: Math.round(median(ratios) * 100) / 100 };
    });
    return [name, { channels: set.size, pairs, orderedRight: pct(right, pairs), bySignals, each }];
  }));
  const rows = read("docs/research/YOUTUBE_WATCH_MEASURED.md").split("\n").filter((l) => /^\| [\w-]{11} \|.* min /.test(l)).map((l) => l.split("|").map((c) => c.trim())).map((c) => ({ number: parseInt(c[5], 10), stake: parseInt(c[6], 10) }));
  const held = rows.filter((_, i) => i % 2 === 1);
  const script = { watched: rows.length, held: held.length, numberPass: held.filter((r) => r.number <= SCRIPT_LIMITS.firstNumberBy).length, stakePass: held.filter((r) => r.stake <= SCRIPT_LIMITS.stakeBy).length };
  // Packaging: among videos that have chapters, does anything about the labels separate 1.5x videos from 0.67x ones?
  const generic = /^(intro(duction)?|outro|conclusion|start|end|part \d+|chapter \d+|summary|the end)\.?$/i;
  const measures = /** @type {Record<string, (v: any) => number>} */ ({
    fewerGeneric: (v) => -v.chapterTitles.filter((/** @type {string} */ t) => generic.test(t.trim())).length / v.chapterTitles.length,
    shorterLabels: (v) => -median(v.chapterTitles.map((/** @type {string} */ t) => t.length)),
    fewerPerMinute: (v) => -v.chapterTitles.length / v.minutes,
  });
  const packaging = Object.fromEntries(Object.entries(halves).map(([name, set]) => [name, Object.fromEntries(Object.entries(measures).map(([id, m]) => {
    let right = 0, pairs = 0;
    for (const c of set) {
      const g = videos.filter((/** @type {any} */ v) => v.channel === c && v.chapterTitles?.length >= 3);
      for (const w of g.filter((/** @type {any} */ v) => v.outlier >= 1.5)) for (const l of g.filter((/** @type {any} */ v) => v.outlier <= 0.67)) { pairs++; right += m(w) > m(l) ? 1 : m(w) === m(l) ? 0.5 : 0; }
    }
    return [id, { pairs, orderedRight: pct(right, pairs) }];
  }))]));
  return { titles, packaging, script };
}

if (process.argv[1]?.endsWith("calibrate-second-reading.mjs")) console.log(JSON.stringify(calibrate(), null, 1));
