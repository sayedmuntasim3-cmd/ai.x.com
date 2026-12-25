import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { checkRemakeVoice, joinRemake, packFromRun, writeRunFromPack } from "./edit-pack.mjs";
import { changedParts, checkEditPack } from "../engine/src/edit-pack.mjs";

const ID = "11111111-2222-3333-4444-555555555555";

/** A run folder as local/voice-film.mjs leaves it (the files this script reads). */
function runFolder() {
  const dir = mkdtempSync(join(tmpdir(), "edit-pack-"));
  const pick = (/** @type {string} */ id) => ({
    id,
    source: "pexels",
    kind: "video",
    mediaUrl: `https://videos.test/${id.replace(/[^a-z0-9]/gi, "")}.mp4`,
    previewUrl: `https://images.test/${id.replace(/[^a-z0-9]/gi, "")}.jpg`,
    sourcePageUrl: `https://www.test/${id}`,
    licence: { licenseId: "PEXELS", name: "Pexels License", licenseUrl: null, attributionRequired: false, creator: null, sourcePageUrl: `https://www.test/${id}` },
  });
  writeFileSync(join(dir, "s3-chapters.json"), JSON.stringify([{ id: "C1", title: "The pit" }]));
  writeFileSync(join(dir, "s5-C1.md"), "SC0001 0:00-0:20 \nNARRATION: A mine in the desert.\nSHOTS: R3 the headframe; R3 the truck\n");
  writeFileSync(join(dir, "media-C1.json"), JSON.stringify({ chapter: "C1", shots: [
    { scene: "SC0001", shot: 1, start: 0, end: 10, status: "found", query: "headframe", pick: pick("pexels:video:1"), alternates: [], trace: [] },
    { scene: "SC0001", shot: 2, start: 10, end: 20, status: "found", query: "truck", pick: pick("pexels:video:2"), alternates: [], trace: [] },
  ] }));
  writeFileSync(join(dir, "rank-C1.json"), JSON.stringify({ shots: [
    { scene: "SC0001", shot: 1, start: 0, sentence: "A mine in the desert.", after: "pexels:video:1", top: [{ id: "pexels:video:1", previewUrl: "https://images.test/1.jpg", mediaUrl: "https://videos.test/1.mp4", licence: "PEXELS", source: "pexels" }] },
    { scene: "SC0001", shot: 2, start: 10, sentence: "A truck rolls through.", after: "pexels:video:2", top: [{ id: "pixabay:image:7", previewUrl: "https://cdn.test/7.jpg", mediaUrl: "https://cdn.test/7.mp4", licence: "PIXABAY", source: "pixabay" }] },
  ] }));
  writeFileSync(join(dir, "words.json"), JSON.stringify({ words: [
    { text: "A", start: 0.1, end: 0.2 }, { text: "mine", start: 0.2, end: 0.6 },
    { text: "A", start: 10.1, end: 10.2 }, { text: "truck", start: 10.2, end: 10.7 },
  ] }));
  writeFileSync(join(dir, "voice-report.json"), JSON.stringify({ durationSeconds: 20.4 }));
  writeFileSync(join(dir, "s4.md"), "S4 cue plan\n");
  return dir;
}

test("the pack is written from the run's own files", () => {
  const dir = runFolder();
  const pack = packFromRun(dir, { filmId: ID, parts: 2 });
  assert.equal(pack.filmId, ID);
  assert.equal(pack.seconds, 20.4);
  assert.equal(pack.shots.length, 2);
  assert.equal(pack.shots[0].words, "A mine");
  assert.equal(pack.shots[0].pick.id, "pexels:video:1");
  assert.ok(pack.shots[1].candidates.some((c) => c.id === "pixabay:image:7"));
  assert.equal(pack.script.length, 1);
  assert.ok(pack.script[0].markdown.includes("SHOTS:"));
  assert.equal(pack.score, "S4 cue plan\n");
  assert.equal(pack.words.length, 4);
  assert.equal(pack.parts.length, 2);
});

test("a re-make's run folder carries the new picture and only its own part changes", () => {
  const dir = runFolder();
  const pack = packFromRun(dir, { filmId: ID, parts: 2 });
  const swaps = [{ shotId: "SC0001-2", pick: pack.shots[1].candidates.find((c) => c.id === "pixabay:image:7") }];
  const out = mkdtempSync(join(tmpdir(), "edit-pack-run-"));
  writeRunFromPack(pack, swaps, out);
  const media = JSON.parse(readFileSync(join(out, "media-C1.json"), "utf8"));
  assert.equal(media.shots[1].pick.id, "pixabay:image:7");
  assert.equal(media.shots[1].pick.licence.licenseId, "PIXABAY");
  assert.equal(media.shots[0].pick.id, "pexels:video:1", "the other shot is untouched");
  assert.ok(readFileSync(join(out, "s5-C1.md"), "utf8").includes("SHOTS:"));
  assert.equal(JSON.parse(readFileSync(join(out, "words.json"), "utf8")).words.length, 4);
  assert.equal(readFileSync(join(out, "s4.md"), "utf8"), "S4 cue plan\n");
  assert.equal(JSON.parse(readFileSync(join(out, "s3-chapters.json"), "utf8"))[0].id, "C1");
  const plan = changedParts(pack, swaps);
  assert.deepEqual(plan.changed, [2]);
  assert.deepEqual(plan.kept, [1]);
});

const HAS_FFMPEG = spawnSync("ffmpeg", ["-version"]).status === 0 && spawnSync("ffprobe", ["-version"]).status === 0;

test("the re-make join keeps every frame: parts cut off a keyframe, the changed part replaced, a missing new part stops it", { skip: !HAS_FFMPEG }, () => {
  const dir = mkdtempSync(join(tmpdir(), "join-"));
  const ff = (/** @type {string[]} */ args) => { const r = spawnSync("ffmpeg", ["-v", "error", "-y", ...args], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); };
  // A 60-frame film, a keyframe every 25 frames; the parts are cut at frames 20 and 40, off the keyframes.
  ff(["-f", "lavfi", "-i", "testsrc=s=160x90:r=30:d=2", "-f", "lavfi", "-i", "sine=d=2", "-c:v", "libx264", "-g", "25", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", join(dir, "old.mp4")]);
  mkdirSync(join(dir, "parts"));
  ff(["-f", "lavfi", "-i", "color=c=red:s=160x90:r=30:d=0.6667", "-frames:v", "20", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", "30", "-video_track_timescale", "90000", join(dir, "parts", "part-2.mp4")]);
  const pack = { fps: 30, parts: [{ index: 1, start: 0, end: 20 / 30 }, { index: 2, start: 20 / 30, end: 40 / 30 }, { index: 3, start: 40 / 30, end: 2 }] };
  const out = join(dir, "film.mp4");
  const done = joinRemake({ old: join(dir, "old.mp4"), partsDir: join(dir, "parts"), pack, changed: [2], out });
  assert.deepEqual([done.rendered, done.reused], [1, 2]);
  const frames = spawnSync("ffprobe", ["-v", "error", "-count_frames", "-select_streams", "v", "-show_entries", "stream=nb_read_frames", "-of", "csv=p=0", out], { encoding: "utf8" }).stdout.trim();
  assert.equal(frames, "60", "no frame lost or doubled");
  const pixel = (/** @type {number} */ t) => spawnSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", out, "-frames:v", "1", "-vf", "scale=4:4,format=rgb24", "-f", "rawvideo", "-"], { encoding: "buffer" }).stdout;
  const red = pixel(1);
  assert.ok(red[0] > 200 && red[1] < 80, "the changed part shows the new picture");
  assert.ok(!(pixel(0.2)[0] > 200 && pixel(0.2)[1] < 80) && !(pixel(1.7)[0] > 200 && pixel(1.7)[1] < 80), "the untouched parts keep the old picture");
  assert.throws(() => joinRemake({ old: join(dir, "old.mp4"), partsDir: join(dir, "nothing"), pack, changed: [2], out: join(dir, "x.mp4") }), /was not rendered/);
});

test("the re-make join works with the relative paths the workflow passes (--parts parts --out out/film.mp4)", { skip: !HAS_FFMPEG }, () => {
  const dir = mkdtempSync(join(tmpdir(), "join-rel-"));
  const ff = (/** @type {string[]} */ args) => { const r = spawnSync("ffmpeg", ["-v", "error", "-y", ...args], { encoding: "utf8", cwd: dir }); assert.equal(r.status, 0, r.stderr); };
  ff(["-f", "lavfi", "-i", "testsrc=s=160x90:r=30:d=2", "-f", "lavfi", "-i", "sine=d=2", "-c:v", "libx264", "-g", "25", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", "old.mp4"]);
  mkdirSync(join(dir, "parts")); mkdirSync(join(dir, "out"));
  ff(["-f", "lavfi", "-i", "color=c=red:s=160x90:r=30:d=0.6667", "-frames:v", "20", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", "30", "-video_track_timescale", "90000", join("parts", "part-2.mp4")]);
  const pack = { fps: 30, parts: [{ index: 1, start: 0, end: 20 / 30 }, { index: 2, start: 20 / 30, end: 40 / 30 }, { index: 3, start: 40 / 30, end: 2 }] };
  const here = process.cwd();
  process.chdir(dir);
  try {
    // Runs 50516415983 and 50550968379: "Impossible to open 'out/film.mp4.segments/parts/part-1.mp4'".
    const done = joinRemake({ old: "old.mp4", partsDir: "parts", pack, changed: [2], out: join("out", "film.mp4") });
    assert.deepEqual([done.rendered, done.reused], [1, 2]);
    assert.ok(existsSync(join(dir, "out", "film.mp4")));
  } finally {
    process.chdir(here);
  }
});

test("the pack records the teaser the words were timed with, so a re-make lays the same one", () => {
  const dir = runFolder();
  assert.equal(packFromRun(dir, { filmId: ID, parts: 2 }).teaser, undefined, "no teaser, no marker");
  writeFileSync(join(dir, "teaser.json"), JSON.stringify({ text: "x", from: 61.2, to: 66.4, seconds: 5.2, score: 3, offset: 6.2, gapSeconds: 1, newSeconds: 26.6, source: "in.mp3" }));
  assert.deepEqual(packFromRun(dir, { filmId: ID, parts: 2 }).teaser, { from: 61.2, to: 66.4, seconds: 5.2, offset: 6.2, gapSeconds: 1 });
});

test("a re-make refuses a voice the saved words do not fit (Champlain: words to 385.2 s, voice 379.8 s)", () => {
  const words = [{ text: "a", start: 0, end: 1 }, { text: "see.", start: 384.85, end: 385.21 }];
  const bad = checkRemakeVoice(words, 379.78);
  assert.equal(bad.ok, false);
  assert.match(/** @type {any} */ (bad).error, /385\.2 s.*379\.8 s/);
  assert.equal(checkRemakeVoice(words, 385.6).ok, true, "the voice with the teaser laid back in fits");
  assert.equal(checkRemakeVoice(undefined, 379.78).ok, true, "no words, nothing to check");
});

test("a re-make keeps the film's teaser, so the pack it saves can be re-made again (Jeddah Tower, Dec 17)", () => {
  const dir = runFolder();
  const teaser = { from: 80.2, to: 89.9, seconds: 9.7, offset: 10.6, gapSeconds: 0.9 };
  writeFileSync(join(dir, "teaser.json"), JSON.stringify({ text: "x", score: 9, newSeconds: 31, ...teaser }));
  const pack = packFromRun(dir, { filmId: ID, parts: 2 });
  assert.deepEqual(pack.teaser, teaser);
  const next = mkdtempSync(join(tmpdir(), "edit-pack-remake-"));
  writeRunFromPack(pack, [], next);
  // The re-make's own run folder becomes the next pack: the teaser must still be in it.
  writeFileSync(join(next, "voice-report.json"), JSON.stringify({ durationSeconds: 31 }));
  assert.deepEqual(packFromRun(next, { filmId: ID, parts: 2 }).teaser, teaser);
  const none = mkdtempSync(join(tmpdir(), "edit-pack-plain-"));
  writeRunFromPack({ ...pack, teaser: undefined }, [], none);
  assert.equal(packFromRun(none, { filmId: ID, parts: 2 }).teaser, undefined, "no teaser: none is made up");
});


test("the exact two-source opening contract survives pack and remake without guessing",()=>{
 const dir=runFolder();
 const teaser={from:967.65,to:975.19,seconds:12.41,offset:13.84,gapSeconds:1.43,segments:[{from:967.65,to:975.19,at:0,wordFrom:2486,wordTo:2505},{from:53.95,to:58.57,at:7.79,wordFrom:134,wordTo:146}]};
 writeFileSync(join(dir,"teaser.json"),JSON.stringify(teaser));
 const pack=packFromRun(dir,{filmId:ID,parts:2});
 assert.deepEqual(pack.teaser,teaser);
 assert.equal(checkEditPack(pack).ok,true);
 assert.equal(checkEditPack({...pack,teaser:{...teaser,offset:10}}).ok,false);
 const next=mkdtempSync(join(tmpdir(),"edit-pack-remake-composite-"));
 writeRunFromPack(pack,[],next);
 assert.deepEqual(packFromRun(next,{filmId:ID,parts:2}).teaser,teaser);
 assert.throws(()=>writeRunFromPack({...pack,teaser:{...teaser,offset:10}},[],mkdtempSync(join(tmpdir(),"bad-composite-"))),/Invalid opening teaser/);
});
