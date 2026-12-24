import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bankLinesRun } from "./bank-lines.mjs";

const run = async (/** @type {any} */ bank, /** @type {any} */ shots) => {
  const dir = await mkdtemp(join(tmpdir(), "bank-lines-test-"));
  await writeFile(join(dir, "topic-bank.json"), JSON.stringify(bank));
  await writeFile(join(dir, "media-C1.json"), JSON.stringify({ shots }));
  return dir;
};

test("every shot with words is asked, one with a picture too (a repeat needs one), and never with an AI picture", async () => {
  const dir = await run([{ url: "town.jpg", title: "Town" }, { url: "crane.jpg", title: "Crane" }, { url: "ai.jpg", aiGenerated: true }],
    [{ id: 1, start: 0, end: 4, sentence: "has one", pick: { url: "x" } }, { id: 2, start: 4, end: 8, sentence: "a town" }, { id: 3, start: 8, end: 12, heard: "cranes" }, { id: 4, start: 12, end: 16, sentence: "" }]);
  /** @type {any} */ let asked;
  const out = await bankLinesRun({ run: dir, rank: async (req) => { asked = req; return { textVectors: [[0, 0], [1, 0], [0, 1], [1, 0], [0, 1]], vectors: { 0: [1, 0], 1: [0, 1] } }; } });
  assert.deepEqual(asked.texts, ["has one", "a town", "cranes", "Town. ", "Crane. "]);
  assert.deepEqual(out?.filter((l) => l.id !== "1").map((l) => [l.id, l.options[0].url]), [["2", "town.jpg"], ["3", "crane.jpg"]]);
  assert.deepEqual(JSON.parse(await readFile(join(dir, "topic-bank-lines.json"), "utf8")), out);
});

test("no bank is no error; a bank that cannot be opened is", async () => {
  assert.equal(await bankLinesRun({ run: await run([], [{ id: 1, start: 0, end: 4, sentence: "a" }]), rank: async () => assert.fail() }), null);
  await assert.rejects(bankLinesRun({ run: await run([{ url: "a.jpg" }], [{ id: 1, start: 0, end: 4, sentence: "a" }]), rank: async () => ({ textVectors: [[1], [1]], vectors: {} }) }), /none of the 1 bank/);
});

test("the film workflow runs it after the pictures are chosen (run 51534959760 had the code and never called it)", async () => {
  const yml = await readFile(new URL("../.github/workflows/voice-film.yml", import.meta.url), "utf8");
  const pick = yml.indexOf("node render/asset-rank/rerank.mjs --run run"), fit = yml.indexOf("node local/bank-lines.mjs --run run");
  assert.ok(pick > 0 && fit > pick && fit < yml.indexOf("cp voice-film.log run/pictures.log"));
});
