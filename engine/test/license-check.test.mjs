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