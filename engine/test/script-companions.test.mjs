import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { bringCompanions } from "../../scripts/script-companions.mjs";

const dir = fileURLToPath(new URL("../../docs/voices/v5", import.meta.url));
const deep = readFileSync(join(dir, "26-deepwater-horizon-v5.txt"), "utf8");
const put = (/** @type {string} */ text) => { const f = join(mkdtempSync(join(tmpdir(), "comp-")), "script.txt"); writeFileSync(f, text); return f; };

test("the first two minutes of a prepared script bring its facts and its pictures", () => {
  const f = put(deep.split(/\n\n/).slice(0, 4).join("\n\n"));
  assert.equal(bringCompanions(f, dir).name, "26-deepwater-horizon-v5");
  assert.ok(existsSync(f.replace(".txt", ".facts.md")) && existsSync(f.replace(".txt", ".visuals.json")));
});

test("another text, a short one or a missing file brings nothing", () => {
  assert.deepEqual(bringCompanions(put("The bridge stood for forty years. ".repeat(20)), dir), { name: null, copied: [] });
  assert.equal(bringCompanions(put(deep.slice(0, 80)), dir).name, null);
  assert.equal(bringCompanions("/nowhere/script.txt", dir).name, null);
});

test("the film workflow brings them right after the recording is fetched", () => {
  const y = readFileSync(new URL("../../.github/workflows/voice-film.yml", import.meta.url), "utf8");
  assert.ok(y.indexOf("scripts/script-companions.mjs") > y.indexOf("voice-runner.mjs fetch --out"));
});
