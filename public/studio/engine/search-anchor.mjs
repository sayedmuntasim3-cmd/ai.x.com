/**
 * The search anchor: the few words of a film's topic that keep every picture search on the film's own subject.
 *
 * Why (Dec 17, self-test 50059784905 "Fresnel lens and the lighthouse"): with no writer model answering, every shot
 * searched either the whole topic glued to a noun ("storm Fresnel lens and the lighthouse": an AND search that finds
 * nothing) or the bare noun ("storm", "towers", "miles", "glow"), which finds any storm on Earth. The matcher then had
 * to refuse almost all of it, and 3 of 16 shots got a picture. "storm lighthouse", "keepers lighthouse" and
 * "clockwork lighthouse" are what an editor would type. Pure: no model, no network, same answer every run.
 */

const STOP = new Set("a an the and or but of to in on at by for from with that this these those its is are was were be how why what when where who which into onto over under after before about between story history inside rise fall".split(" "));
/** Event and framing words: the thing that happened, not the thing a picture shows. */
const EVENT = new Set("fail fails failed work works worked built happened collapse collapses collapsed disaster disasters failure failures explosion explosions fire fires sinking crash crashes accident accidents tragedy catastrophe meltdown flood floods breach mystery mysteries secret secrets truth documentary engineering megaproject megaprojects building construction".split(" "));
/** Words that make a capitalised name a thing or a place, not a person. */
const THING = /^(bridge|dam|tower|towers|building|hotel|tunnel|canal|ship|rig|plant|station|railway|road|port|airport|mine|reactor|lighthouse|harbour|harbor|stadium|mall|factory|refinery|levee|pipeline|platform|center|centre|hall|palace|temple|cathedral|island|lake|river|city|horizon|regency)$/i;
const key = (/** @type {string} */ s) => s.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, "");

/**
 * The anchor of a topic: a capitalised name of two words or more when it has one ("Hyatt Regency", "Golden Gate Bridge"),
 * else its last seeable plain noun ("lighthouse" in "Fresnel lens and the lighthouse"), else its first remaining word.
 * @param {string} topic @returns {string}
 */
export function searchAnchor(topic) {
  const t = String(topic ?? "");
  const cut = /:|\s[-–—]\s/.exec(t);
  const clean = (/** @type {string} */ x) => x.replace(/["“”(),.!?]/g, " ").split(/\s+/).filter(Boolean);
  let words = clean(cut ? t.slice(0, cut.index) : t);
  // "Ramesh Babu: from barber to Rolls-Royce": a head of capitalised words with no thing word is usually a private
  // person, whose name finds random portraits; the part after the colon is what the film shows.
  if (cut && words.length && words.every((w) => /^\p{Lu}/u.test(w)) && !words.some((w) => THING.test(w))) words = clean(t.slice(cut.index + cut[0].length));
  if (!words.length) return "";
  /** @type {string[][]} */
  const runs = [];
  let run = /** @type {string[]} */ ([]);
  for (const w of words) {
    const lw = w.toLowerCase();
    if (/^\p{Lu}/u.test(w) && !STOP.has(lw) && !EVENT.has(lw)) run.push(w);
    else { if (run.length) runs.push(run); run = []; }
  }
  if (run.length) runs.push(run);
  const name = runs.filter((r) => r.length >= 2).sort((a, b) => b.length - a.length)[0];
  if (name) return name.join(" ");
  const plain = words.filter((w) => w.length >= 3 && !STOP.has(w.toLowerCase()) && !/^\d+$/.test(w)).map((w) => (/^\p{Lu}\p{Ll}+$/u.test(w) ? w.toLowerCase() : w));
  const seeable = plain.filter((w) => !EVENT.has(w.toLowerCase()));
  return seeable[seeable.length - 1] ?? plain[0] ?? "";
}

/**
 * A noun searched inside the film's subject: "storm" -> "storm lighthouse". A noun that already holds the anchor (or is
 * held by it) stays as it is.
 * @param {string} noun @param {string} anchor @returns {string}
 */
export function anchored(noun, anchor) {
  const n = String(noun ?? "").replace(/\s+/g, " ").trim();
  const a = String(anchor ?? "").trim();
  if (!n || !a) return n;
  if (key(n).includes(key(a)) || key(a).includes(key(n))) return n;
  return `${n} ${a}`;
}

/** Words that name an amount, a span or an idea, never a thing a camera can show ("miles", "world", "dark"). */
export const NOT_SEEABLE = new Set("miles mile kilometres kilometers km feet foot metres meters inches tons tonnes pounds percent century centuries decade decades hour hours minute minutes second seconds week weeks month months world dark darkness light lives life ways steps others safe today glow beam away".split(" "));
