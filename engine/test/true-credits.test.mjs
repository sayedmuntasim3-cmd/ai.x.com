import test from "node:test";
import assert from "node:assert/strict";

// These tests check the corner credits themselves, so they run with screen credits on (off is the default, credit-chips.mjs screenCredits).
process.env.ZUPONA_SCREEN_CREDITS = "on";
import { creditFaults, creditRecord, settleCredits, shotAuthor, wearRecord } from "../src/credit-chips.mjs";
import { finishCredits } from "../src/kit-credits.mjs";
import { bankFillList, bankMediaResult } from "../src/topic-banks.mjs";

const flood = "https://commons.wikimedia.org/wiki/File:2092_Teton_Flood_(6860050564).jpg";
const asset = { id: "a", kind: "image", title: "2092 Teton Flood", creator: "Upper Valley Historical Society", credit: "Upper Valley Historical Society — 2092 Teton Flood — Wikimedia Commons — CC BY 2.0", licence: "CC-BY", licenceVersion: "2.0", sourceUrl: flood, file: "a.jpg", source: "wikimedia" };
const bank = bankFillList([asset], "teton-dam");
const url = bank[0].url;

test("a bank picture keeps its photographer; a whole credit line is never a name", () => {
  assert.equal(bank[0].creator, asset.creator);
  assert.equal(bankMediaResult({ ...asset, creator: undefined }, { topic: "teton-dam" }).creator, null);
  assert.equal(bankMediaResult({ ...asset, creator: undefined, credit: "Jane Doe" }, { topic: "teton-dam" }).creator, "Jane Doe");
});

test("a step that changed only the file cannot leave the old picture's credit on screen", () => {
  const video = [{ id: "SC0085-1", type: "clip", url, sourcePageUrl: flood, licence: "CC BY 2.0", credit: "rijksmuseum.nl", creditTop: "rijksmuseum.nl", author: { name: "Rembrandt", of: "https://r/1.jpg" } }];
  assert.equal(creditFaults(video)[0].why, "wrong-credit");
  for (const place of [true, false]) {
    const r = settleCredits(video, { records: bank.map(creditRecord), place });
    const v = r.video[0];
    assert.equal(shotAuthor(v), asset.creator);
    assert.match(`${v.chip ?? ""}${v.creditTop ?? ""}`, /^(Photo: )?Upper Valley Historical Society.*CC BY 2\.0$/);
    assert.deepEqual(creditFaults(r.video), []);
    assert.deepEqual(settleCredits(r.video, { records: bank.map(creditRecord) }).video, r.video, "a second reading changes nothing, so no part is drawn again");
  }
});

test("an unknown author is reported, never invented; the colouriser's word stays", () => {
  const v = { id: "S", type: "clip", url: "https://x/1.jpg", sourcePageUrl: flood, licence: "Attribution licence: credit required.", credit: "NASA", chip: "NASA · COLOURISED" };
  const r = settleCredits([v]);
  assert.equal(r.video[0].chip, "Wikimedia Commons, CC BY · COLOURISED");
  assert.deepEqual(r.unnamed, [flood]);
  assert.equal(creditFaults(r.video)[0].why, "no-author");
  assert.equal(creditFaults([wearRecord({ ...v, url }, { ...bank[0] })]).length, 0);
});

test("the description names every CC BY author, the credits file every picture, and the kit fails on a wrong credit", () => {
  const licences = Array.from({ length: 60 }, (_, i) => ({ url: `u${i}`, sourcePageUrl: `https://commons.wikimedia.org/wiki/File:Flood_${i}.jpg`, licence: "CC BY 2.0", creator: i === 59 ? "Jane Doe" : "Upper Valley" }));
  const video = [{ id: "A", type: "clip", url: "u1", sourcePageUrl: licences[1].sourcePageUrl, licence: "CC BY 2.0", credit: "The Met", author: { name: "Upper Valley", of: "u1" } }];
  const k = finishCredits({ report: { licences }, timeline: { video }, musicAttribution: () => [] });
  assert.match(k.block, /Photos by Upper Valley, CC BY 2\.0, https:\/\/creativecommons\.org\/licenses\/by\/2\.0\//);
  assert.match(k.block, /Photos by Jane Doe/);
  assert.ok(k.block.length < 2600, String(k.block.length));
  assert.equal((k.creditsText.match(/, by /g) ?? []).length, 60);
  assert.equal(k.checks.find((c) => c.code === "credits-match")?.ok, false);
});
