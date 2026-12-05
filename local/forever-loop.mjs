#!/usr/bin/env node
/**
 * Box 15: the forever loop's driver for the Boss session.
 *   node local/forever-loop.mjs next            which voice to run next, and whether the loop is finished
 *   node local/forever-loop.mjs log <voice> <run> <score|-> <misses> "<fix>" <pr|->    append the round to PROOF-LOG.md
 * It needs no key itself; starting the film (the Worker's ticket path) does.
 */
import { appendFileSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { loopStopped, nextVoice, roundRow, roundsFrom } from "../engine/src/forever-loop.mjs";

const LOG = "docs/missions/round3/PROOF-LOG.md";
const md = existsSync(LOG) ? readFileSync(LOG, "utf8") : "";
const rounds = roundsFrom(md);
const [cmd, ...rest] = process.argv.slice(2);
if (cmd === "next") {
  if (loopStopped(rounds)) console.log("The loop is finished: the last 3 films scored 9/10 or more.");
  else console.log(`Round ${rounds.length + 1}: run ${nextVoice(readdirSync("docs/voices"), rounds)} (docs/voices) through voice-film.yml, then node local/film-proof.mjs --film out/film`);
} else if (cmd === "log") {
  const [voice, run, score, misses, fix, pr] = rest;
  if (!md.includes("## Forever loop")) appendFileSync(LOG, "\n## Forever loop (Box 15): one row per round\n\n| round | voice | run | score | misses | fix (platform) | PR |\n|---|---|---|---|---|---|---|\n");
  appendFileSync(LOG, roundRow({ round: rounds.length + 1, voice, run: run === "-" ? null : run, score: score === "-" ? null : Number(score), misses: Number(misses), fix: fix || null, pr: pr === "-" ? null : pr ?? null }) + "\n");
  console.log("logged round " + (rounds.length + 1));
} else console.error("usage: node local/forever-loop.mjs next | log <voice> <run> <score|-> <misses> \"<fix>\" <pr|->");
