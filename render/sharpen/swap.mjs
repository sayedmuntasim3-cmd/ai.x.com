/**
 * Stage 3 (pictures sharp and clear), once on the canonical timeline (render-film.mjs guardTimeline): every picture on
 * screen is measured for real detail (render/sharpen/detail.mjs), and
 *   - a clip a viewer sees as blurred (detail under BLURRY) gives way to the first of its shot's spares that is sharp;
 *   - a still too small to be saved by the upscaler (enlarged more than TINY_ENLARGE to fill the frame) gives way to a
 *     spare that can be shown sharp, or, with none, is refused like a broken picture (the bank or a designed card takes it).
 * Stills between (soft scans, pictures enlarged up to 3x) stay: the render's upscaler (sharpen.mjs) sharpens them.
 *
 * Measured before this (run 50536700611, the 23-min Teton film): 55 shots blurry, 5 of them stills of 232-350 px
 * shown 5-8x enlarged, 26 Pixabay clips blurry.
 */
import { wearRecord } from "../../engine/src/credit-chips.mjs";
import { isSmallEventClip } from "../clip-probe.mjs";
import { SHARP, TINY_ENLARGE, detailClass } from "./detail.mjs";

/** A spare still must reach the frame at no more than this enlargement (the upscaler makes 2x sharp). */
export const SPARE_STILL_ENLARGE = 2;
/** A spare clip must show at least this much detail to replace a blurred one. */
export const SPARE_CLIP_EFF = 1280;
/**
 * A clip leaves the screen only under this detail: moving footage of the right thing is worth some softness (archive
 * film is often 720p), so only a clearly blurred clip (a 2015 stock clip at ~670 px) gives way, and to a moving spare first.
 */
export const CLIP_GO_EFF = 960;
/** A soft clip (under this) is upgraded too, but only to a moving spare of its own shot that is truly sharp (UPGRADE_EFF). */
export const CLIP_SOFT_EFF = 1200;
export const UPGRADE_EFF = 1440;

/** @param {any} v */
const isStill = (v) => Boolean(v.still) || /\.(jpe?g|png|webp|tiff?)(?:$|[?#])/i.test(String(v.url ?? ""));

/** Where in a clip the viewer looks: the middle of the shot's window. @param {any} v @param {number} fps */
export function lookAt(v, fps) {
  const secs = Number(v.frames) > 0 ? Number(v.frames) / fps : Number(v.end) - Number(v.start) || 3;
  return Math.max(0, (Number(v.sourceIn) || 0) + secs / 2);
}

/**
 * Whether a measured picture must leave the screen, and why. Pure.
 * @param {{ still: boolean, m: { enlarge: number, eff: number | null } }} x
 */
export function mustGo(x) {
  if (x.still) return x.m.enlarge > TINY_ENLARGE ? `too small to show sharp (enlarged ${x.m.enlarge.toFixed(1)}x)` : "";
  return x.m.eff !== null && x.m.eff < CLIP_GO_EFF ? `blurred clip (detail ${x.m.eff} px across 1920)` : "";
}

/** Whether a measured spare may take a shot. Pure. @param {{ still: boolean, m: { enlarge: number, eff: number | null } }} x */
export function spareGood(x) {
  if (x.still) return x.m.enlarge <= SPARE_STILL_ENLARGE;
  return x.m.eff === null || x.m.eff >= SPARE_CLIP_EFF;
}

/**
 * @param {any[]} video the timeline's shots (changed in place)
 * @param {{ fps: number, bank?: any[], fetch: (url: string) => Promise<string>, measure: (file: string, at: number) => Promise<{ w: number, h: number, enlarge: number, eff: number | null }>, bad: Set<string>, why: Map<string, string>, log?: (s: string) => void, parallel?: number }} o
 */
export async function sharpSwap(video, o) {
  const log = o.log ?? (() => {});
  /** @type {Map<string, Promise<any>>} */
  const memo = new Map();
  const measureUrl = (/** @type {string} */ url, /** @type {number} */ at, /** @type {boolean} */ still) => {
    const k = still ? url : `${url}@${at.toFixed(1)}`;
    if (!memo.has(k)) memo.set(k, o.fetch(url).then((f) => o.measure(f, still ? 0 : at)).catch(() => null));
    return /** @type {Promise<any>} */ (memo.get(k));
  };
  const shots = video.filter((v) => v?.type === "clip" && v.url && /^https?:/i.test(String(v.url)) && !o.bad.has(String(v.url)));
  const used = new Map();
  for (const v of shots) used.set(String(v.url), (used.get(String(v.url)) ?? 0) + 1);
  const before = { sharp: 0, soft: 0, blurry: 0, flat: 0, unread: 0 };
  const report = { measured: 0, before, swapped: /** @type {any[]} */ ([]), refused: /** @type {any[]} */ ([]), kept: 0, bankRefused: 0, eventClips: 0 };
  const lanes = Math.max(1, o.parallel ?? 4);
  let next = 0;
  const work = async () => {
    while (next < shots.length) {
      const v = shots[next++];
      const still = isStill(v);
      const m = await measureUrl(String(v.url), lookAt(v, o.fps), still);
      if (!m) { before.unread += 1; continue; }
      report.measured += 1;
      /** @type {any} */ (before)[detailClass(m.eff)] += 1;
      v.detail = { eff: m.eff, enlarge: m.enlarge };
      // A bank's hand-picked footage of the event is soft and known to be: nobody can film that night again, and a still in its
      // place loses the only moving picture of it. All eight Deepwater clips read 384-576 px here and would all have gone.
      if (!still && isSmallEventClip(v.url, m.h)) { report.eventClips += 1; continue; }
      const soft = !still && m.eff !== null && m.eff < CLIP_SOFT_EFF;
      const why = mustGo({ still, m }) || (soft ? `soft clip (detail ${m.eff} px across 1920)` : "");
      if (!why) continue;
      const upgradeOnly = !mustGo({ still, m });
      // The first spare of the shot that is sharp and least used elsewhere takes its place.
      let took = null;
      // Least used first; for a clip, moving spares before stills (stage 4: keep the film moving).
      const spares = [...(v.spares ?? [])].sort((a, b) => (still ? 0 : Number(Boolean(a.still)) - Number(Boolean(b.still))) || (used.get(String(a.url)) ?? 0) - (used.get(String(b.url)) ?? 0));
      let tried = 0;
      for (const s of spares) {
        if (!s?.url || o.bad.has(String(s.url))) continue;
        // A soft clip is only upgraded to a truly sharp moving spare, and only two are tried (each is a download).
        if (upgradeOnly && (s.still || tried >= 2)) continue;
        // Distinct pictures matter as much as sharp ones (pictures score = distinct share): a soft clip is upgraded only to
        // a picture not yet on screen; a blurred or tiny one may take a picture already shown once, never more.
        const shown = used.get(String(s.url)) ?? 0;
        if (shown >= (upgradeOnly ? 1 : 2)) continue;
        tried += 1;
        const sm = await measureUrl(String(s.url), s.still ? 0 : Number(s.sourceIn) || 3, Boolean(s.still));
        const good = upgradeOnly ? Boolean(sm) && sm.eff !== null && sm.eff >= UPGRADE_EFF : Boolean(sm) && spareGood({ still: Boolean(s.still), m: sm });
        // Counted again and claimed at once: several shots are measured side by side, and one picture was given to all of them.
        if (good && (used.get(String(s.url)) ?? 0) < (upgradeOnly ? 1 : 2)) { used.set(String(s.url), (used.get(String(s.url)) ?? 0) + 1); took = { s, sm }; break; }
      }
      if (took) {
        const { s, sm } = took;
        report.swapped.push({ id: v.id, from: v.url, to: s.url, why, detail: sm.eff, kind: `${still ? "still" : "clip"}->${s.still ? "still" : "clip"}` });
        used.set(String(v.url), (used.get(String(v.url)) ?? 1) - 1);
        v.spares = (v.spares ?? []).filter((/** @type {any} */ x) => x !== s);
        v.url = s.url;
        wearRecord(v, s);
        v.sourceIn = s.still ? 0 : Number(s.sourceIn) || 0; // a part of a long archive film keeps its second
        v.detail = { eff: sm.eff, enlarge: sm.enlarge };
        if (s.still) { v.still = true; delete v.speed; } else { delete v.still; delete v.move; delete v.frame; delete v.focus; }
      } else if (upgradeOnly) {
        // a soft clip with no sharp moving spare keeps its place
      } else if (still) {
        // A tiny still with no spare is refused like a broken picture; a blurred clip with no sharp spare stays (moving
        // footage of the right thing beats a card) and is counted.
        o.bad.add(String(v.url));
        o.why.set(String(v.url), why);
        report.refused.push({ id: v.id, url: v.url, why });
      } else report.kept += 1;
    }
  };
  await Promise.all(Array.from({ length: lanes }, work));
  // The bank's pictures fill shots after this (repairEmptyShots): a still too small to show sharp is refused there too
  // (run 50648141946: a 350x263 bank picture filled two shots, 5.5x enlarged).
  const bankUrls = [...new Set((o.bank ?? []).map((/** @type {any} */ e) => String(e?.url ?? e?.mediaUrl ?? "")).filter((/** @type {string} */ u) => /\.(jpe?g|png|webp|tiff?)(?:$|[?#])/i.test(u) && !o.bad.has(u)))];
  let bankNext = 0;
  const bankWork = async () => {
    while (bankNext < bankUrls.length) {
      const u = bankUrls[bankNext++];
      const m = await measureUrl(u, 0, true);
      if (m && m.enlarge > TINY_ENLARGE) { o.bad.add(u); o.why.set(u, `too small to show sharp (enlarged ${m.enlarge.toFixed(1)}x)`); report.bankRefused += 1; }
    }
  };
  await Promise.all(Array.from({ length: lanes }, bankWork));
  // Later passes (the hook floor and the visual editor's picture strategy) also draw from the bank: a tiny picture leaves
  // the bank list itself, so no pass can bring it back (run 50664149817: the 350x263 bank picture returned after the guard).
  if (Array.isArray(o.bank) && report.bankRefused) {
    const keep = o.bank.filter((/** @type {any} */ e) => !o.bad.has(String(e?.url ?? e?.mediaUrl ?? "")) || !/too small/.test(String(o.why.get(String(e?.url ?? e?.mediaUrl ?? "")) ?? "")));
    o.bank.splice(0, o.bank.length, ...keep);
  }
  const n = report.measured || 1;
  log(`Sharpness: ${report.measured} picture shot(s) measured: sharp ${before.sharp} (${Math.round((100 * before.sharp) / n)}%), soft ${before.soft}, blurry ${before.blurry}, unread ${before.unread}; ${report.swapped.length} swapped for a sharp spare (${["clip->clip", "clip->still", "still->clip", "still->still"].map((k) => `${k} ${report.swapped.filter((x) => x.kind === k).length}`).join(", ")}), ${report.refused.length} tiny still(s) refused (and ${report.bankRefused} tiny bank picture(s)), ${report.kept} blurred clip(s) kept (no sharp spare), ${report.eventClips} soft clip(s) of the event itself kept. Soft stills go to the upscaler (SHARP >= ${SHARP} px).`);
  for (const x of report.swapped.slice(0, 8)) log(`Sharpness: ${x.id} ${x.why} -> spare with detail ${x.detail ?? "?"} px (${String(x.to).slice(0, 90)}).`);
  for (const x of report.refused.slice(0, 8)) log(`Sharpness: ${x.id} refused, ${x.why} (${String(x.url).slice(0, 90)}).`);
  return report;
}
