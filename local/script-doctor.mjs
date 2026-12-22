#!/usr/bin/env node
/**
 * The story doctor on the command line: notes, scorecard, fact check and an improved version of a draft.
 *
 *   node local/script-doctor.mjs --script draft.txt --topic "Teton Dam" [--out dir] [--brain] [--lang bn]
 *
 * Writes story-doctor.md and improved.txt; the draft itself is never touched. Without --brain nothing is asked of any
 * model. With it, the free brain in GROQ_API_KEY rewrites part by part, guarded (engine/src/script-doctor.mjs).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { doctorScript, doctorWithBrain } from "../engine/src/script-doctor.mjs";
import { doctorMarkdown } from "../engine/src/doctor-report.mjs";
import { factCheck } from "../engine/src/fact-check.mjs";
import { FLAGGED } from "../engine/src/fact-report.mjs";
import { groqModel } from "../worker/groq.mjs";
import { factsFor } from "./fact-pack.mjs";

/** @type {Record<string, string | true>} */
const a = {};
for (let i = 2; i < process.argv.length; i += 1) { const k = process.argv[i]; if (k.startsWith("--")) { const v = process.argv[i + 1]; if (v && !v.startsWith("--")) { a[k.slice(2)] = v; i += 1; } else a[k.slice(2)] = true; } }
if (typeof a.script !== "string" || typeof a.topic !== "string") { console.error('Usage: node local/script-doctor.mjs --script draft.txt --topic "Teton Dam" [--out dir] [--brain] [--lang bn]'); process.exit(2); }
const text = await readFile(a.script, "utf8"), topic = a.topic, out = typeof a.out === "string" ? a.out : ".";
const { pack, check } = await factsFor({ topic, text, log: (s) => console.log(s) });
const r = await doctorWithBrain({ text, topic, pack, brain: a.brain ? groqModel({ apiKey: process.env.GROQ_API_KEY ?? "" }) : null, log: (s) => console.log(s) });
await mkdir(out, { recursive: true });
await writeFile(join(out, "improved.txt"), `${r.text}\n`);
await writeFile(join(out, "story-doctor.md"), doctorMarkdown({ ...r, topic, check, sources: pack.sources.length, lang: a.lang === "bn" ? "bn" : "en" }));
// The new version must not say anything false that the draft did not.
const flags = (/** @type {any} */ c) => c.findings.filter((/** @type {any} */ f) => FLAGGED.includes(f.verdict));
const had = new Set(check ? flags(check).map((/** @type {any} */ f) => f.said) : []);
const added = check ? flags(factCheck({ pack, text: r.text })).filter((/** @type {any} */ f) => !had.has(f.said)) : [];
console.log(`${topic}: ${r.before.total} -> ${r.after.total} (${r.by}); ${doctorScript({ text }).notes.length} notes; facts ${check ? `${check.counts.confirmed}/${check.checked} confirmed, ${flags(check).length} flagged` : "not checked"}; new flags in the improved version: ${added.length}${r.stopped ? `; brain stopped: ${r.stopped}` : ""}`);
for (const f of added) console.log(`  NEW: ${f.said} / ${f.found}: ${f.sentence}`);
