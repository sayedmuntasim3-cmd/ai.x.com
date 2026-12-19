import assert from "node:assert/strict";
import test from "node:test";
import { SOUND_RULES, SOUND_STORY, actBedAssignments, actGainExpression, countActBedChanges, effectsSayWords, filmActs, sfxViolations, soundGate, soundLine, soundScore, soundStory, syncOffsets } from "../src/sound-score.mjs";

const words = [
  { start: 10, end: 10.4, text: "In" }, { start: 10.4, end: 10.9, text: "1981," }, { start: 20, end: 20.5, text: "114" }, { start: 20.5, end: 21, text: "died" },
  { start: 40, end: 40.5, text: "forty" },
];

test("box 10: an effect on a spoken number or two effects under 8 s apart break the rules", () => {
  const bad = sfxViolations([{ start: 5, end: 6, token: "BOOM", kind: "hit" }, { start: 9, end: 9.5, token: "CLICK", kind: "hit" }, { start: 20.1, end: 20.4, token: "HIT", kind: "hit" }, { start: 30, end: 31, token: "BED", kind: "bed" }], words);
  assert.equal(bad.length, 2, JSON.stringify(bad));
  assert.match(bad[0].why, /4 s after the last effect/);
  assert.ok(bad.some((b) => /spoken number "114"/.test(b.why)));
  assert.equal(sfxViolations([{ start: 5, end: 6, token: "A", kind: "hit" }, { start: 14, end: 15, token: "B", kind: "hit" }], words).length, 0);
});

test("box 10: a graphic number is matched to its spoken word and a miss over 0.3 s fails the release", () => {
  const off = syncOffsets([{ at: 20.1, number: "114", id: "SC1" }, { at: 11.5, number: "1981", id: "SC2" }], words);
  assert.deepEqual(off.map((o) => o.id), ["SC1", "SC2"]);
  assert.ok(Math.abs(off[0].offset - 0.1) < 1e-6);
  const fine = soundScore({ master: { integratedLufs: -14, truePeakDbtp: -1.5 }, duckingDb: 20, sfx: [{ start: 5, end: 6, token: "BOOM", kind: "hit" }], words, graphics: [{ at: 20.1, number: "114", id: "SC1" }] });
  assert.equal(fine.score, 10);
  assert.equal(soundGate(fine).ok, true);
  const late = soundScore({ master: { integratedLufs: -14, truePeakDbtp: -1.5 }, duckingDb: 20, sfx: [], words, graphics: [{ at: 20.9, number: "114", id: "SC1" }] });
  assert.equal(soundGate(late).ok, false);
  assert.match(soundGate(late).problems[0], /off by more than 0.3 s/);
});

test("box 10: a part with no data says not measured and adds no points; the fixture film scores 5.1/10 on its two measured parts", () => {
  const card = soundScore({ master: { integratedLufs: -15.5, truePeakDbtp: -0.2 }, duckingDb: 15, sfx: null, words: null, graphics: null });
  assert.equal(card.measuredParts, 2);
  assert.equal(card.parts.find((p) => p.id === "effects").measured, false);
  assert.match(card.parts.find((p) => p.id === "effects").reason, /^not measured/);
  assert.equal(card.parts.find((p) => p.id === "loudness").score, 4.6); // 1.5 LU off the -14 target, past the 0.5 allowance (-3), and 0.8 dB over the true-peak limit (-2.4)
  assert.equal(card.parts.find((p) => p.id === "voice-over-music").score, 5.5); // 3 dB short of the 18 dB gap
  assert.equal(card.score, 5.1, "the mean of the two measured parts only");
  assert.equal(soundScore({}).score, null);
  assert.equal(SOUND_RULES.gapMin, 18);
  assert.match(soundLine(card), /^sound: /);
});

test("C2: the film's four acts are calm, tension, the collapse and the aftermath", () => {
  const acts = filmActs({ durationSeconds: 100, video: [{ start: 0, end: 100 }], sfx: [{ token: "AUTO-BOOM", start: 60, end: 62 }] });
  assert.deepEqual(acts.map((a) => a.id), ["calm", "tension", "impact", "aftermath"]);
  assert.equal(acts[2].start, 60);
  assert.equal(acts[3].end, 100);
  // The largest number's impact is the collapse when no boom exists; a film with none still has its acts.
  assert.equal(filmActs({ durationSeconds: 90, video: [{ start: 0, end: 90, counter: true, text: "114" }], sfx: [{ token: "AUTO-IMPACT", start: 40, end: 41 }] })[2].start, 40);
  assert.equal(filmActs({ durationSeconds: 90, video: [{ start: 0, end: 90 }], sfx: [] }).length, 4);
  assert.deepEqual(filmActs({}), []);
});

test("C2: act-bed coverage comes from the dominant cue actually spanning each act", () => {
  const acts = [
    { id: "calm", start: 0, end: 22 },
    { id: "tension", start: 22, end: 60 },
    { id: "impact", start: 60, end: 66 },
    { id: "aftermath", start: 66, end: 100 },
  ];
  const oneLongCue = [{ cue: "one-bed", start: 0, end: 100 }];
  const one = actBedAssignments(acts, oneLongCue);
  assert.deepEqual(one.map((x) => x.cue), ["one-bed", "one-bed", "one-bed", "one-bed"]);
  assert.equal(countActBedChanges(one), 1, "one file over the whole film is one bed, not four act changes");

  const actual = actBedAssignments(acts, [
    { cue: "calm", start: 0, end: 22 },
    { cue: "tension", start: 22, end: 60 },
    { cue: "impact", start: 60, end: 66 },
    { cue: "aftermath", start: 66, end: 100 },
  ]);
  assert.equal(countActBedChanges(actual), 4);
  const missing = actBedAssignments(acts, [
    { cue: "calm", start: 0, end: 22 },
    { cue: "tension", start: 22, end: 60 },
    { cue: "aftermath", start: 66, end: 100 },
  ]);
  assert.equal(countActBedChanges(missing), 3, "an act whose audio failed to load cannot count as a bed");
  const absent = actBedAssignments(acts, []);
  assert.equal(countActBedChanges(absent), 0);
});

test("C2: the story card asks for four beds, a 1.2-2.2 s held breath with a hit, and effects only on their words", () => {
  const words = [{ start: 58, end: 58.4, text: "The" }, { start: 58.4, end: 58.9, text: "steel" }, { start: 58.9, end: 59.3, text: "hanger" }];
  const t = {
    durationSeconds: 100, video: [{ start: 0, end: 100 }], music: [{ cue: "M01", start: 0, end: 100 }],
    sfx: [{ token: "AUTO-BOOM", start: 60, end: 62 }, { token: "AUTO-CREAK", start: 58.5, end: 59.2, kind: "fx" }, { token: "AUTO-SIREN", start: 80, end: 81, kind: "fx" }],
    words,
  };
  const before = soundStory(t);
  assert.equal(before.silenceSeconds, SOUND_STORY.silence);
  assert.equal(before.impact, true);
  assert.equal(before.beds, 1);
  assert.equal(before.ok, false);
  assert.ok(before.problems.some((p) => /bed changes for 1 of 4 acts/.test(p)));
  // The siren at 80 s has no word asking for it; the creak sits under "steel hanger".
  assert.deepEqual(before.unjustified.map((u) => u.token), ["AUTO-SIREN"]);
  const after = soundStory({
    ...t,
    music: [
      { cue: "calm-bed", start: 0, end: 22 },
      { cue: "tension-bed", start: 22, end: 60 },
      { cue: "impact-bed", start: 60, end: 66 },
      { cue: "aftermath-bed", start: 66, end: 100 },
    ],
  });
  assert.equal(after.beds, 4);
  assert.deepEqual(after.bedAssignments.map((x) => x.cue), ["calm-bed", "tension-bed", "impact-bed", "aftermath-bed"]);
  assert.equal(after.score, 8);
  assert.ok(!after.problems.some((p) => /bed/.test(p)));
  assert.ok(effectsSayWords([{ token: "AUTO-IMPACT", start: 60, end: 61 }], []).length === 0, "the collapse hit is a beat, not place sound");
  const quiet = soundStory({ durationSeconds: 100, video: [{ start: 0, end: 100 }], sfx: [], music: [{ cue: "M01", start: 0, end: 100 }] });
  assert.equal(quiet.impactAt, null);
  assert.ok(quiet.problems.some((p) => /no collapse moment/.test(p)));
  assert.match(actGainExpression([{ id: "tension", start: 0, end: 10 }]), /^1(\*|$)/);
  assert.match(actGainExpression([{ id: "impact", start: 0, end: 10 }]), /1\.2/);
});

test("C2: a story part joins the card and the release; an act problem stops the film", () => {
  const story = soundStory({ durationSeconds: 100, video: [{ start: 0, end: 100 }], sfx: [{ token: "AUTO-BOOM", start: 60, end: 62 }], music: [{ cue: "M01", start: 0, end: 100 }], words: [] });
  const card = soundScore({ story, master: { integratedLufs: -14, truePeakDbtp: -1.5 }, duckingDb: 20, sfx: [{ token: "AUTO-BOOM", start: 60, end: 62 }], words: [], graphics: [] });
  assert.equal(card.parts.find((p) => p.id === "story-arc").measured, true);
  const storyPart = card.parts.find((p) => p.id === "story-arc");
  assert.equal(storyPart.value.beds, 1, "one loaded music cue spanning all four acts is only one bed change");
  assert.deepEqual(storyPart.value.bedAssignments.map((x) => x.cue), ["M01", "M01", "M01", "M01"]);
  assert.equal(soundGate(card).ok, false);
  assert.match(soundGate(card).problems[0], /^story:/);
  const good = soundScore({ story: { ...story, ok: true, problems: [], score: 10 }, master: { integratedLufs: -14, truePeakDbtp: -1.5 }, duckingDb: 20, sfx: [], words: [], graphics: [] });
  assert.equal(soundGate(good).ok, true);
});

test("W12: voice clarity is a measured part and a too-loud bed stops the film", () => {
  const loud = soundScore({ clarity: { measured: true, marginLu: 8, pauseLiftLu: 2, problems: ["voice clarity: only 8 LU under"] } });
  const part = loud.parts.find((p) => p.id === "voice-clarity");
  assert.equal(part.measured, true);
  assert.ok(part.score < 8);
  assert.equal(soundGate(loud).ok, false);
  const clear = soundScore({ clarity: { measured: true, marginLu: 16.4, pauseLiftLu: 8.3, problems: [] } });
  assert.equal(clear.parts.find((p) => p.id === "voice-clarity").score, 10);
  assert.equal(soundScore({}).parts.find((p) => p.id === "voice-clarity").measured, false);
});

test("W12: a soft click is a mark, not a hit: it is not judged for spacing, but still must not land on a spoken number", () => {
  const sfx = [{ token: "AUTO-IMPACT", kind: "hit", start: 10, end: 11 }, { token: "AUTO-CLICK", kind: "hit", start: 12, end: 12.18 }, { token: "AUTO-CLICK", kind: "hit", start: 14, end: 14.18 }];
  assert.deepEqual(sfxViolations(sfx, []), []);
  const bad = sfxViolations(sfx, [{ start: 13.9, end: 14.3, text: "1981" }]);
  assert.equal(bad.length, 1);
  assert.match(bad[0].why, /spoken number/);
});

test("impactMoment reads the timeline's moments object as well as a list (self-test 19 crash)", async () => {
  const { impactMoment, filmActs } = await import("../src/sound-score.mjs");
  assert.equal(impactMoment({ moments: { strongest: { at: 12 } } })?.at, 12);
  assert.equal(impactMoment({ moments: [{ at: 7 }] })?.at, 7);
  assert.equal(impactMoment({ moments: {} }), null);
  assert.equal(filmActs({ durationSeconds: 60, moments: { strongest: { at: 30 } }, video: [{ start: 0, end: 60 }] }).length, 4);
});
