import test from "node:test";
import assert from "node:assert/strict";
import { BANK_CAPTIONS } from "../src/bank-captions.mjs";
import { bankFillList } from "../src/topic-banks.mjs";

const asset = (/** @type {string} */ sourceUrl, id = "a") => ({ id, kind: "photo", title: "2131 Teton Flood (7006181021)", file: `${id}.jpg`, sourceUrl, source: "wikimedia", licence: "PUBLIC-DOMAIN", licenceUrl: "https://creativecommons.org/publicdomain/mark/1.0/", width: 1920, height: 1500, year: "1976" });

test("every hand row says what is visible or why it is left out, and titles differ", () => {
  const rows = Object.values(BANK_CAPTIONS);
  for (const r of rows) {
    assert.ok(r.title || r.leaveOut || r.crop);
    if (r.crop) assert.ok(r.crop.length === 4 && r.crop[0] < r.crop[2] && r.crop[1] < r.crop[3] && r.crop.every((n) => n >= 0 && n <= 1));
  }
  const titles = rows.map((r) => r.title).filter(Boolean);
  assert.equal(new Set(titles).size, titles.length);
});

test("a hand title replaces the file name, and a left-out picture is not offered to a film", () => {
  const [kept] = Object.entries(BANK_CAPTIONS).find(([, r]) => r.title) ?? [];
  const [out] = Object.entries(BANK_CAPTIONS).find(([, r]) => r.leaveOut) ?? [];
  const list = bankFillList([asset(String(kept), "a"), asset(String(out), "b")], "teton-dam");
  assert.equal(list.length, 1);
  assert.equal(list[0].title, BANK_CAPTIONS[String(kept)].title);
});
