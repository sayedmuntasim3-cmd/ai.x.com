// A module a film never ran must not pass as built (task A2). These tests read V8 coverage the way a
// film's artifact does: one entry per script, a function whose range executed means the module ran.

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";

import { readCoverage, summarize, toMarkdown } from "./coverage-report.mjs";

const coverage = (/** @type {string} */ file, /** @type {number} */ count) => ({
  url: pathToFileURL(file).href,
  functions: [{ functionName: "", ranges: [{ startOffset: 0, endOffset: 120, count }] }],
});

test("a module whose body executed is ran, an imported-only module is not", () => {
  const root = mkdtempSync(join(tmpdir(), "cov-"));
  for (const dir of ["render", "engine/src", "worker", "local"]) mkdirSync(join(root, dir), { recursive: true });
  const rows = summarize(
    [coverage(join(root, "render/render-film.mjs"), 1), coverage(join(root, "engine/src/voice-crew.mjs"), 0), coverage(join(root, "render/render-film.test.mjs"), 4)],
    { root },
  );
  assert.deepEqual(rows, [
    { file: "engine/src/voice-crew.mjs", ran: false },
    { file: "render/render-film.mjs", ran: true },
  ]);
});

test("a folder outside the tracked modules and a package URL are ignored", () => {
  const root = mkdtempSync(join(tmpdir(), "cov-"));
  mkdirSync(join(root, "src"), { recursive: true });
  mkdirSync(join(root, "render"), { recursive: true });
  const rows = summarize(
    [{ url: "node:internal/main", functions: [] }, coverage(join(root, "src/app.tsx"), 5), coverage(join(root, "render/critic.mjs"), 2)],
    { root },
  );
  assert.deepEqual(rows.map((r) => r.file), ["render/critic.mjs"]);
});

test("the same module in two processes is ran when either ran it", () => {
  const root = mkdtempSync(join(tmpdir(), "cov-"));
  mkdirSync(join(root, "worker"), { recursive: true });
  const rows = summarize([coverage(join(root, "worker/index.mjs"), 0), coverage(join(root, "worker/index.mjs"), 3)], { root });
  assert.deepEqual(rows, [{ file: "worker/index.mjs", ran: true }]);
});

test("readCoverage reads every process file and skips one cut off mid-write", () => {
  const dir = mkdtempSync(join(tmpdir(), "cov-read-"));
  writeFileSync(join(dir, "1234.5678.json"), JSON.stringify([coverage("/repo/render/a.mjs", 1)]));
  writeFileSync(join(dir, "9999.1.json"), '[{"url": "file:///repo/render/b');
  assert.equal(readCoverage(dir).length, 1);
});

test("the markdown table says yes and no, and counts them", () => {
  const md = toMarkdown([{ file: "render/a.mjs", ran: true }, { file: "render/b.mjs", ran: false }]);
  assert.match(md, /Modules seen: 2\. Ran: 1\. Imported but never ran: 1\./);
  assert.match(md, /\| `render\/a\.mjs` \| yes \|/);
  assert.match(md, /\| `render\/b\.mjs` \| no \|/);
});

test("a real NODE_V8_COVERAGE file is `{ result: [...] }`, and its modules are read", async () => {
  // The shape Node really writes. Reading only a bare array made the first film's report say "Modules seen: 0".
  const { execFileSync } = await import("node:child_process");
  const dir = mkdtempSync(join(tmpdir(), "cov-real-"));
  const module = join(dir, "render");
  mkdirSync(module, { recursive: true });
  writeFileSync(join(module, "ran.mjs"), "export const x = 1 + 1;\n");
  writeFileSync(join(dir, "package.json"), JSON.stringify({ type: "module" }));
  execFileSync(process.execPath, ["-e", "import('./render/ran.mjs').then(() => {})"], {
    cwd: dir,
    env: { ...process.env, NODE_V8_COVERAGE: dir },
    stdio: "ignore",
  });
  const rows = summarize(readCoverage(dir), { root: dir });
  const ran = rows.find((r) => r.file === "render/ran.mjs");
  assert.ok(ran, `render/ran.mjs should be in ${JSON.stringify(rows)}`);
  assert.equal(ran.ran, true);
});
