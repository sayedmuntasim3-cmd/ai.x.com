#!/usr/bin/env node
/**
 * The upload kit of a FINISHED film: the planning-time kit (run/upload-kit.json) gets the real credits of the render
 * (every picture's source page and licence from out/film.report.json, every music track, the AI-illustration
 * disclosure). Writes out/upload-kit.json, out/upload-kit.md, out/credits.txt and out/sources-by-time.tsv (what is on screen
 * when, for tracing a claim); the planning-time files stay untouched.
 *
 *   node render/kit-finish.mjs --run run --out out [--music music]
 * `--music` is the folder holding music-kit.json / score-kit.json (the workflow's music/; default <run>/music).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { finishCredits, withCredits } from "../engine/src/kit-credits.mjs";
import { shotAuthor } from "../engine/src/credit-chips.mjs";
import { cinemaOf } from "./cinema/cinema-shots.mjs";
import { musicAttribution, musicCreditsFromRun } from "./music-kit.mjs";

/** @param {string} file */
const readJson = (file) => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; } };

/** "00:12:31". @param {number} t */
const tc = (t) => { const s = Math.max(0, Math.floor(Number(t) || 0)); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, "0")).join(":"); };

/**
 * Where every borrowed picture sits in the film, by time: a claim or a warning names a time, and this file names what is
 * on screen then, its source page and its licence (owner, 21 Dec: borrowed material is used, and a claim must be traceable).
 * Our own cards, drawings and the creator's own files are left out. Tab-separated, one shot a line, in film order.
 * @param {any} timeline out/film.timeline.json
 */
export function sourceLog(timeline) {
  const rows = ["start	end	shot	licence	author	source page	file"];
  for (const v of timeline?.video ?? []) {
    if (v?.type !== "clip" || !v.url || /^file:|\/own\//.test(String(v.url)) || v.illustration) continue;
    rows.push([tc(v.start), tc(v.end), v.id, String(v.licence ?? "unknown"), shotAuthor(v), String(v.sourcePageUrl ?? ""), String(v.url)].map((x) => String(x).replace(/[\t\n]+/g, " ")).join("\t"));
  }
  return `${rows.join("\n")}\n`;
}

/** @param {{ run: string, out: string, music?: string }} o */
export function kitFinish(o) {
  const kit = readJson(join(o.run, "upload-kit.json"));
  const report = readJson(join(o.out, "film.report.json"));
  if (!kit || !report) return null;
  const timeline = readJson(join(o.out, "film.timeline.json"));
  const fin = finishCredits({ report, timeline, music: musicCreditsFromRun(o.music ?? join(o.run, "music")), musicAttribution });
  // The higher of the counts: the kit's (before the render) and the film's own (the shots as drawn). A disclosure is never short.
  const ai = Math.max(fin.aiIllustrations || 0, Number(kit.aiIllustrations) || 0, Number(timeline?.aiIllustrations) || 0);
  const aiNote = ai ? `${ai} AI illustration shot(s): set "Altered or synthetic content" to Yes in YouTube Studio` : kit.aiNote || "";
  const said = String(kit.description ?? "");
  const disclosure = ai && !said.includes("Altered or synthetic content") ? `\n\nAltered or synthetic content: ${ai} illustration shot(s) in this film are AI-generated reconstructions, labelled "Illustration" on screen.` : "";
  // Cinema 3D (render/cinema/): a filmed reconstruction looks like footage, so YouTube's rule asks for the same answer.
  const rebuilt = (timeline?.video ?? []).filter((/** @type {any} */ v) => cinemaOf(v)).length;
  const today = (timeline?.video ?? []).filter((/** @type {any} */ v) => cinemaOf(v)?.today).length;
  const rebuiltLine = rebuilt && !said.includes("3D reconstruction") ? `\n\n${ai ? "" : "Altered or synthetic content: "}${rebuilt} shot(s) are 3D reconstructions, labelled on screen (${today === rebuilt ? "" : `"3D reconstruction"${today ? ' or ' : ""}`}${today ? `"The place today"` : ""}): the present ground from U.S. Geological Survey heights and aerial photographs${today === rebuilt ? "" : ", the water computed; its timing is shortened"}.` : "";
  const description = withCredits(said + disclosure + rebuiltLine, fin.block);
  const advice = [...(kit.advice ?? [])];
  if (rebuilt) advice.push(`${rebuilt} 3D reconstruction shot(s): set "Altered or synthetic content" to Yes in YouTube Studio`);
  if (aiNote && !advice.includes(aiNote)) advice.push(aiNote);
  const done = { ...kit, description, advice, aiIllustrations: ai, reconstructions: rebuilt, aiNote, safety: [...(kit.safety ?? []).filter((x) => x?.code !== "licence-unsafe"), ...fin.safety], credits: { unsafe: fin.licence.unsafe.length, safePictures: fin.licence.safe, pictures: fin.pictures.sources.length, unlicensed: fin.pictures.unlicensed.length, music: fin.musicLines.length }, finalChecks: fin.checks };
  writeFileSync(join(o.out, "upload-kit.json"), JSON.stringify(done, null, 1));
  writeFileSync(join(o.out, "credits.txt"), fin.creditsText);
  if (timeline) writeFileSync(join(o.out, "sources-by-time.tsv"), sourceLog(timeline));
  const md = existsSync(join(o.run, "upload-kit.md")) ? readFileSync(join(o.run, "upload-kit.md"), "utf8") : "# Upload kit\n";
  const old = String(kit.description ?? "");
  const mdOut = old && md.includes(old) ? md.replace(old, description) : md;
  const flags = fin.licence.unsafe.length ? `## LICENCE FLAGS (fix before upload)\n${fin.licence.unsafe.map((u) => `- ${u.licence}: ${u.page}`).join("\n")}\n\n` : "";
  writeFileSync(join(o.out, "upload-kit.md"), `${flags}${mdOut}\n## After the render: credits\n${fin.checks.map((c) => `- ${c.code}: ${c.ok ? "pass" : "FAIL"} (${c.detail})`).join("\n")}\n`);
  return { ...fin, description };
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({ args: process.argv.slice(2), options: { run: { type: "string" }, out: { type: "string" }, music: { type: "string" } } });
  if (!values.run || !values.out) { console.error("Usage: node render/kit-finish.mjs --run run --out out"); process.exit(2); }
  const r = kitFinish({ run: values.run, out: values.out, music: values.music });
  if (!r) { console.log("no upload kit or no film report: nothing to finish"); process.exit(0); }
  for (const c of r.checks) console.log(`${c.ok ? "ok  " : "FAIL"} ${c.code}: ${c.detail}`);
}
