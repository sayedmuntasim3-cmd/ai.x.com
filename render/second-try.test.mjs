/** One stumble (a hung render, a half-written shot, a package mirror) costs minutes, never the film: the workflow's own steps, run with a stand-in `node`. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

const yml = readFileSync(new URL("../.github/workflows/render-chunked.yml", import.meta.url), "utf8");
const AGAIN = resolve(import.meta.dirname, "../.github/scripts/again.sh");
/** @param {string} name */
function stepScript(name) {
  const lines = yml.slice(yml.indexOf(`- name: ${name}`)).split("\n");
  const from = lines.findIndex((l) => l.trim() === "run: |") + 1;
  const to = lines.findIndex((l, i) => i >= from && l.trim() && !l.startsWith("          "));
  return lines.slice(from, to).map((l) => l.slice(10)).join("\n").replaceAll("${{ inputs.autofix }}", "0");
}
/** Runs a step with a `node` that fails or hangs on its first FAILS calls. @param {string} name @param {Record<string, string>} env */
function run(name, env) {
  const dir = mkdtempSync(join(tmpdir(), "again-")), bin = join(dir, "bin");
  for (const d of ["bin", "parts", ".render/segments"]) mkdirSync(join(dir, d), { recursive: true });
  writeFileSync(join(dir, "parts/part-1.mp4"), "x");
  writeFileSync(join(bin, "node"), `#!/usr/bin/env bash
echo x >> calls; n=$(wc -l < calls)
if [ "$n" -le "$FAILS" ]; then echo good > .render/segments/whole.mp4; echo half > .render/segments/half.mp4; [ -z "$HANG" ] || sleep 30; exit 1; fi
for a; do last=$a; done; echo film > "$last"
`);
  writeFileSync(join(bin, "ffprobe"), `#!/usr/bin/env bash\nfor a; do last=$a; done; grep -q good "$last"\n`);
  for (const f of ["node", "ffprobe"]) chmodSync(join(bin, f), 0o755);
  const r = spawnSync("bash", ["-eo", "pipefail", "-c", stepScript(name)], { cwd: dir, encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, ARGS: "--run run", PART: "1", PARTS: "1", GITHUB_ENV: join(dir, "env"), REUSE_CHANGED: "", ...env } });
  return { dir, code: r.status, said: r.stdout + r.stderr, calls: readFileSync(join(dir, "calls"), "utf8").trim().split("\n").length };
}

test("a part that fails or hangs once is drawn on the second try, keeping its whole shots and not the half one", () => {
  for (const env of [{ FAILS: "1" }, { FAILS: "1", HANG: "1", PART_MINUTES: "0.02" }]) {
    const r = run("Render this part's picture", env);
    assert.equal(r.code, 0, r.said);
    assert.equal(r.calls, 2);
    assert.ok(existsSync(join(r.dir, ".render/segments/whole.mp4")) && !existsSync(join(r.dir, ".render/segments/half.mp4")));
  }
});
test("a part or a join that fails twice stops with a plain reason", () => {
  for (const [name, why] of [["Render this part's picture", /could not be drawn in two tries/], ["Join the parts and mix the sound once", /could not be joined in two tries/]]) {
    const r = run(String(name), { FAILS: "9" });
    assert.equal(r.code, 1);
    assert.equal(r.calls, 2);
    assert.match(r.said, /** @type {RegExp} */ (why));
  }
});
test("the join gets a second try", () => assert.equal(run("Join the parts and mix the sound once", { FAILS: "1" }).code, 0));
test("one lost part never cancels the others", () => assert.match(yml, /fail-fast: false/));
test("an install step tries again, and passes on the last failure", () => {
  const dir = mkdtempSync(join(tmpdir(), "again-")), go = (/** @type {string} */ line) => spawnSync("bash", [AGAIN, "3", "1", line], { cwd: dir, encoding: "utf8", env: { ...process.env, AGAIN_WAIT: "0" } });
  assert.equal(go("echo x >> n; [ $(wc -l < n) -ge 3 ]").status, 0);
  assert.equal(go("echo y >> m; exit 7").status, 7);
  assert.equal(readFileSync(join(dir, "m"), "utf8").trim().split("\n").length, 3);
});
