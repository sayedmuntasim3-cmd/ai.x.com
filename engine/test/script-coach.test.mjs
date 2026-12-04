import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { coachMarkedHtml, coachReportMarkdown, coachScript, coachWithBrain, parseCoachReply, COACH_SCORES } from "../src/script-coach.mjs";
import { reportFor, writeAll, VOICES } from "../../local/coach-voices.mjs";

const root = new URL("../../", import.meta.url);
const words = (n) => Array.from({ length: n }, (_, i) => `word${i % 7}`).join(" ");
const sentence = (n) => `${words(n)}.`;

test("the ten recorded drafts each get a report, with all six scores measured", () => {
  for (const v of VOICES) {
    const { report } = reportFor(v);
    assert.equal(report.scores.length, 6, `${v.slug} has six scores`);
    assert.deepEqual(report.scores.map((s) => s.id), COACH_SCORES.map((s) => s.id), `${v.slug}: the score order is stable`);
    for (const s of report.scores) {
      assert.ok(s.value === null || (Number.isInteger(s.value) && s.value >= 0 && s.value <= 10), `${v.slug}: ${s.id} is 0-10 or null`);
      assert.ok(s.measured.en && s.measured.bn, `${v.slug}: ${s.id} says what was measured in both languages`);
    }
    for (const m of report.marks) {
      assert.ok(m.why.en && m.why.bn && m.fix.en && m.fix.bn, `${v.slug}: ${m.rule} names why and one suggestion in both languages`);
      assert.equal(m.quote, readFileSync(new URL(`docs/voices/${v.file}`, root), "utf8").slice(m.start, m.end), `${v.slug}: the mark quotes his own words exactly`);
    }
    // The coach never edits the draft.
    assert.ok(readFileSync(new URL(`docs/voices/${v.file}`, root), "utf8").includes(report.marks[0]?.quote ?? ""), `${v.slug}: his words are in the draft unchanged`);
  }
});

test("the saved reports and INDEX.md match a fresh run (no drifting claim in the docs)", () => {
  const { drift } = writeAll(true);
  assert.deepEqual(drift, [], `out of date: ${drift.join(", ")}; run node local/coach-voices.mjs`);
});

test("a sentence over 38 words gets one mark with its exact words, and the draft is never rewritten", () => {
  const text = `The first sentence is short. ${sentence(45)} The last sentence is short too.`;
  const r = coachScript({ text });
  const m = r.marks.find((x) => x.rule === "long-sentence");
  assert.ok(m, "the 45-word sentence is marked");
  assert.equal(m.quote, text.slice(m.start, m.end));
  assert.equal(m.quote.split(/\s+/).length, 45, "the mark is the whole sentence, its words unchanged");
  assert.ok(m.fix.en.length > 0 && m.fix.bn.length > 0);
  assert.equal(r.measurements.longSentences, 1);
});

test("an acronym that is never written out is marked; one written out before it is not", () => {
  const bare = coachScript({ text: "The NTSB report found the crack. It had grown for years." });
  assert.ok(bare.marks.some((m) => m.rule === "acronym" && m.quote === "NTSB"), "NTSB is marked");
  const explained = coachScript({ text: "The National Transportation Safety Board (NTSB) found the crack. It had grown for years." });
  assert.ok(!explained.marks.some((m) => m.rule === "acronym"), "an explained acronym is not marked");
});

test("an unsourced blame is marked, a sourced one is not; an absolute claim is marked", () => {
  const blame = coachScript({ text: "The company was guilty of gross negligence. The work continued anyway." });
  assert.ok(blame.marks.some((m) => m.rule === "blame"), "the company blamed with no source is marked");
  const sourced = coachScript({ text: "The company was found guilty of gross negligence by the Missouri board. The work continued anyway." });
  assert.ok(!sourced.marks.some((m) => m.rule === "blame"), "a sourced blame is not marked");
  const absolute = coachScript({ text: "The walkway was never checked. It fell in seconds." });
  assert.ok(absolute.marks.some((m) => m.rule === "absolute" && /never/i.test(m.quote)), "never is an absolute claim");
});

test("a hook that never names the disaster in the first 30 s is marked; the topic in the first sentence is not", () => {
  const late = coachScript({ text: `${sentence(90)} The Teton Dam broke in the spring. The valley below was not ready.`, topic: "Teton Dam failure" });
  assert.ok(late.marks.some((m) => m.rule === "hook-disaster"), "the disaster lands after 30 s, so the hook is marked");
  const early = coachScript({ text: "The Teton Dam broke on a June morning. The valley below was not ready.", topic: "Teton Dam failure" });
  assert.ok(!early.marks.some((m) => m.rule === "hook-disaster"), "the first sentence names the dam");
  assert.equal(early.measurements.namedAt, 0);
});

test("a gap over 90 s is marked at the sentence where the loop was needed, and the ending's tail is not a gap", () => {
  const text = `But why did it fail? ${sentence(120)} ${sentence(300)} What did the report find? The end.`;
  const r = coachScript({ text });
  const m = r.marks.find((x) => x.rule === "loop-gap");
  assert.ok(m, "the 300-word stretch without a loop is marked");
  assert.ok(m.time <= r.seconds, "the mark is inside the film");
  assert.equal(m.quote, text.slice(m.start, m.end));
  assert.ok(r.measurements.maxLoopGapSeconds >= 90, "the longest gap is measured");
});

test("a re-hook near the middle is found, and an empty middle is marked", () => {
  const middle = coachScript({ text: `But why did it fail? ${sentence(120)} What does the report say? ${sentence(120)} What changed? The end.` });
  assert.equal(middle.measurements.rehook.found, true);
  assert.ok(!middle.marks.some((m) => m.rule === "rehook"));
  const empty = coachScript({ text: `But why did it fail? ${sentence(400)} What changed? The end.` });
  assert.ok(empty.marks.some((m) => m.rule === "rehook"), "no new question near the middle is marked");
});

test("a number is sourced by its own shot script; without it, the number is marked", () => {
  const text = "The collapse cost two point five billion dollars. The bridge was gone.";
  const bare = coachScript({ text });
  assert.ok(bare.marks.some((m) => m.rule === "number-source" && /two point five billion/.test(m.quote)), "an unsourced number is marked");
  const script = { topic: "Bridge collapse", sources: ["NTSB report"], beats: [{ text: "It cost two point five billion dollars." }] };
  const sourced = coachScript({ text, shotScript: script });
  assert.ok(!sourced.marks.some((m) => m.rule === "number-source"), "the shot script carries the number");
});

test("a year that the shot script does not carry is marked; a year it carries is not", () => {
  const text = "The dam broke in nineteen seventy-six. The valley was flooded.";
  const script = { topic: "Dam failure", sources: ["Report"], beats: [{ text: "The dam broke in nineteen seventy-six." }] };
  const ok = coachScript({ text, shotScript: script });
  assert.ok(!ok.marks.some((m) => m.rule === "date-check"), "the year is in the shot script");
  const wrong = { topic: "Dam failure", sources: ["Report"], beats: [{ text: "The dam broke in nineteen sixty-three." }] };
  const bad = coachScript({ text, shotScript: wrong });
  assert.ok(bad.marks.some((m) => m.rule === "date-check" && m.quote === "nineteen seventy-six"), "the year is not in the shot script");
});

test("a chapter off the ledger's length is marked; a draft with no chapter marks says so, never zero chapters", () => {
  const r = coachScript({
    text: "Chapter one. " + sentence(140) + " Chapter two. " + sentence(140),
    chapters: [sentence(140), sentence(140)],
  });
  assert.equal(r.measurements.chapters.length, 2);
  assert.ok(r.marks.some((m) => m.rule === "chapter"), "two 58 s chapters are marked against the 121 s target");
  const bare = coachScript({ text: sentence(60) + " " + sentence(60) });
  assert.equal(bare.measurements.chapters.length, 0);
  assert.ok(bare.unmeasured.some((u) => u.id === "chapters"), "the missing chapter marks are named as unmeasured");
});

test("what cannot be measured is null and named, never passed", () => {
  const r = coachScript({ text: "The valley was quiet that spring. Then the water came." });
  const facts = r.scores.find((s) => s.id === "facts");
  assert.equal(facts.value, null, "no number, so no facts score");
  assert.match(facts.measured.en, /No number/);
  assert.ok(r.unmeasured.some((u) => u.id === "hook.name"), "no topic, so the name is unmeasured");
});

test("the brain's marks must quote his own words; an invented quote is dropped, the code's marks stay", async () => {
  const text = "The bridge was never checked. It fell in seconds. Nobody was ready.";
  const base = coachScript({ text });
  const brain = { call: async () => ({ text: JSON.stringify([{ quote: "The bridge was never checked.", rule: "hook", why: "weak hook", fix: "Name the bridge first." }, { quote: "A sentence that is not in the draft.", rule: "hook", why: "invented", fix: "Nothing." }]) }) };
  const withBrain = await coachWithBrain({ text, brain });
  assert.equal(withBrain.brainUsed, true);
  assert.equal(withBrain.dropped, 1);
  assert.ok(withBrain.marks.some((m) => m.rule === "brain" && m.quote === "The bridge was never checked."), "the real quote becomes advice");
  for (const m of base.marks) assert.ok(withBrain.marks.some((x) => x.quote === m.quote && x.rule === m.rule), "the code's marks survive the brain pass");
});

test("a brain that fails changes nothing", async () => {
  const text = "The bridge was never checked. It fell in seconds.";
  const base = coachScript({ text });
  const brain = { call: async () => { throw new Error("no free brain today"); } };
  const r = await coachWithBrain({ text, brain });
  assert.equal(r.brainUsed, false);
  assert.equal(r.stopped, "no free brain today");
  assert.deepEqual(r.marks, base.marks);
});

test("parseCoachReply keeps only rows that quote the draft", () => {
  const text = "The bridge was never checked.";
  const got = parseCoachReply(JSON.stringify([{ quote: "The bridge was never checked.", rule: "safety", why: "absolute", fix: "Say when." }, { quote: "Not here.", rule: "x", why: "x", fix: "x" }, { quote: "", rule: "x", why: "x", fix: "x" }]), text);
  assert.equal(got.marks.length, 1);
  assert.equal(got.dropped, 2);
  assert.deepEqual(parseCoachReply("no json at all", text), { marks: [], dropped: 0 });
});

test("the measured text is deterministic and the marked page shows his words unchanged", () => {
  const text = "The NTSB found the crack. The company was guilty of gross negligence. The bridge was never checked.";
  const a = coachScript({ text, topic: "Bridge collapse" });
  const b = coachScript({ text, topic: "Bridge collapse" });
  assert.deepEqual(a, b);
  const html = coachMarkedHtml(text, a.marks);
  assert.ok(html.includes("The NTSB found the crack."), "his words are shown");
  assert.ok(html.includes("<mark"), "a mark is wrapped, not rewritten");
  assert.ok(!html.includes("The NTSB found</mark>"), "a mark never splits his words");
  const md = coachReportMarkdown(a, { title: "Bridge collapse" });
  assert.match(md, /Score card/);
  assert.match(md, /never/);
});
