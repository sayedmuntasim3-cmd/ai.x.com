import test from "node:test";
import assert from "node:assert/strict";
import { failsAt, tooEarly, viewsOfToday, responseEarly, overBorrowed, filmStructure, inItsTime, isStock, keepStockOffOwn, otherNames, speaksOfOthers, stockStructureShots, storyDecade, strangerStock } from "../src/own-structure.mjs";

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

test("an animal nobody mentions and today's machines leave an old story; the event's own film comes first", () => {
  assert.equal(strangerStock("brown bear, bear, wildlife, mammal", "The water running from it was muddy.", 1920), "animal");
  assert.equal(strangerStock("ant, insect, crawling, wall, crack", "Concrete cracks.", null), "animal");
  assert.equal(strangerStock("horse, animal, farm", "A man on a horse rode ahead.", 1880), null);
  assert.equal(strangerStock("construction site, foundation, tower crane", "The concrete was lighter than it should have been.", 1920), "modern");
  assert.equal(strangerStock("construction site, foundation, tower crane", "The concrete was lighter than it should have been.", 1980), null);
  assert.equal(strangerStock("construction site, foundation", "Dams today have drains.", 1920), null);
  assert.equal(strangerStock("river, water, flood, mud", "The water was muddy.", 1920), null);
  assert.equal(storyDecade("In nineteen twenty-six, then nineteen twenty-eight; a law in twenty nineteen."), 1920);
  assert.equal(storyDecade("In 1976 the dam failed. A quiet day."), 1970);
  assert.equal(storyDecade("A quiet day."), null);
  const captions = caps(["In nineteen twenty-eight the St. Francis Dam failed.", "Wrecked houses lay in the mud of the valley.", "A quiet morning."]);
  const video = [stock("a", 1, "ant, insect, ant colony")];
  const clip = { url: "https://example.org/api/banks/x/files/houses.mp4", still: false, seconds: 6, title: "Wrecked houses in the mud, 1928", caption: "", licence: "PUBLIC-DOMAIN" };
  const pictures = [bank("houses", "Wrecked houses in the mud")];
  assert.deepEqual(keepStockOffOwn(video, { bank: pictures, clips: [clip], captions }).changed.map((c) => c.by), ["film"]);
  assert.ok(video[0].url === clip.url && !video[0].still && video[0].shotType === "archival-video");
  const short = [stock("a", 1, "ant, insect, ant colony")];
  assert.notEqual(keepStockOffOwn(short, { bank: pictures, clips: [{ ...clip, seconds: 3 }], captions }).changed[0]?.by, "film", "a clip shorter than the shot is not used");
});

test("what the failure left stands only under a line about the failure", () => {
  const e = { title: "Searchers wade the flooded riverbed, March 1928" };
  assert.ok(!inItsTime(e, "In the eighteen seventies the town drew its water from one modest river."));
  assert.ok(inItsTime(e, "The flood carried bodies to the sea."));
  assert.ok(inItsTime({ title: "The dam nearing completion" }, "Then the concrete was poured."));
});

test("a stock picture of a subject of its own needs the line to name it", () => {
  const line = "The logs became battering rams and smashed into gasoline storage tanks.";
  for (const tags of ["motorcycle, sport motorcycle, helmet", "rowing, rower, rowing boat, river", "toilet paper, toilet-paper-roll, roll", "aquarium, underwater, tunnel", "textile worker, textile factory", "river, flood, duck, mallard"]) assert.equal(strangerStock(tags, line, 1970), "subject", tags);
  for (const tags of ["river, log, flood, debris", "excavator, construction site, digging", "cracked-earth, dry-soil, drought", "storage tank, refinery, gasoline"]) assert.equal(strangerStock(tags, line, 1970), null, tags);
  assert.equal(strangerStock("motorcycle, road", "A motorcycle courier rode ahead.", 1970), null);
});

test("no more than four borrowed shots, whichever pass put them there", () => {
  const b = (/** @type {number} */ i, relevance = 0.2) => ({ id: `b${i}`, start: i * 5, end: i * 5 + 5, type: "clip", url: `https://example.org/${i}.mp4`, relevance, licence: i % 2 ? "Borrowed footage, used for commentary (no licence)" : "Public domain", sourcePageUrl: i % 2 ? "" : "https://archive.org/details/one-saturday-morning-1976-teton-dam-disaster#t=5" });
  assert.deepEqual(overBorrowed([b(0), b(1, 0.3), b(2, 0.3), b(3, 0.3), b(4, 0.3), b(5)], caps(NARRATION)).map((x) => x.v.id), ["b0", "b5"]);
  assert.equal(overBorrowed([b(0), b(1)], caps(NARRATION)).length, 0);
});

test("a line about the flood gets a picture of the flood before one of the building work", () => {
  const video = [stock("a", 1, "toilet paper, roll, stack")];
  const pictures = [bank("build", "Teton Dam embankment under construction"), bank("flood", "2121 Teton Flood")];
  keepStockOffOwn(video, { bank: pictures, captions: caps(["Teton Dam failed.", "Canals were choked with cars.", "A quiet day."]) });
  assert.match(video[0].url, /flood/);
});

test("the wreckage does not stand in the years before the failure, unless the line speaks of it", () => {
  const say = [{ start: 0, end: 6, text: "The dam failed." }, { start: 100, end: 106, text: "A court heard the case." }, { start: 110, end: 116, text: "It would be the worst dam failure in the state." }, { start: 120, end: 126, text: "If the dam failed, nobody could warn them." }, { start: 200, end: 206, text: "Then the dam collapsed." }, { start: 210, end: 216, text: "A quiet morning." }, { start: 300, end: 306, text: "Nobody came." }];
  assert.equal(failsAt(say), 200);
  assert.equal(failsAt([{ start: 0, end: 6, text: "The dam failed." }, { start: 100, end: 106, text: "A court heard it." }]), null);
  const at = (/** @type {number} */ start) => ({ id: `s${start}`, start, end: start + 5, type: "clip", url: `https://example.org/${start}.jpg`, sourceTitle: "2091 Teton Flood", licence: "Public domain" });
  assert.deepEqual(tooEarly([at(0), at(100), at(110), at(210)], say).map((x) => x.v.id), ["s100"]);
  assert.deepEqual(tooEarly([{ ...at(100), sourceTitle: "The broken grout cap of Teton Dam" }], say), []);
});

test("a view from space does not stand under a line about an old story, except where the line speaks of today", () => {
  const said = (/** @type {string} */ text, /** @type {number} */ at) => ({ text, start: at, end: at + 5, words: text.split(" ").map((w, i) => ({ text: w, start: at + i * 0.3, end: at + i * 0.3 + 0.2 })) });
  const captions = [said("In 1925 Los Angeles was growing and in 1926 the dam was finished.", 0), said("Today the canyon is empty.", 10)];
  const shot = (/** @type {string} */ id, /** @type {number} */ start, /** @type {string} */ sourceTitle) => ({ id, type: "clip", still: true, url: `https://x/${id}.jpg`, start, end: start + 4, sourceTitle });
  const video = [shot("A", 0, "Los Angeles, satellite image"), shot("B", 0, "Los Angeles street, 1925"), shot("C", 10, "San Francisquito Canyon, satellite image")];
  assert.deepEqual(viewsOfToday(video, captions).map((x) => x.v.id), ["A", "F"]);
  assert.deepEqual(viewsOfToday(video, [said("In 1976 the dam failed.", 0)]), []);
});

test("the clean-up does not stand under the years when the rig still worked, and a tanker is not the sea", () => {
  const say = (/** @type {string} */ text, /** @type {number} */ at) => ({ text, start: at, end: at + 8, words: text.split(" ").map((w, i) => ({ text: w, start: at + i * 0.3, end: at + i * 0.3 + 0.2 })) });
  const captions = [say("Every day of drilling cost the company a fortune.", 100), say("Crude reached the beaches within days.", 110), say("Then the rig exploded in the night.", 200), say("The trial went on for years.", 900)];
  const shot = (/** @type {string} */ id, /** @type {number} */ start, /** @type {string} */ sourceTitle) => ({ id, type: "clip", still: true, url: `https://x/${id}.jpg`, start, end: start + 3, sourceTitle });
  const video = [shot("A", 100, "Deepwater-sealing-cap"), shot("F", 104, "Gas flares at night over the well"), shot("B", 110, "Oiled beach"), shot("C", 900, "Boom at work")];
  assert.deepEqual(responseEarly(video, captions).map((x) => x.v.id), ["A"]);
  assert.equal(strangerStock("oil tanker, ship, vessel, ocean, sea", "senior managers had flown out to the rig", 2010), "subject");
  assert.equal(strangerStock("oil tanker, ship, vessel, ocean, sea", "ships waited in the harbor", 2010), null);
});
