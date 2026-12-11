import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { buildTimeline } from "../engine/src/timeline.mjs";
import { mediaDuration, renderFilm } from "./render-film.mjs";

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
const MD = [1, 2].map((n) => `**SC000${n}** | 0:00:0${(n - 1) * 2}-0:00:0${n * 2} | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R1 card "CARD ${n}" | FX: FX-COUNT`).join("\n");

// W17: Johnstown run 48762995663 died in render part 1 with "ReferenceError: W is not defined" (render-film.mjs, the date plate
// that a time-jump transition puts on the next shot). One shot with a dateStamp must render.
test("W17: a shot that carries a dateStamp renders (the date plate used an undefined W)", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-datestamp-"));
  try {
    const t = buildTimeline({ chapters: [{ id: "C1", markdown: MD }], width: 320, height: 180, fps: 10 });
    t.video[1].dateStamp = 1889;
    const out = join(dir, "t.mp4");
    await renderFilm({ timeline: t, workDir: join(dir, "w"), outFile: out });
    assert.ok((await mediaDuration(out)) > 3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
