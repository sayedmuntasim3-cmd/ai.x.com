import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  TITLE_MAX, STAKE_WORDS, GAP_WORDS, THUMB_WORDS, TRUTH_CLAIM,
  parseTitleCandidates, scoreTitle, rankTitles, descriptionHook, stamp,
  chaptersFromStory, tagsFor, buildDescription, thumbnailWords, thumbnailBriefs,
  briefReady, contrastRatio, chapterRhythm, thumbnailStyleCheck,
} from "../src/packaging.mjs";

test("parseTitleCandidates: numbered, bulleted and bold titles, no headings", () => {
  const brain = `# Titles\n1. Deepwater Horizon: the well that was already finished\n2. The test that said safe: 11 men died hours later\n- Nine minutes: the night Macondo blew\n* The cement, the test and the valve\n3. Eleven men and eighty-seven days\n\nNotes: keep it short.`;
  const c = parseTitleCandidates(brain, 10);
  assert.equal(c.length, 5);
  assert.ok(c.includes("Deepwater Horizon: the well that was already finished"));
  assert.ok(!c.some((t) => /^notes/i.test(t)));
});

test("scoreTitle: rejects clickbait, truth claims on invented stories, and overlong titles", () => {
  const long = "A".repeat(TITLE_MAX + 5);
  const r1 = scoreTitle("Shocking: you won't believe what happened", { invented: true });
  assert.ok(r1.problems.some((p) => /clickbait/i.test(p)));
  const r2 = scoreTitle("The true story of a real disaster", { invented: true });
  assert.ok(r2.problems.some((p) => /claims an invented story is true/i.test(p)));
  const r3 = scoreTitle(long, {});
  assert.ok(r3.problems.some((p) => /over the/i.test(p)));
});

test("scoreTitle: a title with a number and a gap word passes", () => {
  const r = scoreTitle("How one misread test sank the Deepwater Horizon", { narration: "misread test sank Deepwater Horizon" });
  assert.equal(r.problems.length, 0, JSON.stringify(r.problems));
  assert.equal(r.ok, true);
  assert.equal(r.score, 100);
});

test("scoreTitle: a number not said in the film is flagged", () => {
  const r = scoreTitle("7 reasons the dam broke in 1974", { narration: "the dam broke" });
  assert.ok(r.problems.some((p) => /stake/i.test(p)));
});

test("rankTitles: top3 are the highest scoring and never exceed three", () => {
  const c = ["How one misread test sank the Deepwater Horizon", "The cement, the test and the valve", "Deepwater Horizon: the well that was already finished", "Shocking: you won't believe", "11 men and 87 days"];
  const { ranked, top3 } = rankTitles(c, { narration: "misread test sank Deepwater Horizon 11 men 87 days" });
  assert.ok(ranked.length <= 10);
  assert.ok(top3.length <= 3);
  assert.ok(top3[0].score >= (top3[1]?.score ?? 0));
});

test("descriptionHook: two lines, first from the opening sentence", () => {
  const scenes = [{ sc: "SC1", start: 0, end: 10, narration: "Nine-forty at night, April 20th, 2010. Forty-one miles into the Gulf." }];
  const h = descriptionHook(scenes);
  assert.ok(h.line1.startsWith("Nine-forty"));
  assert.ok(h.hook.includes("\n"));
  assert.ok(h.line2.length > 0);
});

test("stamp: formats seconds as mm:ss and h:mm:ss", () => {
  assert.equal(stamp(0), "0:00");
  assert.equal(stamp(70), "1:10");
  assert.equal(stamp(3661), "1:01:01");
});

test("chaptersFromStory: first chapter at 0:00, never closer than 10s", () => {
  const map = [{ id: "C1", title: "Cold open", start: 0 }, { id: "C2", title: "A well", start: 70 }, { id: "C3", title: "Cement", start: 75 }, { id: "C4", title: "Test", start: 280 }];
  const ch = chaptersFromStory(map, [{ sc: "S", start: 0, end: 300, narration: "x" }]);
  assert.equal(ch[0].at, 0);
  assert.ok(ch.every((c, i) => i === 0 || c.at - ch[i - 1].at >= 10));
});

test("tagsFor: lowercase, min 3 chars, no filler, max 12", () => {
  const t = tagsFor("Deepwater Horizon", ["BP", "the", "Halliburton", "ab"]);
  assert.deepEqual(t, ["deepwater horizon", "halliburton"]);
});

test("buildDescription: hook, chapters, sources, credits, tags, pinned comment", () => {
  const scenes = [{ sc: "SC1", start: 0, end: 10, narration: "Nine-forty at night. Forty-one miles in." }];
  const ch = [{ at: 0, stamp: "0:00", title: "Cold open" }, { at: 70, stamp: "1:10", title: "A well" }, { at: 174, stamp: "2:54", title: "Cement" }];
  const d = buildDescription({ title: "Deepwater Horizon", scenes, chapters: ch, sources: [{ label: "NC 2011", url: "https://x" }], credits: [{ label: "USCG photo" }], tags: ["deepwater horizon", "bp"], question: "which decision mattered most" });
  assert.ok(d.description.includes("Nine-forty"));
  assert.ok(d.description.includes("Chapters"));
  assert.ok(d.description.includes("0:00 Cold open"));
  assert.ok(d.description.includes("Sources"));
  assert.ok(d.description.includes("NC 2011"));
  assert.ok(d.description.includes("Credits"));
  assert.ok(d.description.includes("Tags:"));
  assert.ok(d.pinnedComment.includes("which decision mattered most"));
});

test("thumbnailWords: 2-4 words, not a repeat of the title", () => {
  const ok = thumbnailWords("THE TEST LIED", "Deepwater Horizon");
  assert.equal(ok.ok, true);
  const bad = thumbnailWords("THE TEST LIED REALLY NOW", "Deepwater Horizon");
  assert.ok(bad.problems.length > 0);
  const repeat = thumbnailWords("DEEPWATER HORIZON", "Deepwater Horizon");
  assert.ok(repeat.problems.some((p) => /repeats the title/i.test(p)));
});

test("thumbnailBriefs: three briefs, 1280x720, mobile 168x94", () => {
  const b = thumbnailBriefs({ words: ["THE TEST LIED", "IT PASSED", "10 HOURS LATER"], title: "x" });
  assert.equal(b.length, 3);
  for (const brief of b) {
    assert.equal(brief.width, 1280);
    assert.equal(brief.height, 720);
    assert.equal(brief.mobile.width, 168);
    assert.equal(brief.mobile.height, 94);
  }
});

test("briefReady: font size floor 110px", () => {
  const r = briefReady({ words: "THE TEST LIED", fontSize: 90, title: "x" });
  assert.equal(r.ok, false);
  assert.ok(r.problems.some((p) => /under 110/i.test(p)));
  const r2 = briefReady({ words: "THE TEST LIED", fontSize: 120, title: "x" });
  assert.equal(r2.ok, true);
});

test("contrastRatio: white on black is 21", () => {
  assert.equal(contrastRatio("#FFFFFF", "#000000"), 21);
});

test("TRUTH_CLAIM matches truth phrases", () => {
  assert.ok(TRUTH_CLAIM.test("The true story of a real disaster"));
  assert.ok(!TRUTH_CLAIM.test("How one misread test sank the rig"));
});
test("a chapter list YouTube can read: 0:00 first, 90-180 s apart, at most 15, short labels", () => {
  const at = (list) => list.map(([t, title]) => ({ at: t, stamp: `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`, title }));
  const good = at([[0, "Cold open"], [150, "The well is finished"], [300, "The test that passed"], [460, "Nine-forty"], [620, "The fire"], [780, "The spill"], [930, "What the reports found"]]);
  assert.deepEqual(chapterRhythm(good), { ok: true, count: 7, problems: [], warnings: [] });
  // A chapter list that starts late, jumps, or crowds is not shipped as chapters.
  const bad = at([[40, "Start"], [60, "Too close"], [400, "A very long gap here"], [800, "x".repeat(70)]]);
  const checked = chapterRhythm(bad);
  const problems = checked.problems.join(" | ");
  assert.match(problems, /must be 0:00/);
  assert.equal(chapterRhythm(at([[0, "One"], [5, "Five seconds later"], [200, "Three"]])).problems.some((p) => /YouTube needs 10 s/.test(p)), true, "5 s between chapters is not a chapter list");
  assert.match(problems, /label limit is 60/);
  // The winners' 90-180 s rhythm is measured advice, not a YouTube rule: it warns.
  assert.match(checked.warnings.join(" | "), /winners turn every 90-180 s/);
  assert.equal(chapterRhythm(at([[0, "One"]])).ok, false);
});

test("every thumbnail is scored against the channel's signature style before it is drawn", () => {
  const style = JSON.parse(readFileSync(new URL("../data/thumbnail-style.json", import.meta.url), "utf8"));
  // A brief that obeys the style: four words, large, one focal point, one ring, paper on navy (16.9:1).
  const good = thumbnailStyleCheck({ words: "THE WELL PASSED" }, { style, title: "Deepwater Horizon: the well that was already finished", wordHeightPct: 20, subjectPct: 55 });
  assert.deepEqual(good.broken, []);
  assert.equal(good.ok, true);
  // Five words break `words-max`; a read-out without a source breaks the honesty rule.
  const many = thumbnailStyleCheck({ words: "THE WELL PASSED EVERY TEST" }, { style, title: "Deepwater", wordHeightPct: 20, subjectPct: 55 });
  assert.ok(many.broken.some((b) => b.id === "words-max"));
  assert.equal(many.ok, false);
  const unsourced = thumbnailStyleCheck({ words: "9:49 PM", datum: { text: "9:49 PM" } }, { style, title: "Deepwater", wordHeightPct: 20, subjectPct: 55 });
  assert.ok(unsourced.broken.some((b) => b.id === "no-datum-without-source"));
  // A subject share nobody measured is unmeasured, never a pass and never a failure.
  const unmeasured = thumbnailStyleCheck({ words: "THE WELL PASSED" }, { style, title: "Deepwater" });
  assert.deepEqual(unmeasured.unmeasured, ["subject-min", "subject-box", "words-off-subject", "cap-height", "ring-on-failure", "source-sharp", "edge-drawing"]);
  assert.equal(unmeasured.ok, true);
  // 15 Dec market study: with the film's topic, words that only name the subject (a label) open no gap.
  const label = thumbnailStyleCheck({ words: "KANSAS CITY 1981" }, { style, title: "How a small change killed 114 people", topic: "Hyatt Regency walkway collapse, Kansas City, 1981", wordHeightPct: 20, subjectPct: 55 });
  assert.deepEqual(label.broken.map((b) => b.id), ["curiosity-gap"]);
  assert.equal(thumbnailStyleCheck({ words: "114 DEAD" }, { style, title: "How a small change killed 114 people", topic: "Hyatt Regency walkway collapse, Kansas City, 1981", wordHeightPct: 20, subjectPct: 55 }).ok, true);
  // A small subject is a real failure when it was measured.
  assert.ok(thumbnailStyleCheck({ words: "THE WELL PASSED" }, { style, title: "Deepwater", wordHeightPct: 20, subjectPct: 12 }).broken.some((b) => b.id === "subject-min"));
});

test("thumbnail words left out come from the film's own words, never fixed placeholder lines", async () => {
  const { thumbnailBriefs } = await import("../src/packaging.mjs");
  const b = thumbnailBriefs({ title: "x", topic: "Hyatt Regency walkway collapse, Kansas City, 1981", narration: "About sixteen hundred people packed the lobby. They came to dance. Within minutes, 114 people were dead." });
  assert.deepEqual(b.map((x) => x.words), ["114 DEAD", "KANSAS CITY 1981", "THEY CAME TO DANCE"]);
  assert.ok(!b.some((x) => /TEST LIED|IT PASSED|HOURS LATER/.test(x.words)));
});

test("thumbnail numbers are spelled as said: a split '1 ,600' is 1,600 (never 600), and a death toll leads", async () => {
  const { filmThumbWords, keyNumbers, joinSplitNumbers } = await import("../src/packaging.mjs");
  assert.equal(joinSplitNumbers("about 1 ,600 people in a 40 -story hotel at 60 %"), "about 1,600 people in a 40-story hotel at 60%");
  const said = "On the evening of July 17, 1981, about 1 ,600 people packed the lobby. They came to dance. Within seconds 114 people were dead. It was a small change in how a few steel rods were arranged. It would have supported only about 60 % of the load. Let's start with the building.";
  const nums = keyNumbers(said);
  assert.equal(nums[0].words, "114 DEAD");
  assert.ok(nums.some((n) => n.words === "1,600 PEOPLE"));
  assert.ok(nums.some((n) => n.words === "ONLY 60%"));
  assert.ok(!nums.some((n) => /^(600|17|1981)\b/.test(n.words)), "no cut number, date or year");
  const w = filmThumbWords(said, "Hyatt Regency walkway collapse, Kansas City, 1981");
  assert.deepEqual(w, ["114 DEAD", "A SMALL CHANGE", "THEY CAME TO DANCE"]);
  assert.ok(!w.some((x) => /\b600 PEOPLE|LET'S START/.test(x)));
});

test("no placeholder thumbnail words reach any film, whatever the narration", async () => {
  const { thumbnailBriefs } = await import("../src/packaging.mjs");
  for (const narration of ["", "Short.", "The rig exploded on April 20, 2010. Eleven workers died."]) {
    const b = thumbnailBriefs({ title: "t", topic: "Deepwater Horizon, Gulf of Mexico, 2010", narration });
    assert.equal(b.length, 3);
    assert.ok(!b.some((x) => /THE TEST LIED|IT PASSED|10 HOURS LATER|WHAT FAILED/.test(x.words)), JSON.stringify(b.map((x) => x.words)));
    assert.equal(new Set(b.map((x) => x.words)).size, 3, "three distinct lines");
  }
});
