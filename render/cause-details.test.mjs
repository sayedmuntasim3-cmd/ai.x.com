import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { causeDetail } from "./cause-details.mjs";

const script = (/** @type {string} */ f) => readFileSync(new URL(`../docs/voices/${f}`, import.meta.url), "utf8");

test("the drawn part is the one the film says broke", () => {
  for (const [file, part] of [["v2/15-silver-bridge-v2.txt", "eyebar"], ["v2/16-i35w-bridge-v2.txt", "gusset"], ["v2/18-champlain-towers-surfside-v2.txt", "joint"], ["v5/26-deepwater-horizon-v5.txt", "gauges"], ["v2/12-teton-dam-v2.txt", "leak"],
    ["v5/23-teton-dam-v5.txt", "leak"], ["v5/25-st-francis-dam-v5.txt", "leak"], ["v5/22-old-river-control-v5.txt", "leak"], ["v5/24-johnstown-flood-v5.txt", "outlet"]]) {
    const d = causeDetail(script(file));
    assert.equal(d?.part, part, file);
    assert.ok(d && existsSync(d.file) && d.proof.length > 10);
  }
});

test("no part is drawn for a film that does not say it broke", () => {
  for (const file of ["v2/11-johnstown-flood-v2.txt", "v2/20-tacoma-narrows-v2.txt", "v2/19-boston-molasses-flood-v2.txt"]) assert.equal(causeDetail(script(file)), null, file);
  assert.equal(causeDetail("The blowout preventer stood below. The long pipe called the riser bent and broke on the sea floor."), null);
  assert.equal(causeDetail("The bridge had gusset plates. Could the plates have buckled? The plates never buckled."), null);
});

test("the window points at the dam only on a picture of the dam", () => {
  const d = causeDetail(script("v5/24-johnstown-flood-v5.txt"));
  assert.equal(d?.words, "5 PIPES GONE");
  assert.equal(d?.points("Johnstown Main Street 1889 flood"), false);
  assert.equal(d?.points("Ruins of the South Fork dam"), true);
  assert.equal(causeDetail(script("v2/15-silver-bridge-v2.txt"))?.points("Wreck on the river bank"), true);
});
