import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { barCrop, clipBars, parseCropdetect } from "./clip-bars.mjs";

test("cropdetect's most frequent box is the content; a near-full box is kept, a tiny one refused, a pillarbox cropped", () => {
  const err = "[Parsed_cropdetect_1] x1:656 ... crop=608:1080:656:0\n crop=608:1080:656:0\n crop=1920:1080:0:0\n";
  assert.deepEqual(parseCropdetect(err), { w: 608, h: 1080, x: 656, y: 0 });
  assert.equal(parseCropdetect("nothing"), null);
  assert.equal(barCrop({ w: 1904, h: 1080, x: 8, y: 0 }, 1920, 1080).action, "keep");
  assert.deepEqual(barCrop({ w: 1440, h: 1080, x: 240, y: 0 }, 1920, 1080), { action: "crop", share: 0.75, filter: "crop=1440:1080:240:0" });
  assert.equal(barCrop({ w: 400, h: 400, x: 760, y: 340 }, 1920, 1080).action, "refuse");
  assert.equal(barCrop(null, 1920, 1080).action, "keep");
});

const HAS_FFMPEG = spawnSync("ffmpeg", ["-version"]).status === 0 && spawnSync("ffprobe", ["-version"]).status === 0;

test("a 4:3 clip pillarboxed into 16:9 is found and cropped back to its picture", { skip: !HAS_FFMPEG }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "bars-"));
  const file = join(dir, "pillar.mp4");
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=s=480x360:r=25:d=3", "-vf", "pad=640:360:80:0:black", "-c:v", "libx264", "-pix_fmt", "yuv420p", file], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const bars = await clipBars({ file, at: 0, need: 2 });
  assert.equal(bars.read, true);
  assert.equal(bars.action, "crop");
  assert.match(bars.filter, /^crop=48\d:360:[78]\d:0$/);
  const full = join(dir, "full.mp4");
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=s=640x360:r=25:d=2", "-c:v", "libx264", "-pix_fmt", "yuv420p", full]);
  assert.equal((await clipBars({ file: full, at: 0, need: 2 })).action, "keep");
  assert.equal((await clipBars({ file: join(dir, "missing.mp4"), at: 0, need: 2 })).read, false);
});
