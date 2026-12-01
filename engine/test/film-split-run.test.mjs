import assert from "node:assert/strict";
import { test } from "node:test";
import { runFilm } from "../src/film-run.mjs";
import { checkChapter, parseSceneLines, toSeconds } from "../src/scene-lines.mjs";
import { LIMIT, limitedBrain, memoryStore, splitFilmRun } from "./fixtures/split-brain.mjs";

test("a brain too small for the research pages writes them up in parts: every call under the limit, one research file with no duplicate fact", async () => {
  // Groq's free tier carries at most 7,200 prompt tokens, and a real run on 28 Nov 2026 stopped at the
  // research stage because the desk's whole page corpus went in one request. Here the desk opens long
  // pages, so the material is over the limit without changing any stage's behaviour.
  const base = splitFilmRun();
  const model = limitedBrain(LIMIT);
  const store = memoryStore();
  const longPage = "the bridge opened in 1940 and fell the same year when the deck twisted in a 42 mph wind. ".repeat(280);
  const desk = {
    id: "wikipedia",
    search: async (/** @type {string} */ q) => [{ title: q, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(q).replace(/ /g, "_"))}` }],
    read: async (/** @type {{ title: string }} */ hit) => ({ title: hit.title, text: `${hit.title}: ${longPage}`, references: [] }),
  };
  const state = await runFilm({ ...base, model, store, research: { providers: [desk], fetch: /** @type {any} */ (async () => new Response("", { status: 404 })) } });

  assert.ok(state.status.startsWith("done"), JSON.stringify(state.gaps));
  assert.ok(model.sent.every((s) => s.tokens <= LIMIT), JSON.stringify(model.sent.filter((s) => s.tokens > LIMIT)));
  const research = model.sent.filter((s) => s.stage.startsWith("research") && s.stage !== "research-plan");
  assert.ok(research.length > 1, `the pages were written up in parts: ${JSON.stringify(model.sent.map((s) => s.stage))}`);
  assert.ok(state.gaps.some((gap) => /^research: the pages \(\d+ characters\) were written up in \d+ parts/.test(String(gap))), "the split is written to the run's gaps, never silent");
  const facts = JSON.parse(String(store.m.get("research.json"))).facts;
  assert.ok(facts.length >= 8, `${facts.length} facts kept from the parts`);
  assert.equal(new Set(facts.map((f) => f.id)).size, facts.length, "ids are renumbered once, so no two facts share one");
  assert.equal(new Set(facts.map((f) => f.claim)).size, facts.length, "a claim is kept once even though every part repeated it");
});

test("a 12-minute film finishes on a brain that limits one prompt: every call under the limit, the merged chapters pass code", async () => {
  const args = splitFilmRun();
  const { model, store } = args;
  const state = await runFilm(args);

  assert.ok(state.status.startsWith("done"), JSON.stringify(state.gaps));
  // The only gaps are craft notes about the scripted lines, not broken stages.
  for (const gap of state.gaps) assert.match(String(gap), /^(hook \(hook-vague\)|C[12] edit: \d+ shots? hold)/, String(gap));
  assert.equal(JSON.parse(String(store.m.get("film-check.json"))).ok, true, "the whole film passes its code checks");

  // Every prompt fit the brain's limit (the fixture brain refuses one that does not).
  assert.ok(model.sent.every((s) => s.tokens <= LIMIT));
  assert.ok(model.sent.length > 8, "the stages really were split into parts");
  const stages = new Set(model.sent.map((s) => s.stage.split(":")[0]));
  for (const stage of ["s01", "s2", "s3", "s4", "s5", "qa", "edit", "s6", "s7"]) assert.ok(stages.has(stage), `${stage} ran`);
  assert.ok(model.sent.some((s) => s.stage.startsWith("s5:C1:")) && model.sent.some((s) => s.stage.startsWith("s5:C2:")), "each chapter was written in scene groups");
  assert.ok(model.sent.some((s) => s.stage === "s4:3"), "the bibles were written in groups");
  assert.ok(model.sent.filter((s) => s.stage.split(":")[0] === "s2").length > 1, "the ledger was written in fact groups");

  // The merged parts are the stage's own output, in its format, and pass the stage's own checks.
  const chapters = JSON.parse(String(store.m.get("s3-chapters.json")));
  assert.equal(chapters.length, 2);
  for (const c of chapters) {
    const markdown = String(store.m.get(`s5-${c.id}.md`));
    const spec = { startSeconds: toSeconds(c.start), endSeconds: toSeconds(c.end), firstScene: Number(c.firstScene.slice(2)), lastScene: Number(c.lastScene.slice(2)), versionId: "en-US" };
    const check = checkChapter(markdown, spec);
    assert.deepEqual(check.errors, [], `${c.id}: ${check.errors.map((e) => `${e.code} ${e.detail}`).join(" | ")}`);
    assert.equal(parseSceneLines(markdown).length, 36, `${c.id} has every scene, each written once`);
  }
  assert.match(String(store.m.get("s4.md")), /## Narrator[\s\S]*## Master look[\s\S]*## Sound bible[\s\S]*## WRITER PACK/, "the bibles merge in order");
  assert.match(String(store.m.get("s2.md")), /C01 \| The span twisted/);
  assert.match(String(store.m.get("s7.md")), /\*\*Final title: /);
});
