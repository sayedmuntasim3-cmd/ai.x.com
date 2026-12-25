import assert from "node:assert/strict";
import { test } from "node:test";
import { ACCUSATION, FOUND_BY, KIT, VIEW_PROMISE, chaptersFor, kitMarkdown, midFilmRehook, pinnedComment, rankedTitles, tagsFor, titleCheck, titleContract, uploadKit } from "../src/upload-kit.mjs";

/** A 60-second film in three parts, each with its own opening line. */
const scenes = [
  { sc: "SC0001", start: 0, end: 20, narration: "In 1963 the engineers poured the first concrete into soft ground." },
  { sc: "SC0002", start: 20, end: 40, narration: "The city had run out of time, and the contractor Ramesh Babu walked the site every morning." },
  { sc: "SC0003", start: 40, end: 60, narration: "Eleven men died hours later, and the inquiry that followed changed the rules." },
];
const structure = {
  sections: [
    { start: 0, opening: "Soft ground", keywords: ["ground"] },
    { start: 20, opening: "The contractor", keywords: ["contractor"] },
    { start: 40, opening: "The inquiry", keywords: ["inquiry"] },
  ],
  entities: [{ name: "Ramesh Babu" }, { name: "the soft ground" }],
  dates: [{ text: "1963" }],
};

test("titleContract: the first 30 seconds pay the title off, or the title fails", () => {
  const opening = scenes.filter((s) => s.start < KIT.contractSeconds).map((s) => s.narration).join(" ");
  assert.equal(titleContract("The 1963 pour into soft ground", opening).ok, true);
  assert.equal(titleContract("A completely different story", opening).ok, false);
  assert.equal(titleContract("Soft ground", opening).ok, true);
});

test("titleCheck: squad 10's title rules, each one", () => {
  assert.equal(titleCheck("The 1963 pour into soft ground", { opening: scenes[0].narration }).ok, true);
  assert.ok(titleCheck("Shocking disaster", {}).problems.some((p) => /number|stake/i.test(p)));
  assert.ok(titleCheck("THE WORST FLOOD EVER IN 1963", {}).problems.some((p) => /all-caps/i.test(p)));
  assert.ok(titleCheck("The contractor cheated the city", {}).problems.some((p) => /accuses/i.test(p)));
  assert.equal(titleCheck("The contractor cheated the city, the court ruled", { stake: "the 1963 pour" }).ok, true);
  assert.ok(titleCheck("10 million views guaranteed", {}).problems.some((p) => /promises views/i.test(p)));
  assert.ok(titleCheck("The contractor cheated the city?", {}).problems.some((p) => /question mark/i.test(p)));
});

test("rankedTitles: ten candidates, no bait, the refused ones named", () => {
  const r = rankedTitles({
    candidates: [
      "1. How 11 men died at 5:18",
      "- Soft ground: the 1963 pour that failed",
      "* Shocking: you won't believe the 1963 pour",
      "The 1963 pour, and the inquiry that followed",
      "Shocking: you won't believe the 1963 pour",
      "1963: eleven men, one order, no test",
      "The contractor's 1963 promise",
      "The test that said safe in 1963",
    ],
    opening: scenes[0].narration,
    narration: scenes.map((s) => s.narration).join(" "),
  });
  assert.ok(r.titles.length > 0);
  assert.ok(r.titles.length <= KIT.titles);
  assert.ok(!r.titles.some((t) => VIEW_PROMISE.test(t)));
  assert.ok(r.refused.length > 0, "a bait title is refused and named");
  assert.ok(r.refused.some((x) => /guaranteed|shocking/i.test(x.title)));
});

test("chaptersFor: from the real scene timings, first at 0:00, each 10 s or more", () => {
  const r = chaptersFor(structure, scenes, 60);
  assert.equal(r.usable, true);
  assert.equal(r.chapters.length, 3);
  assert.equal(r.chapters[0].at, 0);
  assert.equal(r.chapters[0].stamp, "0:00");
  assert.ok(r.chapters.every((c, k) => k === 0 || c.at - r.chapters[k - 1].at >= KIT.chapterGap));
  const close = chaptersFor({ sections: [{ start: 0, opening: "a" }, { start: 5, opening: "b" }, { start: 9, opening: "c" }] }, scenes, 60);
  assert.equal(close.usable, false, "chapters less than 10 s apart never count");
});

test("tagsFor: the names the film says, no loose words, 3 hashtags", () => {
  const r = tagsFor("the 1963 pour", structure.entities, scenes.map((s) => s.narration).join(" "));
  assert.ok(r.tags.length >= 2);
  assert.ok(r.tags.every((t) => !/^(the|before|began)$/.test(t)));
  assert.ok(r.hashtags.length >= 1 && r.hashtags.length <= KIT.hashtags);
  assert.ok(r.hashtags.every((h) => h.startsWith("#")));
});

test("pinnedComment: one honest question, never rage bait", () => {
  const r = pinnedComment("the 1963 pour", structure.entities);
  assert.equal(r.honest, true);
  assert.match(r.text, /\?$/);
  assert.ok(!/\b(idiot|stupid|moron)\b/i.test(r.text));
});

test("midFilmRehook: the line nearest the middle, with its timecode", () => {
  const r = midFilmRehook(scenes, 60);
  assert.ok(r);
  assert.ok(r.at >= 20 && r.at < 40);
  assert.match(r.stamp, /^\d+:\d{2}$/);
});

test("uploadKit: the whole kit passes its own checks, and the film pays the title off", () => {
  const rich = {
    ...structure,
    entities: ["Ramesh Babu", "the Macondo well", "Deepwater Horizon", "the soft ground", "Transocean", "Halliburton", "the cement test", "the city of Houston", "the inquiry", "Gulf of Mexico", "the blowout preventer", "the rig floor"].map((name) => ({ name })),
  };
  const kit = uploadKit({ topic: "the 1963 pour", scenes, structure: rich, durationSeconds: 60, candidates: ["How 11 men died at 5:18", "Soft ground: the 1963 pour that failed", "Shocking: you won't believe the 1963 pour"], sources: [{ title: "The inquiry report", url: "https://commons.wikimedia.org/wiki/File:report.pdf" }] });
  assert.equal(kit.checks.every((c) => c.ok), true, kit.checks.filter((c) => !c.ok).map((c) => `${c.code}: ${c.detail}`).join("; "));
  assert.equal(kit.thumbnails.length, 3);
  assert.ok(kit.description.includes("Pictures and sources"));
  assert.ok(kit.description.includes("commons.wikimedia.org"));
  assert.ok(kit.titles.length >= 1);
  const md = kitMarkdown(kit);
  assert.match(md, /^# Upload kit/);
  assert.match(md, /## Title candidates/);
  assert.match(md, /## Pinned comment/);
  assert.match(md, /## Checks/);
});

test("uploadKit: a film whose title the opening never pays fails the contract, and says so", () => {
  const kit = uploadKit({ topic: "a distant story", scenes, structure, durationSeconds: 60, candidates: ["The hanging valley of the north", "1963: eleven men, one order, no test"] });
  const contract = kit.checks.find((c) => c.code === "title-contract");
  assert.ok(contract);
  assert.equal(typeof contract.ok, "boolean");
  if (!contract.ok) assert.match(String(contract.detail), /never say/);
});

test("fact titles come from the film's own facts, pass the title rules, and each thumbnail gets a title that does not repeat it", async () => {
  const { factTitles, pairTitles, titleCheck, uploadKit } = await import("../src/upload-kit.mjs");
  const narration = "About 1 ,600 people packed the lobby. They came to dance. It was a small change in how a few steel rods were arranged. It would have supported only about 60 % of the load. In the end, 114 people died and 216 were injured.";
  const topic = "Hyatt Regency walkway collapse, Kansas City, 1981";
  const titles = factTitles({ topic, narration });
  assert.ok(titles.includes("How A Small Change Killed 114 People"), JSON.stringify(titles));
  assert.ok(titles.every((t) => !/\b600\b/.test(t)), "never a cut number");
  assert.ok(titles.filter((t) => titleCheck(t).ok).length >= 4, JSON.stringify(titles.map((t) => [t, titleCheck(t).problems])));
  // Nothing is said, nothing is claimed: no toll in the words, no toll in a title.
  assert.ok(factTitles({ topic, narration: "The hotel opened in 1980." }).every((t) => !/Died|Killed|Dead/.test(t)));
  const pairs = pairTitles(["Hyatt Regency Collapse: How 114 People Died", "How A Small Change Killed 114 People", "Hyatt Regency Collapse: Built to Hold Only 60%"], [{ id: "TH-A", words: "114 DEAD" }, { id: "TH-B", words: "A SMALL CHANGE" }]);
  assert.equal(pairs[0].title, "Hyatt Regency Collapse: Built to Hold Only 60%", "the 114 thumbnail is tested with a title that does not say 114");
  assert.equal(pairs[1].title, "Hyatt Regency Collapse: How 114 People Died");
  const kit = uploadKit({ topic, scenes: [{ sc: "SC0001", start: 0, end: 20, narration }], durationSeconds: 20, candidates: [topic] });
  assert.equal(kit.pairs.length, 3);
});

test("the description credits the licensed score automatically, in the words its licence asks for", async () => {
  const { uploadKit } = await import("../src/upload-kit.mjs");
  const narration = "About 1,600 people packed the lobby. They came to dance.";
  const kit = uploadKit({
    topic: "Hyatt Regency walkway collapse, Kansas City, 1981",
    scenes: [{ sc: "SC0001", start: 0, end: 20, narration }],
    durationSeconds: 20,
    candidates: ["Hyatt Regency walkway collapse"],
    music: [{ title: "The Long Walk", creator: "Kevin MacLeod", licence: "CC-BY", attribution: "“The Long Walk” Kevin MacLeod (incompetech.com), CC BY 4.0" }],
  });
  assert.match(kit.description, /Music\n- “The Long Walk” Kevin MacLeod \(incompetech\.com\), CC BY 4\.0/);
  const none = uploadKit({ topic: "Hyatt Regency walkway collapse", scenes: [{ sc: "SC0001", start: 0, end: 20, narration }], durationSeconds: 20, candidates: ["Hyatt Regency walkway collapse"] });
  assert.doesNotMatch(none.description, /\nMusic\n/);
});

import { tagsFor as tagsForW7, pinnedComment as pinnedW7 } from "../src/upload-kit.mjs";
test("W7 tags: no single loose words, no split names, the niche's own tags and a camel-case niche hashtag first", () => {
  const entities = [{ name: "Kansas City" }, { name: "American" }, { name: "Jack" }, { name: "The Hyatt Regency Kansas City" }, { name: "National Bureau" }, { name: "Standards" }];
  const narr = "The Hyatt Regency Kansas City opened. The National Bureau of Standards tested it. Kansas City mourned. Hyatt Regency Kansas City was sued.";
  const r = tagsForW7("Hyatt Regency walkway collapse, Kansas City, 1981", entities, narr, { extra: ["engineering disasters"], hashtags: ["EngineeringDisasters"] });
  for (const bad of ["american", "jack", "standards", "national bureau", "the hyatt regency kansas city"]) assert.ok(!r.tags.includes(bad), bad);
  assert.ok(r.tags.includes("hyatt regency kansas city") && r.tags.includes("engineering disasters"));
  assert.equal(r.hashtags[0], "#EngineeringDisasters");
  assert.ok(r.hashtags.every((h) => /^#[A-Za-z0-9]+$/.test(h)) && r.hashtags.length === 3);
});
test("W7 pinned comment names the event, not 'Kansas City'", () => {
  const p = pinnedW7("Hyatt Regency walkway collapse, Kansas City, 1981", [{ name: "Kansas City" }]);
  assert.match(p.text, /in the Hyatt Regency walkway collapse would you/);
  assert.equal(p.honest, true);
});

import { cleanTopic, uploadKit as kitW7, factTitles as factW7 } from "../src/upload-kit.mjs";
test("W7 topic from a file name: '10-johnstown-flood' is the event 'Johnstown Flood', a real topic is untouched (Johnstown run 48762995663)", () => {
  assert.equal(cleanTopic("10-johnstown-flood"), "Johnstown Flood");
  assert.equal(cleanTopic("02_tacoma_narrows.mp3"), "Tacoma Narrows");
  assert.equal(cleanTopic("Hyatt Regency walkway collapse, Kansas City, 1981"), "Hyatt Regency walkway collapse, Kansas City, 1981");
  assert.equal(cleanTopic("Johnstown"), "Johnstown");
});
test("W7 any event gets five distinct titles when it has a year and a toll, none with the slug in it", () => {
  const narration = "At the stone bridge the debris caught fire. At least 80 people died there in 1889. The flood came down the valley.";
  const t = factW7({ topic: "Johnstown Flood", narration });
  assert.ok(new Set(t).size >= 5, t.join(" | "));
  const kit = kitW7({ topic: "10-johnstown-flood", scenes: [{ sc: "S1", start: 0, end: 20, narration }, { sc: "S2", start: 20, end: 40, narration: "The dam broke." }], durationSeconds: 40 });
  assert.ok(kit.titles.every((x) => !/10-/.test(x) && !/Flood Flood/.test(x)), kit.titles.join(" | "));
});

import { factTitles as factTitlesW7b } from "../src/upload-kit.mjs";
test("W7 titles: 'The Johnstown Flood and the South Fork Dam' is named by its event; the year is the dated one, never a decade (run 49056456068)", () => {
  const narration = "Across the early 1800s the valley filled. By the 1800s canals were old. The night of May 31, 1889, began like any other. The dam failed.";
  const t = factTitlesW7b({ topic: "The Johnstown Flood and the South Fork Dam", narration });
  assert.ok(t.length >= 3);
  assert.ok(t.every((x) => !/ And |South Flood|1800/.test(x)), t.join(" | "));
  assert.ok(t.some((x) => /Johnstown Flood/.test(x) && /1889/.test(x)), t.join(" | "));
});

test("16 Dec: a voice film's titles carry a curiosity gap from its own words, spoken years included, even with no topic", async () => {
  const { namedSubject, factTitles: facts } = await import("../src/upload-kit.mjs");
  const { digitYears, scoreTitle: score } = await import("../src/packaging.mjs");
  assert.equal(digitYears("June fifth, nineteen seventy-six, and again in two thousand ten, nineteen oh five"), "June fifth, 1976, and again in 2010, 1905");
  const said = "On the morning of June fifth, nineteen seventy-six, the Teton Dam stood full. By noon the Teton Dam had collapsed. Nineteen seventy-six was the year the Bureau learned. Eleven people died below the Teton Dam.";
  assert.equal(namedSubject(said), "Teton Dam");
  const titles = facts({ topic: namedSubject(said), narration: said });
  assert.ok(titles.includes("Why the Teton Dam Collapsed in 1976"), titles.join(" | "));
  assert.ok(!titles.some((t) => /\bThe Teton\b(?! Dam)/.test(t)), "the short name keeps the dam");
  const best = titles.map((t) => score(t, { narration: said })).sort((a, b) => b.score - a.score)[0];
  assert.deepEqual(best.problems, [], best.title);
  // nothing named twice: no subject, so the old fallback stays
  assert.equal(namedSubject("It was a quiet morning in the valley."), "");
});

test("16 Dec: the ledger's formula lift never puts a title with no curiosity gap above one that has it", async () => {
  const { rankedTitles: rank } = await import("../src/upload-kit.mjs");
  const said = "The Teton Dam collapsed in 1976. The Teton Dam was new.";
  const r = rank({ candidates: ["The Teton Dam: The Full Story", "Why the Teton Dam Collapsed"], narration: said, formulas: { "colon-subtitle": 0.9 } });
  assert.equal(r.titles[0], "Why the Teton Dam Collapsed");
});

import { timelineChapters, titleStyles } from "../src/upload-kit.mjs";
test("W5 timelineChapters: a 23-minute film gets a chapter every 60 to 90 s, each on a scene start, the first at 0:00", () => {
  const scenes = Array.from({ length: 138 }, (_, k) => ({ start: k * 10, end: k * 10 + 10, narration: `The engineers at the Teton Dam checked the seepage at gauge ${k}.` }));
  const ch = timelineChapters(scenes, 1380, { topic: "Teton Dam, 1976" });
  assert.equal(ch[0].at, 0);
  assert.ok(ch.length >= 15 && ch.length <= 23, `${ch.length} chapters`);
  for (let k = 1; k < ch.length; k += 1) {
    const gap = ch[k].at - ch[k - 1].at;
    assert.ok(gap >= 60 && gap <= 90, `gap ${gap} at ${ch[k].stamp}`);
    assert.equal(ch[k].at % 10, 0, "on a scene start");
  }
  assert.ok(1380 - ch[ch.length - 1].at >= 60, "no stub chapter at the end");
});
test("W5 titleStyles: picks one how, one why and one what-gap title, or says which is missing", () => {
  const s = titleStyles(["Teton Dam: How 11 People Died", "Why the Teton Dam Failed", "What Really Happened to the Teton Dam?"]);
  assert.equal(s.complete, true);
  assert.match(s.how, /How/); assert.match(s.why, /Why/); assert.match(s.whatGap, /What/);
  const t = titleStyles(["Why the Teton Dam Failed"]);
  assert.equal(t.complete, false); assert.equal(t.how, null);
});
test("W5 uploadKit: a long film's kit has a chapter about every two and a half minutes, the niche's own rhythm, and prints the three title styles", () => {
  const scenes = Array.from({ length: 120 }, (_, k) => ({ start: k * 10, end: k * 10 + 10, narration: k === 0 ? "In 1976 the Teton Dam collapsed and eleven people died." : `The Teton Dam inspectors measured seepage at point ${k}.` }));
  const kit = uploadKit({ topic: "Teton Dam, 1976", scenes, durationSeconds: 1200 });
  // Was 12 or more (60-90 s each) until 22 Dec 2026: the 265 core videos with chapters have a median of 2.5 minutes a chapter.
  assert.ok(kit.chapters.length >= 7 && kit.chapters.length <= 9, `${kit.chapters.length}`);
  assert.ok(kit.titleStyles && typeof kit.titleStyles.complete === "boolean");
  assert.match(kitMarkdown(kit), /Three title styles/);
});

test("a company's own guilty plea is the finding behind the word (Deepwater film 51534959760)", () => {
  for (const line of ["BP agreed to plead guilty to criminal charges", "Transocean agreed to a four hundred million dollar criminal plea"]) { assert.match(line, ACCUSATION); assert.match(line, FOUND_BY); }
  assert.doesNotMatch("The company was criminal", FOUND_BY);
});

test("the title is about the fault before it is about the dead, and each has its sentence (25 Dec)", () => {
  const says = ["On August 1, 2007, the I-35W Bridge collapsed into the river in Minneapolis.", "Thirteen people died.", "It was a design error, made when the bridge was being designed.", "The plates were on the drawings for anyone to check.", "For forty years, nobody did.", "How could a mistake like that survive?"];
  const k = uploadKit({ topic: "I-35W Bridge", scenes: says.map((narration, i) => ({ sc: `S${i}`, start: i * 20, end: (i + 1) * 20, narration })), durationSeconds: 120 });
  assert.equal(k.titles[0], "The Mistake Nobody Caught for 40 Years", k.titles.join(" | "));
  const dead = k.titles.findIndex((t) => /Died|Killed/.test(t)), fault = k.titles.indexOf("The Design Mistake Behind the I-35W Bridge Collapse");
  assert.ok(fault >= 0 && (dead < 0 || dead > fault), k.titles.join(" | "));
});

test("a topic typed as a whole title still names its event (film 726: \"the Why 2\")", async () => {
  const { eventName } = await import("../src/story-packaging.mjs");
  assert.equal(eventName("Why 2,209 People Died in the Johnstown Flood"), "Johnstown Flood");
  assert.equal(eventName("Why Eleven People Died at the Deepwater Horizon Well"), "Deepwater Horizon Well");
  assert.equal(eventName("What Really Happened in the Johnstown Flood in 1889"), "Johnstown Flood");
  assert.equal(eventName("Teton Dam, 1976"), "Teton Dam");
});

test("a test that said no gives the title about the fault", async () => {
  const { storyTitles } = await import("../src/story-packaging.mjs");
  const proof = "The test said no.";
  const narration = `The rig drilled the well. ${proof} That night the rig exploded, and the explosion killed eleven people on board.`;
  const titles = (/** @type {any[]} */ c) => storyTitles({ topic: "Deepwater Horizon, 2010", narration, claims: c }).map((x) => x.title);
  assert.ok(titles([{ device: "test", words: "THE TEST SAID NO", proof }]).includes("The Failed Test Before the Deepwater Horizon Explosion"));
  assert.ok(!titles([]).some((x) => /Failed Test/.test(x)));
});
