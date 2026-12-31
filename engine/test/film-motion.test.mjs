// B1: the film's motion grammar, measured on the repo's own 72 s fixture film (docs/missions/proof/pr144).
// Before the pacing fix two stills rendered flat (no `move`, so render-film.mjs moved nothing); after it every
// still carries its own move and no two stills in a row move the same way.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { MOTION_TARGETS, filmMotion, motionMessage, shotRegister, stillHasMotion } from "../src/film-motion.mjs";
import { paceVideo } from "../src/pacing.mjs";

const fx = JSON.parse(readFileSync(new URL("../../docs/missions/proof/pr144/out/film.timeline.json", import.meta.url), "utf8"));
const watch = () => filmMotion(fx.video, { captions: fx.captions, sfx: fx.sfx });

test("B1 fixture: the film as rendered has two flat stills; the pacing fix moves every still", () => {
  const before = watch();
  assert.equal(before.stills, 11);
  assert.equal(before.stillsWithMotion, 8, "three stills carry no move record, so the renderer never moved them");
  assert.equal(before.stillsWithMotionShare, 0.727);
  assert.ok(before.misses.some((m) => /stills without motion: 3 of 11/.test(m)));

  const paced = paceVideo(fx.video, { fps: fx.fps, captions: fx.captions });
  const after = filmMotion(paced.video, { captions: fx.captions, sfx: fx.sfx });
  console.log(`stills with a camera move ${before.stillsWithMotion}/${before.stills} -> ${after.stillsWithMotion}/${after.stills}`);
  assert.equal(after.stillsWithMotion, 11);
  assert.equal(after.stillsWithMotionShare, 1);
  assert.equal(after.ok, true, after.misses.join("; "));

  // A different direction each time: no two stills in a row share kind and direction.
  const stills = paced.video.filter((v) => v.still);
  for (let i = 1; i < stills.length; i += 1) {
    assert.notDeepEqual([stills[i - 1].move.kind, stills[i - 1].move.dir], [stills[i].move.kind, stills[i].move.dir], `${stills[i].id} repeats the move before it`);
  }
});

test("B1 fixture: no shot over six seconds, a pattern break at least every thirty, the cold open passes", () => {
  const paced = paceVideo(fx.video, { fps: fx.fps, captions: fx.captions });
  const m = filmMotion(paced.video, { captions: fx.captions, sfx: fx.sfx });
  assert.ok(m.longestShotSeconds <= MOTION_TARGETS.maxShotSeconds);
  assert.ok(m.longestStillSeconds <= MOTION_TARGETS.maxStillSeconds);
  assert.ok(m.maxPatternGapSeconds <= MOTION_TARGETS.patternBreakGapSeconds, `${m.maxPatternGapSeconds} s without a break`);
  assert.ok(m.patternBreaksPerMinute >= 2);
  assert.equal(m.titleAt, 17.07);
  assert.equal(m.titleHit, true, "a sound hit lands on the title");
  assert.equal(m.coldOpen.ok, true);
  assert.match(motionMessage(m), /Motion: 19 shots/);
  assert.match(motionMessage(m), /মোশন/);
});

test("B1: a 7 s shot and a flat 8 s still are held, and a film that opens on its title is held", () => {
  const m = filmMotion([
    { id: "T", start: 0, end: 2, type: "card", shotType: "title" },
    { id: "A", start: 2, end: 9, type: "clip", url: "u" },
    { id: "S", start: 9, end: 17, type: "clip", url: "v", still: true },
    { id: "C", start: 17, end: 20, type: "card", text: "114 died" },
  ]);
  assert.equal(m.longestShotSeconds, 8);
  assert.equal(m.longestStillSeconds, 8);
  assert.equal(m.stillsWithMotion, 0);
  assert.equal(shotRegister(m && { type: "card" }), "card");
  assert.equal(stillHasMotion({ still: true, motion: "push" }), false, "a label is not a rendered move");
  assert.ok(m.misses.length >= 4, m.misses.join("; "));
  assert.match(motionMessage(m), /the film is held/);
});

test("B1: a still that asks for its own move keeps it", () => {
  const { video } = paceVideo([{ id: "S", start: 10, end: 14, frames: 120, type: "clip", url: "u", still: true, move: { kind: "pull", amount: 0.03, dir: -1, ease: "inOut", why: "script" } }], { fps: 30 });
  assert.equal(video[0].move.kind, "pull");
  assert.equal(video[0].move.dir, -1);
});

test("B1: an empty timeline is not a pass or a fail", () => {
  const m = filmMotion([]);
  assert.equal(m.ok, true);
  assert.deepEqual(m.misses, []);
});

test("an animated drawing of the visual plan may run to 10 s; a held picture or a word card still may not pass 6 s", () => {
  const drawn = (id, s, e) => ({ id, type: "card", shotType: "chart", visualPlan: true, graphic: { template: "bars" }, start: s, end: e });
  const ok = filmMotion([drawn("V1", 0, 7.8), { id: "B", type: "clip", url: "u", start: 7.8, end: 11 }]);
  assert.equal(ok.longestShotSeconds, 3.2);
  assert.equal(ok.longestDrawnSeconds, 7.8);
  assert.ok(!ok.misses.some((m) => /longest (shot|drawing)/.test(m)));
  const long = filmMotion([drawn("V1", 0, 10.6)]);
  assert.ok(long.misses.some((m) => /longest drawing: 10.6 s/.test(m)));
  const card = filmMotion([{ id: "K", type: "card", shotType: "kinetic-type", kinetic: true, start: 0, end: 7.8 }]);
  assert.ok(card.misses.some((m) => /longest shot: 7.8 s/.test(m)), "a word card is not an animated drawing");
});

test("a kit drawing that moves to its end (held to its sentence's end, Challenger SC0191-2 geomap 7.17 s) runs as a drawing; a plain chart card does not", () => {
  const kit = (template, end) => ({ id: "K", type: "card", shotType: "diagram", graphic: { template }, start: 0, end });
  for (const template of ["geomap", "mechanism", "document"]) {
    const m = filmMotion([kit(template, 7.17)]);
    assert.equal(m.longestShotSeconds, null, template);
    assert.equal(m.longestDrawnSeconds, 7.17, template);
    assert.ok(!m.misses.some((x) => /longest (shot|drawing)/.test(x)), template);
  }
  assert.ok(filmMotion([kit("geomap", 10.4)]).misses.some((x) => /longest drawing: 10.4 s/.test(x)), "past 10 s it is still held");
  assert.ok(filmMotion([kit("bars", 7.17)]).misses.some((x) => /longest shot: 7.17 s/.test(x)), "a chart outside the visual plan settles in 2-3 s: the 6 s law");
});

test("a film that opens on the event itself has its moment, a stranger or a refused picture does not count", () => {
  const film = (/** @type {any} */ first) => filmMotion([{ id: "a", type: "clip", start: 0, end: 4, url: "u.mp4", ...first }, { id: "t", type: "card", shotType: "title", start: 20, end: 23 }], { captions: [{ start: 0, end: 4, text: "Think of a pipe that freezes in winter." }] }).coldOpen;
  assert.equal(film({ coldOpen: true, sourceTitle: "Collapse process of Champlain Towers South" }).momentAt, 0);
  assert.equal(film({ coldOpen: true, sourceTitle: "Sunrise at the beach" }).momentAt, null);
  assert.equal(film({ sourceTitle: "Collapse process of Champlain Towers South" }).momentAt, null);
  assert.equal(film({ coldOpen: true, sourceTitle: "Collapse process", eyes: { fits: false } }).momentAt, null);
});
