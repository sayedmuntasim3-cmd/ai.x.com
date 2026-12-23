#!/usr/bin/env node
/**
 * How long our own planning brain takes on this machine for a whole script, through the film's real stages.
 *   ZUPONA_OWN_BRAIN_URL=http://127.0.0.1:8093/v1 node local/own-brain-bench.mjs [--script docs/voices/v2/12-teton-dam-v2.txt] [--words 5000] [--out run/own-brain-bench.json]
 * No voice is needed: the words get the narrator's average pace. Nothing here says whether the plan is GOOD; read the beats.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { directEdit, planBeats } from "../engine/src/shot-plan.mjs";
import { planVoiceVisuals } from "../engine/src/voice-visuals.mjs";
import { understandVoice } from "../engine/src/voice-understand.mjs";
import { writeQueries } from "../render/asset-rank/rerank.mjs";
import { ownBrainFromEnv } from "./own-brain.mjs";

const arg = (/** @type {string} */ k, /** @type {string} */ d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const topic = arg("--topic", "Teton Dam");
const text = (await readFile(arg("--script", "docs/voices/v2/12-teton-dam-v2.txt"), "utf8")).split(/\s+/).filter(Boolean).slice(0, Number(arg("--words", "5000")));
let at = 0;
const words = text.map((w) => { const start = at; at += 0.36 + (/[.?!]$/.test(w) ? 0.45 : 0); return { text: w, start, end: start + 0.36 }; });
const u = understandVoice({ transcript: { words, language: "en" }, totalSeconds: at, kind: "narration" });
const brain = /** @type {any} */ (ownBrainFromEnv(process.env, { log: (l) => console.log(l) }));
if (!brain) { console.error("own-brain-bench: ZUPONA_OWN_BRAIN_URL is not set"); process.exit(2); }
const beats = await planBeats({ brain, scenes: u.scenes, structure: u.structure, topic });
const plan = await planVoiceVisuals({ brain, scenes: u.scenes, structure: u.structure, topic });
const edit = await directEdit({ markdown: plan.markdown, brain });
const shots = u.scenes.flatMap((/** @type {any} */ s) => { const w = s.narration.split(/\s+/), h = Math.ceil(w.length / 2); return [w.slice(0, h), w.slice(h)].filter((x) => x.length > 3).map((x, i) => ({ id: `${s.sc}-${i + 1}`, heard: x.join(" "), sentence: s.narration })); });
const q = await writeQueries({ brain, shots, world: /** @type {any} */ ({ country: "United States" }), topic });
const byBrain = [...q.queries.values()].filter((x) => x.by === "brain").length;
console.log(`own brain bench: ${(at / 60).toFixed(1)} min of voice, ${u.scenes.length} scenes: ${beats.beats.filter((/** @type {any} */ b) => b.by === "brain").length} of ${beats.beats.length} beats, ${edit.edit.scenes.length} edited scenes, searches for ${byBrain} of ${shots.length} shots; ${brain.stats.asked} questions, ${brain.stats.reused} reused, ${(brain.stats.seconds / 60).toFixed(1)} minutes`);
const out = arg("--out", "run/own-brain-bench.json");
await mkdir(dirname(out), { recursive: true });
await writeFile(out, JSON.stringify({ stats: brain.stats, beats: beats.beats, edit: edit.edit, queries: [...q.queries] }, null, 1));
