import test from "node:test";
import assert from "node:assert/strict";
import { scoreFilm, filmScoreMarkdown, READY_SCORE } from "../src/film-score.mjs";

const files = {
  "agents.json": { agents: [{ role: "quality-picture-match", note: "10 of 53 lines named by their picture (19 %), stock 9 %", findings: [{ shot: "S1", severity: "warn", reason: "no picture names it" }] }] },
  "sync-audit.json": { share: 0.66, worst: [{ at: 12.76, kind: "number", off: 4.22 }] },
  "attention.json": { score: 20, weak: [{ start: 40, reasons: ["nothing"], changed: false }] },
  "hold.json": { first30: 93, midpoint: 45, target: { first30: 70, midpoint: 50 }, points: [1], below: [100] },
  "sound-score.json": { score: 6.7 },
  "shots.json": { shots: [{ id: "S1", start: 70 }] },
};

test("the score is measured from the film's own files, never rounded up, and names 5 weakest moments", () => {
  const r = scoreFilm(files);
  assert.equal(r.measured, 5);
  assert.ok(r.score !== null && r.score < READY_SCORE && !r.ready);
  assert.ok(r.parts.find((p) => p.id === "picture-match").score < 3);
  assert.deepEqual(r.weakest.map((w) => w.kind).sort(), ["attention", "hold", "picture", "sync"]);
  assert.match(filmScoreMarkdown(r), /weakest moments/);
});

test("a film that clears every floor is Ready; no files means no score, not a made-up one", () => {
  const good = scoreFilm({ "sync-audit.json": { share: 1 }, "attention.json": { score: 95 }, "sound-score.json": { score: 9 } });
  assert.ok(good.ready);
  const none = scoreFilm({});
  assert.equal(none.score, null);
  assert.equal(none.ready, false);
});

import { scorecard, scorecardMarkdown, SCORECARD_DIMENSIONS, thumbReading } from "../src/film-score.mjs";

test("the scorecard reads every judge together: 13 dimensions, the weakest reading wins, missing is not measured", () => {
  const r = scorecard({
    "film.frame-judge.json": { dimensions: [{ id: "thumbnail", score: 9, measure: "ok", target: "x" }, { id: "title", score: 8 }, { id: "motion", score: 2, measure: "7 % moving" }, { id: "sound", score: 9 }] },
    "film.sound-score.json": { score: 6.1, measuredParts: 3 },
    "sync-audit.json": { share: 0.66 },
    "film.proof.json": { numbers: [{ id: "distinctPictures", value: 20, target: ">= 60", ok: false }] },
    "agents.json": { agents: [{ role: "quality-picture-match", note: "50 of 53 (94 %)" }, { role: "quality-hallucination", findings: [{}, {}] }] },
    "thumbnails.json": { thumbnails: [{}] },
  });
  assert.equal(r.dimensions.length, 13);
  assert.equal(SCORECARD_DIMENSIONS.length, 13);
  const d = Object.fromEntries(r.dimensions.map((x) => [x.id, x]));
  assert.equal(d.sound.score, 6.1, "the sound score is lower than the frame judge's sound, so it wins");
  assert.equal(d.thumbnail.score, 5, "fewer than 3 thumbnails caps the thumbnail");
  assert.equal(d.pictures.score, 6, "a failed proof number caps its dimension");
  assert.equal(d.safety.score, 8);
  assert.equal(d.script.score, null);
  assert.equal(d.script.measured, false);
  assert.equal(r.ready, false);
  assert.ok(r.notes.some((n) => /not measured/.test(n.en) && n.bn.length > 0));
  assert.match(scorecardMarkdown(r), /not measured/);
});

test("all 13 measured at 8 or more with none below 7 is Ready; no files gives no score", () => {
  const dims = ["hook", "pictureWord", "archive", "variety", "motion", "mechanism", "textPages", "sound", "thumbnail", "title"].map((id) => ({ id, score: 9 }));
  const r = scorecard({
    "film.frame-judge.json": { dimensions: dims },
    "film.judge.json": { checks: [{ id: "shape", earned: 14, max: 15 }, { id: "cuts", earned: 9, max: 10 }] },
    "hold.json": { first30: 75, midpoint: 55, target: { first30: 70, midpoint: 50 } },
    "attention.json": { score: 88 },
    "sync-audit.json": { share: 0.95 },
    "film.finish.json": { findings: [{ severity: "warn" }], cards: { cards: 10, animated: 9, share: 0.9 } },
    "upload-kit.json": { description: "d".repeat(300), chapters: [1, 2, 3, 4], tags: [1, 2, 3, 4, 5], titles: ["a", "b"], thumbnails: [1, 2, 3], safety: [] },
  });
  assert.equal(r.measured, 13);
  assert.ok(r.ready, JSON.stringify(r.dimensions.map((d) => [d.id, d.score])));
  const none = scorecard({});
  assert.equal(none.score, null);
  assert.equal(none.measured, 0);
  assert.equal(none.ready, false);
});

test("16 Dec: what a thumbnail is made from caps it (plain frames 3, fallbacks 7, heroes free)", () => {
  const judge = { "film.frame-judge.json": { dimensions: [{ id: "thumbnail", score: 8.7 }] } };
  const score = (/** @type {string[]} */ sources) => Object.fromEntries(scorecard({ ...judge, "thumbnails.json": { thumbnails: sources.map((source) => ({ source })) } }).dimensions.map((d) => [d.id, d.score])).thumbnail;
  assert.equal(score(["plain-frame", "plain-frame", "plain-frame"]), 3);
  assert.equal(score(["archive-picture", "film-frame", "hero"]), 7);
  assert.equal(score(["hero", "hero", "hero"]), 8.7);
});

test("thumbReading: a hero thumbnail with a stake and the top thumbnails' measures reads 10; a plain frame reads low", () => {
  const base = { subjectPct: 44.4, contrast: 59.4, saturation: 38.7, tolerance: { subjectPct: 10, contrast: 8, saturation: 8 } };
  const hero = { id: "TH-A", words: "450 DEAD", source: "hero", capHeightPct: 18, onTopicChecked: true, measured: { subjectPct: 52, contrast: 61, saturation: 40 } };
  assert.equal(thumbReading(hero, base).score, 10);
  const plain = { id: "TH-B", words: "", source: "plain-frame", onTopicChecked: false, measured: { subjectPct: 20, contrast: 30, saturation: 10 } };
  assert.ok(thumbReading(plain, base).score <= 3);
});

test("scorecard: the chosen hero thumbnail is read; a fallback test variant costs half a point, not the cap of 7", () => {
  const base = { subjectPct: 44.4, contrast: 59.4, saturation: 38.7 };
  const m = { subjectPct: 52, contrast: 61, saturation: 40 };
  const thumbs = { baseline: base, thumbnails: [
    { id: "TH-A", words: "20 MILES", source: "hero", capHeightPct: 16, onTopicChecked: true, chosen: true, measured: m },
    { id: "TH-B", words: "BUT WHY?", source: "hero", capHeightPct: 19, onTopicChecked: true, measured: m },
    { id: "TH-C", words: "FRESNEL DISASTER", source: "archive-picture", onTopicChecked: true, measured: m },
  ] };
  const d = scorecard({ "thumbnails.json": thumbs }).dimensions.find((x) => x.id === "thumbnail");
  assert.equal(d.score, 9.5);
  const fb = scorecard({ "thumbnails.json": { ...thumbs, thumbnails: thumbs.thumbnails.map((t) => ({ ...t, chosen: t.id === "TH-C" })) } }).dimensions.find((x) => x.id === "thumbnail");
  assert.ok(fb.score <= 7);
});

test("pictures: the shown picks (match-score.json, after the eyes) replace the planner's guess in agents.json", () => {
  const agents = { agents: [{ role: "quality-picture-match", note: "8 of 18 lines named by their picture (44 %), stock 20 %" }] };
  const planned = scorecard({ "agents.json": agents });
  const shown = scorecard({ "agents.json": agents, "match-score.json": { shots: 19, matched: 6, share: 31.6 } });
  const pic = (/** @type {any} */ r) => r.dimensions.find((/** @type {any} */ d) => d.id === "pictures");
  assert.equal(pic(planned).score, 5.2);
  assert.equal(pic(shown).score, 3.7, "test film 20: the shown picks are worse than the plan, and the score says so");
  assert.equal(pic(shown).readings.length, 1, "the planner's reading is not read once the shown picks were measured");
  assert.match(pic(shown).weakest, /as shown/);
});

test("scorecard: a wordless test variant beside a chosen hero caps the thumbnail at 7, not 3", () => {
  const base = { subjectPct: 44.4, contrast: 59.4, saturation: 38.7 };
  const m = { subjectPct: 52, contrast: 61, saturation: 40 };
  const thumbs = { baseline: base, thumbnails: [
    { id: "TH-A", words: "431 DEAD", source: "hero", capHeightPct: 16, onTopicChecked: true, chosen: true, measured: m },
    { id: "TH-B", words: "BUT WHY?", source: "hero", capHeightPct: 19, onTopicChecked: true, measured: m },
    { id: "TH-C", words: "", source: "plain-frame", onTopicChecked: true, measured: m },
  ] };
  const d = scorecard({ "thumbnails.json": thumbs }).dimensions.find((x) => x.id === "thumbnail");
  assert.ok(d.score <= 7 && d.score > 3, String(d.score));
});

test("sync also reads the picture on the spoken word, and the card shows the average without house rules (28 Dec audit)", () => {
  const card = scorecard({
    "sync-audit.json": { share: 0.99 },
    "agents.json": { agents: [{ role: "visual-sync", note: "visual sync 53%, mean lag 0.5 s" }] },
    "quality.json": { arc: { measured: true, problems: [] } },
  });
  const sync = card.dimensions.find((d) => d.id === "sync");
  assert.equal(sync.score, 8.8);
  assert.match(String(sync.weakest), /spoken words/);
  assert.equal(card.withoutHouseRules, 8.8, "the script's house-rule 10 is left out");
});

test("the pictures are scored as the film plays them, not as they were first picked (run 52975478289: 4 of 65 picks, 58 pictures shown)", () => {
  const v = (/** @type {number} */ sure, fits = true) => ({ type: "clip", url: `${Math.random()}.jpg`, eyes: { sure, fits } });
  const read = (/** @type {any} */ files) => scorecard(files).dimensions.find((/** @type {any} */ d) => d.id === "pictures");
  const picks = { shots: 65, matched: 4, share: 6.2 };
  const film = { video: [v(1), v(0.9), v(0.6), v(0.1), v(0, false), { type: "card", url: "x" }] };
  const now = read({ "match-score.json": picks, "timeline.json": film });
  assert.match(now.weakest, /as it plays/);
  assert.equal(now.score, 7.1, "3 of 5: a refusal and an unsure yes both count as no");
  const half = read({ "match-score.json": picks, "agents.json": { agents: [{ role: "quality-picture-match", note: "x (90 %)" }] }, "timeline.json": { video: [v(1), { type: "clip", url: "b" }] } });
  assert.match(half.weakest, /too few judged.*1 not judged/, "the plan's guess never stands in for the screen");
  assert.equal(half.score, 5.9, "an unseen picture counts as no");
  assert.match(read({ "match-score.json": picks, "timeline.json": { video: [{ type: "clip", url: "b" }] } }).weakest, /as shown/, "no judge at all: the old reading");
});
