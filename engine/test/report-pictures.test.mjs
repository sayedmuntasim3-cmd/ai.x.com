import test from "node:test";
import assert from "node:assert/strict";
import { pictureKeys, samePictureRecord } from "../src/picture-identity.mjs";
import { minWidthFor, MIN_STILL_WIDTH } from "../src/documentary-media-fetch.mjs";
import { refusal } from "../../render/asset-rank/rerank.mjs";

const at = (part, title) => ({ sourcePageUrl: `https://pubs.usgs.gov/publication/cir667#${part}`, title });

test("two pictures of one official report are two pictures", () => {
  assert.equal(samePictureRecord(at("page=24&n=1", "View across coal-waste dam No. 3 from right abutment"), at("page=28&n=1", "Haul road looking upstream midway along the right edge")), false);
  assert.equal(samePictureRecord(at("page=22&n=1", "Sump"), at("page=22&n=2", "Abutment")), false);
  assert.equal(samePictureRecord(at("page=22&n=2", "Abutment"), at("page=22&n=2", "Abutment")), true);
  // Any other fragment or query is still the same page.
  assert.deepEqual(pictureKeys({ sourcePageUrl: "https://commons.wikimedia.org/wiki/File:A.jpg?x=1#mw-head" }), ["page:commons.wikimedia.org/wiki/file:a.jpg"]);
});

test("the film's own bank still may be 1440 px wide; any other source keeps 1600", () => {
  assert.equal(minWidthFor({ source: "topic-bank" }, "image"), 1440);
  assert.equal(minWidthFor({ source: "wikimedia" }, "image"), MIN_STILL_WIDTH);
});

test("the event's own record is not refused for a guess about the place; a stranger still is", () => {
  const c = { mediaType: "image", source: "topic-bank", width: 1598, height: 1087, title: "Breach in coal-waste dam No. 2", rights: { allowed: true, licenseId: "PDM-1.0" } };
  const score = { watermark: 0, offBy: 0.02, offWhy: "place: not United States (a photo taken in the Arabian desert)" };
  assert.equal(refusal(c, score, {}), "off-world");
  assert.equal(refusal(c, score, { ownRecord: () => true }), "");
  assert.equal(refusal(c, { ...score, offWhy: "cartoon (a cartoon)" }, { ownRecord: () => true }), "off-world");
});
