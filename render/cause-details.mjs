/**
 * The drawn close-up in a thumbnail's round window: which broken part this film may show, from the film's own words.
 *
 * The owner chose this look on 25 Dec 2026 ("1 FATAL FLAW": the true photograph, and a small drawing of the part that broke). It answers
 * "why?" where a second photograph only answers "where?". Three rules keep it honest: the film must say that this part broke (the
 * sentence is kept), the drawing is plainly a drawing, and the photograph beside it is the event's own. The drawings are made by
 * render/three-d/cause_details.py and live in render/assets/causes/. A film whose cause is not here gets no window; a wrong part would
 * be a lie, and one more drawing is a small job.
 */
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = join(dirname(fileURLToPath(import.meta.url)), "assets", "causes");

/** A part of a dam has its place on a picture of the dam; on a picture of the drowned town the window stands without its two lines. */
const AT_DAM = /\b(?:dam|breach|spillway|control structure|embankment)\b/i;

/**
 * `is` names the part (somewhere in the film), `broke` is one sentence that says it gave way.
 * `words` is the thumbnail's line about it; `fits` are the film's other lines the drawing also answers.
 * `place`: what a picture's own record must name before the window points at it.
 * @type {{ part: string, is: RegExp, broke: RegExp, words: string, fits: RegExp, place?: RegExp }[]}
 */
const PARTS = [
  { part: "eyebar", is: /\beyebars?\b/i, broke: /\bcrack\b[^.?!]*\b(?:grow\w*|bring it down|broke|snapped|steel bar)\b/i, words: "1 TINY CRACK", fits: /CRACK/ },
  { part: "gusset", is: /\bgusset plates?\b/i, broke: /\bplates?\b[^.?!]*\b(?:too thin|buckled|bent|bowed)\b/i, words: "TOO THIN", fits: /THIN|PLATE/ },
  { part: "joint", is: /\bcolumns?\b/i, broke: /\bconnections?\b[^.?!]*\b(?:columns?|slabs?)\b[^.?!]*\b(?:failed|broke|gave way)\b|\bcolumns?\b[^.?!]*\bpunched through\b/i, words: "WEAK JOINTS", fits: /JOINT/ },
  { part: "pipe", is: /\b(?:shear rams?|blowout preventer)\b/i, broke: /\bdrill pipe\b[^.?!]*\b(?:buckled|bent|off[ -]cent(?:er|re))\b/i, words: "1 BENT PIPE", fits: /PIPE/ },
  { part: "hanger", is: /\b(?:hanger )?rods?\b/i, broke: /\b(?:nuts?|rods?)\b[^.?!]*\bpulled (?:up |right )?through\b/i, words: "1 CHANGED ROD", fits: /\bROD\b/ },
  { part: "leak", is: /\bdam\b/i, place: AT_DAM, broke: /\bcause\b[^.?!]*\bpiping\b|\bwater\b[^.?!]*\b(?:washed|carried|ate)\b[^.?!]*\bfrom (?:the )?inside\b|\binside was eroding\b/i, words: "1 HIDDEN LEAK", fits: /HIDDEN FLAW|LEAK/ },
  // The same water, where the film says that it lifted the dam or dug the ground out from under it (St. Francis, Old River).
  { part: "leak", is: /\bdam\b/i, place: AT_DAM, broke: /\bdam\b[^.?!]*\blifted\b[^.?!]*\bwater pressure\b/i, words: "WATER UNDER IT", fits: /UNDER/ },
  { part: "leak", is: /\bdam\b/i, place: AT_DAM, broke: /\b(?:reached|dug)\b under\b[^.?!]*\bdam\b/i, words: "HOLE UNDER IT", fits: /UNDER|FEET LEFT/ },
  { part: "outlet", is: /\bdam\b/i, place: AT_DAM, broke: /\bpulled out\b[^.?!]*\bfive iron pipes\b/i, words: "5 PIPES GONE", fits: /PIPES/ },
];

/** A sentence about what might happen, what did not, or another place, proves nothing. */
const NOT_SAID = /\?|\b(?:if|could|might|may|would|not|never|no|other|another|earlier|later (?:dams|bridges|buildings))\b/i;

/**
 * @param {string} narration @param {{ dir?: string }} [o]
 * @returns {{ part: string, file: string, words: string, proof: string, fits: (line: string) => boolean, points: (record: string) => boolean } | null}
 */
export function causeDetail(narration, o = {}) {
  const text = String(narration ?? "");
  const sentences = text.replace(/\s+/g, " ").match(/[^.?!]+[.?!]+/g) ?? [];
  for (const p of PARTS) {
    if (!p.is.test(text)) continue;
    const proof = sentences.find((s) => p.broke.test(s) && !NOT_SAID.test(s));
    const file = join(o.dir ?? HERE, `${p.part}.jpg`);
    if (proof && existsSync(file)) return { part: p.part, file, words: p.words, proof: proof.trim(), fits: (line) => p.fits.test(line), points: (record) => !p.place || p.place.test(record) };
  }
  return null;
}
