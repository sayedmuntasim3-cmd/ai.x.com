import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { auditFilm, emptyStretches, parseSamples } from "./visual-audit.mjs";

let ffmpeg = true;
try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); } catch { ffmpeg = false; }

test("dark and plain stretches are found with their times; the opening and closing fades are not counted", () => {
  const text = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((t) => `frame:${t} pts:${t} pts_time:${t}\nlavfi.entropy.normalized_entropy.normal.Y=${t >= 4 && t <= 6 ? 0.57 : 0.97}\nlavfi.signalstats.YAVG=${t >= 4 && t <= 6 ? 14 : 100}`).join("\n");
  const samples = parseSamples(text);
  assert.equal(samples.length, 10);
  assert.deepEqual(emptyStretches(samples, { step: 1, total: 10, fadeIn: 0.5, fadeOut: 0.5 }).map((e) => [e.start, e.end]), [[4, 7]]);
  // A dark night sky full of stars has detail: it is not empty.
  const night = parseSamples("pts_time:3\nlavfi.entropy.normalized_entropy.normal.Y=0.85\nlavfi.signalstats.YAVG=20");
  assert.deepEqual(emptyStretches(night, { step: 1, total: 10, fadeIn: 0, fadeOut: 0 }), []);
});

test("one second of black between two pictures fails the film (B1: no frame may be black)", { skip: !ffmpeg && "ffmpeg not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "audit-flash-"));
  const out = join(dir, "f.mp4");
  // 4 s picture, 1 s pure black (below blackdetect's 1.5 s floor), 4 s picture again.
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=320x180:d=4", "-f", "lavfi", "-i", "color=c=black:s=320x180:d=1", "-f", "lavfi", "-i", "testsrc2=s=320x180:d=4",
    "-filter_complex", "[0][1][2]concat=n=3:v=1:a=0,format=yuv420p", "-r", "25", out]);
  const r = await auditFilm(out);
  assert.equal(r.ok, false, "a black flash is never accepted");
  assert.equal(r.empty.length, 1);
  assert.ok(Math.abs(r.empty[0].start - 4) <= 0.5 && Math.abs(r.empty[0].end - 5) <= 0.5, JSON.stringify(r.empty));
});

test("a rendered film with a dark card in the middle is caught at the right time (ffmpeg)", { skip: !ffmpeg && "ffmpeg not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "audit-"));
  const out = join(dir, "f.mp4");
  // 4 s of a detailed moving test picture, 4 s of a dark gradient card, 4 s of the picture again.
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=320x180:d=4", "-f", "lavfi", "-i", "gradients=s=320x180:c0=0x10151c:c1=0x232d3a:speed=0.01:d=4", "-f", "lavfi", "-i", "testsrc2=s=320x180:d=4",
    "-filter_complex", "[0][1][2]concat=n=3:v=1:a=0,format=yuv420p", "-r", "25", out]);
  const r = await auditFilm(out);
  assert.equal(r.ok, false);
  assert.equal(r.empty.length, 1);
  assert.ok(Math.abs(r.empty[0].start - 4) <= 0.5 && Math.abs(r.empty[0].end - 8) <= 0.5, JSON.stringify(r.empty));
});

test("W3 r3: a dark archive photograph is not an empty picture; a dark blank card and a raw gradient still are", () => {
  const frame = (/** @type {number} */ t, /** @type {number} */ e, /** @type {number} */ y) => `frame:${t} pts_time:${t}\nlavfi.entropy.normalized_entropy.normal.Y=${e}\nlavfi.signalstats.YAVG=${y}`;
  const run = (/** @type {number} */ e, /** @type {number} */ y) => emptyStretches(parseSamples([3, 4, 5, 6].map((t) => frame(t, e, y)).join("\n")), { step: 1, total: 20, fadeIn: 0, fadeOut: 0 });
  assert.equal(run(0.66, 42).length, 0, "run 50419699617, 886 s: a graded-down photograph (entropy 0.66, brightness 42)");
  assert.equal(run(0.55, 33).length, 1, "a blank dark card (the title card before its words arrive)");
  assert.equal(run(0.23, 41).length, 1, "a raw gradient");
});
