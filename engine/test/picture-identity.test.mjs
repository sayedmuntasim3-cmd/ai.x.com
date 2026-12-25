import test from "node:test";
import assert from "node:assert/strict";
import { pictureKeys, samePictureRecord } from "../src/picture-identity.mjs";

const commons = { title: "2176 Teton Dam Flood 1976 (7006616533)", mediaUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/2176_Teton_Dam_Flood_1976_%287006616533%29.jpg/1920px-2176_Teton_Dam_Flood_1976_%287006616533%29.jpg?utm_source=x", sourcePageUrl: "https://commons.wikimedia.org/wiki/File:2176_Teton_Dam_Flood_1976_(7006616533).jpg" };
const bank = { title: "2176 Teton Dam Flood 1976", mediaUrl: "https://ai-x-com.example.workers.dev/api/banks/teton-dam/files/d087d49d3289c873.jpg", sourcePageUrl: "https://www.flickr.com/photos/idahofalls/7006616533/" };

test("pictureKeys: a bank copy and its Commons original share the archive's number", () => {
  assert.ok(pictureKeys(commons).includes("num:7006616533"));
  assert.ok(samePictureRecord(commons, bank));
});

test("pictureKeys: the same Commons page under two sizes is one picture; two photos of one dam are two", () => {
  const small = { ...commons, title: "File:2176_Teton_Dam_Flood_1976_(7006616533).jpg", mediaUrl: commons.mediaUrl.replace("1920px", "330px") };
  assert.ok(samePictureRecord(commons, small));
  const a = { title: "Jackson Lake Dam (32178840236)", sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Jackson_Lake_Dam_(32178840236).jpg" };
  const b = { title: "Snake River Gateways, Jackson Lake Dam - 1 (53503523204)", sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Snake_River_Gateways,_Jackson_Lake_Dam_-_1_(53503523204).jpg" };
  assert.equal(samePictureRecord(a, b), false);
});

test("pictureKeys: a short title, a year or a bank folder is never a key", () => {
  const x = { title: "Teton Dam", mediaUrl: "https://w.dev/api/banks/teton-dam/files/aaaa.jpg", sourcePageUrl: "https://w.dev/api/banks/teton-dam/files/aaaa.jpg" };
  const y = { title: "Teton Dam", mediaUrl: "https://w.dev/api/banks/teton-dam/files/bbbb.jpg", sourcePageUrl: "https://w.dev/api/banks/teton-dam/files/bbbb.jpg" };
  assert.deepEqual(pictureKeys(x), []);
  assert.equal(samePictureRecord(x, y), false);
  assert.deepEqual(pictureKeys({ title: "Flood of 1976" }), [], "a title of three words, with a year, names a subject");
});

test("two moments of one film's page are two pictures; the same moment, and a page without a moment, stay one", () => {
  const at = (/** @type {string} */ t) => ({ sourcePageUrl: `https://www.dvidshub.net/video/315073${t}`, title: "x" });
  assert.equal(samePictureRecord(at("#t=11"), at("#t=67")), false);
  assert.equal(samePictureRecord(at("#t=11"), at("#t=11")), true);
  assert.equal(samePictureRecord(at(""), at("#section")), true);
});

test("pictureKeys: two photographs of one numbered series are two pictures; the same number is one", () => {
  const at = (n) => ({ title: `May 6 Open Water Oil Burn (${n})`, mediaUrl: `https://x.example.com/api/banks/d/files/${n.slice(-4)}ab.jpg` });
  assert.equal(samePictureRecord(at("4592119243"), at("4592738608")), false);
  assert.equal(samePictureRecord(at("4592119243"), { ...at("4592119243"), mediaUrl: "https://commons.example.org/a.jpg" }), true);
});

test("pictureKeys: a crop of a file is the same photograph", () => {
  const of = (tail) => ({ title: `Deepwater Horizon drilling unit on fire 2010${tail}`, sourcePageUrl: `https://commons.wikimedia.org/wiki/File:Deepwater_Horizon_drilling_unit_on_fire_2010${tail.replace(/ /g, "_")}.jpg` });
  assert.ok(samePictureRecord(of(""), of(" (cropped 3 to 2)")));
  assert.ok(samePictureRecord(of(""), of(" cropped")));
});
