import assert from "node:assert/strict";
import test from "node:test";
import { THIN, likely, partOf, stockFit, thinFaults, thinStory } from "./thin-story.mjs";
import { applyLooks, swap } from "./last-look.mjs";
import { bankFillList, livePicks } from "../engine/src/topic-banks.mjs";

const say = (...lines) => lines.map(([start, end, text]) => ({ start, end, text }));
const stock = (id, start, end, tags, o = {}) => ({ id, type: "clip", url: `https://cdn.pixabay.com/${id}.mp4`, sourcePageUrl: `https://pixabay.com/videos/${id}`, sourceTitle: tags, start, end, ...o });
const photo = (id, start, end, url, o = {}) => ({ id, type: "clip", still: true, url, sourcePageUrl: `https://commons.wikimedia.org/wiki/${url}`, sourceTitle: `Event view ${url}`, start, end, ...o });
const entry = (url, title, o = {}) => ({ url, still: true, title, caption: "", sourcePageUrl: `https://a.gov/${url}`, creator: "NIST", licence: "Public domain", origin: "nist", width: 4000, height: 2400, ...o });
const KNIFE = "knife, chef knife, patterned steel, blade, sharp";

test("a knife under losing its grip is a stranger, building work is of the trade, a parking garage is named", () => {
  assert.equal(stockFit({ sourceTitle: KNIFE }, "The steel inside is losing its grip."), "stranger");
  assert.equal(stockFit({ sourceTitle: "construction, construction site, crane" }, "The steel inside is losing its grip."), "trade");
  assert.equal(stockFit({ sourceTitle: "parking garage, spiral ramp, car" }, "The ceiling of the parking garage, where people parked."), "named");
});

test("the third showing inside five minutes is a fault; a hold over two shots is one showing, another part is another picture", () => {
  const video = [photo("a", 0, 4, "p.jpg"), photo("a2", 4, 8, "p.jpg"), photo("b", 8, 12, "q.jpg"), photo("c", 20, 24, "p.jpg"), photo("d", 30, 34, "q.jpg"), photo("e", 40, 44, "p.jpg", { crop: { x: 0, y: 0, w: 0.6, h: 0.6 } }), photo("f", 50, 54, "q.jpg"), photo("g", 60, 64, "p.jpg")];
  assert.deepEqual(thinFaults(video, []).map((f) => [f.v.id, f.why]), [["f", "again"], ["g", "again"], ["c", "second"], ["d", "second"]]);
  assert.equal(thinFaults([photo("a", 0, 4, "p.jpg"), photo("b", 100, 104, "p.jpg"), photo("c", THIN.window + 101, THIN.window + 105, "p.jpg")].flatMap((v) => [v, stock(`s${v.id}`, v.end, v.end + 1, "x", { type: "card" })]), []).filter((f) => f.why === "again").length, 0);
});

test("the owner's picture and a shot with its own drawing are never touched", () => {
  assert.equal(thinFaults([stock("a", 0, 4, KNIFE, { owner: true }), stock("b", 4, 8, KNIFE, { graphic: {} })], say([0, 8, "The steel rusts."])).length, 0);
});

test("the likeliest bank pictures come first, ranked looks added to shared words", () => {
  const bank = [entry("1", "A beach"), entry("2", "Steel bar in concrete"), entry("3", "A street")];
  const shot = { v: { start: 0, end: 4 }, line: "The steel rusts inside the concrete." };
  assert.equal(likely(bank, shot)[0].url, "2");
  assert.equal(likely(bank, shot, [{ start: 0, end: 4, options: [{ url: "3", score: 3 }] }])[0].url, "3");
});

const line = say([0, 4, "The steel inside is losing its grip."]);
const act = (video, bank, o = {}) => { const t = { video, captions: line }; return thinStory(t, { bank, swap, sure: async (_l, title) => (/bar/.test(title) ? 0.9 : 0.1), gray: async () => null, ...o }).then((r) => ({ ...r, video: t.video })); };

test("a stranger gives way to the true picture the judge is sure of, as a still with its own credit, and the saved swap does it again", async () => {
  const r = await act([stock("a", 0, 4, KNIFE)], [entry("dog", "A dog"), entry("bar", "Steel bar, close")]);
  assert.equal(r.video[0].url, "bar");
  assert.equal(r.video[0].still, true);
  assert.equal(r.video[0].credit, "NIST");
  assert.equal(r.stats.fresh, 1);
  const again = { video: [stock("a", 0, 4, KNIFE)] };
  assert.equal(applyLooks(again, r).swapped, 1);
  assert.equal(again.video[0].url, "bar");
});

test("the judge is not sure of any: building work stays, a stranger takes the event's own photograph, a drawing comes before both", async () => {
  const bank = [entry("dog", "A dog")], instead = () => ({ url: "event", sourceTitle: "Event", still: true });
  assert.equal((await act([stock("a", 0, 4, "construction, crane")], bank, { instead })).stats.left, 1);
  assert.equal((await act([stock("a", 0, 4, KNIFE)], bank, { instead })).video[0].url, "event");
  const drew = await act([stock("a", 0, 4, KNIFE)], bank, { instead, draw: (ids) => ids });
  assert.deepEqual([drew.stats.drawn, drew.stats.event], [1, 0]);
});

test("no picture of the rescue under a line from before it, unless a laboratory took it", async () => {
  const rescue = (origin) => [entry("bar", "Rescue dogs on the rubble, bar", { origin })];
  assert.equal((await act([stock("a", 0, 4, KNIFE)], rescue("wikimedia"))).stats.fresh, 0);
  assert.equal((await act([stock("a", 0, 4, KNIFE)], rescue("nist"))).stats.fresh, 1);
});

test("with every true picture shown, another part of one is cut; a small photograph and a report page are not", async () => {
  const gray = async () => ({ gray: Uint8Array.from({ length: 96 * 54 }, (_, i) => (i % 2) * 90), w: 96, h: 54 });
  const make = (o) => act([stock("a", 0, 4, KNIFE), photo("b", 60, 64, "bar")], [entry("bar", "Steel bar", o)], { gray });
  const r = await make({});
  assert.equal(r.stats.part, 1);
  assert.equal(r.video[0].crop.w, THIN.part);
  assert.equal(r.video[0].cropOf, "bar");
  assert.equal((await make({ width: 1200 })).stats.part, 0);
  assert.equal((await make({ sourcePageUrl: "https://archive.org/details/rep/page/n12" })).stats.part, 0);
});

test("two shots side by side on one framing: the second goes closer", async () => {
  const gray = async () => ({ gray: Uint8Array.from({ length: 96 * 54 }, (_, i) => (i % 2) * 90), w: 96, h: 54 });
  const r = await act([photo("a", 0, 2, "bar"), photo("b", 2, 4, "bar")], [entry("bar", "Steel bar")], { gray });
  assert.equal(r.video[0].crop, undefined);
  assert.ok(r.video[1].crop);
});

test("a part is the busiest window, never one shown before, and none of an empty sky", () => {
  const w = 96, h = 54, busy = Uint8Array.from({ length: w * h }, (_, i) => (i % w > 50 && i / w > 26 ? (i % 2) * 120 : 128));
  const first = partOf(busy, w, h);
  assert.ok(first && first.x > 0.3 && first.y > 0.2);
  assert.notDeepEqual(partOf(busy, w, h, [first]), first);
  assert.equal(partOf(new Uint8Array(w * h).fill(200), w, h), null);
});

test("a pick the built bank does not hold yet is in the film from the archive's own address, and only once", () => {
  const live = bankFillList([], "champlain-towers");
  assert.ok(live.length >= 20 && live.every((e) => e.url.startsWith("https://www.nist.gov/") && e.photo && /public domain/i.test(e.licence)));
  const held = { id: livePicks("champlain-towers")[0].id, topic: "champlain-towers", kind: "photo", title: "x", licence: "PUBLIC-DOMAIN", file: "files/x.jpg", sourceUrl: "https://www.nist.gov/other" };
  assert.equal(bankFillList([held], "champlain-towers").length, live.length);
  assert.equal(livePicks("st-francis-dam").length, 0);
});

test("a refused picture takes a page the judge half believes in; a second showing stays unless the judge is sure", async () => {
  const half = { sure: async () => 0.3 }, bank = [entry("plan", "Plan of the joint")];
  assert.equal((await act([photo("a", 0, 4, "p.jpg", { eyes: { fits: false } })], bank, half)).video[0].url, "plan");
  const twice = () => [photo("a", 0, 4, "p.jpg"), stock("s", 4, 5, "x", { type: "card" }), photo("b", 5, 9, "p.jpg")];
  const kept = await act(twice(), bank, half);
  assert.deepEqual([kept.video[2].url, kept.stats.second, kept.stats.left], ["p.jpg", 1, 0]);
  assert.equal((await act(twice(), bank, { sure: async () => 0.9 })).video[2].url, "plan");
});

test("with both judges the picture that belongs is found by looking, and none is put on when none belongs", async () => {
  const bank = [entry("named", "Plan of the joint"), entry("fits", "Side view")];
  const shots = () => [photo("a", 0, 4, "p.jpg", { eyes: { fits: false } })];
  const sure = async (_l, title) => (title === "Plan of the joint" ? 0.9 : 0.3);
  const look = async (_l, c) => ({ ok: c.url === "fits", sum: c.url === "fits" ? -1 : -5 });
  assert.equal((await act(shots(), bank, { sure, look })).video[0].url, "fits");
  assert.equal((await act(shots(), bank, { sure, look: async () => ({ ok: false, sum: -6 }) })).stats.fresh, 0);
  // Judges that do not answer leave the title's word.
  assert.equal((await act(shots(), bank, { sure, look: async () => null })).video[0].url, "named");
});
