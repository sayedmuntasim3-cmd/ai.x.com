import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { GATES_VERSION } from "../engine/src/bossism.mjs";
import { filmEvidence } from "../engine/src/media-evidence.mjs";
import { main, probeSeconds } from "./release-gate.mjs";

const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const blocked = { at: "2026-01-01T00:00:00.000Z", gatesVersion: GATES_VERSION, gates: [{ id: "research", verdict: "block" }, { id: "visual", verdict: "pass" }], release: { allowed: false, blockedBy: ["research"], message: { code: "release.blocked", params: { gates: "research" } } } };

/** @param {Record<string, unknown>} files */
function fakeStudio(files) {
  /** @type {string[]} */
  const asked = [];
  const fetch = /** @type {typeof globalThis.fetch} */ (async (url) => {
    asked.push(String(url));
    const name = String(url).split("/files/")[1];
    return name in files ? Response.json(files[name]) : new Response("Not found", { status: 404 });
  });
  return { fetch, asked };
}

test("before rendering: a blocked film stops the render, in both languages; an owner approval clears it", async () => {
  /** @type {string[]} */
  const out = [];
  const studio = fakeStudio({ "review.json": blocked });
  assert.equal(await main(["--api", "https://ai.zupona.com", "--id", ID], { fetch: studio.fetch, print: (l) => out.push(l) }), 1);
  assert.equal(studio.asked[0], `https://ai.zupona.com/api/films/${ID}/files/review.json`);
  assert.match(out.join("\n"), /Research: blocked\.\nরিসার্চ: আটকে দেওয়া হয়েছে।/);
  assert.match(out.join("\n"), /Release blocked by: Research/);

  out.length = 0;
  const approved = fakeStudio({ "review.json": blocked, "decisions.json": [{ actor: "owner", action: "release-override", at: "2026-02-01T00:00:00.000Z" }] });
  assert.equal(await main(["--api", "https://ai.zupona.com", "--id", ID], { fetch: approved.fetch, print: (l) => out.push(l) }), 0);
  assert.match(out.join("\n"), /Cleared by the owner's approval/);

  out.length = 0;
  const old = { ...blocked, gatesVersion: undefined, release: { allowed: true, blockedBy: [], message: { code: "release.allowed" } } };
  assert.equal(await main(["--api", "https://ai.zupona.com", "--id", ID], { fetch: fakeStudio({ "review.json": old }).fetch, print: (l) => out.push(l) }), 1, "a review by older gates clears nothing");
  assert.match(out.join("\n"), /older version of the checks/);

  out.length = 0;
  assert.equal(await main(["--api", "https://ai.zupona.com", "--id", ID], { fetch: fakeStudio({}).fetch, print: (l) => out.push(l) }), 1, "no review is no clearance");
  assert.equal(await main(["--api", "https://ai.zupona.com", "--id", "../etc"], { print: () => {} }), 1);
});

test("before publishing: the master is measured with ffprobe and compared with the film it should be", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-gate-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const mp4 = join(dir, `${ID}.mp4`);
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=black:s=160x90:d=2", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", "2", "-shortest", "-c:v", "libx264", "-c:a", "aac", mp4]);
  const seconds = await probeSeconds(mp4);
  assert.ok(seconds !== null && Math.abs(seconds - 2) < 0.2, `measured ${seconds}`);
  const report = join(dir, `${ID}.report.json`);
  const good = { durationSeconds: 2, narratedScenes: 0, voicedScenes: 0, master: { integratedLufs: null, truePeakDbtp: -3, black: [] }, warnings: [] };
  writeFileSync(report, JSON.stringify(good));
  assert.equal(await main(["--report", report, "--file", mp4], { print: () => {} }), 0);
  const written = JSON.parse(readFileSync(join(dir, `${ID}.master-gate.json`), "utf8"));
  assert.equal(written.verdict, "pass");
  assert.deepEqual(written.blockedBy, []);
  assert.equal(written.status, "released", "a film that passed says so in its own record");
  assert.ok(Math.abs(written.measuredSeconds - 2) < 0.2, "the gate records what it measured");

  writeFileSync(report, JSON.stringify({ ...good, durationSeconds: 600 }));
  /** @type {string[]} */
  const out = [];
  assert.equal(await main(["--report", report, "--file", mp4], { print: (l) => out.push(l) }), 1, "a 2-second file is not a 10-minute film, whatever the report says");
  assert.match(out.join("\n"), /The master runs 2 s; the film should run 600 s\./);
  assert.match(out.join("\n"), /DRAFT for inspection, never a released documentary/, "a failed film is called a draft, not a released film");
  assert.match(out.join("\n"), /খসড়া/, "and says the same in Bengali");
  assert.equal(JSON.parse(readFileSync(join(dir, `${ID}.master-gate.json`), "utf8")).status, "draft");
  assert.equal(await main(["--report", join(dir, "missing.report.json")], { print: () => {} }), 1, "no report, no release");
});

test("the predicted holding curve blocks a film below the floor, with its numbers in both languages", async () => {
  const dir = mkdtempSync(join(tmpdir(), "gate-hold-"));
  try {
    const cleared = { at: "2026-01-01T00:00:00.000Z", gatesVersion: GATES_VERSION, gates: [{ id: "research", verdict: "pass" }], release: { allowed: true, blockedBy: [], message: { code: "release.allowed" } } };
    writeFileSync(join(dir, "review.json"), JSON.stringify(cleared));
    writeFileSync(join(dir, "hold.json"), JSON.stringify({ ok: false, first30: 55, midpoint: 41, target: { first30: 70, midpoint: 50 }, points: [] }));
    /** @type {string[]} */
    const out = [];
    assert.equal(await main(["--run", dir], { print: (l) => out.push(l) }), 1, "a film below the floor does not go out");
    assert.match(out.join("\n"), /55/);
    assert.match(out.join("\n"), /আনুমানিক ধরে-রাখা সর্বনিম্নের নিচে/, "the reason reads in Bengali too");

    // The same film with a curve above the floor is cleared.
    writeFileSync(join(dir, "hold.json"), JSON.stringify({ ok: true, first30: 82, midpoint: 66, target: { first30: 70, midpoint: 50 }, points: [] }));
    out.length = 0;
    assert.equal(await main(["--run", dir], { print: (l) => out.push(l) }), 0);
    assert.match(out.join("\n"), /82/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("box 10: a measured sound-sync miss beside the report holds the film, in both languages", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "gate-sound-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const mp4 = join(dir, `${ID}.mp4`);
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=black:s=160x90:d=2", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", "2", "-shortest", "-c:v", "libx264", "-c:a", "aac", mp4]);
  const report = join(dir, `${ID}.report.json`);
  writeFileSync(report, JSON.stringify({ durationSeconds: 2, narratedScenes: 0, voicedScenes: 0, master: { integratedLufs: null, truePeakDbtp: -3, black: [] }, warnings: [] }));
  /** @type {string[]} */
  const out = [];
  writeFileSync(join(dir, `${ID}.sound-score.json`), JSON.stringify({ score: 6.1, gate: { ok: false, problems: ["sync: 1 graphic number(s) off by more than 0.3 s"] } }));
  assert.equal(await main(["--report", report, "--file", mp4], { print: (l) => out.push(l) }), 1);
  assert.match(out.join("\n"), /The sound is held: sync: 1 graphic number\(s\) off by more than 0.3 s/);
  assert.match(out.join("\n"), /সাউন্ড আটকে আছে/);
  const draft = JSON.parse(readFileSync(join(dir, `${ID}.master-gate.json`), "utf8"));
  assert.equal(draft.verdict, "pass");
  assert.equal(draft.status, "draft");
  assert.deepEqual(draft.blockedBy, ["sound"]);
  writeFileSync(join(dir, `${ID}.sound-score.json`), JSON.stringify({ score: 9.4, gate: { ok: true, problems: [] } }));
  assert.equal(await main(["--report", report, "--file", mp4], { print: () => {} }), 0);
});

test("the pictures: a missing evidence file blocks, an unverified pick blocks, a fully verified film passes", async () => {
  const dir = mkdtempSync(join(tmpdir(), "gate-evidence-"));
  try {
    /** @type {string[]} */
    const out = [];
    assert.equal(await main(["--evidence", join(dir, "media-evidence.json")], { print: (l) => out.push(l) }), 1, "a film whose pictures were never counted has shown nothing");
    assert.match(out.join("\n"), /BLOCKED/);
    assert.match(out.join("\n"), /ব্লকড/);

    // The film's plan and its records: the gate judges the pictures against the plan, not against a total.
    const chapters = [{ id: "C1", firstScene: "SC0001", lastScene: "SC0002" }];
    const shotPlan = { shots: [
      { id: "SC0001-1", scene: "SC0001", shot: 1, type: "live-video" },
      { id: "SC0002-1", scene: "SC0002", shot: 1, type: "photo-2.5D" },
    ] };
    const pick = { id: "p1", source: "wikimedia", sourcePageUrl: "https://commons.wikimedia.org/wiki/File:A.jpg", mediaUrl: "https://upload.wikimedia.org/A.jpg", licence: { licenseId: "CC0-1.0" } };
    const good = { scene: "SC0001", shot: 1, status: "found", review: "fit", why: { vision: { best: 0.8 } }, pick };
    const unreviewed = { scene: "SC0002", shot: 1, status: "found", review: "held", pick: { ...pick, id: "p2" } };
    const file = join(dir, "media-evidence.json");

    const failed = filmEvidence({ chapters, shotPlan, media: { C1: { chapter: "C1", shots: [good, unreviewed] } } });
    assert.equal(failed.status, "FAIL");
    writeFileSync(file, JSON.stringify(failed));
    out.length = 0;
    assert.equal(await main(["--evidence", file], { print: (l) => out.push(l) }), 1, "one unreviewed pick blocks the release");
    assert.match(out.join("\n"), /Pictures: 1 of 2 placed shots failed verification \(1 unreviewed/);
    assert.match(out.join("\n"), /1টি যাচাই হয়নি/);

    const passed = filmEvidence({ chapters, shotPlan, media: { C1: { chapter: "C1", shots: [good, { ...unreviewed, review: "fit" }] } } });
    assert.equal(passed.status, "PASS");
    writeFileSync(file, JSON.stringify(passed));
    assert.equal(await main(["--evidence", file], { print: () => {} }), 0, "every required picture verified: the pictures pass");

    // A file from the old shape (a total and nothing to check it against) is not a measured pass.
    writeFileSync(file, JSON.stringify({ totals: { shots: 10, placed: 9, verified: 9 }, lines: [] }));
    assert.equal(await main(["--evidence", file], { print: () => {} }), 1, "a total without a plan is not a proof");
    writeFileSync(file, JSON.stringify({ shots: [] }));
    assert.equal(await main(["--evidence", file], { print: () => {} }), 1, "no denominator, no pass");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("box 5: a film below 90% picture-to-voice match is held, with the numbers in English and Bengali", async () => {
  const ok = { at: "2026-01-01T00:00:00.000Z", gatesVersion: GATES_VERSION, gates: [{ id: "visual", verdict: "pass" }], release: { allowed: true, blockedBy: [], message: { code: "release.allowed" } } };
  /** @type {string[]} */
  const out = [];
  const low = fakeStudio({ "review.json": ok, "match-score.json": { shots: 20, matched: 17, held: 2, share: 85, floor: 90, worst5: ["1-2", "3-1"] } });
  assert.equal(await main(["--api", "https://ai.zupona.com", "--id", ID], { fetch: low.fetch, print: (l) => out.push(l) }), 1);
  assert.match(out.join("\n"), /Only 17 of 20 shots show their words \(85%\)/);
  assert.match(out.join("\n"), /ন্যূনতম 90%/);
  out.length = 0;
  const good = fakeStudio({ "review.json": ok, "match-score.json": { shots: 20, matched: 19, held: 0, share: 95, floor: 90, worst5: [] } });
  assert.equal(await main(["--api", "https://ai.zupona.com", "--id", ID], { fetch: good.fetch, print: (l) => out.push(l) }), 0);
  assert.match(out.join("\n"), /19 of 20 shots show their words \(95%/);
});

test("delivery checks both MP4 tracks even when the container has exactly the planned duration", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-tracks-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const report = join(dir, "film.report.json");
  const file = join(dir, "film.mp4");
  writeFileSync(report, JSON.stringify({ durationSeconds: 4, master: { integratedLufs: null, truePeakDbtp: -3 } }));
  const check = async () => {
    /** @type {string[]} */
    const lines = [];
    assert.equal(await main(["--report", report, "--file", file], { print: (l) => lines.push(l) }), 1);
    const gate = JSON.parse(readFileSync(join(dir, "film.master-gate.json"), "utf8"));
    assert.equal(gate.status, "draft");
    assert.equal(gate.verdict, "block");
    assert.ok(gate.findings.some((/** @type {any} */ f) => f.code === "master.tracks"));
    assert.match(lines.join(" "), /Check the MP4 tracks/);
    assert.match(lines.join(" "), /MP4 ট্র্যাক পরীক্ষা করুন/);
  };
  await check();
  writeFileSync(file, "invalid");
  await check();
  for (const [video, audio] of [[1, 4], [4, 1], [0, 4], [4, 0]]) {
    execFileSync("ffmpeg", ["-v", "error", "-y",
      ...(video ? ["-f", "lavfi", "-i", `color=s=160x90:d=${video}`] : []),
      ...(audio ? ["-f", "lavfi", "-i", `sine=duration=${audio}`] : []),
      "-c:v", "libx264", "-c:a", "aac", file]);
    assert.ok(Math.abs((await probeSeconds(file) ?? 0) - 4) < 0.1);
    await check();
  }
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=160x90:d=4",
    "-f", "lavfi", "-i", "sine=duration=4", "-c:v", "libx264", "-c:a", "aac", "-movflags", "+faststart", file]);
  assert.equal(await main(["--report", report, "--file", file], { print: () => {} }), 0);
  const bytes = readFileSync(file);
  writeFileSync(file, bytes.subarray(0, Math.floor(bytes.length / 2)));
  assert.ok(Math.abs((await probeSeconds(file) ?? 0) - 4) < 0.1, "the header still promises four seconds");
  await check();
  assert.equal(await probeSeconds(file, join(dir, "missing-ffprobe")), null);
});
