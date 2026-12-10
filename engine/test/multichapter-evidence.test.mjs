import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { reviewRun } from "../src/bossism.mjs";
import { chapterOfScene, filmEvidence, plannedPictureShots, verifyEvidence } from "../src/media-evidence.mjs";
import { main } from "../../render/release-gate.mjs";

/**
 * M3/M6, multi-chapter evidence completeness: a documentary cannot pass or be released when the
 * visual evidence of even one required chapter is missing, incomplete, duplicated or inconsistent.
 * Local only: no paid API, no network.
 */

const CHAPTERS = Object.freeze([
  { id: "C1", title: "The pit", firstScene: "SC0001", lastScene: "SC0004" },
  { id: "C2", title: "The inquiry", firstScene: "SC0005", lastScene: "SC0008" },
]);

/** A shot plan: two picture shots in each chapter. */
function shotPlan(types = {}) {
  return {
    shots: [
      { id: "SC0001-1", scene: "SC0001", shot: 1, type: types["SC0001-1"] ?? "live-video" },
      { id: "SC0002-1", scene: "SC0002", shot: 1, type: types["SC0002-1"] ?? "archival-video" },
      { id: "SC0005-1", scene: "SC0005", shot: 1, type: types["SC0005-1"] ?? "photo-2.5D" },
      { id: "SC0006-1", scene: "SC0006", shot: 1, type: types["SC0006-1"] ?? "live-video" },
    ],
  };
}

/** One media record with a complete, verified pick. */
function row(scene, shot, o = {}) {
  const licenceId = o.licenceId ?? "CC0-1.0";
  const pick = o.noPick
    ? undefined
    : {
      id: `p-${scene}-${shot}`,
      source: "wikimedia",
      sourcePageUrl: `https://commons.wikimedia.org/wiki/File:${scene}-${shot}.jpg`,
      mediaUrl: `https://upload.wikimedia.org/${scene}-${shot}.jpg`,
      ...(o.pick ?? {}),
      licence: { licenseId: licenceId, licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/", ...(o.licence ?? {}) },
    };
  return {
    scene,
    shot,
    status: o.status ?? "found",
    review: o.review ?? "fit",
    why: o.why ?? { vision: { best: 0.82, reason: "the picture shows the sentence" } },
    ...(pick ? { pick } : {}),
  };
}

/** A complete chapter: one record for each of its picture shots. */
function chapterRows(chapter) {
  return (chapter === "C1" ? [["SC0001", 1], ["SC0002", 1]] : [["SC0005", 1], ["SC0006", 1]]).map(([s, n]) => row(s, n));
}

function completeMedia() {
  return { C1: { chapter: "C1", shots: chapterRows("C1") }, C2: { chapter: "C2", shots: chapterRows("C2") } };
}

/** A store over run files, for Bossism.reviewRun. */
function store(files) {
  const m = new Map(Object.entries(files));
  return { get: async (/** @type {string} */ k) => m.get(k) ?? null, put: async (/** @type {string} */ k, /** @type {string} */ v) => { m.set(k, v); } };
}

/** The files reviewRun needs to judge the pictures, and nothing more. */
function runFiles(media) {
  return {
    "s3-chapters.json": JSON.stringify(CHAPTERS),
    "shots.json": JSON.stringify(shotPlan()),
    ...Object.fromEntries(Object.entries(media).map(([id, doc]) => [`media-${id}.json`, JSON.stringify(doc)])),
  };
}

const FILM = { id: "f-evidence", topic: "The old mill", durationSeconds: 600, versionId: "en-US", formatId: null };

/** The visual gate of a review. @param {Awaited<ReturnType<typeof reviewRun>>} review */
const visual = (review) => /** @type {any} */ (review.gates.find((g) => g.id === "visual"));
/** @param {Awaited<ReturnType<typeof reviewRun>>} review @param {string} code */
const finding = (review, code) => visual(review).findings.filter((/** @type {any} */ f) => f.code === code);

test("the plan assigns every picture shot to a chapter, and designed shots need no stock", () => {
  assert.equal(chapterOfScene("SC0005", CHAPTERS), "C2");
  assert.equal(chapterOfScene("SC0099", CHAPTERS), null, "a scene outside every range is unplaced");
  const plan = plannedPictureShots(CHAPTERS, shotPlan({ "SC0005-1": "kinetic-type" }));
  assert.deepEqual(plan?.byChapter.get("C1")?.map((x) => x.id), ["SC0001-1", "SC0002-1"]);
  assert.deepEqual(plan?.byChapter.get("C2")?.map((x) => x.id), ["SC0006-1"], "a kinetic card is drawn, not searched");
  assert.deepEqual(plan?.designed.get("C2")?.map((x) => x.id), ["SC0005-1"]);
});

test("1. two chapters with complete evidence pass", () => {
  const proof = filmEvidence({ chapters: CHAPTERS, shotPlan: shotPlan(), media: completeMedia() });
  assert.equal(proof.status, "PASS");
  assert.deepEqual(proof.findings, []);
  assert.deepEqual([proof.totals.expected, proof.totals.placed, proof.totals.verified], [4, 4, 4]);
  assert.deepEqual(Object.keys(proof.byChapter), ["C1", "C2"]);
  assert.deepEqual(proof.byChapter.C2.expected, 2);
});

test("2. chapter 1 complete, chapter 2 media file missing is BLOCKED", () => {
  const proof = filmEvidence({ chapters: CHAPTERS, shotPlan: shotPlan(), media: { C1: completeMedia().C1 } });
  assert.equal(proof.status, "BLOCKED");
  const f = proof.findings.find((x) => x.code === "visual.chapterNoMedia");
  assert.deepEqual([f?.chapter, f?.expected], ["C2", 2]);
  assert.equal(proof.totals.missingRecords, 2);
});

test("3. chapter 2 missing from the film-level file is BLOCKED, even when its totals look fine", () => {
  const full = filmEvidence({ chapters: CHAPTERS, shotPlan: shotPlan(), media: completeMedia() });
  // A file written for chapter 1 only: its own totals say two required shots, and it claims to pass.
  const partial = { ...full, status: "PASS", shots: full.shots.filter((s) => s.chapter === "C1"), totals: { ...full.totals, expected: 2, shots: 2, placed: 2, verified: 2 } };
  const check = verifyEvidence(partial);
  assert.equal(check.status, "BLOCKED");
  assert.ok(check.findings.some((f) => f.code === "visual.shotMissing" && f.chapter === "C2"));
});

test("4. a required picture shot missing from its media records is BLOCKED", () => {
  const media = completeMedia();
  media.C2.shots = media.C2.shots.filter((r) => r.scene !== "SC0006");
  const proof = filmEvidence({ chapters: CHAPTERS, shotPlan: shotPlan(), media });
  assert.equal(proof.status, "BLOCKED");
  assert.deepEqual(proof.findings.find((f) => f.code === "visual.shotMissing")?.shots, ["SC0006-1"]);
});

test("5. a duplicate shot ID is BLOCKED", () => {
  const media = completeMedia();
  media.C1.shots.push(row("SC0001", 1));
  const proof = filmEvidence({ chapters: CHAPTERS, shotPlan: shotPlan(), media });
  assert.equal(proof.status, "BLOCKED");
  assert.deepEqual(proof.findings.find((f) => f.code === "visual.shotDuplicate")?.shots, ["SC0001-1"]);
  assert.equal(proof.byChapter.C1.duplicate, 1);
});

test("6. an extra, unplanned shot ID is reported and rejected", () => {
  const media = completeMedia();
  media.C1.shots.push(row("SC0003", 7));
  const proof = filmEvidence({ chapters: CHAPTERS, shotPlan: shotPlan(), media });
  assert.equal(proof.status, "BLOCKED");
  const f = proof.findings.find((x) => x.code === "visual.shotUnplanned");
  assert.deepEqual([f?.chapter, f?.shots], ["C1", ["SC0003-7"]]);
});

test("7. zero measured shots while the plan expects pictures is BLOCKED", () => {
  const proof = filmEvidence({ chapters: CHAPTERS, shotPlan: shotPlan(), media: { C1: { chapter: "C1", shots: [] }, C2: { chapter: "C2", shots: [] } } });
  assert.equal(proof.status, "BLOCKED");
  assert.equal(proof.totals.placed, 0);
  assert.equal(proof.totals.missingRecords, 4);
  // The old "a file exists with counts" check would have passed a document with placed 0 in one place;
  // the release gate must now refuse it.
  const check = verifyEvidence({ totals: { placed: 0 }, lines: [] });
  assert.equal(check.status, "BLOCKED");
});

test("8. a designed-only chapter is classified, not treated as missing stock", () => {
  const designed = shotPlan({ "SC0005-1": "kinetic-type", "SC0006-1": "map" });
  const media = completeMedia();
  delete /** @type {any} */ (media).C2;
  const proof = filmEvidence({ chapters: CHAPTERS, shotPlan: designed, media });
  assert.equal(proof.status, "PASS", "a chapter with no picture shot needs no media file");
  assert.deepEqual([proof.byChapter.C2.expected, proof.byChapter.C2.designed], [0, 2]);
  assert.deepEqual(proof.findings, []);
});

test("9. a valid chapter plus one chapter with an incomplete licence is FAIL, not PASS", () => {
  const media = completeMedia();
  media.C2.shots[0] = row("SC0005", 1, { licenceId: "CC-BY" }); // a credit is required, and none is recorded
  const proof = filmEvidence({ chapters: CHAPTERS, shotPlan: shotPlan(), media });
  assert.equal(proof.status, "FAIL");
  const f = proof.findings.find((x) => x.code === "visual.licence");
  assert.deepEqual([f?.chapter, f?.count], ["C2", 1]);
  const check = verifyEvidence({ plan: proof.plan, totals: proof.totals, shots: proof.shots });
  assert.equal(check.status, "FAIL", "the independent check reads the same failure from the records");
});

test("10. rebuilding the film evidence twice is consistent and keeps earlier chapters", () => {
  const media = completeMedia();
  const first = filmEvidence({ chapters: CHAPTERS, shotPlan: shotPlan(), media });
  const second = filmEvidence({ chapters: CHAPTERS, shotPlan: shotPlan(), media });
  assert.equal(first.status, "PASS");
  assert.equal(JSON.stringify(first), JSON.stringify(second), "the same inputs give the same file");
  // Rebuilding chapter 2 does not lose chapter 1: both are read from their own media files.
  const rebuilt = filmEvidence({ chapters: CHAPTERS, shotPlan: shotPlan(), media: { ...media, C2: { chapter: "C2", shots: chapterRows("C2") } } });
  assert.deepEqual(rebuilt.byChapter.C1, first.byChapter.C1);
  assert.equal(rebuilt.totals.expected, 4);
});

test("Bossism.reviewRun blocks when one required chapter has no media file", async () => {
  const review = await reviewRun({ store: store(runFiles({ C1: completeMedia().C1 })), film: FILM });
  assert.equal(visual(review).verdict, "block");
  assert.equal(visual(review).status, "BLOCKED");
  assert.equal(finding(review, "visual.chapterNoMedia").length, 1);
  assert.match(finding(review, "visual.chapterNoMedia")[0].message.en, /C2: its media file is missing; 2 required picture shot/);
  assert.ok(review.release.blockedBy.includes("visual"));
});

test("Bossism.reviewRun blocks a missing or duplicated shot record and reports an unplanned one", async () => {
  const media = completeMedia();
  media.C1.shots.push(row("SC0001", 1));
  media.C2.shots.push(row("SC0008", 3));
  media.C2.shots = media.C2.shots.filter((r) => r.scene !== "SC0006");
  const review = await reviewRun({ store: store(runFiles(media)), film: FILM });
  assert.equal(visual(review).status, "BLOCKED");
  assert.equal(finding(review, "visual.shotDuplicate").length, 1);
  assert.deepEqual(finding(review, "visual.shotMissing").map((f) => f.message.en), ["C2: 1 required picture shot(s) have no media record."]);
  assert.equal(finding(review, "visual.shotUnplanned").length, 1);
});

test("Bossism.reviewRun and the independent gate agree: PASS, FAIL and BLOCKED", async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-evidence-"));
  try {
    const write = (/** @type {string} */ name, /** @type {any} */ doc) => { const p = join(dir, name); writeFileSync(p, JSON.stringify(doc)); return p; };
    /** @param {string} file */
    const gate = async (file) => { /** @type {string[]} */ const out = []; const code = await main(["--evidence", file], { print: (l) => out.push(l) }); return { code, out: out.join("\n") }; };

    const pass = filmEvidence({ chapters: CHAPTERS, shotPlan: shotPlan(), media: completeMedia() });
    const passGate = await gate(write("pass.json", pass));
    assert.equal(passGate.code, 0, passGate.out);
    assert.match(passGate.out, /Pictures: 4 of 4 placed shots are verified/);

    const review = await reviewRun({ store: store(runFiles(completeMedia())), film: FILM });
    assert.equal(visual(review).status, "PASS", "Bossism agrees on the same film");
    assert.ok(!review.release.blockedBy.includes("visual"), "a complete chapter set does not block the pictures");

    const media = completeMedia();
    media.C1.shots = media.C1.shots.filter((r) => r.scene !== "SC0002");
    const blocked = filmEvidence({ chapters: CHAPTERS, shotPlan: shotPlan(), media });
    assert.equal(blocked.status, "BLOCKED");
    const blockedGate = await gate(write("blocked.json", blocked));
    assert.equal(blockedGate.code, 1);
    assert.match(blockedGate.out, /the evidence is incomplete, so nothing is proven/);

    const fail = filmEvidence({ chapters: CHAPTERS, shotPlan: shotPlan(), media: { ...completeMedia(), C1: { chapter: "C1", shots: chapterRows("C1").map((r, i) => (i === 0 ? row("SC0001", 1, { review: "unreviewed", why: {} }) : r)) } } });
    assert.equal(fail.status, "FAIL");
    const failGate = await gate(write("fail.json", fail));
    assert.equal(failGate.code, 1);
    assert.match(failGate.out, /failed verification/);

    // A hand-edited file that claims PASS while its records disagree is refused.
    const tampered = { ...pass, totals: { ...pass.totals, verified: 4, placed: 4, expected: 9 } };
    assert.equal(verifyEvidence(tampered).status, "BLOCKED");
    assert.equal((await gate(write("tampered.json", tampered))).code, 1);

    // An empty document, and the old counts-only shape, are blocked: a file is not a measurement.
    assert.equal((await gate(write("empty.json", {}))).code, 1);
    assert.equal((await gate(write("counts.json", { totals: { placed: 3, verified: 3 }, lines: [] }))).code, 1);

    const one = filmEvidence({ chapters: [CHAPTERS[0]], shotPlan: { shots: shotPlan().shots.slice(0, 2) }, media: { C1: completeMedia().C1 } });
    assert.equal(one.status, "PASS", "a one-chapter film is complete on its own plan");
    assert.equal(readFileSync(write("one.json", one), "utf8").length > 0, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a required shot whose record holds no picture is BLOCKED, not passed as placed evidence", async () => {
  // The media step can write a record that says "missing" or "no-query". That record is not a picture: the
  // shot is still a hole, however few of the film's shots it is (the old share threshold let 1 in 20 through).
  for (const status of ["missing", "no-query"]) {
    const media = completeMedia();
    media.C2.shots[1] = { scene: "SC0006", shot: 1, status };
    const proof = filmEvidence({ chapters: CHAPTERS, shotPlan: shotPlan(), media });
    assert.equal(proof.status, "BLOCKED", `${status} record is not a picture`);
    const f = proof.findings.find((x) => x.code === "visual.shotNoPicture");
    assert.deepEqual([f?.chapter, f?.count, f?.shots], ["C2", 1, ["SC0006-1"]]);
    assert.equal(proof.totals.placed, 3);
    assert.equal(proof.totals.missing, 1);
    // The independent file check reads the same hole, even though the record exists and the totals agree.
    const check = verifyEvidence({ plan: proof.plan, totals: proof.totals, shots: proof.shots });
    assert.equal(check.status, "BLOCKED");
    assert.ok(check.findings.some((x) => x.code === "visual.shotNoPicture" && x.chapter === "C2"));
  }
  const media = completeMedia();
  media.C1.shots[0] = { scene: "SC0001", shot: 1, status: "missing" };
  const review = await reviewRun({ store: store(runFiles(media)), film: FILM });
  assert.equal(visual(review).status, "BLOCKED");
  assert.equal(finding(review, "visual.shotNoPicture").length, 1);
  assert.ok(review.release.blockedBy.includes("visual"));
});

test("a written evidence file cannot hide a chapter or hang a shot off an unknown one", async () => {
  const full = filmEvidence({ chapters: CHAPTERS, shotPlan: shotPlan(), media: completeMedia() });
  // Its own chapter list drops C2, but its plan still asks for C2's pictures: that is an unplaced shot, not
  // "no picture shots, nothing to check".
  const hidden = { ...full, plan: { ...full.plan, chapters: full.plan.chapters.filter((c) => c.chapter !== "C2") } };
  const a = verifyEvidence(hidden);
  assert.equal(a.status, "BLOCKED");
  assert.equal(a.findings.find((f) => f.code === "visual.shotUnplaced")?.count, 2);
  // A record that names a chapter the file does not list is refused, not silently dropped.
  const stray = { ...full, shots: full.shots.map((r, i) => (i === 0 ? { ...r, chapter: "C9" } : r)) };
  const b = verifyEvidence(stray);
  assert.equal(b.status, "BLOCKED");
  assert.deepEqual(b.findings.find((f) => f.code === "evidence.unknownChapter")?.chapters, "C9");
  // The written file is the one a hand edit could bend: the gate refuses both.
  const dir = mkdtempSync(join(tmpdir(), "zupona-evidence-"));
  try {
    for (const [name, doc] of [["hidden.json", hidden], ["stray.json", stray]]) {
      const file = join(dir, name);
      writeFileSync(file, JSON.stringify(doc));
      /** @type {string[]} */ const out = [];
      assert.equal(await main(["--evidence", file], { print: (l) => out.push(l) }), 1, name);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a film whose plan has no picture shots is NOT APPLICABLE, never a silent pass", () => {
  const designed = shotPlan({ "SC0001-1": "kinetic-type", "SC0002-1": "counter", "SC0005-1": "map", "SC0006-1": "chart" });
  const proof = filmEvidence({ chapters: CHAPTERS, shotPlan: designed, media: {} });
  assert.equal(proof.status, "NOT APPLICABLE");
  assert.equal(proof.totals.expected, 0);
  assert.equal(proof.totals.designed, 4);
});

test("an empty evidence list or a missing plan is never read as zero problems", () => {
  assert.equal(filmEvidence({ chapters: CHAPTERS, shotPlan: null, media: {} }).status, "BLOCKED");
  assert.equal(filmEvidence({ chapters: [], shotPlan: shotPlan(), media: {} }).status, "BLOCKED");
  assert.equal(filmEvidence({ chapters: CHAPTERS, shotPlan: { shots: [] }, media: {} }).status, "BLOCKED");
  // A shot outside every chapter range cannot be counted as evidence.
  const stray = { shots: [...shotPlan().shots, { id: "SC0099-1", scene: "SC0099", shot: 1, type: "live-video" }] };
  const proof = filmEvidence({ chapters: CHAPTERS, shotPlan: stray, media: completeMedia() });
  assert.equal(proof.status, "BLOCKED");
  assert.deepEqual(proof.findings.find((f) => f.code === "visual.shotUnplaced")?.shots, ["SC0099-1"]);
});
