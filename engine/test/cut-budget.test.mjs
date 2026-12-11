import test from "node:test";
import assert from "node:assert/strict";
import { budgetCuts, cutCounts, CUT_BUDGET } from "../src/cut-budget.mjs";

const fps = 30;
/** shots of `len` seconds from 0, ids SC000n-1, with an optional parent-beat pattern */
function film(total, len, extra = () => ({})) {
  const out = [];
  for (let t = 0, n = 0; t < total - 0.001; t += len, n += 1) {
    const end = Math.min(total, t + len);
    out.push({ id: `SC${String(n).padStart(4, "0")}-1`, start: t, end, frames: Math.round((end - t) * fps), type: "clip", ...extra(n) });
  }
  return out;
}

test("a dense film (3 s shots, 20 cuts a minute) fits the budget and stays contiguous", () => {
  const v = film(300, 3);
  assert.ok(Math.max(...cutCounts(v)) >= 19);
  const r = budgetCuts(v, { fps });
  assert.ok(Math.max(...r.report.after) <= CUT_BUDGET.perMinute, JSON.stringify(r.report.after));
  assert.equal(r.video[0].start, 0);
  assert.equal(r.video.at(-1).end, 300);
  for (let i = 1; i < r.video.length; i += 1) assert.ok(Math.abs(r.video[i].start - r.video[i - 1].end) < 0.001);
  assert.ok(r.video.every((s) => s.end - s.start <= CUT_BUDGET.maxJoined + 0.001));
  assert.ok(r.video.filter((s) => s.end - s.start > 6).every((s) => s.punchIns?.length), "a hold over 6 s has a new angle");
  assert.equal(v.length, 100, "input untouched");
});

test("beats of one picture are joined before two different pictures", () => {
  // 60 s: pairs of 1.5 s beats of one picture (40 shots) must be rejoined, never the pair boundaries.
  const v = [];
  for (let k = 0; k < 20; k += 1) {
    v.push({ id: `SC${k}-1`, start: k * 3, end: k * 3 + 1.5, frames: 45, type: "clip", beat: 1, beats: 2 });
    v.push({ id: `SC${k}-1.2`, start: k * 3 + 1.5, end: k * 3 + 3, frames: 45, type: "clip", beat: 2, beats: 2 });
  }
  const r = budgetCuts(v, { fps, perMinute: 20 });
  assert.ok(Math.max(...r.report.after) <= 20);
  const ids = new Set(r.video.map((s) => s.id.replace(/\.\d+$/, "")));
  assert.equal(ids.size, 20, "no picture was dropped");
});

test("cuts on a phrase boundary survive, cuts inside a phrase go first", () => {
  const v = film(60, 3); // 19 cuts in minute 0 (cut times 3,6,...,57)
  // captions end exactly at every other cut: those are phrase boundaries
  const captions = v.filter((s, i) => i % 2 === 0 && i > 0).map((s) => ({ start: s.start - 3, end: s.start }));
  const r = budgetCuts(v, { fps, captions });
  const kept = r.video.slice(1).map((s) => s.start);
  const onPhrase = kept.filter((t) => captions.some((c) => Math.abs(c.end - t) < 0.3)).length;
  assert.equal(onPhrase, captions.length, `all ${captions.length} phrase-boundary cuts survive (${onPhrase} of ${kept.length} kept cuts)`);
});

test("designed moments are never joined; a film already under budget is unchanged", () => {
  const v = film(60, 3, (n) => (n % 2 ? { counter: { to: 5 } } : {}));
  const r = budgetCuts(v, { fps });
  assert.ok(r.video.filter((s) => s.counter).length === v.filter((s) => s.counter).length);
  const calm = film(120, 6);
  const same = budgetCuts(calm, { fps });
  assert.equal(same.report.joined, 0);
  assert.equal(same.video.length, calm.length);
});
