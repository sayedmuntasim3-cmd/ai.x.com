import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { audienceNotes } from "../src/script-doctor.mjs";
import { kitMarkdown, uploadKit } from "../src/upload-kit.mjs";
import { voicePanel } from "../src/voice-crew.mjs";

const profile = JSON.parse(readFileSync(new URL("../data/audience-profile.json", import.meta.url), "utf8"));
const filler = "The town sat beside the river. Farmers sold grain there. The mill had two wheels. A road ran north. The church had a bell. Children walked to school. The bank opened in spring. A train stopped twice a day.";
const scenes = [{ sc: "SC0001", start: 0, end: 5, narration: "The dam broke on a Saturday morning." }, { sc: "SC0002", start: 5, end: 10, narration: "Eleven people died." }];

test("every point has evidence, a kind and a rule; a public point has a link", () => {
  for (const p of profile.points) {
    assert.ok(p.claim && p.rule && p.scope && p.sources.length, p.id);
    assert.ok(["measured", "published", "opinion"].includes(p.kind), p.id);
    if (p.kind === "published") assert.ok(p.sources.every((s) => s.startsWith("https://")), p.id);
  }
  for (const p of profile.packaging) assert.ok(profile.points.some((x) => x.id === p.point), p.point);
});

test("a narration that never says why, and shouts, is flagged with timecodes; its words are untouched", () => {
  const text = `It was a shocking sight. ${filler} The dam broke.`;
  const notes = audienceNotes({ text, profile });
  assert.deepEqual(notes.map((n) => n.code).sort(), ["audience-cause-late", "audience-cause-thin", "audience-shout"]);
  assert.match(notes.find((n) => n.code === "audience-shout").detail, /shocking sight/);
});

test("a narration that asks why early and explains the cause is not flagged; no profile, no notes", () => {
  const text = `Why did a new dam fail? ${filler} It failed because water moved through the rock. The reason was a crack. Investigators found that the core washed away.`;
  assert.deepEqual(audienceNotes({ text, profile }), []);
  assert.deepEqual(audienceNotes({ text, profile: undefined }), []);
});

test("the viewer panel is this audience, and the shared panel without a profile", async () => {
  /** @type {string[]} */
  const seen = [];
  const brain = { call: async (/** @type {any} */ r) => { seen.push(r.system[0].text); return { text: '{"stayScore": 7, "why": "ok"}' }; } };
  await voicePanel({ brain, scenes, shots: [], audience: profile });
  await voicePanel({ brain, scenes, shots: [] });
  assert.equal(seen[0], profile.panel.system);
  assert.match(seen[1], /US and the UK/);
});

test("the upload kit carries the audience's packaging rules", () => {
  const kit = uploadKit({ topic: "Teton Dam", scenes, audience: profile });
  assert.equal(kit.audienceTips.length, profile.packaging.length);
  assert.match(kitMarkdown(kit), /## For this audience/);
});

test("a shouting word counts only as a promise: in the title or the first 30 seconds, not in mid-film speech", () => {
  const shout = (text, title) => audienceNotes({ text, title, profile }).filter((n) => n.code === "audience-shout").length;
  assert.equal(shout(`${filler} ${filler} It needed an unbelievable amount of rock.`), 0);
  assert.equal(shout(`You will not believe this unbelievable dam. ${filler}`), 1);
  assert.equal(shout(`${filler} It broke.`, "The Shocking Truth About a Dam"), 1);
});

test("British spelling is listed once per word, and American spelling is not flagged", () => {
  const found = (/** @type {string} */ t) => audienceNotes({ text: `${filler} ${t}`, profile }).filter((n) => n.code === "audience-british-spelling");
  assert.deepEqual(found("The neighbourhood lost its defence. The neighbourhood flooded.").map((n) => n.detail.split(": ")[1]), ["neighbourhood, defence"]);
  assert.deepEqual(found("The neighborhood lost its defense, its gray center and five-story tower."), []);
});
