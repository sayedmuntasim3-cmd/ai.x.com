/**
 * Text → Voice, the runner's first step (.github/workflows/narrate-text.yml): the pasted text becomes the script
 * file render/daily-voice.mjs narrates, one paragraph a take. Paragraphs are the text's own blank-line breaks;
 * a long block without breaks is cut at sentence ends (at most MAX_PARAGRAPH_WORDS words), so a 3,500-word
 * script with no blank lines still reads as steady takes, never one huge one. The words are never changed.
 *
 *   node render/text-voice.mjs --in text.txt --out run/script.json
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const MAX_PARAGRAPH_WORDS = 90;

/** @param {string} s */
const words = (s) => s.split(/\s+/).filter(Boolean).length;

/**
 * The text as paragraphs of at most `max` words (a single sentence longer than that stays whole).
 * @param {string} text @param {number} [max]
 */
export function paragraphsOf(text, max = MAX_PARAGRAPH_WORDS) {
  /** @type {string[]} */
  const out = [];
  for (const block of text.replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    const flat = block.split("\n").map((l) => l.trim()).filter(Boolean).join(" ");
    if (!flat) continue;
    if (words(flat) <= max) { out.push(flat); continue; }
    const sentences = flat.match(/[^.!?]+[.!?]+["”’)\]]*\s*|[^.!?]+$/g) ?? [flat];
    let cur = "";
    for (const s of sentences) {
      if (cur && words(cur) + words(s) > max) { out.push(cur.trim()); cur = ""; }
      cur += s;
    }
    if (cur.trim()) out.push(cur.trim());
  }
  return out;
}

/** The script file daily-voice.mjs reads: one chapter holding every paragraph. @param {string} text */
export function scriptOf(text) {
  return { id: "text-voice", chapters: [{ text: paragraphsOf(text).join("\n\n") }] };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = /** @type {Record<string, string>} */ ({});
  for (let i = 2; i < process.argv.length; i += 2) a[process.argv[i].replace(/^--/, "")] = process.argv[i + 1];
  if (!a.in || !a.out) { console.error("Usage: node render/text-voice.mjs --in text.txt --out run/script.json"); process.exit(2); }
  const script = scriptOf(readFileSync(a.in, "utf8"));
  mkdirSync(dirname(resolve(a.out)), { recursive: true });
  writeFileSync(a.out, JSON.stringify(script, null, 1));
  console.log(`script: ${paragraphsOf(script.chapters[0].text).length} paragraphs, ${words(script.chapters[0].text)} words`);
}
