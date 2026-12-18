#!/usr/bin/env node
/**
 * The upload kit of a FINISHED film: the planning-time kit (run/upload-kit.json) gets the real credits of the render
 * (every picture's source page and licence from out/film.report.json, every music track, the AI-illustration
 * disclosure). Writes out/upload-kit.json, out/upload-kit.md and out/credits.txt; the planning-time files stay untouched.
 *
 *   node render/kit-finish.mjs --run run --out out [--music music]
 * `--music` is the folder holding music-kit.json / score-kit.json (the workflow's music/; default <run>/music).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { finishCredits, withCredits } from "../engine/src/kit-credits.mjs";
import { musicAttribution, musicCreditsFromRun } from "./music-kit.mjs";

/** @param {string} file */
const readJson = (file) => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; } };

/** @param {{ run: string, out: string, music?: string }} o */
export function kitFinish(o) {
  const kit = readJson(join(o.run, "upload-kit.json"));
  const report = readJson(join(o.out, "film.report.json"));
  if (!kit || !report) return null;
  const timeline = readJson(join(o.out, "film.timeline.json"));
  const fin = finishCredits({ report, timeline, music: musicCreditsFromRun(o.music ?? join(o.run, "music")), musicAttribution });
  const description = withCredits(String(kit.description ?? ""), fin.block);
  const advice = [...(kit.advice ?? [])];
  if (fin.aiNote && !advice.includes(fin.aiNote)) advice.push(fin.aiNote);
  const done = { ...kit, description, advice, aiIllustrations: fin.aiIllustrations || kit.aiIllustrations || 0, aiNote: fin.aiNote || kit.aiNote || "", safety: [...(kit.safety ?? []).filter((x) => x?.code !== "licence-unsafe"), ...fin.safety], credits: { unsafe: fin.licence.unsafe.length, safePictures: fin.licence.safe, pictures: fin.pictures.sources.length, unlicensed: fin.pictures.unlicensed.length, music: fin.musicLines.length }, finalChecks: fin.checks };
  writeFileSync(join(o.out, "upload-kit.json"), JSON.stringify(done, null, 1));
  writeFileSync(join(o.out, "credits.txt"), fin.creditsText);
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
