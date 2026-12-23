import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { safetyAdvice } from "../engine/src/film-safety.mjs";
import { checkScript, scriptCheckText, SLACK_SECONDS } from "./script-check.mjs";

const DIR = new URL("../docs/voices/v5/", import.meta.url).pathname;
const files = readdirSync(DIR).filter((f) => /^\d+-.*-v5\.txt$/.test(f)).sort();

test("the five v5 scripts are read: long films, American spelling, no slack stretch", () => {
  assert.equal(files.length, 5);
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
