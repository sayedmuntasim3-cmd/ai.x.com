import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { chapterMedia, mediaProviders } from "../src/film-media.mjs";

const USA_C1 = readFileSync(new URL("../../productions/ramesh-babu/USA/s5-C1.md", import.meta.url), "utf8");

/** Answers like Pexels and Pixabay, with no network and no key. */
function fakeFetch() {
  /** @param {string} url */
  return async (url) => {
    const q = new URL(url).searchParams.get(url.includes("pexels") ? "query" : "q") ?? "";
    const seed = [...q].reduce((a, ch) => a + ch.charCodeAt(0), 0);
    if (url.startsWith("https://api.pexels.com/videos/")) {
      return Response.json({ videos: Array.from({ length: 3 }, (_, i) => ({ id: seed * 10 + i, url: `https://www.pexels.com/video/x-${seed * 10 + i}/`, image: "https://images.pexels.com/p.jpg", duration: 12, user: { name: "Ana" }, width: 3840, height: 2160, video_files: [{ link: `https://videos.pexels.com/${seed}-${i}-hd.mp4`, file_type: "video/mp4", width: 1920, height: 1080 }] })) });
    }
    if (url.startsWith("https://pixabay.com/api/videos/")) {
      return Response.json({ hits: Array.from({ length: 3 }, (_, i) => ({ id: seed * 10 + i, pageURL: `https://pixabay.com/videos/y-${seed * 10 + i}/`, duration: 9, user: "Ben", tags: q, videos: { large: { url: `https://cdn.pixabay.com/${seed}-${i}.mp4`, width: 1920, height: 1080, thumbnail: "t.jpg" } } })) });
    }
    return Response.json({});
  };
}

const guard = (/** @type {Promise<any>} */ p, label = "pictures") => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`HANG: ${label} did not finish in 20 s`)), 20_000))]);
const picks = (/** @type {any} */ m) => m.shots.map((/** @type {any} */ s) => [s.scene, s.shot, s.status, s.pick?.id ?? null]);

test("HANG-1: 12 at a time with a rate-limited provider and one that never answers finishes, picks as one at a time, and logs progress", async () => {
  // Never answers and ignores the abort signal (like a queued LoC call); the other allows one request an hour.
  const never = { id: "never", layer: 1, kinds: ["image", "video"], cacheTtlSeconds: 60, rate: { capacity: 600, windowSeconds: 60 }, search: () => new Promise(() => {}) };
  const slow = { id: "slow", layer: 1, kinds: ["image", "video"], cacheTtlSeconds: 60, rate: { capacity: 1, windowSeconds: 3600 }, search: async () => [] };
  const run = (/** @type {number} */ concurrency, /** @type {string[]} */ log) =>
    chapterMedia({ chapter: "C1", markdown: USA_C1, providers: [never, slow, ...mediaProviders({ pexelsKey: "PX", pixabayKey: "PB", fetch: fakeFetch(), bank: false })], sleep: async () => {}, concurrency, deadlineMs: 30, heartbeatMs: 5, log: (l) => log.push(l) });
  const l1 = /** @type {string[]} */ ([]);
  const l12 = /** @type {string[]} */ ([]);
  const a = await guard(run(1, l1));
  const b = await guard(run(12, l12));
  assert.deepEqual(picks(b), picks(a), "same pictures on the same shots");
  assert.ok(b.stats.found > 0);
  assert.ok(l12.some((l) => /^pictures: \d+\/\d+ shots \(warm\)/.test(l)), "progress lines in the parallel pass");
  assert.ok(l12.some((l) => /^pictures: \d+\/\d+ shots \(film-order\)/.test(l)), "progress lines in the film-order pass");
});

test("HANG-1: a judge that never answers is cut off and the shots stay unreviewed", async () => {
  const m = await guard(chapterMedia({ chapter: "C1", markdown: USA_C1, providers: mediaProviders({ pexelsKey: "PX", pixabayKey: "PB", fetch: fakeFetch(), bank: false }), sleep: async () => {}, judge: () => new Promise(() => {}), judgeTimeoutMs: 20 }), "judge");
  assert.ok(m.stats.found > 0);
});

test("HANG-1: the parallel first pass stops after its budget and the film-order pass finishes the rest", async () => {
  let t = 0;
  const log = /** @type {string[]} */ ([]);
  const m = await guard(chapterMedia({ chapter: "C1", markdown: USA_C1, providers: mediaProviders({ pexelsKey: "PX", pixabayKey: "PB", fetch: fakeFetch(), bank: false }), sleep: async () => {}, concurrency: 6, warmBudgetMs: 1000, clock: () => (t += 400), log: (l) => log.push(l) }));
  assert.ok(log.some((l) => /parallel first pass stopped/.test(l)));
  assert.ok(m.stats.found > 0);
});

test("M2: past the picture budget nothing is searched live; the stage ends at the budget, not after a serial crawl", async () => {
  let t = 0;
  let live = 0;
  // Each live search costs one minute on the fake clock (the real run: 2.5 minutes a shot, 19 shots in film order).
  const slow = { id: "slow", layer: 1, kinds: ["image", "video"], cacheTtlSeconds: 60, rate: { capacity: 6000, windowSeconds: 60 }, search: async () => { live += 1; t += 60_000; return []; } };
  const m = await guard(chapterMedia({ chapter: "C1", markdown: USA_C1, providers: [slow], sleep: async () => {}, concurrency: 1, pictureBudgetMs: 25 * 60_000, clock: () => t }));
  assert.ok(m.shots.length > 25, "a whole chapter of shots");
  assert.ok(live <= 27, `live searches ${live}, at most the budget's 25 minutes (+ those already running)`);
  assert.ok(t <= 27 * 60_000, `stage took ${t / 60_000} fake minutes`);
});
