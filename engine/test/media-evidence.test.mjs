import test from "node:test";
import assert from "node:assert/strict";
import { MATCH_FLOOR, eraEvidence, mediaEvidence, placeEvidence, reviewEvidence, rightsEvidence, shotEvidence } from "../src/media-evidence.mjs";

/** A placed pick with a free licence record. @param {Record<string, any>} [over] */
const row = (over = {}) => ({
  scene: "SC0001",
  shot: 1,
  status: "found",
  review: "eyes",
  description: "the walkway falls",
  pick: {
    id: "wikimedia:1",
    source: "wikimedia",
    mediaUrl: "https://upload.wikimedia.org/x/walkway.jpg",
    sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Walkway.jpg",
    licence: { licenseId: "PUBLIC-DOMAIN", licenseUrl: "https://creativecommons.org/publicdomain/mark/1.0/", creator: "Ann" },
  },
  why: { by: "OpenCLIP ViT-B-32", vision: { best: 8, scored: 3 }, score: { place: 0.71, era: 0.66 }, critic: { fits: true, by: "groq", why: "shows the walkway" } },
  ...over,
});

test("a picture is verified only when a recorded verdict says it shows the line", () => {
  assert.equal(reviewEvidence(row()).verdict, "VERIFIED");
  // The word alone is not proof: the picker once wrote "eyes" even when the eyes had stopped answering.
  assert.equal(reviewEvidence(row({ why: { by: "OpenCLIP" } })).verdict, "UNREVIEWED");
  assert.equal(reviewEvidence(row({ review: "unreviewed", why: {} })).verdict, "UNREVIEWED");
  assert.equal(reviewEvidence(row({ review: "bank", why: { by: "topic bank" } })).verdict, "UNREVIEWED", "a bank picture with no verdict is not checked");
  assert.equal(reviewEvidence(row({ review: "held", why: {} })).verdict, "UNREVIEWED");
  assert.equal(reviewEvidence(row({ review: "none-fit", why: { critic: { fits: false, why: "a different bridge" } } })).verdict, "REJECTED");
  assert.equal(reviewEvidence(row({ review: "eyes", why: { vision: { best: 8 }, critic: { fits: false, why: "another event" } } })).verdict, "REJECTED", "the critic's refusal wins over a score");
  assert.equal(reviewEvidence({ scene: "SC0002", shot: 1, status: "missing" }).verdict, "NO_MEDIA");
  assert.equal(reviewEvidence(row({ review: "fit", why: {} })).verdict, "VERIFIED", "the studio's footage judge answered");
  assert.equal(reviewEvidence(row({ review: "text", why: {} })).verdict, "VERIFIED");
  assert.equal(reviewEvidence(row({ status: "illustration", review: "illustration" })).verdict, "VERIFIED", "a labelled illustration is not a real claim about the line");
});

test("a licence is free only with a known free id, a source page and the asset itself", () => {
  assert.equal(rightsEvidence(row().pick).verdict, "FREE");
  assert.equal(rightsEvidence(row().pick).licenseUrl, "https://creativecommons.org/publicdomain/mark/1.0/");
  // An unknown licence is never accepted silently.
  const unknown = row().pick;
  unknown.licence = { licenseId: "UNKNOWN", name: "could not be confirmed" };
  assert.equal(rightsEvidence(unknown).verdict, "NOT_FREE");
  assert.equal(rightsEvidence({ ...row().pick, licence: null }).verdict, "NOT_FREE");
  // A search-result page is not proof of the file: the asset URL must exist too.
  const noAsset = rightsEvidence({ ...row().pick, mediaUrl: null, previewUrl: null });
  assert.equal(noAsset.verdict, "INCOMPLETE");
  assert.deepEqual(noAsset.missing, ["asset URL"]);
  const noPage = rightsEvidence({ ...row().pick, sourcePageUrl: null });
  assert.equal(noPage.verdict, "INCOMPLETE");
  assert.deepEqual(noPage.missing, ["source page"]);
  // CC BY needs the creator on record, or the film cannot credit it.
  const noCreator = rightsEvidence({ ...row().pick, creator: null, licence: { licenseId: "CC-BY" } });
  assert.equal(noCreator.verdict, "INCOMPLETE");
  assert.deepEqual(noCreator.missing, ["creator (a credit is required)"]);
});

test("place and era are measured, and a historical shot that reads as modern is a mismatch", () => {
  assert.deepEqual(placeEvidence({ score: { place: 0.8 } }), { verdict: "AGREE", score: 0.8, level: "country", name: null, countryScore: 0.8 });
  assert.deepEqual(placeEvidence({ score: { place: 0.2 } }), { verdict: "UNKNOWN", score: 0.2, level: "country", name: null, countryScore: 0.2 });
  assert.deepEqual(placeEvidence({}), { verdict: "UNKNOWN", score: null, level: "country", name: null, countryScore: null });
  assert.equal(eraEvidence({ score: { era: 0.9 } }, false).verdict, "AGREE", "a modern scene has no era to break");
  assert.equal(eraEvidence({ score: { era: 0.9 } }, true).verdict, "AGREE");
  assert.equal(eraEvidence({ score: { era: MATCH_FLOOR - 0.2 } }, true).verdict, "MISMATCH", "the modern prompt won a historical shot");
  assert.equal(eraEvidence({}, true).verdict, "UNKNOWN", "no measurement is unknown, never a pass");
});

test("a film that names a city needs the city measured; the country alone does not prove it", () => {
  const measured = placeEvidence({ placeLevel: "city", placeName: "Bengaluru", score: { place: 0.8, city: 0.62 }, city: 0.62 });
  assert.equal(measured.level, "city");
  assert.equal(measured.name, "Bengaluru");
  assert.equal(measured.verdict, "AGREE");
  assert.equal(measured.countryScore, 0.8);
  assert.equal(placeEvidence({ placeLevel: "city", score: { place: 0.8 }, city: 0.2 }).verdict, "UNKNOWN", "the country prompt won: the city is unproven");
  assert.equal(placeEvidence({ placeLevel: "city", score: { place: 0.8 } }).verdict, "UNKNOWN", "a city with no city measurement is unknown, never the country's answer");
});

test("the summary counts every shot with its denominator, and a missing picture is not a pass", () => {
  const evidence = mediaEvidence([
    { chapter: "C1", shots: [row(), row({ shot: 2, review: "unreviewed", why: {} }), { scene: "SC0002", shot: 1, status: "missing" }] },
    { chapter: "C2", shots: [row({ scene: "SC0003", historic: true, review: "none-fit", why: { critic: { fits: false } } })] },
  ]);
  assert.equal(evidence.totals.shots, 4);
  assert.equal(evidence.totals.placed, 3);
  assert.equal(evidence.totals.missing, 1);
  assert.equal(evidence.totals.verified, 1, "only the shot with a real verdict and a complete licence counts");
  assert.equal(evidence.totals.unreviewed, 1);
  assert.equal(evidence.totals.rejected, 1);
  assert.equal(evidence.byChapter.C1.shots, 3);
  assert.equal(evidence.byChapter.C2.eraMismatch, 0);
  assert.match(evidence.lines[0], /C1: 1 of 2 placed shot\(s\) verified \(1 unreviewed/);
});

test("an era mismatch and an incomplete licence are named on the shot, not rounded to verified", () => {
  const historic = shotEvidence(row({ historic: true, why: { vision: { best: 9 }, score: { place: 0.9, era: 0.1 } } }), { historic: true });
  assert.equal(historic.review.verdict, "VERIFIED");
  assert.equal(historic.era.verdict, "MISMATCH");
  assert.equal(historic.verified, false);
  assert.deepEqual(historic.problems, ["era-mismatch"]);
  assert.equal(historic.source.mediaId, "wikimedia:1");
  assert.equal(historic.source.provider, "wikimedia");
  assert.equal(historic.source.query, null);

  const incomplete = shotEvidence(row({ pick: { ...row().pick, sourcePageUrl: null } }));
  assert.equal(incomplete.verified, false);
  assert.deepEqual(incomplete.problems, ["rights-incomplete"]);

  const clean = shotEvidence(row());
  assert.equal(clean.verified, true);
  assert.deepEqual(clean.problems, []);
  assert.deepEqual(clean.source, {
    mediaId: "wikimedia:1",
    provider: "wikimedia",
    pageUrl: "https://commons.wikimedia.org/wiki/File:Walkway.jpg",
    assetUrl: "https://upload.wikimedia.org/x/walkway.jpg",
    creator: "Ann",
    checksum: null,
    query: null,
  });

  // rank.py hashes the downloaded bytes; the evidence names the picture it looked at, not only its URL.
  const hashed = shotEvidence(row({ pick: { ...row().pick, checksum: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08" } }));
  assert.equal(hashed.source.checksum, "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08");
});
