import { test } from "node:test";
import assert from "node:assert/strict";
import { surahAsk } from "./quran-form.mjs";

test("the surah field: empty is allowed (the passage is found for you), a real surah passes, anything else is refused", () => {
  // Nothing typed: the film machine finds every surah and ayah itself.
  assert.deepEqual(surahAsk(""), { ok: true, surah: null });
  assert.deepEqual(surahAsk("   "), { ok: true, surah: null });
  assert.deepEqual(surahAsk(undefined), { ok: true, surah: null });
  assert.deepEqual(surahAsk("93"), { ok: true, surah: 93 });
  assert.deepEqual(surahAsk("1"), { ok: true, surah: 1 });
  assert.deepEqual(surahAsk("114"), { ok: true, surah: 114 });
  for (const bad of ["0", "115", "12.5", "-3", "9a", "abc"]) {
    const r = surahAsk(bad);
    assert.equal(r.ok, false, bad);
    if (!r.ok) assert.match(r.error, /1 to 114/);
  }
});
