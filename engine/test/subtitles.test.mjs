import assert from "node:assert/strict";
import { test } from "node:test";
import { SUB, WEAK_END, deliveryCaptions, captionLines, respellFromScript, scriptNames, srtCues, srtText, srtTime, subtitlesFor } from "../src/subtitles.mjs";

/** Words at 2.4 words a second, the way a documentary reads. */
function wordsOf(text, start = 0) {
  const list = String(text).split(/\s+/).filter(Boolean);
  return list.map((w, k) => ({ text: w, start: start + k / 2.4, end: start + (k + 1) / 2.4 }));
}

test("srtTime: HH:MM:SS,mmm as .srt writes it", () => {
  assert.equal(srtTime(0), "00:00:00,000");
  assert.equal(srtTime(61.5), "00:01:01,500");
  assert.equal(srtTime(3661.25), "01:01:01,250");
});

test("captionLines: at most two lines of 42 characters, and no line ends on a weak word", () => {
  const lines = captionLines(wordsOf("the engineers poured the first concrete of the bridge into the soft ground"));
  assert.ok(lines.length <= SUB.maxLines);
  assert.ok(lines.every((l) => l.length <= SUB.maxChars), lines.join(" | "));
  for (const l of lines.slice(0, -1)) assert.ok(!WEAK_END.test(l.split(" ").slice(-1)[0]), `ends on a weak word: ${l}`);
});

test("srtCues: cues inside 0.8-7 s, never overlapping, the text within two lines of 42 characters", () => {
  const words = wordsOf("In 1963 the engineers poured the first concrete into soft ground and the city had already run out of time");
  const r = srtCues(words);
  assert.ok(r.cues.length > 1, "a long line is split into more than one cue");
  for (const c of r.cues) {
    assert.ok(c.end - c.start >= SUB.minSeconds - 0.01 && c.end - c.start <= SUB.maxSeconds + 0.01, `cue ${c.start}-${c.end}`);
    assert.ok(c.lines.length <= SUB.maxLines && c.lines.every((l) => l.length <= SUB.maxChars));
  }
  for (let k = 1; k < r.cues.length; k += 1) assert.ok(r.cues[k].start >= r.cues[k - 1].end - 1e-9 || r.cues[k - 1].end <= r.cues[k].start + 1e-9);
  assert.equal(r.checks.every((c) => c.ok), true, r.checks.filter((c) => !c.ok).map((c) => `${c.code}: ${c.detail}`).join("; "));
});

test("respellFromScript: a misheard name takes the script's spelling", () => {
  const script = "Ramesh Babu walked the site every morning.";
  const names = scriptNames(script);
  assert.ok(names.size >= 2, [...names.keys()].join(","));
  const fixed = respellFromScript(wordsOf("Then Ramish Babu walked the site"), script);
  assert.ok(fixed.fixed.some((f) => f.startsWith("Ramish -> Ramesh")), fixed.fixed.join("; "));
  assert.equal(fixed.words.some((w) => w.text === "Ramesh"), true);
});

test("srtText: numbered cues from 1, each its times and its text", () => {
  const srt = srtText([{ start: 0, end: 1.2, lines: ["In 1963 the"] }, { start: 1.3, end: 2.6, lines: ["engineers poured"] }]);
  assert.match(srt, /^1\n00:00:00,000 --> 00:00:01,200\nIn 1963 the\n\n2\n/);
  assert.match(srt, /\nengineers poured\n$/);
});

test("subtitlesFor: the whole .srt and its checks, for the upload", () => {
  const r = subtitlesFor(wordsOf("The contractor walked the site every morning in 1963 and poured the first concrete on soft ground"), { script: "The contractor walked the site every morning." });
  assert.ok(r.cues.length >= 1);
  assert.match(r.srt, /-->/);
  assert.equal(r.ok, true, r.checks.filter((c) => !c.ok).map((c) => `${c.code}: ${c.detail}`).join("; "));
  assert.equal(subtitlesFor([{ text: "a", start: 0, end: 1 }]).cues.length, 1);
});

test("srtCues: no word is dropped, and a full line never ends on a weak word (Teton v2: 39 words lost, 63 weak ends)", () => {
  const text = "promise. The Teton River flows out of the mountains near the border of Wyoming, and the dam that was built across it in the canyon was meant to hold back the spring floods of the valley below it for a hundred years. The soil chosen for the core and the key trenches was a fine, wind-blown silt.";
  let t = 0;
  const words = text.split(" ").map((w) => { const s = t; t += 0.2 + w.length * 0.04; return { text: w, start: s, end: t - 0.02 }; });
  const cues = srtCues(words).cues;
  assert.equal(cues.reduce((n, c) => n + c.text.split(/\s+/).filter(Boolean).length, 0), words.length);
  for (const c of cues) for (const l of c.lines.slice(0, -1)) assert.ok(!WEAK_END.test(l.split(" ").at(-1) ?? ""), l);
  for (const c of cues) assert.ok(c.lines.length <= SUB.maxLines && c.lines.every((l) => l.length <= SUB.maxChars), c.text);
});

test("delivery respects word times, sentence pauses, names and units without editing the timeline", () => {
  const words = wordsOf("The rig never let go. The pressure reached 900 psi near the Deepwater Horizon well.");
  for (const word of words.slice(5)) { word.start += 0.6; word.end += 0.6; }
  const input = [{ start: 0, end: words.at(-1)?.end ?? 0, words, text: words.map(w => w.text).join(" ") }];
  const snapshot = structuredClone(input);
  const cues = deliveryCaptions(input);
  assert.deepEqual(input, snapshot);
  assert.deepEqual(cues.flatMap(c => c.words ?? []), words);
  assert.equal(cues[0].text, "The rig never let go.");
  assert.ok(cues.some(c => c.text.includes("900 psi")));
  assert.ok(cues.some(c => c.text.includes("Deepwater Horizon")));
  assert.equal(cues.at(-1)?.end, input[0].end);
  for (const [i, cue] of cues.entries()) {
    assert.ok(cue.text.length <= SUB.maxChars);
    assert.equal(cue.start, cue.words?.[0].start);
    if (i) assert.equal(cues[i - 1].end, cue.start);
    assert.ok(!WEAK_END.test(cue.text.split(" ").at(-1) ?? ""));
  }
});

test("delivery never rewrites edited text, fills pauses or clips an unbreakable token", () => {
  const input = [
    { text: "12:30", start: 0, end: 1, words: wordsOf("12 30") },
    { text: "Wait.", start: 2, end: 3, words: wordsOf("Wait.", 2) },
    { text: "X".repeat(50), start: 4, end: 5, words: wordsOf("X".repeat(50), 4) },
    { text: "A manual caption.", start: 6, end: 7 },
  ];
  assert.deepEqual(deliveryCaptions(input), input);
});
