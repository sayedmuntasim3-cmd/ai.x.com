#!/usr/bin/env node
/**
 * Checks a script's visuals file and shows what it adds (docs/missions/any-story/VISUALS-PROMPT.md).
 *   node scripts/check-visuals.mjs docs/voices/v5/<name>.txt
 * Reads <name>.facts.md and <name>.visuals.json beside it; prints every refused entry with its reason and the share of the film
 * on screen as drawings, without and with the named ones (a replay: 0.4 s a word, 5 s plain pictures).
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { planSequences, applySequences } from "../render/explain-sequences.mjs";
import { GENERAL, planGeneral } from "../render/explain-general.mjs";

const read = (/** @type {string} */ f) => (existsSync(f) ? readFileSync(f, "utf8") : "");

/** One script as the film's own planners see it. @param {string} script @param {{ drawings?: any[], facts?: string, never?: string[], topic?: string }} [o] */
export function replay(script, o = {}) {
  let t = 0;
  const words = script.split(/\s+/).filter(Boolean).map((text) => ({ text, start: +(t).toFixed(2), end: +((t += 0.4) - 0.02).toFixed(2) }));
  const video = [];
  for (let s = 0, i = 0; s < t; s += 5, i += 1) video.push({ id: `S${i}`, type: "clip", still: true, url: `u${i}`, start: s, end: Math.min(t, s + 5), frames: Math.round((Math.min(t, s + 5) - s) * 30) });
  const own = planSequences(words, { topic: o.topic ?? "", never: o.never });
  /** @type {any[]} */ const refused = [];
  const general = planGeneral(words, { topic: o.topic ?? "", taken: own, drawings: o.drawings, facts: o.facts, refused });
  const sq = applySequences(video, [...own, ...general].sort((a, b) => a.start - b.start), { fps: 30, duration: t, perFilm: GENERAL.perFilm });
  const drawn = sq.video.filter((v) => v.sequence).reduce((n, v) => n + v.end - v.start, 0);
  return { words, seconds: t, own, general, placed: sq.placed, left: sq.left, video: sq.video, refused, share: drawn / t };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file || !existsSync(file)) { console.error("usage: node scripts/check-visuals.mjs <script>.txt"); process.exit(2); }
  const base = file.replace(/(-read)?\.txt$/, ""), script = readFileSync(file, "utf8");
  const plan = JSON.parse(read(`${base}.visuals.json`) || "{}"), facts = read(`${base}.facts.md`);
  const before = replay(script, { never: plan.never }), after = replay(script, { never: plan.never, drawings: plan.drawings, facts });
  const named = (plan.drawings ?? []).filter((/** @type {any} */ d) => d.scene !== "none").length;
  for (const r of after.refused) console.log(`REFUSED ${r.scene} "${r.quote.slice(0, 60)}": ${r.why}`);
  console.log(`${named} named, ${after.refused.length} refused. Share of the film as drawings (replay): ${(before.share * 100).toFixed(1)} % -> ${(after.share * 100).toFixed(1)} %`);
  if (process.argv.includes("--list")) for (const p of after.placed) console.log(`${p.at.toFixed(0)} s ${p.scene} ${p.seconds.toFixed(0)} s${after.video.find((v) => v.sequence === p.id)?.graphic?.data?.failure ? ` [3D ${after.video.find((v) => v.sequence === p.id).graphic.data.failure.shot}]` : ""} | ${after.general.find((g) => g.scene === p.scene && Math.abs(g.start - p.at) < 2)?.text?.slice(0, 160) ?? "(prepared scene)"}`);
  process.exit(after.refused.length ? 1 : 0);
}
