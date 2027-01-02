import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { noSoonReturns, offLineSweep, rightFor, risk, sameTitle, applyLooks, frameOf, refusedLines, judgeTheRest, keepTrue, fromBank, lastLook, lineFirst, lineOf, others, swap } from "./last-look.mjs";
import { moveAiLabel } from "../engine/src/owner-library.mjs";
import { repeatsWithin } from "../engine/src/footage-variety.mjs";
import { critique } from "./critic.mjs";
import { failingShots, SHOT_CODES } from "./autofix.mjs";

const shot = (id, url, o = {}) => ({ id, scene: id.split("-")[0], type: "clip", url, start: 0, end: 4, still: true, sourcePageUrl: `page:${url}`, ...o });
const spare = (url, relevance = 0.3) => ({ url, relevance, title: `title of ${url}`, credit: "NASA", still: true, sourcePageUrl: `page:${url}`, licence: "PD" });
// The eyes: a picture fits when its address says "good"; "doubt" is a weak no.
const look = async (_q, url) => JSON.stringify({ fits: url.includes("good"), sees: "x", why: `own eyes, ${url.includes("good") ? 90 : url.includes("doubt") ? 40 : url.includes("weak") ? 15 : 5}% sure of yes` });
// The switch is off by default; these tests turn it on, and one checks the default.
process.env.ZUPONA_LAST_LOOK_ACTS = "on";
const run = (video, o = {}) => lastLook({ video, captions: [{ start: 0, end: 4, text: "the rig burned" }] }, { look, frame: async (v) => v.url, ...o }).then((r) => ({ ...r, video }));

test("a refused picture gives way to another of the shot's own that the eyes accept, with its own credit", async () => {
  const r = await run([shot("SC0001-1", "bad.jpg", { spares: [spare("also-bad.jpg"), spare("good.jpg")], colourised: true })]);
  const v = r.video[0];
  assert.equal(v.url, "good.jpg");
  assert.equal(v.sourcePageUrl, "page:good.jpg");
  assert.equal(v.credit, "NASA");
  assert.equal(v.colourised, undefined);
  assert.equal(v.eyes.fits, true);
  assert.deepEqual([r.stats.refused, r.stats.swapped, r.stats.left], [1, 1, 0]);
});

test("a video, a weak-relevance picture and one already on screen are never the replacement", () => {
  const v = shot("SC0001-1", "bad.jpg", { spares: [spare("clip.mp4"), spare("weak.jpg", 0.1), spare("used.jpg"), spare("good.jpg")] });
  assert.deepEqual(others(v, [], new Set(["used.jpg"])).map((c) => c.url), ["good.jpg"]);
});

test("with no other, the picture stays marked: a sure refusal blocks the release, a doubtful one warns", async () => {
  const sure = await run([shot("SC0001-1", "bad.jpg")]);
  assert.equal(sure.video[0].url, "bad.jpg");
  assert.equal(sure.video[0].eyes.fits, false);
  const found = (video) => critique({ video, durationSeconds: 4 }).findings.find((f) => f.code === "critic.wrongPicture");
  assert.equal(found(sure.video).severity, "block");
  assert.ok(found(sure.video).en && found(sure.video).bn);
  // A doubtful refusal is left as it is and only warns; so does a "no" that is not sure enough, after trying to replace it.
  const doubt = await run([shot("SC0001-1", "doubt.jpg", { spares: [spare("good.jpg")] })]);
  assert.equal(doubt.video[0].url, "doubt.jpg");
  assert.equal(found(doubt.video).severity, "warn");
  assert.equal(found((await run([shot("SC0001-1", "weak.jpg")])).video).severity, "warn");
  assert.equal(found([shot("SC0001-1", "a.jpg", { eyes: { fits: false, sure: null } })]).severity, "warn");
  assert.ok(SHOT_CODES.includes("critic.wrongPicture"));
  assert.deepEqual(failingShots({ shots: sure.video }).get("SC0001-1"), ["critic.wrongPicture"]);
});

test("a surely wrong picture may take a neighbour's picture, and else a doubtful one", async () => {
  const video = [shot("SC0001-1", "bad.jpg", { spares: [spare("doubt.jpg")] }), shot("SC0002-1", "good-other.jpg")];
  const ranked = new Map([["SC0002-1", [{ relevance: 0.3, pick: { mediaUrl: "near-good.jpg", kind: "image", title: "near" } }]]]);
  assert.equal((await run(video, { ranked })).video[0].url, "near-good.jpg");
  const r = await run([shot("SC0001-1", "bad.jpg", { spares: [spare("doubt.jpg")] })]);
  assert.equal(r.video[0].url, "doubt.jpg");
  assert.equal(r.stats.doubtful, 1);
  assert.equal(r.video[0].eyes.fits, false);
});

test("a plan made again gets the same swaps and marks without eyes", async () => {
  const first = await run([shot("SC0001-1", "bad.jpg", { spares: [spare("good.jpg")] })]);
  const again = { video: [shot("SC0001-1", "bad.jpg")] };
  assert.deepEqual(applyLooks(again, first), { swapped: 1, marked: 1 });
  assert.equal(again.video[0].url, "good.jpg");
});

test("the line is the shot's own sentence, and a part of a split shot speaks its parent's", () => {
  assert.deepEqual(lineOf({ id: "SC0001-1.2", start: 0, end: 4 }, new Map([["SC0001-1", "The rig never let go."]]), [{ start: 0, end: 4, text: "never let go" }]), { sentence: "The rig never let go.", heard: "never let go" });
});

test("by default a refused picture is only marked and warned: no change, no block, no re-pick", async () => {
  delete process.env.ZUPONA_LAST_LOOK_ACTS;
  try {
    const r = await run([shot("SC0001-1", "bad.jpg", { spares: [spare("good.jpg")] })]);
    assert.equal(r.video[0].url, "bad.jpg");
    assert.equal(r.video[0].eyes.fits, false);
    assert.equal(critique({ video: r.video, durationSeconds: 4 }).findings.find((f) => f.code === "critic.wrongPicture").severity, "warn");
    assert.equal(failingShots({ shots: r.video }).get("SC0001-1"), undefined);
  } finally {
    process.env.ZUPONA_LAST_LOOK_ACTS = "on";
  }
});

test("a second judge, when given, judges with the shot's record title instead of the eyes", async () => {
  const titles = [];
  const timeline = { video: [{ id: "SC0001-1", type: "clip", still: true, url: "a.jpg", sourceTitle: "Teton breach", start: 0, end: 5 }], captions: [{ start: 0, end: 5, text: "The dam broke." }] };
  const r = await lastLook(timeline, { look: async () => { throw new Error("not asked"); }, frame: async (v) => v.url, judge: async (s) => { titles.push(s.title); return { fits: false, sees: "", why: "two judges, 1% sure of yes" }; } });
  assert.deepEqual(titles, ["Teton breach"]);
  assert.equal(r.stats.refused, 1);
  assert.equal(timeline.video[0].eyes.fits, false);
  assert.match(refusedLines(r.looks)[0], /Refused SC0001-1: line "The dam broke." \| title "Teton breach" \| two judges/);
});

test("T19: a swapped picture carries or drops the Illustration label with it", () => {
  const v = { id: "1-1", url: "https://x/owner-ai-1.jpg", ai: true, aiGenerated: true, chip: "Illustration" };
  swap(v, { url: "https://x/real.jpg", credit: "USGS" });
  // Screen credits off (the default): the real picture carries no label and no source name on screen.
  assert.deepEqual([v.ai, v.aiGenerated, v.chip], [undefined, undefined, ""]);
  swap(v, fromBank([{ still: true, url: "https://x/gen.jpg", title: "broken levee", ai: true }], "the levee broke", new Set())[0]);
  assert.deepEqual([v.ai, v.aiGenerated, v.chip], [true, true, "Illustration"]);
  // By address (a spare carries no flag), by the file's name, and off again when the shot turns into a card.
  const s = { id: "1-2", url: "u" };
  moveAiLabel(s, { url: "u" }, [{ url: "u", aiGenerated: true }]);
  assert.equal(s.chip, "Illustration");
  moveAiLabel(s, null);
  assert.equal("ai" in s || "chip" in s, false);
  const dated = { chip: "1928" };
  moveAiLabel(dated, { url: "https://x/real.jpg" });
  assert.equal(dated.chip, "1928");
});

test("another crop of a photograph already on screen is not a new picture", () => {
  const shown = ["Deepwater Horizon offshore drilling unit on fire 2010", "Oil slick 1 (4930657312)"];
  assert.equal(sameTitle("Deepwater Horizon offshore drilling unit on fire 2010 (cropped 3 to 2)", shown), true);
  assert.equal(sameTitle("Oil slick 2 (4930657644)", shown), false);
  assert.equal(sameTitle("Smoke over the burning Deepwater Horizon", shown), false);
});

// The two judges' shape: a refusal is both under 5 %, a title-only yes can be as thin as 5 %.
const two = (yes) => async (s) => {
  const pct = yes[s.title] ?? 1;
  return { fits: pct >= 5, sees: "", why: `record judge, ${pct}% sure of yes` };
};
const judged = async (video, yes, o = {}) => {
  delete process.env.ZUPONA_LAST_LOOK_ACTS;
  try { return { ...(await run(video, { judge: two(yes), ...o })), video }; } finally { process.env.ZUPONA_LAST_LOOK_ACTS = "on"; }
};

test("the two judges' refusal changes the picture by default, but only for a clear yes", async () => {
  const video = () => [shot("SC0001-1", "medal.jpg", { sourceTitle: "medal", spares: [spare("thin.jpg"), spare("good.jpg")] })];
  const r = await judged(video(), { "title of thin.jpg": 6, "title of good.jpg": 93 });
  assert.equal(r.video[0].url, "good.jpg", "a 6 % yes is over the refusal bar and still not put on in the refused picture's place");
  const none = await judged(video(), { "title of thin.jpg": 6, "title of good.jpg": 20 });
  assert.equal(none.video[0].url, "medal.jpg");
  assert.equal(none.video[0].eyes.fits, false);
  process.env.ZUPONA_LAST_LOOK_ACTS = "off";
  try {
    const off = video();
    await run(off, { judge: two({ "title of good.jpg": 93 }) });
    assert.equal(off[0].url, "medal.jpg", "off changes nothing");
  } finally { process.env.ZUPONA_LAST_LOOK_ACTS = "on"; }
});

test("with no other picture the line goes to the drawing, and a plan made again gets the same card", async () => {
  const video = [shot("SC0001-1", "medal.jpg", { sourceTitle: "medal" })];
  const asked = [];
  const draw = (ids) => { asked.push(...ids); const v = video[0]; delete v.url; Object.assign(v, { type: "card", graphic: { template: "datestamp" } }); return ids; };
  const r = await judged(video, {}, { draw });
  assert.deepEqual(asked, ["SC0001-1"]);
  assert.deepEqual([r.stats.refused, r.stats.drawn, r.stats.left], [1, 1, 0]);
  const again = { video: [shot("SC0001-1", "medal.jpg")] };
  assert.equal(applyLooks(again, r).swapped, 1);
  assert.equal(again.video[0].type, "card");
  assert.equal(again.video[0].url, undefined);
});

test("a refused stranger with nothing else gives way to the event's own photograph; the event's own picture stays", async () => {
  const bank = [{ url: "e1.jpg", still: true, title: "Collapse 1" }, { url: "e2.jpg", still: true, title: "Collapse 2" }, { url: "ai.jpg", still: true, aiGenerated: true, title: "drawn" }];
  const shot = (/** @type {string} */ id, /** @type {number} */ start, /** @type {string} */ url) => ({ id, type: "photo-designed", start, end: start + 4, url, sourceTitle: url });
  const video = [shot("SC1-1", 0, "e1.jpg"), shot("SC2-1", 100, "marines.jpg"), shot("SC3-1", 110, "medal.jpg"), shot("SC4-1", 114, "actress.jpg")];
  const timeline = { video, captions: [{ start: 0, end: 200, text: "rust inside the slab" }] };
  const r = await lastLook(timeline, { look: async () => "", frame: async () => "x", bank, judge: async () => ({ fits: false, sees: "", why: "0% sure of yes" }) });
  assert.deepEqual(video.map((v) => v.url), ["e1.jpg", "e2.jpg", "e1.jpg", "actress.jpg"], "unshown first, then one shown long ago, never twice within AGAIN seconds");
  assert.equal(r.stats.event, 2);
  assert.equal(r.stats.left, 2);
});

test("a protest sign, a cartoon or a later chart never stands under another line, whichever pass put it there", async () => {
  for (const title of ["Bastille Tumble 2010 Mollys Signs", "Bp houston action 014", "No Oil On Our Soil", "Political cartoon of the spill", "Research Initiative Program Milestones"]) assert.equal(rightFor({ sourceTitle: title }, { sentence: "the blades did not cut the pipe", heard: "" }), false, title);
  assert.equal(rightFor({ sourceTitle: "Warning signs on the drill floor" }, { sentence: "the blades did not cut", heard: "" }), true);
  assert.equal(rightFor({ sourceTitle: "Mollys Signs" }, { sentence: "the public was angry", heard: "" }), true);
  const bank = [{ still: true, url: "rig.jpg", title: "the rig burned", caption: "", sourcePageUrl: "page:rig.jpg" }];
  const video = [shot("SC0001-1", "sign.jpg", { sourceTitle: "Bp houston action 014" })];
  const r = offLineSweep({ video, captions: [{ start: 0, end: 4, text: "the rig burned" }] }, { bank });
  assert.equal(video[0].url, "rig.jpg");
  assert.equal(r.swaps.length, 1);
});

test("the eyes' minutes go to the opening, then to stock and unchecked pictures", () => {
  const banked = new Set(["own.jpg"]);
  assert.ok(risk(shot("SC0001-1", "a.jpg"), banked) > risk(shot("SC0009-1", "x.jpg", { start: 100, sourcePageUrl: "https://pixabay.com/x" }), banked));
  assert.ok(risk(shot("SC0009-1", "x.jpg", { start: 100, sourcePageUrl: "https://pixabay.com/x" }), banked) > risk(shot("SC0009-2", "own.jpg", { start: 104 }), banked));
});

test("a picture put on after the verdicts is judged in its final place, and the saved looks carry it", async () => {
  const captions = [{ start: 0, end: 4, text: "The rod passes through a hole in the beam." }];
  const shot = (/** @type {string} */ id, /** @type {any} */ more) => ({ id, type: "clip", url: `${id}.jpg`, start: 0, end: 4, sourceTitle: id, ...more });
  const t = { captions, video: [shot("a", { eyes: { fits: true, sure: 0.9 } }), shot("b", {}), shot("c", {})] };
  const asked = [];
  const looks = await judgeTheRest(t, { sentences: new Map(), judge: async (_l, v) => { asked.push(v.id); return v.id === "b" ? { ok: true, sure: 0.62 } : { ok: false, sure: 0.01 }; } });
  assert.deepEqual(asked, ["b", "c"]);
  assert.deepEqual(t.video.map((v) => [v.eyes.fits, v.eyes.sure]), [[true, 0.9], [true, 0.62], [false, 0.01]]);
  const again = { video: [shot("b", {})] };
  applyLooks(again, { looks });
  assert.equal(again.video[0].eyes.sure, 0.62);
});

test("no picture comes back within 60 s: a clip playing on is one shot, any other return takes a bank picture nowhere near", () => {
  const video = [
    shot("SC0001-1", "c.mp4", { still: false, sourceIn: 0 }), shot("SC0001-1.2", "c.mp4", { still: false, sourceIn: 4, start: 4, end: 8 }),
    shot("SC0002-1", "a.jpg", { start: 8, end: 12 }), shot("SC0003-1", "a.jpg", { start: 20, end: 24 }), shot("SC0004-1", "a.jpg", { start: 100, end: 104 }),
  ];
  const bank = [{ still: true, url: "b.jpg", title: "the rig", sourcePageUrl: "page:b.jpg" }];
  const r = noSoonReturns({ video, captions: [] }, { bank });
  assert.deepEqual([r.playsOn, r.swaps.length, r.left], [1, 1, 0]);
  assert.equal(video[1].contiguous, true);
  assert.deepEqual(video.map((v) => v.url), ["c.mp4", "c.mp4", "a.jpg", "b.jpg", "a.jpg"]);
  assert.equal(repeatsWithin(video), 0);
});

test("ruins under a line from before the break, and a storm model's chart under another line, are swept off", () => {
  const captions = [{ start: 100, end: 104, text: "Engineers filled the reservoir that spring." }, { start: 160, end: 164, text: "At midnight the dam failed." }];
  const video = [shot("SC0005-1", "ruins.jpg", { start: 100, end: 104, sourceTitle: "Ruins of the dam" })];
  offLineSweep({ video, captions }, { bank: [{ still: true, url: "reservoir.jpg", title: "the reservoir filled", sourcePageUrl: "page:r" }] });
  assert.equal(video[0].url, "reservoir.jpg");
  assert.equal(rightFor({ sourceTitle: "Surge levels, weather scenario 4" }, { sentence: "the crew ran the test", heard: "" }), false);
});

test("a picture that comes back and shows its line is not given up for one that does not", () => {
  const swaps = [{ shot: "a" }, { shot: "b" }, { shot: "c" }], now = (/** @type {string} */ id, /** @type {boolean} */ fits) => ({ id, url: "new.jpg", eyes: { fits } });
  const stood = new Map([["a", { id: "a", url: "old.jpg", eyes: { fits: true } }], ["b", { id: "b", url: "old.jpg", eyes: { fits: true } }], ["c", { id: "c", url: "old.jpg", eyes: { fits: false } }]]);
  const t = { video: [now("a", false), now("b", true), now("c", false)] };
  assert.deepEqual([...keepTrue(t, swaps, stood)], ["a"]);
  assert.deepEqual(t.video.map((v) => v.url), ["old.jpg", "new.jpg", "new.jpg"]);
});

test("one photograph under two addresses counts as one picture, and a weak unseen stranger gives way to the bank", () => {
  const page = "https://commons.wikimedia.org/wiki/File:Q4000.jpg";
  const video = [shot("SC0001-1", "bank/q.jpg", { sourcePageUrl: page }), shot("SC0002-1", "upload/q.jpg", { sourcePageUrl: page, start: 20, end: 24 })];
  noSoonReturns({ video, captions: [] }, { bank: [{ still: true, url: "other.jpg", title: "a rig", sourcePageUrl: "page:o" }] });
  assert.equal(video[1].url, "other.jpg");
  const rocket = [shot("SC0017-1", "rocket.webm", { relevance: 0.19, sourceTitle: "Rocket lifted off", still: false })];
  offLineSweep({ video: rocket, captions: [{ start: 0, end: 4, text: "the cement worked" }] }, { bank: [{ still: true, url: "cement.jpg", title: "cement", sourcePageUrl: "page:c" }] });
  assert.equal(rocket[0].url, "cement.jpg");
});

test("a picture that shows its line takes the place of one that only shows the story; none such, the story picture stays", async () => {
  const shot = (id, url) => ({ id, type: "clip", url, sourceTitle: url, start: 0, end: 5, eyes: { fits: true, sure: 0.9 } });
  const t = { video: [shot("a", "rig.jpg"), shot("b", "valve.jpg"), shot("c", "coast.jpg"), shot("d", "film.mp4")], captions: [] };
  const looks = [{ shot: "c", url: "coast.jpg", fits: true }];
  const r = await lineFirst(t, {
    sentences: new Map([["a", "The valve stuck."], ["b", "The valve stuck."], ["c", "A judge ruled."], ["d", "A judge ruled."]]), looks,
    options: (v, used) => [{ url: "wrong.jpg", sourceTitle: "wrong" }, { url: "ram.jpg", sourceTitle: "ram" }].filter((c) => v.id === "a" && !used.has(c.url)),
    shows: async (_l, c) => ({ shows: c.url !== "rig.jpg" && c.url !== "coast.jpg" && c.url !== "film.mp4" }),
    judge: async (_l, c) => (c.url === "wrong.jpg" ? { ok: false, sure: 0.01 } : { ok: true, sure: 0.95 }),
  });
  assert.deepEqual(t.video.map((v) => [v.url, v.eyes.shows]), [["ram.jpg", true], ["valve.jpg", true], ["coast.jpg", false], ["film.mp4", false]]);
  assert.equal(r.swaps.length, 1);
  assert.equal(looks[0].shows, false);
  assert.deepEqual([r.stats.shows, r.stats.topic, r.stats.changed], [2, 2, 1]);
});

test("a line no camera could show goes to its drawing, and keeps the story picture where there is none", async () => {
  const shot = (id, url) => ({ id, type: "clip", url, sourceTitle: url, start: 0, end: 5, eyes: { fits: true, sure: 0.9 } });
  const t = { video: Array.from({ length: 10 }, (_, i) => shot(`s${i}`, `p${i}.jpg`)), captions: [] };
  const r = await lineFirst(t, {
    sentences: new Map(t.video.map((v) => [v.id, "The pressure in the rock rose."])), looks: [], options: () => [],
    shows: async () => ({ shows: false }), judge: async () => null,
    draw: (ids) => { if (ids[0] !== "s0") return []; const v = t.video[0]; delete v.url; delete v.eyes; v.type = "card"; return ids; },
  });
  assert.deepEqual([r.stats.drawn, r.stats.topic, r.drawn[0].from, r.drawn[0].to.type], [1, 9, "p0.jpg", "card"]);
});

test("a picture this run harvested is read from its folder, never from the site that does not have it", async () => {
  const run = mkdtempSync(join(tmpdir(), "run-"));
  const dir = join(run, "bank-seed", "banks", "some-flood", "files");
  mkdirSync(dir, { recursive: true });
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=red:s=64x36", "-frames:v", "1", join(dir, "a.jpg")]);
  const url = "https://example.invalid/api/banks/some-flood/files/a.jpg";
  assert.match(await frameOf({ url, start: 0, end: 4 }, run), /^data:image\/jpeg;base64,/);
  assert.equal(await frameOf({ url: "https://example.invalid/other.jpg" }, run), "https://example.invalid/other.jpg");
});

test("the last look's time grows with the film and keeps a fifth for changed pictures", async () => {
  const { lookMinutes } = await import("./last-look.mjs");
  assert.deepEqual(lookMinutes(44), { minutes: 45, work: 36 });
  assert.deepEqual(lookMinutes(300), { minutes: 100, work: 80 });
  assert.equal(lookMinutes(900).minutes, 135);
});

test("every picture is judged as it stands before any replacement is tried", async () => {
  const { lastLook } = await import("./last-look.mjs");
  const video = [0, 1, 2].map((i) => ({ id: `SC000${i}-1`, type: "clip", url: `https://x/${i}.jpg`, start: i * 5, end: i * 5 + 5, sourceTitle: `old ${i}` }));
  const captions = video.map((v) => ({ start: v.start, end: v.end, text: "The bridge stood over the bay." }));
  const asked = [];
  await lastLook({ video, captions }, { act: true, sentences: new Map(video.map((v) => [v.id.slice(0, 6) + "-1", "The bridge stood over the bay."])), bank: [{ url: "https://x/b.jpg", sourceTitle: "bridge over the bay" }],
    frame: async (v) => v.url, judge: async (_s, image) => { asked.push(image); return { fits: false, sees: "", why: "0% sure of yes" }; } });
  assert.deepEqual(asked.slice(0, 3).sort(), video.map((v) => v.url).sort());
});

test("the last check takes off a protest, a press line-up and a map the line does not speak of, whatever step brought them", async () => {
  const { finalCheck } = await import("./last-look.mjs");
  const shot = (id, start, title) => ({ id, type: "clip", url: `https://x/${id}.jpg`, sourceTitle: title, start, end: start + 4, frames: 120 });
  const video = [shot("a", 0, "A drilling rig at sea"), shot("p", 4, "DrJohnOilProtest30May2010"), shot("q", 8, "National and local media photograph President Barack Obama"),
    shot("m", 12, "Ship Island Inundation Map"), shot("w", 16, "Map of the Gulf of Mexico")];
  const captions = [[0, "The rig stood at sea."], [4, "He cut the raft free."], [8, "Nobody had a knife."], [12, "Its engineer called it a dead ship."], [16, "It sat miles off the coast."]]
    .map(([start, text]) => ({ start, end: start + 4, text }));
  const tt = finalCheck({ video, captions, fps: 30 }, []);
  assert.deepEqual(tt.changed.map((c) => `${c.id} ${c.why}`).sort(), ["m flood-map", "p protest", "q press"]);
  assert.equal(video[4].url, "https://x/w.jpg");
});

test("a bank picture keeps its caption on the way to a shot, so a protest its title does not name is still seen", async () => {
  const { offLineSweep } = await import("./last-look.mjs");
  const video = [{ id: "s", type: "clip", url: "https://x/slick.mp4", sourceTitle: "Oil spill clean-up boats", start: 100, end: 104 }];
  const captions = [{ start: 100, end: 104, text: "He swam to the rescue boat and cut the raft free." }];
  const bank = [{ url: "https://x/art.jpg", title: "Think Outside The Barrel rescue boat raft", caption: "BP Oil Flood Protest, Jackson Square", still: true }];
  const r = offLineSweep({ video, captions }, { bank });
  assert.deepEqual(r.swaps.map((s) => s.to.url), []);
});

test("a picture both judges say is clearly not of its line gives way, and one that merely does not show it stays", async () => {
  const t = { video: [shot("a", "far.jpg", { eyes: { fits: true, sure: 0.9 } }), shot("b", "close.jpg", { eyes: { fits: true, sure: 0.9 } }), shot("c", "lost.jpg", { eyes: { fits: true, sure: 0.9 } })], captions: [] };
  const sums = { "far.jpg": -9, "close.jpg": -4, "lost.jpg": -9, "other.jpg": -4, "worse.jpg": -8 };
  const r = await lineFirst(t, {
    sentences: new Map([["a", "The valve stuck."], ["b", "The valve stuck."], ["c", "A judge ruled."]]), looks: [],
    options: (v, used) => (v.id === "c" ? [{ url: "worse.jpg" }] : [{ url: "worse.jpg" }, { url: "other.jpg" }]).filter((c) => !used.has(c.url)),
    shows: async (_l, c) => ({ shows: false, sum: sums[c.url] }), judge: async () => ({ ok: true, sure: 0.8 }),
  });
  // No line is left empty: with nothing to take its place a picture stays.
  assert.deepEqual(t.video.map((v) => v.url), ["other.jpg", "close.jpg", "lost.jpg"]);
  assert.deepEqual([t.video[0].eyes.shows, r.stats.off, r.stats.topic, r.stats.changed], [false, 1, 3, 1]);
});
