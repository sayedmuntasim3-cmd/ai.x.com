import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { writeBankAndLock } from "./run-bank-and-lock.mjs";
import { livePicks } from "../engine/src/topic-banks.mjs";

/** The seed's own picks the fake bank does not hold come from their archive; the bank's own files are checked apart from them. */
const live = livePicks("champlain-towers").length;
const fromBank = (out) => JSON.parse(readFileSync(join(out, "topic-bank.json"), "utf8")).filter((x) => /\/api\/banks\//.test(x.url));

const index = { topics: [{ id: "champlain-towers", title: "Champlain Towers South", aliases: ["champlain towers", "surfside"] }] };
const manifest = { assets: [
  { id: "a", file: "files/a.jpg", kind: "photo", source: "wikimedia", title: "Surfside collapse aerial", licence: "PD", width: 1920, height: 1280 },
  { id: "b", file: "files/b.jpg", kind: "ai-illustration", source: "owner-library", aiGenerated: true, title: "illustration", licence: "owner", width: 1920, height: 1280 },
  { id: "c", file: "files/c.jpg", kind: "photo", source: "report-archive", title: "Figure 3.1", categories: ["Champlain Towers South"], licence: "PD", width: 1337, height: 1858 },
] };
const fakeFetch = async (url) => ({ ok: true, json: async () => (String(url).endsWith("index.json") ? index : manifest) });

test("a re-make's run folder gets the topic bank (real pictures only) and the topic lock, from a daily label", async () => {
  const out = mkdtempSync(join(tmpdir(), "run-bank-"));
  const r = await writeBankAndLock({ topic: "07-champlain-towers-surfside", out, fetch: fakeFetch, log: () => {} });
  assert.equal(r.bank, 2 + live, "the AI illustration is never offered as archive");
  assert.equal(r.pack, "champlain-towers");
  assert.equal(r.lock, true);
  const list = fromBank(out);
  assert.equal(list.length, 2);
  assert.deepEqual(list.map((x) => x.photo), [true, false], "a real photograph is marked, a report page is not");
  assert.ok(existsSync(join(out, "topic-lock.json")));
});
test("no topic writes nothing and does not throw", async () => {
  const out = mkdtempSync(join(tmpdir(), "run-bank-"));
  assert.deepEqual(await writeBankAndLock({ topic: "", out, fetch: fakeFetch, log: () => {} }), { bank: 0, lock: false, pack: null });
});
test("a re-make with no topic names the subject from the saved words and finds the same bank", async () => {
  const out = mkdtempSync(join(tmpdir(), "run-bank-"));
  writeFileSync(join(out, "words.json"), JSON.stringify({ text: "In 2004 the Champlain Towers South condominium stood in Surfside, Florida. The Champlain Towers South was a tower of forty units, and its pool deck failed. ".repeat(2) }));
  const r = await writeBankAndLock({ topic: "", out, fetch: fakeFetch, log: () => {} });
  assert.equal(r.bank, 2 + live);
  assert.ok(existsSync(join(out, "topic-bank.json")));
});
test("a bank picture with no known licence never reaches the film", async () => {
  const out = mkdtempSync(join(tmpdir(), "run-bank-"));
  const man = { assets: [...manifest.assets, { id: "d", file: "files/d.jpg", kind: "photo", source: "wikimedia", title: "Surfside collapse", licence: "CC-BY-NC", width: 1920, height: 1280 }, { id: "e", file: "files/e.jpg", kind: "photo", source: "wikimedia", title: "Surfside collapse 2", width: 1920, height: 1280 }] };
  const f = async (url) => ({ ok: true, json: async () => (String(url).endsWith("index.json") ? index : man) });
  const r = await writeBankAndLock({ topic: "07-champlain-towers-surfside", out, fetch: f, log: () => {} });
  assert.equal(r.bank, 2 + live, "a non-commercial picture and one with no licence are left out");
  assert.deepEqual(fromBank(out).map((x) => x.url.split("/").pop()), ["a.jpg", "c.jpg"]);
});

test("a short harvest asks every source at once, and keeps the sources' own order", async () => {
  const { askSources } = await import("./build-bank.mjs");
  const asked = /** @type {string[]} */ ([]);
  let open = () => {};
  const slow = new Promise((r) => { open = () => r(["c"]); });
  const source = (/** @type {string} */ n, /** @type {() => any} */ a) => /** @type {[string, () => Promise<any[]>]} */ ([n, async () => { asked.push(n); return a(); }]);
  const step = async (/** @type {string} */ _n, /** @type {() => Promise<any[]>} */ p, /** @type {number} */ _m, /** @type {any[]} */ into) => { into.push(...await p()); };
  const got = /** @type {any[]} */ ([]);
  const run = askSources([source("commons", () => slow), source("loc", () => ["l"]), source("chronicling-america", () => ["n"]), source("broken", () => { throw new Error("x"); }), source("dvids", () => ["d"])], step, got, true);
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual([...asked].sort(), ["broken", "chronicling-america", "commons", "dvids", "loc"]);
  open();
  await run;
  assert.deepEqual(got, ["c", "l", "n", "d"]);
});

test("the owner's AI illustrations are not counted as the story's own pictures", async () => {
  const { realCount } = await import("./bank-for-film.mjs");
  assert.equal(realCount({ assets: [{ kind: "photo" }, { kind: "ai-illustration" }, { kind: "footage", library: "owner" }, { aiGenerated: true }, { kind: "report-figure" }] }), 2);
});
