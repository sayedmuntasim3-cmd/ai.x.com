import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { safetyAdvice } from "../engine/src/film-safety.mjs";
import { checkScript, OPENING, scriptCheckText, SLACK_SECONDS } from "./script-check.mjs";

const DIR = new URL("../docs/voices/v5/", import.meta.url).pathname;
const files = readdirSync(DIR).filter((f) => /^\d+-.*-v5\.txt$/.test(f)).sort();

test("all v5 scripts are read: long films, American spelling, no slack stretch", () => {
  assert.ok(files.length >= 6);
  assert.ok(files.includes("27-hyatt-regency-walkway-v5.txt"));
  for (const f of files) {
    const text = readFileSync(join(DIR, f), "utf8");
    const r = checkScript(text);
    assert.ok(r.minutes >= 29, `${f}: ${r.minutes} min`);
    assert.ok(r.gap.seconds <= SLACK_SECONDS, `${f}: ${r.gap.seconds} s`);
    assert.deepEqual(r.british, [], f);
    // The same count the film's own safety step would give on the same words.
    const film = safetyAdvice([{ sc: "1", start: 0, narration: text }]).findings.filter((x) => x.severity === "warn").length;
    assert.equal(r.safety.warnings.length, film, f);
    assert.match(scriptCheckText(r), /^Length: /);
  }
});

test("Teton and Johnstown carry no safety warning", () => {
  for (const f of files.filter((x) => /teton|johnstown/.test(x))) assert.deepEqual(checkScript(readFileSync(join(DIR, f), "utf8")).safety.warnings, [], f);
});

test("faults are named with their line, and the script is not touched", () => {
  const text = "But the town slept. It was the worst night anyone had seen.\n\nBut the harbour wall held. Nothing else is said here about it.";
  const r = checkScript(text);
  assert.equal(r.safety.warnings[0].line, "It was the worst night anyone had seen.");
  assert.equal(r.safety.score, 8);
  assert.deepEqual(r.british.map((b) => b.word), ["harbour"]);
  assert.deepEqual(r.joins, [{ word: "But", paragraph: 2, line: "But the harbour wall held." }]);
  assert.equal(r.hook.questionAt, null);
  assert.match(scriptCheckText(r), /NO question/);
});

test("a script's fact table gives its sources, and they reach the upload kit's description", async () => {
  const { tableSources } = await import("./fact-pack.mjs");
  const { packagingPack } = await import("../engine/src/voice-crew.mjs");
  const sources = tableSources(readFileSync(join(DIR, "23-teton-dam-v5.facts.md"), "utf8"));
  assert.equal(sources.length, 12);
  assert.ok(sources.every((s) => s.url.startsWith("https://")));
  const scenes = [{ sc: "1", start: 0, end: 60, narration: "The Teton Dam failed in 1976." }];
  const pack = packagingPack({ topic: "Teton Dam", scenes, sources });
  assert.match(pack.kit.description, /usbr\.gov/);
});

test("the v5 scripts open by the rules of 25 Dec: one question inside 20 s, never three in a row, no long lecture", () => {
  for (const f of files) {
    const o = checkScript(readFileSync(join(DIR, f), "utf8")).opening;
    assert.ok(o.questionAt !== null && o.questionAt <= OPENING.questionBy, `${f}: question at ${o.questionAt}`);
    assert.equal(o.questionsInRow, null, f);
    assert.deepEqual(o.dry, [], f);
    assert.ok(o.lecture.seconds <= OPENING.lectureMax, `${f}: ${o.lecture.seconds} s from ${o.lecture.from}`);
    assert.ok(o.personAt !== null && o.personAt <= OPENING.personBy, `${f}: person at ${o.personAt}`);
  }
});

test("an opening that loses viewers is named line by line", () => {
  const text = "In April the plan was signed. The Teton Dam stood three hundred and five feet tall in eastern Idaho. The fill was packed in layers of fine soil from the valley and rock from the site, and the layers were rolled flat by machine before the next layer was added on top. Furthermore, the crest carried a road.\n\nWho saw it? What was hidden? Why did it go?";
  const r = checkScript(text);
  assert.equal(r.opening.personAt, null);
  assert.ok((r.opening.questionAt ?? 0) > 20);
  assert.match(r.opening.dry[0].line, /three hundred and five feet tall/);
  assert.deepEqual(r.opening.cheap.map((c) => c.word), ["furthermore"]);
  assert.ok(r.opening.questionsInRow !== null && r.opening.lecture.seconds > OPENING.lectureMax);
  assert.match(scriptCheckText(r), /NO question by 0:20[\s\S]*TOO LONG[\s\S]*three questions in a row[\s\S]*viewers leave here/);
});
