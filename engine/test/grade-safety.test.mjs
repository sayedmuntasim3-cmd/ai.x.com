import assert from "node:assert/strict";
import { test } from "node:test";
import { licensedFirst } from "../src/own-structure.mjs";
import { capTransitions, transitionReport } from "../src/transitions.mjs";
import { finishReport } from "../src/finish-report.mjs";
import { planExposure, isPicture } from "../../render/grade-match.mjs";

const caps = [{ start: 0, end: 5, text: "Rust expands inside the concrete." }, { start: 5, end: 10, text: "The tower stood in Surfside." }];
const borrowed = () => ({ id: "b", start: 0, end: 5, type: "clip", url: "https://example.org/b.mp4", licence: "Borrowed footage, used for commentary (no licence)" });
const free = { url: "https://example.org/api/banks/towers/files/f.jpg", title: "Champlain Towers South rubble", still: true, origin: "wikimedia", licence: "Public domain" };

test("a borrowed clip gives way to a licensed picture of the event, and takes its spares with it", () => {
  const video = [borrowed(), { id: "c", start: 5, end: 10, type: "clip", url: "https://example.org/c.jpg", licence: "CC0", spares: [{ url: "https://example.org/s.mp4", licence: "Borrowed footage" }] }];
  const r = licensedFirst(video, { bank: [free], captions: caps });
  assert.equal(video[0].url, free.url);
  assert.deepEqual(r.changed.map((c) => c.id), ["b"]);
  assert.equal(r.spares, 1);
  assert.equal(video[1].spares, undefined);
});

test("with nothing licensed of the event the borrowed clip and spare stay (the owner's allowance)", () => {
  const video = [{ ...borrowed(), spares: [{ url: "https://example.org/s.mp4", licence: "Borrowed footage" }] }];
  const r = licensedFirst(video, { bank: [], captions: caps });
  assert.equal(video[0].url, "https://example.org/b.mp4");
  assert.equal(r.changed.length, 0);
  assert.equal(video[0].spares.length, 1);
});

test("the transition limit is kept: accents go first, the dated wipe stays", () => {
  const video = Array.from({ length: 13 }, (_, i) => ({ id: `s${i}`, start: i * 18, end: i * 18 + 18, transition: i === 4 ? "wipe" : i % 2 ? "whip" : "flash" }));
  const off = capTransitions(video, 235.47);
  assert.equal(off.length, 2);
  assert.ok(off.every((x) => x.kind === "whip"));
  assert.equal(transitionReport(video, 235.47).tooMany, false);
  assert.equal(video[4].transition, "wipe");
  assert.deepEqual(capTransitions(video, 235.47), []);
});

test("a card the renderer drew with a designed animation is not plain text", () => {
  const card = { id: "k", type: "card", start: 0, end: 4, text: "The damage feeds itself." };
  const code = (/** @type {any} */ v) => finishReport({ video: [v], durationSeconds: 4 }).findings.some((f) => f.code === "finish.card-static");
  assert.equal(code(card), true);
  assert.equal(code({ ...card, designedDrawn: true }), false);
});

test("a picture with kinetic words or on a paper page is matched; a comment card and a drawing are not", () => {
  assert.equal(isPicture({ type: "clip", kinetic: true }), true);
  assert.equal(isPicture({ type: "clip", style: "paper" }), true);
  assert.equal(isPicture({ type: "clip", graphic: { template: "quote" } }), false);
  assert.equal(isPicture({ type: "clip", licence: "Quoted for commentary: a viewer's YouTube comment" }), false);
});

test("a night shot between two day shots closes both cuts even when a neighbour has its own other side", () => {
  const flat = (/** @type {number} */ at, /** @type {number} */ y) => ({ at, first: y, mid: y, last: y });
  const shots = [flat(0, 130), flat(1, 110), flat(2, 62), flat(3, 108), flat(4, 125)];
  const g = planExposure(shots);
  assert.ok(g[1] > 1 && g[3] > 1 && g[2] < 1, `gammas ${g}`);
});
