import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { VOICE_MASTER, masterChain, masterVoice } from "./narration-master.mjs";

const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
const HAS_FFMPEG = spawnSync(FFMPEG, ["-version"], { stdio: "ignore" }).status === 0;

test("the chain is the documented one: low cut, de-esser, body and presence EQ, one soft compressor", () => {
  const chain = masterChain();
  assert.match(chain, new RegExp(`highpass=f=${VOICE_MASTER.highpassHz}`));
  assert.match(chain, /deesser=i=0\.35:m=0\.5/);
  assert.match(chain, /equalizer=f=220:t=q:w=0\.9:g=1/);
  assert.match(chain, /equalizer=f=3200:t=q:w=1\.1:g=2/);
  assert.match(chain, /acompressor=threshold=-20dB:ratio=2\.5:attack=8:release=180/);
  assert.equal(VOICE_MASTER.targetLufs, -16, "the voice sits 2 LU under the film's -14 LUFS master");
  assert.ok(VOICE_MASTER.ceilingDbtp <= -1);
});

test("a take that cannot be measured is left untouched, never gain-guessed", async () => {
  const dir = mkdtempSync(join(tmpdir(), "voice-master-"));
  const raw = join(dir, "SC0001.wav");
  writeFileSync(raw, "RIFF");
  const r = await masterVoice({ inFile: raw, outFile: join(dir, "out.wav"), ffmpeg: FFMPEG });
  assert.equal(r.applied, false);
  assert.equal(r.lufs, null);
  assert.equal(r.reason, "unmeasurable");
});

test("a mastered take lands at -16 LUFS and under the true-peak ceiling, measured on the written file", { skip: !HAS_FFMPEG && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "voice-master-"));
  const raw = join(dir, "SC0001.wav");
  // A voice-like test tone: 220 Hz with a slow level swing, at a quiet, uncompressed level.
  const made = spawnSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=220:duration=14:sample_rate=24000", "-af", "volume=0.25*(0.6+0.4*sin(2*PI*t/3)):eval=frame", "-ac", "1", "-c:a", "pcm_s16le", raw], { encoding: "utf8" });
  assert.equal(made.status, 0, made.stderr);
  const out = join(dir, "mastered.wav");
  const r = await masterVoice({ inFile: raw, outFile: out, ffmpeg: FFMPEG });
  assert.equal(r.applied, true, r.reason);
  assert.ok(Math.abs((r.lufs ?? 0) - VOICE_MASTER.targetLufs) <= 0.6, `measured ${r.lufs} LUFS`);
  assert.ok((r.truePeak ?? 9) <= VOICE_MASTER.ceilingDbtp + 0.15, `measured ${r.truePeak} dBTP`);
});
