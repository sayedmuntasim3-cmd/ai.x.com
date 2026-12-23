import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { zoomThrough } from "../../render/render-film.mjs";
import { emptyStretches, parseSamples } from "../../render/visual-audit.mjs";

let ffmpeg = true;
try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); } catch { ffmpeg = false; }

test("a zoom between two shots never falls into a black middle, and keeps the shot's length", { skip: !ffmpeg && "ffmpeg is not installed" }, () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-zoom-"));
  try {
    const W = 320, H = 180, N = 45, last = join(dir, "last.png"), shot = join(dir, "shot.mp4");
    // A bright picture with a black middle: what ffmpeg's own zoomin turned into black frames.
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", `color=c=0xc0c0c0:s=${W}x${H}`, "-vf", "drawbox=x=130:y=70:w=60:h=40:c=black:t=fill", "-frames:v", "1", last]);
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", `color=c=0x909090:s=${W}x${H}:r=30:d=1.5`, "-pix_fmt", "yuv420p", shot]);
    const raw = execFileSync("ffmpeg", ["-v", "error", "-loop", "1", "-framerate", "30", "-t", "0.350", "-i", last, "-i", shot, "-filter_complex",
      `${zoomThrough({ width: W, height: H, fps: 30, duration: 0.35 })},format=gray[v]`, "-map", "[v]", "-frames:v", String(N), "-f", "rawvideo", "-"], { maxBuffer: 1e8 });
    assert.equal(raw.length, W * H * N, "every frame of the shot is there");
    const mean = Array.from({ length: N }, (_, f) => raw.subarray(f * W * H, (f + 1) * W * H).reduce((n, x) => n + x, 0) / (W * H));
    assert.ok(Math.min(...mean) > 110, `no dark frame (${Math.min(...mean).toFixed(0)})`);
    assert.ok(Math.abs(mean[20] - mean[44]) < 2, "after the move only the new shot is on screen");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a dark photograph with real lights is not an empty picture; a dark card and a black flash are", () => {
  const at = (/** @type {number} */ t, /** @type {number} */ e, /** @type {number} */ y, /** @type {number} */ lo, /** @type {number} */ hi) =>
    `frame:0 pts:0 pts_time:${t}\nlavfi.entropy.normalized_entropy.normal.Y=${e}\nlavfi.signalstats.YLOW=${lo}\nlavfi.signalstats.YAVG=${y}\nlavfi.signalstats.YHIGH=${hi}\n`;
  const empty = (/** @type {string} */ s) => emptyStretches(parseSamples(s), { step: 0.5, total: 60, fadeIn: 0, fadeOut: 0 }).length;
  // Measured on the Teton film of 23 Dec 2026: the aerial at 294.5 s, the black flash at 418.7 s; the card is synthetic.
  assert.equal(empty(at(10, 0.66, 51, 19, 121) + at(10.5, 0.68, 51, 19, 116)), 0);
  assert.equal(empty(at(10, 0.5, 25, 19, 35)), 1);
  assert.equal(empty(at(10, 0.55, 20, 16, 40)), 1);
});
