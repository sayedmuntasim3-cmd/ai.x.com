/** Each kind of asset broken once in one small film: it still finishes, and the report counts every stand-in. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { degradedLayers } from "../engine/src/degraded-layers.mjs";
import { renderFilm } from "./render-film.mjs";

const hasFfmpeg = (() => { try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return true; } catch { return false; } })();
const FPS = 30;

test("broken picture, backdrop, clip, chart, voice, music and effect: the film still finishes and says what it dropped", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "fault-"));
  const ff = (/** @type {string[]} */ ...a) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a]);
  const good = { clip: join(dir, "good.mp4"), tone: join(dir, "tone.wav") };
  ff("-f", "lavfi", "-i", `testsrc2=s=640x360:r=${FPS}:d=4`, "-pix_fmt", "yuv420p", good.clip);
  ff("-f", "lavfi", "-i", "sine=frequency=220:duration=2", good.tone);
  const broken = (/** @type {string} */ name) => { const f = join(dir, name); writeFileSync(f, "this is not media"); return f; };
  const files = /** @type {Record<string, string>} */ ({ "https://x/good.mp4": good.clip, "https://x/bad.mp4": broken("bad.mp4"), "https://x/bad.jpg": broken("bad.jpg") });
  const shots = [
    { type: "clip", url: "https://x/good.mp4" },
    { type: "clip", url: "https://x/bad.jpg", still: true, transition: "whip" },
    { type: "clip", url: "https://x/bad.mp4" },
    { type: "card", text: "The wall was built on sand", backdrop: "https://x/bad.jpg" },
    { type: "card", text: "Costs rose", chart: { bars: null } },
    { type: "clip", url: "https://x/missing.mp4", transition: "whip" },
  ];
  const video = shots.map((s, i) => ({ id: `SC0001-${i + 1}`, scene: "SC0001", shot: i + 1, start: i * 2, end: i * 2 + 2, frames: 2 * FPS, motion: "none", ...s }));
  const timeline = {
    title: "Fault test", notes: [], fps: FPS, width: 640, height: 360, durationSeconds: video.length * 2, video,
    narration: [{ scene: "SC0001", start: 0, end: 2 }, { scene: "SC0002", start: 2, end: 4 }],
    captions: [{ start: 0, end: 2, text: "One broken thing never stops the film." }],
    music: [{ cue: "M01", start: 0, end: 6 }, { cue: "M02", start: 6, end: 12 }],
    sfx: [{ token: "SND-FX-01", kind: "fx", scene: "SC0001", start: 1, end: 2 }, { token: "SND-FX-02", kind: "fx", scene: "SC0001", start: 3, end: 4 }],
  };
  const out = join(dir, "film.mp4");
  await renderFilm({
    timeline: /** @type {any} */ (timeline), workDir: join(dir, "w"), outFile: out, graphics: false, guard: false,
    voice: { SC0001: good.tone, SC0002: broken("voice.wav") },
    music: { M01: good.tone, M02: broken("music.mp3") },
    sfx: { "SND-FX-01": good.tone, "SND-FX-02": broken("fx.wav") },
    fetchClip: async (/** @type {string} */ url) => { if (!files[url]) throw new Error("404"); return files[url]; },
  });
  assert.ok(existsSync(out));
  const report = JSON.parse(readFileSync(join(dir, "film.report.json"), "utf8"));
  assert.ok(report.warnings.some((/** @type {string} */ w) => w.startsWith("SC0001-5: the shot could not be drawn")), "the broken chart got a card");
  const seconds = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out]));
  assert.ok(Math.abs(seconds - 12) < 0.3, `the film is ${seconds} s`);
  assert.equal(report.stats.assetsDropped >= 3, true, report.warnings.join("\n"));
  assert.ok(report.stats.clipsFailed >= 3, report.warnings.join("\n"));
  assert.ok(degradedLayers(report).some((l) => l.code === "assets"));
  for (const name of ["SC0002", "M02", "SND-FX-02"]) assert.ok(report.warnings.some((/** @type {string} */ w) => w.startsWith(name)), `${name} is told`);
});
