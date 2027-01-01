import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { isFullRange, oneRange } from "./range-guard.mjs";

const enc = ["-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p"];
const ffmpeg = (() => { try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return true; } catch { return false; } })();

test("only a full-range file is named", () => {
  assert.ok(isFullRange("yuvj420p,pc"));
  assert.ok(isFullRange("yuv420p,pc"));
  assert.ok(!isFullRange("yuv420p,tv"));
  assert.ok(!isFullRange("yuv420p,unknown"));
});

test("a full-range shot is converted, levels and flag, before the join", { skip: !ffmpeg }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "range-"));
  try {
    const full = join(dir, "full.mp4"), tv = join(dir, "tv.mp4");
    const src = ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=white:s=64x64:d=0.2,format=yuv420p"];
    execFileSync("ffmpeg", [...src, "-vf", "setrange=limited,scale=in_range=tv:out_range=pc", "-color_range", "pc", "-c:v", "libx264", full]);
    execFileSync("ffmpeg", [...src, "-c:v", "libx264", tv]);
    const r = await oneRange([tv, full], { enc });
    assert.deepEqual(r.converted, [1]);
    assert.equal(r.files[0], tv);
    const probe = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=pix_fmt,color_range", "-of", "csv=p=0", r.files[1]]).toString();
    assert.ok(!isFullRange(probe), probe);
    const y = execFileSync("ffmpeg", ["-v", "error", "-i", r.files[1], "-frames:v", "1", "-vf", "extractplanes=y", "-f", "rawvideo", "-"]);
    assert.ok(Math.abs(y[0] - 235) <= 2, `white is ${y[0]}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
