import test from "node:test";
import assert from "node:assert/strict";
import { filmStructure, isStock, keepStockOffOwn, otherNames, speaksOfOthers, stockStructureShots } from "../src/own-structure.mjs";

const caps = (/** @type {string[]} */ lines) => lines.map((text, i) => ({ start: i * 5, end: i * 5 + 5, text }));
const NARRATION = [
  "Teton Dam stood in Idaho.",
  "The Teton Dam was built of earth.",
  "Dams fail for many reasons.",
  "Fontenelle Dam survived a leak.",
  "The dam kept rising.",
];
const stock = (/** @type {string} */ id, /** @type {number} */ i, title = "dam, reservoir, concrete, spillway, aerial") => ({ id, start: i * 5, end: i * 5 + 5, type: "clip", url: `https://cdn.pixabay.com/video/${id}.mp4`, sourceTitle: title, licence: "Pixabay Content License" });
const bank = (/** @type {string} */ file, /** @type {string} */ title) => ({ url: `https://example.org/api/banks/teton-dam/files/${file}.jpg`, title, caption: title, still: true, origin: "wikimedia", licence: "Public domain" });

test("the film's structure by its own name, and by the kind it keeps saying", () => {
  assert.equal(filmStructure(NARRATION.join(" "))?.family.kind, "dam");
  assert.equal(filmStructure(NARRATION.join(" "))?.name, "Teton");
  assert.equal(filmStructure("The rig shook. ".repeat(9))?.family.kind, "rig");
  assert.equal(filmStructure("A quiet morning in the city."), null);
});

test("general talk and another structure may show one; the film's own may not", () => {
  const own = /** @type {any} */ (filmStructure(NARRATION.join(" ")));
  const others = otherNames(NARRATION.join(" "), own);
  assert.deepEqual(others, ["Fontenelle"]);
  for (const line of ["Dams fail for many reasons.", "Any earth dam can leak.", "An earth dam is only as tight as its ground.", "Fontenelle survived."]) assert.ok(speaksOfOthers(line, own, others), line);
  for (const line of ["The dam kept rising.", "But they built a dam that depended on it.", "Most of the Teton dams plan was drawn."]) assert.ok(!speaksOfOthers(line, own, others), line);
});

test("only stock pictures of a structure of the kind, under the film's own lines", () => {
  const video = [stock("a", 0), stock("b", 2), stock("c", 3), stock("d", 4, "river, water, rapids"), { ...stock("e", 4), url: "https://upload.wikimedia.org/x.jpg", licence: "Public domain" }];
  assert.deepEqual(stockStructureShots(video, caps(NARRATION)).map((x) => x.v.id), ["a"]);
  assert.ok(isStock(video[0]) && !isStock(video[4]));
});

test("a true picture of the line first, else a drawing, else a view of the place; never a house", () => {
  const captions = caps(["Teton Dam had a leak in the right abutment.", "The Teton Dam was built of earth.", "The dam kept rising."]);
  const video = [stock("a", 0), stock("b", 1), stock("c", 2)];
  const pictures = [bank("house", "A house at Rexburg"), bank("leak", "Leak in the right abutment"), bank("view", "Aerial view of the dam site")];
  const r = keepStockOffOwn(video, { bank: pictures, captions, draw: (ids) => ids.filter((id) => id === "b") });
  assert.equal(r.found, 3);
  assert.match(String(video[0].url), /leak/);
  assert.match(String(video[2].url), /view/);
  assert.deepEqual(r.changed.map((c) => c.by).sort(), ["drawing", "quiet", "words"]);
  assert.deepEqual(r.left, []);
});

test("without a bank of its own the film is left as it was", () => {
  const video = [stock("a", 0)];
  assert.equal(keepStockOffOwn(video, { captions: caps(NARRATION) }).found, 0);
  assert.match(String(video[0].url), /pixabay/);
});
