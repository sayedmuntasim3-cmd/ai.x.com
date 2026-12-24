import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// A pass the film never hands its input does nothing, silently: #686's "Bank by line" ran in no film that way, #673 likewise.
// Every option guardTimeline reads must be passed where the film calls it.
const source = readFileSync(new URL("./render-film.mjs", import.meta.url), "utf8");
const from = source.indexOf("export async function guardTimeline(");
const read = new Set([...source.slice(from, source.indexOf("\n}\n", from)).matchAll(/\bo\.([A-Za-z]+)/g)].map((m) => m[1]));
const call = source.slice(source.indexOf("await guardTimeline(t, {")).split("\n")[0];

/** Known and reported, not yet passed. Take a name out when it is wired; never add one to make this pass. */
const NOT_YET = new Set(["bankLines", "bankAi"]);
/** Has its own default inside the pass. */
const DEFAULTED = new Set(["ffprobe"]);

test("guardTimeline gets every input it reads", () => {
  assert.ok(read.size > 5 && call.includes("clipDir"), "the function or its call moved: repair this test");
  const missing = [...read].filter((name) => !new RegExp(`\\b${name}\\b`).test(call) && !DEFAULTED.has(name) && !NOT_YET.has(name));
  assert.deepEqual(missing, []);
});
