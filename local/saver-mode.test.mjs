import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { saverMode } from "./saver-mode.mjs";

const LOG = "- match: 120 of 300 shots show their words (40%)\n- eyes: 280 checked locally, 12 rejected (flags 0, filler 2, people 1, text 3, unread 4) (600 s)\n";

test("a film whose every stage got its model is at full strength", () => {
  assert.deepEqual(saverMode({ coverage: { ranOnCode: [], own: { asked: 340 } }, picturesLog: LOG, shotCheck: { unread: 0 } }), { saver: false, reasons: [], inCode: [], ownEyes: false, ownBrainQuestions: 340 });
});

test("a silent stage, unread pictures and an unread final check are each named; a missing record is not full strength", () => {
  const s = saverMode({ coverage: { ranOnCode: ["V3", "V6"] }, picturesLog: LOG.replace("unread 4", "unread 150"), shotCheck: { unread: 17 } });
  assert.equal(s.saver, true);
  assert.equal(s.reasons.length, 3);
  assert.match(s.reasons.join(), /director.*150 pictures unread.*17 shots/);
  assert.deepEqual(s.inCode, ["plan audit"], "a review done in code is listed, it is not saver mode");
  assert.equal(saverMode({ coverage: { ranOnCode: ["V4", "V7"], ranOnOwn: [{ stage: "V4" }] }, picturesLog: LOG, shotCheck: { unread: 0 } }).saver, false);
  assert.match(saverMode({}).reasons.join(), /no record of the planning record, the picture log, the final check/);
});

test("the flag is written beside the film and into its scorecard, and it never fails the film", () => {
  const dir = mkdtempSync(join(tmpdir(), "saver-"));
  mkdirSync(join(dir, "run"));
  writeFileSync(join(dir, "run", "brain-coverage.json"), JSON.stringify({ ranOnCode: ["V5"] }));
  writeFileSync(join(dir, "run", "pictures.log"), LOG);
  writeFileSync(join(dir, "shot-check.json"), JSON.stringify({ unread: 0 }));
  writeFileSync(join(dir, "film.scorecard.json"), JSON.stringify({ average: 7.7 }));
  writeFileSync(join(dir, "film.scorecard.md"), "# Scorecard\n");
  const script = new URL("./saver-mode.mjs", import.meta.url).pathname;
  const said = execFileSync("node", [script, "--film", join(dir, "film"), "--run", join(dir, "run"), "--out", dir], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  assert.match(said, /Saver mode.*Edit Director/);
  const card = JSON.parse(readFileSync(join(dir, "film.scorecard.json"), "utf8"));
  assert.equal(card.average, 7.7);
  assert.equal(card.saverMode.saver, true);
  assert.match(readFileSync(join(dir, "film.scorecard.md"), "utf8"), /Saver mode/);
  assert.equal(JSON.parse(readFileSync(join(dir, "film.saver.json"), "utf8")).saver, true);
  execFileSync("node", [script, "--film", "/nonexistent/film", "--run", "/nonexistent"], { stdio: "ignore" });
});

test("a self-test leaves runners for the owner's film, and takes no outside key", () => {
  const yml = (/** @type {string} */ f) => readFileSync(new URL(`../.github/workflows/${f}`, import.meta.url), "utf8");
  const film = yml("voice-film.yml");
  assert.match(film, /max_parallel: \$\{\{ fromJSON\(inputs\.selftest != '' && '5' \|\| '16'\) \}\}/);
  assert.match(yml("render-chunked.yml"), /max-parallel: \$\{\{ inputs\.max_parallel \}\}/);
  assert.doesNotMatch(film, /: \$\{\{ secrets\.(GROQ|GEMINI|OPENROUTER|MISTRAL)_API_KEY \}\}/);
});
