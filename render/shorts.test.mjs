import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { captionsAss, findFont, quranAss, renderShort, shortsFromRun, SHORTS, shortFilter } from "./shorts.mjs";
import { run } from "./render-film.mjs";
import { auditShorts, measureShortEvidence, probeShort } from "./shorts-evidence.mjs";

/** ffmpeg and ffprobe on this machine? */
function hasFfmpeg() {
  try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); execFileSync("ffprobe", ["-version"], { stdio: "ignore" }); return true; } catch { return false; }
}

const WORDS = [
  { text: "In", start: 0.2, end: 0.4 }, { text: "1974", start: 0.45, end: 0.9 }, { text: "the", start: 0.95, end: 1.1 },
  { text: "dam", start: 1.15, end: 1.4 }, { text: "cracked.", start: 1.45, end: 1.9 }, { text: "Why", start: 2.2, end: 2.5 },
  { text: "did", start: 2.55, end: 2.7 }, { text: "nobody", start: 2.75, end: 3.1 }, { text: "listen?", start: 3.15, end: 3.6 },
];

test("a Short is turned upright, captioned, hooked and closed", () => {
  const crop = shortFilter({ mode: "crop", seconds: 40, ass: "/tmp/x.ass", hookFile: "/tmp/x.hook.txt", fontFile: "/tmp/font.ttf" });
  assert.match(crop, /crop=/);
  assert.doesNotMatch(crop, /gblur/, "a centre crop does not blur a fill behind the frame");
  const blurred = shortFilter({ mode: "blurred", seconds: 40, ass: "/tmp/x.ass" });
  assert.match(blurred, /gblur=sigma=28/);
  assert.match(blurred, /overlay=\(W-w\)\/2:\(H-h\)\/2/);
  assert.match(blurred, /subtitles='\/tmp\/x\.ass'/);
  // The hook is on screen for the first two seconds only, the closing line for the last two.
  // BIG-11 Part 4: the hook is on screen inside the first second and holds a little past it, then leaves.
  assert.match(crop, new RegExp(`enable='lt\\(t,${SHORTS.hookHoldSeconds}\\)'`));
  assert.ok(SHORTS.hookSeconds <= 1, "the hook line is on screen inside the first second");
  assert.match(crop, /Full film on the channel/);
  assert.match(crop, /enable='gte\(t,38\)'/);
  assert.match(shortFilter({ mode: "crop", seconds: 10, fontFile: "/tmp/font.ttf" }), /gte\(t,8\)/);
  assert.equal(SHORTS.width, 1080);
  assert.equal(SHORTS.height, 1920);
});

test("captions are 2 to 4 words at a time, the word being said lit up, in the lower-middle", () => {
  const ass = captionsAss(WORDS, { start: 0 });
  assert.match(ass, /PlayResX: 1080/);
  assert.match(ass, /PlayResY: 1920/);
  assert.match(ass, /Style: Cap,Inter,\d+,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,-1/);
  assert.match(ass, /,\d+,1$/m, "MarginV is the last style field");
  const events = ass.split("\n").filter((l) => l.startsWith("Dialogue:"));
  assert.ok(events.length > 0);
  for (const e of events) {
    const words = e.split(",,").at(-1).replace(/\{[^}]*\}/g, "").split(" ").filter(Boolean);
    assert.ok(words.length >= 2 && words.length <= 4, `a caption of ${words.length} words: ${e}`);
  }
  assert.match(ass, /\\c&H0000D7FF&/, "the current word is highlighted");
  // Times start at zero: a Short's clock begins with the Short.
  assert.match(events[0], /Dialogue: 0,0:00:00\.\d\d/);
  const margin = Number(/(\d+),1$/.exec(ass.split("\n").find((l) => l.startsWith("Style: Cap,")) ?? "")?.[1]);
  assert.ok(margin > 1920 * 0.2 && margin < 1920 * 0.32, `the caption band sits in the lower-middle safe area, not on the edge (${margin})`);
});

test("a recitation shows the Arabic ayah and its Pickthall line, never chopped words", () => {
  const arabic = "وَٱلضُّحَىٰ";
  const english = "By the morning hours";
  const ass = quranAss([
    { surah: 93, ayah: 1, start: 0.5, end: 3.2, arabic, english },
    { surah: 93, ayah: 2, start: 3.4, end: 6, arabic: "وَٱلَّيْلِ إِذَا سَجَىٰ", english: "And by the night when it is stillest," },
  ], { width: 1080, height: 1920 });
  const events = ass.split("\n").filter((l) => l.startsWith("Dialogue:"));
  assert.equal(events.length, 4, "one Arabic line and one English line per ayah");
  assert.ok(ass.includes(arabic), "the ayah is the shipped text, verbatim");
  assert.match(ass, /\uFD3F١\uFD3E/, "the ayah number is in ornate brackets");
  assert.ok(events.some((e) => e.includes(english)));
  assert.ok(events.some((e) => e.includes("And by the night when it is stillest,")));
  assert.match(ass, /Style: Ayah,Amiri Quran/);
  assert.match(ass, /Dialogue: 0,0:00:00\.50,0:00:03\.20,Ayah/);
  // No word captions: the Quran's words are not chopped into 2-4 word lines.
  assert.equal(ass.split("\n").filter((l) => l.startsWith("Dialogue:") && l.includes("Cap,")).length, 0);
});

test("one 10-second Short is rendered 1080×1920, at -14 LUFS and no louder than -1 dBTP", async (t) => {
  if (!hasFfmpeg()) return t.skip("ffmpeg is not installed");
  const dir = mkdtempSync(join(tmpdir(), "shorts-"));
  try {
    const film = join(dir, "film.mp4");
    execFileSync("ffmpeg", [
      "-v", "error", "-y",
      "-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=30:duration=10",
      "-f", "lavfi", "-i", "sine=frequency=220:sample_rate=48000:duration=10",
      "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", film,
    ]);
    const ass = join(dir, "short-1.ass");
    writeFileSync(ass, captionsAss(WORDS, { start: 0 }));
    const fontFile = findFont();
    const out = join(dir, "short-1.mp4");
    const r = await renderShort({
      film, start: 0, end: 10, out, id: "short-1", hook: "In 1974 the dam cracked",
      mode: "blurred", ass, workDir: dir, fontFile, fontDir: fontFile ? dirname(fontFile) : undefined, includeMasterEvidence: true,
    });
    assert.ok(existsSync(out));
    const [w, h] = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", out]).toString().trim().split("x").map(Number);
    assert.equal(w, 1080);
    assert.equal(h, 1920);
    const seconds = Number(await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", out]));
    assert.ok(seconds > 9.4 && seconds < 10.6, `the Short is ${seconds} s, the stretch was 10 s`);
    assert.ok(r.lufs !== null && Math.abs(r.lufs + 14) <= 1, `loudness ${r.lufs} LUFS`);
    assert.ok(r.peak !== null && r.peak <= -1, `true peak ${r.peak} dBTP`);
    assert.ok(r.masterEvidence, "the actual master is reused");
    const probe = await probeShort(out);
    assert.deepEqual([probe.width, probe.height], [1080, 1920]);
    const ref = { estimated: false, words: WORDS };
    const quality = await measureShortEvidence({file: out, span: {start: 0, end: 10}, rawWords: ref,
      ass: readFileSync(ass, "utf8"), master: r.masterEvidence});
    assert.ok(quality.failedChecks.includes("duration"));
    assert.equal(quality.ready, false);
    assert.equal(quality.dimensions.find(d => d.id === "captions").checks[0].value.matched, WORDS.length);
    writeFileSync(join(dir, "words.json"), JSON.stringify(ref));
    writeFileSync(join(dir, "shorts.json"), JSON.stringify({kind:"narration",shorts:[{id:"short-1",start:0,end:10},{id:"short-2",failed:"bad input"}]}));
    const findings = await auditShorts(dir, dir);
    assert.equal(findings[0].quality.ready, false);
    assert.equal(findings[1].failed, "bad input");
    const report = await shortsFromRun({run:dir,film,out:join(dir,"run-shorts"),kind:"narration",shorts:[
      {id:"short-1",start:0,end:6,hook:"In 1974 the dam cracked",mode:"crop"},
    ]});
    assert.equal(report.count,1);
    assert.deepEqual(report.limits,{min:45,max:58});
    const delivered = JSON.parse(readFileSync(join(dir,"run-shorts","shorts.json"),"utf8"));
    assert.equal(delivered.shorts[0].quality.ready,false);
    assert.equal(delivered.shorts[0].quality.dimensions.find(d=>d.id==="captions").checks[0].value.matched,WORDS.length);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the centre-crop filter has no unused split output (ffmpeg exit 234 on the owner's films), and a crop Short really renders", async (t) => {
  // The graph itself: crop mode must not open a split whose second branch nothing reads.
  const f = shortFilter({ mode: "crop", seconds: 8, fontFile: null });
  assert.doesNotMatch(f, /split/);
  assert.match(f, /^\[0:v\]crop=.*\[fg\];\[fg\]setsar=1/);
  if (!hasFfmpeg()) return t.skip("ffmpeg is not installed");
  const dir = mkdtempSync(join(tmpdir(), "shorts-crop-"));
  try {
    const film = join(dir, "film.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=30:duration=6", "-f", "lavfi", "-i", "sine=frequency=330:sample_rate=48000:duration=6", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", film]);
    // All three Shorts of a film, each in the crop mode: the one that failed 2 of 3 times on the owner's films.
    for (const id of ["short-1", "short-2", "short-3"]) {
      const ass = join(dir, `${id}.ass`);
      writeFileSync(ass, captionsAss(WORDS, { start: 0 }));
      const out = join(dir, `${id}.mp4`);
      const fontFile = findFont();
      await renderShort({ film, start: 0, end: 5, out, id, hook: "The deck fell", mode: "crop", ass, workDir: dir, fontFile, fontDir: fontFile ? dirname(fontFile) : undefined });
      assert.ok(existsSync(out), `${id} was rendered`);
      const [w, h] = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", out]).toString().trim().split("x").map(Number);
      assert.deepEqual([w, h], [1080, 1920]);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("missing Short evidence stays nonfatal; inaccessible video is not a passing score", async () => {
  const dir = mkdtempSync(join(tmpdir(), "shorts-evidence-"));
  try {
    const file = join(dir,"missing.mp4");
    await assert.rejects(probeShort(file));
    const r = await measureShortEvidence({file,span:{start:0,end:52},rawWords:null,ass:null,master:null});
    assert.equal(r.score,null);
    assert.equal(r.ready,false);
    assert.ok(r.unknownChecks.includes("duration"));
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
