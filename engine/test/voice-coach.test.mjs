import test from "node:test";
import assert from "node:assert/strict";
import { voiceCoach, voiceCoachMarkdown, sentencesOf, thumbWords } from "../src/voice-coach.mjs";

/** words from text, 0.4 s a word, 0.5 s after a sentence */
const timed = (text, start = 0) => { let at = start; return text.split(/\s+/).filter(Boolean).map((w) => { const o = { text: w, start: at, end: at + 0.36 }; at += 0.4 + (/[.?!]$/.test(w) ? 0.5 : 0); return o; }); };

const FLAT = Array.from({ length: 40 }, () => "The structure was considered carefully by the team over a long period and the approach was reviewed again.").join(" ");
const GOOD = "On July seventeenth, 1981, 114 people died in Kansas City. Why did the walkways fall? Nobody knew. " + FLAT.split(". ").slice(0, 5).join(". ") + ". The reason was a changed rod detail, because the box beam carried the load twice. What happened next? It turned out the design was never checked.";

test("sentences carry number, stake, name, loop and payoff flags", () => {
  const s = sentencesOf(timed("On July seventeenth, 1981, 114 people died in Kansas City. Why did the walkways fall?"));
  assert.equal(s.length, 2);
  assert.ok(s[0].number && s[0].stake && s[0].name);
  assert.ok(s[1].loop && s[1].question);
});

test("a flat recording is flagged: late number, late stake, no loop, abstract stretch, in en and bn", () => {
  const r = voiceCoach({ words: timed(FLAT) });
  const codes = r.leavePoints.map((l) => l.code);
  for (const c of ["number-late", "stake-late", "no-loop", "abstract"]) assert.ok(codes.includes(c), c);
  assert.equal(r.tips.length, 5);
  const en = voiceCoachMarkdown(r, "en"), bn = voiceCoachMarkdown(r, "bn");
  assert.match(en, /5 tips for your next recording/);
  assert.match(bn, /পরামর্শ/);
});

test("a strong opening passes the number and stake checks and names its strongest line", () => {
  const r = voiceCoach({ words: timed(GOOD) });
  assert.ok(!r.leavePoints.some((l) => l.code === "number-late" || l.code === "stake-late"));
  assert.match(r.strongest.quote, /114 people died/);
  assert.equal(thumbWords(r.strongest.quote), "114 DIED");
  assert.equal(r.tips.length, 5);
});

test("an empty recording gives an empty, honest report", () => {
  const r = voiceCoach({ words: [] });
  assert.deepEqual(r.leavePoints, []);
  assert.equal(r.strongest, null);
  assert.equal(r.tips.length, 5);
});

test("thumbnail text reads spelled-out numbers: one hundred fourteen ... dead -> 114 DEAD", () => {
  assert.equal(thumbWords("Two walkways fell, and one hundred fourteen people were dead."), "114 DEAD");
  assert.equal(thumbWords("Fourteen and a half million cubic meters of water rushed downhill."), "14 MILLION CUBIC");
});
