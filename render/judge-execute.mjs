/**
 * W14 part 2: the frame judge's NON-picture fix orders, executed by calling what already exists (no second copy):
 *   add-move / split-hook   -> engine/src/pacing.mjs paceVideo (beats inside the recipe's hook ceiling), engine/src/cut-budget.mjs
 *                              budgetCuts (never over the critic's cut limit), engine/src/retention-planner.mjs planRetentionBeats
 *                              (a push-in and a hit at every spoken question, number and reveal)
 *   insert-mechanism        -> render/design-fill.mjs designFor (the graphic the shot's own spoken words support: mechanism,
 *                              timeline, date stamp, report page; never invented)
 *   retime-card             -> engine/src/visual-editor.mjs editVisuals (documents cropped, variety), then each card given its reading time
 *   add-sound               -> planRetentionBeats' hits become timeline sfx; the music bed is stretched under the whole film
 *   retitle                 -> engine/src/packaging-plus.mjs titleShortlist (the kit's own candidates, the niche market ledger)
 *   remake-thumbnails       -> render/thumb-guarantee.mjs (needs the film's frames: returned as `delegated`, the runner calls it)
 * Pure over a timeline COPY: the input is never changed. The result is the revised timeline (what the judge re-scores), the revised
 * edit plan, and what was changed / delegated / could not be run, each with its reason. The patched timeline is a plan, not a new
 * film: it becomes pictures only when the render step reads it, so a score after execution is labelled `planned`.
 */
import { budgetCuts } from "../engine/src/cut-budget.mjs";
import { paceVideo } from "../engine/src/pacing.mjs";
import { planRetentionBeats } from "../engine/src/retention-planner.mjs";
import { editVisuals } from "../engine/src/visual-editor.mjs";
import { titleShortlist } from "../engine/src/packaging-plus.mjs";
import { spokenOver } from "../engine/src/blank-shots.mjs";
import { designFor } from "./design-fill.mjs";

/** The orders this module runs on a plan (the rest are picture swaps, or packaging the runner handles). */
export const EXECUTABLE_ACTIONS = Object.freeze(["split-hook", "add-move", "insert-mechanism", "retime-card", "add-sound"]);
const clone = (/** @type {any} */ v) => JSON.parse(JSON.stringify(v));
const TEXT = new Set(["title", "quote", "document", "kinetic-type"]);

/**
 * @typedef {{ action: string, dimension: string, shots: string[], from: number, to: number }} Order
 * @param {{ orders: Order[], timeline: any, words?: any[], edit?: any, facts?: Record<string, any>, market?: any, titleCandidates?: string[], titleCheck?: (t: string, c: any) => { problems: string[] } }} o
 */
export function executeOrders(o) {
  const tl = clone(o.timeline);
  tl.video = [...(tl.video ?? [])].sort((a, b) => a.start - b.start);
  const captions = tl.captions ?? [];
  /** @type {{ action: string, executor: string, what: string }[]} */
  const changes = [];
  /** @type {{ action: string, runner: string, why: string }[]} */
  const delegated = [];
  /** @type {{ action: string, why: string }[]} */
  const unrun = [];
  let edit = o.edit ?? null;
  let title = null;
  const has = (/** @type {string} */ a) => o.orders.filter((x) => x.action === a);
  const idsOf = (/** @type {Order[]} */ list) => new Set(list.flatMap((x) => x.shots));

  // 1. Hook cuts and frozen shots: beats first, then the cut budget, then the retention planner's push-ins.
  if (has("split-hook").length || has("add-move").length) {
    const paced = paceVideo(tl.video, { captions });
    const budget = budgetCuts(paced.video, { captions });
    tl.video = budget.video;
    changes.push({ action: "split-hook", executor: "pacing.paceVideo + cut-budget.budgetCuts", what: `${paced.report.split} long shot(s) split into beats (${paced.report.openingCuts} cuts in the opening), ${budget.report.joined} cut(s) joined to stay inside the critic's limit` });
    const plan = planRetentionBeats({ shots: tl.video, words: o.words ?? [], edit });
    edit = plan.edit;
    let moved = 0;
    // The planner's punch-ins and shakes belong to the shot they fall in, as seconds from that shot's start (the render's own shape).
    for (const sc of edit.scenes ?? []) for (const key of /** @type {const} */ (["punchIns", "shakes"])) for (const t of sc[key] ?? []) {
      const s = tl.video.find((v) => t >= v.start && t < v.end);
      const rel = s ? Math.round((t - s.start) * 1000) / 1000 : null;
      if (s && rel !== null && !(s[key] ?? []).includes(rel)) { s[key] = [...(s[key] ?? []), rel].sort((a, b) => a - b); moved += 1; }
    }
    // The planner's own record of what it placed; the render reads `edit` (punchIns, shakes, hits) at its word times.
    for (const v of tl.video) if (v.still && !v.move && !TEXT.has(v.shotType) && !v.graphic) { v.move = { kind: "push", amount: 0.03, why: "judge: a frozen picture gets a slow push-in" }; v.still = false; moved += 1; }
    changes.push({ action: "add-move", executor: "retention-planner.planRetentionBeats", what: `${plan.beats.length} spoken beat(s) planned, ${plan.filled.length} long stretch(es) filled, ${moved} shot(s) given a move` });
  }

  // 2. A picture where the words explain how it works becomes the graphic those words support.
  for (const ord of has("insert-mechanism")) {
    let n = 0;
    for (const id of ord.shots) {
      const s = tl.video.find((v) => v.id === id);
      if (!s || s.graphic) continue;
      const g = designFor(spokenOver(captions, s.start, s.end) || (tl.narration ?? []).filter((x) => x.end > s.start && x.start < s.end).map((x) => x.text).join(" "));
      if (!g) { unrun.push({ action: "insert-mechanism", why: `${id}: its spoken words support no graphic (nothing is invented)` }); continue; }
      s.graphic = { template: g.template, data: g.data };
      s.designFill = true;
      if (["timeline", "datestamp", "document"].includes(g.template)) s.shotType = g.template;
      n += 1;
    }
    if (n) changes.push({ action: "insert-mechanism", executor: "design-fill.designFor", what: `${n} picture(s) became the graphic their own words support` });
  }

  // 3. Text pages: documents cropped, variety, then every card given its reading time (taken from the longest neighbour).
  if (has("retime-card").length) {
    const ed = editVisuals(tl.video, { facts: o.facts, narrationAt: (a, b) => spokenOver(captions, a, b) });
    tl.video = ed.video;
    if (ed.changes.length) changes.push({ action: "retime-card", executor: "visual-editor.editVisuals", what: `${ed.changes.length} document/variety change(s)` });
    let retimed = 0;
    for (const id of idsOf(has("retime-card"))) {
      const i = tl.video.findIndex((v) => v.id === id);
      const c = tl.video[i];
      if (!c || !TEXT.has(c.shotType)) continue;
      const need = 0.8 + 0.25 * String(c.title || c.text || c.chip || "").split(/\s+/).filter(Boolean).length;
      const have = c.end - c.start;
      const give = need - have;
      const next = tl.video[i + 1];
      if (give > 0 && next && next.end - next.start - give >= 1.5) { c.end += give; next.start = c.end; retimed += 1; }
      else if (give > 0) unrun.push({ action: "retime-card", why: `${id}: no neighbour can give ${give.toFixed(1)} s` });
      if (have > 8) { c.end = c.start + 8; if (next) next.start = c.end; retimed += 1; }
    }
    if (retimed) changes.push({ action: "retime-card", executor: "judge retime (reading time 0.8 s + 0.25 s a word, at most 8 s)", what: `${retimed} card(s) retimed` });
  }

  // 4. Sound: the planner's hits become sfx events; the music bed covers the whole film.
  if (has("add-sound").length) {
    const plan = planRetentionBeats({ shots: tl.video, words: o.words ?? [], edit });
    edit = plan.edit;
    const dur = Number(tl.durationSeconds) || 0;
    const haveHits = new Set((tl.sfx ?? []).map((/** @type {any} */ x) => Math.round(x.start * 10)));
    let added = 0;
    tl.sfx ??= [];
    for (const sc of edit.scenes ?? []) for (const h of sc.hits ?? []) {
      if (haveHits.has(Math.round(h.at * 10))) continue;
      tl.sfx.push({ token: String(h.sound ?? "AUTO-HIT"), kind: "hit", scene: sc.scene, start: h.at, end: Math.round((h.at + 0.5) * 100) / 100 });
      added += 1;
    }
    let bed = false;
    if (dur && (tl.music ?? []).length) { const last = tl.music[tl.music.length - 1]; if (last.end < dur) { last.end = dur; bed = true; } }
    else if (dur) { tl.music = [{ cue: "M01", start: 0, end: dur }]; bed = true; }
    changes.push({ action: "add-sound", executor: "retention-planner hits + music bed", what: `${added} sound hit(s) at spoken beats${bed ? ", music bed stretched under the whole film" : ""}` });
  }

  // 5. Packaging.
  if (has("retitle").length) {
    if (o.market && o.titleCandidates?.length) {
      const list = titleShortlist(o.titleCandidates, o.market, { check: o.titleCheck });
      const best = Array.isArray(list) ? list[0] : list?.shortlist?.[0] ?? list?.titles?.[0];
      const t = typeof best === "string" ? best : best?.title;
      if (t) { title = t; changes.push({ action: "retitle", executor: "packaging-plus.titleShortlist", what: `best passing title: ${t}` }); }
      else unrun.push({ action: "retitle", why: "no candidate passes the title rules; a new title needs the brain" });
    } else unrun.push({ action: "retitle", why: "no title candidates or no market ledger were given" });
  }
  if (has("remake-thumbnails").length) delegated.push({ action: "remake-thumbnails", runner: "render/thumb-guarantee.mjs", why: "needs the finished film's frames" });

  tl.notes = [...(tl.notes ?? []), `judge: executed ${changes.map((c) => c.action).join(", ") || "nothing"}`];
  return { timeline: tl, edit, title, changes, delegated, unrun };
}
