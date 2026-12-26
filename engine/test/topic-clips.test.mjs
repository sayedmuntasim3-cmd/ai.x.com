import test from "node:test";
import assert from "node:assert/strict";
import { TOPIC_CLIPS } from "../src/topic-clips.mjs";
import { rightsOpen, BANK_TOPICS, EVENT_CLIP_SECONDS, HAND_CLIP_SECONDS, bankLicenceSafe, bankMediaResult, clipRows, isHandClip, qualityOk } from "../src/topic-banks.mjs";
import { classifyLicense } from "../src/documentary-media-fetch.mjs";
import { FREE_LICENCES } from "../src/film-media.mjs";
import { clipAssets } from "../../scripts/build-bank.mjs";
import { isBorrowed } from "../../render/asset-rank/rerank.mjs";

test("every hand-picked moment belongs to a topic, has its own id, a source page, a licence and a shot's length", () => {
  const ids = new Set();
  for (const [topic, all] of Object.entries(TOPIC_CLIPS)) {
    const rows = all.filter((c) => !rightsOpen(c[0]));
    assert.ok(BANK_TOPICS.some((t) => t.id === topic), topic);
    for (const [id, file, page, year, at, seconds, title, caption, credit, from] of rows) {
      assert.ok(!ids.has(id), id);
      ids.add(id);
      assert.ok(isHandClip(`topic-bank:${topic}:${id}`), id);
      assert.match(file, /^https:\/\/.+\.(mp4|mpeg)$/);
      assert.match(page, /^https:\/\//);
      assert.ok(Number(year) > 1900 && at > 0 && seconds >= 4 && seconds <= (from.licence === "QUOTED" ? EVENT_CLIP_SECONDS : HAND_CLIP_SECONDS), id);
      assert.ok(title && caption && credit && from.source && ["PUBLIC-DOMAIN", "CC0-1.0", "QUOTED"].includes(from.licence), id);
    }
  }
});

test("a seed's own clips stay beside the list's", () => {
  const dwh = BANK_TOPICS.find((t) => t.id === "deepwater-horizon");
  assert.equal(clipRows(dwh).length, 72);
  assert.ok(isHandClip("dwh-clip-hoist"));
});

test("the Teton film is borrowed, not free: each asset a bank build makes from it counts against the borrowed cap", () => {
  const teton = BANK_TOPICS.find((t) => t.id === "teton-dam");
  const assets = clipAssets(teton).filter((a) => a.id.startsWith("tet-clip-"));
  assert.equal(assets.length, 21);
  for (const a of assets) {
    const built = { ...a, width: 640, height: 480 };
    assert.ok(qualityOk(built) && bankLicenceSafe(built), a.id);
    const result = bankMediaResult(built, { topic: teton.id });
    const rights = classifyLicense(result);
    assert.equal(rights.licenseId, "QUOTED", a.id);
    assert.ok(rights.allowed && FREE_LICENCES.includes(rights.licenseId) && isBorrowed({ ...result, rights }), a.id);
    assert.match(String(result.creator), /KUTV/);
  }
  assert.equal(bankLicenceSafe({ id: "some-photo", licence: "QUOTED" }), false);
});

test("the Chemical Safety Board's animation and drawings wait for its written yes: listed, but no bank and no film takes them", () => {
  const dwh = BANK_TOPICS.find((t) => t.id === "deepwater-horizon");
  assert.equal(TOPIC_CLIPS["deepwater-horizon"].filter((c) => rightsOpen(c[0])).length, 20);
  assert.ok(!clipRows(dwh).some((c) => /-csb-/.test(c[0])));
  assert.equal(bankLicenceSafe({ id: "dwh-csb-shear", licence: "US-GOV-PD" }), false);
  assert.equal(bankLicenceSafe({ id: "topic-bank:deepwater-horizon:dwh-clip-csb-mud", licence: "PUBLIC-DOMAIN" }), false);
  assert.equal(bankLicenceSafe({ id: "dwh-jit-shoe", licence: "US-GOV-PD" }), true);
});
