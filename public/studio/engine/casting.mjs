// @ts-check
/**
 * Casting (pure, browser + Node): before pictures are chosen, decide ONCE for each person and place that comes back how
 * it is shown in the whole film (owner, 2 Jan 2027: find out first whether pictures of a person exist for every moment he
 * is needed; the same man must never look like a different man).
 *
 *   enough true pictures -> "photos": only those, the best one as the anchor at the first mention, back in another crop;
 *   too few             -> "sign":   the fixed sign (name, role, colour over the place he is in) every time, never a
 *                                    mixture, never a stranger under his name.
 *
 * The names come from named-people.mjs. The output "people" list is the visuals file's format that the sign is drawn from:
 * { name, short, role, where, colour, cinema?, mode: "photos"|"sign", pictures: [bank titles], portrait?: { url, source, licence } }.
 */
import { capitalisedRuns, classify } from "./research-crew.mjs";
import { peopleNamed } from "./named-people.mjs";
import { MIN_PHOTO_WIDTH } from "./topic-banks.mjs";

/** One true picture carries at most this many separate stretches of the film (first showing, then another crop). */
export const STRETCHES_PER_PICTURE = 3;
/** Sentences between two namings that make them separate stretches. */
const GAP = 3;
/** Framings of one picture as it returns, in order (fractions of the picture); null is the whole picture. */
export const CROPS = Object.freeze([null, { x: 0.18, y: 0.04, w: 0.64, h: 0.64 }, { x: 0.08, y: 0.08, w: 0.8, h: 0.8 }]);

const escape = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const word = (/** @type {string} */ s) => new RegExp(`(?<![\\p{L}])${escape(s)}(?![\\p{L}])`, "gu");
const words = (/** @type {any} */ e) => `${e?.sourceTitle ?? e?.title ?? ""} . ${e?.caption ?? ""}`.replace(/[()"“”]/g, "");
const urlOf = (/** @type {any} */ e) => String(e?.url ?? e?.mediaUrl ?? "");
const surname = (/** @type {string} */ n) => n.split(" ").pop() ?? n;
const STILL = /\.(?:jpe?g|png|webp)(?:$|[?#])/i;
const NOT_A_VIEW = /figure|document|diagram|map|report|page|chart/i;
const TITLE_WORD = /^(?:Mr|Mrs|Ms|Dr|Captain|Chief|The|And|For|Of|By)\.?$/;

/** "Steve Curtis" and "Stephen Curtis" are one man: same surname, first names that begin alike. */
const sameMan = (/** @type {string} */ a, /** @type {string} */ b) => surname(a) === surname(b) && a.slice(0, 3) === b.slice(0, 3);

/**
 * Does the picture's own record say it is THIS person? The whole name, or the surname that is not another person's first
 * name ("Curtis Wilcox" is not Steve Curtis) and has no other first name before it ("Suni Williams" is not Mike Williams).
 * @param {any} e @param {string[]} names every way the script writes the whole name
 */
export function saysItIs(e, names) {
  const text = words(e);
  if (names.some((n) => word(n).test(text))) return true;
  return names.some((n) => {
    const first = n.split(" ")[0] ?? "", last = surname(n);
    return [...text.matchAll(word(last))].some((m) => {
      const after = /^ (\p{Lu}\p{Ll}+)/u.exec(text.slice(m.index + last.length))?.[1];
      if (after) return false;
      const before = /(\p{Lu}[\p{L}'’-]*) $/u.exec(text.slice(0, m.index))?.[1];
      return !before || before.slice(0, 3) === first.slice(0, 3) || TITLE_WORD.test(before);
    });
  });
}

/** A still photograph of the world (not a drawing or a page), sharp enough to stand alone. */
const usable = (/** @type {any} */ e) => STILL.test(urlOf(e)) && !NOT_A_VIEW.test(String(e?.kind ?? "")) && !e.document && !e.elsewhere && !(Number(e.width) && Number(e.width) < Math.min(600, MIN_PHOTO_WIDTH));

const stretches = (/** @type {number[]} */ at) => at.filter((s, i) => i === 0 || s - (at[i - 1] ?? 0) > GAP).length;

/** What the sentences ask of the picture. */
const needsOf = (/** @type {string[]} */ lines) => [
  ...(lines.some((t) => /\b(?:said|says|told|testified|asked|remembered|recalled|called|shouted|ordered)\b/i.test(t)) ? ["speaking"] : []),
  ...(lines.some((t) => /\b(?:died|dead|never (?:found|came home|returned)|killed|funeral|memorial)\b/i.test(t)) ? ["after"] : []),
  "at work",
];

/** "Name, the senior toolpusher," -> the role, when the script says it. */
const roleIn = (/** @type {string} */ all, /** @type {string} */ name) => {
  const m = new RegExp(`${escape(name)}, (?:the |a |an )([a-z][a-z -]{3,40}?)(?=[,.])`, "u").exec(all);
  return m ? m[1].charAt(0).toUpperCase() + m[1].slice(1) : "";
};

/**
 * @param {{ sentences: { text: string }[], bank?: any[], known?: any[], places?: string[] }} o
 *   `known`: the visuals file's "people" (names, roles, colours written by hand); `places`: places to cast whatever their
 *   spelling (the film's own subject).
 * @returns {{ cast: any[], people: any[], exclude: string[] }} `exclude`: pictures that must not stand under these names.
 */
export function castFilm({ sentences, bank = [], known = [], places = [] }) {
  const texts = sentences.map((s) => String(s.text ?? ""));
  const all = texts.join(" ");
  const { named, people } = peopleNamed(sentences);
  /** @type {string[][]} */ const persons = [];
  for (const p of [...people, ...known.map((k) => String(k.name ?? ""))].filter(Boolean)) {
    const group = persons.find((g) => g.some((n) => sameMan(n, p)));
    if (!group) persons.push([p]); else if (!group.includes(p)) group.push(p);
  }
  const personSubjects = persons.map((names) => ({ names, kind: "person", at: texts.map((t, i) => (names.some((n) => named[i]?.includes(n) || word(n).test(t)) ? i : -1)).filter((i) => i >= 0) }));
  const runs = [...new Set([...places, ...texts.flatMap((t) => capitalisedRuns(t)).filter((n) => classify(n) === "place" && !/\b(?:Guard|Navy|Army|Board|Service)\b/.test(n))])];
  const found = runs.filter((n) => !runs.some((m) => m !== n && word(n).test(m))); // "the Gulf" is the Gulf of Mexico
  const placeSubjects = found.map((n) => ({ names: [n], kind: "place", at: texts.map((t, i) => (word(n).test(t) ? i : -1)).filter((i) => i >= 0) }));

  /** @type {any[]} */ const cast = [];
  /** @type {Set<string>} */ const exclude = new Set();
  for (const { names, kind, at } of [...personSubjects, ...placeSubjects]) {
    if (at.length < 2) continue; // it does not come back
    const name = names[0] ?? "";
    const says = (/** @type {any} */ e) => (kind === "person" ? saysItIs(e, names) : word(name).test(String(e?.sourceTitle ?? e?.title ?? "")));
    const own = bank.filter((e) => usable(e) && says(e)).sort((a, b) => Number(b.width ?? 0) - Number(a.width ?? 0));
    // A stranger whose record shares a name with this one never stands under it.
    if (kind === "person") for (const e of bank) if (urlOf(e) && !saysItIs(e, names) && names.some((n) => word(surname(n)).test(words(e)))) exclude.add(urlOf(e));
    const moments = stretches(at);
    const mode = own.length && moments <= own.length * STRETCHES_PER_PICTURE ? "photos" : "sign";
    // Never a mixture: with the sign, the few true pictures of the person stay out as well.
    if (mode === "sign" && kind === "person") for (const e of own) exclude.add(urlOf(e));
    cast.push({ name, names, kind, mode, mentions: at.length, stretches: moments, sentences: at, needs: needsOf(at.map((i) => texts[i] ?? "")), found: own.length, pictures: mode === "photos" ? own.map(urlOf) : [], anchor: mode === "photos" ? urlOf(own[0]) : null });
  }

  const persons_ = cast.filter((c) => c.kind === "person").sort((a, b) => b.mentions - a.mentions);
  const out = persons_.map((c) => {
    const k = known.find((x) => c.names.some((/** @type {string} */ n) => sameMan(n, String(x.name ?? "")))) ?? {};
    const pick = c.anchor ? bank.find((e) => urlOf(e) === c.anchor) : null;
    const { portrait: _portrait, ...rest } = k;
    return { name: c.name, short: surname(c.name), role: roleIn(all, c.name), where: "", colour: "", ...rest, mode: c.mode, pictures: c.pictures.map((/** @type {string} */ u) => String(bank.find((e) => urlOf(e) === u)?.title ?? "")).filter(Boolean), ...(pick ? { portrait: { url: c.anchor, source: String(pick.sourcePageUrl ?? pick.sourceUrl ?? ""), licence: String(pick.licence ?? "") } } : {}) };
  });
  return { cast, people: out, exclude: [...exclude] };
}

/**
 * Put the decision on the plan: the first shot under each "photos" name takes the anchor, and each time the same picture
 * comes back it is framed differently. `put` places a bank entry on a shot.
 * @param {any[]} video @param {{ start: number, end: number }[]} sentences @param {any[]} cast
 * @param {{ bank: any[], put: (shot: any, entry: any) => void }} o
 */
export function applyCast(video, sentences, cast, o) {
  let placed = 0, recropped = 0;
  for (const c of cast.filter((x) => x.mode === "photos" && x.kind === "person")) {
    const first = sentences[c.sentences[0]];
    const under = (/** @type {any} */ v) => c.sentences.some((/** @type {number} */ i) => Math.min(Number(v.end), sentences[i]?.end ?? 0) - Math.max(Number(v.start), sentences[i]?.start ?? 0) >= 0.4);
    const shots = video.filter((v) => (v.type === "clip" || v.type === "photo" || v.type === "image") && v.url && under(v));
    const opener = shots.find((v) => first && Number(v.end) > first.start);
    const entry = o.bank.find((e) => urlOf(e) === c.anchor);
    if (opener && entry && String(opener.url) !== c.anchor && !opener.ordered) { o.put(opener, entry); placed++; }
    let n = 0;
    for (const v of shots) if (c.pictures.includes(String(v.url))) {
      const crop = CROPS[n++ % CROPS.length];
      if (crop && !v.crop) { v.crop = { ...crop }; recropped++; }
    }
  }
  return { placed, recropped };
}
