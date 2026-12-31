import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCorpus } from "../../tools/research/thumb-words-corpus.mjs";

// Recorded line counts from the first B1 corpus run (31 Dec 2026). Numbers may only go up.
const BASELINE = {
  "docs/voices/01-hyatt-regency.txt": 3,
  "docs/voices/02-tacoma-narrows.txt": 0,
  "docs/voices/03-st-francis-dam.txt": 1,
  "docs/voices/04-teton-dam.txt": 1,
  "docs/voices/05-silver-bridge.txt": 2,
  "docs/voices/06-i35w-bridge.txt": 2,
  "docs/voices/07-champlain-towers-surfside.txt": 3,
  "docs/voices/08-boston-molasses-flood.txt": 3,
  "docs/voices/09-oroville-dam.txt": 0,
  "docs/voices/10-johnstown-flood.txt": 3,
  "docs/voices/documentary-2026-12-24/comment-counts.txt": 0,
  "docs/voices/log-01.txt": 0,
  "docs/voices/log-02.txt": 0,
  "docs/voices/log-03.txt": 0,
  "docs/voices/log-04.txt": 0,
  "docs/voices/log-05.txt": 0,
  "docs/voices/log-06.txt": 0,
  "docs/voices/log-07.txt": 0,
  "docs/voices/log-08.txt": 0,
  "docs/voices/log-09.txt": 0,
  "docs/voices/log-10.txt": 0,
  "docs/voices/v2-doctor/11-johnstown-flood-v2.txt": 3,
  "docs/voices/v2-doctor/12-teton-dam-v2.txt": 6,
  "docs/voices/v2-doctor/13-oroville-dam-v2.txt": 3,
  "docs/voices/v2-doctor/14-deepwater-horizon-v2.txt": 4,
  "docs/voices/v2-doctor/15-silver-bridge-v2.txt": 3,
  "docs/voices/v2-doctor/16-i35w-bridge-v2.txt": 4,
  "docs/voices/v2-doctor/17-st-francis-dam-v2.txt": 3,
  "docs/voices/v2-doctor/18-champlain-towers-surfside-v2.txt": 3,
  "docs/voices/v2-doctor/19-boston-molasses-flood-v2.txt": 4,
  "docs/voices/v2-doctor/20-tacoma-narrows-v2.txt": 3,
  "docs/voices/v2/11-johnstown-flood-v2.txt": 3,
  "docs/voices/v2/12-teton-dam-v2.txt": 7,
  "docs/voices/v2/13-oroville-dam-v2.txt": 3,
  "docs/voices/v2/14-deepwater-horizon-v2.txt": 4,
  "docs/voices/v2/15-silver-bridge-v2.txt": 3,
  "docs/voices/v2/16-i35w-bridge-v2.txt": 5,
  "docs/voices/v2/17-st-francis-dam-v2.txt": 3,
  "docs/voices/v2/18-champlain-towers-surfside-v2.txt": 3,
  "docs/voices/v2/19-boston-molasses-flood-v2.txt": 4,
  "docs/voices/v2/20-tacoma-narrows-v2.txt": 3,
  "docs/voices/v3/18-champlain-towers-surfside-v2.txt": 3,
  "docs/voices/v3/21-old-river-control.txt": 2,
  "docs/voices/v3/30-length-8-minutes.txt": 3,
  "docs/voices/v3/31-length-60-minutes.txt": 7,
  "docs/voices/v4/22-old-river-control-v4.txt": 2,
  "docs/voices/v4/23-teton-dam-v4.txt": 6,
  "docs/voices/v4/24-johnstown-flood-v4.txt": 3,
  "docs/voices/v4/25-st-francis-dam-v4.txt": 3,
  "docs/voices/v4/26-deepwater-horizon-v4.txt": 4,
  "docs/voices/v5/22-old-river-control-v5-read.txt": 2,
  "docs/voices/v5/22-old-river-control-v5.txt": 2,
  "docs/voices/v5/23-teton-dam-v5.txt": 4,
  "docs/voices/v5/24-johnstown-flood-v5.txt": 4,
  "docs/voices/v5/25-st-francis-dam-v5.txt": 5,
  "docs/voices/v5/26-deepwater-horizon-v5.txt": 6,
  "docs/voices/v5/27-hyatt-regency-walkway-v5.txt": 2,
};

test("thumb words corpus ratchet: no script drops below its recorded line count", () => {
  const root = new URL("../../", import.meta.url).pathname;
  const rows = buildCorpus(root);
  const byFile = new Map(rows.map((r) => [r.file, r.count]));
  for (const [file, min] of Object.entries(BASELINE)) {
    const got = byFile.get(file);
    assert.ok(got !== undefined, `corpus is missing ${file}`);
    assert.ok(got >= min, `${file}: ${got} line(s), expected at least ${min}`);
  }
  for (const r of rows) {
    assert.ok(Object.prototype.hasOwnProperty.call(BASELINE, r.file), `unrecorded script in corpus: ${r.file} (${r.count} line(s))`);
  }
});

test("thumb words corpus: every line carries a device and a proof sentence", () => {
  const root = new URL("../../", import.meta.url).pathname;
  const rows = buildCorpus(root);
  for (const r of rows) {
    for (const l of r.lines) {
      assert.ok(typeof l.words === "string" && l.words.length > 0, `${r.file}: empty words`);
      assert.ok(typeof l.device === "string" && l.device.length > 0, `${r.file}: missing device for ${l.words}`);
      assert.ok(typeof l.proof === "string", `${r.file}: missing proof for ${l.words}`);
    }
  }
});
