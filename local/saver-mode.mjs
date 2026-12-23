#!/usr/bin/env node
/**
 * Did this film run at full strength, or in saver mode (a stage finished without the model it asked for)? One clear line in
 * the run's summary, <film>.saver.json, and the same flag inside <film>.scorecard.json and .md, on every film.
 *   node local/saver-mode.mjs --film out/film --run run --out out
 * It reads what the stages themselves left: run/brain-coverage.json, run/pictures.log, out/shot-check.json. The rules are
 * those of local/capacity-report.mjs `starved`, so a film and the capacity report never disagree. Never fails a film.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { msg } from "../engine/src/messages.mjs";
import { capacityRow, starved } from "./capacity-report.mjs";

/** Reviews that never change a picture or a cut on their own. @type {Record<string, string>} */
const OTHER = { RC: "research crew", V6: "plan audit", V7: "viewer panel", V8: "Boss notes and chapter names" };

/** @param {{ coverage?: any, picturesLog?: string, shotCheck?: any }} f */
export function saverMode(f) {
  const row = capacityRow(String(f.picturesLog ?? ""), "");
  // A stage our own brain did is covered, even when one small question of it (the film's name) was left to code.
  const ours = new Set((f.coverage?.ranOnOwn ?? []).map((/** @type {any} */ x) => String(x.stage)));
  row.stagesOnCode = (Array.isArray(f.coverage?.ranOnCode) ? f.coverage.ranOnCode.map(String) : []).filter((/** @type {string} */ s) => !ours.has(s));
  row.finalUnread = Number.isFinite(Number(f.shotCheck?.unread)) ? Number(f.shotCheck.unread) : null;
  const s = starved(row), own = f.coverage?.own?.asked ?? 0;
  /** What could not be read is said, never taken for full strength. */
  const unknown = [f.coverage ? "" : "the planning record", f.picturesLog ? "" : "the picture log", f.shotCheck ? "" : "the final check"].filter(Boolean);
  const reasons = [...s.reasons, ...(unknown.length ? [`no record of ${unknown.join(", ")}`] : [])];
  return { saver: reasons.length > 0, reasons, inCode: row.stagesOnCode.filter((/** @type {string} */ s) => !["V3", "V4", "V5"].includes(s)).map((/** @type {string} */ s) => OTHER[s] ?? s), ownEyes: row.ownEyes, ownBrainQuestions: Number(own) || 0 };
}

function main() {
  const arg = (/** @type {string} */ k, /** @type {string} */ d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const film = arg("--film", "out/film"), run = arg("--run", "run"), out = arg("--out", "out");
  const json = (/** @type {string} */ p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };
  const log = join(run, "pictures.log");
  const s = saverMode({ coverage: json(join(run, "brain-coverage.json")), picturesLog: existsSync(log) ? readFileSync(log, "utf8") : "", shotCheck: json(join(out, "shot-check.json")) });
  const m = s.saver ? msg("voice.saverMode", { n: s.reasons.length, reasons: s.reasons.join("; ") }) : msg("voice.fullStrength");
  const also = s.inCode.length ? ` (done in code, not by a brain: ${s.inCode.join(", ")})` : "";
  const record = { ...s, en: m.en, bn: m.bn, outside: process.env.ZUPONA_OUTSIDE === "off" ? "off" : "on" };
  writeFileSync(`${film}.saver.json`, JSON.stringify(record, null, 1));
  const card = json(`${film}.scorecard.json`);
  if (card) writeFileSync(`${film}.scorecard.json`, JSON.stringify({ ...card, saverMode: record }, null, 1));
  if (existsSync(`${film}.scorecard.md`)) writeFileSync(`${film}.scorecard.md`, `${readFileSync(`${film}.scorecard.md`, "utf8").trimEnd()}\n\n**${m.en}**${also}\n`);
  console.log(`\n**${m.en}**${also}\n\n${m.bn}`);
  if (s.saver) console.error(`::warning::${m.en}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) try { main(); } catch (e) { console.log(`Saver mode could not be read: ${String(/** @type {any} */ (e)?.message ?? e).slice(0, 160)}`); }
