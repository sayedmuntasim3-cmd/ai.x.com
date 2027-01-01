// A harvest stopped at its time limit keeps what it has downloaded (Skyway, run 53134460150: 35 downloaded, 0 saved).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));

/** Runs a harvest and stops it with SIGTERM once three files are downloaded. @param {string[]} extra @param {Record<string,string>} env */
async function stopped(extra, env) {
  const out = await mkdtemp(join(tmpdir(), "bank-save-"));
  const puts = join(out, "puts.txt");
  const p = spawn(process.execPath, ["--import", "./engine/test/helpers/fake-harvest-net.mjs", "scripts/build-bank.mjs", "--topic", "Sample Bridge", "--only", "commons", "--out", out, "--base", "https://studio.example", ...extra],
    { cwd: root, env: { ...process.env, FAKE_PUTS: puts, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  const { readdir } = await import("node:fs/promises");
  p.stdout.on("data", (d) => { log += d; });
  p.stderr.on("data", (d) => { log += d; });
  const closed = new Promise((resolve) => p.on("close", resolve));
  for (let i = 0; i < 400 && (await readdir(join(out, "sample-bridge", "files")).catch(() => [])).length < 3; i += 1) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 500));
  p.kill("SIGTERM");
  const guard = setTimeout(() => p.kill("SIGKILL"), 20_000);
  const code = await closed;
  clearTimeout(guard);
  const manifest = await readFile(join(out, "sample-bridge", "manifest.json"), "utf8").then(JSON.parse, () => null);
  const sent = await readFile(puts, "utf8").then((t) => t.trim().split("\n"), () => []);
  await rm(out, { recursive: true, force: true });
  return { code, manifest, sent, log };
}

test("a stopped harvest keeps the pictures it has and says how many", async () => {
  const r = await stopped(["--no-upload"], {});
  assert.equal(r.code, 0, r.log);
  assert.equal(r.manifest?.assets.length, 3, r.log);
  assert.match(r.log, /saved so far: 3 pictures of sample-bridge \(the harvest was stopped\)/);
  assert.deepEqual(r.sent, []);
});

test("a stopped harvest on main has sent its files, then the manifest, then the index; no file twice", async () => {
  const r = await stopped(["--save-every", "0.2"], { STUDIO_TOKEN: "t" });
  assert.equal(r.code, 0, r.log);
  const files = r.sent.filter((u) => u.includes("/files/") || u.endsWith(".jpg"));
  assert.equal(files.length, 3, r.sent.join("\n"));
  assert.equal(new Set(files).size, 3);
  assert.ok(r.sent.at(-2)?.endsWith("manifest.json") && r.sent.at(-1)?.endsWith("index.json"), r.sent.join("\n"));
});
