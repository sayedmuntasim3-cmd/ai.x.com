// Run with node render/three-d/check-recovery.mjs. No network, voice model or paid API.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { renderFilm } from "../render-film.mjs";
import { DEFAULT_CLIPS_DIR, MANIFEST, threeDClipFor, threeDSpecFor } from "./spec.mjs";
import { qcClip } from "./qc.mjs";

const manifest = JSON.parse(readFileSync(join(DEFAULT_CLIPS_DIR, MANIFEST), "utf8"));
for (const preset of Object.keys(manifest.clips)) {
  if (!manifest.clips[preset].ok) continue;
  const clip = threeDClipFor(preset, {dir:DEFAULT_CLIPS_DIR});
  assert.ok(clip, preset);
  const qc = qcClip({ file: clip.file, seconds: clip.seconds, fps: manifest.look.fps,
    failureAt: threeDSpecFor(preset)?.failure?.at });
  assert.ok(qc.passed, preset + ": " + qc.findings.join(", "));
  console.log(preset, qc.frames, "frames checked");
}

const lines = ["The gusset plate cracked.", "The weld on the box beam cracked.",
  "The column punched through the concrete slab.", "The nut pulled through the box beam."];
const dir = mkdtempSync(join(tmpdir(), "zupona-recovery-"));
try {
  for (const [width, height] of [[640,360], [360,640]]) {
    const workDir = join(dir, String(width));
    const outFile = join(dir, width + ".mp4");
    for (const warm of [false,true]) {
      const captions = lines.map((text,i) => ({start:i*5, end:i*5+5, text}));
      const video = captions.map(({start,end},i) => ({start,end,frames:60,id:"check"+i,type:"clip",
        still:i!==1,url:"https://example.invalid/"+i+(i===1?".mp4":".jpg"),motion:"none"}));
      const {stats} = await renderFilm({timeline:{video,captions,title:"Recovery",audio:[],notes:[],
        width,height,fps:12,durationSeconds:20}, canonical:true,guard:true,workDir,outFile,
        part:{index:0,count:1},concurrency:2,threeDClips:DEFAULT_CLIPS_DIR,
        fetchClip:async () => {throw Error("missing by design");}});
      assert.equal(stats.clipsFailed,4);
      assert.equal(stats.threeDShots,4);
      assert.equal(stats.segmentsCached,warm?4:0);
      assert.equal(stats.blankShots.found,0);
      const q = qcClip({file:outFile,seconds:20,fps:12});
      assert.ok(q.passed, q.findings.join(", "));
      console.log(width,height,warm?"cached":"fresh",q.frames,"frames checked");
    }
  }
} finally {
  rmSync(dir,{recursive:true,force:true});
}
