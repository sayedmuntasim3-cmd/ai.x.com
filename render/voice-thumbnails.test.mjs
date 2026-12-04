import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { thumbnailStyleCheck } from "../engine/src/packaging.mjs";
import { findFont } from "./shorts.mjs";
import { THUMBNAIL_STYLE } from "./thumbnails.mjs";
import { frameUsable, rankShots, thumbnailWordsFor, voiceThumbnails } from "./voice-thumbnails.mjs";

function hasFfmpeg() {
  try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return true; } catch { return false; }
}

const shot = (scene, start, end, extra = {}) => ({ id: `${scene}-1`, scene, shot: 1, start, end, type: "clip", url: `https://x/${scene}.jpg`, relevance: 0.5, title: "", chip: "", ...extra });

test("only real, on-topic footage can be a thumbnail: no card, graphic, chart, map, title shot, logo or AI drawing", () => {
  const video = [
    shot("SC1", 10, 14, { relevance: 0.4 }),
    shot("SC2", 20, 24, { relevance: 0.9 }),
    shot("SC3", 30, 34, { type: "card", url: null }),
    shot("SC4", 40, 44, { graphic: { template: "stat", data: {} } }),
    shot("SC5", 50, 54, { kit: true }),
    shot("SC6", 60, 64, { title: "Chapter 2" }),
    shot("SC7", 70, 74, { chip: "NBC logo" }),
    shot("SC8", 80, 84, { illustration: true }),
    shot("SC9", 85, 85.5),
    shot("SC10", 0.5, 3),
    shot("SC11", 91, 100),
  ];
  const ranked = rankShots(video, { total: 100 });
  assert.deepEqual(ranked.map((r) => r.shot.scene), ["SC2", "SC1"], "the strongest first; nothing else qualifies");
  // A shot the research crew gave exact queries for is preferred over an equally relevant one.
  const crew = rankShots([shot("SCA", 10, 14, { relevance: 0.5 }), shot("SCB", 30, 34, { relevance: 0.5 })], { total: 100, crewScenes: new Set(["SCB"]) });
  assert.equal(crew[0].shot.scene, "SCB");
});

test("a black, flat or text-heavy frame is never used", () => {
  assert.equal(frameUsable({ edges: 4, luma: 120 }), true);
  assert.equal(frameUsable({ edges: 4, luma: 5 }), false, "black");
  assert.equal(frameUsable({ edges: 0, luma: 120 }), false, "flat or blurred");
  assert.equal(frameUsable({ edges: 60, luma: 120 }), false, "text card");
  assert.equal(frameUsable({ edges: NaN, luma: 120 }), false, "unmeasured");
});

test("the words: 2-4 per thumbnail, three different ones, never the generic placeholders, every one passing the channel style", () => {
  const titles = ["Hyatt Regency Walkway Collapse: The 114 Who Died", "The Fatal Change Nobody Checked", "Kansas City, 1981"];
  const words = thumbnailWordsFor({ titles, thumbnails: [{ words: "THE TEST LIED" }, { words: "IT PASSED" }, { words: "10 HOURS LATER" }] });
  assert.equal(words.length, 3);
  assert.equal(new Set(words.map((w) => w.words)).size, 3);
  for (const w of words) {
    const n = w.words.split(" ").length;
    assert.ok(n >= 2 && n <= 4, `${w.id}: ${w.words}`);
    assert.doesNotMatch(w.words, /TEST LIED|IT PASSED|10 HOURS/);
    const gate = thumbnailStyleCheck({ words: w.words }, { style: THUMBNAIL_STYLE, title: titles[0], wordHeightPct: 15.5 });
    assert.equal(gate.ok, true, `${w.words}: ${JSON.stringify(gate.broken)}`);
  }
  // A kit with real words of its own keeps them.
  assert.equal(thumbnailWordsFor({ titles, thumbnails: [{ words: "ONE FAILED BOLT" }] })[0].words, "ONE FAILED BOLT");
  // No kit at all: the topic alone still gives three.
  assert.equal(thumbnailWordsFor({ topic: "Deepwater Horizon" }).length, 3);
});

test("a voiceover film with no S7 pack gets three 1280x720 thumbnails from its own frames, named for the studio", async (t) => {
  if (!hasFfmpeg()) return t.skip("ffmpeg is not installed");
  if (!findFont()) return t.skip("no bold font on this machine");
  const dir = mkdtempSync(join(tmpdir(), "vthumb-"));
  try {
    const film = join(dir, "film.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "mandelbrot=size=1280x720:rate=10", "-t", "70", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", film]);
    const run = join(dir, "run");
    const out = join(dir, "out");
    mkdirSync(run);
    mkdirSync(out);
    writeFileSync(join(run, "upload-kit.json"), JSON.stringify({ title: "Skyline Bridge Collapse: What Went Wrong", titles: ["Skyline Bridge Collapse: What Went Wrong", "The Bolt Nobody Checked"], thumbnails: [{ id: "TH-A", words: "THE TEST LIED" }] }));
    const timeline = { durationSeconds: 70, video: [shot("SC1", 8, 14, { url: "a" }), shot("SC2", 28, 34, { url: "b", relevance: 0.8 }), shot("SC3", 48, 54, { url: "c", relevance: 0.7 }), shot("SC4", 60, 64, { type: "card", url: null })] };
    const r = await voiceThumbnails({ film, timeline, run, out });
    assert.equal(r.thumbnails.length, 3, r.note);
    for (const k of ["A", "B", "C"]) {
      const file = join(out, `thumb-${k}.jpg`);
      assert.ok(existsSync(file), `thumb-${k}.jpg`);
      assert.ok(statSync(file).size < 2_000_000, "under YouTube's 2 MB");
      const dims = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", file]).toString().trim();
      assert.equal(dims, "1280x720");
    }
    const written = JSON.parse(readFileSync(join(out, "thumbnails.json"), "utf8"));
    assert.equal(written.thumbnails.length, 3);
    assert.ok(written.thumbnails.every((x) => !/TEST LIED/.test(x.words)), "never the generic placeholder words");
    // Three different pictures: the frames come from three different scenes of the film.
    assert.equal(new Set(written.thumbnails.map((x) => x.frameFrom)).size, 3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a film whose timeline cannot be read says why instead of throwing", async () => {
  const r = await voiceThumbnails({ film: "nope.mp4", timeline: join(tmpdir(), "no-such-timeline.json"), out: tmpdir() });
  assert.equal(r.thumbnails.length, 0);
  assert.match(r.note, /timeline/);
});
