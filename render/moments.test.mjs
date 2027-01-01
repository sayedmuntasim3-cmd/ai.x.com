import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { findMoments, mediaRecords } from "./moments.mjs";
import { failureAsks } from "./thumb-pictures.mjs";
import { distinctSourcesFirst, realName, showsEvent, deadBelong, fairWords, namesIt, offTheHour, pictureTurns, popThumbnails, popWords, thumbRank } from "./thumb-pop.mjs";
import { chooseBest } from "./thumb-guarantee.mjs";
import { shotOnTopic, topicSeed } from "./voice-thumbnails.mjs";
import { jpegSize } from "./asset-rank/size-probe.mjs";
import { wearRecord } from "../engine/src/credit-chips.mjs";

const SAID = "There was a problem with the rock, and the engineers knew about it. Geologists warned that the rock was fractured. The dam collapsed. It was a small mistake in the plans. 11 people died.";
const have = (/** @type {string[]} */ a) => { try { execFileSync(a[0], a.slice(1), { stdio: "ignore" }); return true; } catch { return false; } };
const FFMPEG = have(["ffmpeg", "-version"]), PIL = have(["python3", "-c", "import PIL, numpy"]);
const paint = (/** @type {string} */ f, /** @type {string} */ src) => execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", src, "-frames:v", "1", f]);

test("our own words never vouch for a picture (the Hoover Dam thumbnail of 21 Dec)", () => {
  const on = shotOnTopic(topicSeed("Teton Dam"));
  assert.equal(on({ brief: "the Teton Dam fails", sourceTitle: "Hoover Dam Construction Equipment", sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Hoover_Dam_Construction_Equipment.tif" }), false);
  assert.equal(on({ brief: "water", sourceTitle: "Breach of Teton Dam", sourcePageUrl: "" }), true);
});

test("a shot that takes another picture takes its record and its credit", () => {
  const v = wearRecord({ id: "S", sourceTitle: "Hoover Dam", credit: "Wikimedia Commons, CC BY", chip: "Wikimedia Commons, CC BY" }, { url: "https://archive.org/download/x/x.mp4", sourcePageUrl: "https://archive.org/details/x", title: "One Saturday Morning", licence: "CC0" });
  assert.equal(v.sourceTitle, "One Saturday Morning");
  assert.match(v.chip, /Internet Archive/);
  assert.equal(wearRecord({ chip: "THE SPILLWAY", credit: "Pixabay" }, { url: "a", title: "b" }).chip, "THE SPILLWAY", "a lower-third stays");
});

test("words: the film's claims first; pictures: colour photographs before black and white and small old film", () => {
  const w = popWords({ narration: SAID, topic: "Teton Dam", title: "How It Failed" });
  assert.deepEqual(w.slice(0, 3).map((x) => x.words), ["THEY KNEW", "A SMALL MISTAKE", "11 DEAD"]); // "Geologists warned that ..." does not say who was told (lead, 23 Dec)
  const m = { title: "Breach", score: 1, match: 0.32, width: 1900, colour: 43, contrast: 43 };
  assert.ok(thumbRank(m) > thumbRank({ ...m, colour: 4, contrast: 77 }));
  assert.ok(thumbRank({ ...m, width: 350 }) > thumbRank({ ...m, width: 640, kind: "video" }));
  // The two real Teton photographs: the 350 px one gave a grey smear.
  assert.ok(thumbRank({"title": "Teton Dam failure", "score": 1, "match": 0.313, "width": 350, "colour": 34, "contrast": 67.2}) < thumbRank({"title": "Teton Dam Break", "score": 0.998, "match": 0.322, "width": 3995, "colour": 4.4, "contrast": 77.1}), "a tiny photograph is a smear at thumbnail size");
  // The next Teton film: a blurred 480-line film frame with a sure outline must not beat a sharp photograph.
  assert.ok(thumbRank({"kind": "video", "title": "One Saturday Morning (1976 Teton Dam Disaster documentary)", "score": 0.999, "match": 0.3181, "width": 640, "colour": 37.8, "contrast": 35.7, "people": 0.02, "cutout": {"sure": 0.849, "share": 0.018}}) < thumbRank({"kind": "image", "title": "Teton Dam Break", "score": 0.998, "match": 0.3215, "width": 3995, "colour": 4.4, "contrast": 77.1, "people": 0, "cutout": {"sure": 0.416, "share": 0.314}}), "old film comes after a large photograph, outline or not");
  assert.equal(thumbRank({ ...m, title: "Teton Dam 3D rendering" }), -1);
  // Deepwater, 23 Dec: smoke of oil burned on purpose led the film's thumbnails, and a calm sea came second.
  assert.equal(thumbRank({ ...m, title: "Smoke from controlled oil fire in Gulf of Mexico after Deepwater Horizon Oil Spill" }), -1);
  // The film of 24 Dec wore the gas flared off weeks later as if it were the explosion.
  for (const title of ["Burning gas from Deepwater Horizon oil spill 2010-05-16", "Gas flares at night over the Deepwater Horizon well", "NIOSH Deepwater Horizon Emergency Response Efforts (8743408863)"]) assert.equal(thumbRank({ ...m, title }), -1);
  assert.ok(thumbRank({ ...m, title: "Smoke over the burning Deepwater Horizon" }) > 1);
  assert.ok(thumbRank({ ...m, title: "Deepwater Horizon explosion oil spill Gulf of Mexico" }) < thumbRank({ ...m, title: "Deepwater Horizon fire" }) - 1);
});

test("the best thumbnail is the best picture and claim of the event, before a hero nobody looked at", () => {
  assert.equal(chooseBest([{ id: "TH-A", source: "hero", subjectPct: 90, capHeightPct: 18, words: "11 DEAD" }, { id: "TH-B", source: "hero", layout: "pop", quality: 1.9, words: "A TINY GAP" }, { id: "TH-C", source: "hero", layout: "pop", quality: 2.8, words: "THEY KNEW" }])?.id, "TH-C");
});

test("the run's own search answers are read whatever their shape", () => {
  assert.equal(mediaRecords({ shots: [{ ranked: [{ pick: { mediaUrl: "https://a/1.jpg", title: "x" } }] }], bank: [{ url: "https://a/2.jpg", sourcePageUrl: "p" }] }).length, 2);
});

test("moments are kept, written down and never stop the film", { skip: !FFMPEG }, async () => {
  const run = mkdtempSync(join(tmpdir(), "moments-"));
  writeFileSync(join(run, "understanding.json"), JSON.stringify({ scenes: [{ narration: SAID }] }));
  const pic = join(run, "p.jpg");
  paint(pic, "testsrc2=s=1600x900");
  const got = globalThis.fetch;
  globalThis.fetch = /** @type {any} */ (async () => new Response(readFileSync(pic)));
  try {
    writeFileSync(join(run, "candidates-C1.json"), JSON.stringify([{ mediaUrl: "https://a/breach.jpg", kind: "image", title: "Breach of Teton Dam", width: 1600 }, { mediaUrl: "https://a/h.jpg", kind: "image", title: "Hoover Dam" }]));
    const r = await findMoments({ run, topic: "Teton Dam", commons: false, look: async (q) => ({ seen: q.files.length, top: q.files.map((/** @type {string} */ file) => ({ file, score: 0.9, match: 0.31, rank: 0.76, focus: { x: 0.5, y: 0.5, rx: 0.3, ry: 0.3 }, heat: [[1]], colour: 40, contrast: 50, sharp: 9 })) }) });
    assert.equal(r.seen, 1);
    assert.equal(r.noun, "dam");
    assert.ok(existsSync(join(run, r.moments[0].file)));
    const bad = await findMoments({ run, topic: "Teton Dam", commons: false, look: async () => { throw new Error("no torch"); } });
    assert.deepEqual(bad.moments, []);
    assert.match(JSON.parse(readFileSync(join(run, "moments.json"), "utf8")).note, /no torch/);
  } finally { globalThis.fetch = got; }
});

test("a drawn thumbnail is 1280x720, its words big and off the failure", { skip: !FFMPEG || !PIL }, async () => {
  const run = mkdtempSync(join(tmpdir(), "pop-"));
  mkdirSync(join(run, "moments"));
  /** @type {string[]} */ const log = [];
  const heat = Array.from({ length: 4 }, () => [0, 0, 0, 0, 0.6, 1, 1]);
  const moments = ["#3a5a80", "#805a3a", "#4a803a"].map((c, i) => {
    paint(join(run, `moments/m0${i}.jpg`), `color=${c}:s=2400x1350,drawbox=x=1500:y=375:w=675:h=630:color=orange:t=fill,noise=alls=12`);
    return { id: `m${i}`, kind: "image", file: `moments/m0${i}.jpg`, title: `Breach of Teton Dam ${i}`, page: `https://c/${i}`, width: 2400, score: 0.95, match: 0.31, colour: 40, contrast: 50, focus: { x: 0.8, y: 0.5, rx: 0.2, ry: 0.3 }, heat };
  });
  writeFileSync(join(run, "moments.json"), JSON.stringify({ moments }));
  const r = await popThumbnails({ run, out: run, topic: "Teton Dam", narration: SAID, title: "How It Failed", model: null, log: (l) => log.push(l) });
  assert.equal(r.length, 3, log.join("\n"));
  assert.equal(new Set(r.map((t) => t.words)).size, 3);
  for (const t of r.filter((x) => x.words)) { // the kind with no words has none to measure (1 Jan 2027)
    const s = jpegSize(readFileSync(t.file));
    assert.deepEqual([s?.width, s?.height], [1280, 720]);
    assert.ok(t.capHeightPct >= 15 && t.coversPct <= 30 && t.wordsProof);
  }
  // A film with one line to wear still gets three thumbnails, each on another picture (the line twice and the picture alone).
  const one = await popThumbnails({ run, out: run, topic: "Teton Dam", narration: "11 people died that day.", title: "How It Failed", model: null, log: (l) => log.push(l) });
  assert.deepEqual(one.map((t) => t.words), ["11 DEAD", "11 DEAD", ""], log.join("\n")); // the third is the photograph alone
  assert.equal(new Set(one.map((t) => t.moment)).size, 3);
  assert.match(fileURLToPath(new URL("./thumb-pop.py", import.meta.url)), /thumb-pop/);
});

test("a blaming claim never stands beside a real person, and one clear thing ranks a picture up", () => {
  assert.equal(fairWords({ device: "knew" }, { people: 0.2 }), false);
  assert.equal(fairWords({ device: "nobody" }, { people: 0.02, title: "Bridge Collapse Rescuers" }), false);
  assert.equal(fairWords({ device: "gone" }, { people: 0.2 }), true);
  assert.equal(fairWords({ device: "knew" }, { people: 0 }), true);
  const m = { title: "Bridge collapse", score: 0.9, match: 0.33, width: 1600, colour: 40, contrast: 60, kind: "image" };
  assert.ok(thumbRank({ ...m, cutout: { sure: 0.8, share: 0.03 } }) > thumbRank(m));
  assert.ok(thumbRank({ ...m, people: 0.3 }) < thumbRank(m));
});

test("the render's own plan opens on the moments: they reach the cold open through renderFilm (lost there on 22 Dec)", { skip: !FFMPEG }, async () => {
  const { renderFilm } = await import("./render-film.mjs");
  const dir = mkdtempSync(join(tmpdir(), "open-")), still = join(dir, "a.jpg"), planFile = join(dir, "plan", "timeline.json");
  paint(still, "testsrc2=s=1280x720");
  const shot = (/** @type {number} */ i) => ({ id: `SC000${i + 1}-1`, scene: `SC000${i + 1}`, shot: 1, start: i * 4, end: (i + 1) * 4, frames: 120, type: "clip", still: true, url: `https://upload.wikimedia.org/${i}.jpg`, sourceTitle: "Teton Dam", sourcePageUrl: "https://commons.wikimedia.org/x", licence: "CC0", text: "", brief: "the dam", motion: "push", move: { kind: "push" } });
  const timeline = /** @type {any} */ ({ video: [0, 1, 2, 3].map(shot), durationSeconds: 16, fps: 30, width: 640, height: 360, narration: [], captions: [], music: [], sfx: [], notes: [], look: "documentary", stats: { clips: 4, cards: 0, black: 0, scenes: 4 } });
  const url = "https://archive.org/download/teton/teton.mp4";
  const moments = { moments: [{ id: "m0", kind: "video", url, at: 200, seconds: 900, width: 640, score: 1, title: "Teton Dam failure", page: "https://archive.org/details/teton", license: "CC0" }] };
  await renderFilm(/** @type {any} */ ({ timeline, planFile, guard: true, moments, workDir: join(dir, "work"), outFile: join(dir, "o.mp4"), fetchClip: async () => still, concurrency: 1 }));
  const first = JSON.parse(readFileSync(planFile, "utf8")).video[0];
  assert.equal(first.url, url);
  assert.equal(first.coldOpen, true);
  assert.ok(first.sourceIn > 190, "from the failure itself, not the old film's title page");
});

test("held footage past the end of a short clip stays inside it (it would become a text card)", { skip: !FFMPEG }, async () => {
  const { insideClip, safeClipWindow } = await import("./clip-probe.mjs");
  const file = join(mkdtempSync(join(tmpdir(), "held-")), "a.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=320x180:r=30:d=5", file]);
  const at = await insideClip({ file, at: 5.5, need: 2 });
  assert.ok(at > 2 && at <= 3, String(at));
  assert.equal((await safeClipWindow({ file, at, need: 2 })).clean, true);
  assert.equal(await insideClip({ file, at: 1, need: 2 }), 1);
  assert.equal(await insideClip({ file, at: 4, need: 9 }), 0);
});

test("a fact about a structure goes only on its own picture; a warning needs somebody who was told", () => {
  const morganza = { title: "Morganza Spillway 20 bays open", description: "Old River Control flood fight" };
  assert.equal(namesIt(morganza, "Old River Control Structure"), false);
  assert.equal(namesIt({ title: "Old River Control Structure Complex" }, "Old River Control Structure"), true);
  assert.equal(namesIt({ title: "Old River Auxillary Control Structure" }, "Old River Control Structure"), false);
  assert.equal(namesIt({ title: "316333 007-p", description: "Another view of the St Francis Dam Collapse" }, "St. Francis Dam"), true);
  const words = (/** @type {string} */ narration) => popWords({ narration, topic: "Johnstown Flood" }).map((w) => w.words);
  assert.ok(words("A steel company warned the owners of a dam that it was a menace.").includes("THEY WERE WARNED"));
  assert.ok(!words("Writing 6 years after the explosion, the board warned them of hidden faults.").includes("THEY WERE WARNED"));
  assert.ok(!words("It was a Monday.").includes("BUT WHY?"));
});

test("a much weaker picture waits until the best one has been shown again, closer", () => {
  const best = { id: "breach", kind: "image", width: 1930, thumb: 3.27 }, near = { id: "leak", kind: "image", width: 2795, thumb: 2.54 }, weak = { id: "rock", kind: "image", width: 3995, thumb: 1.43 };
  assert.deepEqual(pictureTurns([best, near, weak]).map((m) => `${m.id}${m.vary ?? ""}`), ["breach", "leak", "breach1", "leak1", "breach2", "leak2", "rock"]);
  // Three good pictures: three different thumbnails, as before.
  assert.deepEqual(pictureTurns([best, near, { ...weak, thumb: 2.4 }]).slice(0, 3).map((m) => m.id), ["breach", "leak", "rock"]);
  // A small photograph or an old film's frame would smear if it were shown closer.
  assert.deepEqual(pictureTurns([{ ...best, width: 900 }, weak]).map((m) => m.id), ["breach", "rock"]);
  assert.deepEqual(pictureTurns([{ ...best, kind: "video" }, weak]).map((m) => m.id), ["breach", "rock"]);
  assert.deepEqual(pictureTurns([]), []);
});

test("a picture that hardly shows the failure comes after one that does", () => {
  const toll = { kind: "image", title: "Tacoma Narrows Bridge toll lanes", width: 5000, score: 0.911, match: 0.2413, contrast: 60, colour: 0 };
  assert.ok(thumbRank({ ...toll, title: "Tacoma Narrows Bridge torsional motion", match: 0.2921 }) > thumbRank(toll));
  assert.ok(thumbRank(toll) < thumbRank({ ...toll, match: 0.27 }));
});

test("a toy, a medal or a plate of the subject is not the subject", () => {
  const m = { kind: "image", width: 4000, score: 1, match: 0.3, contrast: 50, colour: 40 };
  for (const title of ["Expo 2010 Panama Pavilion- Panama Canal Lock Model", "Medaglia celebrativa costruzione diga del Vajont", "Titanic replica", "SETAF-AF remembers Vajont Dam", "Speech of Queen Elizabeth II for the opening of the Channel Tunnel (1994)"]) assert.equal(thumbRank({ ...m, title }), -1, title);
  assert.ok(thumbRank({ ...m, title: "Panama Canal construction" }) > 0);
});

test("the split spillway goes before the same dam on a calm day", () => {
  const calm = { kind: "image", title: "Oroville dam aerial", width: 4096, score: 0.953, match: 0.2911, colour: 51, contrast: 50 };
  assert.ok(thumbRank({ kind: "image", title: "Oroville Dam split main spillway", width: 1200, score: 0.998, match: 0.3112, colour: 25.4, contrast: 50 }) > thumbRank(calm));
});

test("a bare length is no thumbnail line", () => {
  const words = popWords({ narration: "The bridge carried a highway 150 feet above a river. 43 people died.", topic: "Morandi Bridge", title: "x" }).map((w) => w.words);
  assert.deepEqual(words, ["43 DEAD"]);
});

test("the days after the event are not the event", () => {
  const rig = { kind: "image", title: "Deepwater Horizon rig on fire", width: 1024, score: 1, match: 0.32, contrast: 50, colour: 33 };
  assert.ok(thumbRank(rig) > thumbRank({ ...rig, title: "Deepwater Horizon Flaring Operation", width: 2743, match: 0.336, colour: 44 }));
  assert.deepEqual(failureAsks("Deepwater Horizon", "oil rig"), ["deepwater horizon fire", "deepwater horizon explosion"]);
  assert.deepEqual(failureAsks("Teton Dam", "dam").map((a) => a.split(" ").pop()), ["breach", "failure"]);
});

test("a caption that tells the event is not a picture of it (Deepwater film 751: a clean-up ship wore 1 BENT PIPE)", () => {
  const m = { kind: "image", width: 2000, score: 3, match: 0.3, contrast: 60, colour: 45 };
  const ship = "GULF OF MEXICO, May 22, 2010 -- Vessels conduct skimming operations in the Gulf of Mexico near the site of the Deepwater Horizon incident May 16, 2010. The Deepwater Horizon, a mobile offshore drilling unit, exploded April 20, 2010 and sank two days later.";
  assert.equal(thumbRank({ ...m, title: ship }), -1);
  assert.equal(thumbRank({ ...m, title: "Workers clean the shoreline of Grand Isle following the Deepwater Horizon explosion" }), -1);
  for (const title of ["Skimming vessels near the Deepwater Horizon on fire", "Deepwater Horizon offshore drilling unit on fire 2010", "St. Francis Dam ruins after the failure of March 1928", "Two days after the explosion"]) assert.ok(thumbRank({ ...m, title }) > 0, title);
});

test("a film about a failure wears pictures of its own time, and of the thing itself, first (St. Francis, 23 Dec)", () => {
  const o = { topic: "St. Francis Dam failure 1928", year: 1928, disaster: true };
  assert.ok(offTheHour({ title: "Saint Francis Dam Ruins Looking Southwest 2006" }, o) >= 2);
  // Said in words, with no year (Deepwater run 51698831831: another rig's floor wore "11 DEAD").
  const rig = { topic: "Deepwater Horizon explosion 2010", year: 2010, disaster: true };
  for (const title of ["BSEE 10 Years After Deepwater Horizon- Promoting Safety", "Teton Dam, forty years later", "Deepwater Horizon tenth anniversary", "A decade after the spill"]) assert.ok(offTheHour({ title }, rig) >= 2, title);
  for (const title of ["Deepwater Horizon fire 2010-04-21", "Two days after the explosion", "Five year old dam breaks"]) assert.equal(offTheHour({ title }, rig), 0, title);
  assert.ok(offTheHour({ title: "Standing section", date: "2009-04-23", colour: 40 }, o) >= 2);
  // The day a grey print was scanned is not the day it was taken.
  assert.equal(offTheHour({ title: "Standing section", date: "2009-04-23", colour: 1 }, o), 0);
  assert.ok(offTheHour({ title: "First water into the aqueduct" }, o) > 1);
  assert.equal(offTheHour({ title: "Remains of the St. Francis Dam" }, o), 0);
  // Dated only before the event: the work standing, not the failure (Oroville run 52414750963 led with a 2011 spillway photograph).
  const oroville = { topic: "Oroville Dam spillway failure 2017", year: 2017, disaster: true };
  assert.ok(offTheHour({ title: "Oroville Dam main spillway 30 March 2011" }, oroville) >= 1.2);
  assert.equal(offTheHour({ title: "Lake Oroville Spillways February 12, 2017" }, oroville), 0);
  assert.equal(offTheHour({ title: "Oroville main spillway, built 1968, broken in 2017" }, oroville), 0);
  assert.equal(offTheHour({ title: "Oroville Dam main spillway 30 March 2011" }, { ...oroville, disaster: false }), 0);
  // A megaproject's own fresh colour pictures are its best ones.
  assert.equal(offTheHour({ title: "Hoover Dam 2015" }, { topic: "Hoover Dam", year: 1935, disaster: false }), 0);
  assert.equal(namesIt({ title: "Saint Francis Dam ruins" }, "St. Francis Dam failure 1928"), true);
});

test("a flame stays orange: neither its own glow nor its brightness is taken for a colour cast", { skip: !PIL && "Pillow or numpy missing" }, () => {
  const py = fileURLToPath(new URL("./thumb-pop.py", import.meta.url));
  const code = `
import sys, json, runpy
import numpy as np
from PIL import Image
g = runpy.run_path(sys.argv[1], run_name="lib")
out = []
for share in (0.35, 0.7):
    a = np.full((g["H"], g["W"], 3), (32, 15, 8), np.uint8)
    n = int(g["W"] * share)
    a[:, :n] = (250, 150, 30)
    a[:, : n // 4] = (255, 215, 110)
    o = np.asarray(g["grade"](Image.fromarray(a), {"x": share / 2, "y": 0.5, "rx": 0.4, "ry": 0.4}, None)).astype(float)
    out.append([o[300:420, n // 2 : n // 2 + 60].mean((0, 1)).tolist(), o[300:420, 20 : n // 5].mean((0, 1)).tolist()])
print(json.dumps(out))
`;
  const r = spawnSync("python3", ["-c", code, py], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  for (const [orange, yellow] of JSON.parse(r.stdout)) {
    assert.ok(orange[0] > orange[1] * 1.2 && orange[1] > orange[2], `orange came out ${orange}`);
    assert.ok(yellow[0] >= yellow[1] && yellow[1] > yellow[2], `yellow came out ${yellow}`);
  }
});

test("a death count comes last of all, a line that repeats the title just before it (25 and 26 Dec)", () => {
  const narration = "For forty years, nobody checked the plates. It was a design error. 2,209 people died.";
  const w = (/** @type {string} */ title) => popWords({ narration, topic: "I-35W Bridge", title }).map((x) => x.words);
  assert.deepEqual(w("Why It Fell"), ["MISSED FOR 40 YEARS", "A DESIGN MISTAKE", "2,209 DEAD"]);
  assert.deepEqual(w("The Mistake Behind the Bridge"), ["MISSED FOR 40 YEARS", "A DESIGN MISTAKE", "2,209 DEAD"]);
});

test("the dark side: words left, the failure right, corner clear; a stereo card loses its mount", { skip: !FFMPEG || !PIL }, async () => {
  const run = mkdtempSync(join(tmpdir(), "panel-"));
  mkdirSync(join(run, "moments"));
  paint(join(run, "moments/a.jpg"), "color=#3a5a80:s=2400x1350,drawbox=x=1500:y=375:w=675:h=630:color=orange:t=fill,noise=alls=12");
  const moment = { id: "a", kind: "image", file: "moments/a.jpg", title: "Breach of Teton Dam", page: "https://c/a", width: 2400, score: 0.95, match: 0.31, colour: 40, contrast: 50, focus: { x: 0.8, y: 0.5, rx: 0.2, ry: 0.3 }, heat: Array.from({ length: 4 }, () => [0, 0, 0, 0, 0.6, 1, 1]) };
  // A stock clip that only shares a loose word with the event never becomes its thumbnail.
  const stock = { ...moment, id: "s", score: 2, title: "dam, drought, dry lakebed, drone", page: "https://pixabay.com/videos/id-89833/" };
  writeFileSync(join(run, "moments.json"), JSON.stringify({ moments: [stock, moment] }));
  // Since 1 Jan 2027 the whole photograph with one line across it may lead the set; the dark-side panel keeps its own rules (`full: false`).
  const t = (await popThumbnails({ run, out: run, topic: "Teton Dam", narration: "It was a design error.", title: "How It Failed", model: null, count: 1, full: false }))[0];
  assert.equal(t.look, "panel");
  assert.equal(t.moment, "a");
  assert.equal(t.words, "A DESIGN MISTAKE");
  assert.ok(t.capHeightPct >= 15 && t.coversPct <= 30 && t.contrast >= 4.5 && !t.callout);
  assert.ok(t.plan.wordsBox.x1 < 640 && t.plan.subjectBox.x0 >= t.plan.wordsBox.x1, JSON.stringify(t.plan));
  // One of the set shows the broken part drawn in a round window, clear of the words, and only one (the owner's pick of 25 Dec).
  const set = await popThumbnails({ run, out: run, topic: "Teton Dam", narration: "It was a design error. Each chain was made of eyebars. The crack had been growing in the steel bar for years.", title: "How It Failed", model: null, count: 3 });
  const drawn = set.filter((/** @type {any} */ x) => x.drawnPart);
  assert.deepEqual(drawn.map((/** @type {any} */ x) => [x.drawnPart, x.look]), [["eyebar", "panel"]]);
  assert.ok(drawn[0].callout[0] >= drawn[0].plan.wordsBox.x1 && drawn[0].callout[3] <= 720);
});

test("a drawing or a printed page is never a thumbnail's picture, whatever its title says; an old print with a caption is", () => {
  const m = { title: "Deepwater-july-contain", kind: "image", score: 1, match: 0.29, width: 1920, colour: 54, contrast: 50 };
  assert.ok(thumbRank(m) > 0, "not measured: the title decides, as before");
  assert.equal(thumbRank({ ...m, drawn: 0.571 }), -1, "the labelled diagram of run 51779704511");
  assert.equal(thumbRank({ ...m, drawn: 0.492 }), -1, "the front page of the Boston Daily Globe");
  assert.ok(thumbRank({ ...m, title: "Torsional motion, 7 November 1940", drawn: 0.326 }) > 0, "a photograph on its captioned card");
});

test("a count of the dead never stands on a calm picture of today, unless the film is about the disaster", () => {
  const dead = { device: "toll", words: "22,000 DEAD" };
  const canal = { disaster: false };
  assert.equal(deadBelong(dead, { title: "Panamakanal (154895735)", colour: 47 }, canal), false);
  assert.equal(deadBelong(dead, { title: "An archive picture nobody measured" }, canal), false);
  assert.equal(deadBelong(dead, { title: "Panama (4161206280)", colour: 8 }, canal), false, "a grey day, not an old print");
  assert.equal(deadBelong({ device: "line", words: "10 WORKERS DIED" }, { title: "Channel Tunnel fans Dover", colour: 66 }, canal), false);
  assert.equal(deadBelong(dead, { title: "Panama Canal construction LCCN2006680089", colour: 0 }, canal), true);
  assert.equal(deadBelong(dead, { title: "Culebra Cut after the premature explosion", colour: 30 }, canal), true);
  assert.equal(deadBelong({ device: "toll", words: "43 DEAD" }, { title: "Ponte Morandi", colour: 40 }, { disaster: true }), true);
  assert.equal(deadBelong({ device: "size", words: "50 MILES LONG" }, { title: "Panamakanal", colour: 47 }, canal), true);
});

test("the wreck itself before the brown print of the whole dam (St. Francis film 750, 26 Dec)", () => {
  const print = { title: "St, SFA022807434", kind: "image", score: 0.995, match: 0.34, width: 5000, colour: 11.2, contrast: 60, people: 0 };
  const block = { title: "316333 007-p", kind: "image", score: 0.993, match: 0.3054, width: 8204, colour: 0, contrast: 56.8, people: 0, cutout: { share: 0.084, sure: 0.822 } };
  assert.ok(thumbRank(block) > thumbRank(print));
  const o = { topic: "St. Francis Dam", year: 1928, disaster: true };
  assert.equal(offTheHour({ title: "The downstream face of the St. Francis Dam, before the failure" }, o), 1.2);
  assert.equal(offTheHour({ title: "The St. Francis Dam after the failure" }, o), 0);
});

test("one photograph is not on all three when another good one is there", () => {
  const best = { id: "breach", kind: "image", width: 1930, thumb: 3.86 }, gate = { id: "gate", kind: "image", width: 1920, thumb: 2.57 }, rock = { id: "rock", kind: "image", width: 1920, thumb: 1.59 };
  assert.deepEqual(pictureTurns([best, gate, rock]).map((m) => `${m.id}${m.vary ?? ""}`), ["breach", "breach1", "gate", "breach2", "rock"]);
});

test("a pale sky is not a scan's mat: the picture keeps its head, a true mat still goes", { skip: !PIL && "Pillow or numpy missing" }, () => {
  const py = fileURLToPath(new URL("./thumb-pop.py", import.meta.url));
  const code = `
import sys, json, runpy
import numpy as np
from PIL import Image
g = runpy.run_path(sys.argv[1], run_name="lib")
rnd = np.random.default_rng(3)
sky = rnd.integers(60, 120, (936, 1250, 3), np.uint8)
# A pale sky over sloping hills, and a block that stands into it.
for x in range(1250):
    sky[: 300 + int(x * 0.2), x] = 240
sky[80:380, 575:850] = rnd.integers(120, 170, (300, 275, 3), np.uint8)
mat = np.full((936, 1250, 3), 238, np.uint8)
mat[60:876, 60:1190] = rnd.integers(40, 160, (816, 1130, 3), np.uint8)
print(json.dumps([g["clean"](Image.fromarray(a))[1] for a in (sky, mat)]))
`;
  const r = spawnSync("python3", ["-c", code, py], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const [sky, mat] = JSON.parse(r.stdout);
  assert.ok(sky[1] <= 20, `the sky was cut at ${sky[1]}`);
  assert.ok(mat[0] >= 60 && mat[1] >= 60 && mat[2] <= 1190 && mat[3] <= 876, `the mat stayed: ${mat}`);
});

test("a plain title from our own bank does not hide what the archive calls the picture", () => {
  const at = (/** @type {string} */ f) => `https://commons.wikimedia.org/wiki/File:${f}`;
  const m = { kind: "image", score: 1, match: 0.3, width: 1920, colour: 40, contrast: 50 };
  const calm = { ...m, title: "Two ships on deep blue water" }, flare = { ...m, title: "A flare against the sunset sky" };
  assert.equal(realName({ title: "Two ships", page: at("Gulf_of_Mexico_Oil_Spill_(82).jpg?x=1") }), "Two ships Gulf of Mexico Oil Spill (82)");
  assert.equal(realName({ title: "Teton Dam", page: "https://www.usgs.gov/media/images/1" }), "Teton Dam");
  assert.equal(realName({ title: "100% wrong", page: at("100%_wrong.jpg") }), "100% wrong");
  assert.ok(thumbRank({ ...calm, page: at("Gulf_of_Mexico_Oil_Spill_(82)_(4592120335).jpg") }) <= thumbRank(calm) - 1.1, "the calm oil comes last");
  assert.equal(thumbRank({ ...flare, page: at("Flickr_-_DVIDSHUB_-_Deepwater_Horizon_Flaring_Operation_(1).jpg") }), -1, "gas burned on purpose");
  const fire = { ...m, title: "Smoke over the burning Deepwater Horizon" };
  assert.equal(thumbRank({ ...fire, page: at("Deepwater_Horizon_fire_2010-04-21.jpg") }), thumbRank(fire));
});

test("Deepwater: a bank copy, original and named crop get one first turn across the thumbnail set", () => {
  const base = "https://commons.wikimedia.org/wiki/File:";
  const pictures = ["Rig_on_fire.jpg", "Rig%20on%20fire.jpg?download=1", "Rig_on_fire_(cropped_3_to_2).jpg",
    "Smoke.jpg", "Smoke.jpg", "Vessels.jpg"].map((file, id) => ({
      id, page: base + file, url: "https://bank/" + id, thumb: 3, width: 1920, kind: "image",
    }));
  const order = distinctSourcesFirst(pictures);
  assert.deepEqual(order.map(m => m.id), [0, 3, 5, 1, 2, 4]);
  assert.deepEqual(pictureTurns(order).slice(0, 3).map(m => m.id), [0, 3, 5]);
  assert.equal(pictures[1].id, 1);
  const weak = { ...pictures[3], thumb: 1.1 };
  assert.ok(!pictureTurns(distinctSourcesFirst([pictures[0], pictures[1], weak])).slice(0, 3).includes(weak));
});

test("a duplicate source cannot use up the shortlist, separate film times and untitled records stay independent", () => {
  const copies = Array.from({ length: 9 }, (_, id) => ({ id, page: "same" }));
  const rest = [{ page: "clip", at: 0 }, { page: "clip", at: 7 }, {}, {}, { page: "other" }];
  assert.deepEqual(distinctSourcesFirst([...copies, ...rest]), [copies[0], ...rest, ...copies.slice(1)]);
});

test("typographic hyphens and quotes do not hide a line from the thumbnails (Challenger film, 30 Dec)", () => {
  const said = "The shuttle broke apart seventy\u2011three seconds after liftoff. Engineers had been warned that the O\u2011rings would fail in the cold, and the managers launched anyway.";
  const plain = said.replace(/\u2011/g, "-");
  const words = (/** @type {string} */ narration) => popWords({ narration, topic: "Space Shuttle Challenger disaster", title: "Why NASA Launched" }).map((w) => w.words);
  assert.deepEqual(words(said), words(plain));
  assert.ok(words(said).includes("73 SECONDS"), words(said).join(" | "));
});

test("A2: same picture, same words and same view is one idea twice; a drawn part is a different view", async () => {
  const { checkThumbnailSet } = await import("../engine/src/thumbnail-style.mjs");
  const { THUMBNAIL_STYLE } = await import("./thumbnails.mjs");
  const base = { picture: "https://commons.wikimedia.org/wiki/File:Teton_Dam.jpg", words: "THEY KNEW", view: "photo" };
  const dup = checkThumbnailSet([base, { ...base }, { picture: "y", words: "114 DEAD" }], THUMBNAIL_STYLE);
  assert.ok(!dup.ok && dup.broken.some((b) => b.id === "distinct-ideas"), "same picture, same words and same view twice fails");
  const drawn = checkThumbnailSet([base, { ...base, view: "drawn-part" }, { picture: "https://commons.wikimedia.org/wiki/File:Teton_Dam_2.jpg", words: "114 DEAD" }], THUMBNAIL_STYLE);
  assert.ok(drawn.ok, JSON.stringify(drawn.broken));
  const otherWords = checkThumbnailSet([base, { ...base, words: "6 HOURS" }, { picture: "https://commons.wikimedia.org/wiki/File:Teton_Dam.jpg", words: "114 DEAD" }], THUMBNAIL_STYLE);
  assert.ok(otherWords.broken.every((b) => b.id === "three-pictures"), "same picture with new words is allowed when the pictures run out");
});

test("Challenger case (one picture, one line): two good variants ship, the near-copy third is not made and the log says why", { skip: !(FFMPEG && PIL) }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "thch-"));
  mkdirSync(join(dir, "out"), { recursive: true });
  mkdirSync(join(dir, "moments"), { recursive: true });
  execFileSync("cp", ["render/fixtures/thumbs/deepwater/moments/m00.jpg", join(dir, "moments", "m00.jpg")]);
  const log = [];
  const pic = { id: "m0", kind: "image", file: "moments/m00.jpg", title: "Fire boats battle the burning Deepwater Horizon", page: "https://commons.wikimedia.org/wiki/File:Deepwater_Horizon_offshore_drilling_unit_on_fire.jpg", license: "PUBLIC-DOMAIN", creator: "US Coast Guard", width: 1920, height: 1440, score: 0.95, match: 0.32, colour: 32, contrast: 48, focus: { x: 0.5, y: 0.5, rx: 0.35, ry: 0.4 } };
  writeFileSync(join(dir, "moments.json"), JSON.stringify({ moments: [pic] }));
  const made = await popThumbnails({ run: dir, out: join(dir, "out"), topic: "Deepwater Horizon", narration: "The blowout preventer's shear rams closed on the drill pipe, but the drill pipe had buckled and moved off center.", title: "How It Failed", model: null, log: (l) => log.push(l) });
  assert.equal(made.length, 2, "one picture and one line still give two different views, never a near-copy third");
  assert.notEqual(made[0].view, made[1].view);
  assert.ok(log.some((l) => /no further different idea|near-copy is not shipped/.test(l)), log.join("\n"));
});

test("A1/A2/A3/A4 on the three fixture films: saliency bars, distinct ideas, drawn part, proof sheet", { skip: !(FFMPEG && PIL) }, async () => {
  const { measureThumb } = await import("../tools/research/thumb-drift.mjs");
  const { checkThumbnailSet } = await import("../engine/src/thumbnail-style.mjs");
  const { THUMBNAIL_STYLE } = await import("./thumbnails.mjs");
  const { proofSheet } = await import("./thumb-proof-sheet.mjs");
  const films = [
    ["teton", "Teton Dam", "docs/voices/v5/23-teton-dam-v5.txt"],
    ["deepwater", "Deepwater Horizon", "docs/voices/v5/26-deepwater-horizon-v5.txt"],
    ["keybridge", "Francis Scott Key Bridge", "render/fixtures/thumbs/keybridge/narration.txt"],
  ];
  const base = mkdtempSync(join(tmpdir(), "thfix-"));
  const rows = [];
  for (const [film, topic, narration] of films) {
    const out = join(base, film);
    mkdirSync(out, { recursive: true });
    const made = await popThumbnails({ run: `render/fixtures/thumbs/${film}`, out, topic, narration: readFileSync(narration, "utf8"), title: "How It Failed", model: null });
    assert.ok(made.length >= 2, `${film}: ${made.length} variants`);
    const set = checkThumbnailSet(made.map((t) => t.plan), THUMBNAIL_STYLE);
    assert.ok(set.ok, `${film}: ${set.broken.map((b) => b.why).join("; ")}`);
    const measured = [];
    for (const t of made) {
      const m = await measureThumb(t.file);
      assert.ok(m.subjectPct >= 35, `${film} ${t.id} salientPct ${m.subjectPct} (below 35)`);
      if (!t.words) { measured.push({ ...t, salientPct: m.subjectPct }); continue; } // the kind with no words (1 Jan 2027)
      assert.ok(t.capHeightPct >= 15, `${film} ${t.id} cap ${t.capHeightPct}`);
      assert.ok(t.contrast >= 4.5, `${film} ${t.id} contrast ${t.contrast}`);
      measured.push({ ...t, salientPct: m.subjectPct });
    }
    const best = measured.slice().sort((a, b) => b.salientPct - a.salientPct)[0];
    const pics = new Set(made.map((t) => t.picture));
    const drawn = made.some((t) => t.drawnPart);
    assert.ok(pics.size >= 3 || (pics.size >= 2 && drawn), `${film}: ${pics.size} pictures, drawn ${drawn}`);
    const sheet = await proofSheet({ ours: out, out: join(out, "proof-sheet.png") });
    assert.ok(sheet.file && existsSync(sheet.file) && readFileSync(sheet.file).length > 20000, `${film}: proof sheet`);
    rows.push({ film, best: best.salientPct, drawn: made.filter((t) => t.drawnPart).map((t) => t.drawnPart) });
  }
  assert.ok(rows.filter((r) => r.best >= 44).length >= 2, `chosen salientPct >= 44 on 2 of 3: ${rows.map((r) => `${r.film} ${r.best}`).join(", ")}`);
  assert.ok(rows.every((r) => r.best >= 35), "no film's chosen thumbnail below 35");
  assert.ok(rows.find((r) => r.film === "deepwater").drawn.includes("gauges"), "Deepwater carries the two drawn gauges (the launch sheet, 1 Jan 2027)");
  assert.ok(rows.find((r) => r.film === "teton").drawn.includes("leak"), "Teton carries the drawn hidden leak");
});

test("one broken thing known at a glance goes before a field of rubble, and yellow paper is no colour (31 Dec 2026)", () => {
  const m = { kind: "image", title: "Johnstown flood wreck", score: 0.9, match: 0.32, width: 3000, colour: 20, contrast: 60, people: 0 };
  assert.ok(thumbRank({ ...m, clear: 1 }) > thumbRank({ ...m, clear: 0.1 }) + 1, "the house with the tree through it beats the woodpile");
  assert.equal(thumbRank({ ...m, clear: 1 }), thumbRank(m), "a picture nobody measured is not punished");
  assert.ok(thumbRank({ ...m, hues: 4 }) < thumbRank({ ...m, hues: 9 }), "a stereo card is one ink on tinted paper");
  const house = { ...m, url: "house", thumb: 3, clear: 0.95 }, valley = { ...m, url: "valley", thumb: 2.9, clear: 0.2 };
  const turns = pictureTurns([house, valley]).map((x) => x.url);
  assert.ok(turns.indexOf("valley") > 1, `an empty valley waits behind a second look: ${turns}`);
});

test("an old print is made grey, a blue sky with white smoke keeps its blue", (t) => {
  const py = `
import sys; sys.path.insert(0, "render")
import importlib.util, numpy as np
from PIL import Image
s = importlib.util.spec_from_file_location("p", "render/thumb-panel.py"); p = importlib.util.module_from_spec(s); s.loader.exec_module(p)
y = np.linspace(0.1, 1, 1280)[None, :, None] * np.ones((720, 1, 1)); rng = np.random.default_rng(1)
def grey(tint):
    a = np.asarray(p.toned(Image.fromarray(np.clip(tint * 255 + rng.normal(0, 2, (720, 1280, 3)), 0, 255).astype("uint8")))).astype(int)
    return int(np.abs(a[..., 0] - a[..., 2]).mean() < 1)
print(grey(y * np.array([1.0, 0.86, 0.62])), grey(np.array([0.2, 0.45, 0.85]) * (1 - y) + y))
`;
  const r = spawnSync("python3", ["-c", py], { encoding: "utf8" });
  if (/ModuleNotFoundError/.test(r.stderr)) return t.skip("no Pillow here");
  assert.equal(r.stdout.trim(), "1 0", r.stderr.slice(-400));
});

test("a bridge that was built again: the event itself goes before a postcard and before the new bridge (Skyway, 1 Jan 2027)", () => {
  const o = { topic: "Sunshine Skyway Bridge", year: 1980, disaster: true, replaced: { year: 1980, nowFrom: 99 } };
  assert.ok(showsEvent({ title: "Sunshine Skyway Bridge Disaster Aerial View" }, o));
  assert.ok(showsEvent({ title: "A Buick on the edge", date: "Taken on May 9, 1980" }, o));
  assert.ok(!showsEvent({ title: "Sunshine Skyway Bridge, Florida" }, o));
  assert.ok(offTheHour({ title: "Sunshine Skyway in the rain", license: "Share-alike licence: credit the author" }, o) >= 2);
  assert.equal(offTheHour({ title: "Sunshine Skyway Bridge, Florida", license: "Open archive: No known restrictions" }, o), 0);
  const t = (id, score10, event) => ({ id, score10, event, layout: "pop", source: "hero", quality: 3, words: "35 DEAD" });
  assert.equal(chooseBest([t("TH-A", 7.4, false), t("TH-B", 6.9, true)])?.id, "TH-B");
  assert.equal(chooseBest([t("TH-A", 8.4, false), t("TH-B", 6.9, true)])?.id, "TH-A", "a much better one still wins");
});

test("a namesake is never a fallback thumbnail either", async () => {
  const { notNamesake } = await import("./voice-thumbnails.mjs");
  assert.equal(notNamesake({ chip: "North Fork of Crazy Woman Creek Bridge, Spanning North Fork of Crazy Woman Creek at Middle Fork Road, Buffalo, Wyoming" }, "Buffalo Creek flood"), false);
  assert.equal(notNamesake({ chip: "Buffalo Creek flood, Logan County" }, "Buffalo Creek flood"), true);
  assert.equal(notNamesake({}, "Buffalo Creek flood"), true);
});

test("the real photograph of a failed part is only for its own event, and nothing in the gauge window can be cut", async () => {
  const { causeDetails } = await import("./cause-details.mjs");
  const said = "The blowout preventer's shear rams closed on the drill pipe. The drill pipe had buckled, bent off centre.";
  assert.ok(causeDetails(said, { topic: "Deepwater Horizon" }).find((p) => p.part === "pipe")?.real);
  assert.equal(causeDetails(said, { topic: "Montara blowout" }).find((p) => p.part === "pipe")?.real, null);
  // The window keeps the middle 90 % of the drawing and shows the circle inside it: every pixel that is not ground lies in that circle.
  const { execFileSync } = await import("node:child_process");
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", "render/assets/causes/gauges.jpg", "-vf", "scale=100:100,format=gray", "-f", "rawvideo", "pipe:1"]);
  for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) if (Math.abs(raw[y * 100 + x] - raw[0]) > 24) assert.ok(Math.hypot(x + 0.5 - 50, y + 0.5 - 50) <= 45, `${x},${y} is cut`);
});
