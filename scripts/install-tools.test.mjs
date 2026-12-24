import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SCRIPT = new URL("../.github/scripts/install.sh", import.meta.url).pathname;

/** A machine whose apt-get works only from the given mirror. @param {string} good @param {string} [installed] */
function machine(good, installed = "") {
  const dir = mkdtempSync(join(tmpdir(), "install-")), bin = join(dir, "bin"), etc = join(dir, "apt");
  mkdirSync(bin); mkdirSync(join(etc, "sources.list.d"), { recursive: true });
  writeFileSync(join(etc, "apt-mirrors.txt"), "http://azure.archive.ubuntu.com/ubuntu/\tpriority:1\n");
  writeFileSync(join(etc, "sources.list"), "deb http://azure.archive.ubuntu.com/ubuntu noble main\n");
  const tool = (/** @type {string} */ name, /** @type {string} */ body) => { writeFileSync(join(bin, name), `#!/usr/bin/env bash\n${body}\n`); chmodSync(join(bin, name), 0o755); };
  tool("sudo", 'while [[ "$1" == *=* ]]; do export "$1"; shift; done; exec "$@"');
  tool("dpkg-query", `[ "\${@: -1}" = "${installed}" ] && echo "install ok installed" || exit 1`);
  tool("dpkg", "exit 0");
  tool("apt-get", `echo "$*" >> ${join(dir, "calls")}; grep -q "${good}" ${join(etc, "apt-mirrors.txt")} || { echo "waiting for the mirror"; sleep 30; }`);
  const run = (/** @type {string[]} */ ...packages) => spawnSync("bash", [SCRIPT, ...packages], { encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, APT_ETC: etc, INSTALL_SECONDS: "1", AGAIN_WAIT: "0" } });
  const read = (/** @type {string} */ f) => { try { return readFileSync(join(dir, f), "utf8"); } catch { return ""; } };
  return { run, read };
}

test("a mirror that hangs is left for another one, and the stopped try says what it waited for", () => {
  const m = machine("//archive.ubuntu.com");
  const r = m.run("ffmpeg", "tesseract-ocr");
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /try 1 of 3 stopped \(exit 124\).*waiting for the mirror/);
  assert.match(m.read("apt/sources.list"), /deb http:\/\/archive\.ubuntu\.com\/ubuntu\/ noble main/);
  assert.match(m.read("calls"), /install -y ffmpeg tesseract-ocr/);
});

test("a good first mirror is kept, and what the machine already has is not installed again", () => {
  const m = machine("azure", "ffmpeg");
  assert.equal(m.run("ffmpeg").status, 0);
  assert.equal(m.read("calls"), "");
  assert.equal(m.run("ffmpeg", "fonts-dejavu-core").status, 0);
  assert.match(m.read("calls"), /install -y fonts-dejavu-core$/m);
  assert.match(m.read("apt/apt-mirrors.txt"), /azure/);
});

test("no mirror at all still fails the step", () => {
  assert.equal(machine("nowhere").run("ffmpeg").status, 124);
});
