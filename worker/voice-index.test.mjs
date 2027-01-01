import { test } from "node:test";
import assert from "node:assert/strict";
import { allRecords, markChanged } from "./voice-index.mjs";

const T0 = Date.parse("2027-01-01T12:00:00Z");
const id = (/** @type {number} */ n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** R2 with upload times and two-key pages. */
function fake() {
  /** @type {Map<string, { text: string, at: number }>} */
  const files = new Map();
  const b = {
    files, clock: T0, reads: 0,
    async get(/** @type {string} */ k) { const f = files.get(k); return f ? { text: async () => f.text } : null; },
    async put(/** @type {string} */ k, /** @type {string} */ v) { files.set(k, { text: v, at: b.clock }); },
    async list(/** @type {any} */ o) {
      const keys = [...files.keys()].filter((k) => k.startsWith(o.prefix)).sort();
      const all = o.delimiter ? [...new Set(keys.map((k) => o.prefix + k.slice(o.prefix.length).split("/")[0] + "/"))] : keys;
      const from = Number(o.cursor ?? 0), part = all.slice(from, from + 2), truncated = from + 2 < all.length;
      return { objects: o.delimiter ? [] : part.map((key) => ({ key, uploaded: new Date(files.get(key)?.at ?? 0) })), delimitedPrefixes: o.delimiter ? part : [], truncated, cursor: truncated ? String(from + 2) : undefined };
    },
  };
  return b;
}
/** @param {any} b */
const ask = (b) => { b.reads = 0; return allRecords(b, {
  load: async (i) => { b.reads += 1; const f = b.files.get(`voice/${i}/voice.json`); return f ? JSON.parse(f.text) : null; },
  isId: (i) => i.length === 36, atRest: (r) => r.status !== "running", changedAt: (r) => r.at, now: b.clock }); };
/** @param {any} b @param {any} rec */
const save = async (b, rec) => { await b.put(`voice/${rec.id}/voice.json`, JSON.stringify(rec)); await markChanged(b, rec.id); };

test("films at rest are read once; a running film always; a changed, deleted or new one at the next ask", async () => {
  const b = fake();
  for (let n = 1; n <= 5; n += 1) await save(b, { id: id(n), status: n === 5 ? "running" : "done", at: T0, title: "old" });
  b.clock += 2 * 3600_000;
  assert.equal((await ask(b)).length, 5);
  assert.equal(b.reads, 5, "nothing is kept yet");
  b.clock += 60_000;
  assert.equal((await ask(b)).length, 5);
  assert.equal(b.reads, 1, "only the film being made");

  b.clock += 120_000;
  await save(b, { id: id(2), status: "done", at: b.clock, title: "new" });
  b.clock += 1000;
  assert.equal((await ask(b)).find((r) => r.id === id(2)).title, "new", "the change shows at once");
  assert.equal(b.reads, 2);

  b.files.delete(`voice/${id(3)}/voice.json`);
  await b.put(`voice/${id(3)}/left-over.txt`, "x");
  await markChanged(b, id(3));
  assert.equal((await ask(b)).some((r) => r.id === id(3)), false, "a deleted film is gone");
  await save(b, { id: id(9), status: "done", at: b.clock });
  assert.equal((await ask(b)).some((r) => r.id === id(9)), true, "a new film is there");
});

test("a record saved while the list is being read is read again, and a damaged index costs only time", async () => {
  const b = fake();
  await save(b, { id: id(1), status: "done", at: T0, title: "old" });
  b.clock += 2 * 3600_000;
  await ask(b);
  await save(b, { id: id(1), status: "done", at: T0, title: "new" }); // the same second as the read
  b.clock += 1000;
  assert.equal((await ask(b))[0].title, "new");
  await b.put("voice-index/index.json", "{broken");
  assert.equal((await ask(b))[0].title, "new");
  b.clock += 25 * 3600_000;
  await ask(b);
  assert.equal(b.reads, 1, "once a day everything is read again");
});
