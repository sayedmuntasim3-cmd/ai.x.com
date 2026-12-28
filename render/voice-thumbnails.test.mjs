import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { thumbnailStyleCheck } from "../engine/src/packaging.mjs";
import { findFont } from "./shorts.mjs";
import { THUMBNAIL_STYLE } from "./thumbnails.mjs";
import { commonsAsks, commonsPictures, titledFirst } from "./thumb-pictures.mjs";
import { coverCrop, focalPoint, layWords, paperContrast } from "./thumb-compose.mjs";
import { conceptWords, frameUsable, rankShots, shotOnTopic, thumbnailWordsFor, trueThumbnails, voiceThumbnails } from "./voice-thumbnails.mjs";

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
    // 15 Dec: an AI scene is never a thumbnail (photo-poor's flags and applyAiScenes' licence).
    shot("SC12", 86, 89, { ai: true, aiGenerated: true, relevance: 0.95 }),
    shot("SC13", 45, 48, { licence: "AI-generated scene (disclosed in YouTube Studio)", relevance: 0.95 }),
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
    // A 1080p film whose frames have one clear subject (a wreck-coloured block with detail) on a plain ground.
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x2a3440:s=1920x1080:rate=10", "-vf", "drawbox=x=1000:y=0:w=900:h=1080:c=0xd2691e:t=fill,drawbox=x=1380:y=420:w=120:h=120:c=0xffffff:t=fill,drawbox=x=1040:y=40:w=820:h=1000:c=0x5a3010:t=10,drawbox=x=1100:y=100:w=700:h=880:c=0x5a3010:t=10,eq=brightness=0.25*sin(t/5):eval=frame,noise=alls=10:allf=t", "-t", "70", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", film]);
    const run = join(dir, "run");
    const out = join(dir, "out");
    mkdirSync(run);
    mkdirSync(out);
    writeFileSync(join(run, "upload-kit.json"), JSON.stringify({ title: "Skyline Bridge Collapse: What Went Wrong", titles: ["Skyline Bridge Collapse: What Went Wrong", "The Bolt Nobody Checked"], thumbnails: [{ id: "TH-A", words: "THE TEST LIED" }] }));
    const timeline = { durationSeconds: 70, video: [shot("SC1", 8, 14, { url: "a" }), shot("SC2", 28, 34, { url: "b", relevance: 0.8 }), shot("SC3", 48, 54, { url: "c", relevance: 0.7 }), shot("SC4", 60, 64, { type: "card", url: null })] };
    // No archive answers (offline): the film's own frames are the fallback.
    const r = await voiceThumbnails({ film, timeline, run, out, fetch: async () => new Response("", { status: 404 }) });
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
    // Every one measured against the hero rules (BIG-7 PART 2).
    for (const x of written.thumbnails) {
      assert.ok(x.subjectPct >= 40, `${x.id} subject ${x.subjectPct}%`);
      assert.ok(x.capHeightPct >= 15, `${x.id} cap ${x.capHeightPct}%`);
      assert.ok(x.sourcePx >= 1280, `${x.id} ${x.sourcePx} source px`);
      assert.equal(x.plan.edgeDrawing, false);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a film whose timeline cannot be read says why instead of throwing", async () => {
  const r = await voiceThumbnails({ film: "nope.mp4", timeline: join(tmpdir(), "no-such-timeline.json"), out: tmpdir() });
  assert.equal(r.thumbnails.length, 0);
  assert.match(r.note, /timeline/);
});

test("the concept words come from the narration: an old kit's cut '600 PEOPLE' never returns", () => {
  const narration = "On the evening of July 17, 1981, about 1 ,600 people packed the lobby. They came to dance. Within seconds 114 people were dead. It was a small change in how a few steel rods were arranged.";
  const w = conceptWords({ narration, topic: "Hyatt Regency walkway collapse, Kansas City, 1981", kitWords: ["600 PEOPLE", "THEY CAME TO DANCE", "HYATT REGENCY WALKWAY"] });
  assert.deepEqual(w, ["114 DEAD", "A SMALL CHANGE", "THEY CAME TO DANCE"]);
  assert.ok(!w.includes("600 PEOPLE"));
});

test("true pictures of the subject become three different concepts, each measured readable (contrast, phone size)", async (t) => {
  if (!hasFfmpeg()) return t.skip("ffmpeg is not installed");
  const dir = mkdtempSync(join(tmpdir(), "vtrue-"));
  try {
    const run = join(dir, "run");
    const out = join(dir, "out");
    mkdirSync(run);
    mkdirSync(out);
    writeFileSync(join(run, "understanding.json"), JSON.stringify({ topic: "Skyline Bridge collapse, Springfield, 1990", scenes: [{ narration: "That night 41 people died. It was a single bolt. They never saw it coming." }] }));
    const pic = (/** @type {string} */ name, /** @type {string} */ src, /** @type {number} */ w, /** @type {number} */ h) => {
      const file = join(dir, `${name}.png`);
      execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `${src}=size=${w}x${h}`, "-frames:v", "1", file]);
      return file;
    };
    const pictures = [
      { id: "1", source: "wikimedia", title: "Skyline Bridge collapse aftermath", file: pic("a", "testsrc2", 900, 600), width: 900, height: 600, page: "https://commons.wikimedia.org/wiki/File:A", license: "Public domain" },
      { id: "2", source: "wikimedia", title: "Skyline Bridge failed bolt connection", file: pic("b", "mandelbrot", 800, 500), width: 800, height: 500, license: "CC BY 4.0" },
      { id: "3", source: "wikimedia", title: "Skyline Bridge Springfield in 1985", file: pic("c", "smptehdbars", 600, 800), width: 600, height: 800, license: "Public domain" },
      { id: "4", source: "wikimedia", title: "Village drone shot", file: pic("d", "testsrc", 1920, 1080), width: 1920, height: 1080, license: "CC0" },
    ];
    const r = await trueThumbnails({ film: "", timeline: { video: [] }, run, out, pictures });
    assert.ok(r, "drawn");
    assert.equal(r.thumbnails.length, 3, JSON.stringify(r.refused));
    assert.deepEqual(r.thumbnails.slice(0, 2).map((x) => x.words), ["41 DEAD", "A SINGLE BOLT"]);
    assert.equal(new Set(r.thumbnails.map((x) => x.concept)).size, 3, "three different ideas");
    for (const x of r.thumbnails) {
      assert.ok(x.contrast >= 4.5, `${x.id} contrast ${x.contrast}`);
      assert.ok(x.phonePx >= 12, `${x.id} ${x.phonePx} px on a phone`);
      assert.ok(!/Village/.test(x.picture), "an off-topic picture is never used");
      const dims = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", x.file]).toString().trim();
      assert.equal(dims, "1280x720");
    }
    const written = JSON.parse(readFileSync(join(out, "thumbnails.json"), "utf8"));
    assert.equal(written.source, "true-pictures");
    assert.ok(written.thumbnails.every((/** @type {any} */ x) => x.credit?.title), "every picture is credited");
    assert.ok(existsSync(join(out, "thumb-A.jpg")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the archive asks name the subject; only free, unrestricted bitmaps are kept (share-alike is refused with its switch off)", (t) => { process.env.ZUPONA_SHARE_ALIKE = "off"; t.after(() => { delete process.env.ZUPONA_SHARE_ALIKE; });
  assert.deepEqual(commonsAsks("Hyatt Regency walkway collapse, Kansas City, 1981"), ['incategory:"Hyatt Regency walkway collapse"', "Hyatt Regency walkway collapse", 'incategory:"Hyatt Regency walkway"', "Hyatt Regency walkway", "hyatt kansas city"]);
  // The thing is asked for without the event's word too; a town alone is not.
  assert.ok(commonsAsks("Old River Control Structure 1973 flood").includes("Old River Control Structure"));
  assert.ok(!commonsAsks("Johnstown Flood").includes("Johnstown"));
  assert.deepEqual(titledFirst([{ title: "Bonnet Carre Spillway 1973" }, { title: "USACE Old River Control Structure" }], "Old River Control Structure 1973 flood").map((p) => p.title), ["USACE Old River Control Structure", "Bonnet Carre Spillway 1973"]);
  const page = (/** @type {number} */ id, /** @type {string} */ mime, /** @type {string} */ lic, extra = {}) => ({ pageid: id, title: `File:P${id}.x`, imageinfo: [{ mime, url: `https://u/${id}`, width: 500, height: 400, extmetadata: { LicenseShortName: { value: lic }, ...extra } }] });
  const got = commonsPictures({ query: { pages: [page(1, "image/gif", "Public domain"), page(2, "image/jpeg", "CC BY-SA 4.0"), page(3, "application/pdf", "Public domain"), page(4, "image/png", "CC BY 4.0"), page(5, "image/jpeg", "Public domain", { Restrictions: { value: "trademarked" } })] } });
  assert.deepEqual(got.map((p) => p.id), ["wikimedia:1", "wikimedia:4"]);
});

test("the words are laid out as large as the style allows; the crop keeps the focal point; contrast is measured", () => {
  const one = layWords("114 DEAD", 1120);
  assert.equal(one.lines.length, 1);
  assert.ok(one.size >= 150, `${one.size}`);
  const two = layWords("THEY CAME TO DANCE", 1120);
  assert.equal(two.lines.length, 2);
  assert.ok(two.size >= 108);
  const c = coverCrop({ pw: 480, ph: 330, w: 1280, h: 720, fx: 0.8, fy: 0.5, tx: 640, ty: 360 });
  assert.ok(c.x >= 0 && c.x <= c.sw - 1280);
  assert.ok(paperContrast(20) > 12 && paperContrast(200) < 2);
  const map = new Uint8Array(64 * 36);
  for (let y = 20; y < 28; y += 1) for (let x = 44; x < 52; x += 1) map[y * 64 + x] = 255;
  const f = focalPoint(map);
  assert.ok(Math.abs(f.x - 960) < 100 && Math.abs(f.y - 480) < 100, JSON.stringify(f));
});

test("the kit redo writes ranked titles and one title per drawn thumbnail, never touching the film's own kit", async () => {
  const { kitRedo } = await import("./kit-redo.mjs");
  const dir = mkdtempSync(join(tmpdir(), "kredo-"));
  try {
    const run = join(dir, "run");
    const out = join(dir, "out");
    mkdirSync(run);
    mkdirSync(out);
    writeFileSync(join(run, "understanding.json"), JSON.stringify({ topic: "Hyatt Regency walkway collapse, Kansas City, 1981", scenes: [{ sc: "SC0001", start: 0, end: 30, narration: "About 1 ,600 people came. It was a small change in how the rods were arranged. In the end, 114 people died." }] }));
    writeFileSync(join(run, "upload-kit.json"), JSON.stringify({ title: "old", titles: ["old"] }));
    writeFileSync(join(out, "thumbnails.json"), JSON.stringify({ thumbnails: [{ id: "TH-A", words: "114 DEAD" }, { id: "TH-B", words: "A SMALL CHANGE" }, { id: "TH-C", words: "THEY CAME TO DANCE" }] }));
    const kit = kitRedo({ run, out });
    assert.ok(kit);
    const redo = JSON.parse(readFileSync(join(out, "upload-kit.redo.json"), "utf8"));
    assert.equal(redo.pairs.length, 3);
    assert.ok(!/114/.test(redo.pairs[0].title), "the 114 thumbnail is not tested with a title that repeats 114");
    assert.equal(JSON.parse(readFileSync(join(run, "upload-kit.json"), "utf8")).title, "old", "the film's own kit is untouched");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a kit headline with no place name still finds the topic's marked heroes (the bank D1 refreshed names the topic)", async () => {
  const { mkdtempSync, writeFileSync, mkdirSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { heroesFor } = await import("../engine/src/thumb-hero.mjs");
  const { THUMB_HEROES } = await import("./voice-thumbnails.mjs");
  assert.equal(heroesFor(THUMB_HEROES, "How A Small Change Killed 114 People"), null, "the headline alone matches nothing (run 47777311874: 0 of 3)");
  assert.ok(heroesFor(THUMB_HEROES, "hyatt regency walkway"), "the bank's topic id matches the marked heroes");
});

test("a topic nobody banked: a picture must name the event in its own record (a rocket stood on a dam film, 22 Dec)", () => {
  const ok = shotOnTopic(undefined, "Johnstown Flood");
  assert.equal(ok({ chip: "Johnstown Flood, 1889" }), true);
  assert.equal(ok({ chip: "SLS rocket on the pad", brief: "Johnstown Flood" }), false);
});
