import { searchAnchor } from "./search-anchor.mjs";

/**
 * The search agent that researches (A2, 7 Dec 2026).
 *
 * Before: every shot searched the last few words of its own line ("sounds small tweak", "People work"),
 * so the libraries answered with whatever carried those words — another city's hotel, a Finnish police
 * headquarters, a library-table drawing (Hyatt run 47730197818). Nothing in the search said WHICH event,
 * WHICH structure, WHICH year, so no amount of looking could save the pick.
 *
 * After: each sentence gets several specific searches built from the film's own entities (the topic's
 * name, its place, its years) crossed with the sentence's own mechanism words, strongest first. Nothing
 * here is niche-specific: topic, names and era are data, so a Quran or a Bangla film uses the same code.
 */

/** Words that are not a subject a library can be searched for. */
const THIN = new Set(("the a an and or of in on at to for from with by as is was were be been are it its this that these those their his her they them he she we you i " +
  "not no yes but if then than so such into over under about after before during while when where which who what how why also very just only more most some any all each every " +
  "said says say made make now here there thing things way part one two three first second third next other another same own very really quite more less many much " +
  "people person man woman men women year years day days time times place places new old small big large " +
  // Verbs and helpers a camera cannot film ("lighthouse found better", Dec 17 self-test).
  "few named called could would should might must can will see saw seen look looked found find get got give gave take took went go came come better best good great far near through across around away back still even ever never always often again later soon hours minutes seconds").split(" "));

/** @param {unknown} s */
const clean = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}\s'-]/gu, " ").replace(/\s+/g, " ").trim();

/** The years a text names (1500-2099), oldest first. @param {string} text */
export function yearsOf(text) {
  return [...new Set([...String(text ?? "").matchAll(/\b((?:1[5-9]|20)\d{2})\b/g)].map((m) => m[1]))].sort();
}

/**
 * The film's own entities, from its topic line and the names the plan already knows.
 * @param {{ topic?: string, names?: string[], world?: { city?: string, country?: string, era?: string } }} o
 */
export function entitiesOf(o = {}) {
  const topic = String(o.topic ?? "");
  // The topic line is usually "<event or structure>, <place>, <year>": the head is the name people search for.
  const parts = topic.split(",").map((p) => clean(p)).filter(Boolean);
  // A title written as a phrase ("Fresnel lens and the lighthouse", "Hoover Dam how it was built") is not a name a
  // library knows: glued whole onto every line it searched "fresnel lens and the lighthouse glow" (Dec 17 self-test,
  // 1 of 16 shots showed its words). Its seeable subject (searchAnchor: "lighthouse", "Hoover Dam") leads instead.
  const first = parts[0] ?? "";
  const head = /\b(?:and|the|of|how|why|what|when|it|was|is)\b/i.test(first) ? clean(searchAnchor(String(topic.split(",")[0] ?? ""))) || first : first;
  const names = [...new Set([...(o.names ?? []).map(clean).filter(Boolean), head].filter((n) => n.split(" ").length >= 2 || n.length >= 6))];
  const years = [...new Set([...yearsOf(topic), ...yearsOf(o.world?.era ?? "")])];
  const place = [o.world?.city, o.world?.country].filter(Boolean).map(clean).join(", ") || parts.slice(1).filter((p) => !/^\d/.test(p)).join(", ");
  return { name: names[0] ?? "", names, years, place };
}

/** The sentence's own filmable words (the mechanism), strongest last-named first. @param {string} sentence */
export function mechanismWords(sentence) {
  return [...new Set(clean(sentence).toLowerCase().split(" ").filter((w) => w.length > 2 && !THIN.has(w) && !/^\d+$/.test(w)))];
}

/** At most `n` words, so a library search stays a search. @param {string} q @param {number} n */
const cap = (q, n = 6) => q.split(/\s+/).filter(Boolean).slice(0, n).join(" ");

/**
 * Several specific searches for ONE sentence, strongest first. The film's name is in the first searches,
 * so an archive can answer with the event itself; the bare mechanism comes last, for a diagram or a detail.
 * @param {{ sentence?: string, heard?: string, topic?: string, names?: string[], world?: { city?: string, country?: string, era?: string }, era?: string, limit?: number }} o
 * @returns {string[]}
 */
export function researchQueries(o = {}) {
  const e = entitiesOf({ topic: o.topic, names: o.names, world: { ...o.world, era: o.era ?? o.world?.era } });
  const mech = mechanismWords(o.sentence || o.heard || "");
  const pair = mech.slice(-2).join(" ");
  const out = [];
  if (e.name && pair) out.push(cap(`${e.name} ${pair}`));
  if (e.name && mech.length) out.push(cap(`${e.name} ${mech[mech.length - 1]}`));
  if (e.name && e.years[0]) out.push(cap(`${e.name} ${e.years[0]}`));
  if (e.name && e.place) out.push(cap(`${e.name} ${e.place.replace(/,/g, " ")}`));
  if (e.name) out.push(cap(e.name));
  if (mech.length >= 3) out.push(cap(mech.slice(-3).join(" ")));
  else if (pair) out.push(cap(pair));
  if (e.name && e.years[0] && !pair) out.push(cap(e.name));
  for (const n of e.names.slice(1, 3)) if (pair) out.push(cap(`${n} ${pair}`));
  return [...new Set(out.map((q) => q.toLowerCase().trim()).filter((q) => q.length > 2))].slice(0, Math.max(1, Number(o.limit) || 6));
}

/**
 * The brain's searches kept, but anchored: the film's own name-bearing searches come first, and a brain
 * line that names nothing of the film no longer stands alone.
 * @param {string[]} brainQueries @param {Parameters<typeof researchQueries>[0]} o
 */
export function anchorQueries(brainQueries, o = {}) {
  if (!String(o.topic ?? "").trim() && !(o.names ?? []).length) return [...new Set((brainQueries ?? []).map((q) => String(q ?? "").toLowerCase().trim()).filter(Boolean))];
  const mine = researchQueries(o);
  const name = (mine[0] ?? "").split(" ")[0];
  const kept = (brainQueries ?? []).map((q) => String(q ?? "").toLowerCase().trim()).filter((q) => q.length > 2);
  const named = name ? kept.filter((q) => q.includes(name)) : kept;
  const rest = kept.filter((q) => !named.includes(q));
  return [...new Set([...named, ...mine, ...rest])].slice(0, 8);
}
