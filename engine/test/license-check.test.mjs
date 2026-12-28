import assert from "node:assert/strict";
import { test } from "node:test";
import { checkLicense, checkSources, attributionBlock } from "../src/license-check.mjs";

test("checkLicense: public domain is safe", () => {
  const r = checkLicense({ license: "Public Domain (US Government)" });
  assert.equal(r.safe, true);
  assert.equal(r.needsAttribution, false);
});

test("checkLicense: CC BY is safe with attribution", () => {
  const r = checkLicense({ license: "CC BY 4.0" });
  assert.equal(r.safe, true);
  assert.equal(r.needsAttribution, true);
});

test("checkLicense: CC0 is safe without attribution", () => {
  const r = checkLicense({ license: "CC0" });
  assert.equal(r.safe, true);
  assert.equal(r.needsAttribution, false);
});

test("checkLicense: all rights reserved is unsafe", () => {
  const r = checkLicense({ license: "All Rights Reserved" });
  assert.equal(r.safe, false);
  assert.ok(r.problems.length > 0);
});

test("checkLicense: copyright is unsafe", () => {
  const r = checkLicense({ license: "Copyright 2024" });
  assert.equal(r.safe, false);
});

test("checkLicense: no license is unsafe", () => {
  const r = checkLicense({});
  assert.equal(r.safe, false);
  assert.ok(r.problems.some((p) => /no license/i.test(p)));
});

test("checkSources: counts safe and unsafe", () => {
  const sources = [
    { license: "CC0" },
    { license: "All Rights Reserved" },
    { license: "CC BY 4.0", creator: "John" },
  ];
  const r = checkSources(sources);
  assert.equal(r.safe, 2);
  assert.equal(r.unsafe, 1);
  assert.equal(r.needsAttribution, 1);
  assert.equal(r.total, 3);
});

test("checkSources: empty list", () => {
  const r = checkSources([]);
  assert.equal(r.total, 0);
  assert.equal(r.safe, 0);
});

test("attributionBlock: lists CC BY sources", () => {
  const sources = [
    { license: "CC BY 4.0", creator: "John", url: "https://x" },
    { license: "CC0" },
  ];
  const block = attributionBlock(sources);
  assert.ok(block.includes("John"));
  assert.ok(block.includes("CC BY 4.0"));
});
test("the film's own licence ids and names count as safe (test film 9: 0 of 18 read safe)", () => {
  for (const l of ["Pixabay Content License", "PIXABAY", "Pexels License", "PUBLIC-DOMAIN", "Library of Congress: no known restrictions on publication", "Open archive: No known restrictions", "Commons public-domain file: the file page must show no restrictions.", "Public Domain Mark", "CC0-1.0"]) {
    assert.equal(checkLicense({ license: l }).safe, true, l);
  }
  const by = checkLicense({ license: "Attribution licence: credit required." });
  assert.equal(by.safe, true);
  assert.equal(by.needsAttribution, true);
  assert.equal(checkLicense({ license: "Non-commercial licences do not allow a monetised film." }).safe, false);
  assert.equal(checkLicense({ license: "All rights reserved" }).safe, false);
});

test("share-alike, no-derivatives and non-commercial variants are never safe", async (t) => { process.env.ZUPONA_SHARE_ALIKE = "off"; t.after(() => { delete process.env.ZUPONA_SHARE_ALIKE; }); // the old rule, still one switch away
  const { checkLicense } = await import("../src/license-check.mjs");
  for (const l of ["CC BY-SA 4.0", "cc by sa", "CC BY-ND 2.0", "CC BY-NC 4.0", "CC-BY-SA", "Attribution-ShareAlike"]) assert.equal(checkLicense({ license: l }).safe, false, l);
  for (const l of ["CC BY 4.0", "CC-BY", "CC0-1.0", "US-GOV-PD", "PUBLIC-DOMAIN"]) assert.equal(checkLicense({ license: l }).safe, true, l);
});

test("share-alike is safe with credit (owner, 28 Dec); no-derivatives and non-commercial stay refused", async () => {
  delete process.env.ZUPONA_SHARE_ALIKE;
  for (const l of ["CC BY-SA 4.0", "cc-by-sa", "Attribution-ShareAlike"]) {
    const r = checkLicense({ license: l });
    assert.equal(r.safe, true, l);
    assert.equal(r.needsAttribution, true, l);
  }
  for (const l of ["CC BY-NC-SA 4.0", "CC BY-ND 2.0", "CC BY-NC 4.0"]) assert.equal(checkLicense({ license: l }).safe, false, l);
});
