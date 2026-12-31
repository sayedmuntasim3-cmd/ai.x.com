import assert from "node:assert/strict";
import test from "node:test";
import { corpus } from "../tools/research/thumb-words-corpus.mjs";

/**
 * The ratchet (31 Dec 2026): how many different lines popWords found on each script when this test was written. A script may
 * gain lines; it may not lose one. Raise a number here when a change adds a true line.
 * Deepwater v2 went from 4 to 3 and v5 from 6 to 5: the lost line was "A SINGLE MISTAKE", from a sentence that says it was not one.
 * St. Francis v5 went from 6 to 5 when #826 and #828 met: the sixth was "FAILED FIRST TIME", untrue of a dam that stood for two years.
 */
const AT_LEAST = Object.freeze({
  "01-hyatt-regency.txt": 4, "02-tacoma-narrows.txt": 3, "03-st-francis-dam.txt": 3, "04-teton-dam.txt": 4, "05-silver-bridge.txt": 4,
  "06-i35w-bridge.txt": 5, "07-champlain-towers-surfside.txt": 3, "08-boston-molasses-flood.txt": 3, "09-oroville-dam.txt": 3, "10-johnstown-flood.txt": 3,
  "11-johnstown-flood-v2.txt": 3, "12-teton-dam-v2.txt": 7, "13-oroville-dam-v2.txt": 6, "14-deepwater-horizon-v2.txt": 3, "15-silver-bridge-v2.txt": 4,
  "16-i35w-bridge-v2.txt": 6, "17-st-francis-dam-v2.txt": 4, "18-champlain-towers-surfside-v2.txt": 3, "19-boston-molasses-flood-v2.txt": 4, "20-tacoma-narrows-v2.txt": 3,
  "22-old-river-control-v5.txt": 3, "23-teton-dam-v5.txt": 4, "24-johnstown-flood-v5.txt": 5, "25-st-francis-dam-v5.txt": 5, "26-deepwater-horizon-v5.txt": 5, "27-hyatt-regency-walkway-v5.txt": 3,
  "01-challenger-test.txt": 4, "02-key-bridge-test.txt": 2,
});

test("thumbnail words on every script: no script loses a line, and 8 of the 10 plain early scripts have three (31 Dec 2026)", () => {
  const rows = corpus();
  for (const r of rows) {
    const want = AT_LEAST[/** @type {keyof typeof AT_LEAST} */ (r.file)];
    if (want !== undefined) assert.ok(r.lines.length >= want, `${r.set}/${r.file}: ${r.lines.length} line(s), had ${want}: ${r.lines.map((l) => l.words).join(" | ")}`);
    // Every line keeps the sentence that proves it, and says something different from the others.
    for (const l of r.lines) assert.ok(l.proof && l.idea, `${r.file} ${l.words}`);
    assert.equal(new Set(r.lines.map((l) => l.words)).size, r.lines.length, r.file);
  }
  const early = rows.filter((r) => r.set === "docs/voices");
  assert.ok(early.filter((r) => r.lines.length >= 3).length >= 8, early.map((r) => `${r.file} ${r.lines.length}`).join(", "));
  // A death count never opens the three (25 Dec 2026 rule), whatever the idea order does.
  for (const r of rows) assert.notEqual(r.lines[0]?.device, "toll", r.file);
});
