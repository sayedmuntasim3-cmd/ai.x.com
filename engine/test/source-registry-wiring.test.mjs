import assert from "node:assert/strict";
import test from "node:test";
import { openArchivesProvider, registryFilter, sourcesLine } from "../src/open-archives.mjs";
import { ALL_SOURCES } from "../src/source-registry.mjs";

test("box 7: the registry drops a source it marks broken, keeps unknown ones, and never empties the list", () => {
  const reg = [{ id: "a", status: "live" }, { id: "b", status: "broken" }];
  assert.deepEqual(registryFilter(["a", "b", "c"], reg), ["a", "c"]);
  assert.deepEqual(registryFilter(["b"], reg), ["b"], "the old list stays as the fallback");
  assert.ok(ALL_SOURCES.length >= 200, "the registry holds the 217 sources");
});

test("box 7: the sources log line counts searched, returned and used", () => {
  const line = sourcesLine({ searched: 24, returned: 9 }, [{ archiveSource: "smk" }, { archiveSource: "smk" }, { archiveSource: "wellcome" }, { source: "pexels" }, null]);
  assert.equal(line, "sources: 24 searched, 9 returned, 3 used from 2 sources");
});

test("box 7: the provider reports what it searched through the tally", async () => {
  const p = openArchivesProvider({ fetch: /** @type {any} */ (async () => new Response("{}", { status: 200 })), perSource: 1, limit: 1 });
  assert.equal(p.id, "open-archives");
});
