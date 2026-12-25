import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  LAW,
  PRIMARY_EM,
  SECONDARY_EM,
  cardReadability,
  contrastRatio,
  filmLaws,
  fromReportScenes,
  honesty,
  isStill,
  mapLabels,
  narrationGaps,
  openLoops,
  opening,
  stillHolds,
  templateVariety,
} from "./film-laws.mjs";
import { TEMPLATES } from "./graphics/templates.mjs";

/** A still picture (its own move, no footage). */
const still = (/** @type {string} */ id, /** @type {number} */ start, /** @type {number} */ end) => ({ id, type: "photo-2.5D", still: true, move: "push", start, end });
/** A designed card with a template and its data. */
const card = (/** @type {string} */ id, /** @type {number} */ start, /** @type {number} */ end, /** @type {string} */ template, /** @type {any} */ data = {}) => ({ id, type: "card", moment: { template, data }, start, end });

test("a still held longer than 5 s is a block, at 5 s it is not", () => {
  assert.deepEqual(stillHolds([still("a", 0, 4.9)]), []);
  const holds = stillHolds([still("a", 0, 6.5)]);
  assert.equal(holds.length, 1);
  assert.equal(holds[0].seconds, 6.5);
  // A drawn card is not a still: the law is about held photographs, not graphics.
  assert.deepEqual(stillHolds([card("c", 0, 9, "timeline")]), []);
  // Footage is motion, however long it runs.
  assert.deepEqual(stillHolds([{ id: "f", type: "clip", url: "x", start: 0, end: 12 }]), []);
  assert.equal(isStill({ type: "photo-designed", start: 0, end: 3 }), true);
});

test("the same designed template twice in a row is a block, and four in five minutes is a warning", () => {
  const sandwiched = [card("a", 0, 5, "map"), still("p", 5, 10), card("b", 10, 15, "map")];
  assert.deepEqual(templateVariety(sandwiched).back, []);
  const row = [card("a", 0, 5, "map"), card("b", 5, 10, "map")];
  assert.equal(templateVariety(row).back.length, 1);
  assert.equal(templateVariety(row).back[0].template, "map");
  // Three different designed cards in a row, with no picture between them, are one dark stretch to the viewer.
  const dark = templateVariety([card("a", 0, 4, "map"), card("b", 4, 8, "counter"), card("c", 8, 12, "timeline")]);
  assert.equal(dark.darkRun.length, 1);
  assert.equal(dark.darkRun[0].at, 0);
  assert.equal(dark.darkRun[0].count, 3);
  assert.deepEqual(templateVariety([card("a", 0, 4, "map"), still("p", 4, 8), card("c", 8, 12, "timeline")]).darkRun, []);

  const four = [card("a", 0, 4, "kinetic"), still("p1", 4, 9), card("b", 9, 13, "kinetic"), still("p2", 13, 18), card("c", 18, 22, "kinetic"), still("p3", 22, 27), card("d", 27, 31, "kinetic")];
  const v = templateVariety(four);
  assert.deepEqual(v.back, []);
  assert.equal(v.crowded.length, 1);
  assert.equal(v.crowded[0].count, 4);
});

test("a card of eight words, or a template under 4.5 % of the height, is a block", () => {
  assert.deepEqual(cardReadability([card("a", 0, 4, "kinetic", { text: "one two three four five six seven" })]).long, []);
  const long = cardReadability([card("a", 0, 4, "kinetic", { text: "one two three four five six seven eight" })]);
  assert.equal(long.long.length, 1);
  assert.equal(long.long[0].words, 8);
  // Every template's main line is at or above the phone floor: a template that shrinks it fails here.
  for (const [template, em] of Object.entries(PRIMARY_EM)) assert.ok(em >= LAW.cardEm, `${template} sets its main line at ${em} em`);
  // The quote's long form used to set 4.2 em (below the phone floor): it is 4.6 em in the template now.
  assert.equal(PRIMARY_EM.quote, 4.6);
  assert.deepEqual(cardReadability([card("q", 0, 6, "quote", { quote: "It was already finished." })]).small, []);
});

test("the dateline and the byline are words too: every secondary line is at the phone floor", () => {
  for (const [template, parts] of Object.entries(SECONDARY_EM)) {
    for (const [part, em] of Object.entries(parts)) assert.ok(em >= LAW.cardEm, `${template}'s ${part} is set at ${em} em`);
  }
  // Read from the templates' own CSS, so a later shrink is caught here rather than by a viewer.
  const frame = { width: 1920, height: 1080, fps: 30, seconds: 6 };
  const doc = TEMPLATES.document.html({ text: "The well was already finished.", date: "May 2010", masthead: "Times-Picayune" }, frame);
  assert.match(doc, /\.dateline\{font-size:4\.5em/);
  assert.match(doc, /\.docno\{font-size:4\.5em/);
  const quote = TEMPLATES.quote.html({ quote: "It was already finished.", by: "Kenneth Feinberg" }, frame);
  assert.match(quote, /\.by\{[^}]*font-size:4\.5em/);
  const compact = TEMPLATES.quote.html({ quote: "It was already finished.", by: "Kenneth Feinberg", compact: true }, frame);
  assert.match(compact, /\.by\{font-size:4\.5em;margin-top:1em\}/);
  // Chapter kicker, lower-third role, counter label, diagram caption, chart labels and src, timeline title and lab.
  const ch = TEMPLATES.chapter.html({ title: "The well", kicker: "Chapter 01" }, frame);
  assert.match(ch, /\.kick\{[^}]*font-size:4\.5em/);
  const chCompact = TEMPLATES.chapter.html({ title: "The well", kicker: "Chapter 01", compact: true }, frame);
  assert.match(chCompact, /\.kick\{font-size:4\.5em/);
  const lt = TEMPLATES.lowerThird.html({ name: "Kenneth Feinberg", role: "Claims Administrator" }, frame);
  assert.match(lt, /\.role\{[^}]*font-size:4\.5em/);
  const ct = TEMPLATES.counter.html({ value: 11, label: "men" }, frame);
  assert.match(ct, /\.label\{[^}]*font-size:4\.5em/);
  const well = TEMPLATES.well.html({ caption: "well" }, frame);
  assert.match(well, /\.cap\{[^}]*font-size:4\.5em/);
  const chart = TEMPLATES.chart.html({ items: [{ label: "a", value: 1 }], caption: "data", source: "src" }, frame);
  assert.match(chart, /\.cap\{[^}]*font-size:4\.5em/);
  assert.match(chart, /\.src\{[^}]*font-size:4\.5em/);
  // A document whose dateline were set under the floor fails the same check a film would.
  const small = cardReadability([card("d", 0, 6, "document", { text: "The well was already finished.", date: "May 2010" })]);
  assert.deepEqual(small.small, []);
});

test("words on the house ground pass the contrast floor, and a pale ink on paper would not", () => {
  assert.equal(contrastRatio("#FFFFFF", "#000000"), 21);
  assert.ok(contrastRatio("#EEF0EA", "#0C1113") >= LAW.contrast);
  assert.ok(contrastRatio("#1D1A16", "#F1EADB") >= LAW.contrast);
  assert.ok(contrastRatio("#B8731C", "#0C1113") >= LAW.contrast, "the deep accent stays readable on the night ground");
  assert.ok(contrastRatio("#9AA39C", "#0C1113") < 21);
  const good = cardReadability([card("a", 0, 4, "kinetic", { text: "gas rose up the riser" })]);
  assert.deepEqual(good.lowContrast, []);
});

test("a route map shows a plain label at each end, or it is not a map yet", () => {
  assert.deepEqual(mapLabels([{ id: "m", type: "card", map: { from: { label: "Macondo" }, to: { label: "Venice, Louisiana" } }, start: 0, end: 5 }]), []);
  const bare = mapLabels([{ id: "m", type: "card", map: { from: {}, to: {} }, start: 0, end: 5 }]);
  assert.equal(bare.length, 1);
  // A single-place map (a fly-in to a pin) is not a route: it is not judged by the route rule.
  assert.deepEqual(mapLabels([{ id: "m", type: "card", map: { from: {}, label: "" }, start: 0, end: 5 }]), []);
});

test("a reconstruction is labelled, and a still never claims to be real footage", () => {
  const d = (/** @type {boolean} */ rec) => [{ id: "doc", type: "card", moment: { template: "document", data: { text: "DRILLING BEGINS", reconstructed: rec } }, start: 0, end: 5 }];
  assert.equal(honesty(d(true)).length, 1);
  assert.equal(honesty(d(true))[0].why, "unlabelled");
  assert.deepEqual(honesty([{ id: "doc", type: "card", moment: { template: "document", data: { text: "DRILLING BEGINS", reconstructed: true, label: "Reconstruction" } }, start: 0, end: 5 }]), []);
  assert.deepEqual(honesty(d(false)), []);
  const claim = honesty([{ ...still("s", 0, 4), title: "Real footage of the rig" }]);
  assert.equal(claim.length, 1);
  assert.equal(claim[0].why, "claim");
});

test("the opening: a moving picture in the first second, the hook by 13 s, the stake by 33 s, no title before the hook", () => {
  const narration = [
    { text: "Nine-forty at night, April 20th, 2010.", start: 0.4, end: 4 },
    { text: "Eleven men will not come home.", start: 31, end: 34 },
  ];
  const good = opening([still("a", 0, 4), card("t", 4, 8, "title")], narration);
  assert.equal(good.moving, true);
  assert.equal(good.hookAt, 0.4);
  assert.equal(good.stakeAt, 31);
  const cardFirst = opening([card("c", 0, 4, "chapter"), still("a", 4, 9)], narration);
  assert.equal(cardFirst.moving, false);
  assert.equal(cardFirst.firstPictureAt, 4);
  const late = opening([still("a", 0, 4)], [{ text: "Something happened.", start: 14, end: 18 }, { text: "Eleven men will not come home.", start: 40, end: 44 }]);
  assert.equal(late.hookAt, 14);
  assert.equal(late.stakeAt, 40);
  const titled = opening([still("a", 0, 4), card("t", 3, 7, "title")], [{ text: "It began at night.", start: 10, end: 14 }]);
  assert.equal(titled.titleAt, 3);
  assert.equal(titled.hookAt, 10);
});

test("filmLaws reports every law on one timeline, with the number that failed", () => {
  const timeline = {
    durationSeconds: 60,
    video: [
      card("c1", 0, 4, "chapter", { title: "The well that was already finished" }),
      still("s1", 4, 10.5),
      card("c2", 10.5, 15, "map", { text: "Macondo" }),
    ],
    narration: [{ text: "Nine-forty at night, April twentieth.", start: 0.5, end: 4 }, { text: "Eleven men will not come home.", start: 50, end: 54 }],
  };
  const { findings, measures } = filmLaws(timeline);
  const codes = findings.map((f) => f.code);
  assert.ok(codes.includes("stillHold"));
  assert.ok(codes.includes("firstPicture"));
  assert.ok(codes.includes("stakeLate"));
  assert.equal(measures.holds, 1);
  assert.equal(measures.stills, 1);
  // A film that obeys every law reports nothing.
  const clean = filmLaws({
    durationSeconds: 30,
    video: [still("s1", 0, 4.5), card("c1", 4.5, 8.5, "kinetic", { text: "eleven men" }), still("s2", 8.5, 13)],
    narration: [{ text: "Nine-forty at night.", start: 0.3, end: 3 }, { text: "Eleven men will not come home.", start: 12, end: 16 }],
  });
  assert.deepEqual(clean.findings, []);
});

test("the B2 reel, read as shots, breaks the laws the outside review named", () => {
  const report = JSON.parse(readFileSync(new URL("../docs/missions/proof/motion/reel.json", import.meta.url), "utf8"));
  const video = fromReportScenes(report.scenes);
  assert.equal(video.length, report.scenes.length);
  const holds = stillHolds(video);
  assert.deepEqual(holds.map((h) => h.id), ["M02", "M06", "M08"], "three beats held past 5 s");
  assert.deepEqual(holds.map((h) => h.seconds), [6.5, 6.5, 7]);
  const variety = templateVariety(video);
  assert.deepEqual(variety.back, [], "a fly-in map and a route are different templates");
  assert.deepEqual(variety.darkRun, [], "the two dark cards (map, route) are at the cap of 2; a picture follows");
  const open = opening(video, []);
  assert.equal(open.moving, true, "the reel opens on a picture with a chapter title over it, not a blank card");
  assert.deepEqual(mapLabels(video).map((m) => m.id), ["M05"], "the reel's route carries no place names in its own report");
});

test("a question the film asks must be paid, and the voice never goes quiet for a minute", () => {
  const asked = openLoops([
    { text: "How does an industry lose a well it had already finished drilling?", start: 8, end: 12 },
    { text: "The government's estimate is four point nine million barrels.", start: 20, end: 24 },
  ]);
  assert.equal(asked.asked.length, 1);
  assert.equal(asked.unpaid.length, 1, "a question asked and never answered");
  const paid = openLoops([
    { text: "How does an industry lose a well it had already finished drilling?", start: 8, end: 12 },
    { text: "The answer was in the pressure test they ran that afternoon.", start: 300, end: 306 },
  ]);
  assert.equal(paid.unpaid.length,1,"a late generic answer cue is not automatically verified");
  // The closing call to comment is not a mystery left open; the same words in the middle of the film still are.
  const closing = openLoops([
    { text: "Why did the dam fail?", start: 10, end: 12 },
    { text: "Because the spillway was too small.", start: 200, end: 204 },
    { text: "Would you have stayed in the valley? What do you think?", start: 590, end: 596 },
  ]);
  assert.equal(closing.unpaid.length,1,"the ending call to viewers is not a mystery; the distant generic because still needs review");
  assert.equal(closing.asked.length,1);
  const middle = openLoops([
    { text: "What would you have done with ten minutes of warning?", start: 60, end: 64 },
    { text: "The town had forty thousand people.", start: 590, end: 596 },
  ]);
  assert.equal(middle.unpaid.length, 1, "a question to the viewer mid-film is still a loop to pay");
  // A hole with pictures and no words is dead air (60 s here), a short breath between blocks is not.
  const video = [{ id: "a", type: "clip", start: 0, end: 10 }, { id: "b", type: "clip", start: 10, end: 200 }];
  const holes = narrationGaps(video, [{ text: "One.", start: 0, end: 6 }, { text: "Two.", start: 120, end: 130 }]);
  // Two holes: the 114 s before the second block, and the 70 s of picture after it (the film runs to 200 s).
  assert.equal(holes.length, 2);
  assert.equal(holes[0].seconds, 114);
  assert.equal(holes[1].seconds, 70);
  const short = [{ id: "a", type: "clip", start: 0, end: 90 }];
  assert.deepEqual(narrationGaps(short, [{ text: "One.", start: 0, end: 6 }, { text: "Two.", start: 40, end: 50 }]), [], "a 40 s breath is not dead air");
  // The law reports both as warnings on a timeline: the gate never blocks on a mis-read sentence.
  const twoLines = filmLaws({ durationSeconds: 200, video, narration: [{ text: "Why did the test pass?", start: 0, end: 6 }, { text: "Two.", start: 150, end: 160 }] });
  assert.equal(twoLines.findings.find((f) => f.code === "unpaidLoop")?.severity, "warn");
  assert.equal(twoLines.measures.story.narrationMeasured, false, "two spoken lines are not a narration track");
  assert.equal(twoLines.measures.story.gaps, null, "holes are unmeasured on a stub narration");
  // A real narration track (a line every few seconds) with one hole in it is measured and reported.
  const track = Array.from({ length: 14 }, (_, i) => ({ text: i === 0 ? "Why did the test pass?" : `Line ${i}.`, start: i * 10, end: i * 10 + 8 }));
  track.splice(8, 1);
  const { findings, measures } = filmLaws({ durationSeconds: 200, video, narration: track });
  assert.equal(measures.story.asked, 1);
  assert.equal(measures.story.narrationMeasured, true);
  assert.equal(measures.story.gaps, 1, "one hole: the minute with no line in it");
  assert.equal(findings.find((f) => f.code === "narrationGap")?.severity, "warn");
});

test("render review and source ledger use exact matched caption words, not unrelated later because",()=>{
  const text="How much oil?";
  const words=text.split(" ").map((text,i)=>({text,start:i*.5,end:i*.5+.4}));
  const answer="Government scientists estimated about four point nine million barrels.";
  const aw=answer.split(" ").map((text,i)=>({text,start:6+i*.4,end:6+i*.4+.3}));
  const l=openLoops([{scene:"A",start:0,end:3,text},{scene:"B",start:6,end:11,text:answer}],[{words},{words:aw}]);
  assert.equal(l.basis,"source-bound-loop-review-not-proof-of-no-answer");assert.equal(l.unpaid.length,0);assert.equal(l.asked[0].paidAt,6);
});
