import assert from "node:assert/strict";
import test from "node:test";
import { collapseFromWords, impactMoment, landsRiser, sfxViolations } from "../src/sound-score.mjs";
import { settleEffects } from "../src/timeline.mjs";

/** A narration read at 2.5 words a second; `lines` maps a second to the sentence said there. */
function film(seconds, lines) {
  const words = [];
  let t = 0;
  const say = (s) => { for (const text of s.split(" ")) { words.push({ text, start: Math.round(t * 100) / 100, end: Math.round((t + 0.35) * 100) / 100 }); t += 0.4; } };
  const due = Object.entries(lines).map(([at, s]) => [Number(at), s]).sort((a, b) => a[0] - b[0]);
  while (t < seconds - 5) { if (due.length && t >= due[0][0]) say(due.shift()[1]); else say("The crew kept working on the long wall."); }
  return words;
}
const endOf = (words, text, from = 0) => words.find((w) => w.text === text && w.start >= from).end;

test("the collapse is the line that tells it in the middle of the film, not the hook, the lesson or a supposing", () => {
  const words = film(600, {
    0: "The crest of the dam sagged, and collapsed into the hole.",
    120: "If the dam collapsed, the towns below would drown.",
    330: "At that minute the crest of the dam sagged, and collapsed into the hole. Two minutes later the wall broke apart.",
    560: "The dam collapsed because of the rock.",
  });
  const got = collapseFromWords(words, 600);
  assert.ok(got && Math.abs(got.at - endOf(words, "hole.", 300)) < 0.1, JSON.stringify(got));
  // An early chapter flash's boom never wins over it.
  const hit = impactMoment({ words, durationSeconds: 600, sfx: [{ token: "AUTO-BOOM", kind: "hit", start: 100, end: 101 }], video: [] });
  assert.equal(hit?.at, got.at);
});

test("a film whose words tell no failure has no told collapse, and a sound in its first quarter is not one", () => {
  const words = film(600, {});
  assert.equal(collapseFromWords(words, 600), null);
  assert.equal(impactMoment({ words, durationSeconds: 600, sfx: [{ token: "AUTO-BOOM", kind: "hit", start: 100, end: 101 }], video: [] }), null);
  assert.equal(impactMoment({ words, durationSeconds: 600, sfx: [{ token: "AUTO-BOOM", kind: "hit", start: 100, end: 101 }, { token: "AUTO-BOOM", kind: "hit", start: 400, end: 401 }], video: [] })?.at, 400);
});

test("a riser and the hit it climbs into are one effect; two such pairs still need their 8 s", () => {
  const riser = (s) => ({ token: "AUTO-RISER", kind: "hit", start: s, end: s + 2 });
  const boom = (s) => ({ token: "AUTO-BOOM", kind: "hit", start: s, end: s + 1 });
  assert.equal(landsRiser(riser(10), boom(12)), true);
  assert.equal(landsRiser(riser(10), boom(15)), false);
  assert.equal(sfxViolations([riser(10), boom(12)], []).length, 0);
  assert.ok(sfxViolations([riser(10), boom(12), riser(16), boom(18)], []).length > 0);
  assert.ok(sfxViolations([boom(12), boom(15)], []).length > 0);
});

test("settleEffects: the collapse has its boom, no rule is broken, beds stay, and settling twice changes nothing", () => {
  const words = film(120, {}).map((w) => (Math.abs(w.start - 40) < 0.21 ? { ...w, text: "1976" } : w));
  const video = Array.from({ length: 24 }, (_, i) => ({ id: `S${i}`, type: "clip", start: i * 5, end: i * 5 + 5 }));
  const number = words.find((w) => w.text === "1976");
  const sfx = [
    { token: "AUTO-AMB-WIND", kind: "bed", start: 0, end: 120 },
    { token: "AUTO-WHOOSH", kind: "hit", start: 10, end: 10.5 }, { token: "AUTO-IMPACT", kind: "hit", start: 13, end: 14 },
    { token: "AUTO-IMPACT", kind: "hit", start: number.start + 0.1, end: number.start + 1 },
    { token: "AUTO-IMPACT", kind: "hit", start: 72, end: 73 }, { token: "AUTO-WHOOSH", kind: "hit", start: 76, end: 76.5 },
  ];
  const input = JSON.stringify(sfx);
  const out = settleEffects(sfx, words, video, { collapseAt: 70, duration: 120 });
  assert.equal(JSON.stringify(sfx), input, "pure");
  assert.deepEqual(sfxViolations(out, words), []);
  assert.ok(out.some((e) => e.token === "AUTO-BOOM" && Math.abs(e.start - 70) < 0.5));
  assert.equal(out.filter((e) => e.kind === "bed").length, 1);
  assert.ok(out.some((e) => e.token === "AUTO-IMPACT" && e.start === 13), "the bigger of two neighbours stays");
  assert.deepEqual(settleEffects(out, words, video, { collapseAt: 70, duration: 120 }), out);
});

test("settleEffects never touches a cue the script wrote by name; the edit's own sounds give way to it", () => {
  const words = film(60, {});
  const snd = { token: "SND-FX-05", kind: "hit", start: 20, end: 21 };
  const out = settleEffects([snd, { token: "AUTO-BOOM", kind: "hit", start: 22, end: 23 }], words, [{ id: "a", start: 0, end: 60 }], { duration: 60 });
  assert.deepEqual(out.filter((e) => e.token === "SND-FX-05"), [snd]);
  assert.ok(!out.some((e) => e.token === "AUTO-BOOM"));
});

test("settleEffects: the opening's title keeps a hit of its own, softer when a number is being said", () => {
  const words = film(60, {});
  const video = [{ id: "a", type: "clip", start: 0, end: 21 }, { id: "t", type: "card", shotType: "title", start: 21, end: 24 }, { id: "b", type: "clip", start: 24, end: 60 }];
  const at = (/** @type {any[]} */ list) => list.filter((e) => e.start >= 18.5 && e.start <= 21.5 && e.kind === "hit");
  const out = settleEffects([{ token: "AUTO-WHOOSH", kind: "hit", start: 17, end: 17.5 }], words, video, { duration: 60 });
  assert.deepEqual(at(out).map((e) => [e.token, e.start]), [["AUTO-IMPACT", 21]]);
  assert.deepEqual(sfxViolations(out, words), []);
  assert.deepEqual(settleEffects(out, words, video, { duration: 60 }), out);
  const said = words.map((w) => (w.start > 21.2 && w.start < 21.9 ? { ...w, text: "305" } : w));
  const soft = at(settleEffects([], said, video, { duration: 60 }));
  assert.equal(soft.length, 1);
  assert.notEqual(soft[0].token, "AUTO-IMPACT");
});
