import { test } from "node:test";
import assert from "node:assert/strict";
import { checkFrameJudgeRecord, DIMENSIONS, frameJudgeRecord, judgeFrames, rangeScore, sampleTimes } from "../src/frame-judge.mjs";
import { referenceFilm, weakFilm } from "./fixtures/judge-films.mjs";

test("a frame is sampled every 2 seconds", () => {
  const t = sampleTimes(10);
  assert.equal(t.length, 5);
  assert.ok(t.every((x, i) => x >= i * 2 && x < i * 2 + 2));
});

test("calibration: a recipe-following film scores 8 or more, the weak Hyatt-shaped film about 3.7", () => {
  const ref = judgeFrames(referenceFilm());
  const weak = judgeFrames(weakFilm());
  assert.ok(ref.score !== null && ref.score >= 8, `reference ${ref.score}`);
  assert.equal(ref.ready, true);
  assert.equal(ref.measured, 10);
  assert.ok(weak.score !== null && Math.abs(weak.score - 3.7) <= 0.3, `weak ${weak.score}`);
  assert.equal(weak.ready, false);
  assert.deepEqual(ref.dimensions.map((d) => d.id), [...DIMENSIONS]);
});

test("a film with one dimension under 5 is not Ready even when the average is 8", () => {
  const f = referenceFilm();
  f.timeline.music = []; f.timeline.sfx = []; f.sound = { score: 0 };
  const r = judgeFrames(f);
  assert.ok(/** @type {number} */ (r.dimensions.find((d) => d.id === "sound")?.score) < 5);
  assert.equal(r.ready, false);
});

test("a missing input is unmeasured, not a zero; under 7 measured gives no score", () => {
  const f = referenceFilm();
  const r = judgeFrames({ ...f, packaging: null });
  assert.equal(r.dimensions.find((d) => d.id === "title")?.score, null);
  assert.equal(r.measured, 8);
  assert.ok(r.score !== null);
  const bare = judgeFrames({ timeline: { durationSeconds: 10, video: [] } });
  assert.equal(bare.score, null);
  assert.equal(bare.ready, false);
});

test("every failing dimension names shots, seconds and a change in both languages", () => {
  const r = judgeFrames(weakFilm());
  const failing = r.dimensions.filter((d) => d.score !== null && d.score < 8);
  assert.ok(failing.length >= 8);
  for (const d of failing) {
    assert.ok(d.fixes.length >= 1 || ["variety"].includes(d.id), `${d.id} has no fix order`);
    for (const f of d.fixes) {
      assert.ok(f.change.en.length > 10 && f.change.bn.length > 10);
      assert.ok(f.to >= f.from);
      if (f.auto) assert.ok(f.shots.length > 0);
    }
  }
  assert.ok(r.fixOrders.some((f) => f.auto && f.action === "repick"));
  assert.ok(r.fixOrders.some((f) => f.action === "insert-mechanism" || f.action === "split-hook"));
});

test("top 3 weaknesses, worst first, en + bn; the record passes its own check", () => {
  const r = judgeFrames(weakFilm());
  assert.equal(r.weaknesses.length, 3);
  assert.ok(r.weaknesses[0].score <= r.weaknesses[2].score + 3);
  for (const w of r.weaknesses) assert.ok(w.text.en && w.text.bn && w.text.bn !== w.text.en);
  const rec = frameJudgeRecord(r, { at: "2026-12-10T00:00:00Z" });
  assert.equal(rec.outOf, 10);
  assert.equal(checkFrameJudgeRecord(rec).ok, true);
  assert.equal(checkFrameJudgeRecord({ ...rec, score: 11 }).ok, false);
  assert.equal(checkFrameJudgeRecord({ ...rec, weaknesses: [{ text: { en: "x", bn: "" } }] }).ok, false);
});

test("frozen frames lower motion and name the shots", () => {
  const f = referenceFilm();
  f.frames = f.frames.map((x, i) => (i < 40 ? { ...x, diff: 0.0 } : x));
  const m = judgeFrames(f).dimensions.find((d) => d.id === "motion");
  assert.ok(m && m.score !== null && m.score < 8);
  assert.ok(m.fixes[0].shots.length > 0);
});

test("rangeScore: inside the range 8-10, under it proportional, over it falls slowly", () => {
  const r = { lo: 0.1, median: 0.2, hi: 0.3 };
  assert.equal(rangeScore(0.2, r), 10);
  assert.ok(rangeScore(0.1, r) >= 8);
  assert.ok(rangeScore(0.05, r) < 8);
  assert.ok(rangeScore(0.5, r) < 8 && rangeScore(0.5, r) >= 3);
});

test("W12: soft clicks are marks, not hits: 65 clicks beside 17 real hits in 5.6 minutes do not push the rate over the house limit", () => {
  const mk = (/** @type {number} */ clicks) => {
    const f = referenceFilm();
    const dur = 336;
    f.timeline.durationSeconds = dur;
    f.timeline.sfx = [...Array.from({ length: 17 }, (_, i) => ({ token: "AUTO-IMPACT", kind: "hit", start: 10 + i * 19, end: 11 })), ...Array.from({ length: clicks }, (_, i) => ({ token: "AUTO-CLICK", kind: "hit", start: 5 + i * 5, end: 5.2 }))];
    return judgeFrames(f).dimensions.find((d) => d.id === "sound");
  };
  assert.equal(mk(65).score, mk(0).score);
});

test("a kinetic-type card that carries a drawing or a map is not a text page (Jeddah run 50233509756)", () => {
  const f = referenceFilm();
  const tl = /** @type {any} */ (f.timeline);
  const before = judgeFrames(f).dimensions.find((d) => d.id === "textPages")?.score;
  const half = tl.video.slice(0, Math.ceil(tl.video.length / 2));
  for (const s of half) Object.assign(s, { type: "card", shotType: "kinetic-type", text: "Wind pushes it sideways", graphic: { template: "mechanism", preset: "tower-wind-sway" } });
  const drawn = judgeFrames(f).dimensions.find((d) => d.id === "textPages")?.score;
  for (const s of half) delete s.graphic;
  const plain = judgeFrames(f).dimensions.find((d) => d.id === "textPages")?.score;
  assert.equal(drawn, before, "drawn cards do not count as text");
  assert.ok(Number(plain) < Number(drawn), "the same cards without their drawing do");
});

test("animation coverage proxy discloses what it measures and does not certify decoded animation quality", () => {
  const f = referenceFilm();
  const tl = /** @type {any} */ (f.timeline);
  const card = tl.video.find(s => s.graphic || s.shotType === "diagram");
  assert.ok(card);
  card.graphic = {template:"mechanism",data:{cinema:{place:"teton-dam",shot:"collapse",url:"fixture-only"}}};
  const a = judgeFrames(f).dimensions.find(d => d.id === "mechanism");
  assert.ok(a);
  assert.match(a.measure,/graphics coverage/);
  assert.match(a.measure,/event-specific cinema planned/);
  assert.match(a.measure,/animation meaning and timing not verified/);
  const staticFrames = {...f,frames:f.frames.map(x=>({...x,diff:0}))};
  const b=judgeFrames(staticFrames).dimensions.find(d=>d.id==="mechanism");
  assert.equal(a.score,b?.score,"coverage is unchanged by decoded movement; it must not be presented as verified quality");
});
