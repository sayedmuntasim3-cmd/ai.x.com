import test from "node:test";
import assert from "node:assert/strict";
import { hookPictureFloor, hookCardShare, claimsFactLine } from "../src/hook-pictures.mjs";

const cardFilm = () => [0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30].map((s, i) => ({ id: `S${i}`, start: s, end: s + 3, type: "card", text: i % 3 === 0 ? "114 people dead" : "They came to dance" }));
const bank = (n, p) => Array.from({ length: n }, (_, i) => ({ url: `${p}${i}.jpg`, title: `${p}${i}` }));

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
