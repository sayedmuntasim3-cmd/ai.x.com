#!/usr/bin/env node
/**
 * Sync measured on what is on screen: the finished timeline, not the picture plan (run 53134580227 read 29 % from the plan
 * and 36 % from its own timeline, and "steel", "pipe" and "sea floor" stood on screen in drawings whose record said nothing).
 * A picture's record is what names the picture (its title, its words on screen, its bank caption); a drawing's record is the
 * text really visible in it, read from its own page second by second. Nothing the plan only asked for counts (brief, query).
 * The same measure, bar and weight as before (engine/src/visual-sync.mjs, film-score.mjs).
 *   node render/screen-sync.mjs --timeline out/film.timeline.json --run run
 * Writes <run>/screen-sync.json. Never stops a film.
 */
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { bankCaption } from "../engine/src/bank-captions.mjs";
import { visualSync } from "../engine/src/visual-sync.mjs";
import { TEMPLATES } from "./graphics/templates.mjs";
import { MOTION_TEMPLATES } from "./graphics/motion-kit.mjs";
import { loadPlaywright } from "./graphics/render-graphic.mjs";

const WIDTH = 1280, HEIGHT = 720;
/** A drawing changes while it plays: it is read once in each stretch of this many seconds. */
export const SLICE = 0.25;

const words = (/** @type {any[]} */ parts) => parts.filter(Boolean).join(" ");

/**
 * The finished timeline as the shots visualSync reads. Pure but for `seen`, which answers what text a drawing shows at
 * these times of its own clock. @param {any[]} video @param {any[]} bank @param {(shot: any, times: number[]) => Promise<string[]>} seen
 */
export async function screenShots(video, bank, seen) {
  const byUrl = new Map((bank ?? []).map((e) => [String(e.url), e]));
  /** @type {any[]} */
  const out = [];
  let unread = 0;
  for (const v of video ?? []) {
    const start = Number(v.start), end = Number(v.end);
    if (v.graphic?.template) {
      const n = Math.max(1, Math.round((end - start) / SLICE)), step = (end - start) / n;
      const times = Array.from({ length: n }, (_, i) => (i + 0.5) * step);
      let texts;
      try { texts = await seen(v, times); } catch { unread += 1; texts = times.map(() => ""); }
      texts.forEach((text, i) => out.push({ id: `${v.id}@${i}`, start: start + i * step, end: start + (i + 1) * step, text }));
      continue;
    }
    const entry = byUrl.get(String(v.url ?? ""));
    const record = entry ? bankCaption({ sourceUrl: entry.sourcePageUrl })?.title ?? entry.caption : "";
    out.push({ id: String(v.id), start, end, text: words([v.text, v.chip, v.title, v.sourceTitle, record]) });
  }
  return { shots: out, unread };
}

/** The text a drawing's page really shows at each time: drawn, not faded out, inside the frame. @param {any} page */
export const drawingReader = (page) => async (/** @type {any} */ shot, /** @type {number[]} */ times) => {
  const { template, data } = shot.graphic;
  const tpl = /** @type {any} */ (TEMPLATES)[template] ?? /** @type {any} */ (MOTION_TEMPLATES)[template];
  const seconds = Number(shot.end) - Number(shot.start);
  // A new document for each drawing: setContent keeps the old page's names, and the next drawing's script would not run.
  await page.goto("about:blank");
  await page.setContent(tpl.html(data, { width: WIDTH, height: HEIGHT, fps: 30, seconds, bar: 0 }, false), { waitUntil: "load" });
  const out = [];
  for (const t of times) {
    out.push(await page.evaluate(([at, w, h]) => {
      /** @type {any} */ (window).__seek(at);
      const shown = [];
      for (const el of document.body.querySelectorAll("*")) {
        if (el.closest("script, style, defs, title")) continue;
        const own = [...el.childNodes].filter((c) => c.nodeType === 3).map((c) => c.textContent).join("").trim();
        if (!own) continue;
        const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
        if (!r.width || !r.height || x < 0 || x > w || y < 0 || y > h) continue;
        let seen = 1;
        for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
          const s = getComputedStyle(n);
          seen *= s.display === "none" || s.visibility === "hidden" ? 0 : Number(s.opacity);
        }
        if (seen >= 0.5) shown.push(own);
      }
      return shown.join(" ");
    }, [t, WIDTH, HEIGHT]));
  }
  return out;
};

const json = async (/** @type {string} */ f, /** @type {any} */ none) => readFile(f, "utf8").then(JSON.parse, (e) => { if (none === undefined) throw e; return none; });

/** @param {{ timeline: string, run: string, log?: (s: string) => void }} o */
export async function screenSyncRun(o) {
  const log = o.log ?? ((s) => console.log(s));
  const timeline = await json(o.timeline);
  const said = await json(join(o.run, "words.json"));
  const bank = await json(join(o.run, "topic-bank.json"), []);
  const browser = await loadPlaywright().chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
    const { shots, unread } = await screenShots(timeline.video, bank, drawingReader(page));
    const r = visualSync({ words: said.words ?? said, shots });
    const doc = { basis: "screen", unreadDrawings: unread, accuracy: r.accuracy, exactAccuracy: r.exactAccuracy, total: r.total, landed: r.landed, noPicture: r.noPicture, pass: r.pass, items: r.items.slice(0, 400) };
    await writeFile(join(o.run, "screen-sync.json"), JSON.stringify(doc, null, 1));
    log(`Picture sync on screen: ${r.accuracy === null ? "n/a" : Math.round(r.accuracy * 1000) / 10}% (${r.landed} of ${r.total} spoken things${unread ? `; ${unread} drawing(s) could not be read` : ""}).`);
    return doc;
  } finally { await browser.close(); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const get = (/** @type {string} */ k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : ""; };
  screenSyncRun({ timeline: get("--timeline"), run: get("--run") || "run" }).catch((e) => { console.log(`! Sync on screen was not measured (${String(e?.message ?? e).slice(0, 200)}).`); });
}
