import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { savePlanDownloads, usePlanDownloads } from "./plan-clips.mjs";
import { clipFileName } from "./render-film.mjs";

test("the plan hands its downloads to the parts, and only what the film uses", () => {
  const dir = mkdtempSync(join(tmpdir(), "plan-"));
  const cache = join(dir, "cache");
  mkdirSync(cache);
  const a = "https://archive.org/download/x/a.mp4", b = "https://example.org/b.JPG?x=1", unused = "https://example.org/c.png";
  for (const u of [a, b, unused]) writeFileSync(join(cache, clipFileName(u)), u);
  const plan = { video: [{ url: a }, { url: a }, { type: "card", backdrop: b }, { url: "run/own/p.jpg" }, { url: "https://example.org/never.jpg" }] };
  const out = join(dir, "plan", "clips");
  assert.equal(savePlanDownloads(plan, cache, out, clipFileName).files, 2);
  assert.deepEqual(readdirSync(out).sort(), [clipFileName(a), clipFileName(b)].sort());
  const other = join(dir, "other");
  assert.equal(usePlanDownloads(out, other), 2);
  assert.equal(readFileSync(join(other, clipFileName(a)), "utf8"), a);
  assert.equal(usePlanDownloads(join(dir, "none"), other), 0);
  assert.equal(savePlanDownloads(plan, cache, join(dir, "small"), clipFileName, 1).left, 2);
});
