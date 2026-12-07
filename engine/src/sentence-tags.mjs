/**
 * E1: every sentence of the voice, tagged for search, graphics and lower-thirds.
 *
 * Per sentence: people, places, dates, numbers, objects, mechanism, emotion, and a fact check of its numbers
 * against the topic pack. Built on the research crew's seeables (names, places, dates, numbers found in code
 * or by the brain) plus small word lists for what a capitalised-name scan cannot see: the things on screen
 * ("rod", "beam", "crane"), the physical act that failed, the feeling. Pure: no model, no network.
 * The lists are data, so a new niche widens them without touching the logic.
 */

/** Things a viewer can be shown, in an engineering story. */
export const OBJECT_WORDS = ["rod", "rods", "nut", "nuts", "beam", "beams", "box beam", "weld", "welds", "channel", "channels", "hanger", "hangers", "walkway", "walkways", "skywalk", "skywalks", "bridge", "dam", "tower", "building", "atrium", "lobby", "floor", "floors", "ceiling", "roof", "column", "columns", "bolt", "bolts", "rivet", "rivets", "steel", "concrete", "cable", "cables", "pipe", "pipes", "valve", "valves", "tank", "reactor", "engine", "engines", "hull", "wing", "wings", "ship", "plane", "train", "rocket", "shuttle", "o-ring", "crane", "cranes", "jack", "jacks", "generator", "generators", "saw", "saws", "sprinkler", "sprinklers", "window", "windows", "drawing", "drawings", "sketch", "sketches", "blueprint", "report", "photograph", "newspaper", "phone", "wall", "walls", "tunnel", "levee", "pump", "pumps", "wire", "wires", "rubble", "debris", "hotel", "plant", "mine", "well", "platform", "rig", "lift", "elevator", "stairs", "gate", "gates", "storm", "earthquake", "accident", "investigation", "charges", "trial", "timeline", "dance", "party", "design", "problem", "setbacks"];
/** The physical or procedural act of failing. */
export const MECHANISM_WORDS = ["collapse", "collapsed", "collapsing", "fell", "fall", "split", "pulled through", "tore", "ripped", "snapped", "buckled", "cracked", "failed", "failure", "fatigue", "overload", "overloaded", "doubled the load", "double the load", "load", "stress", "shear", "weakest", "slipped", "caught on", "gave way", "exploded", "explosion", "burst", "leaked", "leak", "ignited", "melted", "corroded", "corrosion", "flooded", "sank", "capsized", "derailed", "crashed", "calculation", "calculations", "checked", "design change", "the change", "revised", "approved", "inspect", "inspection", "tested", "test", "came down", "weak", "weaker", "problem", "tweak", "small change", "flaw", "mistake", "error", "paused", "cause", "caused"];
/** The feeling a sentence carries. */
export const EMOTION_WORDS = ["killed", "died", "dead", "death", "deadliest", "tragic", "tragedy", "horror", "terrified", "fear", "screamed", "scream", "panic", "trapped", "shock", "shocked", "grief", "mourned", "survivors", "survivor", "rescue", "rescued", "rescuers", "volunteers", "hope", "hopeless", "heroic", "brave", "angry", "outrage", "blame", "guilt", "guilty", "ashamed", "lost", "lesson", "taught", "changed", "reshaped", "nobody", "worst", "disaster", "catastrophe", "crisis", "devastating", "silence", "cried", "prayed", "wounded", "injured", "pain", "suffering", "pressure", "ignored", "warned", "warning", "dropped", "crushed", "fast", "suddenly", "never"];
/** Roles a story names without a capital letter (people tags). */
export const PERSON_WORDS = ["engineer", "engineers", "investigators", "investigator", "volunteers", "survivors", "firefighters", "firemen", "rescuers", "workers", "worker", "inspector", "inspectors", "owner", "owners", "contractor", "architect", "judge", "jury", "families", "family", "victims", "victim", "guests", "crowd", "people", "dancers", "doctors", "officials", "managers", "manager", "company", "firm", "it was acquitted", "steel company", "fabricator", "city", "police"];

/** @param {string} t @param {string[]} words @returns {string[]} the words the text contains, whole-word, longest first */
function hits(t, words) {
  const low = ` ${t.toLowerCase().replace(/[^a-z0-9'’ -]+/g, " ").replace(/\s+/g, " ")} `;
  /** @type {string[]} */
  const out = [];
  for (const w of [...words].sort((a, b) => b.length - a.length)) {
    if (low.includes(` ${w} `) && !out.some((o) => o.includes(w))) out.push(w);
  }
  return out;
}

/** @param {string} s */
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * @typedef {{ sc: string, sentence: string, at: number, people: string[], places: string[], dates: string[], numbers: string[], objects: string[], mechanism: string[], emotion: string[], facts: { number: string, status: "confirmed"|"not-in-pack" }[], tagged: boolean, inherited: boolean }} SentenceTags
 */

/**
 * @param {{ sc: string, narration: string, start?: number, end?: number }[]} scenes
 * @param {{ sc: string, seeables: { kind: string, name: string, value?: number }[] }[]} seeables  the crew's per-scene finds
 * @param {{ keyNumbers?: { value?: string|number, text?: string }[] } | null} [pack]
 * @param {{ objects?: string[], mechanism?: string[], emotion?: string[], people?: string[] }} [lex] a niche's own extra words
 * @returns {{ tags: SentenceTags[], sentences: number, tagged: number, share: number, directShare: number, byKind: Record<string, number>, conflicts: number }}
 */
export function tagSentences(scenes, seeables, pack = null, lex = {}) {
  const bySc = new Map(seeables.map((s) => [s.sc, s.seeables ?? []]));
  const packNums = new Set((pack?.keyNumbers ?? []).flatMap((k) => [Number(String(k.value ?? "").replace(/,/g, "")), ...(String(k.text ?? "").match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => Number(n.replace(/,/g, "")))]).filter((n) => Number.isFinite(n)));
  /** @type {SentenceTags[]} */
  const tags = [];
  for (const s of scenes) {
    const list = bySc.get(s.sc) ?? [];
    const parts = String(s.narration ?? "").split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
    const span = Math.max(0, (s.end ?? 0) - (s.start ?? 0));
    const total = parts.reduce((n, p) => n + p.length, 0) || 1;
    let used = 0;
    for (const sentence of parts) {
      const at = Math.round(((s.start ?? 0) + (span * used) / total) * 100) / 100;
      used += sentence.length;
      const low = norm(sentence);
      const mine = list.filter((x) => low.includes(norm(x.name)) || (x.kind === "number" && /\d/.test(x.name) && sentence.replace(/,/g, "").includes(x.name.replace(/,/g, "").split(" ")[0])));
      const of = (/** @type {string[]} */ kinds) => [...new Set(mine.filter((x) => kinds.includes(x.kind)).map((x) => x.name))];
      const numbers = of(["number"]);
      const dates = of(["date"]);
      const people = [...new Set([...of(["person", "org"]), ...hits(sentence, [...PERSON_WORDS, ...(lex.people ?? [])])])];
      const objects = [...new Set([...of(["object"]), ...hits(sentence, [...OBJECT_WORDS, ...(lex.objects ?? [])])])];
      const mechanism = [...new Set([...of(["mechanism"]), ...hits(sentence, [...MECHANISM_WORDS, ...(lex.mechanism ?? [])])])];
      const emotion = hits(sentence, [...EMOTION_WORDS, ...(lex.emotion ?? [])]);
      /** @type {SentenceTags["facts"]} */
      const facts = mine.filter((x) => x.kind === "number" && Number.isFinite(x.value) && (x.value ?? 0) >= 10).map((x) => ({ number: x.name, status: packNums.has(Number(x.value)) ? "confirmed" : "not-in-pack" }));
      const t = { sc: s.sc, sentence, at, people, places: of(["place"]), dates, numbers, objects, mechanism, emotion, facts, tagged: false, inherited: false };
      t.tagged = [t.people, t.places, t.dates, t.numbers, t.objects, t.mechanism, t.emotion].some((a) => a.length > 0);
      tags.push(t);
    }
  }
  // A sentence with nothing of its own ("It was not.") carries its scene's subject, flagged as inherited, so a search
  // or lower-third for it still has a real name to use. The share without inheritance is reported too.
  const direct = tags.filter((t) => t.tagged).length;
  for (const t of tags) {
    if (t.tagged) continue;
    const near = tags.filter((o) => o.sc === t.sc && o.tagged);
    if (!near.length) continue;
    const pick = (/** @type {string} */ k) => [...new Set(near.flatMap((o) => /** @type {any} */ (o)[k]))].slice(0, 2);
    t.objects = pick("objects"); t.people = pick("people"); t.places = pick("places"); t.mechanism = pick("mechanism");
    t.tagged = [t.people, t.places, t.objects, t.mechanism].some((a) => a.length > 0);
    t.inherited = t.tagged;
  }
  const byKind = Object.fromEntries(["people", "places", "dates", "numbers", "objects", "mechanism", "emotion"].map((k) => [k, tags.filter((t) => /** @type {any} */ (t)[k].length).length]));
  const tagged = tags.filter((t) => t.tagged).length;
  return { tags, sentences: tags.length, tagged, share: tags.length ? Math.round((tagged / tags.length) * 1000) / 1000 : 0, byKind, directShare: tags.length ? Math.round((direct / tags.length) * 1000) / 1000 : 0, conflicts: 0 };
}
