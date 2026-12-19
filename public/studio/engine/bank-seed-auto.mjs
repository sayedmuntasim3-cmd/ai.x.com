// D1: a voiceover with no topic pack still gets a picture bank. The bank seed (what scripts/build-bank.mjs
// harvests) is made from the script's own named entities: the structure, the place, the year, the people and the
// company. Pure: text in, seed out. Never invents a fact, only names that the narration itself says.

const STRUCTURE = "Bridge|Dam|Tower|Towers|Hotel|Walkway|Tunnel|Plant|Station|Refinery|Rig|Platform|Canal|Building|Mine|Reservoir|Stadium|Airport|Skyscraper|Shuttle|Reactor|Pipeline|Levee|Viaduct|Ship|Tanker|Train|Aqueduct|Highway|Mall|Arena|Roof|Spillway";
const COMMON = new Set("The A An And But In On At Of For It He She They We This That These Those Then When While After Before His Her Their Its As If So Now One Two Three Four Five Six What Who How Why There Here By With From To Not No Yes You I My Our Your Some Many Most All Each Every Only Just Even Still Also Once Yet Or Nor Both Either Neither Because Since Until Although Though However Meanwhile Finally Today Yesterday".split(" "));

/**
 * The KIND of thing a film is about, as plain engineering-picture searches. A subject with few free photos (Jeddah Tower: a bank of 16, Commons gave
 * ~55 and the topic wall refused 131 of 150) still has a whole kind: supertall construction, tower cranes, pile foundations, concrete cores. Each
 * kind is asked when the narration says one of its words at least twice; the kind's own words join `mustSay` so these pictures pass the wall (they
 * name no other place or event). Data, not code: add a kind by adding a line.
 */
export const KINDS = Object.freeze([
  { id: "tower", say: /\b(skyscrapers?|supertall|towers?|high-rise)\b/gi, must: ["skyscraper", "supertall", "tower crane", "high-rise", "pile foundation", "concrete core"], queries: ["supertall skyscraper construction", "tower crane skyscraper", "pile foundation construction", "concrete core wall skyscraper", "skyscraper steel frame construction", "slipform concrete core"] },
  { id: "bridge", say: /\b(bridges?|suspension|viaduct|cables?)\b/gi, must: ["suspension bridge", "bridge construction", "bridge cable", "bridge pier", "caisson"], queries: ["suspension bridge cable spinning", "bridge construction steel truss", "bridge pier caisson foundation", "bridge anchorage concrete", "bridge deck construction"] },
  { id: "dam", say: /\b(dams?|spillway|reservoir|hydroelectric)\b/gi, must: ["dam construction", "spillway", "hydroelectric", "penstock", "concrete dam"], queries: ["concrete dam construction", "dam spillway flood", "hydroelectric powerhouse turbine", "dam construction cableway", "penstock pipeline"] },
  { id: "tunnel", say: /\b(tunnels?|tunnelling|boring)\b/gi, must: ["tunnel boring", "tunnel construction", "tunnel lining", "cut and cover"], queries: ["tunnel boring machine", "tunnel construction lining", "subway tunnel construction", "tunnel excavation miners"] },
  { id: "rail", say: /\b(railroads?|railways?|locomotives?|derail\w*)\b/gi, must: ["railroad", "railway", "locomotive", "derailment", "train wreck"], queries: ["railroad construction track laying", "locomotive steam railroad", "train derailment wreck", "railroad bridge trestle"] },
  { id: "offshore", say: /\b(offshore|oil rig|drilling|platform|tanker)\b/gi, must: ["offshore", "oil rig", "drilling", "oil platform", "tanker"], queries: ["offshore oil platform", "oil rig drilling", "oil tanker ship", "blowout preventer drilling"] },
  { id: "nuclear", say: /\b(reactors?|nuclear|cooling)\b/gi, must: ["nuclear reactor", "reactor", "cooling tower", "nuclear power plant"], queries: ["nuclear power plant", "reactor control room", "cooling tower power plant"] },
  { id: "ship", say: /\b(ships?|liner|steamship|shipwreck|hull)\b/gi, must: ["ocean liner", "ship hull", "shipyard", "shipwreck"], queries: ["ocean liner shipyard construction", "ship hull launching", "shipwreck underwater", "steamship deck"] },
]);

/** @param {string} t the narration @returns {{ queries: string[], must: string[] }} */
export function kindSearches(t) {
  /** @type {string[]} */ const queries = [];
  /** @type {string[]} */ const must = [];
  for (const k of KINDS) {
    if ((t.match(k.say) ?? []).length >= 2) { queries.push(...k.queries); must.push(...k.must); }
  }
  return { queries, must };
}

/** @param {string} s */
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

/**
 * @param {string} text the narration @param {string} [topic] the creator's own words about the film, if any
 * @returns {{ id: string, title: string, aliases: string[], year: string, place: string, things: string[], mustSay: string[], commonsCategories: string[], commonsQueries: string[], nasaQueries: string[], locQueries: string[], footageQueries: string[], entities: Record<string, string[]> } | null}
 */
export function autoBankSeed(text, topic = "") {
  const t = String(text ?? "").replace(/\s+/g, " ");
  if (t.length < 80 && !topic) return null;
  /** @param {string[]} list */
  const top = (/** @type {string[]} */ list, /** @type {number} */ n) => { const c = new Map(); for (const x of list) c.set(x, (c.get(x) ?? 0) + 1); return [...c].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, n).map((x) => x[0]); };
  const years = top((t.match(/\b(1[89]\d\d|20[0-3]\d)\b/g) ?? []), 3);
  const phrases = (t.match(/\b[A-Z][a-zA-Z.'-]+(?:\s+(?:of|de|the)\s+)?(?:\s+[A-Z][a-zA-Z.'-]+){0,3}/g) ?? [])
    .map((p) => p.replace(/^(?:The|A|An)\s+/, "").trim()).filter((p) => p && !COMMON.has(p) && p.length > 3);
  const structRe = new RegExp(`\\b[A-Z][\\w.'-]*(?:\\s+[A-Z][\\w.'-]*){0,2}\\s+(?:${STRUCTURE})\\b|\\b(?:${STRUCTURE})\\s+of\\s+[A-Z][\\w.'-]+(?:\\s+[A-Z][\\w.'-]+)?`, "g");
  const structures = top(t.match(structRe) ?? [], 4);
  const company = top((t.match(/\b[A-Z][\w&.-]*(?:\s+[A-Z][\w&.-]*){0,2}\s+(?:Inc|Corp|Corporation|Company|Co|Engineers|Engineering|Associates|Construction|Steel|Authority|Department)\b\.?/g) ?? []), 3);
  const places = top([...t.matchAll(/\b(?:in|near|at|outside|across)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?(?:,\s+[A-Z][a-z]+)?)/g)].map((m) => m[1]).filter((p) => !COMMON.has(p.split(" ")[0])), 3);
  const people = top((t.match(/\b(?:Dr|Mr|Mrs|Engineer|Professor|Inspector|Captain|Governor|Mayor)\.?\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?/g) ?? []), 3);
  const named = top(phrases.filter((p) => !structures.includes(p)), 6);
  const title = String(topic || structures[0] || named[0] || "").replace(/\s+/g, " ").trim();
  if (!title) return null;
  const id = slug(title);
  if (id.length < 3) return null;
  const aliases = [...new Set([title, ...structures, ...company, ...(topic ? [] : named.slice(0, 2))].map((a) => a.toLowerCase().replace(/[.,]+$/, "")).filter((a) => a.length > 3))].slice(0, 8);
  const place = places[0] ?? "";
  const year = years[0] ?? "";
  const q = [title, ...structures, ...(place ? [`${title} ${place}`] : []), ...(year ? [`${title} ${year}`] : []), ...company, ...people, ...named.slice(0, 3)];
  const kinds = kindSearches(t);
  // The subject's own searches first (14 at most), then the kind-of-thing searches: a subject with few free photos still fills its bank.
  const commonsQueries = [...new Set([...q.map((x) => x.trim()).filter(Boolean).slice(0, 14), ...kinds.queries.slice(0, 14)])];
  return {
    id, title, aliases, year, place,
    things: [...new Set([...structures, ...named.slice(0, 4)])].slice(0, 10),
    mustSay: [...new Set([...aliases.slice(0, 4), ...kinds.must])],
    commonsCategories: [],
    commonsQueries,
    nasaQueries: [],
    locQueries: [title, ...(place ? [`${title} ${place}`] : [])].slice(0, 3),
    footageQueries: structures.slice(0, 2).map((s) => `${s} archive`),
    entities: { structures, places, years, company, people, named },
  };
}
