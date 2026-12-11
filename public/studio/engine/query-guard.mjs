/**
 * Query guard (agent exam, picture-search writer). A search query is what a picture editor would type to find a
 * real picture of THIS event. The Hyatt runs sent the archives tails cut from sentences ("around 7", "and builders
 * were under pressure to"), abstract ideas ("building code required"), filler ("freak accident", "no storm
 * footage") and pictures the voice never said ("ribbon cutting hotel"). Pure code, no model, no network.
 *
 * `queryProblems(query, subject)` returns the error kinds (empty = fine): fragment | abstract | filler | invented.
 * Measured on engine/data/agent-exam/queries.json (hand labels) by engine/src/agent-exam.mjs.
 */

const STARTS_BAD = new Set("and or but so then because while as if that which who whom whose when where than also not no above below around about into onto over under after before from with without of to in on at for by".split(" "));
const ENDS_BAD = new Set("and or but the a an of to in on at for by with from is was were be been are has have had that which who as than into onto up down over under about around between among not no its their his her our your".split(" "));
const ABSTRACT = new Set("code codes required requirement requirements calculation calculations calculate assumed assume check checked checks responsibility ethics lesson lessons companies company process procedure policy policies resistance capacity limit limits compliance regulation regulations idea concept problem problems reason cause causes mistake blame enough ethics".split(" "));
const FILLER = /\b(?:freak|accident|american history|history|historic|calm|peaceful|quiet|sky|nature|background|abstract|texture|generic|stock|no (?:storm|earthquake|footage))\b/i;
const INVENTED = /\b(?:stamp(?:ing)?|ribbon|hands?|handshake|champagne|ceremony|smiling|businessmen|angled|hallway|desk)\b/i;

/** @param {string} s */
const norm = (s) => String(s ?? "").toLowerCase().replace(/[‑–—]/g, "-").replace(/[^a-z0-9%$.\- ]+/g, " ").replace(/\s+/g, " ").trim();

/**
 * @param {string} query @param {string} [subject] the film's subject, already in the query (stripped before judging)
 * @returns {("fragment" | "abstract" | "filler" | "invented")[]}
 */
export function queryProblems(query, subject = "") {
  let q = norm(query);
  const sub = norm(subject);
  if (sub && q.startsWith(sub)) q = q.slice(sub.length).trim();
  const w = q.split(" ").filter(Boolean);
  /** @type {("fragment" | "abstract" | "filler" | "invented")[]} */
  const out = [];
  if (!w.length) return sub ? [] : ["fragment"];
  const last = w[w.length - 1], before = w[w.length - 2] ?? "";
  // A unit or an ordinal left hanging ("weighed roughly pounds", "walkway fourth"): the number or the noun it belonged to was cut away.
  const vague = /^(?:side|night|windows|engineering|above|below|directly|came|carried|fills?)$/.test(last) || w.length === 1 && /^(?:side|night|windows?|engineering)$/.test(w[0]);
  const hanging = vague || (/^(?:pounds?|lbs?|feet|foot|inches|percent|square|tons?)$/.test(last) && !/^[\d.,%$]+$/.test(before)) || /^(?:first|second|third|fourth|fifth)$/.test(last) && !/\b(?:floor|walkway|story|level)\b/.test(before) || /^(?:roughly|about|nearly|almost)$/.test(before);
  if (hanging || STARTS_BAD.has(w[0]) || ENDS_BAD.has(w[w.length - 1]) || (/^\d+$/.test(q) && !/^(?:1[5-9]\d\d|20[0-2]\d)$/.test(q)) || w.length === 1 && /^(?:above|side|met|stamp|fourth|ready|south|north)$/.test(w[0])) out.push("fragment");
  if (!/^(?:1[5-9]\d\d|20[0-2]\d)$/.test(q) && w.every((x) => /^\d+$/.test(x) || ABSTRACT.has(x) || STARTS_BAD.has(x) || ENDS_BAD.has(x))) out.push("abstract");
  else if (w.some((x) => ABSTRACT.has(x)) && !w.some((x) => /^(?:diagram|drawing|plans?|sketch|illustration|photo|footage|beam|rod|rods|walkway|walkways|lobby)$/.test(x))) out.push("abstract");
  if (FILLER.test(q)) out.push("filler");
  if (INVENTED.test(q)) out.push("invented");
  return out;
}

/** True when a query is worth sending. @param {string} query @param {string} [subject] */
export const queryOk = (query, subject = "") => queryProblems(query, subject).length === 0;
