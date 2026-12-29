/**
 * BIG-11 (the finish): era grades and exposure matching, motion that breathes, the transition plan, phone-first
 * Shorts and the finish card. Pure checks only: no ffmpeg, no network.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { eraOfYear, yearOfShot } from "../src/era.mjs";
import { ERA_LOOKS, EXPOSURE, exposureFilter, exposureFixForLuma, exposureJumps, exposureMatch, gradeForShot, lookForShot, unifiedFinish } from "../../render/look.mjs";
import { energyOf, handheldFilter, handheldMove, impactSync, motionBreath, subjectMove } from "../src/motion.mjs";
import { chooseTransition, planTransitions, shapeOf, transitionReport, TRANSITION_CRAFT } from "../src/transitions.mjs";
import { finishMarkdown, finishReport, FINISH_STANDARD } from "../src/finish-report.mjs";
import { captionCoverage, cropExpression, loopReport, subjectTrack, SHORTS } from "../../render/shorts.mjs";
import { THUMB_PALETTE } from "../../render/graphics/brand/brand.mjs";

test("the era of a year follows the four looks, and a missing date is never guessed", () => {
  assert.equal(eraOfYear(1929), "sepia");
  assert.equal(eraOfYear(1940), "faded");
  assert.equal(eraOfYear(1979), "faded");
  assert.equal(eraOfYear(1980), "video");
  assert.equal(eraOfYear(2004), "video");
  assert.equal(eraOfYear(2005), "clean");
  assert.equal(eraOfYear(1850), "sepia"); // a painting, a map: certainly not modern footage
  assert.equal(eraOfYear("1943"), "faded");
  assert.equal(eraOfYear(null), null);
  assert.equal(eraOfYear("soon"), null);
});

test("a shot's year comes from its own record, then its own words", () => {
  assert.equal(yearOfShot({ year: 1929 }), 1929);
  assert.equal(yearOfShot({ date: "1943-06-01" }), 1943);
  assert.equal(yearOfShot({ brief: "the plant, 1974, at night" }), 1974);
  assert.equal(yearOfShot({ text: "no date here" }), null);
});

test("lookForShot grades an old picture by its era, a modern one by the house, and our graphics not at all", () => {
  const old = lookForShot({ type: "clip", date: "1929" }, "documentary");
  assert.equal(old.era, "sepia");
  assert.equal(old.filter, unifiedFinish(ERA_LOOKS.sepia.filter), "the era colour, then the one shared vignette and grain");
  const modern = lookForShot({ type: "clip", year: 2024 }, "documentary");
  assert.equal(modern.era, "house");
  assert.match(modern.filter, /contrast=1\.05/);
  for (const v of [{ type: "card", text: "1929" }, { type: "clip", chart: { bars: [] } }, { type: "card", chapterTitle: "Chapter 1" }]) {
    assert.equal(lookForShot(v, "documentary").filter, "", "our own graphics stay clean");
  }
  const undated = lookForShot({ type: "clip", url: "x.jpg" }, "forensic");
  assert.equal(undated.era, "house");
  assert.match(undated.filter, /vignette/);
});

test("the exposure match pulls every picture toward one anchor, gently and never below a black", () => {
  const r = exposureMatch([{ id: "a", luma: 0.2 }, { id: "b", luma: 0.7 }, { id: "c", luma: 0.46 }]);
  assert.equal(r.fixes.length, 3);
  assert.equal(r.fixes[0].brightness, EXPOSURE.maxBrightness, "a dark picture lifts, but no more than the limit");
  assert.equal(r.fixes[1].brightness, EXPOSURE.minBrightness, "a bright picture falls, but no more than the limit");
  assert.equal(r.fixes[2].brightness, 0);
  assert.match(exposureFilter(r.fixes[0]), /^eq=brightness=0\.05$/);
  assert.equal(exposureFilter({ brightness: 0 }), "");
  assert.equal(exposureFixForLuma(null), null);
  assert.equal(exposureFixForLuma(118), null, "a picture already on mid-grey needs nothing");
  assert.ok(exposureFixForLuma(40)?.brightness > 0);
});

test("the mid-tone match is a gamma move between black and white, stronger far from mid-grey, gentle on night and paper", () => {
  const dark = exposureFixForLuma(70), bright = exposureFixForLuma(175), night = exposureFixForLuma(30), paper = exposureFixForLuma(215);
  assert.ok(dark.brightness > EXPOSURE.maxBrightness && dark.gamma < 1, JSON.stringify(dark));
  assert.ok(bright.brightness < EXPOSURE.minBrightness && bright.gamma > 1, JSON.stringify(bright));
  for (const f of [dark, bright]) assert.ok(Math.abs(f.brightness) <= 0.121);
  for (const f of [night, paper]) assert.ok(Math.abs(f.brightness) <= EXPOSURE.maxBrightness + 0.001, JSON.stringify(f));
  assert.ok(Math.abs(70 + dark.brightness * 255 - 118) < Math.abs(70 - 118));
  assert.match(exposureFilter(dark), /^lutyuv=y='if\(between\(val,16,235\)/);
  assert.equal(gradeForShot({ type: "clip", url: "x.jpg" }, "steel", dark).filter.split("lutyuv").length, 2, "the correction is in the picture's filter once");
});

test("jumps are measured in shot order, after the correction", () => {
  const fixes = [
    { id: "S2", at: 1, luma: 30, brightness: 0.05 },
    { id: "S1", at: 0, luma: 200, brightness: -0.05 },
  ];
  const jumps = exposureJumps(fixes);
  assert.equal(jumps.length, 1);
  assert.deepEqual([jumps[0].before, jumps[0].after], ["S1", "S2"]);
  assert.ok(jumps[0].jump >= EXPOSURE.jump);
});

test("the line's energy decides how far the camera moves", () => {
  assert.equal(energyOf({ delivery: "soft, quiet" }), "calm");
  assert.equal(energyOf({ delivery: "tense, urgent" }), "urgent");
  assert.equal(energyOf({ text: "The dam burst!" }), "urgent");
  assert.equal(energyOf({ text: "It held for a while", seconds: 4 }), "calm");
  assert.equal(energyOf({ text: "The plant stood on the river" }), "still");
});

test("a still's move travels toward its subject box, and never away", () => {
  const left = subjectMove({ box: { x: 0.02, y: 0.4, w: 0.2, h: 0.3 }, seconds: 4, level: "balanced" });
  assert.equal(left?.kind, "pan");
  assert.equal(left?.dir, 1, "a subject on the left is travelled toward");
  const right = subjectMove({ box: { x: 0.75, y: 0.4, w: 0.2, h: 0.3 }, seconds: 4, level: "balanced" });
  assert.equal(right?.dir, -1);
  const low = subjectMove({ box: { x: 0.45, y: 0.7, w: 0.2, h: 0.25 }, seconds: 4, level: "balanced" });
  assert.equal(low?.kind, "tilt");
  const small = subjectMove({ box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, seconds: 4, level: "balanced" });
  assert.equal(small?.kind, "push");
  const big = subjectMove({ box: { x: 0.1, y: 0.1, w: 0.8, h: 0.8 }, seconds: 4, level: "balanced" });
  assert.equal(big?.kind, "pull");
  assert.equal(subjectMove({ box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, seconds: 4, level: "balanced", energy: "urgent" })?.amount > (small?.amount ?? 0), true, "an urgent line moves further");
  assert.equal(subjectMove({ seconds: 4, level: "balanced" }), null);
});

test("a calm modern shot breathes, and reduced motion never does", () => {
  assert.equal(handheldMove({ seconds: 5, level: "calm", live: true })?.kind, "drift");
  assert.equal(handheldMove({ seconds: 1, level: "calm", live: true }), null);
  assert.equal(handheldMove({ seconds: 5, level: "reduced", live: true }), null);
  assert.equal(handheldMove({ seconds: 5, level: "calm", live: false }), null);
  const filter = handheldFilter(handheldMove({ seconds: 5, level: "calm", live: true }), { width: 1920, height: 1080, fps: 30 });
  assert.match(filter, /,crop=iw\/1\.\d+:ih\/1\.\d+:/);
  // The float uses the spare edge the zoom leaves (a share of in_w-out_w). It was a share of `amount` again, so it
  // moved the crop a few hundredths of a pixel and every frame of a "breathing" shot came out the same.
  const swing = Number(/\(0\.5\+([\d.]+)\*sin/.exec(filter)?.[1]);
  assert.ok(swing >= 0.3 && swing <= 0.5, `swing ${swing}`);
  assert.match(filter, /scale=1920:1080/);
});

test("every impact sound gets its shake on the hit, within a tenth of a second", () => {
  const video = [{ id: "S1", start: 10, shakes: [0] }, { id: "S2", start: 20, shakes: [0.5] }];
  const synced = impactSync([{ token: "AUTO-BOOM", start: 10 }], video);
  assert.equal(synced.ok, true);
  assert.equal(synced.paired[0].shot, "S1");
  const late = impactSync([{ token: "AUTO-BOOM", start: 12 }], video);
  assert.equal(late.ok, false);
  assert.equal(late.missing.length, 1);
  assert.equal(late.orphanShakes.length, 2, "both shakes belong to no hit");
});

test("motionBreath names the frozen stills and the clips with no breath", () => {
  const breath = motionBreath([
    { id: "S1", type: "clip", still: true, seconds: 4, move: { kind: "hold", amount: 0 } },
    { id: "S2", type: "clip", still: true, seconds: 4, move: { kind: "push", amount: 0.05 } },
    { id: "S3", type: "clip", seconds: 5 },
    { id: "S4", type: "card", seconds: 4 },
    { id: "S5", type: "clip", seconds: 5, floated: true },
  ], { level: "calm" });
  assert.deepEqual(breath.frozen.map((f) => f.shot), ["S1"]);
  assert.equal(breath.moved, 1);
  assert.deepEqual(breath.noBreath.map((f) => f.shot), ["S3"]);
});

test("two shots that share a shape are a match cut; a hard cut stays a cut", () => {
  assert.equal(shapeOf({ subject: "the chimney tower" }), "vertical");
  assert.equal(shapeOf({ subject: "the chimney" }), shapeOf({ brief: "a rusty mast" }));
  assert.equal(chooseTransition({ from: { type: "clip", subject: "tower" }, to: { type: "clip", subject: "mast" }, at: 10, seconds: 3, lastAccent: -99, lastFlash: -99 }), null);
});

test("a jump in time earns a wipe with its date, and an impact one rationed flash", () => {
  const wipe = chooseTransition({ from: { type: "clip", year: 1929 }, to: { type: "clip", year: 1974 }, at: 30, seconds: 4, lastAccent: -99, lastFlash: -99 });
  assert.equal(wipe?.kind, "wipe");
  assert.equal(wipe?.date, 1974);
  const flash = chooseTransition({ from: { type: "clip" }, to: { type: "clip" }, at: 30, seconds: 4, lastAccent: -99, lastFlash: -99, impact: true });
  assert.equal(flash?.kind, "flash");
  const soon = chooseTransition({ from: { type: "clip" }, to: { type: "clip" }, at: 32, seconds: 4, lastAccent: 30, lastFlash: 30, impact: true });
  assert.equal(soon, null, "a second flash inside the gap is refused");
});

test("the plan never overwrites a transition the film already decided", () => {
  const video = [
    { id: "S1", type: "clip", start: 0, end: 5, year: 1929 },
    { id: "S2", type: "clip", start: 5, end: 10, year: 1974, transition: "slide" },
  ];
  const plan = planTransitions(video, {});
  assert.equal(video[1].transition, "slide");
  assert.equal(plan.changes.length, 0);
});

test("the transition report counts the named moves against the target", () => {
  const video = Array.from({ length: 40 }, (_, i) => ({ transition: i % 10 === 0 ? "slide" : "cut", end: (i + 1) * 5 }));
  const r = transitionReport(video, 200);
  assert.equal(r.named, 4);
  assert.equal(r.cuts, 36);
  assert.equal(r.perMinute, 1.2);
  assert.equal(r.ok, true);
  assert.equal(TRANSITION_CRAFT.maxPerMinute > 0, true);
});

test("the finish card measures the film and blocks a frozen still", () => {
  const timeline = {
    durationSeconds: 120,
    look: "documentary",
    video: [
      { id: "S1", type: "clip", start: 0, end: 6, still: true, year: 1929, move: { kind: "hold", amount: 0 } },
      { id: "S2", type: "card", start: 6, end: 10, text: "The Seam" },
      { id: "S3", type: "clip", start: 10, end: 16, year: 2024 },
    ],
    sfx: [{ token: "AUTO-BOOM", start: 11 }],
  };
  const card = finishReport(timeline);
  assert.equal(card.grade.eras.sepia, 1);
  assert.equal(card.grade.eras.house, 1);
  assert.equal(card.motion.frozen.length, 1);
  assert.equal(card.impacts.missing.length, 1);
  assert.equal(card.cards.static.length, 1);
  assert.equal(card.ok, false);
  assert.ok(card.findings.some((f) => f.code === "finish.still-frozen" && f.severity === "block"));
  const md = finishMarkdown(card, { film: "test.mp4" });
  assert.match(md, /Stills over 1 s that do not move \| 1/);
  assert.match(md, /finish\.still-frozen/);
  assert.equal(FINISH_STANDARD.stillsMoving, 1);
});

test("a graced film with nothing wrong passes the card", () => {
  const timeline = {
    durationSeconds: 300,
    video: [
      { id: "S1", type: "clip", start: 0, end: 6, still: true, year: 1930, move: { kind: "push", amount: 0.05 } },
      { id: "S2", type: "card", start: 6, end: 10, text: "1929", chapterTitle: "Chapter 1" },
      { id: "S3", type: "clip", start: 10, end: 16, year: 2024, transition: "slide" },
    ],
    sfx: [{ token: "AUTO-BOOM", start: 11 }],
  };
  // The clip takes a shake at its start, so the impact lands on it.
  timeline.video[2].shakes = [1];
  const card = finishReport(timeline);
  assert.equal(card.impacts.ok, true);
  assert.ok(card.cards.animated >= 1);
});

test("a picture with a kinetic line laid over it still counts as graded; a clip the graphic draws is a drawing, not an ungraded picture", () => {
  const card = finishReport({
    durationSeconds: 60,
    video: [
      { id: "a", type: "clip", start: 0, end: 6, still: true, move: { kind: "push", amount: 0.05 } },
      { id: "b", type: "clip", start: 6, end: 12, still: true, move: { kind: "pan", amount: 0.05 }, kinetic: { text: "1889" } },
      { id: "c", type: "clip", start: 12, end: 18, graphic: { kind: "mechanism" } },
    ],
  });
  // The drawn clip is a drawing, not an ungraded picture (Deepwater 798 was blocked on 21 drawings counted as pictures).
  assert.equal(card.grade.pictures, 2);
  assert.equal(card.grade.graded, 2);
  assert.equal(card.grade.eras.graphics, 1);
  assert.ok(!card.findings.some((f) => f.code === "finish.ungraded"));
});

test("a Short's crop follows its shots, and its captions are covered", () => {
  const track = subjectTrack([
    { start: 10, end: 14, focus: "left" },
    { start: 14, end: 18, box: { x: 0.7, w: 0.2 } },
  ], { start: 10, end: 18 });
  assert.equal(track[0].cx, 0.35);
  assert.ok(track[1].cx > 0.5);
  const expr = cropExpression(track);
  assert.match(expr, /^if\(lt\(t,4\.000\),/);
  const coverage = captionCoverage([{ start: 0, end: 2 }, { start: 1.5, end: 4 }, { start: 6, end: 8 }], 8);
  assert.equal(coverage.seconds, 6);
  assert.equal(coverage.share, 0.75);
  assert.equal(coverage.ok, false);
  assert.equal(SHORTS.hookSeconds, 1, "the hook line is on screen inside the first second");
});

test("a Short loops when it closes a sentence and ends on the kind of picture it opened with", () => {
  const shots = [{ start: 10, end: 15, type: "clip", subject: "dam" }, { start: 15, end: 20, type: "clip", subject: "river" }];
  assert.equal(loopReport({ start: 10, end: 20, closesWith: "It broke." }, shots).ok, true);
  assert.equal(loopReport({ start: 10, end: 20, closesWith: "and then the" }, shots).ok, false);
});

test("the brand's thumbnail palette is the shipped thumbnail style's palette", () => {
  const style = JSON.parse(readFileSync(new URL("../data/thumbnail-style.json", import.meta.url), "utf8"));
  for (const [name, hex] of Object.entries(THUMB_PALETTE)) assert.equal(style.palette[name], hex, `${name} must match engine/data/thumbnail-style.json`);
});

test("gradeForShot puts the exposure fix under the look, never instead of it", () => {
  const g = gradeForShot({ type: "clip", year: 1950 }, "documentary", { brightness: 0.03, cast: null });
  assert.match(g.filter, /^eq=brightness=0\.03,eq=contrast=0\.98/);
  assert.equal(g.era, "faded");
});

test("W8: an exposure jump is measured only across a real cut, once per shot", () => {
  // A card (at 1) sits between two pictures: no cut joins them, so no jump.
  assert.deepEqual(exposureJumps([{ id: "S1", at: 0, luma: 200, brightness: -0.05 }, { id: "S3", at: 2, luma: 30, brightness: 0.05 }]), []);
  // A picture already on the grade is read too (brightness 0), so its cut to a dark neighbour is measured.
  const jumps = exposureJumps([{ id: "S1", at: 0, luma: 118, brightness: 0 }, { id: "S2", at: 1, luma: 30, brightness: 0.05 }]);
  assert.equal(jumps.length, 1);
  // A shot read twice (a part drawn again) counts once, with its last reading.
  assert.deepEqual(exposureJumps([{ id: "S1", at: 0, luma: 118, brightness: 0 }, { id: "S2", at: 1, luma: 30, brightness: 0.05 }, { id: "S2", at: 1, luma: 112, brightness: 0.02 }]), []);
});

test("W8: a finish card that read no picture says the cuts were not measured, never 0", () => {
  const video = [{ id: "S1", type: "clip", url: "a.jpg", start: 0, end: 4, still: true, move: { kind: "push" } }];
  assert.match(finishMarkdown(finishReport({ video, durationSeconds: 4 })), /\| Exposure jumps left \| not measured/);
  const read = finishReport({ video, durationSeconds: 4, finish: { exposure: { fixes: [{ id: "S1", brightness: 0 }], jumps: [], measured: 1 } } });
  assert.match(finishMarkdown(read), /\| Exposure jumps left \| 0 \(1 pictures read\)/);
});

test("a film of a recent event is not told that it lost its old pictures; an old year in a title is still flagged", () => {
  const film = (/** @type {string[]} */ titles) => finishReport({ durationSeconds: titles.length * 4, video: titles.map((sourceTitle, i) => ({ id: `s${i}`, type: "clip", still: true, url: `u${i}`, sourceTitle, start: i * 4, end: i * 4 + 4, grade: "clean" })) });
  const flagged = (/** @type {any} */ r) => JSON.stringify(r).includes("finish.no-era-picture");
  assert.equal(flagged(film(["BP containment 2010-04-26", "Oil on the marsh", "June 2010, boom"])), false);
  assert.equal(flagged(film(["BP containment 2010-04-26", "Texas City, 1947"])), true);
  assert.equal(flagged(film(["Oil on the marsh", "A rig"])), true);
});

test("a film whose voice puts it in our own time is not told that no picture carries a date; an older age keeps the warning", () => {
  const film = (/** @type {string} */ said) => finishReport({ durationSeconds: 8, captions: [{ text: said }], video: ["Oil on the marsh", "A rig"].map((sourceTitle, i) => ({ id: `s${i}`, type: "clip", still: true, url: `u${i}`, sourceTitle, start: i * 4, end: i * 4 + 4, grade: "clean" })) });
  const flagged = (/** @type {any} */ r) => JSON.stringify(r).includes("finish.no-era-picture");
  assert.equal(flagged(film("On April 20, 2010, the Deepwater Horizon rig exploded in the Gulf of Mexico.")), false);
  assert.equal(flagged(film("In 1928 the St. Francis Dam failed just before midnight.")), true);
  assert.equal(flagged(film("The dam failed just before midnight.")), true, "no year said: the warning stands");
});
