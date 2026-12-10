import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { frameJudgeMarkdown, runFrameJudge, sampleFrames } from "./frame-judge.mjs";
import { judgeFrames } from "../engine/src/frame-judge.mjs";
import { referenceFilm } from "../engine/test/fixtures/judge-films.mjs";

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

/** 8 s: 4 s of a moving test pattern, then 4 s of a frozen grey picture. */
function clip(dir) {
  const f = join(dir, "film.mp4");
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=320x180:rate=10:duration=4", "-f", "lavfi", "-i", "color=c=gray:size=320x180:rate=10:duration=4", "-filter_complex", "[0][1]concat=n=2:v=1:a=0", "-pix_fmt", "yuv420p", f]);
  assert.equal(r.status, 0, String(r.stderr));
  return f;
}

test("a frame every 2 s: the moving half changes, the frozen half does not", { skip: !hasFfmpeg }, () => {
  const dir = mkdtempSync(join(tmpdir(), "fj-"));
  const frames = sampleFrames(clip(dir));
  assert.equal(frames.length, 4);
  assert.ok(frames[1].diff > 0.01, "the test pattern moves");
  assert.ok(frames[3].diff < 0.004, "the grey picture is frozen");
});

test("the runner writes the record and the readable report from the film and its timeline", { skip: !hasFfmpeg }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "fj-"));
  const film = clip(dir);
  writeFileSync(join(dir, "film.timeline.json"), JSON.stringify(referenceFilm().timeline));
  const lines = [];
  const out = await runFrameJudge({ film, noEyes: true, log: (l) => lines.push(l) });
  const saved = JSON.parse(readFileSync(join(dir, "film.frame-judge.json"), "utf8"));
  assert.equal(saved.outOf, 10);
  assert.equal(saved.dimensions.length, 10);
  assert.ok(saved.fixes.every((f) => f.change.en && f.change.bn));
  assert.match(readFileSync(join(dir, "film.frame-judge.md"), "utf8"), /^# Frame judge:/);
  assert.ok(lines.some((l) => /Frame judge:/.test(l)));
  assert.equal(out.record.swaps.length, 0, "no run folder, so no picture order is run");
});

test("the markdown names every dimension", () => {
  const md = frameJudgeMarkdown(judgeFrames(referenceFilm()));
  for (const id of ["hook", "pictureWord", "archive", "motion", "mechanism", "variety", "textPages", "sound", "thumbnail", "title"]) assert.match(md, new RegExp(`- ${id}:`));
});
