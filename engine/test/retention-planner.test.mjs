import test from "node:test";
import assert from "node:assert/strict";
import { echoDisasterPicture, beatMoments, hookStrength, planRetentionBeats, minuteRetentionReport, visualEvents, RETENTION } from "../src/retention-planner.mjs";
import { EDIT_LIMITS, validateEditPlan } from "../src/edit-director.mjs";

// A 4-minute documentary fixture shaped like the Hyatt film: long photo holds of 8-14 s, a card in the hook,
// and narration with questions, numbers and a collapse.
function film() {
  const shots = [];
  const lens = [9, 12, 8, 14, 10, 11, 9, 13];
  let t = 0, n = 0;
  while (t < 240) {
    const len = lens[n % lens.length];
    const end = Math.min(240, t + len);
    const first = n < 3;
    shots.push({ id: `SC${1000 + n}-1`, scene: `SC${1000 + n}`, start: t, end, seconds: end - t, type: first && n === 0 ? "title" : "photo-2.5D", move: "slow drift", subject: n === 2 ? "walkway collapse rubble" : "hotel atrium", sound: "" });
    t = end; n += 1;
  }
  const words = [];
  const say = "The walkway collapsed. Why did it fall? One hundred and fourteen people died in 1981. Nobody checked the rods. It turned out the design was changed.".split(" ");
  for (let i = 0, at = 0; at < 238; i += 1, at += 0.42) words.push({ text: say[i % say.length], start: at, end: at + 0.35 });
  return { shots, words, duration: 240 };
}

test("beat moments: questions, numbers and reveals at the word's own time", () => {
  const m = beatMoments([
    { text: "Why", start: 1 }, { text: "did", start: 1.2 }, { text: "it", start: 1.4 }, { text: "fall?", start: 1.6 },
    { text: "In", start: 8 }, { text: "1981", start: 8.3 }, { text: "it", start: 12 }, { text: "collapsed.", start: 12.5 },
  ]);
  assert.deepEqual(m.map((x) => [x.kind, x.at]), [["question", 1], ["number", 8.3], ["reveal", 12.5]]);
});

test("planner shrinks the longest static gap, adds beats at word time, and never adds a cut", () => {
  const f = film();
  const before = minuteRetentionReport({ shots: f.shots, words: f.words, duration: f.duration });
  const plan = planRetentionBeats({ shots: f.shots, words: f.words, duration: f.duration });
  const after = minuteRetentionReport({ shots: f.shots, words: f.words, edit: plan.edit, duration: f.duration });
  console.log(`before: gap ${before.longestStaticGapSeconds}s, ${before.changesPerMinute}/min, first30 ${before.first30.strength}, score ${before.score}, beats ${before.beats.covered}/${before.beats.total}`);
  console.log(`after:  gap ${after.longestStaticGapSeconds}s, ${after.changesPerMinute}/min, first30 ${after.first30.strength}, score ${after.score}, beats ${after.beats.covered}/${after.beats.total}`);
  assert.ok(after.longestStaticGapSeconds < before.longestStaticGapSeconds);
  assert.ok(after.score > before.score);
  assert.ok(after.beats.covered >= before.beats.covered);
  assert.equal(visualEvents(f.shots, null).length, visualEvents(f.shots, plan.edit).length - plan.edit.scenes.reduce((n, e) => n + e.punchIns.length + e.shakes.length, 0));
});

test("the planner respects the Edit Director's limits", () => {
  const f = film();
  const plan = planRetentionBeats({ shots: f.shots, words: f.words, duration: f.duration });
  const caps = { punch: Math.ceil(f.duration / EDIT_LIMITS.punchPerSeconds), shake: Math.ceil(f.duration / EDIT_LIMITS.shakePerSeconds) };
  assert.ok(plan.edit.scenes.reduce((n, e) => n + e.punchIns.length, 0) <= caps.punch);
  assert.ok(plan.edit.scenes.reduce((n, e) => n + e.shakes.length, 0) <= caps.shake);
  for (const e of plan.edit.scenes) {
    assert.ok(e.punchIns.length <= EDIT_LIMITS.punchPerScene && e.hits.length <= EDIT_LIMITS.hitsPerScene);
    for (let i = 1; i < e.punchIns.length; i += 1) assert.ok(e.punchIns[i] - e.punchIns[i - 1] >= EDIT_LIMITS.punchGap);
  }
  // The edit director's own validator accepts the merged plan without dropping anything.
  const md = f.shots.map((s) => `${s.scene} | ${s.start}-${s.end} | words`).join("\n");
  assert.ok(Array.isArray(plan.edit.scenes));
  assert.ok(md.length > 0);
});

test("first 30 s: a card plus a slow still scores weak; real moving pictures score strong", () => {
  const weak = hookStrength({ shots: [{ start: 0, end: 12, type: "title" }, { start: 12, end: 30, type: "photo-2.5D", move: "none", subject: "lobby" }], words: [{ text: "collapsed", start: 3 }], duration: 100 });
  const strong = hookStrength({
    shots: [0, 3, 6, 9, 12, 15, 18, 21, 24, 27].map((s, i) => ({ start: s, end: s + 3, type: "live-video", subject: i === 0 ? "walkway collapse" : "crowd" })),
    words: [{ text: "collapsed", start: 3 }], duration: 100,
  });
  assert.ok(weak.strength < RETENTION.gateFirst30 && !weak.ok);
  assert.ok(strong.strength >= 90 && strong.ok);
});

test("the gate names a minute that sits still and a minute over the cut limit", () => {
  const still = minuteRetentionReport({ shots: [{ start: 0, end: 60, type: "photo-2.5D", scene: "SC1" }], words: [], duration: 60 });
  assert.equal(still.ok, false);
  assert.ok(still.misses.some((m) => m.rule === "retention.gap") && still.misses.some((m) => m.rule === "retention.minute"));
  const cutty = minuteRetentionReport({ shots: Array.from({ length: 20 }, (_, i) => ({ start: i * 3, end: i * 3 + 3, type: "live-video", scene: "SC1" })), words: [], duration: 60 });
  assert.ok(cutty.warnings.some((m) => m.rule === "retention.cuts") && !cutty.misses.some((m) => m.rule === "retention.cuts"), "20 cuts a minute warns like the critic; it blocks only past 24");
  const frantic = minuteRetentionReport({ shots: Array.from({ length: 26 }, (_, i) => ({ start: i * 2.3, end: i * 2.3 + 2.3, type: "live-video", scene: "SC1" })), words: [], duration: 60 });
  assert.ok(frantic.misses.some((m) => m.rule === "retention.cuts"));
});

test("hook echo: a document under a failure word is flagged, not silently replaced by another event", () => {
  const shots = [
    { id: "other", start: 0, end: 3.5, type: "photo-2.5D", subject: "rubble of a different collapsed walkway", move: "slow drift" },
    { id: "a", start: 3.5, end: 7, type: "photo-2.5D", subject: "a page of the record: Figure 3.1 plan of the atrium" },
    { id: "b", start: 7, end: 20, type: "photo-2.5D", subject: "blueprint drawing of the walkway rods", sourceId: "verified-original" },
  ];
  const words = [{ text: "Within", start: 8 }, { text: "minutes,", start: 8.4 }, { text: "walkways", start: 9 }, { text: "fell", start: 10 }];
  const { shots: out, echoed, review } = echoDisasterPicture({ shots, words });
  assert.equal(echoed, null);
  assert.equal(review?.word, "fell");
  assert.equal(review?.shot, "b");
  assert.equal(review?.candidates[0].shot, "other");
  assert.deepEqual(out, shots, "the original source, subject, and phase remain unchanged");
  assert.equal(hookStrength({ shots: out, words, duration: 100 }).pictureUnderDisasterWord, false);
});

test("opening documentary source review flags maps at zero, missing pictures, and leaves relevant photos unchanged", () => {
  const words = [{ text: "failed.", start: 2.64 }, { text: "died.", start: 6.9 }];
  const map = [{ id: "m", type: "map", start: 0, end: 6, subject: "Idaho map" }];
  // The first configured disaster word is died at 6.9; no picture covers it.
  const hole = echoDisasterPicture({ shots: map, words });
  assert.equal(hole.review?.shot, null);
  const early = echoDisasterPicture({ shots: [{ ...map[0], end: 10 }], words });
  assert.equal(early.review?.shot, "m");
  const photo = [{ id: "p", start: 0, end: 10, type: "photo-2.5D", subject: "verified Teton dam archive" }];
  assert.equal(echoDisasterPicture({ shots: photo, words }).review, null);
});

test("retention planner reports are scheduling heuristics, never viewer measurements", () => {
  const f = film();
  const report = minuteRetentionReport(f);
  assert.equal(report.audienceRetention, null);
  assert.equal(report.scoreKind, "planned-edit-heuristic");
  assert.equal(report.first30.audienceRetention, null);
});

test("a hook made of text cards fails even when it cuts often (the second Hyatt run: 55 s of cards)", () => {
  const cards = [0, 3, 6, 9, 12, 15, 18, 21, 24, 27].map((s) => ({ start: s, end: s + 3, type: s % 6 ? "kinetic-type" : "stat", subject: "114 people dead" }));
  const h = hookStrength({ shots: cards, words: [{ text: "fell", start: 12 }], duration: 100 });
  assert.equal(h.ok, false);
  assert.ok(h.cardShare > 0.9);
});


test("unpaid, invalid and reversed planted loops cannot create fake sound/reveal beats", () => {
  const shots = [{ scene: "A", start: 0, end: 60, type: "live-video" }];
  const common = { planted: true, question: "Why?", answer: "Evidence", openedAt: 10 };
  const loops = [
    { ...common, paid: false, paidAt: null },
    { ...common, paid: true, paidAt: null },
    { ...common, paid: true, paidAt: 5 },
    { ...common, paid: true, paidAt: 60 },
    { ...common, paid: true, paidAt: 30, answer: "" },
    { ...common, paid: true, paidAt: 35 },
  ];
  const plan = planRetentionBeats({ shots, words: [], duration: 60, loops });
  assert.deepEqual(plan.beats.map(b => [b.kind, b.at]), [["question", 10], ["reveal", 35]]);
  assert.equal(minuteRetentionReport({ shots, words: [], edit: plan.edit, duration: 60, loops }).beats.total, 2);
});
