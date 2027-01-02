import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

test("the exam merge counts each pair once, whatever faults it carries", () => {
  const dir = mkdtempSync(join(tmpdir(), "exam-merge-"));
  const results = [
    { id: "a", story: "skyway", label: "shows", faults: ["soft", "text"], fits: false },
    { id: "b", story: "skyway", label: "wrong", faults: ["soft"], fits: true },
    { id: "c", story: "hyatt", label: "topic", faults: [], fits: false },
  ];
  writeFileSync(join(dir, "shard.json"), JSON.stringify({ set: "open", variant: "lines", results }));
  execFileSync("node", ["docs/missions/pictures10/tools/judge-bench.mjs", "--merge", dir, "--out-prefix", join(dir, "out", "m")], { cwd: new URL("../..", import.meta.url).pathname, stdio: "ignore" });
  const s = JSON.parse(readFileSync(join(dir, "out", "m-summary.json"), "utf8"))["open:lines"];
  assert.deepEqual([s.pairs, s.right, s.thrown, s.wrong, s.letThrough], [3, 1, 1, 2, 1]);
});
