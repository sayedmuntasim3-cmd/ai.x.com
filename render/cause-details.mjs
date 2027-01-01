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

/** @typedef {{ of: RegExp, file: string, title: string, creator: string, license: string, page: string, width: number, height: number, focus: { x: number, y: number, rx: number, ry: number }, whole: number }} RealPhoto */
/**
 * `is` names the part (somewhere in the film), `broke` is one sentence that says it gave way.
 * `words` is the thumbnail's line about it; `fits` are the film's other lines the drawing also answers.
 * `place`: what a picture's own record must name before the window points at it.
 * `photo`: what the record of a real photograph of that very part names (the torn box beam of the Hyatt).
 * @type {{ part: string, is: RegExp, broke: RegExp, words: string, fits: RegExp, place?: RegExp, photo?: RegExp, own?: boolean, label?: string, real?: RealPhoto }[]}
 */
const PARTS = [
  // 1 Jan 2027 (Deepwater Horizon): two readings of one well, one high and one at zero, and the crew believed the zero.
  { part: "gauges", place: /$^/, is: /\bkill line\b|\bgauges?\b/i, broke: /\b(?:drill pipe|pressure gauge)\b[^.?!]*\bhigh pressure\b|\bone gauge\b[^.?!]*\bpressure\b/i, words: "IT SAID NO", fits: /SAID NO|SAFE|PASSED/, own: true },
  { part: "eyebar", is: /\beyebars?\b/i, broke: /\bcrack\b[^.?!]*\b(?:grow\w*|bring it down|broke|snapped|steel bar)\b/i, words: "1 TINY CRACK", fits: /CRACK/, photo: /\beyebar\b/i },
  { part: "gusset", is: /\bgusset plates?\b/i, broke: /\bplates?\b[^.?!]*\b(?:too thin|buckled|bent|bowed)\b/i, words: "TOO THIN", fits: /THIN|PLATE/, photo: /\bgusset\b/i },
  { part: "joint", is: /\bcolumns?\b/i, broke: /\bconnections?\b[^.?!]*\b(?:columns?|slabs?)\b[^.?!]*\b(?:failed|broke|gave way)\b|\bfailure of (?:\w+ ){0,2}connections? between\b[^.?!]*\bcolumns?\b|\bcolumns?\b[^.?!]*\bpunched through\b/i, words: "WEAK JOINTS", fits: /JOINT/, photo: /\b(?:column|slab)\b/i },
  { part: "pipe", is: /\b(?:shear rams?|blowout preventer)\b/i, broke: /\bdrill pipe\b[^.?!]*\b(?:buckled|bent|off[ -]cent(?:er|re))\b/i, words: "1 BENT PIPE", label: "SHUTOFF FAILED", fits: /PIPE|SHUTOFF/,
    // The real preventer, raised on 4 Sept 2010: a true photograph beats any drawing of it (render/assets/causes/photos/README.md).
    real: { of: /\bdeepwater horizon\b|\bmacondo\b/i, file: "photos/dwh-blowout-preventer.jpg", title: "Deepwater Horizon blowout preventer raised from the Gulf of Mexico, 4 September 2010", creator: "U.S. Coast Guard, Petty Officer 1st Class Thomas M. Blue", license: "Public domain (U.S. federal government work)", page: "https://www.dvidshub.net/video/315809/deepwater-horizon-bop-extraction", width: 720, height: 406, focus: { x: 0.5, y: 0.55, rx: 0.3, ry: 0.4 }, whole: 0.9 } },
  { part: "hanger", is: /\b(?:hanger )?rods?\b/i, broke: /\b(?:nuts?|rods?)\b[^.?!]*\bpulled (?:up |right )?through\b/i, words: "1 CHANGED ROD", fits: /\bROD\b/, photo: /\b(?:support beam|box beam|hanger rod|washer)\b/i },
  { part: "leak", is: /\bdam\b/i, place: AT_DAM, broke: /\bcause\b[^.?!]*\bpiping\b|\bwater\b[^.?!]*\b(?:washed|carried|ate)\b[^.?!]*\bfrom (?:the )?inside\b|\binside was eroding\b/i, words: "1 HIDDEN LEAK", fits: /HIDDEN FLAW|LEAK/ },
  // The same water, where the film says that it lifted the dam or dug the ground out from under it (St. Francis, Old River).
  { part: "leak", is: /\bdam\b/i, place: AT_DAM, broke: /\bdam\b[^.?!]*\blifted\b[^.?!]*\bwater pressure\b/i, words: "WATER UNDER IT", fits: /UNDER/ },
  { part: "leak", is: /\bdam\b/i, place: AT_DAM, broke: /\b(?:reached|dug)\b under\b[^.?!]*\bdam\b/i, words: "HOLE UNDER IT", fits: /UNDER|FEET LEFT/ },
  // 1 Jan 2027: the dam that stood on old sludge, the wall that was loaded while green, the pier with nothing round it.
  { part: "leak", is: /\bdam\b/i, place: AT_DAM, broke: /\bwater was (?:also )?moving through\b[^.?!]*\bcarrying\b/i, words: "BUILT ON SLUDGE", fits: /SLUDGE|UNDER|LEAK/ },
  { part: "anchor", is: /\bbolt(?:s|ed)\b/i, broke: /\bload (?:was equal to|came before) the strength\b|\bbolts? (?:pulled|tore|ripped) (?:out of|from)\b/i, words: "CONCRETE TOO NEW", fits: /CONCRETE|TOO SOON/ },
  { part: "pier", is: /\bpiers?\b/i, broke: /\b(?:struck|hit|rammed)\b[^.?!]*\bpier\b[^.?!]*\b(?:without protection|no protection|unprotected)\b/i, words: "NO PROTECTION", fits: /PROTECTION|FENDER/ },
  { part: "outlet", is: /\bdam\b/i, place: AT_DAM, broke: /\bpulled out\b[^.?!]*\bfive iron pipes\b/i, words: "5 PIPES GONE", fits: /PIPES/ },
];

/** A sentence about what might happen, what did not, or another place, proves nothing. */
const NOT_SAID = /\?|\b(?:if|could|might|may|would|not|never|no|other|another|earlier|later (?:dams|bridges|buildings))\b/i;

/**
 * @param {string} narration @param {{ dir?: string, topic?: string }} [o]
 * @returns {{ part: string, label: string, own?: boolean, file: string, words: string, proof: string, photo: RegExp | null, fits: (line: string) => boolean, points: (record: string) => boolean } | null}
 */
export function causeDetail(narration, o = {}) {
  return causeDetails(narration, o)[0] ?? null;
}

/** Every broken part this film says broke, the strongest first: one for the round window, another for the labelled drawing. Pure but for the files. @param {string} narration @param {{ dir?: string, topic?: string }} [o] */
export function causeDetails(narration, o = {}) {
  /** @type {{ part: string, label: string, own?: boolean, file: string, words: string, proof: string, photo: RegExp | null, fits: (line: string) => boolean, points: (record: string) => boolean, real: (RealPhoto & { path: string }) | null }[]} */
  const out = [];
  const text = String(narration ?? "");
  const sentences = text.replace(/\s+/g, " ").match(/[^.?!]+[.?!]+/g) ?? [];
  for (const p of PARTS) {
    if (!p.is.test(text)) continue;
    const proof = sentences.find((s) => p.broke.test(s) && !NOT_SAID.test(s.replace(/\b(?:without|no) protection\b/i, "unprotected")));
    const file = join(o.dir ?? HERE, `${p.part}.jpg`);
    if (proof && existsSync(file) && !out.some((x) => x.part === p.part)) { const real = p.real && p.real.of.test(`${o.topic ?? ""} ${text}`) && existsSync(join(o.dir ?? HERE, p.real.file)) ? { ...p.real, path: join(o.dir ?? HERE, p.real.file) } : null;
      out.push({ real, part: p.part, label: p.label ?? p.words, own: Boolean(p.own), file, words: p.words, proof: proof.trim(), photo: p.photo ?? null, fits: (line) => p.fits.test(line), points: (record) => !p.place || p.place.test(record)}); }
  }
  return out;
}
