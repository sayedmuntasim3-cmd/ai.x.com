import test from "node:test";
import assert from "node:assert/strict";
import { filmRecipe, hookShotCeiling, recipeMeasures, recipeDeviations, recipeRows, HOUSE_HOOK } from "../src/film-recipe.mjs";
import { referenceTargets } from "../src/film-judge.mjs";
import { summarizeWatches, validateHook, summarizeHooks, bestHooks, hookTargetsFromSummary, buildHookRequest, measuredModuleText, MIN_HOOKS_FOR_TARGETS, HOOK_VISUALS } from "../src/youtube-watch.mjs";
import { ceilingsFor, PACE } from "../src/pacing.mjs";
import { attentionRules } from "../src/attention.mjs";
import { say } from "../src/messages.mjs";

const win = (visual = "real-footage") => ({ visual, what: "A bridge walkway falls into a crowded lobby" });
const hook = (i = 0) => ({
  videoId: `video${String(i).padStart(6, "0")}`, w0: win("climax-cold-open"), w1: win("real-footage"), w2: win("map"), w3: win("diagram-animation"),
  coldOpenIsClimax: i % 4 !== 0, cutsFirst30: 8 + (i % 5), musicStartsAtSec: 2 + (i % 3), firstSfxAtSec: i % 2 ? 4 : null, firstMapAtSec: 20 + i, firstRealFootageAtSec: 3,
  titlePromisePaidAtSec: 20 + i, firstRehookAtSec: 30 + (i % 7), 
});

test("validateHook accepts a sound answer, stores -1 as null, and refuses broken ones", () => {
  const raw = { ...hook(), firstSfxAtSec: -1 };
  const v = validateHook(raw);
  assert.equal(v.ok, true);
  assert.equal(v.value.firstSfxAtSec, null);
  assert.equal(validateHook({ ...hook(), w2: { visual: "dancing", what: "x y z" } }).ok, false);
  assert.equal(validateHook({ ...hook(), cutsFirst30: 900 }).ok, false);
  assert.equal(validateHook({ ...hook(), musicStartsAtSec: 500 }).ok, false);
  assert.equal(validateHook({ ...hook(), coldOpenIsClimax: "yes" }).ok, false);
  assert.equal(validateHook(null).ok, false);
});

test("the hook request clips the film to its first 75 s (one request, cached by the Worker)", () => {
  const r = buildHookRequest("rj-G_gmFWtE");
  assert.equal(r.contents[0].parts[0].videoMetadata.endOffset, "75s");
  assert.ok(HOOK_VISUALS.includes("climax-cold-open"));
});

test("hook summary: medians, modal picture per window, found share; targets only from 10 films", () => {
  const records = Array.from({ length: 12 }, (_, i) => ({ ...hook(i), firstSfxAtSec: i % 2 ? 4 : null }));
  const s = summarizeHooks(records);
  assert.equal(s.n, 12);
  assert.equal(s.windows[0].visual, "climax-cold-open");
  assert.equal(s.windows[2].visual, "map");
  assert.equal(s.at.firstSfxAtSec.found, 0.5);
  assert.ok(s.cutsFirst30.median >= 8 && s.cutsFirst30.median <= 12);
  assert.deepEqual(hookTargetsFromSummary(summarizeHooks(records.slice(0, 5))), {});
  const t = hookTargetsFromSummary(s);
  assert.ok(t.promisePaidBySec > 20 && t.musicBySec >= 2);
  assert.equal(t.sfxBySec, 4, "a moment found in half the films is a rule");
  assert.ok(t.windows.length === 4 && t.cutsFirst30.lo <= t.cutsFirst30.hi);
  assert.equal(bestHooks(records, 5).length, 5);
  assert.ok(bestHooks(records, 5)[0].score >= bestHooks(records, 5)[4].score);
  assert.equal(MIN_HOOKS_FOR_TARGETS, 10);
});

test("the recipe says measured or house floor, and the hook half stays house until enough first minutes are measured", () => {
  const house = filmRecipe({ n: 2, summary: {} });
  assert.equal(house.shot.source, "house floor");
  assert.equal(house.hook.cutsFirst30.median, HOUSE_HOOK.cutsFirst30.median);
  assert.equal(hookShotCeiling(house), null);
  const summary = summarizeHooks(Array.from({ length: 12 }, (_, i) => hook(i)));
  const measured = { n: 23, summary: { shotSeconds: { p25: 4.1, median: 4.5, p75: 7.1 }, graphicsShare: { p25: 0.28, median: 0.45, p75: 0.6 }, firstNumberAtSec: 15, firstStakeAtSec: 45, firstRevealAtFraction: 0.26, lastRevealAtFraction: 0.7 }, hook: { n: 12, targets: hookTargetsFromSummary(summary) } };
  const r = filmRecipe(measured);
  assert.match(r.shot.source, /measured in 23 films/);
  assert.equal(r.firstNumberBySec.value, 15);
  assert.match(r.hook.cutsFirst30.source, /measured in 12 first minutes/);
  assert.ok(hookShotCeiling(r) >= 2 && hookShotCeiling(r) <= 3.6);
});

test("planner and judge read ONE recipe: the same numbers, the same source", () => {
  const m = { n: 23, summary: { shotSeconds: { p25: 4.1, median: 4.5, p75: 7.1 }, graphicsShare: { p25: 0.28, median: 0.45, p75: 0.6 }, firstNumberAtSec: 15, firstStakeAtSec: 45, chapterGapSeconds: 316, firstRevealAtFraction: 0.26, lastRevealAtFraction: 0.7 } };
  const r = filmRecipe(m), j = referenceTargets(m);
  assert.equal(j.shotSeconds.value, r.shot.median);
  assert.equal(j.graphicsShare.value, r.graphics.median);
  assert.equal(j.firstNumberAtSec.value, r.firstNumberBySec.value);
  assert.equal(j.firstNumberAtSec.source, r.firstNumberBySec.source);
  // the attention rules take the number from the recipe, and a caller can still override it
  const late = [{ text: "The", start: 1 }, { text: "1981", start: 17 }];
  assert.ok(attentionRules({ duration: 60, shots: [{ start: 0 }], words: late, recipe: r }).failures.some((f) => /number/i.test(f)), "17 s is after the recipe's 15 s");
  assert.ok(!attentionRules({ duration: 60, shots: [{ start: 0 }], words: late, numberBySeconds: 20, recipe: r }).failures.some((f) => /number/i.test(f)));
});

test("pacing: a measured hook can only tighten the first-30-s ceiling, never loosen it", () => {
  assert.equal(ceilingsFor(null, filmRecipe({ n: 2, summary: {} })).hook, PACE.hook);
  const fast = filmRecipe({ n: 23, summary: {}, hook: { n: 12, targets: { cutsFirst30: { lo: 12, median: 15, hi: 18 } } } });
  assert.equal(ceilingsFor(null, fast).hook, 2);
  const slow = filmRecipe({ n: 23, summary: {}, hook: { n: 12, targets: { cutsFirst30: { lo: 5, median: 6, hi: 8 } } } });
  assert.equal(ceilingsFor(null, slow).hook, PACE.hook);
});

test("deviations: ok / low / high / unknown, and unknown is never a pass", () => {
  const r = filmRecipe({ n: 23, summary: { shotSeconds: { p25: 4.1, median: 4.5, p75: 7.1 }, graphicsShare: { p25: 0.28, median: 0.45, p75: 0.6 }, firstNumberAtSec: 15 } });
  const plan = { shots: [{ start: 0, end: 10 }, { start: 10, end: 20 }, { start: 20, end: 30, map: true }], narration: [{ start: 2, text: "A walkway fell." }, { start: 22, text: "114 people died" }], durationSeconds: 30 };
  const m = recipeMeasures(plan);
  assert.equal(m.shotSeconds, 10);
  assert.equal(m.cutsFirst30, 2);
  assert.equal(m.firstNumberAt, 22);
  const d = recipeDeviations(m, r);
  const by = Object.fromEntries(d.rows.map((x) => [x.id, x]));
  assert.equal(by.shotSeconds.status, "high");
  assert.equal(by.firstNumberAt.status, "high");
  assert.equal(by.cutsFirst30.status, "low");
  assert.equal(by.musicStartsAt.status, "unknown");
  assert.ok(d.off >= 3 && d.known < d.rows.length);
});

test("the studio table has an en and a bn label for every row, and the data module carries the hook block", () => {
  for (const row of recipeRows(filmRecipe())) for (const lang of ["en", "bn"]) assert.notEqual(say({ code: `recipe.${row.id}` }, lang), `recipe.${row.id}`);
  const text = measuredModuleText({ n: 1, updated: "2026-12-10", summary: summarizeWatches([]), hook: { summary: summarizeHooks(Array.from({ length: 11 }, (_, i) => hook(i))), best: [] } });
  assert.match(text, /"hook": \{/);
  assert.match(measuredModuleText({ n: 1, updated: null, summary: summarizeWatches([]), hook: null }), /"hook": null/);
});

import { drawingTime } from "../src/film-recipe.mjs";
import { judgeFrames } from "../src/frame-judge.mjs";
import { finishReport } from "../src/finish-report.mjs";

test("finish, recipe and judge count visible seconds once, excluding failed and text moments", () => {
  const video = [
    {start:0,end:6,type:"card",graphic:{template:"document"},shotType:"kinetic-type",kinetic:true},
    {start:6,end:15,type:"clip",graphic:{template:"span"},moment:{template:"span",at:13,seconds:5}},
    {start:15,end:17,type:"clip",graphic:{template:"span"},moment:{template:"span",at:15,seconds:2,failed:true}},
    {start:17,end:20,type:"card",shotType:"map"}
  ].map((v,i)=>({...v,id:String(i)}));
  const timeline = {video,durationSeconds:20};
  assert.deepEqual(finishReport(timeline).drawings,{seconds:5,share:.25,first:13});
  assert.equal(recipeMeasures(timeline).graphicsShare,.25);
  assert.equal(recipeMeasures(timeline).firstMapAt,13);
  assert.match(judgeFrames({timeline}).dimensions.find(d=>d.id==="mechanism").measure,/^25%/);
  assert.equal(drawingTime([...video,...video,{start:19,end:30,map:true}],20).seconds,5);
  assert.equal(drawingTime([{type:"black",map:true,start:0,end:5}],5).seconds,0);
});
