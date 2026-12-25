import test from "node:test";
import assert from "node:assert/strict";
import { applyStrategy, seatForLines, strategyKind, strategyMeasure, claimsFact } from "../src/photo-poor.mjs";

const card = (id, start, text = "The walkway swayed above the lobby") => ({ id, type: "card", shotType: "kinetic-type", start, end: start + 5, text });
const photo = (id, start, url) => ({ id, type: "clip", still: true, url, start, end: start + 5, sourceTitle: "Lobby" });
const figs = [1, 2, 3].map((n) => ({ url: `fig${n}`, title: `Figure 5.${n}`, licence: "Public domain" }));
const ai = [1, 2, 3, 4, 5].map((n) => ({ url: `/files/owner-ai-${n}.jpg`, title: "n", licence: "OWNER-LIBRARY" }));

test("kinds", () => {
  assert.equal(strategyKind(card("a", 0)), "kinetic");
  assert.equal(strategyKind({ type: "clip", still: true, sourceTitle: "Figure 5.30 a" }), "figure");
  assert.equal(strategyKind({ type: "card", map: { lat: 1, lon: 2 } }), "map");
  assert.equal(strategyKind({ type: "clip", ai: true }), "ai");
});
test("plain cards give way to figures, then AI; no 3 of a kind in a row; AI capped and never for a claim", () => {
  const video = [];
  for (let i = 0; i < 10; i += 1) video.push(i % 2 ? card(`c${i}`, i * 5) : photo(`p${i}`, i * 5, `u${i}`));
  const r = applyStrategy(video, { figures: figs.slice(0, 1), ai, narrationAt: () => "the walkway swayed" });
  assert.equal(r.before.plainCards, 5);
  assert.ok(r.after.plainCards < r.before.plainCards);
  assert.ok(r.after.longestSameKindRun <= 2);
  assert.ok(r.after.aiShare <= 30);
  assert.ok(r.video.filter((v) => v.ai).every((v) => v.chip === "Illustration" && v.licence === "OWNER-LIBRARY"));
});
test("a line with a number, a name or a death never gets an AI illustration", () => {
  assert.equal(claimsFact("114 people died"), true);
  assert.equal(claimsFact("the walkway swayed"), false);
  assert.equal(claimsFact("Jack Gillum signed the change", ["Jack Gillum"]), true);
  const r = applyStrategy([photo("a", 0, "u1"), card("b", 5, "114 people died"), photo("c", 10, "u2")], { ai, narrationAt: () => "114 people died" });
  assert.equal(r.changes.length, 0);
});
test("the same picture is not offered twice inside 60 s", () => {
  const r = applyStrategy([card("a", 0), photo("b", 5, "u1"), card("c", 10)], { figures: figs.slice(0, 1) });
  assert.equal(r.video.filter((v) => v.url === "fig1").length, 1);
});
test("measure counts by kind", () => {
  const m = strategyMeasure([card("a", 0), card("b", 5), card("c", 10)]);
  assert.equal(m.longestSameKindRun, 3);
  assert.equal(m.plainCards, 3);
});

import { uploadKit } from "../src/upload-kit.mjs";
test("the kit discloses the ceiling of AI illustrations as 'up to N'", () => {
  const scenes = [0, 1, 2, 3].map((n) => ({ sc: `S${n}`, start: n * 30, end: n * 30 + 30, narration: `Scene ${n} said something about the walkway.` }));
  const kit = uploadKit({ topic: "Hyatt walkway", scenes, durationSeconds: 120, aiIllustrations: 20, aiIllustrationsUpTo: true });
  assert.match(kit.description, /up to 20 illustration shot/);
});

test("a library picture sits on the empty shot it was chosen for, before the repair fills it", () => {
  const video = [
    { id: "a", type: "clip", url: "real.jpg", start: 0, end: 4 },
    { id: "b1", type: "card", start: 4, end: 6 }, { id: "b2", type: "card", start: 6, end: 10, spares: [{ url: "s.jpg" }] },
    { id: "c", type: "clip", url: "broken.jpg", start: 10, end: 14 },
    { id: "d", type: "card", start: 14, end: 18 },
    { id: "e", type: "clip", url: "real2.jpg", start: 18, end: 22 },
    { id: "f", type: "clip", url: "real3.jpg", start: 22, end: 26 }, { id: "g", type: "clip", url: "real4.jpg", start: 26, end: 30 },
  ];
  const pic = (/** @type {string} */ url, /** @type {number} */ start, /** @type {number} */ end) => ({ url, title: url, for: { start, end } });
  const picks = [pic("lib-b", 4, 10), pic("lib-a", 0, 4), pic("lost", 14, 18), pic("lib-d", 14, 18)];
  const seated = seatForLines(video, picks, { empty: ["b1", "b2", "c", "d"], bad: new Set(["lost", "broken.jpg"]), aiShareMax: 1, narrationAt: (a) => (a === 14 ? "Eleven people died here" : "The river rose") });
  assert.deepEqual(seated, [{ id: "b2", url: "lib-b" }], "the longest part; never over a real photo, never a lost file, never on a death");
  assert.equal(video[2].chip, "Illustration");
  assert.equal(video[2].spares, undefined);
  assert.equal(video[0].url, "real.jpg");
  assert.equal(seatForLines([{ id: "x", type: "card", start: 0, end: 4 }], [pic("p", 0, 4)], { empty: ["x"] }).length, 0, "30 % of one shot is none");
});
