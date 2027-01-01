import test from "node:test";
import assert from "node:assert/strict";
import { screenBeats, captionSentences, statedStake, saidFigure, takeawayLine } from "../src/screen-beats.mjs";
import { identifyLoops } from "../src/open-loops.mjs";
import { attentionCurve } from "../src/retention-proxy.mjs";

/** Captions with a word clock: [start, sentence] pairs, 0.4 s a word. */
const captions = (lines) => lines.map(([at, text]) => {
  const words = text.split(" ").map((w, i) => ({ text: w, start: at + i * 0.4, end: at + i * 0.4 + 0.35 }));
  return { start: at, end: words.at(-1).end, text, words };
});
const film = (seconds, extra = {}) => Array.from({ length: Math.ceil(seconds / 4) }, (_, i) => ({ id: `S${i}`, type: "clip", url: `u${i}.mp4`, start: i * 4, end: Math.min(seconds, i * 4 + 4), ...(extra[i] ?? {}) }));

const LINES = captions([
  [0, "The water went out in the dark."],
  [20, "William Mulholland drove up to St. Francis that morning."],
  [34, "But nobody looked under the dam."],
  [46, "At least 431 people died."],
  [70, "The dam was 185 feet high."],
  [190, "The safest decisions are the ones that someone else is allowed to question."],
]);

test("sentences keep St. Francis together and keep their own word times", () => {
  const s = captionSentences(LINES);
  assert.equal(s[1].text, "William Mulholland drove up to St. Francis that morning.");
  assert.equal(s[3].start, 46);
});

test("the stated toll is on screen by 33 s; a film that states no loss gets no stake line", () => {
  const r = screenBeats({ video: film(220), captions: LINES, duration: 220 });
  const stake = r.placed.find((p) => p.kind === "stake");
  assert.equal(stake.text, "At least 431 people died.");
  assert.ok(stake.at <= 33);
  const none = screenBeats({ video: film(120), captions: captions([[0, "The slab failed and the repair cost went up."]]), duration: 120 });
  assert.equal(none.placed.filter((p) => p.kind === "stake").length, 0);
  assert.match(none.skipped.find((x) => x.kind === "stake").reason, /no death toll or money/);
  assert.equal(statedStake(captionSentences(captions([[0, "Ten people might have died."]]))), null);
});

test("every beat is the voice's own line over a picture: no card is added, busy pictures are left alone", () => {
  const video = film(220, { 2: { title: "Francis Dam" }, 3: { type: "card", url: "", text: "x" }, 5: { third: { text: "A" } } });
  const r = screenBeats({ video, captions: LINES, duration: 220 });
  assert.equal(r.video.length, video.length);
  assert.equal(r.video.filter((v) => v.type === "card").length, 1);
  assert.equal(r.video[2].title, "Francis Dam");
  assert.ok(!r.video[5].title);
  const said = LINES.map((c) => c.text.replace(/^But /, ""));
  for (const p of r.placed) assert.ok(said.some((s) => s.toLowerCase().includes(p.text.toLowerCase())), p.text);
  assert.ok(r.placed.every((p) => p.at >= 8));
});

test("a question is asked on screen before its answer and closed by the answering line", () => {
  const cap = captions([[12, "Who checked this?"], [14, "Nobody outside the department."], [60, "Nothing else was done."]]);
  const loops = [{ id: "L01", openedAt: 12, question: "And who checked this?", paid: true, paidAt: 14 }];
  const r = screenBeats({ video: film(100), captions: cap, loops, duration: 100 });
  const q = r.placed.find((p) => p.kind === "question"), a = r.placed.find((p) => p.kind === "answer");
  assert.equal(q.text, "Who checked this?");
  assert.equal(a.text, "Nobody outside the department.");
  assert.ok(q.at < a.at);
});

test("a planted toll question is closed when the stake line answers it", () => {
  const loops = [{ id: "Q1", planted: true, kind: "toll", openedAt: 3, question: "HOW MANY DIED?", paid: true, paidAt: 46 }];
  const r = screenBeats({ video: film(220), captions: LINES, loops, duration: 220 });
  assert.ok(r.closed.Q1 <= 33);
});

test("figures are only the voice's own, with their unit; the takeaway is a line that stands alone", () => {
  assert.equal(saidFigure("It stood one hundred and eighty five feet high."), "185 feet high");
  assert.equal(saidFigure("He had one idea."), null);
  assert.equal(takeawayLine(captionSentences(LINES), 220)?.text.startsWith("The safest"), true);
  assert.equal(takeawayLine(captionSentences(captions([[200, "And that a great engineer can still be wrong."]])), 220), null);
});

test("an answer in the next breath pays its question; a shrug or an unrelated line does not", () => {
  const loops = (a, b) => identifyLoops([{ sc: "A", start: 0, end: 8, narration: `${a} ${b}`, words: `${a} ${b}`.split(" ").map((text, i) => ({ text, start: i * 0.3, end: i * 0.3 + 0.25 })) }]);
  for (const [q, a] of [["And who checked this?", "Nobody outside the department."], ["Was that unusual in 1926?", "Not at all."], ["So have we solved the problem?", "Not entirely."], ["What was it doing for forty years?", "It was water."]]) {
    assert.equal(loops(q, a)[0].paid, true, `${q} ${a}`);
  }
  for (const [q, a] of [["And who checked this?", "Nobody knows."], ["Was that unusual in 1926?", "Nobody had asked."], ["What was it doing for forty years?", "It was not obvious."], ["What was it doing for forty years?", "It was a Monday."], ["And who checked this?", "The canyon had two kinds of rock."]]) {
    assert.equal(loops(q, a)[0].paid, false, `${q} ${a}`);
  }
});

test("a figure in a lower-third is a figure on screen; a line without one is not", () => {
  const curve = (title) => attentionCurve({ video: [{ start: 0, end: 5, type: "clip", url: "a.mp4", title }], durationSeconds: 5 });
  assert.ok(curve("At least 431 people died.").windows[0].reasons.includes("a figure"));
  assert.ok(!curve("Nobody could see this.").windows[0].reasons.includes("a figure"));
});
