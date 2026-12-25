import test from "node:test";
import assert from "node:assert/strict";
import { bankOptions, centredScores, keepToNamedLines, namesPlace, picturePlainCards, seatBankOnLines, BANK_LINE_FLOOR } from "../src/bank-lines.mjs";
import { repairEmptyShots } from "../src/blank-shots.mjs";

test("a picture near to every line does not win every line", () => {
  // Picture 2 is near to both lines, but only pictures 0 and 1 tell them apart.
  const s = centredScores([[1, 0, 1], [0, 1, 1]], [[1, 0, 0], [0, 1, 0], [0, 0, 5], null]);
  assert.ok(s[0][0] > s[0][2] && s[1][1] > s[1][2]);
  assert.equal(s[0][3], -Infinity);
});

test("options: what it shows and what its archive says count half each; one that could not be opened is no option", () => {
  const lines = [[1, 0], [0, 1]], pics = [[1, 0], [0, 1]];
  const o = bankOptions({ line: lines, shown: [...pics, null], told: [...pics, [1, 0]] });
  assert.deepEqual(o.map((x) => x.map((y) => y.picture)), [[0], [1]]);
  assert.ok(o[0][0].score >= BANK_LINE_FLOOR);
});

const bank = [{ url: "town.jpg", title: "Town" }, { url: "crane.jpg", title: "Crane" }, { url: "page.jpg", title: "Figure", document: true }, { url: "least.jpg", title: "Other" }];
const film = () => [
  { id: "a", type: "clip", url: "real.jpg", start: 0, end: 4 },
  { id: "b", type: "card", start: 4, end: 8 },
  { id: "c", type: "card", shotType: "kinetic-type", text: "the cranes rolled", start: 8, end: 12 },
  { id: "d", type: "card", shotType: "stat", counter: { to: 9 }, text: "9", start: 12, end: 16 },
  { id: "e", type: "clip", url: "dead.jpg", start: 700, end: 704 },
];
const line = (/** @type {number} */ start, /** @type {number} */ end, /** @type {[string, number][]} */ ...o) => ({ start, end, options: o.map(([url, score]) => ({ url, score })) });

test("the best pair sits first; a real picture and a designed card are never taken; no picture twice inside the window", () => {
  const v = film();
  const got = seatBankOnLines(v, [line(0, 4, ["town.jpg", 9]), line(4, 8, ["town.jpg", 1], ["least.jpg", 0.9]), line(8, 12, ["town.jpg", 2]), line(12, 16, ["crane.jpg", 9]), line(700, 704, ["dead.jpg", 5], ["town.jpg", 1])], bank, { empty: ["b", "e"], bad: new Set(["dead.jpg"]) });
  assert.deepEqual(got.map((x) => `${x.id}:${x.url}`).sort(), ["b:least.jpg", "c:town.jpg", "e:town.jpg"]);
  assert.equal(v[0].url, "real.jpg");
  assert.equal(v[3].type, "card");
  assert.equal(v[2].text, undefined);
  assert.ok(v[2].still && v[2].move);
});

test("refused, off the lock, or a small document already shown: not seated", () => {
  const all = () => [line(4, 8, ["page.jpg", 3]), line(700, 704, ["page.jpg", 2], ["crane.jpg", 1])];
  assert.deepEqual(seatBankOnLines(film(), all(), bank, { empty: ["b", "e"] }), [{ id: "b", url: "page.jpg" }, { id: "e", url: "crane.jpg" }]);
  assert.deepEqual(seatBankOnLines(film(), all(), bank, { empty: ["b", "e"], refuse: (u) => u === "page.jpg", accept: (e) => e.title !== "Crane" }), []);
});

test("the repair keeps what was seated and fills only the rest", () => {
  const v = film();
  seatBankOnLines(v, [line(4, 8, ["crane.jpg", 2])], bank, { empty: ["b", "e"], bad: new Set(["dead.jpg"]) });
  repairEmptyShots(v, { bad: new Set(["dead.jpg"]), noReturns: true, yieldPlain: true, extra: bank, accept: () => true, captions: [] });
  assert.equal(v[1].url, "crane.jpg");
  assert.equal(v[4].type, "clip");
  assert.notEqual(v[4].url, "dead.jpg");
});

test("another structure's picture goes only to a line that names it", () => {
  const bank = [{ url: "bc.jpg", title: "Bonnet Carre bays opened", elsewhere: "Bonnet Carre Spillway" }, { url: "own.jpg", title: "Old River gates in the flood" }, { url: "own2.jpg", title: "low sill structure" }];
  assert.equal(namesPlace("Bonnet Carre Spillway", "At Bonnet Carré they pulled the needles"), true);
  assert.equal(namesPlace("Bonnet Carre Spillway", "a spillway carries the flood"), false);
  const v = [{ id: "a", type: "card", start: 0, end: 4 }, { id: "b", type: "card", start: 700, end: 704 }];
  const lines = [{ start: 0, end: 4, line: "The flood hit the gates.", options: [{ url: "bc.jpg", score: 9 }, { url: "own.jpg", score: 1 }] }, { start: 700, end: 704, line: "Bonnet Carre was opened.", options: [{ url: "bc.jpg", score: 3 }] }];
  seatBankOnLines(v, lines, bank);
  assert.deepEqual(v.map((x) => x.url), ["own.jpg", "bc.jpg"]);
  // Held over onto the next line: it goes back to the film's own, and the line that names the place keeps it.
  const film = [{ id: "c", type: "clip", url: "bc.jpg", still: true, start: 0, end: 4, said: "Bonnet Carre was opened." }, { id: "d", type: "clip", url: "bc.jpg", still: true, start: 4, end: 8, said: "The flood hit the gates." }];
  const r = keepToNamedLines(film, bank);
  assert.equal(r.wrong, 1);
  assert.deepEqual(film.map((x) => x.url), ["bc.jpg", "own.jpg"]);
  // With nothing of the film's own anywhere, the shot keeps its picture: never empty.
  const alone = [{ id: "e", type: "clip", url: "bc.jpg", still: true, start: 0, end: 4, said: "the flood" }];
  assert.equal(keepToNamedLines(alone, [bank[0]]).changed.length, 0);
  assert.equal(alone[0].url, "bc.jpg");
});

test("with another structure's pictures held back, a card of plain words takes a picture again", () => {
  const bank = [{ url: "bc.jpg", elsewhere: "Bonnet Carre Spillway" }, { url: "own.jpg" }, { url: "own2.jpg" }];
  const card = (id, start, said) => ({ id, type: "card", shotType: "kinetic-type", text: said, start, end: start + 4 });
  const v = [card("a", 0, "Bonnet Carre was opened."), card("b", 400, "The water rose.")];
  assert.equal(picturePlainCards(v, bank).length, 2);
  assert.equal(v[0].url, "bc.jpg");
  assert.equal(v[1].url.startsWith("own"), true);
  // A film with nothing held back is left as it was.
  assert.equal(picturePlainCards([card("c", 0, "x")], [{ url: "own.jpg" }]).length, 0);
});
