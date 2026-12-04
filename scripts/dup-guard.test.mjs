import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { exportedFunctions, findDuplicates, judge } from "./dup-guard.mjs";

test("exportedFunctions reads plain, async and generator exports only", () => {
  const src = "export function a() {}\nexport async function b() {}\nexport function* c() {}\nfunction d() {}\nexport const e = () => 1;\n";
  assert.deepEqual([...exportedFunctions(src)].sort(), ["a", "b", "c"]);
});

test("findDuplicates names a function exported from two files", () => {
  const d = findDuplicates({ "x.mjs": "export function toSrt() {}", "y.mjs": "export function toSrt() {}\nexport function only() {}", "z.mjs": "export function main() {}", "w.mjs": "export function main() {}" });
  assert.deepEqual(Object.keys(d), ["toSrt"]);
  assert.deepEqual(d.toSrt, ["x.mjs", "y.mjs"]);
});

test("judge: a new duplicate is fresh, a merged one makes its allowlist entry stale", () => {
  const dups = { a: ["x", "y"], b: ["x", "z"] };
  assert.deepEqual(judge(dups, ["a"]), { fresh: ["b"], stale: [] });
  assert.deepEqual(judge({ a: ["x", "y"] }, ["a", "gone"]), { fresh: [], stale: ["gone"] });
});

test("the repository has no new duplicated function names", () => {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL("./dup-guard.mjs", import.meta.url))], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
});
