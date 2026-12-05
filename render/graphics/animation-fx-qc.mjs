// animation-fx-qc: measures the kit's animations the way a viewer's eye would, on the real page the
// renderer draws. Three things can make a mechanism animation worthless even when its spec is correct:
// it freezes (the drawing stops moving and the film looks like a held slide), its words leave the
// title-safe area, or the failing part never turns red. This module measures all three; the film keeps
// its existing fallback when Playwright is missing.
//
// Usage (writes docs/missions/proof/motion/fx-qc.json):
//   node render/graphics/animation-fx-qc.mjs [--out <file>] [preset ...]
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { MECH_PRESETS, MOTION_TEMPLATES, presetSpec, TONE } from "./motion-kit.mjs";
import { loadPlaywright } from "./render-graphic.mjs";

/** The title-safe margin the kit's own layout rules use (5 %). */
export const QC_SAFE_MARGIN = 0.05;
/** A text box this far outside the safe area is a finding. The kit's own slow push can move a kicker a
 *  pixel or two; a real crop risk is larger than that, so the gate allows the smaller drift. */
export const QC_TOLERANCE_PX = 2;
/** How many frames are sampled across an animation; enough to see a freeze at any step, cheap to run. */
export const QC_SAMPLES = 9;

/** @param {number} width @param {number} height @param {number} [margin] */
export function safeBox(width, height, margin = QC_SAFE_MARGIN) {
  const dx = width * margin, dy = height * margin;
  return { left: dx, top: dy, right: width - dx, bottom: height - dy };
}

/**
 * How far a box leaves the safe area, in pixels of each edge (0 when inside).
 * @param {{ left: number, top: number, right: number, bottom: number }} box
 * @param {{ left: number, top: number, right: number, bottom: number }} safe
 */
export function boxOverflow(box, safe) {
  return {
    left: Math.max(0, safe.left - box.left),
    top: Math.max(0, safe.top - box.top),
    right: Math.max(0, box.right - safe.right),
    bottom: Math.max(0, box.bottom - safe.bottom),
  };
}

/**
 * The margin finding for one text box, or null when it is inside the safe area within tolerance.
 * @param {{ label: string, box: { left: number, top: number, right: number, bottom: number } }} item
 * @param {{ left: number, top: number, right: number, bottom: number }} safe
 * @param {number} [tolerance]
 */
export function marginProblem(item, safe, tolerance = QC_TOLERANCE_PX) {
  const o = boxOverflow(item.box, safe);
  const worst = Math.max(o.left, o.top, o.right, o.bottom);
  if (worst <= tolerance) return null;
  const edge = Object.entries(o).sort((a, b) => b[1] - a[1])[0][0];
  return `${item.label}: ${Math.round(worst)} px outside the ${edge} safe edge`;
}

/**
 * Motion measured from a signature per sampled frame: two equal neighbours are a frozen stretch.
 * @param {string[]} signatures
 */
export function frozenReport(signatures) {
  let frozen = 0, longest = 0, run = 0;
  for (let i = 1; i < signatures.length; i += 1) {
    if (signatures[i] === signatures[i - 1]) { frozen += 1; run += 1; longest = Math.max(longest, run); }
    else run = 0;
  }
  return { samples: signatures.length, frozen, longestFreeze: longest, moving: signatures.length > 1 && frozen < signatures.length - 1 };
}

const sha = (/** @type {Buffer} */ b) => createHash("sha1").update(b).digest("hex");
const isRed = (/** @type {string} */ c) => /229,\s*83,\s*61|#e5533d/i.test(c);

/**
 * Run the three checks over one animation page. Throws when the template is unknown or Playwright is
 * missing, so the caller can say "not measured" instead of quietly passing.
 * @param {{ template: string, data: any, width?: number, height?: number, seconds?: number, fps?: number,
 *   samples?: number, browser?: any }} o
 */
export async function qcAnimation(o) {
  const tpl = /** @type {any} */ (MOTION_TEMPLATES)[o.template];
  if (!tpl) throw new Error(`animation-fx-qc: unknown template ${o.template}`);
  const width = o.width ?? 1920, height = o.height ?? 1080;
  const fps = o.fps ?? 30, seconds = o.seconds ?? 8;
  const samples = Math.max(3, Math.min(24, o.samples ?? QC_SAMPLES));
  const html = /** @type {(d: any, f: any) => string} */ (tpl.html)(o.data, { width, height, fps, seconds });
  const pw = o.browser ? null : loadPlaywright();
  if (!o.browser && !pw) throw new Error("animation-fx-qc: playwright is not installed");
  const browser = o.browser ?? (await pw.chromium.launch());
  const own = !o.browser;
  const page = await browser.newPage({ viewport: { width, height } });
  const problems = [];
  try {
    await page.setContent(html);
    const signatures = [];
    for (let i = 0; i < samples; i += 1) {
      const t = (seconds - 0.05) * (i / (samples - 1)) + 0.05;
      await page.evaluate((/** @type {number} */ x) => /** @type {any} */ (window).__seek(x), t);
      signatures.push(sha(await page.screenshot({ type: "png" })));
    }
    const motion = frozenReport(signatures);
    if (!motion.moving) problems.push(`frozen: the drawing does not change across ${samples} frames`);
    else if (motion.frozen > 2) problems.push(`frozen: ${motion.frozen} of ${samples - 1} frame pairs are identical`);

    // Text must stay in the title-safe area, and inside the frame at all.
    const boxes = await page.evaluate(() => {
      const sels = ["svg text.l", ".cap", ".nm", ".ln", ".kick", ".fz", ".src", ".tag"];
      const out = [];
      for (const el of document.querySelectorAll(sels.join(","))) {
        const text = (el.textContent ?? "").trim();
        if (!text) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        out.push({ label: text, box: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } });
      }
      return out;
    });
    const safe = safeBox(width, height);
    const margin = [];
    for (const item of boxes) {
      const p = marginProblem(item, safe);
      if (p) margin.push(p);
    }
    problems.push(...margin.map((m) => `safe area: ${m}`));

    // A part marked as failing must have turned red by the end of the animation.
    const marks = await page.evaluate(() => {
      return [...document.querySelectorAll("[data-fail]")].map((el) => {
        const st = getComputedStyle(el);
        return { stroke: st.stroke, fill: st.fill };
      });
    });
    const failRed = { marks: marks.length, red: marks.filter((m) => /229,\s*83,\s*61/i.test(m.stroke) || /229,\s*83,\s*61/i.test(m.fill)).length };
    if (marks.length && !failRed.red) problems.push(`failure colour: none of ${marks.length} failing parts is red`);
    return { template: o.template, seconds, safe, samples, motion, margin, failRed, problems, ok: problems.length === 0 };
  } finally {
    await page.close();
    if (own) await browser.close();
  }
}

/** All 25 curated mechanism drawings, measured one by one. @param {{ browser?: any }} [o] */
export async function qcAllPresets(o = {}) {
  const pw = o.browser ? null : loadPlaywright();
  if (!o.browser && !pw) throw new Error("animation-fx-qc: playwright is not installed");
  const browser = o.browser ?? (await pw.chromium.launch());
  const own = !o.browser;
  const reports = [];
  try {
    for (const name of Object.keys(MECH_PRESETS)) {
      const report = await qcAnimation({ template: "mechanism", data: presetSpec(/** @type {any} */ (name), { source: "Schematic, not to scale" }), browser, seconds: 8 });
      reports.push({ preset: name, ...report });
    }
  } finally {
    if (own) await browser.close();
  }
  return reports;
}

async function main() {
  const arg = (/** @type {string} */ k, /** @type {string} */ d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const out = arg("--out", "docs/missions/proof/motion/fx-qc.json");
  const only = process.argv.slice(2).filter((a) => !a.startsWith("--") && a !== out);
  if (!loadPlaywright()) {
    console.error("animation-fx-qc: playwright is not installed; nothing was measured.");
    process.exit(2);
  }
  const reports = only.length
    ? await qcAllPresets().then((all) => all.filter((r) => only.includes(/** @type {string} */ (r.preset))))
    : await qcAllPresets();
  mkdirSync(dirname(fileURLToPath(new URL(`../../${out}`, import.meta.url))), { recursive: true });
  writeFileSync(fileURLToPath(new URL(`../../${out}`, import.meta.url)), `${JSON.stringify({ checkedAt: new Date().toISOString(), red: TONE.red, reports }, null, 2)}\n`);
  let bad = 0;
  for (const r of reports) {
    const tag = r.ok ? "ok " : "BAD";
    console.log(`${tag} ${String(r.preset).padEnd(20)} frozen=${r.motion.frozen} margin=${r.margin.length} red=${r.failRed.red}/${r.failRed.marks}`);
    for (const p of r.problems.slice(0, 4)) console.log(`    - ${p}`);
    if (!r.ok) bad += 1;
  }
  console.log(`${reports.length - bad} of ${reports.length} animations pass; report -> ${out}`);
  if (bad) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
