import assert from "node:assert/strict";
import { test } from "node:test";
import { deliveryChecklist, EXTRA_FILES, isExtraName } from "../src/delivery.mjs";
import { say } from "../src/messages.mjs";

const FULL = { film: true, thumbnails: 3, kit: true, srt: true, shorts: 3, bossReview: true, crew: true, shotMatch: true, judge: "ran" };

test("a film with everything is complete: nothing missing, no warning", () => {
  const r = deliveryChecklist(FULL);
  assert.equal(r.ok, true);
  assert.deepEqual(r.missing, []);
  assert.deepEqual(r.warnings, []);
  assert.equal(r.line, "complete");
});

test("every gap is listed in plain English and Bangla, and never hidden", () => {
  const r = deliveryChecklist({ film: true, thumbnails: 0, kit: false, srt: false, shorts: 0, bossReview: false, crew: false, shotMatch: false, judge: null });
  assert.equal(r.ok, false);
  assert.deepEqual(r.missing, ["thumbnails", "kit", "srt", "shorts", "bossReview", "crew", "shotMatch", "judge"]);
  assert.match(r.line, /^missing: 3 thumbnails, the upload kit/);
  assert.match(r.lineBn, /^বাদ পড়েছে: ৩টি থাম্বনেইল, আপলোড কিট/);
  for (const i of r.items) {
    assert.ok(i.message.en && !/^delivery\./.test(i.message.en), `${i.code} has an English line`);
    assert.ok(i.message.bn && !/^delivery\./.test(i.message.bn), `${i.code} has a Bangla line`);
  }
});

test("fewer than three Shorts is a warning, not a missing item; none at all is missing", () => {
  const two = deliveryChecklist({ ...FULL, shorts: 2 });
  assert.equal(two.ok, true, "a warning never blocks");
  assert.deepEqual(two.warnings, ["shorts"]);
  assert.match(two.items.find((i) => i.code === "shorts").message.bn, /৩টির মধ্যে মাত্র 2টি/);
  assert.deepEqual(deliveryChecklist({ ...FULL, shorts: 0 }).missing, ["shorts"]);
});

test("the judge: it ran, it read only the contact sheet (said so), or it names why it did not run", () => {
  assert.equal(deliveryChecklist({ ...FULL, judge: "ran" }).items.find((i) => i.code === "judge").status, "ok");
  const sheet = deliveryChecklist({ ...FULL, judge: "sheet" });
  assert.deepEqual(sheet.warnings, ["judge"]);
  assert.match(sheet.items.find((i) => i.code === "judge").message.en, /contact sheet only/);
  const quota = deliveryChecklist({ ...FULL, judge: "Gemini's daily quota ran out" });
  assert.deepEqual(quota.missing, ["judge"]);
  assert.match(quota.items.find((i) => i.code === "judge").message.en, /quota ran out/);
  assert.match(quota.items.find((i) => i.code === "judge").message.bn, /quota ran out/);
});

test("only the named files can ride with a film", () => {
  for (const name of ["thumb-A.jpg", "thumb-C.jpg", "short-3.mp4", "upload-kit.json", "credits.txt", "film.srt", "delivery.json", "boss-review.md"]) assert.equal(isExtraName(name), true, name);
  for (const name of ["film.mp4", "../x", "short-4.mp4", "toString", "constructor", "", null, 3]) assert.equal(isExtraName(name), false, String(name));
  assert.ok(EXTRA_FILES["short-1.mp4"].max >= 60_000_000, "a minute-long Short fits");
});

test("the delivery messages exist in both languages", () => {
  for (const code of ["film", "thumbnails", "kit", "srt", "shorts", "bossReview", "crew", "shotMatch", "judge"]) {
    for (const part of ["name", "ok", "missing"]) {
      const m = { code: `delivery.${code}.${part}`, params: { have: 1, why: "x" } };
      assert.notEqual(say(m, "en"), m.code);
      assert.notEqual(say(m, "bn"), m.code);
    }
  }
});

test("a film the master gate blocked never reads 'everything is here'", () => {
  const r = deliveryChecklist({ film: true, thumbnails: 3, kit: true, srt: true, shorts: 3, bossReview: true, crew: true, shotMatch: true, judge: "ran", gate: { verdict: "block", why: "5 pictures could not be downloaded" } });
  assert.equal(r.ok, false);
  assert.equal(r.blocked, true);
  assert.match(r.line, /^BLOCKED/);
  assert.match(r.items.find((i) => i.code === "gate")?.message.en ?? "", /BLOCKED.*5 pictures/);
  const pass = deliveryChecklist({ film: true, thumbnails: 3, kit: true, srt: true, shorts: 3, bossReview: true, crew: true, shotMatch: true, judge: "ran", gate: { verdict: "release" } });
  assert.equal(pass.ok, true);
  assert.equal(pass.blocked, false);
});
