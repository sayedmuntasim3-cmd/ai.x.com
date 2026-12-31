import assert from "node:assert/strict";
import { test } from "node:test";
import { SHOT_CAPS, capShots, longestRun, samePicture } from "./shot-caps.mjs";
import { filmMotion, MOTION_TARGETS, DRAWN_TO_THE_END } from "../engine/src/film-motion.mjs";
import { PROOF_LONGEST_SHOT } from "../engine/src/proof-numbers.mjs";
import { readFileSync } from "node:fs";
import { agentsOfFrames } from "./film-agents.mjs";
import { capPlan } from "./last-look.mjs";

const FPS = 30;
const r3 = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;
/** A shot of the timeline, its frames from its seconds. */
const shot = (/** @type {string} */ id, /** @type {number} */ start, /** @type {number} */ end, over = {}) => ({ id, scene: id.split("-")[0], start, end, frames: Math.round((end - start) * FPS), type: "clip", ...over });
const photo = (/** @type {string} */ id, /** @type {number} */ s, /** @type {number} */ e, over = {}) => shot(id, s, e, { url: `https://upload.wikimedia.org/${id}.jpg`, still: true, sourceTitle: `photo ${id}`, move: { kind: "push", amount: 0.05, dir: 1 }, ...over });
const clip = (/** @type {string} */ id, /** @type {number} */ s, /** @type {number} */ e, url = `https://cdn.pixabay.com/video/${id}.mp4`, over = {}) => shot(id, s, e, { url, sourceIn: 3, shotType: "live-video", ...over });
/** Captions with a word every 0.4 s, so cuts have word starts to land on. */
const captions = (/** @type {number} */ from, /** @type {number} */ to) => {
  const words = [];
  for (let t = from; t < to - 0.2; t += 0.4) words.push({ text: "bridge", start: r3(t), end: r3(t + 0.35) });
  return [{ start: from, end: to, text: words.map((w) => w.text).join(" "), words }];
};

/** Everything the gate and the critic hold, after the pass. @param {any[]} video */
function assertCaps(video) {
  const m = filmMotion(video);
  assert.ok(!m.misses.some((x) => /longest (shot|still|drawing)/.test(x)), m.misses.join("; "));
  assert.ok(longestRun(video) <= SHOT_CAPS.run + 0.001, `one picture runs ${longestRun(video)} s`);
}

/** The shots still tile the same seconds, frame for frame, and the voice's timings are what they were. @param {any[]} before @param {any[]} after */
function assertTiles(before, after) {
  for (const v of before) {
    const inside = after.filter((x) => x.start >= v.start - 0.0011 && x.end <= v.end + 0.0011);
    assert.equal(inside[0].start, v.start, `${v.id} starts where it did`);
    assert.equal(inside.at(-1).end, v.end, `${v.id} ends where it did`);
    for (let i = 1; i < inside.length; i += 1) assert.ok(Math.abs(inside[i].start - inside[i - 1].end) < 0.0011, `gap or overlap at ${inside[i].id}`);
  }
  assert.equal(after.length, before.reduce((n, v) => n + after.filter((x) => x.start >= v.start - 0.0011 && x.end <= v.end + 0.0011).length, 0), "no shot outside the old seconds");
  assert.equal(after.reduce((n, v) => n + v.frames, 0), before.reduce((n, v) => n + v.frames, 0));
  assert.equal(new Set(after.map((v) => v.id)).size, after.length, "every shot keeps its own id");
}

test("Johnstown 52797326835: a 7.97 s film clip is cut into beats that play on, every other one punched in", () => {
  const video = [photo("SC0040-1", 100, 104), clip("SC0041-1", 104, 111.97, undefined, { sourceIn: 12, punchIns: [5.5] }), photo("SC0042-1", 111.97, 115)];
  const caps = captions(100, 115);
  assert.ok(filmMotion(video).misses.some((x) => /longest shot: 7.97 s/.test(x)), "the logged miss");
  const r = capShots(video, { fps: FPS, captions: caps });
  assertCaps(r.video);
  assertTiles(video, r.video);
  const parts = r.video.filter((v) => v.url === video[1].url);
  assert.equal(parts.length, 2);
  assert.deepEqual(r.split, [{ id: "SC0041-1", parts: 2, kind: "footage" }]);
  // The second beat starts where the first stopped in the file (no second shown twice) and is framed tighter.
  assert.equal(parts[1].sourceIn, Math.round((12 + (parts[0].end - parts[0].start)) * 100) / 100);
  assert.ok(parts.every((p) => p.playsOn));
  assert.equal(parts[1].punchIns[0], 0);
  assert.ok(!parts[0].punchIns.includes(0));
  // The Edit Director's punch-in at 5.5 s lands in the beat that holds that second, at the same moment of the film.
  const holder = parts.find((p) => p.start <= 109.5 && p.end > 109.5);
  assert.ok(holder.punchIns.some((t) => Math.abs(holder.start + t - 109.5) < 0.002));
  // Cuts land on spoken word starts.
  const starts = new Set(caps[0].words.map((w) => w.start));
  assert.ok(starts.has(parts[1].start), `cut at ${parts[1].start}`);
  assert.equal(video[1].end, 111.97, "the input is not changed");
});

test("Challenger 52811123447: a 6.53 s still and a 6.7 s weak-join clip are cut; the geomap drawing held to its sentence end runs as a drawing", () => {
  const geomap = shot("SC0191-2", 1471.6, 1478.767, { type: "card", url: null, shotType: "diagram", graphic: { template: "geomap" } });
  const video = [
    photo("SC0157-1", 1188, 1191.467),
    clip("SC0157-2", 1191.467, 1198.167, undefined, { relevance: 0.26 }),
    photo("SC0158-1", 1198.167, 1201),
    photo("SC0191-1", 1468, 1471.6),
    geomap,
    photo("SC0192-1", 1478.767, 1482),
    photo("SC0322-1", 2631.633, 2638.167, { move: undefined }),
    photo("SC0323-1", 2638.167, 2641),
  ];
  const before = filmMotion(video);
  assert.equal(before.longestStillSeconds, 6.53);
  assert.equal(before.longestShotSeconds, 6.7, "the geomap no longer counts as a held shot");
  assert.equal(before.longestDrawnSeconds, 7.17);
  const r = capShots(video, { fps: FPS, captions: [...captions(1188, 1201), ...captions(1468, 1482), ...captions(2631, 2641)] });
  assertCaps(r.video);
  assertTiles(video, r.video);
  assert.deepEqual(r.split.map((x) => `${x.id} ${x.kind}`), ["SC0157-2 footage", "SC0322-1 still"]);
  const stills = r.video.filter((v) => v.url === video[6].url);
  assert.equal(stills.length, 2);
  assert.ok(stills[1].move?.kind, "the second beat moves");
  assert.ok(stills[1].move.kind !== stills[0].move?.kind || stills[1].move.dir !== stills[0].move?.dir, "and another way than the first");
  assert.ok(r.video.find((v) => v.id === "SC0191-2").end === 1478.767, "the drawing is not cut");
});

test("Challenger: three shots of one clip playing on for 12.57 s; the beat past 9 s takes another photograph of the film", () => {
  const url = "https://cdn.pixabay.com/video/2021/04/29/72596-543900966_large.mp4";
  const video = [
    photo("SC0186-1", 1440, 1444, { sourceTitle: "Challenger crew walkout" }),
    clip("SC0187-1", 1444, 1447.77, url, { sourceIn: 10 }),
    clip("SC0187-2", 1447.77, 1451.57, url, { sourceIn: 13.77, held: true }),
    clip("SC0188-1", 1451.57, 1456.57, url, { sourceIn: 17.57 }),
    photo("SC0189-1", 1456.57, 1460, { sourceTitle: "Launch pad ice" }),
    photo("SC0010-1", 60, 64, { url: "https://images-assets.nasa.gov/booster-joint.jpg", sourceTitle: "Solid rocket booster field joint" }),
  ].sort((a, b) => a.start - b.start);
  const caps = [{ start: 1451.57, end: 1456.57, text: "the booster joint failed", words: [{ text: "booster", start: 1452, end: 1452.5 }, { text: "joint", start: 1453, end: 1453.4 }] }];
  assert.equal(longestRun(video), 12.57);
  const r = capShots(video, { fps: FPS, captions: caps });
  assertCaps(r.video);
  assertTiles(video, r.video);
  assert.deepEqual(r.swapped.map((x) => x.id), ["SC0188-1"]);
  const swapped = r.video.find((v) => v.id === "SC0188-1");
  assert.equal(swapped.url, "https://images-assets.nasa.gov/booster-joint.jpg", "the photograph whose words fit the line");
  assert.equal(swapped.still, true);
  assert.equal(swapped.sourceTitle, "Solid rocket booster field joint", "it wears its own record");
  assert.ok(swapped.move?.kind, "and moves");
});

test("Key Bridge 52627899324: two shots of one clip from the same second for 9.37 s; the second takes another picture", () => {
  const url = "https://cdn.pixabay.com/video/2024/02/05/199375-910162314_large.mp4";
  const video = [
    photo("SC0181-3", 1628.73, 1633.067),
    clip("SC0182-2", 1633.067, 1637.433, url, { sourceIn: 3, relevance: 0.251 }),
    clip("SC0183-1", 1637.433, 1642.433, url, { sourceIn: 3 }),
    photo("SC0184-1", 1642.433, 1646),
    photo("SC0100-1", 900, 904),
  ].sort((a, b) => a.start - b.start);
  const by = (/** @type {string} */ id) => video.find((v) => v.id === id);
  assert.ok(samePicture(by("SC0182-2"), by("SC0183-1")), "the same window of one clip is one picture");
  const r = capShots(video, { fps: FPS });
  assertCaps(r.video);
  assert.deepEqual(r.swapped.map((x) => x.id), ["SC0183-1"]);
  assert.notEqual(r.video.find((v) => v.id === "SC0183-1").url, url);
});

test("the cold open's moments of one film far apart are not one picture held, for the pass and for the critic", () => {
  const url = "https://upload.wikimedia.org/wikipedia/commons/4/4d/Space_Shuttle_Challenger_Launch_and_Breakup.webm";
  const video = [
    clip("SC0001-1", 0, 3.067, url, { sourceIn: 2, coldOpen: true }),
    clip("SC0001-2", 3.067, 7.867, url, { sourceIn: 60, coldOpen: true }),
    clip("SC0002-1", 7.867, 10.967, url, { sourceIn: 70.2, coldOpen: true }),
    photo("SC0002-2", 10.967, 14),
  ];
  assert.equal(longestRun(video), 4.8);
  const r = capShots(video, { fps: FPS });
  assert.equal(r.changed, false);
  // The critic reads the same timeline: no critic.hold for three moments of one film; the same seconds three times are held.
  const W = 32, H = 18;
  const pic = (/** @type {number} */ seed) => { const x = new Uint8Array(W * H * 3); let s = seed; for (let i = 0; i < x.length; i += 1) { s = (s * 1103515245 + 12345) & 0x7fffffff; x[i] = 40 + (s % 150); } return x; };
  const frames = Array.from({ length: 28 }, (_, i) => pic(7 + Math.floor(i / 6)));
  const holds = (/** @type {any[]} */ v) => agentsOfFrames(v, frames.length, (i) => ({ rgb: frames[i], w: W, h: H }), 2).results.flatMap((x) => x.findings).filter((f) => f.code === "critic.hold");
  assert.deepEqual(holds(video), []);
  const replayed = video.map((v, i) => (i < 3 ? { ...v, sourceIn: 2 + i * 3.0 } : v));
  assert.equal(holds(replayed).length, 1, "a film that plays on through three shots is one picture held 10.97 s");
});

test("a word card past 6 s keeps its start and its words; the rest holds the picture after it, playing on into it", () => {
  const video = [photo("SC0097-1", 400, 404), shot("SC0098-1", 404, 411.8, { type: "card", url: null, shotType: "kinetic-type", kinetic: true, text: "36 minutes" }), clip("SC0099-1", 411.8, 415, undefined, { sourceIn: 20 })];
  const r = capShots(video, { fps: FPS, captions: captions(400, 415) });
  assertCaps(r.video);
  assertTiles(video, r.video);
  const card = r.video.find((v) => v.id === "SC0098-1");
  assert.equal(card.start, 404);
  assert.ok(card.end - card.start <= MOTION_TARGETS.maxShotSeconds && card.end - card.start > 4.4);
  assert.equal(card.text, "36 minutes");
  const rest = r.video[r.video.indexOf(card) + 1];
  assert.equal(rest.url, video[2].url);
  assert.ok(Math.abs(rest.sourceIn + (rest.end - rest.start) - 20) < 0.02, "it leads into the clip after it");
  assert.equal(rest.text, undefined);
});

test("a drawing of the visual plan runs to the proof's 8 s (St Francis 52928834042: 8.27 s against <= 8); past it, the rest holds the picture beside it", () => {
  const drawn = (/** @type {string} */ id, /** @type {number} */ s, /** @type {number} */ e) => shot(id, s, e, { type: "card", url: null, shotType: "chart", visualPlan: true, graphic: { template: "bars" } });
  const video = [photo("A-1", 0, 4), drawn("V-1", 4, 11.9), drawn("V-2", 11.9, 20.17), photo("B-1", 20.17, 24)];
  assert.equal(SHOT_CAPS.drawn, Math.min(MOTION_TARGETS.maxDrawnSeconds, PROOF_LONGEST_SHOT));
  const r = capShots(video, { fps: FPS });
  assertCaps(r.video);
  assertTiles(video, r.video);
  assert.equal(r.video.find((v) => v.id === "V-1").end, 11.9, "a drawing in its limit stays whole");
  const cutDrawing = r.video.find((v) => v.id === "V-2");
  assert.ok(cutDrawing.end - cutDrawing.start <= PROOF_LONGEST_SHOT && cutDrawing.end - cutDrawing.start >= 8.27 - SHOT_CAPS.least - 0.01, "it keeps all but the shortest rest a cut may leave");
  assert.deepEqual(r.cut.map((c) => c.id), ["V-2"]);
  const rest = r.video[r.video.indexOf(cutDrawing) + 1];
  assert.equal(rest.url, video[3].url, "the rest holds the photograph after it");
  assert.ok(rest.move?.kind, "moving");
  const proofLongest = Math.max(...r.video.map((v) => v.end - v.start));
  assert.ok(proofLongest <= PROOF_LONGEST_SHOT, `the proof's longest shot ${proofLongest}`);
});

test("St Francis 52900391215: a 6.17 s still, an 8 s clip and one clip held 13.13 s over 2 shots, all after the last pass", () => {
  const url = "https://cdn.pixabay.com/video/2020/06/11/41758-430090588_large.mp4";
  const video = [
    photo("SC0060-1", 470, 473.8, { sourceTitle: "St. Francis Dam before the failure" }),
    photo("SC0060-2", 473.8, 479.967, { sourceTitle: "the standing block of the dam" }),
    clip("SC0061-1", 479.967, 487.967, undefined, { sourceIn: 4 }),
    photo("SC0062-1", 487.967, 491, { sourceTitle: "the valley after the flood" }),
    photo("SC0126-1", 990, 994, { sourceTitle: "The stained face of the standing block, from below" }),
    clip("SC0127-1", 994, 1001.6, url, { sourceIn: 2 }),
    clip("SC0127-2", 1001.6, 1007.13, url, { sourceIn: 2 }),
    photo("SC0128-1", 1007.13, 1011, { sourceTitle: "the flood path to the ocean" }),
  ];
  const m = filmMotion(video);
  assert.equal(m.longestStillSeconds, 6.17);
  assert.equal(m.longestShotSeconds, 8);
  assert.equal(longestRun(video), 13.13);
  const r = capShots(video, { fps: FPS, captions: [...captions(470, 491), ...captions(990, 1011)] });
  assertCaps(r.video);
  assertTiles(video, r.video);
  assert.ok(Math.max(...r.video.map((v) => v.end - v.start)) <= MOTION_TARGETS.maxShotSeconds);
  assert.ok(r.swapped.length >= 1, "a beat of the replayed clip shows another photograph");
  assert.equal(filmMotion(r.video).stillsWithMotion, filmMotion(r.video).stills, "every still beat moves");
});

test("St Francis 52928834042: an 8.27 s shot and one picture through 3 shots for 12 s", () => {
  const url = "https://cdn.pixabay.com/video/2019/03/02/21665-320699914_large.mp4";
  const video = [
    photo("SC0050-1", 380, 384, { sourceTitle: "Mulholland at the dam" }),
    clip("SC0051-1", 384, 392.27, undefined, { sourceIn: 1, shotType: "archival-video" }),
    clip("SC0052-1", 392.27, 396.27, url, { sourceIn: 0 }),
    clip("SC0052-2", 396.27, 400.27, url, { sourceIn: 4, held: true }),
    clip("SC0053-1", 400.27, 404.27, url, { sourceIn: 8 }),
    photo("SC0053-2", 404.27, 408, { sourceTitle: "the dam keeper's cottage" }),
    photo("SC0090-1", 700, 704, { sourceTitle: "the broken dam from the canyon" }),
  ];
  assert.equal(filmMotion(video).longestShotSeconds, 8.27);
  assert.equal(longestRun(video), 12);
  const r = capShots(video, { fps: FPS, captions: captions(380, 408) });
  assertCaps(r.video);
  assertTiles(video, r.video);
  assert.ok(Math.max(...r.video.map((v) => v.end - v.start)) <= PROOF_LONGEST_SHOT, "the proof's longest shot");
  assert.deepEqual(r.swapped.map((x) => x.id), ["SC0053-1"]);
});

test("one list of drawings that move to their end: the motion law's and the visual plan's (render/visual-plan.mjs MOVES_TO_THE_END)", () => {
  const src = readFileSync(new URL("./visual-plan.mjs", import.meta.url), "utf8");
  const list = /const MOVES_TO_THE_END = new Set\(\[([^\]]*)\]\)/.exec(src);
  assert.ok(list, "the visual plan still names its list");
  assert.deepEqual([...list[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]).sort(), [...DRAWN_TO_THE_END].sort());
});

test("a long still is cut into beats and a run of one photograph past 9 s takes another; the cold open and a planned picture stay", () => {
  const video = [photo("SC0050-1", 200, 213.2), photo("SC0051-1", 213.2, 217), photo("SC0060-1", 300, 304), photo("SC0061-1", 380, 384)];
  const r = capShots(video, { fps: FPS, captions: captions(200, 217) });
  assertCaps(r.video);
  assertTiles(video, r.video);
  assert.equal(r.split[0].parts, 3);
  assert.equal(r.swapped.length, 1, "the third beat of 13.2 s of one photograph shows another");
  const locked = [photo("SC0001-1", 0, 5, { coldOpen: true }), photo("SC0001-2", 5, 10, { url: "https://upload.wikimedia.org/SC0001-1.jpg", coldOpen: true, planned: true }), photo("X", 10, 14)];
  const s = capShots(locked, { fps: FPS });
  assert.equal(s.swapped.length, 0);
  assert.equal(s.stuck.length, 1, "named, not changed");
});

test("the pass is idempotent: a second run changes nothing", () => {
  const url = "https://cdn.pixabay.com/video/x.mp4";
  const video = [clip("A-1", 30, 38, url, { sourceIn: 0 }), clip("A-2", 38, 43, url, { sourceIn: 8 }), photo("B-1", 43, 50.5), photo("C-1", 200, 204), photo("D-1", 300, 304)];
  const once = capShots(video, { fps: FPS, captions: captions(30, 51) });
  assertCaps(once.video);
  const twice = capShots(once.video, { fps: FPS, captions: captions(30, 51) });
  assert.equal(twice.changed, false);
  assert.deepEqual(twice.video, once.video);
});

test("the last look's swap of a film clip for a photograph is capped before the plan is written again", () => {
  const timeline = { fps: FPS, captions: captions(10, 30), video: [photo("A-1", 10, 14), shot("B-1", 14, 20.53, { url: "https://upload.wikimedia.org/Delta_IV.jpg", still: true }), photo("C-1", 20.53, 24)] };
  const line = capPlan(timeline);
  assert.match(String(line), /Shot caps: 1 picture/);
  assertCaps(timeline.video);
  assert.equal(filmMotion(timeline.video).stillsWithMotion, filmMotion(timeline.video).stills, "every still moves");
});
