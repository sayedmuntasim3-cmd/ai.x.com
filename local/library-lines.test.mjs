import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import test from "node:test";
import { applyStrategy, seatForLines } from "../engine/src/photo-poor.mjs";
import { INDEX_DIM, videoUrl } from "../engine/src/owner-index.mjs";
import { isVideoUrl } from "../engine/src/split-shots.mjs";
import { SEEN_QUESTION, THINGS, filmThings, isLossLine, settingYear, modernInOldFilm, seenFits, settingQuestions, thingFits, thingOf } from "../engine/src/owner-choice.mjs";
import { SHOWS_SURE, WRONG_UNDER, namedKind, datedRecord, libraryNearFilm, pickForLines, titleNamesTopic, verifyFloor, verifyPick, verifyQuestions, withoutRecords, shortTitle } from "./library-lines.mjs";

const axis = (/** @type {number} */ k) => Float32Array.from({ length: INDEX_DIM }, (_, i) => (i === k ? 1 : 0));
const dam = THINGS.findIndex((t) => t.name === "a dam");
const file = (/** @type {string} */ id, /** @type {number} */ k, /** @type {any} */ o = {}) => ({ id, folder: "F", video: false, ai: true, width: 448, height: 299, phash: id.repeat(8), vector: axis(k), thing: dam, ...o });
const line = (/** @type {string} */ id, /** @type {number} */ k, /** @type {number} */ at, text = "Water runs down the face of a dam.") => ({ id, start: at, end: at + 4, line: text, vector: axis(k) });
const yes = (/** @type {string} */ sees) => `Yes, ${sees}`, no = "No, a hotel";

test("each empty line gets the nearest library file our eyes accept, a clip with its own address, and no file twice", async () => {
  const rows = [file("a", 1), file("b", 1), file("c", 2), file("d", 3, { video: true }), file("e", 3, { ai: false, name: "real.jpg" })];
  /** @type {string[]} */ const asked = [];
  const look = async (/** @type {string} */ q, /** @type {string} */ url) => { if (q === SEEN_QUESTION) return "A concrete dam and a river."; if (/^(Are there mountains|Does this picture show pollution)/.test(q)) return "No, a dam"; asked.push(url); return url.includes("id=a&") ? no : yes("a wet dam"); };
  const { list, stats } = await pickForLines([line("S1", 1, 0), line("S2", 1, 10, "A dam again."), line("S3", 2, 20, "A dam stands."), line("S4", 3, 30, "Behind a dam."), line("S6", 1, 35), line("S5", 2, 40, "Eleven people died at a dam.")], rows, { look, max: 10 });
  assert.deepEqual(list.map((p) => [p.for.id, /id=(\w)/.exec(p.url)?.[1], p.still]), [["S1", "b", true], ["S3", "c", true], ["S4", "d", false]], "S2 finds only the refused one left; the unlicensed file is never offered; S5 states a loss");
  assert.ok(isVideoUrl(list[2].url), "the renderer must know the clip is a clip");
  assert.ok(list.every((p) => p.aiGenerated === true && p.origin === "owner-library"));
  assert.deepEqual([stats.none, stats.loss, stats.clips], [2, 1, 1], "S6 is the same sentence as S1: one picture a sentence");
  const late = await pickForLines([line("S1", 1, 0)], rows, { look, max: 10, over: () => true });
  assert.deepEqual([late.list.length, late.stats.notReached], [0, 1]);
});

test("a picture stands only under a line that names what it shows: the two false pictures of 23 Dec cannot return", () => {
  const thing = (/** @type {string} */ name) => THINGS.findIndex((t) => t.name === name);
  assert.equal(thingFits(thing("a bridge"), "The earth dam began to leak on its right side.", "Teton Dam failure"), false);
  assert.equal(thingFits(thing("a bridge"), "600,000 people were driven from their homes.", "Old River"), false);
  assert.ok(isLossLine("600,000 people were driven from their homes."));
  assert.equal(thingFits(thing("a collapsed building"), "The hotel opened its doors.", "Hyatt walkway"), false, "no destruction before the line speaks of it");
  assert.equal(thingFits(thing("a dam"), "Water pressed on the dam all night.", "Teton Dam"), true);
  assert.equal(thingFits(thing("an oil drilling rig at sea"), "It burned for two days.", "Deepwater Horizon oil rig"), true);
  assert.equal(thingFits(-1, "Water pressed on the dam.", "Teton Dam"), false, "no clear subject, no picture");
  const things = [axis(1), axis(2), axis(3)];
  assert.deepEqual([thingOf(axis(2), things), thingOf(axis(7), things)], [1, 0 - 1]);
});

test("on a word card, the picture checked for its line comes before a photo picked by least use, and stands nowhere else", () => {
  const card = (/** @type {string} */ id, /** @type {number} */ at) => ({ id, type: "card", start: at, end: at + 4, text: "the water" });
  const photos = [{ url: "p1" }, { url: "p2" }], ai = [{ url: "lib", title: "a wet dam", for: { id: "S2", start: 10, end: 14 } }];
  const r = applyStrategy([card("S1", 0), card("S2", 10)], { photos, ai, aiShareMax: 0.5 });
  assert.deepEqual(r.video.map((v) => [v.url, v.ai === true, v.chip]), [["p1", false, undefined], ["lib", true, "Illustration"]]);
  const without = applyStrategy([card("S1", 0)], { ai, aiShareMax: 1 });
  assert.deepEqual(without.changes, [], "a picture made for another line never fills this one");
  const loss = applyStrategy([card("S2", 10)], { ai, aiShareMax: 1, narrationAt: () => "Eleven people died." });
  assert.deepEqual(loss.changes, []);
});

test("only the part of the library near the film's own lines is searched", () => {
  const rows = [file("a", 1), file("b", 2), file("r", 9)];
  assert.deepEqual(libraryNearFilm(rows, [axis(1), axis(1), axis(2)], 0.6).map((x) => x.id), ["a", "b"]);
  assert.equal(libraryNearFilm(rows, []).length, 3);
  assert.deepEqual(withoutRecords(rows, [axis(9)], axis(1)).map((x) => x.id), ["a"], "nearer to a newspaper than to a scene, or no nearer to a scene: out");
});

test("what else the eyes see in the picture must belong under the line: the replay's bridge, skyscraper and spill", () => {
  const old = "Old River Control Structure 1973 flood";
  assert.equal(seenFits("A river with a stone pier and rocks.", "So why had the river not taken it already?", old), true, "a pier alone is not a bridge; a bridge pier is");
  assert.equal(seenFits("A river under a concrete bridge.", "So why had the river not taken it already?", old), false);
  assert.equal(seenFits("Skyscrapers in a city.", "A building as heavy as this one is not supposed to tremble.", old), false);
  assert.equal(seenFits("A pipeline with an oil spill.", "Pipelines that carry natural gas and oil toward the east.", old), false);
  assert.equal(seenFits("A mountain river with trees.", "The winter that led into 1973 was wet.", old), false);
  assert.equal(seenFits("A dam and a river.", "It began to rain.", old), false, "a dam is the film's own only if the topic or line names it");
  assert.equal(seenFits("A flooded field.", "The river rose out of its banks.", old), true);
  assert.equal(seenFits("A river. There are no bridges, buildings or signs of damage.", "It began to rain.", old), true, "what is denied is not there");
  assert.equal(seenFits("", "The river rose.", old), false);
  assert.equal(seenFits("A construction site with cranes.", "Engineers opened the spillway.", old), false);
  assert.deepEqual(settingQuestions(old, ["The river rose."], 0, "The flood broke the wall.").map((q) => q.pass), ["no"], "no mountains in a film that never speaks of them");
  const pipes = THINGS.findIndex((t) => t.name === "machinery and pipes close up");
  assert.deepEqual(settingQuestions("Deepwater Horizon", ["The rig shook.", "The rig burned.", "The rig sank."], pipes, "The rig burned.").map((q) => q.pass), ["no", "yes"], "a film at sea takes no pump on land");
  assert.equal(settingQuestions(old, ["The river rose."], 0, "Scientists lie awake.").length, 2, "a calm line asks about pollution and ruin too");
  const tall = THINGS.findIndex((t) => t.name === "a tall building");
  assert.equal(filmThings(old, ["A building as heavy as this one is not supposed to tremble.", "The river rose."]).has(tall), false);
  assert.equal(filmThings("Citicorp skyscraper", []).has(tall), true);
});

test("a library clip is seated as film that plays, not as a still", () => {
  const video = [{ id: "S1", type: "card", start: 0, end: 4, text: "the dam" }];
  const [seat] = seatForLines(video, [{ url: videoUrl("x"), for: { start: 0, end: 4 } }], { aiShareMax: 1 });
  assert.equal(seat.id, "S1");
  assert.deepEqual([video[0].still, video[0].motion, video[0].chip], [false, "none", "Illustration"]);
});

test("with ZUPONA_LIBRARY_PICTURES unset a GitHub film gets no library pick, so its plan is the one without the library", async () => {
  const run = await mkdtemp(join(tmpdir(), "library-off-"));
  const env = { ...process.env };
  delete env.ZUPONA_LIBRARY_PICTURES;
  const { stdout } = await promisify(execFile)(process.execPath, ["local/library-lines.mjs", "--run", run], { env });
  assert.match(stdout, /switched off/);
  assert.deepEqual(await readdir(run), []);
});

// The catalog (scripts/library-catalog.mjs, engine/src/owner-catalog.mjs)
import { withCatalog, catalogById, rankScore } from "../engine/src/owner-catalog.mjs";
import { gradeFile, hamming } from "../scripts/library-catalog.mjs";

test("catalog: a blurry picture, writing over a picture and a copy are never offered; an unknown file stays", () => {
  const cat = { items: [
    { id: "good", usable: true, grade: 7, caption: "A concrete dam holding back a reservoir." },
    { id: "copy", usable: false, grade: 7, duplicateOf: 1 },
    { id: "low", usable: true, grade: 3 },
    { id: "corner", usable: false, grade: 4, mark: true },
  ] };
  const rows = ["good", "copy", "low", "corner", "new"].map((id) => ({ id }));
  const { rows: kept, refused, known } = withCatalog(rows, catalogById(cat));
  assert.deepEqual(kept.map((r) => r.id), ["good", "new"]);
  assert.equal(refused, 3);
  assert.equal(known, 4);
  assert.equal(kept[0].caption, "A concrete dam holding back a reservoir.");
});

test("catalog: grade breaks a near tie, a clip still goes first", () => {
  const a = { sim: 0.30, row: { grade: 9 } }, b = { sim: 0.31, row: { grade: 4 } }, c = { sim: 0.30, video: true, row: { grade: 6 } };
  assert.ok(rankScore(a, 0.02) > rankScore(b, 0.02));
  assert.ok(rankScore(c, 0.02) > rankScore(a, 0.02));
});

test("catalog: grades from what was measured", () => {
  assert.equal(gradeFile({ caption: null, error: "x" }).usable, false);
  const sharp = gradeFile({ caption: "a dam", aesthetic: 7, sharp: 500, contrast: 50, bright: 120 });
  assert.ok(sharp.grade >= 7 && sharp.usable);
  const blur = gradeFile({ caption: "a dam", aesthetic: 5, sharp: 20, contrast: 50, bright: 120 });
  assert.equal(blur.usable, false);
  const text = gradeFile({ caption: "a dam", aesthetic: 6, sharp: 300, contrast: 50, bright: 120, text: { boxes: 3, area: 0.1, mark: false, words: "BREAKING NEWS" } });
  assert.equal(text.usable, false);
  const mark = gradeFile({ caption: "a dam", aesthetic: 6, sharp: 300, contrast: 50, bright: 120, text: { boxes: 1, area: 0.002, mark: true, words: "Wikimedia Commons" } });
  assert.equal(mark.usable, false);
  assert.equal(mark.mark, true);
  const sign = gradeFile({ caption: "a dam", aesthetic: 6, sharp: 300, contrast: 50, bright: 120, text: { boxes: 2, area: 0.01, mark: false, words: "GATE 3" } });
  assert.equal(sign.usable, true);
  assert.equal(hamming("ffff000000000000", "fff0000000000000"), 4);
});

// Ours over a weaker outside still (upgradeLines) and its seat (seatForLines `replaces`)
import { upgradeLines } from "./library-lines.mjs";

test("upgrade: ours replaces an outside still only after winning twice with the sides swapped; never footage, never a loss line", async () => {
  const v = new Float32Array(INDEX_DIM); v[0] = 1;
  const dam = THINGS.findIndex((t) => t.name === "a dam");
  const rows = [{ id: "ours1", ai: true, video: false, vector: v, thing: dam, caption: "A tall concrete dam with water flowing over its spillway.", grade: 8.5, phash: "0" }];
  const line = (id, text, pick) => ({ id, start: 0, end: 3, line: text, vector: v, pick });
  const still = { kind: "image", mediaUrl: "https://upload.example/dam.jpg", sourcePageUrl: "https://commons.example/dam" };
  const asked = [];
  const compare = async (l, a, b) => { asked.push([a.includes("drive.google") ? "ours" : "theirs", b.includes("drive.google") ? "ours" : "theirs"]); return a.includes("drive.google") ? "first" : "second"; };
  const won = await upgradeLines([line("a", "The dam held back the reservoir for years.", still)], rows, { compare, max: 5, topic: "St. Francis Dam failure" });
  assert.equal(won.list.length, 1);
  assert.deepEqual(asked, [["ours", "theirs"], ["theirs", "ours"]]);
  assert.equal(won.list[0].replaces, still.mediaUrl);
  assert.equal(won.list[0].aiGenerated, true);
  const lost = await upgradeLines([line("b", "The dam held back the reservoir for years.", still)], rows, { compare: async () => "first", max: 5, topic: "St. Francis Dam failure" });
  assert.equal(lost.list.length, 0, "the same side both times is position bias, not a win");
  const footage = await upgradeLines([line("c", "The dam held back the reservoir.", { kind: "video", mediaUrl: "https://x/y.mp4", durationSeconds: 8 })], rows, { compare, max: 5, topic: "St. Francis Dam failure" });
  assert.equal(footage.list.length, 0);
  const loss = await upgradeLines([line("d", "The dam burst and 431 people died.", still)], rows, { compare, max: 5, topic: "St. Francis Dam failure" });
  assert.equal(loss.list.length, 0);
});

test("upgrade: the seat takes the replaced outside picture's place, and only that one", () => {
  const video = [
    { id: "1", start: 0, end: 3, type: "clip", url: "https://upload.example/dam.jpg", sourceTitle: "dam" },
    ...Array.from({ length: 9 }, (_, i) => ({ id: String(i + 2), start: 3 + 3 * i, end: 6 + 3 * i, type: "clip", url: `https://upload.example/other${i}.jpg`, sourceTitle: "other" })),
  ];
  const seated = seatForLines(video, [{ url: "https://drive.google.com/thumbnail?id=ours1&sz=w1920", for: { start: 0, end: 3 }, replaces: "https://upload.example/dam.jpg", licence: "OWNER-LIBRARY" }]);
  assert.deepEqual(seated.map((s) => s.id), ["1"]);
  assert.equal(video[0].chip, "Illustration");
  assert.equal(video[1].url, "https://upload.example/other0.jpg");
});

test("upgrade: a line on the main subject, a named official, or a real photo titled with the film's subject keeps the real picture", async () => {
  const v = new Float32Array(INDEX_DIM); v[0] = 1;
  const dam = THINGS.findIndex((t) => t.name === "a dam");
  const rows = [{ id: "ours1", ai: true, video: false, vector: v, thing: dam, caption: "A tall dam holding back a reservoir.", grade: 8.5, phash: "0" }];
  const still = (title) => ({ kind: "image", mediaUrl: `https://upload.example/${title.length}.jpg`, title });
  const compare = async (l, a) => (a.includes("drive.google") ? "first" : "second");
  const run = (text, title) => upgradeLines([{ id: "x", start: 0, end: 3, line: text, vector: v, pick: still(title) }], rows, { compare, max: 5, topic: "Teton Dam failure in Idaho" });
  assert.equal((await run("It held the reservoir behind the dam.", "dam")).list.length, 0);
  assert.equal((await run("President Jimmy Carter ordered a review of every dam.", "dam")).list.length, 0);
  assert.equal((await run("The dam held the reservoir for years.", "Teton Dam Embankment Leak")).list.length, 0);
  assert.equal((await run("The dam held the reservoir for years.", "A reservoir in Utah")).list.length, 1);
});

test("setting: an earthen dam film refuses a concrete dam; a floating rig film refuses a platform on legs", () => {
  const dam = THINGS.findIndex((t) => t.name === "a dam"), rig = THINGS.findIndex((t) => t.name === "an oil drilling rig at sea");
  const earth = settingQuestions("Teton Dam failure", ["It was an earthen dam.", "The earthen embankment held.", "An earth dam leaks."], dam, "The dam failed and the water broke through.");
  assert.ok(earth.some((q) => /concrete/.test(q.ask) && q.pass === "no"));
  const gate = THINGS.findIndex((t) => /gate/.test(t.name));
  assert.ok(settingQuestions("Teton Dam failure", ["It was an earthen dam.", "The earthen embankment held.", "An earth dam leaks."], gate, "Water came through.").some((q) => /concrete/.test(q.ask)));
  const float = settingQuestions("Deepwater Horizon", ["It floated on pontoons.", "Thrusters held it.", "A semi-submersible rig."], rig, "The rig burned.");
  assert.ok(float.some((q) => /legs/.test(q.ask) && q.pass === "no"));
});

test("era: a film set before 1950 refuses modern machines and keeps its dated or named real photos", async () => {
  assert.equal(settingYear("Johnstown Flood 1889"), 1889);
  assert.equal(settingYear("Teton Dam failure", ["In 1976 it failed.", "By 1977 a report came."]), 1977);
  assert.equal(settingYear("Deepwater Horizon"), Infinity);
  assert.ok(modernInOldFilm("A diesel train with its headlights on in the fog.", "Johnstown Flood 1889"));
  assert.ok(!modernInOldFilm("A diesel train with its headlights on in the fog.", "Deepwater Horizon 2010"));
  assert.ok(!modernInOldFilm("Water pours over a stone dam.", "Johnstown Flood 1889"));
  assert.ok(settingQuestions("Johnstown Flood 1889", [], 0, "").some((q) => /modern vehicles/.test(q.ask) && q.pass === "no"));
  assert.ok(!settingQuestions("Deepwater Horizon 2010", [], 0, "").some((q) => /modern/.test(q.ask)));
  assert.ok(datedRecord("The broken South Fork Dam looking south, 1889", ""));
  assert.ok(datedRecord("Bedford Street after the flood, Johnstown, Pa.", "Johnstown Flood South Fork Dam failure in Pennsylvania"));
  assert.ok(!datedRecord("A reservoir in Utah", "Teton Dam failure in Idaho"));
  const v = new Float32Array(INDEX_DIM); v[0] = 1;
  const train = THINGS.findIndex((t) => t.name === "a train or railway");
  const rows = [{ id: "ours1", ai: true, video: false, vector: v, thing: train, caption: "A yellow diesel train in a misty forest.", grade: 8.5, phash: "0" }];
  const compare = async (l, a) => (a.includes("drive.google") ? "first" : "second");
  const run = (topic) => upgradeLines([{ id: "x", start: 0, end: 3, line: "Warnings had to travel along the railway line.", vector: v, pick: { kind: "image", mediaUrl: "https://upload.example/a.jpg", title: "A signal post" } }], rows, { compare, max: 5, topic });
  assert.equal((await run("Railway signal failures 1889")).list.length, 0);
  assert.equal((await run("Railway signal failures 2010")).list.length, 1);
});

test("category: a file that shows a collapse never goes under a calm line; another structure never under this one (owner-category)", async () => {
  const look = async (/** @type {string} */ q) => (q === SEEN_QUESTION ? "A concrete dam and a river." : /^(Are there mountains|Does this picture show pollution)/.test(q) ? "No, a dam" : "Yes, a dam");
  const broken = file("x", 1, { domain: "dam", state: "collapse", category: "dam/collapse" }), whole = file("y", 1, { domain: "dam", state: "standing", category: "dam/standing" });
  const calm = await pickForLines([line("S1", 1, 0, "Water runs down the face of a dam.")], [broken, whole], { look, max: 5, topic: "Teton Dam failure" });
  assert.deepEqual(calm.list.map((p) => /id=(\w)/.exec(p.url)?.[1]), ["y"], "the collapsed dam is not shown before the line speaks of harm");
  const tower = file("z", 1, { domain: "building", state: "standing", category: "building/standing" });
  const none = await pickForLines([line("S1", 1, 0, "Water runs down the face of a dam.")], [tower], { look, max: 5, topic: "Teton Dam failure" });
  assert.equal(none.list.length, 0, "a building file never stands under a dam line");
});

test("upgrade: a line about the film's own structure keeps a real picture titled with it, also by its short name or initials", () => {
  const t = "Francis Scott Key Bridge collapse in Baltimore 2024";
  assert.equal(titleNamesTopic("FSK-Collapse-102", t), true);
  assert.equal(titleNamesTopic("Precision Cutting at the Key Bridge - 53720936271", t), true);
  assert.equal(titleNamesTopic("Global Combat Support System-Marine Corps DVIDS74425", t), false);
  assert.equal(titleNamesTopic("Teton Dam embankment leak", "Teton Dam failure in Idaho"), true);
  assert.equal(titleNamesTopic("A dam in Utah", "Teton Dam failure in Idaho"), false);
});

test("a library shot's record is the first sentence of its description, not the whole of it", () => {
  assert.equal(shortTitle("A dam has broken. Men watch. A road runs by."), "A dam has broken.");
  assert.equal(shortTitle("The main structure is a pump."), "A pump.");
});

test("upgrade: a generic stock clip gives way to a library clip, never to a still; archive footage stays", async () => {
  const v = new Float32Array(INDEX_DIM); v[0] = 1;
  const dam = THINGS.findIndex((t) => t.name === "a dam");
  const row = { id: "reel1", ai: true, video: true, vector: v, thing: dam, caption: "A tall concrete dam with water flowing over its spillway.", grade: 8.5, phash: "0" };
  const compare = async (l, a) => (a.includes("drive.google") ? "first" : "second");
  const stock = { source: "pixabay", kind: "video", title: "salt, lake, drone", mediaUrl: "https://cdn.pixabay.com/video/1_large.mp4", previewUrl: "https://cdn.pixabay.com/video/1_tiny.jpg", sourcePageUrl: "https://pixabay.com/videos/id-1/", durationSeconds: 12 };
  const run = (rows, pick) => upgradeLines([{ id: "x", start: 0, end: 3, line: "The dam held back the reservoir.", vector: v, pick }], rows, { compare, max: 5, topic: "St. Francis Dam failure" });
  const won = await run([row], stock);
  assert.equal(won.list.length, 1);
  assert.equal(won.list[0].replaces, stock.mediaUrl);
  assert.equal(won.list[0].still, false);
  assert.equal((await run([{ ...row, video: false }], stock)).list.length, 0, "a still never takes a moving picture's place");
  assert.equal((await run([row], { ...stock, source: "wikimedia", mediaUrl: "https://upload.example/a.webm", sourcePageUrl: "https://commons.example/a" })).list.length, 0);
});

test("the picture judge has the last word on a library pick: a 2B yes it refuses gives way to the next file, or to none", async () => {
  const rows = [file("a", 1), file("b", 1)];
  const look = async (/** @type {string} */ q) => (q === SEEN_QUESTION ? "A concrete dam and a river." : /^(Are there mountains|Does this picture show pollution)/.test(q) ? "No, a dam" : yes("a wet dam"));
  /** @type {string[]} */ const judged = [];
  const verify = async (/** @type {string} */ _line, /** @type {string} */ url) => { judged.push(url); return url.includes("id=a&") ? { ok: false, shows: 0.4, wrong: 0.1 } : { ok: true, shows: 0.93, wrong: 0.04 }; };
  const one = await pickForLines([line("S1", 1, 0)], rows, { look, verify, max: 5, topic: "Teton Dam failure" });
  assert.deepEqual(one.list.map((p) => /id=(\w)/.exec(p.url)?.[1]), ["b"], "a, refused by the judge, gives way to b");
  assert.deepEqual(one.list[0].judged, { shows: 0.93, wrong: 0.04 }, "the judge's shares go with the pick, for the proof");
  assert.deepEqual([one.stats.judged, one.stats.judgeRefused], [2, 1]);
  const none = await pickForLines([line("S1", 1, 0)], rows, { look, verify: async () => ({ ok: false, shows: null, wrong: null }), max: 5, topic: "Teton Dam failure" });
  assert.deepEqual([none.list.length, none.stats.none], [0, 1], "nothing the judge accepts, no library picture");
});

test("the judge's two questions carry the film and the line; the floors ask a sure yes and a sure no", async () => {
  const q = verifyQuestions('The "dam" failed at 11:57.', "Teton Dam failure");
  assert.match(q.shows, /documentary about Teton Dam failure says: "The 'dam' failed at 11:57\."/);
  assert.match(q.wrong, /different time in history/);
  assert.ok(SHOWS_SURE >= 0.8 && WRONG_UNDER <= 0.2);
  /** @param {number} y */
  const answer = (y) => ({ ok: true, json: async () => ({ choices: [{ logprobs: { content: [{ top_logprobs: [{ token: "Yes", logprob: Math.log(y) }, { token: "No", logprob: Math.log(1 - y) }] }] } }] }) });
  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";
  /** @param {number[]} ys */
  const server = (ys) => { let i = 0; return /** @type {any} */ (async () => answer(ys[i++])); };
  const keep = await verifyPick("http://x", "The dam failed.", png, "Teton Dam", server([0.9, 0.05]));
  assert.deepEqual([keep.ok, Math.round(Number(keep.shows) * 100), Math.round(Number(keep.wrong) * 100)], [true, 90, 5]);
  assert.equal((await verifyPick("http://x", "The dam failed.", png, "Teton Dam", server([0.9, 0.4]))).ok, false, "a likely contradiction refuses");
  const weak = await verifyPick("http://x", "The dam failed.", png, "Teton Dam", server([0.6, 0.01]));
  assert.deepEqual([weak.ok, weak.wrong], [false, null], "a weak yes is refused without the second question");
  process.env.ZUPONA_LIBRARY_VERIFY = "measure";
  try {
    assert.deepEqual(verifyFloor(), { shows: 0, wrong: 1, kind: 0 });
    const m = await verifyPick("http://x", "The dam failed.", png, "Teton Dam", server([0.3, 0.7]));
    assert.deepEqual([m.ok, m.wrong !== null], [true, true], "the proof's measure run keeps every pick and records both shares");
  } finally { delete process.env.ZUPONA_LIBRARY_VERIFY; }
});

test("a description that names a real place of another story stays out of the film (the Golden Gate under a Sunshine Skyway line)", async () => {
  const { otherPlaces } = await import("./library-lines.mjs");
  assert.deepEqual(otherPlaces("The Golden Gate Bridge stands tall over the toll plaza.", "Sunshine Skyway Bridge collapse 1980").length > 0, true);
  assert.deepEqual(otherPlaces("The Tacoma Narrows Bridge twists in the wind.", "Tacoma Narrows Bridge collapse 1940"), [], "the film's own bridge");
  assert.deepEqual(otherPlaces("A Mega Highway sign over a bridge.", "Sunshine Skyway"), [], "no real name, nothing to refuse");
  assert.deepEqual(otherPlaces("The Lions Gate Bridge at night.", "Sunshine Skyway", ["It was built like the Lions Gate in Vancouver."]), [], "named by the film's words");
  assert.deepEqual(otherPlaces("New York City skyline at dusk.", "Hyatt Regency walkway collapse", ["It happened in Kansas City."]), ["New York City"]);
  const look = async (/** @type {string} */ q) => (q === SEEN_QUESTION ? "A dam and a river." : /^(Are there mountains|Does this picture show pollution)/.test(q) ? "No, a dam" : yes("a wet dam"));
  const rows = [file("a", 1, { caption: "The Hoover Dam holds back a lake." }), file("b", 1, { caption: "An earth dam with water on its face." })];
  const r = await pickForLines([line("S1", 1, 0)], rows, { look, max: 5, topic: "Teton Dam failure" });
  assert.deepEqual(r.list.map((p) => /id=(\w)/.exec(p.url)?.[1]), ["b"], "the Hoover Dam is not the Teton Dam");
});

test("the judge learns from the sentence before the kind of structure the words name (a gravity dam is not a spillway)", async () => {
  assert.equal(namedKind("Because its base is wide, a gravity dam works the same way."), "a gravity dam");
  assert.equal(namedKind("It is a cantilever, and it works by"), "");
  assert.equal(namedKind("The old span was a cantilever bridge."), "a cantilever bridge");
  assert.equal(namedKind("Earth dams fail from inside."), "an earth dam");
  const q = verifyQuestions("Push on it from the side, and it takes a lot of force to tip it over.", "St. Francis Dam", "A gravity dam holds water by its weight.");
  assert.doesNotMatch(q.shows, /Just before/, "the sentence before names the kind only; in the question it made the judge say yes too easily");
  assert.match(String(q.kind), /clearly show a gravity dam\?/);
  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";
  /** @param {number[]} ys */
  const server = (ys) => { let i = 0; return /** @type {any} */ (async () => ({ ok: true, json: async () => ({ choices: [{ logprobs: { content: [{ top_logprobs: [{ token: "Yes", logprob: Math.log(ys[i]) }, { token: "No", logprob: Math.log(1 - ys[i++]) }] }] } }] }) })); };
  const spill = await verifyPick("http://x", "Push on it from the side.", png, "St. Francis Dam", server([0.86, 0.02, 0.83]), "A gravity dam holds water by its weight.");
  assert.deepEqual([spill.ok, Math.round(Number(spill.kind) * 100)], [false, 83], "a dam, not surely the kind said: refused");
  assert.equal((await verifyPick("http://x", "Push on it from the side.", png, "St. Francis Dam", server([0.9, 0.05, 0.92]), "A gravity dam holds water by its weight.")).ok, true);
});

test("a description about one part of a structure answers only a line about that part", async () => {
  const { partNotSaid } = await import("./library-lines.mjs");
  assert.equal(partNotSaid("The concrete spillway is intact and functional, releasing water down its chute.", "Because of its weight, a gravity dam works the same way."), true);
  assert.equal(partNotSaid("The concrete stepped weir is intact and flowing steadily.", "Push on it from the side."), true);
  assert.equal(partNotSaid("The concrete spillway is cracked.", "The spillway floor cracked open."), false);
  assert.equal(partNotSaid("The dam is standing tall, water cascades down several spillway gates.", "A gravity dam works the same way."), false, "the dam is the subject");
  assert.equal(partNotSaid("The concrete spillway is intact and functional.", "A safe dam needs a way to let water out."), false, "letting water out is what a spillway does");
  assert.equal(partNotSaid("The Lions Gate Bridge stands tall over the water.", "Bridges must be checked."), false, "a name is not a part");
});
