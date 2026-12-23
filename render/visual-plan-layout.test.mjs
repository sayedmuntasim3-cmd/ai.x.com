// No planned drawing may print one thing on another: words on words, or a line, a box or a coast through words that have
// no plate behind them, and nothing at all under the title, the step line or the credit. Measured in the browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { planGraphic } from "./visual-plan.mjs";
import { loadPlaywright } from "./graphics/render-graphic.mjs";
import { MOTION_TEMPLATES } from "./graphics/motion-kit.mjs";
import { TEMPLATES } from "./graphics/templates.mjs";
import { sectionKinds } from "./graphics/explanation-plan.mjs";

const dir = new URL("../docs/voices/v5/", import.meta.url);
const plans = readdirSync(dir).filter((f) => f.endsWith(".visuals.json")).map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")));
// A machine whose browser is older than the installed Playwright can name it here.
const executablePath = process.env.ZUPONA_CHROMIUM || (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);

/** Runs in the page: every pair printed on each other. */
function overlaps() {
  const seen = (el) => { for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) < 0.3) return false; } return true; };
  const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left + 2, t: r.top + 3, r: r.right - 2, b: r.bottom - 3 }; };
  const texts = [];
  for (const el of document.querySelectorAll(".kick, .cap, .foot div, .tag .nm, .tag .co, svg text, .lb, .nv, .yr, .lab, .year, .tl-label, .row .label")) {
    if (!el.textContent.trim() || !seen(el)) continue;
    // A block element is as wide as its container: measure its letters.
    const range = document.createRange(); range.selectNodeContents(el);
    const r = el instanceof SVGElement ? el.getBoundingClientRect() : range.getBoundingClientRect();
    if (!r.width) continue;
    texts.push({ words: el.textContent.trim().slice(0, 30), l: r.left + 2, t: r.top + 3, r: r.right - 2, b: r.bottom - 3, frame: el.matches(".kick, .cap, .foot div"), plate: Boolean(el.closest("[data-plate]")) });
  }
  const out = [];
  const meet = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  for (let i = 0; i < texts.length; i += 1) for (let j = i + 1; j < texts.length; j += 1) if (meet(texts[i], texts[j])) out.push(`"${texts[i].words}" x "${texts[j].words}"`);
  for (const t of texts) if (t.l < 0 || t.r > innerWidth || t.t < 0 || t.b > innerHeight) out.push(`"${t.words}" off the frame`);
  for (const shape of document.querySelectorAll("svg path, svg rect, svg circle, svg line, svg polyline")) {
    // The map's own sea fills the frame: it is the ground the words are printed on.
    const full = shape.getBoundingClientRect();
    if (full.width >= innerWidth && full.height >= innerHeight) continue;
    if (shape.closest("defs, mask, marker") || !seen(shape) || typeof shape.getTotalLength !== "function") continue;
    const m = shape.getScreenCTM(), length = shape.getTotalLength();
    if (!m || !length) continue;
    const style = getComputedStyle(shape);
    if (style.stroke === "none" && (style.fill === "none" || Number(style.fillOpacity) < 0.05)) continue;
    const scale = Math.hypot(m.a, m.b) || 1;
    const points = [];
    for (let d = 0; d <= length; d += 3 / scale) { const p = shape.getPointAtLength(d); points.push([m.a * p.x + m.c * p.y + m.e, m.b * p.x + m.d * p.y + m.f]); }
    const whole = box(shape);
    const filled = style.fill !== "none" && Number(style.fillOpacity) >= 0.05 && shape.tagName !== "line";
    for (const t of texts) {
      if (t.plate) continue;
      const crossed = points.some(([x, y]) => x > t.l && x < t.r && y > t.t && y < t.b);
      if (crossed || (t.frame && filled && meet(whole, t))) out.push(`${shape.tagName} through "${t.words}"`);
    }
  }
  return [...new Set(out)];
}

test("no planned drawing prints a label, a title, a credit or the drawing on another", { skip: !loadPlaywright() }, async () => {
  const browser = await loadPlaywright().chromium.launch(executablePath ? { executablePath } : {});
  const found = [];
  try {
    // The planner's own dam sections obey the same rule, with the words and numbers a film can give them.
    const sections = [...sectionKinds].map((k) => ({ quote: `section ${k}`, graphic: { template: "mechanism", data: { title: "Foundation movement", sectionView: k, mode: "Possible mechanism", values: [5, 8], actionAt: 0.7, detail: "about 200 cubic feet a day", steps: ["Section", "Foundation movement"] } } }));
    for (const plan of [...plans, { moments: sections }]) for (const moment of plan.moments) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const g = planGraphic(moment);
      const kit = /** @type {any} */ (MOTION_TEMPLATES)[g.template] ?? /** @type {any} */ (TEMPLATES)[g.template];
      await page.setContent(kit.html(g.data, { width: 1280, height: 720, fps: 30, frames: 180, seconds: 6 }), { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      const bad = new Set();
      for (const t of [2.2, 3.8, 5.4]) { await page.evaluate((s) => /** @type {any} */ (window).__seek(s), t).catch((e) => { throw new Error(`${moment.quote}: ${e.message}`); }); for (const o of await page.evaluate(overlaps)) bad.add(o); }
      await page.close();
      if (bad.size) found.push(`${moment.quote.slice(0, 40)}: ${[...bad].join("; ")}`);
    }
  } finally { await browser.close(); }
  assert.equal(found.length, 0, `${found.length} drawing(s) overlap:\n${found.join("\n")}`);
});
