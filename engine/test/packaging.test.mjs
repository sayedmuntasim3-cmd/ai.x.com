import assert from "node:assert/strict";
import { test } from "node:test";
import {
  TITLE_MAX, STAKE_WORDS, GAP_WORDS, THUMB_WORDS, TRUTH_CLAIM,
  parseTitleCandidates, scoreTitle, rankTitles, descriptionHook, stamp,
  chaptersFromStory, tagsFor, buildDescription, thumbnailWords, thumbnailBriefs,
  briefReady, contrastRatio,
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