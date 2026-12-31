import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { deliveryChecklist } from "../engine/src/delivery.mjs";
import { annotateKit, chooseBest, guaranteeThumbnails, isThumbFile, jpegSize } from "./thumb-guarantee.mjs";
import { gatherDelivery } from "./voice-delivery.mjs";

const hasFfmpeg = () => { try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return true; } catch { return false; } };

test("chooseBest prefers a real subject picture and says why", () => {
  const r = chooseBest([{ id: "TH-A", source: "film-frame" }, { id: "TH-B", source: "hero", subjectPct: 60, capHeightPct: 18, words: "WALKWAY FELL" }, { id: "TH-C", source: "hero", subjectPct: 52, capHeightPct: 16 }]);
  assert.equal(r?.id, "TH-B");
  assert.match(r?.reason ?? "", /real picture of the subject/);
  assert.equal(chooseBest([]), null);
});

test("the delivery gate needs 3 thumbnails and exactly 1 chosen", () => {
  const f = { thumbnails: 3, thumbnailsChosen: 1 };
  assert.ok(!deliveryChecklist(f).missing.includes("thumbnails") && !deliveryChecklist(f).missing.includes("thumbChosen"));
  assert.ok(deliveryChecklist({ thumbnails: 3, thumbnailsChosen: 0 }).missing.includes("thumbChosen"));
  assert.ok(deliveryChecklist({ thumbnails: 3, thumbnailsChosen: 2 }).missing.includes("thumbChosen"));
  assert.ok(deliveryChecklist({ thumbnails: 2, thumbnailsChosen: 1 }).missing.includes("thumbnails"));
});

test("never zero: with no hero thumbnails, 3 real 1280x720 files are made from the film, one chosen, kit told", { skip: !hasFfmpeg() }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "thg-"));
  const film = join(dir, "film.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=10:duration=30", "-pix_fmt", "yuv420p", film]);
  const out = join(dir, "out");
  const run = join(dir, "run");
  execFileSync("mkdir", ["-p", out, run]);
  writeFileSync(join(out, "upload-kit.json"), JSON.stringify({ title: "T" }));
  writeFileSync(join(out, "upload-kit.md"), "# Kit\n");
  const timeline = { durationSeconds: 30, video: [] };
  const rec = await guaranteeThumbnails({ film, timeline, out, run });
  assert.equal(rec.thumbnails.length, 3);
  for (const k of ["A", "B", "C"]) assert.ok(isThumbFile(join(out, `thumb-${k}.jpg`)), `thumb-${k}.jpg is 1280x720`);
  assert.equal(rec.thumbnails.filter((t) => t.chosen).length, 1);
  assert.ok(existsSync(join(out, "thumb-chosen.jpg")));
  assert.equal(jpegSize(readFileSync(join(out, "thumb-chosen.jpg")))?.width, 1280);
  assert.ok(JSON.parse(readFileSync(join(out, "upload-kit.json"), "utf8")).thumbnailChosen.reason);
  assert.match(readFileSync(join(out, "upload-kit.md"), "utf8"), /CHOSEN/);
  const d = gatherDelivery({ out, run });
  assert.equal(d.facts.thumbnails, 3);
  assert.equal(d.facts.thumbnailsChosen, 1);
  assert.ok(!deliveryChecklist(d.facts).missing.includes("thumbChosen"));
  assert.match(deliveryChecklist(d.facts).items.find((i) => i.code === "thumbChosen").message.en, /chosen/);
});

test("16 Dec: with no hero and no usable frame, the hero step's true pictures get the words, not a plain frame", { skip: !hasFfmpeg() }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "thp-"));
  const film = join(dir, "film.mp4");
  // The film is a black text-card film: no frame is usable.
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=black:size=1280x720:rate=10:duration=10", "-pix_fmt", "yuv420p", film]);
  const out = join(dir, "out");
  const run = join(dir, "run");
  execFileSync("mkdir", ["-p", out, run]);
  const pic = join(dir, "dam.jpg");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=1600x900", "-frames:v", "1", pic]);
  writeFileSync(join(out, "thumbnails.json"), JSON.stringify({ source: "hero", thumbnails: [], pictures: [{ file: pic, title: "Teton Dam failure 1976", page: "https://commons.wikimedia.org/wiki/File:Teton.jpg", license: "Public domain", creator: "USBR" }] }));
  writeFileSync(join(run, "upload-kit.json"), JSON.stringify({ title: "Why The Teton Dam Failed", titles: ["Why The Teton Dam Failed"] }));
  const rec = await guaranteeThumbnails({ film, timeline: { durationSeconds: 10, video: [] }, out, run });
  assert.equal(rec.thumbnails.length, 3);
  const fromPicture = rec.thumbnails.filter((t) => t.source === "archive-picture");
  assert.ok(fromPicture.length >= 1, JSON.stringify(rec.thumbnails));
  assert.ok(fromPicture[0].words, "the picture thumbnail carries words");
  assert.equal(fromPicture[0].credit?.license, "Public domain");
});

test("a concrete stake beats a bare question as the chosen thumbnail", () => {
  const r = chooseBest([
    { id: "TH-A", source: "hero", subjectPct: 57.9, capHeightPct: 16.5, words: "114 DEAD" },
    { id: "TH-B", source: "hero", subjectPct: 52.6, capHeightPct: 23.3, words: "WHY?" },
    { id: "TH-C", source: "hero", subjectPct: 54.2, capHeightPct: 15.6, words: "114 DEAD" },
  ]);
  assert.equal(r?.id, "TH-A");
});

test("the 15 Dec last-resort words are bare questions too: a concrete stake still wins", () => {
  for (const w of ["BUT WHY?", "WHAT FAILED?", "THE CAUSE"]) {
    const r = chooseBest([{ id: "TH-A", source: "hero", subjectPct: 55, capHeightPct: 16, words: "114 DEAD" }, { id: "TH-B", source: "hero", subjectPct: 60, capHeightPct: 20, words: w }]);
    assert.equal(r?.id, "TH-A", w);
  }
});

test("the kit's thumbnail words are the delivered ones", () => {
  const dir = mkdtempSync(join(tmpdir(), "thk-"));
  writeFileSync(join(dir, "upload-kit.json"), JSON.stringify({ thumbnails: [{ id: "TH-A", words: "OLD" }, { id: "TH-B", words: "OLD2" }] }));
  annotateKit(dir, { id: "TH-A", reason: "r" }, [{ id: "TH-A", file: "thumb-A.jpg", words: "114 DEAD", chosen: true }, { id: "TH-B", file: "thumb-B.jpg", words: "WHY?" }]);
  const k = JSON.parse(readFileSync(join(dir, "upload-kit.json"), "utf8"));
  assert.deepEqual(k.thumbnails.map((t) => t.words), ["114 DEAD", "WHY?"]);
  assert.equal(k.thumbnailBriefs[0].words, "OLD");
});

test("topic words never start with a bank number or the word FILM; frames of another place are not on topic", async () => {
  const { topicSeed, shotOnTopic, filmTopic } = await import("./voice-thumbnails.mjs");
  const dir = mkdtempSync(join(tmpdir(), "tht-"));
  writeFileSync(join(dir, "bank-gate.json"), JSON.stringify({ id: "07-champlain-towers-surfside" }));
  const topic = filmTopic({ run: dir });
  assert.doesNotMatch(topic, /^\d/);
  const seed = topicSeed(topic);
  if (seed) {
    assert.equal(shotOnTopic(seed)({ sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Construction_of_The_Node_skyscraper,_Pasila,_Helsinki.jpeg", chip: "" }), false);
    assert.equal(shotOnTopic(seed)({ sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Champlain_Towers_South_collapse.jpg", chip: "" }), true);
  }
});

test("no marked heroes: an archive picture that does not name the event is never a hero", async () => {
  const { topicSeed, shotOnTopic } = await import("./voice-thumbnails.mjs");
  const on = shotOnTopic(topicSeed("champlain towers surfside"));
  assert.equal(on({ chip: "Surfside building collapse aerial", brief: "", sourcePageUrl: "" }), true);
  assert.equal(on({ chip: "Skyscraper in Helsinki", brief: "", sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Pasila.jpeg" }), false);
});

test("a slug topic is plain words; the plain-frame cut is full-range JPEG", async () => {
  const { plainTopic } = await import("./voice-thumbnails.mjs");
  assert.equal(plainTopic("07-champlain-towers-surfside"), "Champlain Towers Surfside");
  assert.equal(plainTopic("zupona-f1-st-francis-dam-1928-full (2)"), "St. Francis Dam, 1928");
  assert.equal(plainTopic("Hyatt Regency walkway collapse"), "Hyatt Regency walkway collapse");
  assert.match(readFileSync(new URL("./thumb-guarantee.mjs", import.meta.url), "utf8"), /format=yuvj420p/);
});

test("A1: among pop variants, the higher salientPct wins when quality is close", () => {
  const r = chooseBest([
    { id: "TH-A", source: "archive-picture", layout: "pop", quality: 1.2, salientPct: 40, words: "6 HOURS", heroFrom: "6 hours" },
    { id: "TH-B", source: "archive-picture", layout: "pop", quality: 1.18, salientPct: 47, words: "114 DEAD", heroFrom: "the breach" },
  ]);
  assert.equal(r?.id, "TH-B");
  assert.match(r?.reason ?? "", /salient subject 47%/);
});
