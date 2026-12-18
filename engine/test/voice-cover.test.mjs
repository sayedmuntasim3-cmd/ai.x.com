import test from "node:test";
import assert from "node:assert/strict";
import { coverVoice } from "../src/voice-cover.mjs";

/** h:mm:ss.sss @param {number} s */
const sceneClock = (s) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${(s % 60).toFixed(3).padStart(6, "0")}`;
import { parseSceneLines } from "../src/scene-lines.mjs";
import { buildTimeline } from "../src/timeline.mjs";

// Film 2dfa4afb: a 598.4 s voice whose re-made script stopped at SC0053, 420.7 s, so the film came out 7 minutes long.
const voice = 598.4;
const scriptEnd = 420.7;
const line = (/** @type {number} */ i, /** @type {number} */ a, /** @type {number} */ b) => `SC${String(i).padStart(4, "0")} | ${sceneClock(a)}-${sceneClock(b)} | NARR: words of scene ${i} | SHOTS: (1) ${sceneClock(a)}-${sceneClock(b)} a dam at dusk`;
const lines = [];
for (let i = 1, t = 0; t < scriptEnd - 0.01; i++) { const b = Math.min(scriptEnd, t + 7.9); lines.push(line(i, t, b)); t = b; }
const markdown = lines.join("\n");
const words = [];
for (let t = 0; t < voice - 0.3; t += 0.4) words.push({ text: `w${Math.round(t * 10)}`, start: t, end: t + 0.35 });
// The pack's own shot rows go on to the end of the voice (scenes SC0060 on).
const rows = [];
for (let i = 60, t = scriptEnd; t < voice - 0.5; i++) {
  const b = Math.min(voice, t + 8);
  rows.push({ scene: `SC${String(i).padStart(4, "0")}`, shot: 1, start: t, end: (t + b) / 2, query: `bridge collapse ${i}`, url: `https://example.org/${i}a.jpg` });
  rows.push({ scene: `SC${String(i).padStart(4, "0")}`, shot: 2, start: (t + b) / 2, end: b, query: `rescue crews ${i}`, url: `https://example.org/${i}b.jpg` });
  t = b;
}

test("a script that stops before the voice is carried on to the voice's end from the film's own shots", () => {
  const out = coverVoice({ markdown, rows, words, voiceSeconds: voice });
  assert.ok(out.added > 0);
  assert.ok(out.fromRows > 0);
  assert.equal(Math.round(out.scriptEnd * 10), 4207);
  const scenes = parseSceneLines(out.markdown);
  const end = Math.max(...scenes.map((s) => s.end));
  assert.ok(Math.abs(end - voice) < 0.35, `scenes end at ${end}`);
  assert.ok(scenes.find((s) => s.sc === "SC0060")?.raw.includes("bridge collapse 60"));
  // Ordered and gap-free past the old end.
  const tail = scenes.filter((s) => s.start >= scriptEnd - 0.01).sort((a, b) => a.start - b.start);
  for (let k = 1; k < tail.length; k++) assert.ok(tail[k].start >= tail[k - 1].end - 0.01 && tail[k].start - tail[k - 1].end < 0.35);
  const timeline = buildTimeline({ chapters: [{ id: "C1", markdown: out.markdown, media: { shots: rows } }], voice: {} });
  const last = Math.max(...timeline.video.map((/** @type {any} */ v) => v.end ?? v.endSeconds ?? 0));
  assert.ok(last > voice - 1, `the picture ends at ${last}`);
});

test("with no shot rows the rest of the voice still gets scenes, carried by its words", () => {
  const out = coverVoice({ markdown, rows: [], words, voiceSeconds: voice });
  const scenes = parseSceneLines(out.markdown);
  assert.equal(out.fromRows, 0);
  assert.ok(Math.max(...scenes.map((s) => s.end)) > voice - 0.35);
  assert.ok(scenes.every((s) => s.seconds <= 8.01));
  assert.ok(scenes.at(-1)?.narration.startsWith("w"));
});

test("a script that already covers the voice is left exactly as it was", () => {
  for (const v of [scriptEnd, scriptEnd + 1.2, NaN]) {
    const out = coverVoice({ markdown, rows, words, voiceSeconds: v });
    assert.equal(out.added, 0);
    assert.equal(out.markdown, markdown);
  }
});
