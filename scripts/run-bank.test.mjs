import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { installRunBank, runBankFile, withRunBank } from "./run-bank.mjs";
import { bankFileUrl, bankIndexUrl, bankManifestUrl, bankTrusted, recordTrusted, topicForQuery } from "../engine/src/topic-banks.mjs";

const seed = { id: "zed-creek-flood", title: "Zed Creek flood", aliases: ["zed creek flood"], year: "1972", mustSay: ["zed creek flood"], sharedName: { name: "zed creek", with: ["west virginia", "1972"] } };
const manifest = { topic: seed.id, title: seed.title, aliases: seed.aliases, builtAt: "2027-01-01T00:00:00Z", assets: [{ id: "a", file: "a.jpg", kind: "photo" }] };

test("a film's own harvest is found by every reader when the site did not take it", async (t) => {
  const run = mkdtempSync(join(tmpdir(), "runbank-")), dir = join(run, "bank-seed", "banks", seed.id);
  mkdirSync(join(dir, "files"), { recursive: true });
  writeFileSync(join(run, "topic-seed.json"), JSON.stringify(seed));
  writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest));
  writeFileSync(join(dir, "files", "a.jpg"), "picture");
  const site = globalThis.fetch;
  t.after(() => { globalThis.fetch = site; });
  globalThis.fetch = async () => new Response(JSON.stringify({ version: 1, topics: [{ id: "teton-dam", title: "Teton Dam", assets: 9 }] }));
  assert.equal(await installRunBank(run), true);
  const idx = await (await fetch(bankIndexUrl())).json();
  assert.equal(topicForQuery(idx, "Zed Creek flood").id, seed.id);
  assert.ok(topicForQuery(idx, "Teton Dam"));
  assert.equal((await (await fetch(bankManifestUrl(seed.id))).json()).assets.length, 1);
  assert.equal(await (await fetch(bankFileUrl(seed.id, "a.jpg"))).text(), "picture");
  assert.ok(runBankFile(bankFileUrl(seed.id, "a.jpg"), run).endsWith("a.jpg"));
  assert.equal(runBankFile(bankFileUrl(seed.id, "b.jpg"), run), "");
  // The seed is registered with it: the story's own records are trusted, a namesake's are not.
  assert.ok(bankTrusted({ source: "topic-bank", bankTopic: seed.id, bankTrusted: true, title: "Breach" }, "Zed Creek flood"));
  assert.ok(recordTrusted({ source: "wikimedia", title: "Zed Creek, West Virginia" }, "Zed Creek flood"));
  assert.ok(!recordTrusted({ source: "wikimedia", title: "Zed Creek, Colorado" }, "Zed Creek flood"));
});
test("the site's fuller bank stays", () => {
  const index = { topics: [{ id: seed.id, assets: 50 }] };
  assert.equal(withRunBank(index, manifest, seed), index);
});
