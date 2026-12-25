/**
 * The visual recipe (BIG-6 part 1): the storyboard cuts, the picture classes, the caption pace, and how the
 * craft ledger carries them. Pure: no network, no disk, no ffmpeg.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  ARCHIVE_CLASSES, GRAPHIC_CLASSES, VISUAL_CLASSES, bigCutsOf, classOfKind, clockMarksOf, cuesAsScenes, cuesFromVtt, cutsFromDiffs,
  disasterShownAt, endingOf, firstNumberAt, firstStakeAt, holdRecipeOf, longestGap, longestNoFact, medianOf, promiseKeptAt,
  recipeOf, rehookSpacingOf, storyboardFrames, storyboardSpec, wordsPerMinuteOf,
} from "../src/visual-recipe.mjs";
import { buildLedger, measureReference, parseLedger, targetsOf } from "../src/craft-ledger.mjs";

/* A real storyboard spec shape: the base URL, then eight fields per level (w#h#frames#cols#rows#intervalMs#name#sigh). */
const SPEC = "https://i.ytimg.com/sb/JsBZOcqZerk/storyboard3_L$L/$N.jpg?sqp=abc&sigh=xyz|48#27#100#10#10#1000#default#rs$A|80#45#101#5#5#2000#M$M#rs$B";

test("the storyboard spec: every level, its grid and its interval, and a malformed level dropped", () => {
  const levels = storyboardSpec(SPEC);
  assert.equal(levels.length, 2);
  assert.equal(levels[0].width, 48);
  assert.equal(levels[0].frames, 100);
  assert.equal(levels[0].cols, 10);
  assert.equal(levels[0].intervalSeconds, 1, "a millisecond interval is read as seconds");
  assert.equal(levels[1].intervalSeconds, 2);
  // A 0 interval cannot place a frame in time: that level is dropped, never guessed.
  assert.equal(storyboardSpec("https://i.ytimg.com/sb/x/storyboard3_L$L/$N.jpg?v=1|48#27#100#10#10#0#default#rs$A").length, 0);
  assert.deepEqual(storyboardSpec("no pipe here"), [], "a spec without a base URL measures nothing");
  assert.deepEqual(storyboardSpec(""), []);
  const current = storyboardSpec("https://i.ytimg.com/sb/x/storyboard3_L$L/$N.jpg?sqp=abc|48#27#100#10#10#0#default#rs$A|79#45#325#10#10#10000#M$M#rs$B|159#90#325#5#5#10000#M$M#rs$C");
  assert.deepEqual(current.map(x=>[x.index,x.intervalSeconds]),[[1,10],[2,10]]);
  const f=storyboardFrames(current[1],{to:60});
  assert.equal(f.length,7);
  assert.equal(new URL(f[0].sheetUrl).pathname,"/sb/x/storyboard3_L2/M0.jpg");
  assert.equal(new URL(f[0].sheetUrl).searchParams.get("sigh"),"rs$C");
  assert.equal(new URL(storyboardFrames(current[1])[25].sheetUrl).pathname,"/sb/x/storyboard3_L2/M1.jpg");
});

test("the frames of a level: the sheet, the cell and the second the player would show", () => {
  const level = storyboardSpec(SPEC)[1];
  const frames = storyboardFrames(level);
  assert.equal(frames.length, 101);
  assert.equal(frames[0].at, 0);
  assert.equal(frames[3].at, 6);
  assert.equal(frames[0].sheet, 1);
  assert.equal(frames[0].x, 0);
  assert.equal(frames[0].y, 0);
  // The 6th cell of a 5-wide grid is on the first sheet's second row.
  assert.equal(frames[5].x, 0);
  assert.equal(frames[5].y, 45);
  // The 26th frame starts the second sheet.
  assert.equal(frames[25].sheet, 2);
  assert.match(frames[25].sheetUrl, /L1\/M1\.jpg/, "the sheet URL takes the original level and zero-based sheet name");
  // A time window keeps only the frames inside it.
  const window = storyboardFrames(level, { from: 10, to: 20 });
  assert.ok(window.every((f) => f.at >= 10 && f.at <= 20));
});

test("cuts: a real jump is a cut, a slow pan is not", () => {
  // Twelve steps of a slow pan (1-2 levels), then a hard cut (60), then more pans.
  const diffs = [1, 2, 1, 1, 2, 2, 1, 60, 1, 2, 1, 1];
  const cuts = cutsFromDiffs(diffs);
  assert.deepEqual(cuts, [8], "only the frame after the 60-level jump cuts");
  assert.deepEqual(cutsFromDiffs([]), []);
  assert.deepEqual(cutsFromDiffs([3, 3, 3]), [], "a film with no jump has no cut");
});

test("captions: cues, the first number and the pace", () => {
  const vtt = [
    "WEBVTT", "", "00:00.000 --> 00:02.500", "In 1978 a hotel", "", "00:02.500 --> 00:05.000", "opened in Kansas City.", "",
    "00:05.000 --> 00:08.000", "It held 1,600 people.", "",
  ].join("\n");
  const cues = cuesFromVtt(vtt);
  assert.equal(cues.length, 3);
  assert.equal(cues[0].start, 0);
  assert.equal(cues[0].end, 2.5);
  assert.equal(firstNumberAt(cues), 0, "the first cue already names a year");
  assert.equal(firstNumberAt([{ start: 4, text: "no figure yet" }]), null);
  // 12 words over 8 seconds is 90 a minute.
  const wpm = wordsPerMinuteOf(cues);
  assert.ok(wpm >= 85 && wpm < 120, `measured ${wpm}`);
  assert.equal(wordsPerMinuteOf([]), null, "an empty track is unmeasured, never 0");
  assert.equal(wordsPerMinuteOf([{ start: 0, end: 1, text: "one" }]), null, "a one-second fragment is not a pace");
  // A tag in a cue is stripped; a comment is not a cue.
  assert.equal(cuesFromVtt("WEBVTT\n\n00:01.000 --> 00:02.000\n<c>hello</c> there\n")[0].text, "hello there");
});

test("a picture class from the eyes' own words, and unknown is unknown, not stock", () => {
  assert.equal(classOfKind("map of the valley"), "map");
  assert.equal(classOfKind("newspaper page"), "document");
  assert.equal(classOfKind("cross-section drawing"), "diagram");
  assert.equal(classOfKind("man in a hard hat"), "face");
  assert.equal(classOfKind("black and white ruin"), "event-archive");
  assert.equal(classOfKind("sunset over trees"), "stock");
  assert.equal(classOfKind("blob"), "unknown");
  assert.equal(classOfKind("", { source: "pexels download" }), "stock", "a stock host is known before the eyes answer");
});

test("the recipe of a film: shot length, class shares, and null where nothing was read", () => {
  const classes = ["event-archive", "event-archive", "diagram", "text-card", "stock", "map", "document", "face", "stock", "unknown"];
  const r = recipeOf({ frames: 300, durationSeconds: 600, cuts: Array(99).fill(0).map((_, i) => i), classes, cues: cuesFromVtt("WEBVTT\n\n00:20.000 --> 00:24.000\nIn 1978, 1,600 people\n") });
  assert.equal(r.shotSeconds, 6, "100 shots over 600 s");
  assert.equal(r.graphicsShare, 0.4, "map, diagram, card and document are the graphics");
  assert.equal(r.archiveShare, 0.4, "two event photos, a face and a document");
  assert.equal(r.stockShare, 0.2);
  assert.equal(r.firstNumberAtSec, 20);
  assert.equal(r.frames, 300);
  assert.deepEqual(Object.keys(r.classes ?? {}).sort(), [...VISUAL_CLASSES].sort());
  // Nothing read: every share is null, never 0 (a film nobody measured is not a film with no graphics).
  const empty = recipeOf({});
  assert.equal(empty.shotSeconds, null);
  assert.equal(empty.graphicsShare, null);
  assert.equal(empty.classes, null);
  assert.equal(empty.wordsPerMinute, null);
  assert.deepEqual([...GRAPHIC_CLASSES, ...ARCHIVE_CLASSES].every((c) => VISUAL_CLASSES.includes(c)), true);
});

test("the disaster is shown when a picture names it, and never before", () => {
  const samples = [{ at: 0, kind: "city street" }, { at: 40, kind: "collapsed walkway" }, { at: 80, kind: "wreck" }];
  assert.equal(disasterShownAt(samples), 40);
  assert.equal(disasterShownAt([{ at: 0, kind: "hotel lobby" }]), null);
  assert.equal(disasterShownAt(samples, /walkway/), 40);
});

test("the ledger carries the visual recipe, and only where a film was really read", () => {
  const row = { id: "v1", title: "Why The Hyatt Walkway Fell", channel: "A", views: 1000, viewsPerDay: 5000, durationSeconds: 1200, chapterStarts: [0, 100, 300], chapterTitles: ["A", "B?", "C"] };
  const visuals = { v1: { shotSeconds: 5.5, graphicsShare: 0.3, archiveShare: 0.5, stockShare: 0.1, firstNumberAtSec: 4, disasterShownAtSec: 30, wordsPerMinute: 150 } };
  const m = measureReference(row, "2026-12-05", visuals.v1);
  assert.equal(m.shotSeconds, 5.5);
  assert.equal(m.wordsPerMinute, 150);
  assert.ok(!m.unmeasured.includes("shotSeconds"), "a measured cut length is not unmeasured");
  assert.ok(!m.unmeasured.includes("wordsPerMinute"));
  const bare = measureReference(row, "2026-12-05");
  assert.ok(bare.unmeasured.includes("shotSeconds"), "a film nobody read keeps the measure named");
  assert.equal(bare.graphicsShare, null);
  // A film the recipe could not read (every measure null) carries no numbers.
  const half = measureReference(row, "2026-12-05", { shotSeconds: 6.2 });
  assert.equal(half.shotSeconds, 6.2);
  assert.equal(half.stockShare, null, "one measure read does not invent the others");

  const { ledger } = buildLedger([row], { at: "2026-12-05", visuals });
  assert.equal(ledger.targets.visualFilms, 1);
  assert.equal(ledger.targets.shotSeconds, 5.5);
  assert.equal(ledger.targets.graphicsShare, 0.3);
  assert.deepEqual(ledger.unmeasured.map((u) => u.id).includes("shotSeconds"), true, "the catalog keeps the reason a film can lack it");
  assert.equal(parseLedger(JSON.stringify(ledger)).ledger.targets.shotSeconds, 5.5, "a ledger re-read keeps its visual targets");
  assert.equal(targetsOf([]).visualFilms, 0, "no film read: no target");
});

test("medianOf: the middle, and 0 is a measurement", () => {
  assert.equal(medianOf([3, 1, 2]), 2);
  assert.equal(medianOf([4, 1, 3, 2]), 2.5);
  assert.equal(medianOf([]), null);
  assert.equal(medianOf([0]), 0);
});

/* ---- BIG-8 part 1: how the top films hold a viewer, from the same stills and captions ---- */

const TRACK = cuesFromVtt([
  "WEBVTT",
  "",
  "00:00:02.000 --> 00:00:06.000",
  "Nobody checked the pin plate.",
  "",
  "00:00:10.000 --> 00:00:14.000",
  "114 people died that night.",
  "",
  "00:00:30.000 --> 00:00:35.000",
  "The answer was a plate half as thick.",
  "",
  "00:02:00.000 --> 00:02:05.000",
  "Why did the walkway fall?",
  "",
  "00:03:00.000 --> 00:03:05.000",
  "The answer was a snapped hanger rod.",
  "",
  "00:03:40.000 --> 00:03:45.000",
  "40 tonnes came down at 7:05.",
  "",
].join("\n"));
const DIFFS = (() => { const d = Array(51).fill(2); for (const i of [19, 34, 49]) d[i] = 45; return d; })();
const CUTS = [20, 35, 50];

test("the first stake is the first caption that names deaths, money or danger", () => {
  assert.equal(firstStakeAt(TRACK), 10, "the first stake is 114 people dead");
  assert.equal(firstStakeAt(cuesFromVtt("WEBVTT\n\n00:05.000 --> 00:09.000\nA hotel lobby in Kansas City\n")), null);
  assert.equal(firstStakeAt([]), null, "an empty track has no stake, never 0");
});

test("the title's promise is kept at the first caption that carries its word or number", () => {
  assert.equal(promiseKeptAt(TRACK, "The Hyatt Walkway Collapse"), 120, "\"walkway\" is first said at 2:00");
  assert.equal(promiseKeptAt(TRACK, "Why 114 People Died"), 10, "the title's own number is the promise");
  assert.equal(promiseKeptAt(TRACK, "The Seam"), null, "\"seam\" is never said: the promise is not kept");
  assert.equal(promiseKeptAt(TRACK, ""), null);
});

test("the longest stretch with no new fact, counting the film's own start and end", () => {
  assert.deepEqual(longestNoFact(TRACK, 240), { seconds: 210, from: 10, to: 220 }, "two figures, far apart");
  assert.equal(longestGap([], 60).seconds, 60, "no event at all: the whole film");
  assert.equal(longestGap([10, 20], 30).seconds, 10);
  assert.equal(longestGap([0, 30], 30).seconds, 30, "the start and the end are the film's own boundaries");
});

test("the clocks the narration counts, and when the last new fact lands", () => {
  const clocks = cuesFromVtt("WEBVTT\n\n00:10.000 --> 00:14.000\nFour hours before the collapse\n\n00:40.000 --> 00:44.000\nAt 7:05 that evening\n\n00:50.000 --> 00:54.000\nT-12 minutes\n");
  assert.equal(clockMarksOf(clocks).length, 3);
  assert.equal(clockMarksOf(TRACK).length, 1, "\"at 7:05\" is the one clock in this track");
  assert.deepEqual(endingOf(TRACK, 240), { endingNewFactAtSec: 220, endingSeconds: 20 });
  assert.equal(endingOf([], 240).endingNewFactAtSec, null, "nothing said: no ending fact, never 0");
});

test("pattern interrupts are the cuts big enough to be one, and their spacing", () => {
  assert.deepEqual(bigCutsOf(DIFFS, CUTS), CUTS, "every cut here jumps 45");
  assert.deepEqual(bigCutsOf(DIFFS, CUTS, { min: 50 }), []);
  assert.deepEqual(bigCutsOf([2, 3, 4], [1, 2], {}), [], "a slow pan is not a pattern interrupt");
  assert.deepEqual(rehookSpacingOf([10, 30, 70], 120), { median: 30, max: 50 });
  assert.deepEqual(rehookSpacingOf([], 120), { median: null, max: null });
});

test("the holding recipe of a film, and null wherever its inputs are missing", () => {
  const r = holdRecipeOf({ cues: TRACK, cuts: CUTS, diffs: DIFFS, durationSeconds: 240, title: "The Hyatt Walkway Collapse", chapterStarts: [0, 120] });
  assert.equal(r.firstStakeAtSec, 10);
  assert.equal(r.promiseKeptAtSec, 120);
  assert.equal(r.openLoopsPerMinute, 0.5, "two loops in four minutes");
  assert.equal(r.loopPayoffSeconds, 44, "28 s and 60 s until the answer: the median is 44");
  assert.equal(r.unpaidLoopShare, 0);
  assert.equal(r.rehookSpacingSeconds, 15);
  assert.equal(r.interruptsPerMinute, 0.8, "three big cuts in four minutes");
  assert.equal(r.longestNoFactSeconds, 210);
  assert.equal(r.clockMarks, 1);
  assert.equal(r.chapterCardsPerMinute, 0.5, "two chapter marks in four minutes");
  assert.equal(r.endingSeconds, 20);
  const empty = holdRecipeOf({});
  for (const k of ["firstStakeAtSec", "promiseKeptAtSec", "openLoopsPerMinute", "loopPayoffSeconds", "unpaidLoopShare", "rehookSpacingSeconds", "longestNoFactSeconds", "longestNoChangeSeconds", "interruptsPerMinute", "clockMarks", "endingNewFactAtSec", "endingSeconds"]) assert.equal(/** @type {any} */ (empty)[k], null, `${k} with nothing read`);
});

test("the craft ledger stores the holding targets, and stores none that no film supports", () => {
  const row = { id: "v2", title: "Why The Hyatt Walkway Fell", channel: "A", views: 1000, viewsPerDay: 5000, durationSeconds: 1200, chapterStarts: [0, 120, 300], chapterTitles: ["A", "B", "C"] };
  const visuals = { v2: { shotSeconds: 5, graphicsShare: 0.3, archiveShare: 0.4, stockShare: 0.1, firstNumberAtSec: 4, disasterShownAtSec: 30, wordsPerMinute: 150, firstStakeAtSec: 12, promiseKeptAtSec: 9, openLoopsPerMinute: 1.2, loopPayoffSeconds: 40, unpaidLoopShare: 0, rehookSpacingSeconds: 18, longestNoFactSeconds: 22, longestNoChangeSeconds: 6, interruptsPerMinute: 3, clockMarks: 2, endingNewFactAtSec: 1100, endingSeconds: 100 } };
  const m = measureReference(row, "2026-12-05", visuals.v2);
  assert.equal(m.firstStakeAtSec, 12);
  assert.equal(m.rehookSpacingSeconds, 18);
  const { ledger } = buildLedger([row], { at: "2026-12-05", visuals });
  assert.equal(ledger.targets.firstStakeAtSec, 12);
  assert.equal(ledger.targets.interruptsPerMinute, 3);
  assert.equal(ledger.targets.chapterCardsPerMinute, 0.2, "3 chapter cards over 20 minutes");
  assert.equal(targetsOf([]).firstStakeAtSec, null, "no film read: no holding target, never a made-up one");
  assert.equal(targetsOf([]).chapterCardsPerMinute, null);
});


test("unread storyboard data is not a measured zero-second event or zero interrupts", () => {
  const missing = recipeOf({ durationSeconds: 600, disasterAt: null, cuts: null, diffs: null });
  assert.equal(missing.disasterShownAtSec, null);
  assert.equal(missing.interruptsPerMinute, null);
  assert.equal(missing.shotSeconds, null);
});
