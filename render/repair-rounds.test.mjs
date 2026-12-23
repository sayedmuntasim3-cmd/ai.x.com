/** The join job's repair rounds, run as the workflow runs them, with a stand-in `node`: a cut-off or failed round never loses the joined film. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const yml = readFileSync(new URL("../.github/workflows/render-chunked.yml", import.meta.url), "utf8");

/** One step's `run:` block. @param {string} name */
function stepScript(name) {
  const lines = yml.slice(yml.indexOf(`- name: ${name}`)).split("\n");
  const from = lines.findIndex((l) => l.trim() === "run: |") + 1;
  const to = lines.findIndex((l, i) => i >= from && l.trim() && !l.startsWith("          "));
  return lines.slice(from, to).map((l) => l.slice(10)).join("\n");
}

/** What `node` does in this run: REJOIN is what the second join does, AGE how long the job has already run. */
const FAKE = `#!/usr/bin/env bash
case "$*" in
  *release-gate.mjs*) exit 1;;
  *--merge*) exit 0;;
  *autofix.mjs*) echo '{"rounds":[{"round":1,"parts":[1]}]}' > out/autofix.json;;
  *--join*) echo half > out/film.mp4; [ "$REJOIN" = fail ] && exit 1; [ "$REJOIN" = hang ] && sleep 60; echo new > out/film.mp4;;
  *--part*) ;;
  -e*) exec "$REAL_NODE" "$@";;
esac
`;

/** @param {{ rejoin: string, age?: number, joinSeconds?: number }} o */
function rounds(o) {
  const dir = mkdtempSync(join(tmpdir(), "rounds-"));
  for (const d of ["out", "parts", "bin", "run"]) mkdirSync(join(dir, d));
  writeFileSync(join(dir, "out/film.mp4"), "first\n");
  writeFileSync(join(dir, "out/film.report.json"), '{"warnings":[]}');
  writeFileSync(join(dir, "parts/part-1.mp4"), "p");
  writeFileSync(join(dir, "bin/node"), FAKE);
  chmodSync(join(dir, "bin/node"), 0o755);
  const env = { ...process.env, PATH: `${join(dir, "bin")}:${process.env.PATH}`, REAL_NODE: process.execPath, REJOIN: o.rejoin, ARGS: "--run run", PARTS: "1", JOIN_SECONDS: String(o.joinSeconds ?? 1), ROUND_SECONDS: "0", JOB_STARTED: String(Math.floor(Date.now() / 1000) - (o.age ?? 0)) };
  const step = (/** @type {string} */ name) => spawnSync("bash", ["-e", "-c", stepScript(name).replaceAll("${{ inputs.autofix }}", "1")], { cwd: dir, env, encoding: "utf8" });
  const fix = step("Fix the failing shots, then check the film again");
  const keep = step("Keep the finished film, whatever the repair rounds did");
  assert.equal(keep.status, 0, keep.stderr);
  return { fix, film: readFileSync(join(dir, "out/film.mp4"), "utf8"), report: JSON.parse(readFileSync(join(dir, "out/film.report.json"), "utf8")) };
}

test("a round that finishes is kept", () => {
  const r = rounds({ rejoin: "ok" });
  assert.equal(r.fix.status, 0, r.fix.stderr);
  assert.equal(r.film, "new\n");
  assert.equal(r.report.warnings.length, 0);
});

test("a re-join that fails gives back the film from before the round, and says so", () => {
  const r = rounds({ rejoin: "fail" });
  assert.equal(r.fix.status, 0, r.fix.stderr);
  assert.equal(r.film, "first\n");
  assert.match(r.report.warnings[0], /did not finish/);
});

test("a re-join still running at the deadline is stopped and the film is kept", () => {
  const r = rounds({ rejoin: "hang", age: 105 * 60 - 3 });
  assert.equal(r.film, "first\n");
  assert.match(r.report.warnings[0], /did not finish/);
});

test("a round that cannot finish in the time left is not started", () => {
  const r = rounds({ rejoin: "ok", age: 80 * 60, joinSeconds: 1100 });
  assert.match(r.fix.stdout, /not started/);
  assert.equal(r.film, "first\n");
});
