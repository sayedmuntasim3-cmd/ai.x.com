import assert from "node:assert/strict";
import { test } from "node:test";
import { LIMITS } from "../src/bossism.mjs";
import { BOSS_ROUND, bossReviewMarkdown, bossReviewRound, collectFindings, replanScenes } from "../src/voice-boss.mjs";

const scenes = [
  { sc: "SC0001", start: 0, end: 8, narration: "a", words: [{ start: 0.2 }] },
  { sc: "SC0002", start: 8, end: 20, narration: "b", words: [{ start: 8 }] },
  { sc: "SC0003", start: 20, end: 30, narration: "c", words: [{ start: 20 }] },
];
const shots = () => [
  { id: "SC0001-1", scene: "SC0001", start: 0, end: 8, seconds: 8, type: "photo-2.5D", rung: "R3", subject: "Hoover Dam", move: "push-in", sound: "" },
  { id: "SC0002-1", scene: "SC0002", start: 8, end: 14, seconds: 6, type: "kinetic-type", rung: "R1", subject: "the line", move: "graphic", sound: "hit" },
  { id: "SC0002-2", scene: "SC0002", start: 14, end: 20, seconds: 6, type: "photo-2.5D", rung: "R3", subject: "Colorado River", move: "push-in", sound: "" },
  { id: "SC0003-1", scene: "SC0003", start: 20, end: 30, seconds: 10, type: "live-video", rung: "R3", subject: "Spillway", move: "push-in", sound: "" },
];
const markdown = [
  "**SC0001** | 0:00:00-0:00:08 | C1 | NARR: a | SHOTS: (1) R3 Hoover Dam | TYPE: photo-2.5D",
  "**SC0002** | 0:00:08-0:00:20 | C1 | NARR: b | SHOTS: (1) R1 kinetic card (2) R3 Colorado River | TYPE: kinetic-type; photo-2.5D",
  "**SC0003** | 0:00:20-0:00:30 | C1 | NARR: c | SHOTS: (1) R3 Spillway | TYPE: live-video",
].join("\n");
const panel = { ran: true, stayScore: 5, why: "stiff text-on-screen diagrams lose momentum", leaves: [{ viewer: "the 19-year-old", scene: "SC0002", reason: "a text card again" }] };

test("a panel leave re-plans that scene once: the stiff card becomes a picture", async () => {
  const r = await bossReviewRound({ shots: shots(), scenes, markdown, panel, genre: "documentary" });
  const sc2 = r.shots.filter((/** @type {any} */ s) => s.scene === "SC0002");
  assert.equal(sc2[0].type, "photo-2.5D");
  assert.equal(sc2[0].subject, "Colorado River");
  assert.ok(r.changes.some((/** @type {any} */ c) => c.action === "card-to-picture" && c.scene === "SC0002"));
  assert.match(r.markdown, /SC0002[^\n]*TYPE: photo-2\.5D; photo-2\.5D/);
  assert.match(r.line, /^boss review: \d+ findings, \d+ shots re-planned, panel 5→/);
});

test("scenes with no finding are left alone, and the round runs once only", async () => {
  const r = await bossReviewRound({ shots: shots(), scenes, markdown, panel, genre: "documentary" });
  assert.deepEqual(r.shots.filter((/** @type {any} */ s) => s.scene === "SC0001")[0], shots()[0]);
  const second = await bossReviewRound({ shots: r.shots, scenes, markdown: r.markdown, panel, round: LIMITS.maxRevisions + 1 });
  assert.equal(second.skipped, "limit");
  assert.equal(second.changes.length, 0);
});

test("bounds: scenes and shots are capped, the brain is called at most BOSS_ROUND.maxCalls times", async () => {
  const many = Array.from({ length: 40 }, (_, i) => ({ sc: `SC${String(i + 1).padStart(4, "0")}`, start: i * 10, end: i * 10 + 10, narration: "x", words: [{ start: i * 10 }] }));
  const ms = many.map((s, i) => ({ id: `${s.sc}-1`, scene: s.sc, start: s.start, end: s.end, seconds: 10, type: "photo-2.5D", rung: "R3", subject: `thing ${i}`, move: "push-in", sound: "" }));
  const leaves = many.map((s) => ({ viewer: "v", scene: s.sc, reason: "slow" }));
  let calls = 0;
  const brain = { call: async () => { calls += 1; return { text: "```json\n{\"stayScore\": 7, \"leaves\": [], \"keep\": []}\n```" }; } };
  const r = await bossReviewRound({ shots: ms, scenes: many, markdown: many.map((s) => `**${s.sc}** | 0:00:00-0:00:10 | C1 | NARR: x | SHOTS: (1) R3 x | TYPE: photo-2.5D`).join("\n"), panel: { ran: true, stayScore: 4, why: "slow", leaves }, brain, rePanel: async () => ({ ran: true, stayScore: 7, leaves: [] }) });
  assert.ok(r.scenes.length <= BOSS_ROUND.maxScenes);
  assert.ok(r.changes.length <= BOSS_ROUND.maxShots);
  assert.ok(calls <= BOSS_ROUND.maxCalls);
  assert.equal(r.after, 7);
  assert.match(bossReviewMarkdown(r), /4 → 7/);
});

test("code-only path: brain=null still decides and re-plans from the findings", async () => {
  const r = await bossReviewRound({ shots: shots(), scenes, markdown, panel, qa: { findings: [{ shot: "SC0003", code: "qa-G3", detail: "Static hold, nothing moves." }] }, brain: null });
  assert.equal(r.brain, false);
  assert.equal(r.calls, 0);
  assert.ok(r.changes.some((/** @type {any} */ c) => c.action === "recut" && c.scene === "SC0003"));
  const sc3 = r.shots.filter((/** @type {any} */ s) => s.scene === "SC0003");
  assert.equal(sc3.length, 2);
  assert.equal(sc3[0].end, sc3[1].start);
  assert.equal(r.after, r.before);
});

test("findings map shot ids and script agents to scenes; no findings means no change", async () => {
  const f = collectFindings({ shots: shots(), scenes, place: [{ shot: "SC0002-2", code: "wrong-place", detail: "x" }], script: [{ role: "research-geography", findings: [{ scene: "SC0001", detail: "y" }] }] });
  assert.deepEqual(f.map((x) => x.scene).sort(), ["SC0001", "SC0002"]);
  const r = await bossReviewRound({ shots: shots(), scenes, markdown, panel: { ran: true, stayScore: 9, leaves: [] } });
  assert.equal(r.skipped, "no-findings");
  assert.equal(replanScenes({ shots: shots(), scenes, markdown, targets: [], findings: [] }).changes.length, 0);
});

test("the brain may strike findings but never a scene a viewer left: those stay sent back", async () => {
  const brain = { call: async () => ({ text: "```json\n{\"keep\": [\"SC0003\"]}\n```" }) };
  const leftPanel = { ran: true, stayScore: 4, why: "slow", leaves: [{ scene: "SC0002", viewer: "v1", reason: "lost" }] };
  const r = await bossReviewRound({ shots: shots(), scenes, markdown, panel: leftPanel, qa: { findings: [{ shot: "SC0003", code: "qa-G3", detail: "Static hold, nothing moves." }] }, brain });
  assert.ok(r.scenes.includes("SC0002"), JSON.stringify(r.scenes));
});

// Dept Hook (4 Dec 2026): Hyatt run 47316881380 sent 8 scenes back and re-planned 0 shots, because no shot in a
// scene a viewer left was a stiff card or over the hold limit. Every leave scene now changes on screen.
test("every scene a viewer left changes: a short picture is re-cut, a sliver scene comes in on a whip pan", () => {
  const sh = [
    { id: "SC0001-1", scene: "SC0001", start: 0, end: 3, seconds: 3, type: "live-video", rung: "R3", subject: "lobby", move: "slow push-in", sound: "" },
    { id: "SC0002-1", scene: "SC0002", start: 3, end: 5, seconds: 2, type: "live-video", rung: "R3", subject: "steel rods", move: "slow push-in", sound: "" },
    { id: "SC0003-1", scene: "SC0003", start: 5, end: 8, seconds: 3, type: "live-video", rung: "R3", subject: "walkway", move: "slow pan left", sound: "" },
  ];
  const sc = [{ sc: "SC0001", start: 0, end: 3, narration: "a", words: [{ start: 0 }] }, { sc: "SC0002", start: 3, end: 5, narration: "b", words: [{ start: 3 }] }, { sc: "SC0003", start: 5, end: 8, narration: "c", words: [{ start: 5 }] }];
  const md = ["**SC0001** | 0:00:00-0:00:03 | C1 | NARR: a | SHOTS: (1) R3 lobby | TYPE: live-video | TRANS: hard cut on the beat", "**SC0002** | 0:00:03-0:00:05 | C1 | NARR: b | SHOTS: (1) R3 steel rods | TYPE: live-video | TRANS: hard cut on the beat", "**SC0003** | 0:00:05-0:00:08 | C1 | NARR: c | SHOTS: (1) R3 walkway | TYPE: live-video"].join("\n");
  const findings = [{ scene: "SC0001", source: "panel", code: "panel-leave", detail: "feels like a lecture", stiff: false }, { scene: "SC0002", source: "panel", code: "panel-leave", detail: "dry backstory", stiff: false }];
  const r = replanScenes({ shots: sh, scenes: sc, markdown: md, targets: ["SC0001", "SC0002"], findings });
  assert.deepEqual(r.changes.map((c) => [c.scene, c.action]), [["SC0001", "rehook"], ["SC0002", "rehook-whip"]]);
  assert.equal(r.shots.filter((x) => x.scene === "SC0001").length, 2);
  assert.notEqual(r.shots.find((x) => x.id === "SC0001-2")?.subject, undefined);
  assert.match(r.markdown.split("\n")[1], /TRANS: whip pan/);
  assert.ok(!r.changes.some((c) => c.scene === "SC0003"), "a scene nobody left stays as it was");
  assert.match(bossReviewMarkdown({ findings, scenes: ["SC0001", "SC0002"], changes: r.changes, before: 4, after: 4 }), /a viewer left here/);
});

// The hook modules that were built and wired nowhere (opening-hook.mjs, retention-proxy.mjs) now feed the round.
import { REHOOK_CODES, attentionFindings } from "../src/voice-boss.mjs";
test("opening-hook and retention-proxy findings reach the Boss, and their scenes change", () => {
  const sc = [{ sc: "SC0001", start: 2, end: 32, narration: "In 1981 the walkways collapsed.", words: [{ start: 2 }] }, { sc: "SC0002", start: 32, end: 66, narration: "The building had a long and quiet history of meetings and dinners and parties and many other events in the years that followed its opening to the public.", words: [{ start: 6 }] }];
  const sh = [{ id: "SC0001-1", scene: "SC0001", start: 2, end: 32, seconds: 30, type: "map", subject: "Kansas City" }, { id: "SC0002-1", scene: "SC0002", start: 32, end: 66, seconds: 34, type: "live-video", subject: "hotel" }];
  const f = attentionFindings(sh, sc);
  assert.ok(f.some((x) => x.code === "opening-weak" && x.scene === "SC0001"), "a late, weak first picture is reported");
  assert.ok(f.some((x) => x.code === "retention-risk" && x.scene === "SC0002"), "a 34 s scene with nothing designed is a risk");
  assert.ok(f.every((x) => REHOOK_CODES.includes(x.code)));
  assert.ok(collectFindings({ shots: sh, scenes: sc }).some((x) => x.source === "hook"));
});
