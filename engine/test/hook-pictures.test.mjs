import test from "node:test";
import assert from "node:assert/strict";
import { hookPictureFloor, hookCardShare, claimsFactLine } from "../src/hook-pictures.mjs";

const cardFilm = () => [0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30].map((s, i) => ({ id: `S${i}`, start: s, end: s + 3, type: "card", text: i % 3 === 0 ? "114 people dead" : "They came to dance" }));
const bank = (n, p) => Array.from({ length: n }, (_, i) => ({ url: `${p}${i}.jpg`, title: `${p}${i}` }));

test("designed mechanism, map and chart moments count as visuals and are never replaced as plain cards", () => {
  const designed = [
    { id: "M", start: 0, end: 10, type: "card", graphic: { template: "mechanism", preset: "teton-piping" } },
    { id: "MAP", start: 10, end: 20, type: "card", map: { lat: 1, lon: 2, label: "Site" } },
    { id: "CHART", start: 20, end: 30, type: "card", chart: { title: "Reported value", bars: [{ label: "A", value: 1 }, { label: "B", value: 2 }] } },
  ];
  assert.equal(hookCardShare(designed).share, 0, "designed visuals are not plain text cards");
  const r = hookPictureFloor(designed, { photos: bank(10, "photo"), figures: bank(10, "fig") });
  assert.deepEqual(r.changes, [], "the strong designed mechanism/map/chart are left intact");
  assert.deepEqual(r.video.map(v => v.graphic?.template ?? (v.map ? "map" : "chart")), ["mechanism", "map", "chart"]);
});

test("a 100% card hook becomes mostly pictures: photo before figure before illustration", () => {
  const f = cardFilm();
  assert.equal(hookCardShare(f).share, 1);
  const r = hookPictureFloor(f, { photos: bank(2, "photo"), figures: bank(6, "fig"), ai: bank(9, "ai") });
  console.log(`hook cards ${r.before.share} -> ${r.after.share}; ${r.changes.map((c) => c.to).join(",")}`);
  assert.ok(r.ok && r.after.share <= 0.35);
  assert.equal(r.changes[0].to, "photo");
  assert.equal(r.video.length, f.length);
  assert.deepEqual(f, cardFilm(), "input untouched");
});

test("the last card shots go in the same order; nothing in the bank means the card stays and is reported", () => {
  const r = hookPictureFloor(cardFilm(), {});
  assert.equal(r.ok, false);
  assert.ok(r.unfixed.length > 0 && r.changes.length === 0);
});

test("the hook treats quotes and named people as factual, so an AI picture cannot illustrate them", () => {
  assert.equal(claimsFactLine('"The bridge failed"'), true);
  assert.equal(claimsFactLine("Engineer Leon Moisseiff approved the design"), true);
  assert.equal(claimsFactLine("Leon approved the design", ["Leon"]), true);
  const film = cardFilm();
  const r = hookPictureFloor(film, { ai: bank(20, "ai"), narrationAt: () => "Engineer Leon Moisseiff approved the design" });
  assert.equal(r.changes.length, 0);
});

test("an AI illustration never stands for a line with a number or a death", () => {
  const f = cardFilm();
  const r = hookPictureFloor(f, { ai: bank(20, "ai"), narrationAt: () => "114 people died in 1981" });
  assert.equal(r.changes.length, 0);
  assert.ok(claimsFactLine("114 people") && !claimsFactLine("They came to dance"));
  const ok = hookPictureFloor(f, { ai: bank(20, "ai"), narrationAt: () => "They came to dance" });
  assert.ok(ok.changes.every((c) => c.to === "ai") && ok.ok);
});

test("a hook that is already pictures is left alone; a picture is never used twice in the hook", () => {
  const pics = [0, 3, 6].map((s, i) => ({ id: `P${i}`, start: s, end: s + 3, type: "clip", url: `p${i}.jpg` }));
  assert.equal(hookPictureFloor(pics, { photos: bank(3, "x") }).changes.length, 0);
  const r = hookPictureFloor(cardFilm(), { photos: bank(1, "one") });
  assert.equal(r.changes.filter((c) => c.url === "one0.jpg").length, 1);
});

test("an empty bank: the film's own later pictures are recalled into the hook (the Champlain film)", () => {
  const film = [
    { id: "a", start: 0, end: 3, type: "card", text: "Four more were pulled from the rubble" },
    { id: "b", start: 3, end: 6, type: "card", text: "One of them died shortly after" },
    { id: "c", start: 6, end: 10, type: "clip", url: "early.jpg" },
    ...[100, 110, 120].map((s, i) => ({ id: `L${i}`, start: s, end: s + 8, type: "clip", url: `late${i}.jpg`, sourceTitle: i === 2 ? "Figure 3.1" : "Collapse photo" })),
    { id: "ai", start: 200, end: 208, type: "clip", url: "ai.png", ai: true },
  ];
  const r = hookPictureFloor(film, {});
  assert.ok(r.ok, JSON.stringify(r.after));
  assert.ok(r.changes.length >= 1 && r.changes.every((c) => /^late/.test(c.url)), "only real pictures from at least 60 s later, never the AI one");
  assert.equal(r.video.find((v) => v.id === "a").hookPicture, "recalled-photo");
  assert.ok(r.video.slice(3).every((v, i) => v.url === film[i + 3].url), "the later shots keep their pictures");
});
