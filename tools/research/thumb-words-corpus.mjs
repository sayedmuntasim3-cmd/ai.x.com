/**
 * The thumbnail words on every script we have (31 Dec 2026): how many different true lines `popWords` finds, each with its
 * device and the sentence that proves it. The plain early scripts and the owner's own scripts are the honest test; the v2
 * and v5 scripts were partly written knowing the finder. Writes docs/research/THUMB_WORDS_CORPUS.md with --write.
 *
 * usage: node tools/research/thumb-words-corpus.mjs [--write]
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { popWords } from "../../render/thumb-pop.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
/** The folders read, and what each is. */
export const SETS = Object.freeze([
  { dir: "docs/voices", about: "early scripts (plain, short)", match: /^\d\d-[a-z0-9-]+\.txt$/ },
  { dir: "docs/voices/v2", about: "v2 scripts", match: /\.txt$/ },
  { dir: "docs/voices/v5", about: "v5 scripts", match: /^(?!.*-read\.txt$).*\.txt$/ },
  { dir: "docs/voices/owner", about: "owner-style test texts", match: /\.txt$/ },
]);

/** The topic from a file name: "09-oroville-dam.txt" is "oroville dam". Pure. @param {string} file */
export const topicOf = (file) => file.replace(/\.txt$/, "").replace(/^\d+-/, "").replace(/-v\d+$/, "").replace(/-/g, " ");

/** Every script's lines. @returns {{ set: string, file: string, topic: string, lines: { words: string, device: string, idea?: string, proof: string }[] }[]} */
export function corpus() {
  const out = [];
  for (const set of SETS) {
    const dir = join(ROOT, set.dir);
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir).filter((f) => set.match.test(f)).sort()) {
      const narration = readFileSync(join(dir, file), "utf8");
      const topic = topicOf(file);
      out.push({ set: set.dir, file, topic, lines: popWords({ narration, topic, title: "" }) });
    }
  }
  return out;
}

/** The report as markdown. Pure. @param {ReturnType<typeof corpus>} rows */
export function report(rows) {
  const head = ["# Thumbnail words on every script", "", "Written by `node tools/research/thumb-words-corpus.mjs --write`. Each line is what `popWords` (render/thumb-pop.mjs) offers the",
    "three thumbnails, strongest first, with its device and the sentence of the script that proves it. The ratchet test",
    "(`render/thumb-words-corpus.test.mjs`) fails if a script loses a line.", ""];
  const body = [];
  for (const set of SETS) {
    const mine = rows.filter((r) => r.set === set.dir);
    if (!mine.length) continue;
    body.push(`## ${set.dir} (${set.about}): ${mine.filter((r) => r.lines.length >= 3).length} of ${mine.length} with 3 or more lines`, "");
    for (const r of mine) {
      body.push(`### ${r.file} (${r.lines.length})`, "");
      for (const l of r.lines) body.push(`- **${l.words}** (${l.device}${l.idea ? `, ${l.idea}` : ""}): ${l.proof.replace(/\s+/g, " ").slice(0, 220)}`);
      body.push("");
    }
  }
  return [...head, ...body].join("\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const rows = corpus();
  for (const r of rows) console.log(String(r.lines.length).padStart(2), `${r.set}/${r.file}`.padEnd(58), r.lines.slice(0, 4).map((l) => l.words).join(" | "));
  if (process.argv.includes("--write")) writeFileSync(join(ROOT, "docs/research/THUMB_WORDS_CORPUS.md"), report(rows) + "\n");
}
