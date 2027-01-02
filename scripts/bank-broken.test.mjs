import test from "node:test";
import assert from "node:assert/strict";
import { brokenSources } from "./build-bank.mjs";
import { cleanDvidsKey } from "../engine/src/open-archives-lib.mjs";

test("a source that gave nothing and said why is broken; a quiet empty one is not", () => {
  const counts = { dvids: 0, smithsonian: 0, "nasa-svs": 0, commons: 900 };
  const errors = ['dvids "Deepwater Horizon": 403 {"errors":["bad"]}', 'nasa svs "x": Unexpected token', "commons \"x\": 429"];
  assert.deepEqual(brokenSources(counts, errors), ["dvids", "nasa-svs"]);
});

test("the DVIDS key is read whatever the secret wraps it in", () => {
  for (const raw of ["key-abc123", " key-abc123\n", '"key-abc123"', "api_key=key-abc123", "abc123", "DVIDS_API_KEY='abc123'"]) assert.equal(cleanDvidsKey(raw), "key-abc123", raw);
  assert.equal(cleanDvidsKey(""), "");
});
