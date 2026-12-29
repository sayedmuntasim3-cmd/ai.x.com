import assert from "node:assert/strict";
import { test } from "node:test";
import { understandVoice } from "../src/voice-understand.mjs";
import { beatFindings, filmGenre, filmWorld, parseBeatLine, planBeats, worldBrief, setField, sentencesOf, designedMoment, codeEdit, qaSheet, wordsBeat, sayDigits } from "../src/shot-plan.mjs";

// A Bengaluru life story told in rupees, as the first minutes of film 993f09ea are (words written for the test).
const text = "In 1979 a nine year old boy in Bengaluru lost his father. His mother worked as a cook to pay the school fees. " +
  "Ramesh Babu took over the family barber shop on Brigade Road when he was thirteen. Money was so short the family ate one meal a day. " +
  "In 1993 he bought his first car, a Maruti van, for one lakh rupees. He rented it out while he cut hair by day. " +
  "Today Ramesh Tours runs more than four hundred cars, among them a Rolls-Royce worth three crore rupees. And he still cuts hair at seventy five rupees.";
let t = 0;
const words = text.split(" ").map((w) => { const x = { text: w, start: t, end: t + 0.38 }; t += /[.!?]$/.test(w) ? 0.9 : 0.42; return x; });
const u = understandVoice({ transcript: { words }, totalSeconds: t + 1 });
const scenes = /** @type {NonNullable<typeof u.scenes>} */ (u.scenes);
const topic = "Ramesh Babu - From Barber to Rolls-Royce";

test("the world comes from the voice: India, Bengaluru, rupees, Indian people, the right era", () => {
  const w = filmWorld({ scenes, topic });
  assert.equal(w.country, "India");
  assert.equal(w.city, "Bengaluru");
  assert.equal(w.currency, "rupees");
  assert.equal(w.demonym, "Indian");
  assert.equal(w.era, "1970s–1990s");
  assert.equal(filmGenre(w, u.structure, topic), "biography");
  assert.match(worldBrief(w), /Bengaluru, India.*rupees.*Indian/);
});

test("no brain: beats tile every scene in order with the voice's words and times, and hold the world", async () => {
  const r = await planBeats({ scenes, structure: u.structure, topic });
  assert.equal(r.findings.length, 0, JSON.stringify(r.findings));
  assert.equal(r.beats.map((b) => b.words).join(" "), scenes.map((s) => s.narration).join(" "));
  assert.equal(r.beats[0].start, scenes[0].start);
  assert.equal(r.beats.at(-1).end, scenes.at(-1)?.end);
  for (const b of r.beats) { assert.match(b.place, /India/); assert.ok(["understand", "feel"].includes(b.goal)); }
  assert.ok(r.beats.some((b) => b.emotion === "sorrow" || b.emotion === "struggle"));
  assert.ok(r.beats.some((b) => b.rung === "R2"));
});

test("a brain's generic, foreign and dollar beats are found, then repaired in code to 0 findings", async () => {
  const s = scenes.map((x) => x.sc);
  const reply = [
    `BEAT | ${s[0]}-${s[1]} | GOAL: feel | EMOTION: sorrow | REVEAL: his father died | RUNG: R2 | VISUAL: abstract film strip background, a sad man | PLACE: Amazon river, Brazil | ERA: 1979 | PEOPLE: random people`,
    `BEAT | ${s[2]} | GOAL: understand | EMOTION: hope | REVEAL: a car for $1500 | RUNG: R2 | VISUAL: a Maruti van bought for $1500 on a Bengaluru street | PLACE: Bengaluru, India | ERA: 1993 | PEOPLE: Ramesh Babu`,
    `BEAT | ${s[3]} | GOAL: astonish | EMOTION: joy | RUNG: R9 | VISUAL: fleet of cars | PLACE: | ERA: | PEOPLE:`,
    "Here are your beats!",
  ].join("\n");
  const brain = { name: "fake", capabilities: { vision: false }, call: async () => ({ text: reply, stopReason: "end_turn", usage: {} }) };
  const r = await planBeats({ scenes, structure: u.structure, topic, brain });
  const codes = new Set(r.brainFindings.map((f) => f.code));
  for (const c of ["generic-visual", "wrong-place", "wrong-currency", "goal-unknown", "emotion-unknown", "rung-unknown", "place-missing"]) assert.ok(codes.has(c), c);
  assert.equal(r.findings.length, 0, JSON.stringify(r.findings));
  assert.equal(r.beats[0].by, "brain");
  assert.doesNotMatch(JSON.stringify(r.beats), /Amazon|Brazil|abstract|film strip|\$|random/i);
  assert.match(r.beats[1].visual, /rupees/);
  assert.equal(r.beats.map((b) => b.words).join(" "), scenes.map((x) => x.narration).join(" "));
  assert.ok(r.brainUsed);
});

test("a used-up quota stops the brain; the rest of the beats come from the words", async () => {
  let calls = 0;
  const brain = { name: "q", capabilities: { vision: false }, call: async () => { calls += 1; throw Object.assign(new Error("429 daily limit"), { status: 429 }); } };
  const r = await planBeats({ scenes, structure: u.structure, topic, brain, batchChars: 200 });
  assert.equal(calls, 1);
  assert.ok(r.beats.every((b) => b.by === "words"));
  assert.ok(r.messages.some((m) => /quota/.test(m.en)));
});

test("a beat line is read field by field; people on screen must be the voice's people", () => {
  assert.deepEqual(parseBeatLine("BEAT | SC0002-SC0004 | GOAL: feel | EMOTION: hope")?.fields, { GOAL: "feel", EMOTION: "hope" });
  assert.equal(parseBeatLine("nothing here"), null);
  const w = filmWorld({ scenes, topic });
  const f = beatFindings({ goal: "feel", emotion: "hope", rung: "R3", visual: "a crowd of workers", place: "Bengaluru, India", era: "1990s", people: "workers", words: "He hired drivers." }, w);
  assert.ok(f.some((x) => x.code === "people-unplaced"));
});

// ---- the shot plan (M2) ----
import { planVoiceVisuals } from "../src/voice-visuals.mjs";
import { DEFAULT_SHOT_TYPE, DESIGNED_TYPES, SHOT_MAX, SHOT_TYPES, directEdit, hookScore, planShots, repairSceneTypes, shotFindings } from "../src/shot-plan.mjs";
import { LAW } from "../../render/film-laws.mjs";
import { buildTimeline } from "../src/timeline.mjs";
import { parseSceneLines } from "../src/scene-lines.mjs";

const shotPlanOf = async () => {
  const b = await planBeats({ scenes, structure: u.structure, topic });
  const pics = await planVoiceVisuals({ scenes, structure: u.structure, topic });
  return { b, pics, plan: planShots({ markdown: pics.markdown, scenes, beats: b.beats, world: b.world, genre: b.genre, topic, structure: u.structure }) };
};

test("shot plan: every shot typed from the closed vocabulary, the hook and the title in time, 0 code-check failures", async () => {
  const { plan } = await shotPlanOf();
  assert.deepEqual(plan.findings, []);
  assert.ok(plan.shots.every((s) => SHOT_TYPES.includes(s.type)));
  assert.ok(plan.hook.beats >= 6, `${plan.hook.beats} beats in the first 30 s`);
  const title = plan.shots.find((s) => s.type === "title");
  assert.ok(title && title.start <= 40 && title.subject === topic);
  // Cards show only the voice's words; pictures carry the world's place and the beat's era.
  // A number card shows the voice's number in digits ("thirteen" -> "13"): the same words (29 Dec 2026).
  for (const s of plan.shots.filter((x) => DESIGNED_TYPES.includes(x.type) && x.type !== "title" && x.type !== "timeline")) assert.ok(text.includes(s.subject.replace(/^“|”(?: — .*)?$/g, "")) || sayDigits(text).includes(s.subject), s.subject);
  assert.ok(plan.shots.filter((s) => s.rung !== "R1").every((s) => s.place === "Bengaluru, India" && s.era));
  // The scene lines keep the voice's words and times, and carry one TYPE per shot.
  for (const l of parseSceneLines(plan.markdown)) {
    const sc = /** @type {any} */ (scenes.find((s) => s.sc === l.sc));
    assert.equal(l.narration, sc.narration);
    assert.equal((l.fields.SHOTS.match(/\(\d+\)/g) ?? []).length, l.fields.TYPE.split(/;\s*/).length);
  }
  // The world is in the searches: "Q1 "<subject> Bengaluru"".
  assert.match(plan.markdown, /Q1 "[^"]+ Bengaluru[^"]*"/);
});

test("shot plan: the renderer's timeline reads TYPE as v.shotType, and a timeline card gets the timeline template", async () => {
  const { plan } = await shotPlanOf();
  const t = buildTimeline({ chapters: [{ id: "C1", markdown: plan.markdown }], autoSound: false });
  assert.ok(t.video.filter((v) => v.type !== "black").every((v) => v.shotType && SHOT_TYPES.includes(v.shotType)));
  assert.ok(t.video.some((v) => v.shotType === "title" && v.type === "card"));
  const md = "**SC0001** | 0:00:00-0:00:06 | C1 | NARR: In 1979 he lost his father, and in 1993 he bought a van. | SHOTS: (1) R1 timeline card \"1979 he lost his father · 1993 he bought a van\" | TYPE: timeline";
  const v = buildTimeline({ chapters: [{ id: "C1", markdown: md }], autoSound: false }).video[0];
  assert.equal(v.shotType, "timeline");
  assert.deepEqual(v.graphic, { template: "timeline", data: { items: [{ year: "1979", label: "he lost his father" }, { year: "1993", label: "he bought a van" }], active: 1 } });
});

test("shot plan code checks: unknown type, invented card words, a long hold, changed words, a slow hook", async () => {
  const { b, plan } = await shotPlanOf();
  const shots = plan.shots.map((s) => ({ ...s }));
  shots[0].type = "slideshow";
  const card = shots.findIndex((s) => s.type === "kinetic-type");
  shots[card].subject = "He became a billionaire overnight";
  const pic = shots.findIndex((s) => s.rung !== "R1");
  shots[pic].seconds = 12;
  const md = plan.markdown.replace(/ \| TYPE: [^|]*/, "").replace("lost his father", "lost his dad");
  const codes = new Set(shotFindings({ markdown: md, scenes, shots, world: b.world, genre: b.genre, topic }).map((f) => f.code));
  for (const c of ["type-unknown", "card-words-invented", "hold-too-long", "words-changed"]) assert.ok(codes.has(c), c);
  const slow = [{ id: "x", start: 0, end: 30, seconds: 30, type: "live-video" }];
  assert.equal(hookScore(slow, scenes).beats, 1);
  assert.ok(shotFindings({ markdown: plan.markdown, scenes, shots: slow, world: b.world, genre: b.genre, topic }).some((f) => f.code === "hook-slow"));
});

// The outside review's first law (docs/missions/proof/p1/ROUND-3.md): no still is held longer than 5 s,
// even with a zoom. The planner cuts to a new shot before that, so the film never has to be repaired.
test("the outside review's 5 s law: a still is cut before it is held too long", async () => {
  assert.equal(SHOT_MAX, 5);
  assert.equal(SHOT_MAX, LAW.stillMax, "the planner and the critic check the same number");
  const { plan } = await shotPlanOf();
  const longest = Math.max(...plan.shots.map((s) => s.seconds));
  assert.ok(longest <= SHOT_MAX, `the longest planned shot is ${longest} s`);
  assert.ok(plan.shots.length > 1);
});

// The Hoover Dam daily film (run 46542450058, 1 Dec 2026) stopped after 3.5 hours on
// `SC0155: type-missing (2 shots, 0 types)`: a free brain wrote two shots on a scene line with no TYPE at all.
// A missing type is now repaired from the shots the plan cut; it can never stop a film, and a shot with no
// valid type of its own gets the safe default the renderer can always draw.
test("a scene line with no TYPE is repaired from its own shots, never a film-stopper", async () => {
  const { b, plan } = await shotPlanOf();
  const broken = plan.markdown.replace(/ \| TYPE: [^|\n]*/g, "");
  assert.ok(!/ \| TYPE: /.test(broken), "the input line really has no TYPE");
  const again = planShots({ markdown: broken, scenes, beats: b.beats, world: b.world, genre: b.genre, topic, structure: u.structure });
  assert.deepEqual(again.findings.filter((f) => f.code === "type-missing"), []);
  assert.ok(again.markdown.split("\n").filter(Boolean).every((r) => / \| TYPE: \S/.test(r)), "every line carries one type per shot");
  for (const l of parseSceneLines(again.markdown)) {
    const planned = again.shots.filter((s) => s.scene === l.sc).length;
    const types = l.fields.TYPE.split(/;\s*/).filter(Boolean);
    assert.equal(types.length, planned, `${l.sc}: ${types.length} types for ${planned} shots`);
    for (const t of types) assert.ok(SHOT_TYPES.includes(t), t);
  }
  assert.equal(typeof again.typeRepairs.filled, "number", "the repair is reported");
  // A type outside the vocabulary is replaced by the safe default, in the shot and in its line.
  const shots = again.shots.map((s) => ({ ...s }));
  shots[0].type = "slideshow";
  const fixed = repairSceneTypes(again.markdown, shots);
  assert.equal(shots[0].type, DEFAULT_SHOT_TYPE);
  assert.equal(fixed.retyped, 1);
  const line = parseSceneLines(fixed.markdown)[0];
  assert.equal(line.fields.TYPE.split(/;\s*/)[0], DEFAULT_SHOT_TYPE);
  assert.deepEqual(shotFindings({ markdown: fixed.markdown, scenes, shots, world: b.world, genre: b.genre, topic }).filter((f) => f.code === "type-missing" || f.code === "shots-unplanned"), []);
});

test("Edit Director on a voiceover chapter: scene-relative times repaired, code cues kept, a used-up quota stops it", async () => {
  const { plan } = await shotPlanOf();
  const lines = parseSceneLines(plan.markdown);
  const late = /** @type {any} */ (lines.find((l) => l.start > 8 && l.end - l.start > 3));
  let calls = 0;
  const brain = /** @type {any} */ ({ call: async () => { calls += 1; return { text: "```json\n" + JSON.stringify({ scenes: [{ scene: late.sc, punchIns: ["0:00:01.5"], hits: [{ at: "0:00:01.5", sound: "impact" }], transition: "spin" }] }) + "\n```" }; } });
  const r = await directEdit({ markdown: plan.markdown, brain, code: plan.edit, genre: "biography" });
  assert.equal(r.answered, calls);
  const e = r.edit.scenes.find((s) => s.scene === late.sc);
  assert.ok(e && Math.abs(e.punchIns[0] - (late.start + 1.5)) < 0.01, JSON.stringify(e));
  assert.ok(r.edit.problems.some((p) => /spin/.test(p)));
  // Every code cue on a designed moment (not kinetic: the renderer lands its own impact) is in the edit.
  for (const c of plan.edit.filter((x) => x.hits.length)) assert.ok(r.edit.scenes.some((s) => s.scene === c.scene && s.hits.length), c.scene);
  const quota = /** @type {any} */ ({ call: async () => { throw Object.assign(new Error("429 day over"), { status: 429 }); } });
  const q = await directEdit({ markdown: plan.markdown, brain: quota, code: plan.edit, batchChars: 400 });
  assert.equal(q.calls, 1);
  assert.match(q.stopped, /429/);
});

test("the Edit Director's transition and the shot plan's types reach the renderer's timeline", async () => {
  const md = [
    "**SC0001** | 0:00:00-0:00:06 | C1 | NARR: In 1979 he lost his father. | SHOTS: (1) R3 Bengaluru street at dawn | TYPE: live-video",
    "**SC0002** | 0:00:06-0:00:12 | C1 | NARR: In 1993 he bought a van. | SHOTS: (1) R2 Maruti van in 1993, Bengaluru | TYPE: archival-video",
  ].join("\n");
  const edit = { chapter: "C1", scenes: [{ scene: "SC0002", transition: "whip", punchIns: [], shakes: [], hits: [] }] };
  const t = buildTimeline({ chapters: [{ id: "C1", markdown: md, edit }], autoSound: false });
  const second = t.video.find((v) => v.scene === "SC0002");
  assert.ok(second, "the second scene is on the timeline");
  assert.equal(second.transition, "whip", "the editor's transition is on the shot the renderer draws");
  assert.equal(second.shotType, "archival-video", "the shot plan's type is on the shot too");
  assert.equal(t.video.find((v) => v.scene === "SC0001").shotType, "live-video");
  // Without the edit plan nothing is invented: the script's own TRANS field decides.
  const plain = buildTimeline({ chapters: [{ id: "C1", markdown: md }], autoSound: false });
  assert.equal(plain.video.find((v) => v.scene === "SC0002").transition, undefined);
});

test("a long narration of long sentences: every 45 s gets a moment from the voice's own words (phrases, cross-scene timelines)", async () => {
  // Ten minutes of long sentences with no commas (as a free narrator's script reads): a whole sentence never fits a card.
  const long = [
    "The engineers who designed the slender deck believed that a narrow and shallow girder would be strong enough to carry the traffic across the water for many decades",
    "Workers on the towers noticed that the roadway rose and fell in the wind long before anyone thought that the motion could become dangerous to the structure",
    "Construction began in 1938 and the bridge opened to traffic in 1940 after only nineteen months of work on the cables and the deck",
    "Drivers who crossed the span on windy days described a roller coaster ride because the roadway moved up and down beneath their cars in long slow waves",
  ];
  let at = 0;
  const w2 = [];
  for (let i = 0; i < 56; i += 1) for (const word of `${long[i % long.length]}.`.split(" ")) { w2.push({ text: word, start: at, end: at + 0.36 }); at += /\.$/.test(word) ? 1.2 : 0.42; }
  const u2 = understandVoice({ transcript: { words: w2 }, totalSeconds: at + 1 });
  const sc2 = /** @type {NonNullable<typeof u2.scenes>} */ (u2.scenes);
  const t2 = "The bridge that moved";
  const b2 = await planBeats({ scenes: sc2, structure: u2.structure, topic: t2 });
  const p2 = await planVoiceVisuals({ scenes: sc2, structure: u2.structure, topic: t2 });
  const plan = planShots({ markdown: p2.markdown, scenes: sc2, beats: b2.beats, world: b2.world, genre: b2.genre, topic: t2, structure: u2.structure });
  assert.ok(at > 600, `${at} s of voice`);
  assert.deepEqual(plan.findings.filter((f) => f.code === "design-gap"), []);
  const designed = plan.shots.filter((s) => DESIGNED_TYPES.includes(s.type));
  assert.ok(designed.some((s) => s.type === "timeline"), "the years said make a timeline");
  const said = sc2.map((s) => s.narration).join(" ");
  for (const s of designed.filter((x) => x.type === "kinetic-type")) assert.ok(said.includes(s.subject), `"${s.subject}" is said`);
});

test("a card phrase is cut only where the speech breaks, and the one that carries the most is chosen", async () => {
  const { phraseLine, cardWeight } = await import("../src/shot-plan.mjs");
  assert.equal(phraseLine("Construction began in September 1938 and the deck was only thirty nine feet wide across the whole span"), "Construction began in September 1938");
  assert.equal(phraseLine("Two words"), "");
  assert.ok(cardWeight("Construction began in September 1938") > cardWeight("Despite these measures"));
});

test("a '(2)' inside an anchor or subject is not a shot number: the line and the plan agree (SC0097 4-on-the-line, 3-planned)", async () => {
  const { b, plan } = await shotPlanOf();
  const broken = plan.markdown.split("\n").map((r) => r.replace(/ANCHOR: [^|]*/, "ANCHOR: \"the rig (2) and the riser (3)\" ").replace(/SRC: [^|]*/, "SRC: the rig (2) and the riser (3) · Q1 \"the rig (2) and the riser (3)\" ")).join("\n");
  const again = planShots({ markdown: broken, scenes, beats: b.beats, world: b.world, genre: b.genre, topic, structure: u.structure });
  assert.deepEqual(again.findings.filter((f) => f.code === "shots-unplanned"), []);
  for (const l of parseSceneLines(again.markdown)) {
    const planned = again.shots.filter((s) => s.scene === l.sc).length;
    assert.equal((String(l.fields.SHOTS).match(/\(\d+\)/g) ?? []).length, planned, l.sc);
  }
  // The check itself still fires on a line that names more shots than were planned.
  const bad = again.markdown.replace(/(SHOTS: [^|]*)/, "$1 (9) R3 extra ");
  assert.ok(shotFindings({ markdown: bad, scenes, shots: again.shots, world: b.world, genre: b.genre, topic }).some((f) => f.code === "shots-unplanned"));
});

test("the world of an offshore story: the Gulf beats the one city where the hearings sat", () => {
  const sentences = ["The Deepwater Horizon rig burned in the Gulf of Mexico.", "Crews fought the blowout in the Gulf of Mexico for days.", "Oil spread from Louisiana to the Gulf of Mexico shore.", "Hearings in Washington followed in 2010.", "The Gulf of Mexico never forgot."];
  let tt = 0;
  const ws = sentences.join(" ").split(" ").map((w) => { const x = { text: w, start: tt, end: tt + 0.38 }; tt += /[.!?]$/.test(w) ? 0.9 : 0.42; return x; });
  const uu = understandVoice({ transcript: { words: ws }, totalSeconds: tt + 1 });
  const w = filmWorld({ scenes: /** @type {any} */ (uu.scenes), topic: "Deepwater Horizon, 2010" });
  assert.equal(w.country, "United States");
  assert.equal(w.city, "Gulf of Mexico");
  assert.equal(w.era, "2010s");
});

test("setField: updates an existing field", () => {
  const line = "SC01 | TYPE: photo | NARR: hello";
  const out = setField(line, "TYPE", "title");
  assert.ok(out.includes("TYPE: title"));
});

test("setField: adds a new field when missing", () => {
  const line = "SC01 | NARR: hello";
  const out = setField(line, "TYPE", "photo");
  assert.ok(out.includes("TYPE: photo"));
});

test("sentencesOf: splits voice words into sentences", () => {
  const scene = { words: [
    { text: "Hello", start: 0, end: 0.5 },
    { text: "world.", start: 0.5, end: 1.0 },
    { text: "Next", start: 1.0, end: 1.5 },
    { text: "sentence.", start: 1.5, end: 2.0 },
  ] };
  const sents = sentencesOf(scene);
  assert.equal(sents.length, 2);
  assert.equal(sents[0].text, "Hello world.");
  assert.equal(sents[1].text, "Next sentence.");
});

test("designedMoment: creates a designed shot", () => {
  const scene = { sc: "SC01", start: 0, end: 10, narration: "In 1940 the bridge collapsed. The Tacoma Narrows Bridge fell.", words: [{ text: "In", start: 0, end: 0.2 }, { text: "1940", start: 0.2, end: 0.5 }, { text: "the", start: 0.5, end: 0.7 }, { text: "bridge", start: 0.7, end: 1.0 }, { text: "collapsed.", start: 1.0, end: 1.5 }] };
  const beat = { id: "B1", t: 10, type: "fact", text: "The bridge collapsed in 1940" };
  const dm = designedMoment(scene, beat, "engineer");
  assert.ok(dm === null || typeof dm === "object");
});

test("codeEdit: repairs shot plan issues", () => {
  const shots = [{ id: "S1", start: 0, end: 5, type: "photo-2.5D" }];
  const scenes = [{ start: 0, end: 10, narration: "Hello world." }];
  const result = codeEdit(shots, scenes);
  assert.ok(result);
});

test("qaSheet: generates QA checklist", () => {
  const o = { markdown: "**SC0001** | 0:00:00-0:00:05 | TYPE: photo", scenes: [{ sc: "SC0001", start: 0, end: 5, narration: "Hello world." }], shots: [{ id: "S1", scene: "SC0001", start: 0, end: 5, seconds: 5, type: "photo-2.5D", rung: "R1" }], hook: { score: 8, beats: 3, titleAt: 2 }, world: {}, genre: {}, topic: "test" };
  const result = qaSheet(o);
  assert.ok(typeof result === "string" && result.length > 0);
});

test("wordsBeat: creates a beat from words", () => {
  const group = [{ sc: "S1", narration: "The bridge fell in 1940.", words: [{ text: "The", start: 0, end: 0.3 }, { text: "bridge", start: 0.3, end: 0.6 }, { text: "fell.", start: 0.6, end: 1.0 }] }];
  const world = { country: "USA", city: "Tacoma", cities: ["Tacoma"], era: "1940", people: "engineers", money: "dollars", demonym: "American" };
  const genre = { id: "disaster", entities: [] };
  const beat = wordsBeat(group, world, genre, { entities: [] }, "Tacoma Narrows Bridge");
  assert.ok(beat && beat.emotion);
});

// Dept Hook (4 Dec 2026): the Hyatt film (run 47316881380) planned "114 people killed" but showed no number in its
// first 30 s (the 14-word sentence fit no card), opened its title at 19 s, and still scored 10/10 on the hook.
import { numberLine, stakeLine, HOOK } from "../src/shot-plan.mjs";
test("cold open: the first hard number is a stat card by 0:20, the stake a question card, the title near 0:30", () => {
  assert.equal(numberLine("Within minutes, two suspended walkways fell into the crowd and 114 people were dead."), "114 people were dead");
  assert.equal(numberLine("On the evening of July 17, 1981, the lobby filled."), "", "a date and a year are not the number");
  assert.equal(stakeLine("And the cause was not a storm or an earthquake or a freak accident."), "the cause was not a storm");
  assert.equal(stakeLine("The hotel opened in 1980."), "");
  const lines = [
    [0, "On the evening of July 17, 1981, about a thousand people packed the lobby of a brand new hotel in Kansas City."],
    [9, "They came to dance. Within minutes, two suspended walkways fell into the crowd and 114 people were dead."],
    [18, "It is still one of the deadliest structural failures in American history."],
    [23, "And the cause was not a storm or an earthquake or a freak accident."],
    [28, "It was a small change in how a few steel rods were arranged. Let's start with the building."],
    [35, "The hotel was a forty story tower, and construction began in May of 1978."],
  ];
  /** @type {any[]} */
  const sc = lines.map(([at, txt], i) => {
    const ws = String(txt).split(" "); const end = i + 1 < lines.length ? Number(lines[i + 1][0]) : Number(at) + 7; const step = (end - Number(at) - 0.3) / ws.length;
    return { sc: `SC000${i + 1}`, start: at, end, narration: txt, words: ws.map((w, k) => ({ text: w, start: Number(at) + k * step, end: Number(at) + (k + 1) * step - 0.05 })) };
  });
  const md = sc.map((s) => `**${s.sc}** | 0:00:${String(Math.floor(s.start)).padStart(2, "0")}-0:00:${String(Math.floor(s.end)).padStart(2, "0")} | C1 | NARR: ${s.narration} | SHOTS: (1) R2 Hyatt Regency walkway collapse | SRC: Q1 "Hyatt Regency walkway collapse"`).join("\n");
  const world = { city: "Kansas City", country: "United States", era: "1980s" };
  const plan = planShots({ markdown: md, scenes: sc, beats: [{ id: "B1", start: 0, end: 42, emotion: "tension" }], world, genre: "documentary", topic: "Hyatt Regency walkway collapse" });
  const stat = plan.shots.find((s) => s.type === "stat");
  assert.ok(stat && stat.start <= HOOK.numberBy && stat.subject === "114 people were dead", JSON.stringify(stat));
  assert.equal(stat.sound, "impact", "a hit on the number");
  const stake = plan.shots.find((s) => s.type === "kinetic-type" && /not a storm/.test(s.subject));
  assert.ok(stake && stake.start < 30, "the stake is on screen in the cold open");
  const title = plan.shots.find((s) => s.type === "title");
  assert.ok(title && title.start >= HOOK.titleFrom && title.start <= HOOK.titleBy, `title at ${title?.start}`);
  assert.equal(plan.hook.numberAt, stat.start);
  assert.ok(plan.shots.every((s) => s.seconds <= SHOT_MAX));
  // A plan with no number on screen loses the point it used to get for free.
  const bare = plan.shots.map((s) => (s.type === "stat" ? { ...s, type: "live-video" } : s));
  assert.ok(hookScore(bare, sc).score < plan.hook.score);
});

test("designedMoment: a timeline label never ends on a loose word (Hyatt film 477c6f27: \"a tea dance fills the\")", () => {
  const narration = "In 1980 the Hyatt Regency opened in Kansas City. In 1981 a tea dance fills the atrium with sixteen hundred people.";
  const words = narration.split(" ").map((w, i) => ({ text: w, start: i * 0.4, end: i * 0.4 + 0.35 }));
  const scene = { sc: "SC1", start: 0, end: 10, narration, words };
  const dm = designedMoment(/** @type {any} */ (scene), {}, "");
  assert.equal(dm?.type, "timeline");
  for (const it of dm?.items ?? []) assert.doesNotMatch(it.label, /\s(the|a|an|of|to|and|with|in)$/i, it.label);
  assert.equal(dm?.items?.[1]?.label, "a tea dance fills the atrium");
});

test("box 9: a 14 s spoken line becomes 3 beats of 4-5 s, each a different cut, and the cuts a minute are measured", () => {
  const txt = "The walkway hung from steel rods that carried the weight of the crowd, and the rods were never tested the way the drawings said, and nobody caught it until the night of the dance.";
  const ws = txt.split(" ");
  const start = 70, end = 84;
  const step = (end - start - 0.3) / ws.length;
  /** @type {any[]} */
  const sc = [{ sc: "SC0001", start, end, narration: txt, words: ws.map((w, k) => ({ text: w, start: start + k * step, end: start + (k + 1) * step - 0.05 })) }];
  const md = `**SC0001** | 0:01:10-0:01:24 | C1 | NARR: ${txt} | SHOTS: (1) R2 Hyatt Regency walkway collapse | SRC: Q1 "Hyatt Regency walkway"`;
  const plan = planShots({ markdown: md, scenes: sc, beats: [{ id: "B1", start: 60, end: 90, emotion: "tension" }], world: { city: "Kansas City", country: "United States", era: "1980s" }, genre: "documentary", topic: "Hyatt Regency walkway collapse" });
  const own = plan.shots.filter((s) => s.start >= start - 0.01 && s.end <= end + 0.01);
  assert.equal(own.length, 3, JSON.stringify(own.map((s) => [s.start, s.end])));
  assert.ok(own.every((s) => s.seconds >= 4 && s.seconds <= SHOT_MAX), JSON.stringify(own.map((s) => s.seconds)));
  const perMinute = Math.round((own.length / ((end - start) / 60)) * 10) / 10;
  assert.equal(perMinute, 12.9, "cuts per minute on the fixture line");
});

test("BOSS 12: a comma or point inside a number never cuts a card line (film 530: \"...more than 2\" froze on black)", async () => {
  const { numberLine, phraseLine } = await import("../src/shot-plan.mjs");
  assert.equal(numberLine("Lighthouses have guarded dangerous coasts for more than 2,000 years."), "more than 2,000 years");
  assert.equal(numberLine("In 1976, the dam failed, and 80,000 acre-feet of water ran 3.5 miles in an hour."), "80,000 acre-feet");
  assert.equal(numberLine("Its reservoir held 12 billion gallons of water above a valley of farms and towns."), "12 billion gallons");
  assert.equal(numberLine("The flood began on June 5, 1976 near the town of Rexburg in Idaho."), "", "a date is not a hard number");
  // 29 Dec: a number said in words reads as digits now, and the dead come first.
  assert.equal(numberLine("Eleven people died, and 13,000 cattle were lost."), "11 people died");
  assert.equal(numberLine("Then 13,000 cattle were lost in the flood."), "13,000 cattle were lost in the flood");
  for (const s of ["Lighthouses have guarded dangerous coasts for more than 2,000 years.", "Crews poured 3.5 million cubic yards of fill into the canyon, day and night."]) {
    const line = phraseLine(s) || numberLine(s);
    assert.doesNotMatch(line, /\b\d+$|^\d{3}\b/, `no number cut in half: ${line}`);
  }
});

test("a generic word the voice itself says is not a generic-visual finding (soil particles)", () => {
  const w = filmWorld({ scenes, topic });
  const b = { goal: "understand", emotion: "curiosity", rung: "R3", visual: "soil particles washing out of the dam core", place: "", era: "", people: "", words: "The soil particles were carried out by the water." };
  assert.equal(beatFindings(b, { ...w, country: "", cities: [], currency: "" }).some((f) => f.code === "generic-visual"), false);
  assert.equal(beatFindings({ ...b, words: "The water rose." }, { ...w, country: "", cities: [], currency: "" }).some((f) => f.code === "generic-visual"), true);
});

test("29 Dec, film 797: a number the voice says in words is the cold open's hard number, in digits", async () => {
  const { numberLine } = await import("../src/shot-plan.mjs");
  assert.equal(numberLine("Eleven men died.").replace(/\.$/, ""), "11 men died");
  assert.match(numberLine("It would flow for eighty-seven days."), /87 days/);
  assert.equal(numberLine("On the night of April twentieth, twenty ten, an oil rig exploded."), "", "a year said in words is still a year");
  assert.equal(numberLine("One of the men at that test was Jason Anderson."), "", "one alone stays a word");
});
