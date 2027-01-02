import assert from "node:assert/strict";
import { test } from "node:test";
import { capCardWords, breakCardRuns, holdPlainCards, spreadHolds, HOLD_RUN } from "./card-laws.mjs";
import { cardReadability, templateVariety } from "./film-laws.mjs";

const clip = (id, start) => ({ id, type: "clip", url: `u-${id}`, still: true, start, end: start + 4, move: { kind: "push" } });
const kin = (id, start, text) => ({ id, type: "card", shotType: "kinetic-type", kinetic: true, text, start, end: start + 3 });

test("W3: a card of eight words is cut to seven, and the law no longer finds it", () => {
  const video = [kin("A", 0, "The dam gave way at eleven fifty five that morning")];
  assert.equal(cardReadability(video).long.length, 1);
  const r = capCardWords(video);
  assert.equal(r.shortened.length, 1);
  assert.equal(cardReadability(video).long.length, 0, JSON.stringify(video[0]));
  assert.ok(video[0].said.startsWith("The dam"), "the full sentence stays in said");
});

test("W3: moment data text is capped too, a short card is left alone", () => {
  const video = [{ id: "M", type: "card", start: 0, end: 3, moment: { template: "quote", data: { quote: "one two three four five six seven eight nine ten" } } }, kin("B", 3, "Short card here")];
  capCardWords(video);
  assert.equal(cardReadability(video).long.length, 0);
  assert.equal(video[1].text, "Short card here");
});

test("W3: three kinetic cards in a row become two cards and a held picture; numbers and maps are never touched", () => {
  const video = [clip("P1", 0), kin("K1", 4, "first card words"), kin("K2", 7, "second card words"), kin("K3", 10, "third card words"), clip("P2", 13)];
  assert.ok(templateVariety(video).back.length >= 1 && templateVariety(video).darkRun.length >= 1);
  const r = breakCardRuns(video);
  assert.ok(r.held.length >= 1);
  const v = templateVariety(video);
  assert.equal(v.darkRun.length, 0);
  assert.equal(v.back.length, 0, JSON.stringify(v.back));
  const keep = [clip("P1", 0), { id: "N1", type: "card", counter: { to: 5 }, start: 4, end: 7 }, { id: "N2", type: "card", counter: { to: 6 }, start: 7, end: 10 }, { id: "N3", type: "card", counter: { to: 7 }, start: 10, end: 13 }, clip("P2", 13)];
  assert.equal(breakCardRuns(keep).held.length, 0, "a number is information, not filler");
});

test("W3 r2: kinetic words laid over photographs (type clip, still, url) are pictures, not a run of dark cards", () => {
  const over = (id, start) => ({ id, type: "clip", url: `u-${id}`, still: true, kinetic: true, text: "a caption", start, end: start + 4 });
  const video = [over("K1", 0), over("K2", 4), over("K3", 8), over("K4", 12)];
  const v = templateVariety(video);
  assert.equal(v.back.length, 0);
  assert.equal(v.darkRun.length, 0);
});

test("W3 r2: a sentence alone on black holds the picture beside it; titles, quotes, numbers stay", () => {
  const dia = (id, start, text, extra = {}) => ({ id, type: "card", shotType: "diagram", text, start, end: start + 4, ...extra });
  const video = [clip("P1", 0), dia("D1", 4, "Spring snowmelt for irrigation in dry summers."), { id: "T", type: "card", shotType: "title", text: "Teton Dam", start: 8, end: 11 },
    dia("D2", 11, "Grouting used far more cement than 3 times"), dia("D3", 15, "drawn", { graphic: { template: "mechanism" } }), clip("P2", 19)];
  const r = holdPlainCards(video);
  assert.deepEqual(r.held.map((h) => h.id), ["D1"]);
  assert.equal(video[1].type, "clip");
  assert.equal(video[1].held, true);
  assert.equal(video[2].type, "card", "a title stays");
  assert.equal(video[3].type, "card", "a card with a number stays");
  assert.equal(video[4].type, "card", "a drawn mechanism stays");
});

const still = (id, start, seconds, url, more = {}) => ({ id, type: "clip", still: true, url: `https://x.org/${url}.jpg`, sourceTitle: `${url} picture`, start, end: start + seconds, frames: seconds * 30, ...more });
const runsOf = (video) => video.reduce((out, v) => { const l = out.at(-1); if (l && l.url === v.url) { l.seconds += v.end - v.start; l.count += 1; } else out.push({ url: v.url, seconds: v.end - v.start, count: 1 }); return out; }, []);

test("one picture does not carry a run of held beats: past 9 s the next takes another, on its own record", () => {
  const video = [still("a", 0, 4, "dam"), ...Array.from({ length: 6 }, (_, i) => still(`h${i}`, 4 + i * 4, 4, "dam", { held: true, relevance: 0.3 }))];
  const pool = ["valley", "crack", "tunnel"].map((n) => ({ url: `https://x.org/${n}.jpg`, still: true, photo: true, title: n, caption: "", sourcePageUrl: `https://x.org/page/${n}`, licence: "Public domain", creator: "A. Person" }));
  const r = spreadHolds(video, { pool, captions: [{ words: [{ text: "crack", start: 8.5 }] }] });
  assert.equal(r.stuck.length, 0);
  assert.ok(runsOf(video).every((x) => x.seconds <= HOLD_RUN), JSON.stringify(runsOf(video)));
  const first = video.find((v) => v.url !== video[0].url);
  assert.match(first.url, /crack/, "the picture that shares a word with the line comes first");
  assert.equal(first.sourcePageUrl, "https://x.org/page/crack");
  assert.equal(first.relevance, undefined, "the old picture's measure does not stay on the new one");
});

test("a held run keeps its picture when no other is free, and the bank's papers, drawings and refused files are never taken", () => {
  const make = () => [still("a", 0, 4, "dam"), ...Array.from({ length: 4 }, (_, i) => still(`h${i}`, 4 + i * 4, 4, "dam", { held: true }))];
  const bad = [{ url: "https://x.org/p.jpg", document: true, photo: true }, { url: "https://x.org/ai.jpg", photo: true, aiGenerated: true }, { url: "https://x.org/no.jpg", photo: true }];
  const video = make();
  const r = spreadHolds(video, { pool: bad, bad: new Set(["https://x.org/no.jpg"]) });
  assert.equal(r.spread.length, 0);
  assert.equal(r.stuck.length, 3);
  assert.deepEqual(video, make());
});

test("no picture is given more showings than the repeat rule allows, nor back within a minute; film that plays on and real picks are left", () => {
  const video = Array.from({ length: 60 }, (_, i) => still(`h${i}`, i * 5, 5, i ? "dam" : "dam", i ? { held: true } : {}));
  spreadHolds(video, { pool: ["b", "c"].map((n) => ({ url: `https://x.org/${n}.jpg`, photo: true, title: n })) });
  for (const n of ["b", "c"]) assert.ok(runsOf(video).filter((x) => x.url.endsWith(`/${n}.jpg`)).length <= 3);
  for (const [i, v] of video.entries()) if (video[i - 1]?.url !== v.url && !v.url.endsWith("dam.jpg")) assert.ok(!video.slice(0, i).some((x) => x.url === v.url && v.start - x.end < 60), v.id);
  const film = [0, 1, 2, 3].map((i) => ({ id: `f${i}`, type: "clip", url: "https://x.org/a.mp4", start: i * 5, end: i * 5 + 5, sourceIn: i * 5, held: i > 0 }));
  assert.equal(spreadHolds(film, { pool: [{ url: "https://x.org/b.jpg", photo: true }] }).spread.length, 0);
  const picked = [0, 1, 2].map((i) => still(`p${i}`, i * 5, 5, "dam"));
  assert.equal(spreadHolds(picked, { pool: [{ url: "https://x.org/b.jpg", photo: true }] }).spread.length, 0);
});

test("a viewer's comment on screen is never held under the lines after it", async () => {
  const { holdPictureOverCards } = await import("../engine/src/split-shots.mjs");
  const quote = still("q", 4, 5, "x", { url: "run/own/comment-SC0110-1.png", licence: "Quoted for commentary: a viewer's YouTube comment" });
  const make = () => [still("a", 0, 4, "dam"), { ...quote }, { ...kin("k", 9, "The towns were dark"), shotType: "kinetic-type" }];
  const one = make(); holdPlainCards(one);
  assert.equal(one[2].url, one[0].url);
  const two = make(); holdPictureOverCards(two);
  assert.equal(two[2].type, "card");
});

test("a card of words cut too short to read takes the time from the picture beside it, the film keeps its length", async () => {
  const { readingTime } = await import("./card-laws.mjs");
  const shot = (id, type, start, end, more = {}) => ({ id, type, start, end, frames: Math.round((end - start) * 30), ...more });
  const film = [shot("a", "clip", 0, 4, { still: true }), shot("t", "card", 4, 5, { shotType: "title", text: "Johnstown Flood 1889" }), shot("b", "clip", 5, 9, { sourceIn: 10 }),
    shot("c", "clip", 9, 12, { still: true }), shot("n", "card", 12, 13, { shotType: "kinetic-type", text: "2 minutes" }), shot("m", "card", 13, 17, { shotType: "kinetic-type", text: "75 feet" }), shot("d", "clip", 17, 20, { still: true })];
  assert.deepEqual(readingTime(film, 30), ["t", "n"]);
  assert.ok(film[1].end - film[1].start >= 1.55 && film[4].end - film[4].start >= 1.3);
  assert.equal(film.reduce((n, v) => n + v.frames, 0), 600);
  for (let i = 1; i < film.length; i += 1) assert.ok(Math.abs(film[i].start - film[i - 1].end) < 1e-9);
  assert.ok(film[2].sourceIn > 10.5, "a moving clip goes on from where it would have been");
  assert.deepEqual(readingTime(film, 30), []);
  assert.deepEqual(readingTime([shot("x", "clip", 0, 2, { still: true }), shot("y", "card", 2, 3, { shotType: "title", text: "One two three" })], 30), [], "a picture is never cut to a flash");
});

test("of two number cards back to back the shorter gives its place to the picture beside it, a lone one stays", () => {
  const pic = (/** @type {string} */ id, /** @type {number} */ start) => ({ id, type: "clip", url: `https://x/${id}.jpg`, still: true, start, end: start + 4, frames: 120, shotType: "archival-photo" });
  const num = (/** @type {string} */ id, /** @type {number} */ start, /** @type {number} */ s, /** @type {string} */ text) => ({ id, type: "card", counter: true, url: null, start, end: start + s, frames: s * 30, shotType: "kinetic-type", text });
  const video = [pic("a", 0), num("two", 4, 1, "2 minutes"), num("feet", 5, 4, "75 feet"), pic("b", 9)];
  const r = breakCardRuns(/** @type {any} */ (video));
  assert.deepEqual(r.held.map((h) => [h.id, h.from]), [["two", "a"]]);
  assert.equal(/** @type {any} */ (video[1]).url, "https://x/a.jpg");
  assert.equal(video[2].text, "75 feet");
  assert.equal(breakCardRuns(/** @type {any} */ ([pic("a", 0), num("two", 4, 1, "2 minutes"), pic("b", 5)])).held.length, 0);
});

test("a card no neighbour can give time to becomes its neighbour's picture; a card with time to spare gives it", async () => {
  const { readingTime } = await import("./card-laws.mjs");
  const shot = (id, type, frames, more = {}) => ({ id, type, frames, ...more });
  const lay = (/** @type {any[]} */ film) => { let at = 0; for (const v of film) { v.start = at / 30; at += v.frames; v.end = at / 30; } return film; };
  const words = { shotType: "kinetic-type", text: "The idea is simple. You reduce the" };
  const film = lay([shot("a", "clip", 46, { url: "a.mp4" }), shot("t", "card", 46, words), shot("b", "clip", 46, { url: "b.mp4" })]);
  /** @type {any[]} */
  const stood = [];
  assert.deepEqual(readingTime(film, 30, { stand: (v, donor) => { stood.push([v.id, donor.id]); v.type = "clip"; return true; } }), ["t"]);
  assert.deepEqual(stood, [["t", "a"]]);
  const cards = lay([shot("long", "card", 240, { shotType: "quote", text: "I saw it" }), shot("short", "card", 59, words)]);
  assert.deepEqual(readingTime(cards, 30), ["short"]);
  assert.ok(cards[1].frames >= 78 && cards[0].frames + cards[1].frames === 299);
});
