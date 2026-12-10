import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { deliveryChecklist } from "../engine/src/delivery.mjs";
import { chooseBest, guaranteeThumbnails, isThumbFile, jpegSize } from "./thumb-guarantee.mjs";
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
