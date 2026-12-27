import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { detail, isBlankSegment, W, H, BLANK_BELOW } from "./blank-check.mjs";

test("J1 gate: a flat or smoothly shaded frame has no detail; a frame with strokes does", () => {
  const flat = new Uint16Array(W * H).fill(52000);
  const ramp = Uint16Array.from({ length: W * H }, (_, i) => 20000 + (i % W) * 300);
  const strokes = Uint16Array.from({ length: W * H }, (_, i) => (Math.floor(i / W) % 4 === 0 ? 5000 : 52000));
  assert.ok(detail(flat) < BLANK_BELOW);
  assert.ok(detail(ramp) < BLANK_BELOW);
  assert.ok(detail(strokes) > BLANK_BELOW);
});

const have = spawnSync("ffmpeg", ["-version"]).status === 0;
test("J1 gate: ffmpeg frames: the beige vignette is blank, a text card is not", { skip: !have }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "blank-"));
  const mk = (name, extra) => spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `color=c=0xefe6d2:s=1920x1080:r=30:d=1,vignette=PI/4${extra}`, join(dir, name)]);
  mk("blank.mp4", "");
  const font = ["/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"].find((f) => spawnSync("test", ["-f", f]).status === 0);
  assert.equal((await isBlankSegment({ file: join(dir, "blank.mp4"), seconds: 2 })).blank, true);
  if (font) {
    mk("text.mp4", `,drawtext=text='The second floor hung from the rod itself':fontfile=${font}:fontsize=80:fontcolor=0x1d1a16:x=(w-text_w)/2:y=(h-text_h)/2`);
    assert.equal((await isBlankSegment({ file: join(dir, "text.mp4"), seconds: 2 })).blank, false);
  }
});


test("animation recovery sees an interior blackout even with detailed frames on both sides", {skip:!have},async()=>{
  const dir=mkdtempSync(join(tmpdir(),"animation-check-"));
  const mk=(name,filter)=>{
    const file=join(dir,name+".mp4");
    const result=spawnSync("ffmpeg",["-v","error","-f","lavfi","-i","testsrc2=size=320x180:rate=30:duration=4","-vf",filter,"-threads","1",file]);
    assert.equal(result.status,0,String(result.stderr));
    return {file,seconds:4,animation:true};
  };
  const broken=mk("gap","drawbox=c=black:t=fill:enable='between(t,1.0,2.0)'");
  assert.equal((await isBlankSegment({...broken,animation:false})).blank,false);
  assert.equal((await isBlankSegment(broken)).blank,true);
  assert.equal((await isBlankSegment(mk("fade","fade=in:d=0.25,fade=out:st=3.7:d=0.3"))).blank,false);
  assert.equal((await isBlankSegment(mk("static","select='eq(n,0)',tpad=stop_mode=clone:stop=119"))).frozen,true);
  assert.equal((await isBlankSegment({...broken,seconds:7})).truncated,true);
  await assert.rejects(isBlankSegment({file:join(dir,"missing.mp4"),seconds:4,animation:true}));
});
