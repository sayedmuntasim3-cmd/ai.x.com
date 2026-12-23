import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

// 23 Dec 2026: 43 test files were in no list, so CI never ran them; one had been failing unseen since the credits changed.
test("every test file is in the list CI runs", () => {
  const root = new URL("../", import.meta.url);
  const listed = new Set(JSON.parse(readFileSync(new URL("package.json", root), "utf8")).scripts.test.split(/\s+/));
  const missing = ["render", "local", "scripts", "worker"].flatMap((dir) => readdirSync(new URL(`${dir}/`, root), { recursive: true })
    .map((f) => `${dir}/${String(f).replace(/\\/g, "/")}`))
    .filter((f) => f.endsWith(".test.mjs") && !f.includes("node_modules") && !listed.has(f));
  assert.deepEqual(missing, [], "add them to the test script in package.json");
});
