import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CRAFT, UNMEASURED, behindTheBest, buildLedger, ledgerJson, measureReference, parseLedger, targetsModuleText } from "../src/craft-ledger.mjs";
import { CRAFT_LEDGER_FILMS, CRAFT_TARGETS } from "../src/craft-targets.mjs";
import { ceilingsFor, paceVideo } from "../src/pacing.mjs";
import { chaptersFor, rankedTitles } from "../src/upload-kit.mjs";
import { judgeFilm } from "../src/film-judge.mjs";

/** One real-looking row of the public metadata (the data file's own shape). */
function row(id, o = {}) {
  return {
    id,
    title: o.title ?? `Why The ${id} Bridge Fell`,
    channel: o.channel ?? `Channel ${Number.parseInt(id.slice(1), 10) % 7}`,
    views: o.views ?? 5_000_000,
    viewsPerDay: o.viewsPerDay ?? 5000,
    durationSeconds: o.durationSeconds ?? 1500,
    chapterStarts: o.chapterStarts ?? [0, 100, 340],
    chapterTitles: o.chapterTitles ?? ["Intro", "Why it failed?", "The report"],
  };
}

/** 40 good rows, each 20-40 minutes, with rising views per day. */
const ROWS = Array.from({ length: 40 }, (_, i) => row(`v${String(i).padStart(2, "0")}`, { viewsPerDay: 1000 + i * 1000, channel: `Channel ${i % 16}`, durationSeconds: (20 + (i % 20)) * 60 }));

test("the reference set: the highest views per day, 15-60 minutes, at most 3 per channel", () => {
  const { ledger } = buildLedger(
    [...ROWS, row("short", { durationSeconds: 5 * 60, viewsPerDay: 99999 }), row("long", { durationSeconds: 90 * 60, viewsPerDay: 88888 }), row("hindi", { title: "पुल क्यों गिरा", viewsPerDay: 77777 })],
    { at: "2026-12-04" },
  );
  assert.equal(ledger.films.length, CRAFT.minFilms, "a full reference set is picked");
  assert.equal(ledger.selected.enough, true);
  assert.ok(!ledger.films.some((f) => f.videoId === "short"), "a 5-minute film is not a long-form reference");
  assert.ok(!ledger.films.some((f) => f.videoId === "long"), "a 90-minute film is outside the 15-60 band");
  assert.ok(!ledger.films.some((f) => f.videoId === "hindi"), "a non-English title is not a title pattern to copy");
  const perChannel = new Map();
  for (const f of ledger.films) perChannel.set(f.channel, (perChannel.get(f.channel) ?? 0) + 1);
  assert.ok([...perChannel.values()].every((n) => n <= CRAFT.perChannel), "no channel fills the set");
  // The set is the highest views per day: the top row is in it, and the lowest 10 rows are not.
  assert.ok(ledger.films.some((f) => f.videoId === "v39"));
  assert.ok(!ledger.films.some((f) => f.videoId === "v00"));
});

test("a measure the free data does not carry is null and named, never guessed", () => {
  const m = measureReference(row("m1"), "2026-12-04");
  assert.equal(m.chapters, 3);
  assert.deepEqual(m.unmeasured.filter((u) => u === "wordsPerMinute"), ["wordsPerMinute"]);
  assert.ok(m.unmeasured.includes("shotSeconds"));
  assert.ok(Object.keys(UNMEASURED).every((k) => UNMEASURED[/** @type {keyof typeof UNMEASURED} */ (k)]));
  assert.equal(m.coldOpenSeconds, 100, "the first chapter's own length is the cold open");
  assert.equal(m.chapterSeconds, 240, "the median chapter length from the real chapter timings");
});

test("the targets are recomputed from the films, so a hand-edited target is not trusted", () => {
  const { ledger } = buildLedger(ROWS, { at: "2026-12-04" });
  assert.ok(ledger.targets.chapterSeconds > 0);
  const tampered = JSON.parse(ledgerJson(ledger));
  tampered.targets.chapterSeconds = 1;
  tampered.targets.titleWords = 40;
  const { ledger: read } = parseLedger(JSON.stringify(tampered));
  assert.equal(read.targets.chapterSeconds, ledger.targets.chapterSeconds);
  assert.equal(read.targets.titleWords, ledger.targets.titleWords);
  assert.equal(read.targets.films, ledger.films.length);
});

test("behind the best names only what both sides measured, and only what is worse", () => {
  const targets = { films: 30, chapterSeconds: 200, titleWords: 8, minutes: 25 };
  const behind = behindTheBest({ chapterSeconds: 260, titleWords: 7, minutes: null }, targets);
  assert.deepEqual(behind.map((b) => b.id), ["chapterSeconds"], "a shorter title is not a gap, and an unmeasured length is not one either");
  assert.equal(behind[0].by, 60);
  assert.match(behind[0].text.en, /Behind the best/);
  assert.match(behind[0].text.bn, /সেরাদের পিছিয়ে/);
});

test("pacing follows the ledger's measured cold open (the house numbers without one)", () => {
  const clip = (/** @type {string} */ id, /** @type {number} */ start, /** @type {number} */ seconds) => ({ id, type: "clip", start, end: start + seconds, frames: Math.round(seconds * 30), source: id });
  const house = ceilingsFor({ films: 30, coldOpenSeconds: 20 });
  assert.equal(house.source, "house", "a cold open under the house's 30 s does not shorten the hook");
  assert.equal(house.opening, 30);
  const ledger = ceilingsFor(CRAFT_TARGETS);
  assert.equal(ledger.source, "ledger");
  assert.equal(ledger.opening, Math.min(75, Math.max(30, Math.round(CRAFT_TARGETS.coldOpenSeconds))));
  // A shot at 40 s is a hook beat under the ledger and a normal beat under the house: the cuts differ.
  const at40 = [clip("a", 40, 10)];
  assert.equal(paceVideo(at40, {}).video.length, 3);
  const paced = paceVideo(at40, { targets: CRAFT_TARGETS });
  assert.ok(paced.video.length > 3, "the measured hook keeps the house's fast cuts for longer");
  assert.deepEqual(paced.report.pace, { opening: ledger.opening, source: "ledger" });
});

test("the chapters follow the winners' cadence, never below the house gap", () => {
  const sections = [0, 120, 240, 360].map((start) => ({ start, opening: `part at ${start}` }));
  const scenes = [{ start: 0, end: 600 }];
  const house = chaptersFor({ sections }, scenes, 600);
  assert.equal(house.chapters.length, 4);
  assert.equal(chaptersFor({ sections }, scenes, 600, { minutesPerChapter: 0.1 }).chapters.length, 4, "a faster cadence never loosens the house gap");
  const winners = chaptersFor({ sections }, scenes, 600, { minutesPerChapter: 3 });
  assert.ok(winners.chapters.length < house.chapters.length, "a 3-minute chapter turn keeps the winners' cadence");
});

test("the title ranking follows the winners' patterns (the rules are unchanged)", () => {
  const candidates = ["Why The Bridge Fell", "$4 Billion Bridge Fell"];
  const plain = rankedTitles({ candidates });
  const led = rankedTitles({ candidates, formulas: { "number-or-money": 0.6 } });
  assert.ok(led.titles.length > 0 && plain.titles.length > 0);
  assert.match(led.titles[0], /\d/, "the winners' number pattern ranks first");
  assert.deepEqual([...led.titles].sort(), [...plain.titles].sort(), "the same titles: only the order follows the ledger");
});

test("the judge says how far behind the niche's best films the film is", () => {
  const watch = { lengthSeconds: 1200, chapterTurnsSec: [0, 300, 1200], firstNumberAtSec: 10, firstStakeAtSec: 20, avgShotSeconds: 4, shares: { mapsDiagramsAnimation: 0.4 }, revealsSec: [400, 800] };
  const judged = judgeFilm({ watch, craft: CRAFT_TARGETS });
  assert.ok(Array.isArray(judged.behind));
  assert.equal(judged.behind[0]?.id, "chapterSeconds");
  assert.equal(judged.behind[0]?.target, CRAFT_TARGETS.chapterSeconds);
  assert.deepEqual(judgeFilm({ watch }).behind, [], "no ledger, no comparison");
});

test("the committed ledger holds a real reference set, every number with its film and day", () => {
  const { ledger, notes } = parseLedger(readFileSync(new URL("../data/craft-ledger.json", import.meta.url), "utf8"));
  assert.ok(ledger.films.length >= CRAFT.minFilms, `the ledger holds ${ledger.films.length} films`);
  for (const film of ledger.films) {
    assert.match(film.videoId, /^[\w-]{11}$/);
    assert.match(film.at, /^\d{4}-\d{2}-\d{2}/);
  }
  assert.equal(notes.length, 0);
  assert.equal(CRAFT_LEDGER_FILMS, ledger.films.length, "the module and the file agree");
  assert.equal(CRAFT_TARGETS.films, ledger.films.length);
  assert.equal(CRAFT_TARGETS.enough, true);
  assert.match(targetsModuleText(ledger), /CRAFT_TARGETS/);
});
