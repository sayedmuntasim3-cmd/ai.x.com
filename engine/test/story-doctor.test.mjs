// The story brain, second half: the script doctor (script-doctor.mjs), its report, the browser's fact lookup and the
// packaging read from the story (story-packaging.mjs). Three topics no film was ever made about are the drafts here,
// each with one wrong number put in on purpose.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { brainThrough, doctorParts, doctorScript, doctorWithBrain, guardRewrite, improveByCode, tidyRewrite, DOCTOR_DIMS } from "../src/script-doctor.mjs";
import { doctorMarkdown, flaggedRows } from "../src/doctor-report.mjs";
import { lookupPack } from "../src/fact-lookup.mjs";
import { factCheck } from "../src/fact-check.mjs";
import { measuresIn } from "../src/fact-measures.mjs";
import { sameValue } from "../src/fact-pack.mjs";
import { FLAGGED } from "../src/fact-report.mjs";
import { MESSAGES, say } from "../src/messages.mjs";
import { eventTruth, readable, shortStoryScore, storyChapters, storyTitles, titleIsTrue } from "../src/story-packaging.mjs";
import { uploadKit } from "../src/upload-kit.mjs";

const at = (/** @type {string} */ p) => new URL(p, import.meta.url);
const draft = (/** @type {string} */ slug) => readFile(at(`fixtures/doctor/${slug}.txt`), "utf8");
const pack = async (/** @type {string} */ slug) => JSON.parse(await readFile(at(`../data/fact-packs/${slug}.json`), "utf8"));
const v2 = (/** @type {string} */ f) => readFile(at(`../../docs/voices/v2/${f}`), "utf8");
const flagged = (/** @type {any} */ c) => c.findings.filter((/** @type {any} */ f) => FLAGGED.includes(f.verdict));
/** @param {string} text */
function scenesOf(text) {
  let t = 0;
  return text.split(/\n\s*\n/).filter((p) => p.trim()).map((p, i) => { const n = p.trim().split(/\s+/).length / 2.4; const s = { sc: `SC${String(i + 1).padStart(4, "0")}`, start: t, end: t + n, narration: p.replace(/\s+/g, " ").trim() }; t += n + 0.8; return s; });
}

test("a wrong toll or height planted in a script on a new topic is flagged with the true figure, and nothing else is", async () => {
  for (const [slug, said, truth] of [["quebec-bridge", "fifty-two", /75/], ["vajont-dam", "one hundred and sixty-two metres", /860|262/], ["sampoong-department-store-collapse", "Three hundred and two", /502/]]) {
    const check = factCheck({ pack: await pack(String(slug)), text: await draft(String(slug)) });
    const rows = flagged(check);
    assert.deepEqual(rows.map((/** @type {any} */ f) => f.said), [said], String(slug));
    assert.match(rows[0].found, /** @type {RegExp} */ (truth));
    assert.match(rows[0].source.url, /^https:/);
  }
});

test("the doctor finds what is weak in a flat draft and every note has words in both languages", async () => {
  const text = await draft("sampoong-department-store-collapse");
  const d = doctorScript({ text, topic: "Sampoong Department Store collapse" });
  assert.equal(Object.keys(d.score).length, DOCTOR_DIMS.length);
  const codes = new Set(d.notes.map((n) => n.code));
  for (const c of ["doctor.cold", "doctor.filler", "doctor.lesson"]) assert.ok(codes.has(c), c);
  assert.match(d.peak?.text ?? "", /roof gave way/);
  const source = await readFile(at("../src/script-doctor.mjs"), "utf8");
  for (const code of new Set([...source.matchAll(/"(doctor\.[a-zA-Z]+)"/g)].map((m) => m[1]))) assert.ok(MESSAGES[code], code);
  for (const dim of DOCTOR_DIMS) assert.ok(MESSAGES[`doctor.dim.${dim.id}`], dim.id);
  for (const n of d.notes) for (const lang of /** @type {const} */ (["en", "bn"])) assert.doesNotMatch(say(n, lang), /undefined|NaN/);
});

test("the improved version opens on the failure, keeps his words and says nothing new", async () => {
  const text = await draft("sampoong-department-store-collapse"), topic = "Sampoong Department Store collapse";
  const r = improveByCode({ text, topic }), now = doctorScript({ text: r.text, topic });
  assert.ok((now.total ?? 0) > (doctorScript({ text, topic }).total ?? 0) + 1);
  assert.match(r.text, /^At about five fifty-two in the afternoon the roof gave way\./);
  assert.doesNotMatch(r.text, /By the end of this film|the lesson of Sampoong/);
  const words = new Set(text.toLowerCase().match(/[a-z]+/g));
  assert.deepEqual((r.text.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => !words.has(w)), []);
});

test("the ten finished scripts score no worse after the doctor and gain no flagged fact", async () => {
  /** @type {Record<string, string>} */
  const slugs = { 11: "johnstown-flood", 12: "teton-dam", 13: "oroville-dam", 14: "deepwater-horizon", 15: "silver-bridge", 16: "i-35w-bridge", 17: "st-francis-dam", 18: "champlain-towers", 19: "boston-molasses-flood", 20: "tacoma-narrows" };
  let n = 0;
  for (const f of (await readdir(at("../../docs/voices/v2/"))).filter((x) => x.endsWith(".txt"))) {
    const text = await v2(f), p = await pack(slugs[f.slice(0, 2)]), better = improveByCode({ text, topic: p.subject }).text;
    assert.ok((doctorScript({ text: better }).total ?? 0) >= (doctorScript({ text }).total ?? 0), f);
    const had = new Set(flagged(factCheck({ pack: p, text })).map((/** @type {any} */ x) => x.said));
    assert.deepEqual(flagged(factCheck({ pack: p, text: better })).filter((/** @type {any} */ x) => !had.has(x.said)), [], f);
    n += 1;
  }
  assert.equal(n, 10);
});

test("a line that leans on the one before it is never moved up", async () => {
  // "more than two thousand two hundred of them were dead" speaks of the town, not of the people in the burning pile.
  const r = improveByCode({ text: await v2("11-johnstown-flood-v2.txt"), topic: "Johnstown Flood" });
  assert.equal(r.changes[0].kind, "cold-open");
  assert.match(r.text.split("\n\n")[1], /^At ten minutes past three/);
});

test("a rewrite that invents, loses facts or comes back short is refused", () => {
  const before = "The dam was three hundred and five feet tall. Workers saw muddy water at seven thirty in the morning. Eleven people died.";
  const g = (/** @type {string} */ after) => guardRewrite({ before, after, draft: before });
  assert.equal(g("The dam stood three hundred and five feet tall. At seven thirty in the morning, workers saw muddy water. Eleven people died.").ok, true);
  assert.match(g("The dam was four hundred feet tall. Workers saw muddy water at seven thirty in the morning. Eleven people died.").why, /number/);
  assert.match(g("The dam was three hundred and five feet tall. John Harper saw muddy water at seven thirty in the morning. Eleven people died.").why, /name/);
  assert.match(g("The dam was three hundred and five feet tall. Workers screamed as muddy water came at seven thirty in the morning. Eleven people died.").why, /detail/);
  assert.match(g("Eleven people died.").why, /whole part/);
});

test("a source fact in the wrong scene, a question answered at once and a line said twice are taken out", () => {
  const before = "The flood swept through the town of Wilford first. Houses were lifted off their foundations.\n\nIn Rexburg, logs hit a storage tank, and the water caught fire.";
  const after = "The flood swept through the town of Wilford first. How many houses were lifted off their foundations there? Dozens of houses were lifted off their foundations. The town was gone.\n\nSeepage carved a path through cracked rhyolite, slipping under the grout curtain where open joints remained near the key trench bottom.\n\nIn Rexburg, logs hit a storage tank, and the water caught fire.";
  const r = tidyRewrite({ before, after });
  assert.doesNotMatch(r.text, /rhyolite|How many/);
  assert.match(r.text, /Wilford first[\s\S]*caught fire/);
  assert.equal(tidyRewrite({ before, after: before }).text, before);
});

test("with a brain, only parts that make the whole better are kept, and a brain that stops loses nothing", async () => {
  const text = await v2("12-teton-dam-v2.txt"), topic = "Teton Dam";
  /** @type {string[]} */
  const asks = [];
  const worse = await doctorWithBrain({ text, topic, brain: brainThrough(async (ask) => { asks.push(ask); return "Nothing."; }) });
  assert.equal(asks.length, doctorParts(text).length * 2);
  assert.match(asks[1], /return the whole part/);
  assert.ok(worse.parts.every((p) => !p.changed));
  assert.ok((worse.after.total ?? 0) > (worse.before.total ?? 0));
  const stopped = await doctorWithBrain({ text, topic, brain: brainThrough(async () => { throw new Error("quota"); }) });
  assert.equal(stopped.stopped, "quota");
  assert.equal(stopped.text, worse.text);
});

test("the report reads in both languages, with the flagged fact and its link", async () => {
  const text = await draft("quebec-bridge"), topic = "Quebec Bridge", p = await pack("quebec-bridge");
  const r = await doctorWithBrain({ text, topic }), check = factCheck({ pack: p, text });
  assert.equal(flaggedRows(check).length, 1);
  for (const lang of /** @type {const} */ (["en", "bn"])) {
    const md = doctorMarkdown({ ...r, topic, check, sources: p.sources.length, lang });
    assert.doesNotMatch(md, /undefined|NaN|doctor\./);
    assert.match(md, /\]\(https:/);
    assert.ok(md.endsWith(`${r.text}\n`));
  }
});

test("the studio reads a kept pack, or Wikipedia live for a topic nobody prepared", async () => {
  const kept = await lookupPack({ topic: "The Teton Dam disaster", base: "/facts", fetch: async (u) => ({ ok: true, json: async () => JSON.parse(await readFile(at(u.endsWith("fact-sources.json") ? "../data/fact-sources.json" : `../data/fact-packs/${u.split("/").pop()}`), "utf8")) }) });
  assert.equal(kept.live, false);
  assert.equal(kept.pack.subject, "Teton Dam");
  const live = await lookupPack({ topic: "Tay Bridge disaster", base: "/facts", fetch: async (u) => u.startsWith("/facts") ? { ok: false, status: 404 } : { ok: true, json: async () => (u.includes("list=search") ? { query: { search: [{ title: "Tay Bridge disaster", snippet: "" }] } } : { query: { pages: [{ title: "Tay Bridge disaster", extract: "The Tay Bridge disaster happened during a violent storm on 28 December 1879. The first Tay Rail Bridge collapsed as a train passed over it, killing 75 people on board." }] } }) } });
  assert.equal(live.live, true);
  assert.equal(flagged(factCheck({ pack: live.pack, text: "The Tay Bridge collapsed as a train passed over it, killing 59 people on board." })).length, 1);
  assert.equal((await lookupPack({ topic: "Nowhere Bridge", base: "/facts", fetch: async () => { throw new Error("offline"); } })).error, "offline");
});

test("titles carry the year and the verb the film proves, and each names the line that pays it", async () => {
  const oroville = await v2("13-oroville-dam-v2.txt"), truth = eventTruth("Oroville Dam", oroville);
  assert.equal(truth.year, 2017);
  for (const bad of ["Why the Oroville Dam Collapsed in 1968", "Why the Oroville Dam Collapsed", "What Caused the Oroville Dam of 1968?"]) assert.equal(titleIsTrue(bad, truth), false, bad);
  assert.ok(storyTitles({ topic: "Oroville Dam", narration: oroville }).some((t) => t.title === "Why 190,000 People Fled the Oroville Dam"));
  const teton = storyTitles({ topic: "Teton Dam", narration: await v2("12-teton-dam-v2.txt") });
  assert.equal(teton[0].title, "The Dam That Failed the First Time It Was Filled");
  assert.ok(teton.every((t) => t.pays && t.title.length <= 60));
  const francis = await v2("17-st-francis-dam-v2.txt");
  assert.equal(eventTruth("St. Francis Dam", francis).year, 1928);
  assert.match(storyTitles({ topic: "St. Francis Dam", narration: francis })[0].title, /^He Called the Dam Safe\./);
});

test("the kit of a long film: a true title first, chapters where the story turns, a hook in figures", async () => {
  const text = await v2("12-teton-dam-v2.txt"), scenes = scenesOf(text), total = scenes[scenes.length - 1].end;
  const market = JSON.parse(await readFile(at("../data/niche-market.json"), "utf8"));
  const kit = uploadKit({ topic: "Teton Dam", scenes, market });
  assert.ok([...kit.title].length <= 60);
  assert.ok(kit.shortlist.length === 5 && kit.shortlist.every((/** @type {any} */ t) => titleIsTrue(t.title, eventTruth("Teton Dam", text))));
  assert.equal(kit.chapters[0].at, 0);
  assert.ok(kit.chapters.length >= 7 && kit.chapters.length <= 14, String(kit.chapters.length));
  for (let i = 1; i < kit.chapters.length; i += 1) assert.ok(kit.chapters[i].at - kit.chapters[i - 1].at >= 74);
  assert.equal(new Set(kit.chapters.map((/** @type {any} */ c) => c.title)).size, kit.chapters.length);
  assert.ok(kit.chapters.every((/** @type {any} */ c) => !/^(?:April|September) of/.test(c.title)));
  assert.match(kit.description.split("\n")[1], /\?$/);
  const given = storyChapters(scenes, total, { headings: { 0: "The Last Safe Morning" } });
  assert.equal(given[0].title, "The Last Safe Morning");
});

test("spoken dates and counts read as figures, and a Short needs its moment", () => {
  assert.equal(readable("On June fifth, nineteen seventy-six, two hundred and nine people waited."), "On June 5, 1976, 209 people waited.");
  const moment = ["At eleven fifty-five the crest of the dam sagged and collapsed into the hole.", "Two men had to be pulled out on ropes.", "Nobody was left on the wall."];
  const after = ["Forty years later the settlement was paid to the families.", "Congress passed an act.", "The program closed in January."];
  assert.ok(shortStoryScore(moment) > shortStoryScore(after) + 4);
});

test("a chapter is never named by a flat plan line, a loose pronoun or a bare digit (Teton run 51111500013, as heard)", () => {
  const part = (/** @type {number} */ start, /** @type {string} */ narration) => ({ start, end: start + 100, narration });
  const names = storyChapters([
    part(0, "The project moved forward. The design was an earth filled dam. Water was leaking from the canyon wall and the engineers reported the warning."),
    part(150, "6 of them drowned. Men tried to clear them. Rescue crews searched for the survivors and the victims all night in the mud."),
    part(300, "11 people died. The flood swept the town away and the homes went with it, down to the bare ground of the valley."),
  ], 450).map((c) => c.title);
  assert.equal(names.length, 3);
  for (const n of names) assert.doesNotMatch(n, /moved forward|was an? earth|\bthem\b|^\d/i);
  assert.ok(names.includes("Eleven People Died"), names.join(" | "));
});

test("the real Teton run (51131939625): another thing's 4,000 feet proves nothing, and six drowned is found in the source", () => {
  const m = (/** @type {string} */ s) => measuresIn(s)[0];
  assert.equal(sameValue(m("It would be more than 3,000 feet long."), m("a 4,000 feet long channel")), false);
  assert.equal(sameValue(m("It would be more than 3,000 feet long."), m("a crest length of 3,100 feet")), true);
  const six = measuresIn("Six of the victims died by drowning and two died of heart attacks.");
  assert.deepEqual(six.map((x) => [x.value, x.noun]), [[6, "died"], [2, "died"]]);
});
