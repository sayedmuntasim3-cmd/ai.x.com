import test from "node:test";
import assert from "node:assert/strict";
import { nearChoice, neverSaid, saysName, stockAsks, BORROWED, isBorrowed, ARCHIVE_EDGE, offForArchive, pastWords, notFootage, realArchive, CANDIDATE_CAP, MIN_VIDEO_WIDTH, eyeSubject, kindWords, withThing, SCALE_PROMPTS, VIDEO_EDGE, beatAt, capCandidates, chooseSequence, cityPrompts, colourDistance, decisiveByText, drawFromEnv, hamming, historicEra, namesOtherCountry, offPrompts, placePrompts, planChapterSearches, refusal, scaleOf, scoreOf, sequenceBonus, shotPrompts, shotQueries, shotSearches, tagHits, textRank, worldQueries, lineFit } from "./rerank.mjs";

const INDIA = { country: "India", city: "Bengaluru", demonym: "Indian", currency: "rupees", era: "2010s–2020s" };

test("eyes: the shot is described in its world, and the world's opposites are named", () => {
  const beat = { start: 0, end: 8, place: "Bengaluru, India", era: "2010s", words: "A Rolls-Royce joins a rental fleet." };
  const p = shotPrompts({ query: "Rolls-Royce" }, beat, INDIA);
  assert.deepEqual(p, ["a photo of Rolls-Royce in Bengaluru, India", "Bengaluru, India: A Rolls-Royce joins a rental fleet."]);
  const off = offPrompts(INDIA).map((x) => x.text);
  for (const want of ["US dollar banknotes", "an abstract background", "an old film strip", "a blonde white European person", "a photo taken in South America, the Amazon rainforest"]) assert.ok(off.includes(want), want);
  assert.ok(!off.includes("Indian rupee banknotes"), "the film's own money is never off");
  assert.equal(placePrompts(INDIA)[0], "a photo taken in India");
  assert.ok(!placePrompts(INDIA).includes("a photo taken in South Asia"), "the film's own region is not a rival");
  assert.deepEqual(offPrompts({}).map((x) => x.why), Array(8).fill("generic"), "no country named: only the generic ones");
});

test("eyes: searches name the country; the world pool uses the topic words", () => {
  assert.deepEqual(shotQueries({ query: "barber", queries: ["barber", "chair"] }, INDIA), ["barber India", "barber", "chair India", "chair"]);
  assert.deepEqual(worldQueries(INDIA, ["shop", "barber"]), ["Bengaluru", "Bengaluru street", "India city", "India people", "shop India", "barber India"]);
  assert.deepEqual(worldQueries({}, ["shop"]), []);
});

test("eyes: historic eras and the beat of a shot", () => {
  assert.equal(historicEra("1880s–1890s"), true);
  assert.equal(historicEra("2010s–2020s"), false);
  assert.equal(historicEra(""), false);
  assert.ok(pastWords("In the nineteenth century, a French engineer designed a lens") && pastWords("guarded coasts for more than two thousand years") && pastWords("built in 1889") && pastWords("the 1930s"));
  assert.ok(!pastWords("Today most lighthouses run on their own") && !pastWords("the tower will rise a kilometre"));
  const beats = [{ start: 0, end: 5 }, { start: 5, end: 12 }];
  assert.equal(beatAt(beats, 4, 11), beats[1]);
  assert.equal(beatAt([], 0, 1), null);
});

test("eyes: an off-world picture loses to an on-topic one even when it matches the words a little better", () => {
  // rows: 0-1 the shot, 2 dollars (off), 3-4 place (India first), 5-6 quality, 7-8 watermark, 9-10 era.
  const at = { pos: [0, 1], off: [{ row: 2, why: "money: not rupees", text: "US dollar banknotes" }], place: [3, 4], quality: [5, 6], watermark: [7, 8], era: [9, 10] };
  const dollars = scoreOf([0.27, 0.27, 0.33, 0.2, 0.24, 0.25, 0.2, 0.1, 0.2, 0.1, 0.2], at, { kind: "video", historic: false });
  const rupees = scoreOf([0.25, 0.25, 0.18, 0.26, 0.2, 0.25, 0.2, 0.1, 0.2, 0.1, 0.2], at, { kind: "video", historic: false });
  assert.match(dollars.offWhy, /money/);
  assert.equal(rupees.offWhy, "");
  assert.ok(rupees.total > dollars.total, `${rupees.total} > ${dollars.total}`);
  const still = scoreOf([0.25, 0.25, 0.18, 0.26, 0.2, 0.25, 0.2, 0.1, 0.2, 0.1, 0.2], at, { kind: "image", historic: false });
  assert.ok(rupees.total > still.total, "video wins a tie");
});

test("eyes: a film that names a city measures the city against its own country", () => {
  assert.deepEqual(cityPrompts(INDIA), ["a photo taken in Bengaluru", "a photo taken in India"]);
  assert.deepEqual(cityPrompts({ country: "India" }), [], "no city named: the country check stands alone");
  assert.deepEqual(cityPrompts({ city: "Bengaluru" }), [], "a city without its country cannot be compared");
  // rows: 0-1 the shot, 2-3 place (India first), 4-5 city (Bengaluru first), 6-7 quality, 8-9 watermark, 10-11 era.
  const at = { pos: [0, 1], off: [], place: [2, 3], city: [4, 5], quality: [6, 7], watermark: [8, 9], era: [10, 11] };
  const inCity = scoreOf([0.3, 0.3, 0.2, 0.25, 0.3, 0.2, 0.2, 0.2, 0.1, 0.1, 0.3, 0.2], at, { kind: "image", historic: false });
  const elsewhere = scoreOf([0.3, 0.3, 0.2, 0.25, 0.2, 0.3, 0.2, 0.2, 0.1, 0.1, 0.3, 0.2], at, { kind: "image", historic: false });
  assert.ok(inCity.city >= 0.5, `the city prompt won (${inCity.city})`);
  assert.ok(elsewhere.city < 0.5, `the country prompt won (${elsewhere.city})`);
  assert.equal(scoreOf([0.3, 0.3, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.1, 0.1, 0.3, 0.2], { ...at, city: [] }, { kind: "image", historic: false }).city, null, "no city prompt: nothing is claimed");
});

test("eyes: hard filters (licence, size, frame, watermark, another country's tags)", () => {
  const ok = { mediaType: "video", width: 1920, height: 1080, title: "street, bengaluru, india", rights: { allowed: true, licenseId: "PIXABAY" } };
  const seen = { watermark: 0.1 };
  assert.equal(refusal(ok, seen, INDIA), "");
  assert.equal(refusal({ ...ok, rights: { allowed: true, licenseId: "CC-BY-NC" } }, seen), "licence");
  assert.equal(refusal({ ...ok, width: 1280, height: 720 }, seen), "too small");
  assert.equal(refusal({ ...ok, mediaType: "image", width: 1600, height: 1067 }, seen), "");
  assert.equal(refusal({ ...ok, width: null }, seen), "size unknown");
  assert.equal(refusal({ ...ok, width: 2160, height: 3840 }, seen), "not landscape");
  assert.equal(refusal({ ...ok, mediaType: "image", width: 2000, height: 3000 }, seen), "", "a tall archive photo is panned down, never refused");
  assert.equal(refusal(ok, { watermark: 0.95 }), "watermark");
  assert.equal(refusal(ok, null), "thumbnail not seen");
  assert.equal(refusal({ ...ok, title: "haircut, barber shop, vietnam, hair salon" }, seen, INDIA), "another country");
  assert.equal(namesOtherCountry("money, currency, rupees, bank, pakistan", INDIA), "Pakistan");
  assert.equal(namesOtherCountry("rupee, indian, india, money", INDIA), "");
  assert.equal(namesOtherCountry("barber, vietnam", {}), "", "no world: nothing refused for a country");
});

test("eyes: the sequence never repeats a clip or a near copy within the window", () => {
  const a = { id: "a" }, b = { id: "b" }, c = { id: "c" };
  const shots = [
    { start: 0, ranked: [{ c: a, total: 3, phash: "ffffffffffffffff" }, { c: b, total: 2, phash: "0000000000000000" }] },
    { start: 10, ranked: [{ c: a, total: 3, phash: "ffffffffffffffff" }, { c, total: 2.5, phash: "fffffffffffffff0" }, { c: b, total: 2, phash: "0000000000000000" }] },
    { start: 700, ranked: [{ c: a, total: 3, phash: "ffffffffffffffff" }] },
  ];
  const picks = chooseSequence(shots, 600);
  assert.deepEqual(picks.map((p) => p?.c.id), ["a", "b", "a"], "c is a near copy of a (4 bits); a may return after 10 minutes");
  assert.equal(hamming("ffffffffffffffff", "fffffffffffffff0"), 4);
});

test("cut: colour continues and scale changes between neighbours", () => {
  const warm = [30, 0.4, 0.5], warmAgain = [35, 0.42, 0.52], blue = [220, 0.5, 0.5];
  assert.ok(colourDistance(warm, warmAgain) < colourDistance(warm, blue));
  assert.equal(colourDistance(null, warm), 0.5, "a picture with no measured colour is neutral");
  const a = { id: "a" }, b = { id: "b" }, c = { id: "c" };
  const picks = chooseSequence([
    { start: 0, ranked: [{ c: a, total: 5, col: warm, scale: "wide" }] },
    { start: 6, ranked: [{ c: b, total: 5.05, col: blue, scale: "wide" }, { c: c, total: 5, col: warmAgain, scale: "medium" }] },
  ], 600);
  assert.equal(picks[1].c.id, "c", "0.05 of raw score is not worth a jump across the colour wheel and two wide frames in a row");
  assert.ok(picks[1].sequence.colour > 0.2);
  assert.ok(picks[1].sequence.scale > 0);
  assert.ok(picks[1].sequence.colourDistance < colourDistance(warm, blue));
});

test("cut: the three scales are read from the pictures, not guessed", () => {
  assert.equal(SCALE_PROMPTS.length, 3);
  assert.equal(scaleOf([0.1, 0.3, 0.2], [0, 1, 2]), "medium");
  assert.equal(scaleOf([0.31, 0.3, 0.2], [0, 1, 2]), "wide");
  assert.equal(scaleOf(undefined, [0, 1, 2]), "");
  assert.deepEqual(sequenceBonus({ scale: "wide" }, { scale: "close" }, false), { colour: 0, scale: 0.12, era: 0 });
});

test("cut: a modern colour picture is pushed out of a historical scene", () => {
  const modern = { id: "modern" }, period = { id: "period" };
  const ranked = [{ c: modern, total: 5.2, era: 0.3 }, { c: period, total: 5, era: 0.75 }];
  const pick = chooseSequence([{ start: 0, historic: true, ranked }], 600)[0];
  assert.equal(pick.c.id, "period", "0.2 of raw score does not buy out-of-era footage in a 1947 scene");
  assert.equal(pick.sequence.total, 5, "the period pick carries no era penalty itself");
  const now = chooseSequence([{ start: 0, historic: false, ranked }], 600);
  assert.equal(now[0].c.id, "modern", "in a present-day scene the era bonus is not applied");
});

test("sentence: a shot is searched from the words heard over it, widened to their sentence", async () => {
  const { shotSentence, sentenceQueries, parseQueryLines, planMediaShots, writeQueries } = await import("./rerank.mjs");
  const words = [["Its", 0, 0.3], ["buyer", 0.3, 0.6], ["cuts", 0.6, 0.9], ["hair,", 0.9, 1.2], ["in", 1.3, 1.4], ["2025", 1.4, 1.9], ["he", 1.9, 2], ["still", 2, 2.2], ["does.", 2.2, 2.5], ["Next.", 2.6, 3]].map(([text, start, end]) => ({ text: String(text), start: Number(start), end: Number(end) }));
  assert.deepEqual(shotSentence(words, 0, 1.25), { heard: "Its buyer cuts hair,", sentence: "Its buyer cuts hair, in 2025 he still does." });
  assert.deepEqual(shotSentence(words, 5, 6), { heard: "", sentence: "" });
  assert.deepEqual(sentenceQueries("Its buyer cuts hair,", INDIA), ["buyer cuts hair", "cuts hair", "buyer"]);
  assert.deepEqual(sentenceQueries("So this film gives neither.", INDIA), ["Bengaluru street"]);
  const lines = parseQueryLines("SC0002-1 | Clipper Cutting Hair ; barber hands close ; \"hair salon\"\nnoise\nSC0003-2: rupee notes");
  assert.deepEqual(lines.get("SC0002-1"), ["clipper cutting hair", "barber hands close", "hair salon"]);
  assert.deepEqual(lines.get("SC0003-2"), ["rupee notes"]);
  // Only picture shots are searched, numbered as the renderer reads them.
  const plan = { shots: [{ id: "SC0001-1", scene: "SC0001", start: 0, end: 1.25, type: "live-video", subject: "hair" }, { id: "SC0001-2", scene: "SC0001", start: 1.25, end: 2.5, type: "kinetic-type" }, { id: "SC0001-3", scene: "SC0001", start: 2.5, end: 3, type: "photo-2.5D" }] };
  const shots = planMediaShots(plan, words);
  assert.deepEqual(shots.map((s) => [s.scene, s.shot, s.heard]), [["SC0001", 1, "Its buyer cuts hair,"], ["SC0001", 3, "Next."]]);
  // The brain's lines are used where it answered; code writes the rest.
  const brain = { call: async () => ({ text: "SC0001-1 | clipper cutting hair ; barber hands" }) };
  const w = await writeQueries({ brain, shots, world: INDIA });
  assert.deepEqual(w.queries.get("SC0001-1"), { queries: ["clipper cutting hair", "barber hands"], by: "brain" });
  assert.equal(w.queries.get("SC0001-3")?.by, "words");
  const dead = await writeQueries({ brain: { call: async () => { throw new Error("429"); } }, shots, world: INDIA });
  assert.equal(dead.answered, 0);
  assert.equal(dead.queries.get("SC0001-1")?.by, "words");
});

test("critic: the eyes' answer is read strictly; a failed look is unknown, never a pass", async () => {
  const { parseFit, judgePicture, pictureQuestion } = await import("../critic.mjs");
  assert.deepEqual(parseFit('```json\n{"fits": false, "sees": "a waterfall", "why": "not a barber"}\n```'), { fits: false, sees: "a waterfall", why: "not a barber" });
  assert.equal(parseFit("yes it fits"), null);
  assert.equal(parseFit('{"fits": "yes"}'), null);
  assert.match(pictureQuestion("Pink notes fall.", INDIA), /Bengaluru, India.*rupees/s);
  assert.equal((await judgePicture(async () => { throw new Error("Groq eyes 429"); }, { sentence: "x", imageUrl: "u" })).fits, null);
  assert.equal((await judgePicture(async () => '{"fits": true, "sees": "notes"}', { sentence: "x", imageUrl: "u" })).fits, true);
});

test("eyes: tags count the shot's own words; a picture that looks off-world is refused outright", () => {
  assert.equal(tagHits("barber, barbershop, hairstyle, hand", ["barber hands scissors"]), 2);
  assert.equal(tagHits("money, currency, australian", ["rupee notes"]), 0);
  assert.equal(namesOtherCountry("money, currency, cash, australian", INDIA), "Australia");
  assert.equal(namesOtherCountry("bogotá, drone, city", INDIA), "Colombia");
  const c = { mediaType: "video", width: 1920, height: 1080, title: "money", rights: { allowed: true, licenseId: "PIXABAY" } };
  assert.equal(refusal(c, { watermark: 0.1, offBy: 0.01 }, INDIA), "off-world");
  assert.equal(refusal(c, { watermark: 0.1, offBy: -0.02 }, INDIA), "");
});

test("eyes: green screens, cartoons and weddings are not footage unless the shot asked for them", async () => {
  const { notFootage } = await import("./rerank.mjs");
  assert.equal(notFootage("scissors, green screen, cut", ["barber scissors"]), "not footage");
  assert.equal(notFootage("wedding, telugu wedding, hands", ["first bill"]), "not footage");
  assert.equal(notFootage("wedding, bride", ["indian wedding hall"]), "");
  assert.equal(notFootage("barber, chair, salon", ["barber chair"]), "");
});

test("eyes: waving flags, eagles, sunsets and presidents are not documentary footage unless asked for", async () => {
  const { notFootage } = await import("./rerank.mjs");
  assert.equal(notFootage("american flag waving in the wind", ["burning offshore rig"]), "not footage");
  assert.equal(notFootage("President in the Oval Office", ["consent decree 2016"]), "not footage");
  assert.equal(notFootage("sunset over the sea", ["oil slick gulf"]), "not footage");
  assert.equal(notFootage("flag at half mast", ["flag at half mast for the crew"]), "");
});

test("records: every pick is classed A-E; CGI and AI are never evidence", async () => {
  const { recordClass } = await import("./rerank.mjs");
  assert.equal(recordClass({ source: "pixabay", title: "rolls royce 3d, black, car, rendering" }, false), "D");
  assert.equal(recordClass({ source: "pixabay", title: "barber, chair" }, false), "B");
  assert.equal(recordClass({ source: "wikimedia", title: "Brigade Road 1950" }, true), "A");
  assert.equal(recordClass({ source: "ai", title: "x" }, false), "E");
});

test("gaps: a shot with no right picture becomes a card of its own words; the rest of the line is kept", async () => {
  const { markGaps } = await import("./rerank.mjs");
  const line = '**SC0005** | 0:00:27.010-0:00:32.490 | C1 | NARR: x | SHOTS: (1) 0:00:27.010-0:00:30.580 R1 document card "Follow the tax bill." (2) 0:00:30.580-0:00:32.490 R2 Ramesh shop sign, 2010s | SRC: a | TYPE: document; live-video | FX: FX-PAPER | TRANS: hard cut';
  const out = markGaps(line + "\nSC0006 | same", [{ scene: "SC0005", shot: 2, text: "is Ramesh Babu." }]);
  const [a, b] = out.split("\n");
  assert.match(a, /\(2\) 0:00:30\.580-0:00:32\.490 R1 kinetic-type card "is Ramesh Babu\." \| SRC/);
  assert.match(a, /\(1\) 0:00:27\.010-0:00:30\.580 R1 document card "Follow the tax bill\."/);
  assert.match(a, /TYPE: document; kinetic-type \|/);
  assert.match(a, /FX: FX-KINETIC FX-PAPER/);
  assert.equal(b, "SC0006 | same");
  assert.match(markGaps(line.replace("**SC0005**", "SC0005"), [{ scene: "SC0005", shot: 2, text: "x" }]), /\(2\) \S+ R1 kinetic-type card "x"/);
});

test("P0: an unknown person is never shown for a line about the film's own man or his family", async () => {
  const { strangerAsSubject } = await import("./rerank.mjs");
  assert.equal(strangerAsSubject("is Ramesh Babu. His name", "man, coffee, think, pause"), "stranger as the subject");
  assert.equal(strangerAsSubject("His mother was left with the household", "clothing, woman, fashion, shop"), "stranger as the subject");
  assert.equal(strangerAsSubject("he was still cutting hair", "barber, hand, scissors, comb"), "");
  assert.equal(strangerAsSubject("Bengaluru, India.", "man, street"), "");
  assert.equal(strangerAsSubject("his shop on a busy road", "street, people, man, market"), "");
});

test("taste: a picture is used once in the whole film, and crops of one mosaic are one picture", async () => {
  const { sameMosaic } = await import("./rerank.mjs");
  assert.equal(sameMosaic("Apollo 11 Lunar Panorama AS11-40-5878", "Apollo 11 lunar panorama crop 2"), true);
  assert.equal(sameMosaic("Apollo 11 Lunar Panorama", "Saturn V on the pad"), false);
  const a = { id: "a", title: "Moon panorama, Tranquility Base" }, b = { id: "b", title: "Moon panorama (detail), Tranquility Base" }, c = { id: "c", title: "Crew walkout" };
  const shots = [
    { start: 0, ranked: [{ c: a, total: 3, phash: "ffffffffffffffff" }] },
    { start: 5000, ranked: [{ c: b, total: 3, phash: "0f0f0f0f0f0f0f0f" }, { c, total: 1, phash: "00000000ffffffff" }] },
  ];
  assert.deepEqual(chooseSequence(shots).map((p) => p?.c.id), ["a", "c"], "even 5000 s later, and with a different hash, the same mosaic does not return");
});

test("taste: a broadcaster's footage is refused for its logo", () => {
  const ok = { mediaType: "video", width: 1920, height: 1080, rights: { allowed: true, licenseId: "PDM-1.0" } };
  assert.equal(refusal({ ...ok, title: "KQED_20190720_030000_Moon landing" }, { watermark: 0 }), "broadcast logo");
  assert.equal(refusal({ ...ok, title: "CNN Special: Apollo 11" }, { watermark: 0 }), "broadcast logo");
  assert.equal(refusal({ ...ok, title: "Apollo 11 launch, NASA" }, { watermark: 0 }), "");
});

/** A candidate as the providers hand it over: licence and size known before any picture is fetched. */
const candidate = (id, o = {}) => ({
  id, source: "pixabay", mediaType: "video", title: "street", previewUrl: `https://cdn.example/${id}.jpg`,
  width: 1920, height: 1080, rights: { allowed: true, licenseId: "PIXABAY" }, ...o,
});

test("speed: the pool is capped before any download, and what a thumbnail could not fix goes first", () => {
  const shot = { id: "SC0001-1", heard: "Rupee notes on a counter.", sentence: "Rupee notes on a counter.", queries: ["rupee notes", "cash counter", "indian money"] };
  const keeper = candidate("keep", { title: "rupee, notes, money, counter" });
  const list = [
    candidate("portrait", { title: "rupee notes", width: 2160, height: 3840 }),
    candidate("small", { title: "rupee notes", width: 1280, height: 720 }),
    candidate("licence", { title: "rupee notes", rights: { allowed: true, licenseId: "CC-BY-NC" } }),
    candidate("pakistan", { title: "money, currency, rupees, pakistan" }),
    candidate("green", { title: "scissors, green screen, cut" }),
    candidate("nopreview", { title: "rupee notes", previewUrl: null }),
    keeper,
    candidate("dupe", { ...keeper }),
    candidate("still", { title: "rupee, notes, counter", mediaType: "image", width: 2400, height: 1600 }),
    candidate("weak", { title: "sky, clouds" }),
  ];
  const kept = capCandidates(list, shot, INDIA, 60);
  assert.deepEqual(kept.map((c) => c.id), ["keep", "still", "weak"], "only what a picture could still change is downloaded, best text match first, footage before stills");
  assert.equal(capCandidates(list, shot, INDIA, 0).length, 3, "a cap of 0 never caps, it only refuses");
  // The cap holds the shot's best, never more.
  const many = Array.from({ length: 120 }, (_, i) => candidate(`c${i}`, { title: i % 3 === 0 ? "rupee notes" : "sky" }));
  assert.equal(capCandidates(many, shot, INDIA).length, CANDIDATE_CAP);
  assert.equal(capCandidates(many, shot, INDIA, 20).length, 20);
  assert.equal(capCandidates([], shot, INDIA).length, 0);
  assert.deepEqual(textRank({ title: "rupee, notes, money", mediaType: "video", width: 1920, height: 1080 }, shot.queries), [3, 1, 1920, 1080]);
});

test("speed: one clip that carries all three searches settles the shot without a look", () => {
  const shot = { id: "SC0002-1", heard: "Cash counter.", sentence: "Cash counter.", queries: ["rupee notes", "cash counter", "indian money"] };
  const strong = candidate("strong", { title: "rupee, notes, cash, counter, indian, money" });
  const others = [candidate("a", { title: "rupee notes" }), candidate("b", { title: "money, cash" })];
  const d = decisiveByText([strong, ...others], shot, INDIA);
  assert.equal(d?.pick.id, "strong");
  assert.equal(d?.tags, 3);
  assert.deepEqual(d?.shortlist.map((c) => c.id), ["strong", "a", "b"], "the next two stay as the critic's alternative");
  // Never when another clip names the words as well: only the eyes can choose between them.
  assert.equal(decisiveByText([strong, candidate("tie", { title: "rupee, notes, counter" })], shot, INDIA), null);
  // Never a still, never under full HD, never a named shot's off-subject clip, never one clip alone.
  assert.equal(decisiveByText([{ ...strong, mediaType: "image" }, ...others], shot, INDIA), null);
  assert.equal(decisiveByText([{ ...strong, width: MIN_VIDEO_WIDTH - 1 }, ...others], shot, INDIA), null);
  assert.equal(decisiveByText([strong], shot, INDIA), null);
  const named = { ...shot, named: true, names: ["Apollo"] };
  assert.equal(decisiveByText([strong, ...others], named, INDIA), null);
  assert.equal(decisiveByText([candidate("apollo", { title: "apollo, rupee, notes, cash, counter" }), ...others], named, INDIA)?.pick.id, "apollo");
  assert.equal(decisiveByText([strong, ...others], { ...shot, queries: ["notes"] }, INDIA), null, "two words is not decisive");
  assert.equal(decisiveByText([strong, ...others], {}, INDIA), null);
});

test("speed: a chapter's searches are planned once, and a query two shots share is asked once", () => {
  const a = { id: "SC0001-1", queries: ["rupee notes", "cash counter"] };
  const b = { id: "SC0001-2", queries: ["rupee notes", "indian money"] };
  const c = { id: "SC0001-3", named: true, nameCount: 1, names: ["Apollo"], queries: ["apollo 11", "moon", "rocket"] };
  const plan = planChapterSearches([a, b, c], INDIA, () => false);
  const keys = plan.map((p) => `${p.kind}|${p.group}|${p.query}`);
  assert.equal(new Set(keys).size, keys.length, "no query is asked twice");
  assert.deepEqual(keys, [
    // a shot's own words: the country first, then bare, video before stills (the best search alone for stills)
    // ("indian money" already names India, so it is not asked twice with the country)
    // and every shot asks the archives once with its best search (today's things are archived too)
    "video|stock|rupee notes India", "video|stock|rupee notes", "video|stock|cash counter India", "video|stock|cash counter", "image|stock|rupee notes India", "image|archives|rupee notes India",
    "video|stock|indian money",
    // a named shot asks the archives first, then stock for its mood
    "video|archives|apollo 11", "image|archives|apollo 11", "video|stock|moon", "video|stock|rocket", "image|stock|apollo 11", "image|archives|moon",
  ].filter((k, i, all) => all.indexOf(k) === i));
  // A historical scene asks the archives on its own words too.
  const old = planChapterSearches([a], INDIA, () => true).map((p) => `${p.kind}|${p.group}|${p.query}`);
  assert.ok(old.includes("video|archives|rupee notes India") && old.includes("image|archives|cash counter"));
  assert.deepEqual(shotSearches({ id: "x", queries: [] }, INDIA, false), []);
  assert.equal(planChapterSearches([{ id: "x", queries: [] }], INDIA, () => false).length, 0);
});

/** A small deterministic film: the same 40 shots and their candidates on every run and machine. */
function film(shots = 40, seed = 20261128) {
  const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const WORDS = ["rupee", "notes", "cash", "counter", "indian", "money", "bank", "street", "hands", "shop", "till", "ledger", "paper", "market", "traffic", "sky", "clouds", "rain"];
  const out = [];
  for (let n = 0; n < shots; n += 1) {
    const words = [WORDS[n % WORDS.length], WORDS[(n * 3 + 1) % WORDS.length], WORDS[(n * 5 + 2) % WORDS.length]];
    const queries = words.map((w, i) => `${w} ${WORDS[(n + i + 6) % WORDS.length]}`);
    const shot = { id: `SC${String(n + 1).padStart(4, "0")}-1`, start: n * 4, end: n * 4 + 4, heard: `${queries[0]}.`, sentence: `${queries[0]}.`, queries };
    // 180-250 candidates a shot, as measured (199-253 in the 38 s Apollo film); the words a search matched
    // predict what CLIP would see, with noise, so the text match is a real signal and not a perfect one.
    const candidates = [];
    const count = 180 + Math.floor(rnd() * 70);
    // About a third of the shots have one clip whose tags carry all six words (the decisive case); the rest
    // of the pool is ordinary noise, so most shots still need the eyes.
    const planted = rnd() < 0.35 ? `${words.join(", ")}, ${queries.join(", ").replace(/ /g, ", ")}` : "";
    for (let i = 0; i < count; i += 1) {
      const tags = WORDS.filter(() => rnd() < 0.12);
      const title = (planted && i === 0 ? planted : tags.join(", ")) || "sky";
      const video = rnd() < 0.72;
      const c = candidate(`s${n}c${i}`, { title, mediaType: video ? "video" : "image", width: video ? 1920 : 2400, height: video ? 1080 : 1600 });
      const hits = textRank(c, queries)[0];
      const relevance = 0.16 + 0.03 * hits + rnd() * 0.05;
      candidates.push({ c, total: Math.round((10 * relevance + (video ? VIDEO_EDGE : 0) + rnd() * 0.05) * 1000) / 1000 });
    }
    out.push({ shot, candidates });
  }
  return out;
}

test("speed: on a 40-shot fixture the top pick is unchanged for at least 90% of shots", (t) => {
  const shots = film();
  let same = 0, decided = 0, decidedSame = 0, biggest = 0;
  for (const { shot, candidates } of shots) {
    const oldRanked = [...candidates].sort((a, b) => b.total - a.total);
    const before = chooseSequence([{ start: shot.start, ranked: oldRanked }])[0];
    const capped = capCandidates(candidates.map((x) => x.c), shot, INDIA); // what the new pass downloads
    const keep = new Set(capped.map((c) => c.id));
    const after = candidates.filter((x) => keep.has(x.c.id)).sort((a, b) => b.total - a.total);
    biggest = Math.max(biggest, capped.length);
    const d = decisiveByText(capped, shot, INDIA);
    if (d) decided += 1;
    const pick = d ? d.pick.id : chooseSequence([{ start: shot.start, ranked: after }])[0]?.c.id;
    if (pick === before?.c.id) { same += 1; if (d) decidedSame += 1; }
  }
  assert.ok(decided > 0, "some shots must be settled by their words alone");
  assert.ok(biggest <= 60, `no shot offers more than the cap (the biggest pool was ${biggest})`);
  const rate = same / shots.length;
  t.diagnostic(`top pick unchanged on ${Math.round(rate * 100)}% (${same}/${shots.length}); ${decided} settled by their words, ${decidedSame} of them kept the old pick; biggest pool ${biggest}`);
  assert.ok(rate >= 0.9, `the top pick is unchanged on ${Math.round(rate * 100)}% of the fixture's shots (${same}/${shots.length}); ${decided} were settled by their words, ${decidedSame} of those kept the old pick`);
});

test("speed: a thumbnail embedded before is never downloaded again (the cache is read before any fetch)", async () => {
  const { spawnSync } = await import("node:child_process");
  const { createHash } = await import("node:crypto");
  const { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  if (spawnSync("python3", ["-V"], { stdio: "ignore" }).status !== 0) return; // no python here: the JS side is tested above
  const dir = mkdtempSync(join(tmpdir(), "rank-cache-"));
  try {
    const cache = join(dir, "cache");
    mkdirSync(join(cache, "emb"), { recursive: true });
    const seen = "https://cdn.example/already-looked-at.jpg";
    const unseen = "https://cdn.example/new.jpg";
    const tag = "deadbeef";
    const hash = createHash("sha1").update(seen).digest("hex");
    writeFileSync(join(cache, "emb", `${hash}-${tag}.npy`), "fake embedding");
    writeFileSync(join(cache, "emb", `${hash}-${tag}.json`), JSON.stringify({ phash: "ffffffffffffffff", w: 1920, h: 1080, col: [30, 0.4, 0.5] }));
    const req = join(dir, "req.json");
    const ans = join(dir, "ans.json");
    writeFileSync(req, JSON.stringify({ urls: [seen, unseen], cache, tag }));
    const r = spawnSync("python3", [new URL("./rank.py", import.meta.url).pathname, "pending", req, ans], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(readFileSync(ans, "utf8"));
    assert.deepEqual(out.cached, [seen], "an embedded picture needs no download");
    assert.deepEqual(out.pending, [unseen]);
    // A different model's cache is a different embedding: the same URL is looked at again.
    writeFileSync(req, JSON.stringify({ urls: [seen], cache, tag: "0therm0d" }));
    spawnSync("python3", [new URL("./rank.py", import.meta.url).pathname, "pending", req, ans], { encoding: "utf8" });
    assert.deepEqual(JSON.parse(readFileSync(ans, "utf8")).pending, [seen]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("frameFault: a black frame and a small picture inside black are refused before they are chosen", async () => {
  const { frameFault } = await import("./rerank.mjs");
  const tile = (/** @type {(x: number, y: number) => number} */ f) => { const g = new Uint8Array(64 * 36); for (let y = 0; y < 36; y += 1) for (let x = 0; x < 64; x += 1) g[y * 64 + x] = f(x, y); return { gray: Buffer.from(g).toString("base64") }; };
  let s = 7;
  const noise = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return 60 + (s % 140); };
  assert.equal(frameFault(tile(() => noise())), "", "a busy full-frame picture is fine");
  assert.equal(frameFault(tile(() => 2)), "frame: black");
  assert.match(frameFault(tile((x, y) => (x > 18 && x < 46 && y > 10 && y < 26 ? noise() : 0))), /^frame: fills \d+%$/);
  assert.equal(frameFault(null), "");
  assert.equal(frameFault({ gray: "AAAA" }), "", "a tile of the wrong size is not judged");
});

test("D2: a shot's candidates are scored against its sentence before the cut, and the Moon photo loses", async () => {
  const { visionScoreShot } = await import("./rerank.mjs");
  let asked = 0;
  const look = async (_q, url) => { asked += 1; return JSON.stringify({ score: String(url).includes("moon") ? 2 : 9, reason: "mock" }); };
  const cache = new Map();
  const shot = { id: "SC0004-1", sentence: "The rocket lifts off from Pad 39A at 9:32." };
  const cands = [{ id: "moon", previewUrl: "https://pics.test/moon.jpg" }, { id: "launch", previewUrl: "https://pics.test/launch.jpg" }];
  const r = await visionScoreShot(shot, cands, look, cache, 3);
  assert.equal(r.scores.get("moon").score, 2);
  assert.equal(r.scores.get("launch").score, 9);
  assert.equal(r.best, 9);
  assert.equal(asked, 2, "every candidate was looked at");
  // The second ask costs nothing: the verdict is cached per (picture, sentence).
  await visionScoreShot(shot, cands, look, cache, 3);
  assert.equal(asked, 2);
});

test("box 12: a soft picture loses to a sharp one of the same subject; an unmeasured one is left alone", async () => {
  const { sharpScore, softPenalties } = await import("../../engine/src/sharpness.mjs");
  // Calibration on the repo's own fixture: the oil-rig photo (variance 289) against the same photo blurred by 2 px (19).
  assert.equal(sharpScore(289), 0.731);
  assert.equal(sharpScore(19), 0.151);
  assert.equal(sharpScore(null), null);
  const cands = [
    { id: "sharp", relevance: 0.30, sharp: sharpScore(289) },
    { id: "soft", relevance: 0.31, sharp: sharpScore(19) },
    { id: "other-subject", relevance: 0.20, sharp: sharpScore(19) },
    { id: "unmeasured", relevance: 0.30, sharp: null },
  ];
  const pen = softPenalties(cands);
  assert.equal(pen.has("sharp"), false);
  assert.equal(pen.get("soft"), 0.87, "1.5 x (0.731 - 0.151)");
  assert.equal(pen.has("other-subject"), false, "a different subject is not compared");
  assert.equal(pen.has("unmeasured"), false);
  // 0.31 vs 0.30 relevance is 0.1 of total: the soft picture would have won; with the penalty it loses.
  assert.ok(10 * 0.31 - pen.get("soft") < 10 * 0.30);
});

test("off-world: a shot about a lens and its light does not count a light picture as off-world; others still do", async () => {
  const { offForShot } = await import("./rerank.mjs");
  const off = offPrompts({}).map((x) => ({ ...x, row: 0 }));
  const kept = offForShot(off, "The Fresnel lens bent the lighthouse beam into one ray").map((x) => x.text);
  assert.ok(!kept.includes("a computer animation of particles and light"));
  assert.ok(kept.includes("planets and stars in outer space"));
  assert.ok(kept.includes("an abstract background"));
  assert.ok(!offForShot(off, "Fresnel's own drawings of the lens").some((x) => x.text === "a cartoon illustration"));
  assert.equal(offForShot(off, "The ship sailed on").length, off.length);
});

test("the eyes are asked a kind, never a bare name (test film 6: asked \"alexandria\", saw a tower)", () => {
  assert.equal(eyeSubject({ query: "Alexandria", queries: ["Alexandria", "night sea lighthouse"], names: ["lighthouse", "Alexandria"] }), "lighthouse");
  assert.equal(eyeSubject({ query: "Alexandria", queries: ["Alexandria", "stone tower fire"] }), "stone tower fire");
  assert.equal(eyeSubject({ query: "night", queries: ["night"], names: ["lighthouse"] }), "lighthouse night", "a one-word mood travels with the film's subject");
  assert.equal(eyeSubject({ query: "night", queries: ["night"], names: [] }, "lighthouse"), "lighthouse night", "a shot with no name of its own takes the film's thing (test film 9)");
  assert.equal(eyeSubject({ query: "night", queries: ["night"], names: ["dam"] }, "lighthouse"), "dam night", "the shot's own name wins over the film's");
  assert.equal(withThing("night", "lighthouse"), "lighthouse night");
  assert.equal(withThing("lighthouse keepers", "lighthouse"), "lighthouse keepers");
  assert.equal(withThing("collapsed steel walkway", "bridge"), "collapsed steel walkway");
  assert.equal(eyeSubject({ query: "lighthouse keepers", names: ["lighthouse"] }), "lighthouse keepers");
  assert.equal(eyeSubject({ query: "Fresnel lens", queries: ["Fresnel lens"] }), "lens");
  assert.equal(eyeSubject({ query: "Hoover Dam" }), "dam");
});

test("a beat visual that is only a name is no kind", () => {
  assert.equal(kindWords("Alexandria"), false);
  assert.equal(kindWords("stone tower at Alexandria"), true);
  assert.equal(kindWords("Fresnel lens"), true);
});

test("drawings: the self-test draws through /api/illustrate with a fresh GitHub identity token, and the Worker checks each", async () => {
  const calls = [];
  const fake = /** @type {any} */ (async (url, init) => {
    calls.push({ url: String(url), auth: init?.headers?.authorization });
    if (String(url).startsWith("https://gh/token")) return Response.json({ value: `jwt${calls.length}` });
    return Response.json({ image: "data:image/jpeg;base64,QQ==", model: "m", answer: "Yes." });
  });
  const env = { ZUPONA_ILLUSTRATE_SITE: "https://zupona.example/", ACTIONS_ID_TOKEN_REQUEST_URL: "https://gh/token?x=1", ACTIONS_ID_TOKEN_REQUEST_TOKEN: "rt" };
  const draw = drawFromEnv(env, fake);
  assert.ok(draw && draw.checks);
  const out = await draw({ prompt: "p", check: "q" });
  assert.equal(out.answer, "Yes.");
  assert.equal(calls[0].url, "https://gh/token?x=1&audience=zupona-illustrate");
  assert.equal(calls[0].auth, "bearer rt");
  assert.equal(calls[1].url, "https://zupona.example/api/illustrate");
  assert.equal(calls[1].auth, "Bearer jwt1");
  assert.equal(drawFromEnv({ ...env, ZUPONA_ILLUSTRATE: "off" }, fake), null);
  assert.equal(drawFromEnv({ ZUPONA_ILLUSTRATE_SITE: "https://z" }, fake), null);
});

test("a real archive record is known by the frame judge's hosts (test film 13: archive 14% of picture time)", () => {
  assert.equal(realArchive({ sourcePageUrl: "https://www.loc.gov/item/2017700123/" }), true);
  assert.equal(realArchive({ previewUrl: "https://upload.wikimedia.org/x.jpg" }), true);
  assert.equal(realArchive({ previewUrl: "https://cdn.pixabay.com/video/1.mp4" }), false);
  assert.ok(ARCHIVE_EDGE > 0);
  assert.equal(notFootage("Pharos of Alexandria, illustration", ["lighthouse"], true), "");
  assert.equal(notFootage("Pharos of Alexandria, illustration", ["lighthouse"]), "not footage");
});

test("a real archive's engraving or scanned film is not off-world as a cartoon or a film strip; stock still is", () => {
  const off = offPrompts({}).map((x, i) => ({ ...x, row: 10 + i }));
  const left = offForArchive(off).map((x) => x.text);
  assert.ok(!left.includes("a cartoon illustration") && !left.includes("an old film strip"));
  assert.ok(left.includes("an abstract background"));
  // The same similarities: as stock the cartoon prompt beats the line (off-world); as archive it does not.
  const sim = Array(40).fill(0.1);
  sim[0] = 0.25; // the shot's own prompt
  const cartoonRow = off.find((x) => x.text === "a cartoon illustration")?.row ?? 0;
  sim[cartoonRow] = 0.3;
  const at = { pos: [0], off, place: [], quality: [1, 2], watermark: [3, 4], era: [5, 6] };
  assert.ok(scoreOf(sim, at, { kind: "image", historic: true }).offBy > 0);
  assert.ok(scoreOf(sim, { ...at, off: offForArchive(off) }, { kind: "image", historic: true }).offBy < 0);
});

test("an own-word line keeps stock that does not name the film's subject; a named line still refuses it", () => {
  const c = { id: "px1", source: "pixabay", previewUrl: "https://cdn.pixabay.com/x.jpg", mediaType: "video", title: "irrigation canal water farm field", width: 1920, height: 1080, rights: { allowed: true, licenseId: "PIXABAY" } };
  const base = { heard: "It would store spring snowmelt for irrigation.", named: true, names: ["Teton Dam"], queries: ["Teton Dam", "Teton Dam irrigation canal"] };
  const why = {};
  assert.equal(capCandidates([c], base, {}, 60, why).length, 0);
  assert.equal(why["stock, not about the name"], 1);
  assert.equal(capCandidates([c], { ...base, ownLine: true, stockQueries: ["irrigation canal"] }, {}, 60).length, 1);
  assert.equal(eyeSubject({ ...base, ownLine: true, stockQueries: ["irrigation canal"] }, "dam"), "irrigation canal");
});

test("second choice: a shot whose candidates are all on screen elsewhere takes its own best again, outside 60 s and under 3 uses", async () => {
  const { secondChoice } = await import("./rerank.mjs");
  const a = { c: { id: "a" }, total: 2 }, b = { c: { id: "b" }, total: 1 };
  const plan = [{ s: { start: 0 }, ranked: [a, b] }, { s: { start: 10 }, ranked: [b] }, { s: { start: 30 }, ranked: [a] }, { s: { start: 100 }, ranked: [b, a] }];
  const out = secondChoice(plan, [a, b, null, null]);
  assert.equal(out[2], null, "a is on screen 30 s earlier");
  assert.equal(out[3]?.c.id, "a", "the best of its own, outside 60 s");
  const many = Array.from({ length: 5 }, (_, i) => ({ s: { start: i * 100 }, ranked: [a] }));
  assert.equal(secondChoice(many, [a, null, null, null, null]).filter(Boolean).length, 3, "at most 3 uses");
});

test("story place: a flood photograph on the planning lines pays, the same photograph on the flood lines does not", async () => {
  const { storyAway } = await import("./rerank.mjs");
  const line = (start, text) => ({ start, end: start + 5, words: new Set(text.toLowerCase().split(/\W+/).filter((w) => w.length >= 4).map((w) => w.replace(/(?:ing|ed|es|s)$/, ""))) });
  const spoken = [line(0, "Engineers planned the dam for irrigation"), line(40, "Farmers waited for water"), line(300, "The flood raced down the valley"), line(310, "The flood destroyed towns")];
  assert.deepEqual(storyAway("2091 Teton Flood", { start: 0, end: 5 }, spoken), ["flood"]);
  assert.deepEqual(storyAway("2091 Teton Flood", { start: 305, end: 310 }, spoken), []);
  assert.deepEqual(storyAway("irrigation canal", { start: 0, end: 5 }, spoken), []);
});

test("the cap spreads the film: a picture three earlier shots hold goes behind a shot's fresh candidates", () => {
  const mk = (id, title) => ({ id, source: "wikimedia", previewUrl: `https://x/${id}.jpg`, mediaType: "image", title, width: 2000, height: 1200, rights: { allowed: true, licenseId: "CC0-1.0" } });
  const list = [mk("a", "dam canyon river"), mk("b", "canyon")];
  const shot = { heard: "the dam in the canyon", queries: ["dam canyon river"] };
  assert.equal(capCandidates(list, shot, {}, 1)[0].id, "a");
  assert.equal(capCandidates(list, shot, {}, 1, null, new Map([["a", 3]]))[0].id, "b");
});

test("a black-and-white picture reads as grey by its chroma, a colour one does not", async () => {
  const { isGrey } = await import("./rerank.mjs");
  assert.equal(isGrey([0, 0.01, 0.5]), true);
  assert.equal(isGrey([200, 0.18, 0.5]), false);
  assert.equal(isGrey(null), false);
});

test("chooseSequence: a bank copy of a picture already on screen is not picked again (engine/src/picture-identity.mjs)", () => {
  const commons = { id: "wikimedia:1", title: "2176 Teton Dam Flood 1976 (7006616533)", sourcePageUrl: "https://commons.wikimedia.org/wiki/File:2176_Teton_Dam_Flood_1976_(7006616533).jpg" };
  const bank = { id: "topic-bank:teton-dam:d087", title: "2176 Teton Dam Flood 1976", sourcePageUrl: "https://www.flickr.com/photos/idahofalls/7006616533/" };
  const other = { id: "nara:2", title: "Rexburg under water, June 1976", sourcePageUrl: "https://catalog.archives.gov/id/2" };
  const picks = chooseSequence([
    { start: 0, ranked: [{ c: commons, total: 0.9 }] },
    { start: 900, ranked: [{ c: bank, total: 0.95 }, { c: other, total: 0.5 }] },
  ]);
  assert.deepEqual(picks.map((p) => p?.c.id), ["wikimedia:1", "nara:2"]);
});

test("chooseSequence: borrowed pictures stop at BORROWED.max a film; free ones go on", () => {
  const shots = Array.from({ length: 7 }, (_, i) => ({ start: i * 700, ranked: [
    { c: { id: `news:${i}`, source: "news-photo", title: `news ${i}` }, total: 2 },
    { c: { id: `free:${i}`, source: "wikimedia", title: `free ${i}` }, total: 1 },
  ] }));
  const picks = chooseSequence(shots);
  assert.equal(picks.filter((p) => isBorrowed(p?.c)).length, BORROWED.max);
  assert.deepEqual(picks.slice(BORROWED.max).map((p) => p?.c.source), ["wikimedia", "wikimedia", "wikimedia"]);
});

test("cross-shot pictures must fit the receiving line, including each of its prompts", async () => {
  const { lineCandidates } = await import("./rerank.mjs");
  const local = { id: "local", title: "local metadata" };
  const pool = ["local", "leak", "collapse", "unseen", "weak"].map(id => ({ id }));
  const sim = { local: [.3,.3,.3], leak: [.38,.1,.1], collapse: [.1,.2,.3], weak: [.1,.3,.19] };
  assert.deepEqual(lineCandidates([local], pool, sim, [1,2]), [local, pool[2]]);
  assert.deepEqual(lineCandidates([local], pool, sim, [0]), [local, pool[1]]);
});

test("synthetic tunnels cannot illustrate a breach, real tunnels remain eligible", () => {
  for (const title of ["neon-tunnel", "loop, tunnel, techno", "tunnel, purple, neon", "particles, beautiful wallpaper, tunnel", "Wormhole", "Kaleidoscope", "abstract background"]) {
    assert.equal(notFootage(title, [title]), "not footage");
  }
  assert.equal(notFootage("Diversion tunnel under construction", []), "");
});

test("a flexible shot leaves the only later match for the collapse", () => {
  const shared = { c: { id: "collapse" }, total: 5 };
  const wide = { c: { id: "wide" }, total: 4 };
  const picks = chooseSequence([{ start: 0, ranked: [shared, wide] }, { start: 681, ranked: [shared] }]);
  assert.deepEqual(picks.map(x => x.c.id), ["wide", "collapse"]);
});

test("second choices respect future visual twins and the whole-film news cap", async () => {
  const { secondChoice } = await import("./rerank.mjs");
  const news = Array.from({ length: BORROWED.max }, (_, i) => ({ c: { id: String(i), source: "news-photo" }, total: 2 }));
  const twin = { c: { id: "copy" }, phash: "fffffffffffffff0", total: 4 };
  const clean = { c: { id: "clean" }, total: 1, score: { relevance: .31 } };
  const chosen = [null, { c: { id: "original" }, phash: "ffffffffffffffff" }, ...news];
  const plan = chosen.map((_, i) => ({ s: { start: i * 10 }, ranked: [twin, { c: { id: "extra", source: "news-photo" }, total: 3 }, clean] }));
  assert.equal(secondChoice(plan, chosen)[0], clean);
});

test("the batch 4 Teton film's screen-saver loops and tulips are refused; a real tunnel, dam or an asked-for galaxy is not", () => {
  const q = ["Teton Dam seepage water"];
  for (const t of ["cosmic tunnel, wormhole, portal, nebula", "tunnel, beautiful wallpaper, passage, web", "tunnel, stars, light, nebula, spiritual, freedom", "science fiction, futuristic, space base", "tulip, flowers, petal, soil", "grapevine, vineyard, soil, rocky soil"]) assert.equal(notFootage(t, q), "not footage", t);
  for (const t of ["dam, spillway, reservoir, drought", "tunnel, railway, train, concrete, construction", "river, flood, muddy-water, rapid"]) assert.equal(notFootage(t, q), "", t);
  assert.equal(notFootage("galaxy, stars, space", ["Hubble galaxy photograph"]), "", "a film that asks for a galaxy gets it");
  assert.equal(notFootage("Tulip fields after the Teton flood", q, true), "", "an archive's own record is never judged by these tags");
});

test("a shot nothing fits takes the nearest on-topic picture of the whole film, once, before a card", () => {
  const row = (/** @type {string} */ id, fit = 0) => ({ c: { id, title: id, source: "topic-bank" }, total: 0, fit, score: {}, phash: null });
  const plan = [[row("dam", 0.18), row("crew", 0.2)], [row("dam", 0.24)], [row("fits", 0.24)], []].map((near, i) => ({ s: { id: `S${i}`, start: i * 30 }, ranked: [], near }));
  const got = nearChoice(plan, [null, null, null, null]).map((x) => x?.c.id ?? null);
  assert.deepEqual(got, ["crew", "dam", "fits", null], "the dam goes to the line it fits best, not to the first shot that asks");
  const kept = nearChoice(plan, [row("fits"), null, null, null]).map((x) => x?.c.id ?? null);
  assert.deepEqual(kept, ["fits", "dam", null, null], "a fitting picture stays, and is not shown again under another line");
});

test("stock from another country, the seaside or a pet stays out unless the film speaks of it", () => {
  const us = { country: "United States" };
  assert.equal(namesOtherCountry("netherlands, afsluitdijk, dam, water", us), "Netherlands");
  assert.equal(namesOtherCountry("Tenerife, Canary Islands, coast", us), "Canary Islands");
  assert.equal(namesOtherCountry("dam, Glen Canyon Dam, Colorado River", us), "");
  const dam = "The dam held the reservoir above the canyon.";
  assert.equal(neverSaid("coastal cliff, ocean, drone", dam), "never said");
  assert.equal(neverSaid("rabbit, digging, sand", dam), "never said");
  assert.equal(neverSaid("river, dam, spillway", dam), "");
  assert.equal(neverSaid("ocean, wave, rocky shore", "The ferry left the harbour at dawn."), "");
});

test("a line says the event's name by its own word, not by its kind", () => {
  assert.equal(saysName("The Teton Dam was 305 feet tall.", ["Teton dam"]), true);
  assert.equal(saysName("A few minutes before noon, the dam gave way.", ["Teton dam"]), false);
});

test("the stock library is asked the line's own words, never the event's name glued to them", () => {
  const own = { named: true, nameCount: 1, queries: ["Teton dam", "Teton dam cracked rock"], names: ["Teton dam"], ownLine: true, stockQueries: ["cracked rock", "lava flow"], moods: ["cracked rock", "lava flow"] };
  const stock = shotSearches(own, { country: "United States" }, true).filter((x) => x.group === "stock" && x.kind === "video").map((x) => x.query);
  assert.deepEqual(stock, ["cracked rock", "lava flow"]);
  assert.deepEqual(stockAsks({ moods: ["a", "b", "c"] }), ["a", "b"], "a line the archives serve asks two");
  assert.equal(stockAsks({ queries: ["lighthouse night"] }), null, "no bare words: the old way");
});

test("the eyes also look at the pictures the fill put in, and a refused one gives way only to one they accept", async () => {
  const { lookAtFills } = await import("./rerank.mjs");
  const row = (/** @type {string} */ id, fit = 0.3) => ({ c: { id, title: id }, total: fit, fit });
  const shot = (/** @type {string} */ id, /** @type {number} */ start, /** @type {any[]} */ near) => ({ s: { id, start, sentence: `line ${id}` }, ranked: [], near });
  const bad = row("bad"), good = row("good", 0.2), lone = row("lone"), seen = row("seen"), worse = row("worse"), poor = row("poor", 0.1);
  const plan = [shot("A", 0, [bad, good]), shot("B", 5, [lone]), shot("C", 10, [seen]), shot("D", 15, [worse, poor]), shot("E", 20, [])];
  /** @type {string[]} */
  const asked = [];
  const judge = async (/** @type {any} */ _p, /** @type {any} */ x) => { if (x.c.id === "seen") return null; asked.push(x.c.id); return { fits: x.c.id === "good" }; };
  const r = await lookAtFills(plan, [bad, lone, seen, worse, null], { judge, over: () => false, floorSeconds: 600, limit: 2 });
  assert.deepEqual(r.chosen.map((x) => x?.c.id ?? null), ["good", "lone", "seen", "worse", null], "swapped only for an accepted one, never emptied");
  assert.deepEqual(asked, ["bad", "good", "lone", "worse", "poor"]);
  assert.deepEqual([r.looked, r.refused, r.swapped, r.left], [5, 3, 1, 0]);
  // Out of time: nothing is asked, nothing changes, and the shots not reached are counted.
  const late = await lookAtFills(plan, [bad, lone, null, null, null], { judge: async () => { throw new Error("not asked"); }, over: () => true });
  assert.deepEqual([late.left, late.looked, late.chosen[0]], [2, 0, bad]);
});

test("the eyes have time for every shot of a long film, and a picture is fetched once, ahead of them", async () => {
  const { lookBudgetMs, pictureAhead } = await import("./rerank.mjs");
  assert.equal(lookBudgetMs(60), 12 * 60_000, "a short film keeps the old 12 minutes");
  // Old River: 390 pictures and 13 re-picks at 4.3 s a look.
  assert.ok(lookBudgetMs(535) > 403 * 4300);
  assert.ok(lookBudgetMs(311) > 20 * 60_000 + 311 * 4300, "the reading by words and a look at every shot both fit (Deepwater)");
  assert.equal(lookBudgetMs(535, { ZUPONA_LOOK_BUDGET_MS: "5000" }), 5000);
  /** @type {string[]} */
  const got = [];
  const small = pictureAhead(async (url) => { got.push(url); if (url === "bad") throw new Error("gone"); return `small ${url}`; }, 2);
  const list = ["a", "b", "bad", "c", "a"].map((x) => ({ id: x, previewUrl: x }));
  await small.fetchAhead(list, () => false);
  assert.deepEqual(got, ["a", "b", "bad", "c"]);
  assert.equal(await small.of(list[1]), "small b");
  await small.fetchAhead([{ id: "late", previewUrl: "late" }], () => true);
  assert.deepEqual(got, ["a", "b", "bad", "c"], "out of time: nothing more is fetched");
});

test("a bank's hand-picked clip takes only a shot it can fill; other clips are as before", async () => {
  const { shortHandClip } = await import("./rerank.mjs");
  const hand = { id: "topic-bank:deepwater-horizon:dwh-clip-day-close", mediaType: "video", durationSeconds: 5 };
  assert.equal(shortHandClip(hand, 5.4), "");
  assert.equal(shortHandClip(hand, 6), "shorter than the shot");
  assert.equal(shortHandClip({ ...hand, id: "topic-bank:deepwater-horizon:other" }, 9), "");
});

test("A picture near to every line loses to the one that is near to this line", () => {
  const lines = [{ key: 0, vector: [1, 0, 0] }, { key: 1, vector: [0, 1, 0] }];
  const fit = lineFit({ lines, pictures: [{ id: "everything", shown: [0.7, 0.7, 0], told: [0.7, 0.7, 0] }, { id: "first", shown: [0.6, 0, 0.8], told: [0.6, 0, 0.8] }] });
  assert.ok(fit.get(0).get("first") > fit.get(0).get("everything"));
  assert.ok(fit.get(1).get("everything") > fit.get(1).get("first"));
});

test("cap: a record its own words refuse takes no place under the cap", () => {
  const c = (id, title) => ({ id, title, previewUrl: "https://x/y.jpg", width: 4000, height: 2250, rights: { allowed: true, licenseId: "PUBLIC-DOMAIN" }, source: "loc", mediaType: "image" });
  const list = [...Array.from({ length: 30 }, (_, i) => c(`a${i}`, "Keokuk lock flood")), c("own", "Old River flood")];
  const why = {};
  const kept = capCandidates(list, { sentence: "The flood came.", queries: ["flood"] }, {}, 5, why, null, (x) => (/Keokuk/.test(x.title) ? "another subject" : ""));
  assert.deepEqual(kept.map((x) => x.id), ["own"]);
  assert.equal(why["another subject"], 30);
});

test("chooseSequence: one of the event's own pictures returns once after 90 s rather than give a line to a report page", () => {
  const shot = (start, ...ids) => ({ start, ranked: ids.map(([id, title, total]) => ({ c: { id, title, source: "topic-bank" }, total })) });
  const photo = ["a", "The walkway after the fall", 9], page = ["p", "Figure 5.3", 5];
  const ids = (rows) => rows.map((x) => x?.c.id ?? null);
  assert.deepEqual(ids(chooseSequence([shot(0, photo), shot(100, photo, page)], 600)), ["a", "a"]);
  assert.deepEqual(ids(chooseSequence([shot(0, photo), shot(60, photo, page)], 600)), ["a", "p"]);
  assert.deepEqual(ids(chooseSequence([shot(0, photo), shot(100, photo, page), shot(300, photo, page)], 600)), ["a", "a", "p"]);
  assert.deepEqual(ids(chooseSequence([shot(0, photo), shot(100, photo, ["b", "The atrium", 5])], 600)), ["a", "b"]);
  assert.deepEqual(ids(chooseSequence([shot(0, photo), shot(100, photo)], 600)), ["a", null]);
});

test("frameFault: the film's own picture is not refused for its borders; a black one still is", async () => {
  const { frameFault } = await import("./rerank.mjs");
  const tile = (f) => ({ gray: Buffer.from(Array.from({ length: 64 * 36 }, (_, i) => f(i % 64, Math.floor(i / 64)))).toString("base64") });
  const boxed = tile((x, y) => (x < 12 || x >= 52 ? 0 : 60 + ((x * 7 + y * 13) % 120)));
  assert.match(frameFault(boxed), /^frame: fills/);
  assert.equal(frameFault(boxed, { own: true }), "");
  assert.equal(frameFault(tile(() => 0), { own: true }), "frame: black");
});

test("refusalSampler keeps a picture to look at for the reasons a count cannot judge", async () => {
  const { refusalSampler } = await import("./rerank.mjs");
  const x = refusalSampler(2), c = (n) => ({ title: `t${n}`, previewUrl: `u${n}` });
  x.add("too small", { id: "a" }, c(1));
  x.add("off-world", { id: "a", sentence: "The dam broke." }, c(1));
  x.add("off-world", { id: "a" }, c(2));
  x.add("off-world", { id: "b" }, c(1));
  x.add("off-world", { id: "b" }, c(2));
  x.add("off-world", { id: "c" }, c(3));
  assert.deepEqual(x.rows.map((r) => [r.shot, r.title]), [["a", "t1"], ["b", "t2"]]);
  assert.equal(x.rows[0].line, "The dam broke.");
});
