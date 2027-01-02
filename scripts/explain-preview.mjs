// Look at stage 3 (render/explain-sequences.mjs) without a film.
//   node scripts/explain-preview.mjs scripts docs/voices/*.txt         which scenes each script gets, from its words alone
//   node scripts/explain-preview.mjs plan out/film.timeline.json      a finished film's plan with the explanations put in: share before and after, gaps
//   node scripts/explain-preview.mjs sheet chainBridge out.png [wide]  every action of one scene, one frame each
// In a cloud container set CHROMIUM=/opt/pw-browsers/chromium for `sheet`.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { createRequire } from "node:module";
import { planSequences, applySequences } from "../render/explain-sequences.mjs";
import { SCENES, EXPLAIN_SCENE } from "../render/explain-scenes.mjs";
import { drawingTime } from "../engine/src/film-recipe.mjs";

const [mode, ...rest] = process.argv.slice(2);
const pct = (/** @type {number} */ x) => `${(100 * x).toFixed(1)} %`;
if (mode === "scripts") {
  for (const f of rest) {
    let t = 0;
    const words = readFileSync(f, "utf8").replace(/^#.*$/gm, "").replace(/\[[^\]]*\]/g, "").split(/\s+/).filter(Boolean).map((text) => { const start = t; t += 0.36 + (/[.!?]$/.test(text) ? 0.5 : /,$/.test(text) ? 0.2 : 0); return { text, start, end: start + 0.34 }; });
    const q = planSequences(words, { topic: basename(f) });
    const shown = q.reduce((n, x) => n + x.end - x.start - x.holes.reduce((/** @type {number} */ m, /** @type {number[]} */ [a, b]) => m + b - a, 0), 0);
    console.log(basename(f).padEnd(46), `${(t / 60).toFixed(0)} min`, pct(t ? shown / t : 0), q.map((x) => `${x.scene}@${x.start.toFixed(0)}s:${x.cues.length}`).join(" "));
  }
} else if (mode === "plan") {
  for (const f of rest) {
    const j = JSON.parse(readFileSync(f, "utf8"));
    const q = planSequences(j.captions.flatMap((/** @type {any} */ c) => c.words ?? []), { topic: j.video[0]?.filmTopic ?? "" });
    const r = applySequences(j.video, q, { fps: j.fps, duration: j.durationSeconds });
    for (const x of r.placed) console.log(`${x.scene} at ${x.at.toFixed(1)} s, ${x.seconds.toFixed(1)} s, ${x.shots} shots: ${x.actions.join(" ")}`);
    for (const x of r.left) console.log(`left: ${x.scene} at ${x.at.toFixed(1)} s (${x.why})`);
    let e = 0;
    for (const v of r.video) { if (Math.abs(v.start - e) > 0.002) console.log(`GAP at ${v.id}: ${e} to ${v.start}`); e = v.end; }
    console.log(`drawing time ${pct(drawingTime(j.video, j.durationSeconds).share)} -> ${pct(drawingTime(r.video, j.durationSeconds).share)} (a replay of the plan, not a film)`);
  }
} else if (mode === "sheet" && SCENES[rest[0]]) {
  const [name, out, wide] = rest, s = SCENES[name], A = Object.keys(s.actions), step = 6, span = A.length * step + 2;
  const { chromium } = createRequire(import.meta.url)("playwright");
  const shots = wide ? [{ from: 0, to: span, x: 800, y: 450, z: 1 }] : A.map((a, i) => ({ from: i * step, to: i === A.length - 1 ? span : (i + 1) * step, x: s.actions[a].focus[0], y: s.actions[a].focus[1], z: s.actions[a].focus[2] }));
  const data = { scene: name, sequence: "EX1", span, offset: 0, cues: A.map((a, i) => ({ a, at: i * step + 0.5 })), shots, ...(s.facts ? s.facts("") : {}), sides: ["West side", "East side"], slide: true };
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  p.on("pageerror", (e) => console.log("page error:", e.message));
  await p.setContent(EXPLAIN_SCENE.html(data, { width: 960, height: 540, seconds: span, fps: 30 }));
  await p.evaluate(() => document.fonts.ready.then(() => true));
  const shotsOf = [];
  for (let i = 0; i < A.length; i += 1) { await p.evaluate((t) => /** @type {any} */ (window).__seek(t), i * step + 4.6); shotsOf.push((await p.screenshot({ type: "jpeg", quality: 80 })).toString("base64")); }
  await p.setViewportSize({ width: 1500, height: Math.ceil(A.length / 3) * 281 });
  await p.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(3,500px)">${shotsOf.map((x) => `<img width=500 height=281 src="data:image/jpeg;base64,${x}">`).join("")}`);
  await p.screenshot({ path: out });
  await b.close();
} else console.log(`usage: scripts <txt...> | plan <timeline.json...> | sheet <${Object.keys(SCENES).join("|")}> <out.png> [wide]`);
