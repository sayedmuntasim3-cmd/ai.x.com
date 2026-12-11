import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { directorCases, mustFacts, scoreDirector } from "../src/role-eval.mjs";
import { DIRECTOR_SYSTEM, DIRECTOR_SYSTEM_V2, directorSystem } from "../src/shot-plan.mjs";

const film = JSON.parse(readFileSync(new URL("../data/role-eval/hyatt-scenes.json", import.meta.url), "utf8"));
const golden = JSON.parse(readFileSync(new URL("../data/role-eval/director-golden.json", import.meta.url), "utf8"));
const cases = directorCases(film);

test("director cases tile the film and carry the numbers the voice says", () => {
  assert.equal(cases.flatMap((c) => c.scenes).length, film.scenes.length);
  assert.ok(cases.length >= 10);
  assert.deepEqual(mustFacts("about 1,600 people, 60% of it, July 17, 1981"), ["1600", "60", "17", "1981"]);
});

test("recorded v2 answers score high, junk scores low (the scorer tells them apart)", () => {
  const scores = cases.map((c) => scoreDirector(c, golden[c.id]).score);
  assert.ok(scores.length === cases.length);
  assert.ok(scores.reduce((a, b) => a + b, 0) / scores.length >= 95, scores.join(","));
  const junk = scoreDirector(cases[0], "Here is my plan: show a film strip with abstract particles.");
  assert.ok(junk.score < 20, String(junk.score));
  const missingNumbers = scoreDirector(cases[0], golden[cases[0].id].replace(/\b114\b|1,600|1981/g, "x"));
  assert.ok(missingNumbers.parts.reveal.got < 25);
});

test("v2 is the default director text, v1 is kept and can be chosen", () => {
  assert.equal(directorSystem(""), DIRECTOR_SYSTEM_V2);
  assert.equal(directorSystem("v1"), DIRECTOR_SYSTEM);
  assert.ok(DIRECTOR_SYSTEM_V2.includes("WORKED EXAMPLE") && DIRECTOR_SYSTEM.length > 100);
});
