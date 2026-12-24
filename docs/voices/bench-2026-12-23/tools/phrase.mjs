// phrase.mjs <out.wav> <narratorId> <speed> <master 0|1> : the phrase-long read (a sentence in one breath) for any narrator, to compare timbres under one read
import { getNarrator, planNarration, DELIVERY_PRESETS } from "/home/user/ai.x.com/engine/src/narrator.mjs";
import { kokoroWorker } from "/home/user/ai.x.com/render/narrate.mjs";
import { masterVoice } from "/home/user/ai.x.com/render/narration-master.mjs";
import { readFileSync, writeFileSync } from "node:fs"; import { spawnSync } from "node:child_process";
const [out, id, sp, mas] = process.argv.slice(2); const S = "/tmp/vb"; const n = getNarrator(id); const speed = Number(sp);
const LIFT = id.includes("-f") ? [["af_kore", .43], ["af_heart", .47], ["af_bella", .1]] : [["am_liam", .45], ["am_puck", .25], ["am_michael", .3]];
const w = kokoroWorker({ python: `${S}/venv/bin/python`, model: `${S}/models/kokoro/kokoro-v1.0.onnx`, voices: `${S}/models/kokoro/voices-v1.0.bin` });
const plan = planNarration({ lines: readFileSync(`${S}/bench/passage.txt`, "utf8").split("\n\n").map((text, i) => ({ scene: `P${i}`, text })), preset: DELIVERY_PRESETS.cinematic });
const list = [];
for (const job of plan.jobs) {
  const f = `${out}.${job.scene}.wav`;
  const sentences = job.sentences.map((s, i) => { const c = s.text.trim().split(/\s+/).length, q = /[?!]["”’)\]]*\s*$/.test(s.text), lift = q || c <= 6, end = i === job.sentences.length - 1; const pauseAfter = end ? .15 : /\?\s*$/.test(s.text) ? .6 : .5; const r = speed * (c <= 6 ? .95 : 1);
    return { text: s.said, pauseAfter, clauses: c <= 35 && s.said.length <= 240 ? [{ text: s.said, speed: r, pauseAfter, ...(lift ? { prosody: LIFT } : {}) }] : s.clauses.map((x, k) => ({ text: x.said, speed: r, pauseAfter: k === s.clauses.length - 1 ? pauseAfter : .2 })) }; });
  const r = await w.speak({ out: f, voice: n.voice, ...(n.prosody ? { prosody: n.prosody } : {}), speed, lang: "en-us", sentences }); if (r.error) throw new Error(r.error);
  if (mas === "1") { await masterVoice({ inFile: f, outFile: `${f}.m.wav` }); list.push(`${f}.m.wav`); } else list.push(f);
}
w.close();
spawnSync("ffmpeg", ["-nostdin", "-loglevel", "error", "-y", ...list.flatMap((f) => ["-i", f]), "-filter_complex", `${list.map((_, i) => `[${i}]aresample=24000,apad=pad_dur=${i === list.length - 1 ? 0 : .4}[a${i}]`).join(";")};${list.map((_, i) => `[a${i}]`).join("")}concat=n=${list.length}:v=0:a=1,loudnorm=I=-16:TP=-1.5:LRA=11`, "-ac", "1", "-ar", "44100", out]);
