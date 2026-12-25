import assert from "node:assert/strict";
import test from "node:test";
import { elsewhere, isDisaster, momentPrompts, momentSources, onRecord, openingMoment, subjectNoun } from "../src/moments.mjs";
import { thumbClaims } from "../src/thumb-claims.mjs";
import { BANK_TOPICS } from "../src/topic-banks.mjs";

const TETON = BANK_TOPICS.find((t) => t.id === "teton-dam");

test("the subject noun comes from the topic, then from the words the film says most", () => {
  assert.equal(subjectNoun("Teton Dam"), "dam");
  assert.equal(subjectNoun("Hyatt Regency walkway collapse, Kansas City, 1981"), "walkway");
  assert.equal(subjectNoun("Champlain Towers South condominium collapse"), "tower");
  assert.equal(subjectNoun("Silver, 1967", "The bridge stood. The bridge swayed. The bridge fell into the river."), "bridge");
  assert.equal(subjectNoun("Something else", ""), "structure");
});

test("a megaproject is asked for its scale, a disaster for its failure", () => {
  assert.equal(isDisaster("Hyatt Regency walkway collapse"), true);
  assert.equal(isDisaster("Hoover Dam", "It was built in five years. It still stands."), false);
  assert.match(momentPrompts("dam", true).yes[0], /collapsing/);
  assert.match(momentPrompts("dam", false).yes.join(" "), /under construction/);
});

test("a picture is the event's only when its own record names it, never because our words do", () => {
  const hoover = { title: "Hoover Dam Construction Equipment", sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Hoover_Dam_Construction_Equipment.tif", brief: "Teton Dam failure 1976" };
  assert.equal(onRecord(hoover, "Teton Dam", TETON), false);
  assert.equal(onRecord({ sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Teton_Dam_failure.jpg" }, "Teton Dam", TETON), true);
  // A topic nobody banked: all its own words, and the thing itself when the name is one word.
  assert.equal(onRecord({ title: "Mianus River Bridge after the collapse" }, "Mianus River Bridge collapse, 1983"), true);
  assert.equal(onRecord({ title: "Mianus Pond" }, "Mianus River Bridge collapse, 1983"), false);
  assert.equal(onRecord({ title: "Vajont valley in autumn" }, "Vajont Dam disaster"), false);
  assert.equal(onRecord({ title: "The Vajont dam after the landslide" }, "Vajont Dam disaster"), true);
});

test("sources: each file once, on record, never a render, films apart from stills", () => {
  const { stills, films } = momentSources([
    { mediaUrl: "https://a/teton1.jpg?x=1", kind: "image", title: "Teton Dam flood", width: 900 },
    { mediaUrl: "https://a/teton1.jpg?x=2", kind: "image", title: "Teton Dam flood", width: 900 },
    { mediaUrl: "https://a/teton2.jpg", kind: "image", title: "Teton Dam 3D model rendering", width: 3000 },
    { mediaUrl: "https://a/h.jpg", kind: "image", title: "Hoover Dam", width: 3000 },
    { mediaUrl: "https://a/film.mp4", kind: "video", title: "Teton Dam disaster film", durationSeconds: 1268, width: 640, licence:"PD" },
  ], { topic: "Teton Dam", seed: TETON });
  assert.deepEqual(stills.map((s) => s.title), ["Teton Dam flood"]);
  assert.deepEqual(films.map((s) => s.url), ["https://a/film.mp4"]);
});

test("the opening moment is moving footage the eyes are sure of", () => {
  const m = { moments: [{ kind: "image", score: 0.99 }, { kind: "video", at: 300, score: 0.7, seconds: 1268 }, { kind: "video", at: 951, score: 0.95, seconds: 1268 }, { kind: "video", at: 10, score: 0.3 }] };
  assert.equal(openingMoment(m, 3)?.at, 951);
  assert.equal(openingMoment(m, 3)?.sourceIn, 950);
  assert.equal(openingMoment({ moments: [{ kind: "image", score: 0.99 }] }), null);
});

test("claims are what the film says, with the sentence that proves them", () => {
  const c = thumbClaims("So how did they build a dam that failed the first time it held water? There was a problem with the site, and the engineers knew about it. Geologists warned that the rock was fractured. A dam's real test is the first time it holds water. At Teton, nobody had an answer, and the water found it in a single morning. 11 people died.");
  const by = Object.fromEntries(c.map((x) => [x.device, x.words]));
  assert.equal(by.knew, "THEY KNEW");
  assert.equal(by.warned, "THEY WERE WARNED");
  assert.equal(by.toll, "11 DEAD");
  assert.equal(by.first, "FAILED FIRST TIME", "the fact a how-did question is built on");
  assert.match(String(c[0].proof), /engineers knew/);
});

test("no claim from a denial, from good knowledge or from a time between events", () => {
  assert.deepEqual(thumbClaims("It could have been built with ideas that engineers already knew."), []);
  assert.deepEqual(thumbClaims("Nobody had warned the company that the steel was weak."), []);
  assert.deepEqual(thumbClaims("Two minutes later, the right third of the dam broke apart. The engineers never knew about the crack."), []);
  assert.deepEqual(thumbClaims("Within a few hours, a hole had opened. The sheriffs were officially warned."), []);
  assert.deepEqual(thumbClaims("Did they know it had failed the first time? Sheriffs warned that the dam was failing."), []);
  assert.deepEqual(thumbClaims("The inspector found it in one day."), []);
  assert.equal(thumbClaims("The bridge collapsed in 13 seconds.")[0].words, "GONE IN 13 SECONDS");
  assert.equal(thumbClaims("The cracks were found. They opened it anyway.").find((c) => c.device === "anyway")?.words, "THEY OPENED IT ANYWAY");
});

test("the story's other structures are never the event's own moments", async () => {
  const { BANK_TOPICS } = await import("../src/topic-banks.mjs");
  const { onRecord: names } = await import("../src/moments.mjs");
  const seed = BANK_TOPICS.find((t) => t.id === "old-river-control"), topic = "Old River Control Structure 1973 flood";
  assert.equal(names({ title: "Bonnet Carre 1-13-16 - 079" }, topic, seed), false);
  assert.equal(names({ title: "Morganza Spillway Aerial" }, topic, seed), false);
  assert.equal(names({ title: "Old River Control Structure Complex" }, topic, seed), true);
});

test("a subject whose name does not say what it is, or that it failed, is still known", () => {
  // The Deepwater Horizon's crew talks on the ship's bridge: it was judged as a collapsed bridge.
  assert.equal(subjectNoun("Deepwater Horizon", "They ran from the bridge. The bridge was dark. On the bridge, the alarm rang."), "oil rig");
  assert.equal(subjectNoun("Montara", "The rig burned. The rig leaned. The rig sank."), "oil rig");
  assert.deepEqual([subjectNoun("Chernobyl"), isDisaster("Chernobyl")], ["nuclear reactor", true]);
  assert.deepEqual([isDisaster("Titanic"), isDisaster("Vajont Dam"), isDisaster("Burj Khalifa")], [true, true, false]);
  // A long film about a dam that stands, which names three old floods, is not a disaster film.
  assert.equal(isDisaster("Hoover Dam", `${"The concrete was poured in tall blocks. ".repeat(300)} A flood came. Another flood came. A cofferdam failed.`), false);
  assert.equal(isDisaster("Some Dam", `${"The water kept rising. ".repeat(100)} The wall failed. The dam collapsed. The flood came.`), true);
});

test("a namesake in another state is not the subject", () => {
  const said = "Men came to Black Canyon, on the border of Nevada and Arizona.";
  assert.equal(elsewhere("Hoover Dam Ohio", "Hoover Dam", said), true);
  assert.equal(elsewhere("Hoover Dam, Arizona side, seen from Utah road", "Hoover Dam", said), false);
  assert.equal(elsewhere("Hoover Dam Ohio", "Hoover Dam", "It is a dam."), false);
  assert.equal(elsewhere("Hoover Dam columns", "Hoover Dam", said), false);
});

test("a generic archive title keeps the description and tags that identify its actual event", () => {
  const { films } = momentSources([{ mediaUrl: "https://a/news.mp4", sourcePageUrl: "https://a/catalog/4", kind: "video", title: "Newsreel 1976", description: "Teton Dam breach in Idaho", caption: "dam breach", tags: ["Teton Dam"], categories: ["Idaho"], durationSeconds: 40, width: 640, licence:"PD" }], { topic: "Teton Dam", seed: TETON });
  assert.equal(films.length, 1);
  assert.equal(films[0].description, "Teton Dam breach in Idaho");
  assert.deepEqual(films[0].tags, ["Teton Dam"]);
});

test("actual Deepwater new bank: three eye slots choose separate incident/rescue sources instead of HD press and satellite",()=>{
  const m=(title,caption,page,width)=>({mediaUrl:"https://archive.org/"+encodeURIComponent(title)+".mp4",sourcePageUrl:page,kind:"video",title,caption,width,height:480,durationSeconds:10,licence:"PD"});
  const base="https://www.dvidshub.net/video/";
  const clips=[
    m("Robert Gibbs To Take Your Questions on BP Oil Spill","Deepwater Horizon press briefing", "https://archive.org/press",1280),
    m("Gulf of Mexico Oil Spill Short Video","Deepwater Horizon spill satellite overview","https://archive.org/satellite",1280),
    m("Gulf of Mexico Oil Spill","Deepwater Horizon oil slick","https://archive.org/slick",1280),
    m("Coast Guard hoists a survivor from a ship near the burning Deepwater Horizon","Deepwater Horizon rescue",base+"315069#t=8",960),
    m("A rescue basket is hauled up to the helicopter","Coast Guard rescue basket near the burning Deepwater Horizon, April 2010.",base+"315069#t=20.3",960),
    m("Deepwater Horizon burning at night, boats spraying water","Rig burning",base+"315070#t=10",960),
    m("Fire boats beside the burning rig by day","Boats spray water into the fire and smoke of the Deepwater Horizon, April 2010.",base+"315073#t=90.3",640)
  ];
  const out=momentSources(clips,{topic:"Deepwater Horizon",seed:BANK_TOPICS.find(t=>t.id==="deepwater-horizon")}).films;
  assert.equal(out.length,3);
  assert.equal(new Set(out.map(x=>x.page.split("#")[0])).size,3);
  assert.ok(out.every(x=>/dvidshub/.test(x.page)));
  assert.ok(out.some(x=>/survivor|rescue basket/.test(x.title)));
});

test("actual Teton source ranking keeps direct breach footage ahead of different-source downstream aftermath",()=>{
  const m=(title,page,width)=>({mediaUrl:"https://archive.org/"+encodeURIComponent(title)+".mp4",sourcePageUrl:"https://archive.org/"+page,kind:"video",title,width,height:480,durationSeconds:10,caption:title,licence:"PD"});
  const a=m("The Teton Dam collapsing, dust in the breach","film#t=1",1280),b=m("The flood pouring out through the Teton Dam","film#t=20",960),c=m("Homes under flood water after the Teton Dam failed","other",1280);
  const out=momentSources([a,b,c],{topic:"Teton Dam",seed:TETON,films:2}).films;
  assert.deepEqual(out.map(x=>x.title),[a.title,b.title]);
});


test("the Teton bank's quoted newsreel and unknown rights are not downloaded for a release hook",()=>{
  const m=licence=>({mediaUrl:"https://archive.org/"+licence+".mp4",sourcePageUrl:"https://archive.org/"+licence,kind:"video",title:"Teton Dam breach",width:1280,durationSeconds:8,licence});
  const x=momentSources([m("QUOTED"),m("unknown"),m("CC BY 4.0"),m("PD")],{topic:"Teton Dam",seed:TETON}).films;
  assert.deepEqual(x.map(p=>p.license),["PD"]);
});
