import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { buildTimeline } from "../engine/src/timeline.mjs";
import { CARD_DRIFT, closeSoftly, editMotion, renderFilm } from "./render-film.mjs";

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
const MD = `**SC0001** | 0:00:00-0:00:05 | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R1 card "KEY TRENCH" | FX: FX-COUNT`;

test("editMotion: no drift and no edit leaves the shot alone; a drift is one slow push across the whole shot", () => {
  assert.equal(editMotion({ frames: 90 }, 320, 180, 30), "");
  const f = editMotion({ frames: 90 }, 320, 180, 30, CARD_DRIFT);
  assert.match(f, /^scale=640:360/);
  assert.match(f, /1\+0\.045\*on\/90\+/);
  assert.doesNotMatch(editMotion({ frames: 90, punchIns: [1] }, 320, 180, 30), /scale=640|on\/90/, "a shot that already moves is drawn as before");
});

test("a card of words on paper never stands frozen for two seconds (film 545: SC0122-2, SC0147-1)", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-drift-"));
  try {
    const t = buildTimeline({ chapters: [{ id: "C1", markdown: MD }], width: 640, height: 360, fps: 30 });
    for (const v of t.video) if (v.type === "card") v.style = "paper";
    const out = join(dir, "t.mp4");
    await renderFilm({ timeline: t, workDir: join(dir, "w"), outFile: out, graphics: false });
    const log = String(spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", out, "-vf", "scale=320:-2,freezedetect=n=-60dB:d=2", "-an", "-f", "null", "-"]).stderr);
    assert.doesNotMatch(log, /freeze_start/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the film's last picture fades out, once, and never for longer than a third of it", () => {
  const video = [{ type: "clip", frames: 90 }, { type: "clip", frames: 99 }];
  assert.equal(closeSoftly(video, 30), true);
  assert.deepEqual(video.map((v) => v.fadeOut), [undefined, 1.1]);
  assert.equal(closeSoftly(video, 30), false);
  assert.equal(closeSoftly([{ type: "black", frames: 30 }], 30), false);
  assert.equal(closeSoftly([], 30), false);
});
