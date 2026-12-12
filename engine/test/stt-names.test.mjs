import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nameVocabulary, phoneticKey, respellNamesFuzzy } from "../src/stt-names.mjs";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const heard = (f) => JSON.parse(read(`./fixtures/${f}`)).words.map((text) => ({ text, start: 0, end: 1 }));
const pack = (slug) => read(`../data/topic-packs/${slug}.json`);

test("two spellings of one sound share a key; different names do not", () => {
  assert.equal(phoneticKey("Conemaugh"), phoneticKey("Canemaw"));
  assert.equal(phoneticKey("Unger"), phoneticKey("Unjur"));
  assert.equal(phoneticKey("Viaduct"), phoneticKey("Vayaduct"));
  assert.notEqual(phoneticKey("Johnstown"), phoneticKey("Pittsburgh"));
});

test("the vocabulary is the event's own names: Johnstown pack has Conemaugh and Unger, and no archive-catalogue words", () => {
  const v = nameVocabulary(pack("johnstown-flood"));
  for (const n of ["Conemaugh", "Unger", "Johnstown", "Viaduct"]) assert.ok(v.names.includes(n), n);
  for (const junk of ["Access", "Catalog", "Vertebrate", "File"]) assert.ok(!v.names.includes(junk), junk);
  assert.match(v.prompt, /^Names in this recording: .*Conemaugh/);
  assert.ok(v.names.length <= 80);
  assert.equal(nameVocabulary("").prompt, "");
});

test("the real Johnstown transcript (run 48762995663): every garbled name is fixed, nothing else changes", () => {
  const words = heard("stt-names-johnstown.json");
  const before = words.map((w) => w.text);
  const r = respellNamesFuzzy(words, nameVocabulary(pack("johnstown-flood")).names);
  assert.deepEqual(r.fixed.map((f) => `${f.from}>${f.to}`), ["Canemaw.>Conemaugh.", "Unjur,>Unger,", "Kanemo>Conemaugh", "Vayaduct,>Viaduct,", "Kanemo,>Conemaugh,"]);
  const changed = words.map((w, i) => [before[i], w.text]).filter(([a, b]) => a !== b);
  assert.deepEqual(changed.map(([a]) => a.replace(/[.,]$/, "")).sort(), ["Canemaw", "Kanemo", "Kanemo", "Unjur", "Vayaduct"]);
  assert.ok(changed.every(([, b]) => /Conemaugh|Unger|Viaduct/.test(b)));
});

test("no false fixes: the real Hyatt transcript with its own pack, and each film against the other event's pack, change nothing", () => {
  for (const [f, slug] of [["stt-names-hyatt.json", "hyatt-regency-walkway"], ["stt-names-hyatt.json", "johnstown-flood"], ["stt-names-johnstown.json", "hyatt-regency-walkway"]]) {
    const r = respellNamesFuzzy(heard(f), nameVocabulary(pack(slug)).names);
    assert.deepEqual(r.fixed, [], `${f} against ${slug}`);
  }
});

test("guards: a sentence-start word, a word the recording also says in lower case, a short word and an ambiguous word are left alone", () => {
  const w = (t) => ({ text: t });
  const vocab = ["Conemaugh", "Cunnemaw"];
  assert.equal(respellNamesFuzzy([w("Then."), w("Canemaw"), w("flooded")], ["Conemaugh"]).changed, 0, "starts a sentence");
  assert.equal(respellNamesFuzzy([w("by"), w("the"), w("canemaw"), w("and"), w("Canemaw")], ["Conemaugh"]).changed, 0, "also said in lower case");
  assert.equal(respellNamesFuzzy([w("at"), w("Canemaw")], vocab).changed, 0, "two equally good answers");
  assert.equal(respellNamesFuzzy([w("at"), w("Kane")], ["Cain"]).changed, 0, "too short");
  assert.equal(respellNamesFuzzy([w("at"), w("Canemaw.")], ["Conemaugh"]).fixed[0].to, "Conemaugh.");
});
