import test from "node:test";
import assert from "node:assert/strict";
import { amount, brings, clocked, counts, timelineEntry, dateSaid, planGeneral, sentenceShows } from "./explain-general.mjs";
import { applySequences, cameras } from "./explain-sequences.mjs";
import { EXPLAIN_SCENE, SCENES } from "./explain-scenes.mjs";

const story = "The dam held the lake. The steel bridge hung from cables. Concrete columns held the slab. Wind twisted the deck.";
const spoken = (/** @type {string} */ text) => {
  let t = 40;
  return text.split(" ").map((w) => { const o = { text: w, start: t, end: t + 0.36 }; t += /[.!?]$/.test(w) ? 0.85 : 0.4; return o; });
};

test("numbers are read as the voice says them", () => {
  assert.equal(amount("one hundred and thirty thousand"), 130000);
  assert.equal(amount("eleven and a half"), 11.5);
});

test("a drawing is chosen by what the sentence says happens", () => {
  assert.equal(sentenceShows("Water got under the concrete slab.", story)?.scene, "gUnder");
  assert.equal(sentenceShows("The river cut into the soft soil.", story)?.scene, "gCut");
  assert.equal(sentenceShows("A crack grew across the steel plate.", story)?.scene, "gCrack");
  assert.equal(sentenceShows("The bridge was four hundred feet long.", story)?.scene, "gSize");
});

test("nothing is drawn for what is denied, supposed, asked or only compared", () => {
  for (const s of [
    "Water never got under the slab.", "If the water got under the slab, it would lift.", "Did a crack grow in the steel?",
    "Think of a straw that bends.", "Water had stopped flowing over the spillway.", "Then the cement job had gone well.",
    "The bureau allowed two feet a day.", "The river runs past the old mill while the town wakes slowly.",
  ]) assert.equal(sentenceShows(s, story), null, s);
});

test("a range is never added up", () => {
  const r = sentenceShows("Each bar was between forty and fifty feet long.", story);
  assert.equal(r?.g.value, "between forty and fifty feet long");
  assert.equal(r?.g.feet, 50);
});

test("every planned drawing is placed on the film's clock and renders", () => {
  const words = spoken("This is a story about a dam. Water got under the concrete slab and it kept flowing. A crack grew across the dam wall. The dam was two hundred feet high.");
  const q = planGeneral(words, { topic: "dam" });
  assert.ok(q.length >= 1);
  for (const s of q) {
    assert.ok(s.cues.every((c) => SCENES[s.scene].actions[c.a]), s.scene);
    assert.ok(cameras(s, [s.start, s.end]).length === 1);
  }
  const video = [{ id: "p", type: "photo", start: 0, end: 120, url: "x" }];
  const out = applySequences(video, q, { duration: 120, perFilm: 0.42 });
  assert.ok(out.placed.length >= 1, JSON.stringify(out.left));
  for (const card of out.video.filter((v) => v.graphic)) {
    assert.match(EXPLAIN_SCENE.html(card.graphic.data, { width: 1920, height: 1080, seconds: card.graphic.data.span, fps: 30 }), /<svg/);
  }
});

test("a date and a time of day are read as the voice says them", () => {
  assert.deepEqual([dateSaid("In nineteen sixty-eight, Congress acted.")?.year, dateSaid("It opened on July first, nineteen eighty.")?.day], [1968, "July 1"]);
  assert.equal(clocked("At seven twenty-three, another went out.")?.value, "7:23");
  assert.equal(clocked("At about five o'clock a crack rang out.")?.value, "5:00");
  assert.equal(clocked("It held about two hundred twenty pounds, at about two hundred feet."), null);
  assert.equal(clocked("She started school at nine."), null);
});

test("people are counted only where the voice gives a number", () => {
  assert.equal(counts("In less than a minute forty-six people were dead.")?.n, 46);
  assert.equal(counts("One of the people was a child, and a few men ran."), null);
});

test("a time on the hour keeps its zero minutes, and number drawings never bunch", () => {
  const q = planGeneral(spoken("At ten o'clock the gates were shut. At ten thirty they opened. In nineteen fifty-two the work began."), {});
  assert.equal(q.length, 1);
  assert.equal(q[0].facts.g.m, 0);
  assert.equal(q[0].facts.g.h, 10);
});

test("a year drawing gives way to a photograph matched to its words, and stands where there is none", () => {
  const q = { scene: "gDate", start: 40, end: 46, holes: [], cues: [{ a: "at", at: 40.5 }], marks: [], text: "It opened in 1928.", general: true, facts: { g: { year: 1928 }, visit: 0 } };
  const shot = (/** @type {any} */ more) => [{ id: "p", type: "clip", still: true, start: 0, end: 100, url: "https://upload.wikimedia.org/x.jpg", ...more }];
  const drawn = (/** @type {any} */ list) => applySequences(list, [q], { duration: 120 }).video.filter((/** @type {any} */ v) => v.graphic).length;
  assert.ok(drawn(shot({})) > 0);
  assert.equal(drawn(shot({ bankLine: true })), 0);
});

test("a drawing runs on while the same idea brings a figure or a name, and stops at a turn", () => {
  assert.equal(brings("Behind it the river dropped about 4 feet."), "dropped about 4 feet");
  assert.equal(brings("It was built by the State of California."), "State of California");
  assert.equal(brings("The river was not jumping."), "");
  const q = planGeneral(spoken("The water went over the top of the dam. It stood there for a long while and kept pouring. The dam had been raised by about 4 feet. In nineteen thirty the town had a new school."), { topic: "dam" });
  assert.deepEqual(q[0].facts.g.notes.map((/** @type {any} */ n) => n.text), ["about 4 feet"]);
  assert.ok(!q[0].text.includes("new school"));
});

test("dated lines share one timeline with who and what; places make a route only when there are two", () => {
  assert.deepEqual(timelineEntry("In nineteen sixty-four, Congress authorized the project."), { year: 1964, who: "Congress", deed: "law", share: 0 });
  assert.equal(timelineEntry("The river could be gone by 1990."), null);
  const q = planGeneral(spoken("By 1900, it was 13 percent. By 1920, 18 percent. By 1940, 23 percent."), { topic: "river" });
  assert.deepEqual(q[0].facts.g.events.map((/** @type {any} */ e) => [e.year, e.share]), [[1900, 13], [1920, 18], [1940, 23]]);
  const r = planGeneral(spoken("The flood reached Piru, Fillmore and Bardsdale. It went on to Santa Paula and Saticoy."), { topic: "flood" });
  assert.deepEqual(r[0].facts.g.stops.map((/** @type {any} */ s) => s.name), ["Piru", "Fillmore", "Bardsdale", "Santa Paula", "Saticoy"]);
});

test("a size named deep or high stands upright, as the drawing prompt says (not sideways)", async () => {
  const { generalScenes } = await import("./explain-scenes-general.mjs");
  const size = generalScenes({ W: 1600, H: 900, C: new Proxy({}, { get: () => "#fff" }) }).gSize;
  const svg = (/** @type {string} */ dir) => size.svg({ g: { value: "sixty feet", feet: 60, dir, thing: "dam" } });
  assert.equal(svg("deep"), svg("down"));
  assert.equal(svg("high"), svg("up"));
  assert.notEqual(svg("high"), svg("long"));
});
