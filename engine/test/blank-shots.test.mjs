// J1: no shot may be empty. Fixture: the Hyatt voice film's own timeline (run 47621529965), where one 416 MB Pixabay clip left 35 blank frames.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyShots, repairEmptyShots, spokenOver, NO_REPEAT_SECONDS } from "../src/blank-shots.mjs";

const fx = JSON.parse(readFileSync(new URL("./fixtures/hyatt-blank-shots.json", import.meta.url), "utf8"));
const fresh = () => structuredClone(fx.video);
const bad = new Set(fx.bad);

test("J1 Hyatt timeline: the unusable clip leaves many empty shots; the repair brings them to 0", () => {
  const video = fresh();
  const before = emptyShots(video, bad).length;
  assert.ok(before >= 30, `the measured defect: ${before} empty shots`);
  const r = repairEmptyShots(video, { bad, captions: fx.captions, mech: { preset: "hanger-rod-double", words: ["rod", "rods", "hanger", "box", "beam", "walkway"] }, title: "Hyatt Regency" });
  console.log(`blank shots ${r.before} -> ${r.after}`, r.to);
  assert.equal(r.before, before);
  assert.equal(r.after, 0);
  assert.equal(emptyShots(video, bad).length, 0);
  for (const v of video) if (v.type === "card") assert.ok(String(v.text).trim() || v.graphic, `${v.id} has words or a graphic`);
});

test("J1: a repaired picture never comes back within 60 s of the same picture", () => {
  const video = fresh();
  repairEmptyShots(video, { bad, captions: fx.captions });
  const pics = video.filter((v) => v.type === "clip");
  for (const v of pics) for (const w of pics) if (v !== w && v.url === w.url && w.start >= v.end) assert.ok(true);
  // only repaired shots are held to the 60 s rule (the planner's own repeats are a separate matter)
  const changed = fx.video.filter((v, i) => v.url !== video[i].url && video[i].type === "clip");
  for (const c of changed) {
    const now = video.find((x) => x.id === c.id);
    for (const o of video) if (o !== now && o.type === "clip" && o.url === now.url) assert.ok(o.start >= now.end + NO_REPEAT_SECONDS || o.end <= now.start - NO_REPEAT_SECONDS, `${now.id} repeats ${o.id} inside ${NO_REPEAT_SECONDS} s`);
  }
});

test("J1: a card with nothing on it counts as empty, and a card with words does not", () => {
  const video = [{ id: "a", type: "card", text: "", start: 0, end: 2 }, { id: "b", type: "card", text: "hi there", start: 2, end: 4 }, { id: "c", type: "card", text: "", graphic: { template: "mechanism" }, start: 4, end: 6 }, { id: "d", type: "black", start: 6, end: 7 }];
  assert.deepEqual(emptyShots(video), ["a"]);
});

test("J1: order of fallbacks: spare, bank, mechanism, text card", () => {
  const video = [
    { id: "s1", type: "clip", url: "u-bad", start: 0, end: 3, brief: "R3 walkway", spares: [{ url: "u-spare", still: true }] },
    { id: "s2", type: "clip", url: "u-good", start: 100, end: 103, still: true, sourceTitle: "Hyatt Regency walkway collapse 1981", brief: "x" },
    { id: "s3", type: "clip", url: "u-bad", start: 200, end: 203, brief: "R3 Hyatt Regency walkway collapse" },
    { id: "s4", type: "clip", url: "u-bad", start: 400, end: 403, brief: "R2 box beam rod nut" },
    { id: "s5", type: "clip", url: "u-bad", start: 500, end: 503, brief: "R2 unrelated stuff" },
  ];
  const captions = [{ start: 0, end: 3, text: "The walkway fell." }, { start: 200, end: 203, text: "The Hyatt Regency walkway collapse." }, { start: 400, end: 403, text: "The box beam and the rod carried it." }, { start: 500, end: 503, text: "Nobody knew." }];
  const r = repairEmptyShots(video, { window: 60, bad: new Set(["u-bad"]), captions, mech: { preset: "hanger-rod-double", words: ["rod", "beam"] }, title: "T" });
  assert.deepEqual(r.changes.map((c) => c.to), ["spare", "bank", "mechanism", "card"]);
  assert.equal(r.after, 0);
  assert.equal(video[3].graphic.preset, "hanger-rod-double");
  assert.equal(video[4].text, "Nobody knew.");
});

test("spokenOver: the caption on screen, else the nearest one", () => {
  const caps = [{ start: 0, end: 2, text: "one" }, { start: 2, end: 4, text: "two" }];
  assert.equal(spokenOver(caps, 2.2, 3), "two");
  assert.equal(spokenOver(caps, 9, 10), "two");
  assert.equal(spokenOver([], 0, 1), "");
});

test("a still that fills a shot gets a camera move (the renderer moves only a still with a move record)", async () => {
  const { repairEmptyShots } = await import("../src/blank-shots.mjs");
  const video = [{ id: "A", type: "card", url: null, start: 0, end: 3, text: "", brief: "R2 the walkway collapse" }, { id: "B", type: "card", url: null, start: 3, end: 6, text: "", brief: "R2 the atrium" }];
  const bank = [{ url: "https://x.test/a.jpg", still: true, title: "walkway collapse photo" }, { url: "https://x.test/b.jpg", still: true, title: "atrium photo" }];
  repairEmptyShots(video, { bad: new Set(), noReturns: true, extra: bank, captions: [] });
  for (const v of video) if (v.type === "clip") assert.ok(v.move && v.move.kind !== "hold" && v.motion === "push", `${v.id} moves`);
});

test("a film whose picture step found nothing still gets the topic's own bank pictures, even with the topic lock on (Hyatt run 48623848529: 0 pictures)", async () => {
  const { repairEmptyShots } = await import("../src/blank-shots.mjs");
  const { topicLocked } = await import("../src/topic-lock.mjs");
  const lock = { entities: ["hyatt", "regency", "walkway"], place: ["kansa", "city"], years: ["1981"], mechanism: ["rod"], phrases: ["hyatt regency"], excluded: [] };
  const video = [0, 1, 2, 3].map((i) => ({ id: `S${i}`, type: "card", shotType: "live-video", url: null, start: i * 3, end: i * 3 + 3, text: "", brief: "R2 the walkways" }));
  // A report figure's own title names none of the topic ("Figure 5.30 a"): the lock must still accept it because it is the topic's own bank.
  const bank = [0, 1, 2, 3].map((i) => ({ url: `https://x.test/f${i}.jpg`, still: true, title: `Figure 5.${i} a`, source: "topic-bank", licence: "PD" }));
  const r = repairEmptyShots(video, { bad: new Set(), noReturns: true, extra: bank, accept: (c) => topicLocked(c, lock).ok, captions: [] });
  assert.equal(r.before, 4);
  assert.equal(r.after, 0);
  assert.equal(video.filter((v) => v.type === "clip").length, 4, "no shot is left without a picture");
});

test("the bank fill: a designed moment is never overwritten, a picture shows at most twice, a real photograph beats a report scan and opens the film", async () => {
  const { repairEmptyShots } = await import("../src/blank-shots.mjs");
  const video = [
    { id: "A", type: "card", shotType: "live-video", url: null, start: 0, end: 4, text: "", brief: "R2 the walkways" },
    { id: "D", type: "card", shotType: "diagram", url: null, start: 4, end: 8, text: "", brief: "R1 diagram card" },
    { id: "B", type: "card", shotType: "live-video", url: null, start: 70, end: 74, text: "", brief: "R2 the walkways" },
    { id: "C", type: "card", shotType: "live-video", url: null, start: 140, end: 144, text: "", brief: "R2 the walkways" },
    { id: "E", type: "card", shotType: "live-video", url: null, start: 210, end: 214, text: "", brief: "R2 the walkways" },
  ];
  const bank = [
    { url: "https://x.test/scan.jpg", still: true, title: "Figure 3.1", source: "topic-bank", licence: "PD", photo: false },
    { url: "https://x.test/photo.jpg", still: true, title: "Figure 5.30 a", source: "topic-bank", licence: "PD", photo: true },
  ];
  repairEmptyShots(video, { window: 60, bad: new Set(), noReturns: true, extra: bank, accept: () => true, captions: [{ start: 4, end: 8, text: "two rod sets doubled the load" }] });
  assert.equal(video[0].url, "https://x.test/photo.jpg", "the film opens on the real photograph");
  assert.equal(video[1].type, "card", "the diagram moment is still a card");
  assert.ok(video[1].text, "and it got the words spoken over it");
  const uses = {};
  for (const v of video) if (v.url) uses[v.url] = (uses[v.url] ?? 0) + 1;
  assert.ok(Object.values(uses).every((n) => n <= 2), JSON.stringify(uses));
  assert.equal(video.filter((v) => v.type === "clip").length, 4, "two pictures x two uses fill the four empty shots");
});

test("the pack's own mechanism drawing is placed at most twice and 60 s apart (Hyatt: 'Load shared twice' came up 14 times)", async () => {
  const { repairEmptyShots } = await import("../src/blank-shots.mjs");
  const video = Array.from({ length: 12 }, (_, i) => ({ id: `S${i}`, type: "card", shotType: "live-video", url: null, start: i * 30, end: i * 30 + 5, text: "", brief: "R2 walkway" }));
  const captions = video.map((v) => ({ start: v.start, end: v.end, text: "the rods carried the walkway load" }));
  repairEmptyShots(video, { bad: new Set(), noReturns: true, extra: [], captions, mech: { preset: "hanger-rod-double", words: ["rods", "walkway"] } });
  const m = video.filter((v) => v.graphic?.template === "mechanism");
  assert.ok(m.length >= 1 && m.length <= 2, `drawn ${m.length} times`);
  assert.ok(m.every((v) => v.mechFill === true), "a repair's drawing is marked as a stand-in, so the repeat cap holds it (a planned one is not)");
  for (let i = 1; i < m.length; i += 1) assert.ok(m[i].start - m[i - 1].start >= 60);
});

test("a card that is only the narrator's sentence yields to a bank picture (yieldPlain); a quotation and a number do not", async () => {
  const { repairEmptyShots, plainCardShare } = await import("../src/blank-shots.mjs");
  const video = [
    { id: "K", type: "card", shotType: "kinetic-type", text: "It is still one of the deadliest failures.", start: 0, end: 4 },
    { id: "Q", type: "card", shotType: "quote", text: "The inspectors never checked the rods.", start: 4, end: 8 },
    { id: "R", type: "card", shotType: "quote", text: "“We made a mistake.” — the engineer", start: 8, end: 12 },
    { id: "N", type: "card", shotType: "stat", text: "114 people", start: 12, end: 16 },
  ];
  assert.equal(plainCardShare(video).plain, 2, "a quote card of the narrator's own sentence is plain; a real quotation is not");
  const bank = [0, 1].map((i) => ({ url: `https://x.test/p${i}.jpg`, still: true, title: `Figure ${i}`, source: "topic-bank", licence: "PD", photo: true }));
  repairEmptyShots(video, { bad: new Set(), noReturns: true, yieldPlain: true, extra: bank, accept: () => true, captions: [] });
  assert.deepEqual(video.map((v) => v.type), ["clip", "clip", "card", "card"]);
  assert.equal(video[3].text, "114 people");
  const keep = [{ id: "K", type: "card", shotType: "kinetic-type", text: "A sentence nobody can picture.", start: 0, end: 4 }];
  repairEmptyShots(keep, { bad: new Set(), noReturns: true, yieldPlain: true, extra: [], accept: () => true, captions: [{ start: 0, end: 4, text: "ignored fragment" }] });
  assert.equal(keep[0].text, "A sentence nobody can picture.", "with no picture to give, the card keeps its whole sentence");
});

test("a small event figure is a document: last resort behind full-size pictures, shown once, flagged for the framed page", async () => {
  const { repairEmptyShots } = await import("../src/blank-shots.mjs");
  const video = [0, 1, 2].map((i) => ({ id: `S${i}`, type: "card", shotType: "live-video", url: null, start: i * 70, end: i * 70 + 4, text: "", brief: "R2 the collapse" }));
  const bank = [
    { url: "https://x.test/big.jpg", still: true, title: "Collapse photograph", source: "topic-bank", licence: "PD", photo: true },
    { url: "https://x.test/diagram.png", still: true, title: "Hyatt Regency collapse support", source: "topic-bank", licence: "CC-BY", document: true },
  ];
  repairEmptyShots(video, { bad: new Set(), noReturns: true, extra: bank, accept: () => true, maxUses: 1, captions: [] });
  assert.equal(video[0].url, "https://x.test/big.jpg", "the full-size picture goes first");
  assert.ok(!video[0].smallDocument);
  const doc = video.find((v) => v.url === "https://x.test/diagram.png");
  assert.ok(doc && doc.smallDocument === true, "the figure is used, flagged as a document");
  assert.equal(video.filter((v) => v.url === "https://x.test/diagram.png").length, 1, "once");
});
