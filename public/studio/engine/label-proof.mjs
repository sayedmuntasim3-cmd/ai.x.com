// No name, place, date or number on a picture that is not proven to show it (owner's gate, 1 Jan 2027). The last look at the
// finished plan, after every pass that puts a label on or swaps a picture: a label stays only when the picture's own record
// (title, caption, what the eyes saw; never the label itself) proves it. The picture stays; only the label goes.
// Run 53135727203 (Deepwater) wrote "First rig" on the burning Horizon, "Randy Ezell" on a brass band and "11 men" on
// protesters, and read the names of the dead over an oil slick and a stranger. Pure; topic and niche come in as data.
import { peopleNamed, recordText, sentencesOf, showsPeople } from "./named-people.mjs";

const split = (/** @type {unknown} */ s) => String(s ?? "").toLowerCase().replace(/_/g, " ").replace(/\bsaint\b/g, "st").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const stem = (/** @type {string} */ w) => (w.length > 3 ? w.replace(/s$/, "") : w);
const fileName = (/** @type {unknown} */ url) => { try { return decodeURIComponent(String(url ?? "").split("?")[0].split("/").pop() ?? "").replace(/\.\w+$/, "").replace(/^\d+px-/, ""); } catch { return ""; } };

/** What the picture says of itself. `title` on a shot is its label, so a shot without a source title has only caption and eyes. */
const ownRecord = (/** @type {any} */ v) => ({ sourceTitle: v?.sourceTitle ?? "", caption: v?.caption, eyes: v?.eyes ?? (v?.seen?.sees ? { sees: v.seen.sees } : undefined) });

/** A drawn or printed thing is not a photograph of the person, moment or count a label speaks of. */
const FLAT = /\b(map|chart|diagram|graph|cartoon|poster|logo|satellite|radar|forecast|closure|infographic|screenshot|modis|meris)\b/i;
const OFFICIALS = /\b(officials?|officers?|attorney|administrator|secretary|president|governor|admiral|briefing|press|conference|staff|workers?|crews?|team|volunteers?|residents?|employees|people|men|women|visits?|tours?|protest\w*|rally|code pink|wildlife|media)\b/i;
const noTown = (/** @type {unknown} */ s) => String(s ?? "").replace(/\b(near|at|in) Man\b/gi, "$1");
const hasPeople = (/** @type {any} */ r) => { const text = noTown(recordText(r)); return showsPeople({ sourceTitle: text }) || OFFICIALS.test(text); };
/** A count of people: never over people who may not be those people. */
const OF_PEOPLE = /\b(men|man|women|woman|people|persons?|survivors?|workers?|crew|dead|died|killed|missing|victims?|injured|children|families|rescued)\b/i;
/** After the event, or somewhere else on the water: never under the names of the dead. */
const AFTERMATH = /\b(slick|oiled|oil|spill\w*|boom\w*|beach\w*|clean ?up|skim\w*|burn(?:ing)? of oil|calm water|sunken|pelican|wildlife|marsh|tar ?balls?|dispersant|response|relief well|memorial day)\b/i;

/**
 * Does the record name the film's own subject (a whole phrase of it, or two of its words), of the film's own year?
 * @param {any} r @param {{ phrases?: string[], entities?: string[], years?: string[] }} lock
 */
function ofSubject(r, lock) {
  const text = recordText(r);
  if (FLAT.test(text)) return false;
  const years = (lock.years ?? []).map(Number);
  if (years.length && (text.match(/\b(?:1[5-9]|20)\d\d\b/g) ?? []).some((y) => years.every((x) => Math.abs(Number(y) - x) > 1))) return false;
  const words = split(text).map(stem);
  const line = ` ${words.join(" ")} `;
  if ((lock.phrases ?? []).some((/** @type {string} */ p) => line.includes(` ${split(p).map(stem).join(" ")} `))) return true;
  return (lock.entities ?? []).filter((e) => words.includes(stem(String(e).toLowerCase()))).length >= 2;
}

/** A person or a place: the record holds its every word (a person: the family name at least), and it is a photograph. */
function namedBy(/** @type {string} */ name, /** @type {any} */ r, /** @type {string} */ kind, /** @type {any} */ lock) {
  const text = recordText(r);
  if (FLAT.test(text)) return false;
  const words = split(name).filter((w) => w.length > 1);
  if (!words.length) return false;
  // "Horizon" alone out of "Deepwater Horizon" names nothing: one word of the film's name is not a label.
  if ((lock.phrases ?? []).some((/** @type {string} */ p) => { const whole = split(p); return words.length === 1 && whole.length > 1 && whole.includes(words[0]); }) || words.length === 1 && (lock.entities ?? []).length > 1 && lock.entities.includes(words[0])) return false;
  const record = new Set(split(text));
  if (words.every((w) => record.has(w))) return true;
  return kind === "person" && words.length > 1 && record.has(words[words.length - 1]) && hasPeople(r);
}

const LITTLE = new Set("a an and are as at be been but by for from had has have in into is it its late no not of on one or the then this to too was were will with".split(" "));
/** A label of a part or a state: every content word of it stands in the record. */
const wordsShown = (/** @type {string} */ label, /** @type {any} */ r) => {
  const record = new Set(split(recordText(r)).map(stem));
  const words = split(label).filter((w) => !LITTLE.has(w)).map(stem);
  return words.length > 0 && words.every((w) => record.has(w));
};

/** May this figure (a date, a time, a count) stand on this picture? */
function figureShown(/** @type {string} */ words, /** @type {any} */ r, /** @type {any} */ lock) {
  if (!ofSubject(r, lock)) return false;
  return !(OF_PEOPLE.test(words) && hasPeople(r));
}

const figureWords = (/** @type {any} */ d) => [d?.number, d?.note, d?.text, d?.unit, d?.before, d?.after, d?.value].filter((x) => x !== undefined).join(" ");

/**
 * Judge the moment laid over a shot: null keeps it, a string says what was taken (the moment is changed or removed).
 * @param {any} v @param {any} r @param {any} lock
 */
function judgeMoment(v, r, lock) {
  const m = v.moment, d = m.data ?? {};
  let text = "";
  if (m.kind === "lowerThird" || m.kind === "place") {
    text = String(d.name ?? d.text ?? "");
    if (namedBy(text, r, m.kind === "place" ? "place" : "person", lock)) return null;
  } else if (m.kind === "quote") {
    if (!d.by || namedBy(String(d.by), r, "person", lock)) return null;
    text = `by ${d.by}`;
    delete d.by;
    return text;
  } else if (["date", "counter", "number"].includes(m.kind)) {
    text = figureWords(d) || (d.month ? `${d.month}/${d.day}` : d.hour !== undefined ? `${d.hour}:${d.minute ?? 0}` : m.template);
    // A time or a date is a moment of the event: a clean-up or a slick does not show it.
    const moment = (m.template === "clockface" || m.template === "calpage") && AFTERMATH.test(recordText(r));
    if (!moment && figureShown(`${text} ${m.template === "people" ? "people" : ""}`, r, lock)) return null;
  } else if (m.kind === "labels") {
    const items = d.items ?? [];
    const kept = ofSubject(r, lock) ? items.filter((/** @type {any} */ it) => wordsShown(it.text, r)) : [];
    if (kept.length === items.length && (!d.title || wordsShown(d.title, r))) return null;
    text = items.filter((/** @type {any} */ it) => !kept.includes(it)).map((/** @type {any} */ it) => it.text).join(" / ") || String(d.title);
    if (kept.length) { v.moment = { ...m, data: { ...d, items: kept, title: d.title && wordsShown(d.title, r) ? d.title : "" } }; return text; }
  } else return null;
  delete v.moment;
  return text;
}

/** The label box a shot carries itself: a name, a date, or a figure said as the film's stake. A question is no label. */
function judgeTitle(/** @type {any} */ v, /** @type {any} */ r, /** @type {any} */ lock) {
  const title = String(v.title ?? "").trim();
  if (!title || title.endsWith("?")) return null;
  const kind = v.third?.text === title ? v.third.kind : /\d/.test(title) && title.length <= 40 ? "number" : "";
  if (!kind) return null;
  if (kind === "person" || kind === "place" ? namedBy(title, r, kind, lock) : figureShown(title, r, lock)) return null;
  v.title = ""; delete v.third;
  return title;
}

/** The sentences that read out the names (four or more people, a death beside them). @param {any[]} captions */
export function rollCalls(captions) {
  const sentences = sentencesOf(captions);
  const { named, roll } = peopleNamed(sentences);
  return sentences.filter((_, i) => roll[i] && named[i].length >= 4).map((s) => ({ start: s.start, end: s.end, text: s.text }));
}

/** Fit to stand under the names of the dead: the event's own picture, nobody in it, nothing of the days after. */
const NOT_MEMORIAL = /\b(report|figure|page|document|sank|sinking|flar\w*|relief|wreck\w*|salvage|recover\w*|preventer|aftermath|after)\b/i;
const memorial = (/** @type {any} */ r, /** @type {any} */ lock) => ofSubject({ sourceTitle: r.sourceTitle }, lock) && !hasPeople(r) && !AFTERMATH.test(recordText(r)) && !NOT_MEMORIAL.test(recordText(r));

/**
 * @param {any[]} video changed in place
 * @param {{ lock?: { phrases?: string[], entities?: string[], years?: string[] } | null, captions?: any[], bank?: any[],
 *   hold?: (v: any, donor: any) => void }} o `hold` puts a bank picture on a shot; without it no picture is swapped.
 */
export function proveLabels(video, o) {
  // No year in the lock (a pack built from a bare name): the year written most in the narration and in the titles of the
  // bank's pictures of this subject is the event's.
  const about = (o.bank ?? []).filter((e) => split(e?.title).filter((w) => (o.lock?.entities ?? []).includes(w)).length >= 2).map((e) => String(e.title));
  const said = [...(o.captions ?? []).map((c) => String(c?.text ?? "")), ...about].join(" ").match(/\b(?:1[5-9]|20)\d\d\b/g) ?? [];
  const often = [...new Set(said)].sort((a, b) => said.filter((y) => y === b).length - said.filter((y) => y === a).length)[0];
  const lock = o.lock?.years?.length || !often ? o.lock ?? {} : { ...o.lock, years: [often] };
  /** @type {{ id: string, at: number, text: string }[]} */ const removed = [];
  /** @type {string[]} */ const kept = [];
  /** @type {{ id: string, to: string }[]} */ const memorials = [];
  // A film with no topic lock (a typed topic no pack holds: the Deepwater film of 2 Jan 2027 put "Andrea Fleytas" on a rescue
  // boat's crew) still takes a person or a place off a picture that does not name them. Figures need the lock to be judged.
  const bare = !lock.phrases?.length && !lock.entities?.length;
  const named = (/** @type {any} */ m) => m?.kind === "lowerThird" || m?.kind === "place" || m?.kind === "quote";
  const byUrl = new Map((o.bank ?? []).map((e) => [String(e?.url ?? ""), e]));
  const recordOf = (/** @type {string} */ url) => { const e = byUrl.get(url); return { sourceTitle: e?.title ?? e?.sourceTitle ?? fileName(url), caption: e?.caption }; };
  for (const v of video ?? []) {
    const r = ownRecord(v);
    const took = (/** @type {string} */ text) => removed.push({ id: String(v.id ?? ""), at: Number(v.start), text });
    if (v.type === "clip") {
      const title = bare && !["person", "place"].includes(v.third?.kind) ? null : judgeTitle(v, r, lock);
      if (title) took(title); else if (v.title && !String(v.title).endsWith("?")) kept.push(`${v.id}: ${v.title}`);
      if (v.moment && (!bare || named(v.moment))) {
        const had = v.moment.kind, text = judgeMoment(v, r, lock);
        if (text) took(text); else if (had !== "diagram" && had !== "title") kept.push(`${v.id}: ${had} ${figureWords(v.moment.data) || v.moment.data?.name || (v.moment.data?.items ?? []).map((/** @type {any} */ x) => x.text).join(" / ")}`.trim());
      }
    } else if (!bare && v.backdrop && (v.counter || /\d/.test(String(v.text ?? "")) && !v.graphic)) {
      // A number card over a picture: the card stays, on plain ground.
      const b = recordOf(String(v.backdrop));
      if (!figureShown(String(v.text ?? ""), b, lock)) { took(`${v.text} (card backdrop)`); delete v.backdrop; delete v.backdropIn; }
    }
  }
  if (!o.hold || bare) return { removed, kept, memorials };
  const stills = (o.bank ?? []).filter((e) => e?.url && !/\.(mp4|webm|ogv|mov)(\?|$)/i.test(e.url) && memorial({ sourceTitle: e.title ?? e.sourceTitle, caption: e.caption }, lock));
  let next = 0;
  for (const call of rollCalls(o.captions ?? [])) {
    for (const v of video ?? []) {
      if (v.type !== "clip" || Math.min(Number(v.end), call.end) - Math.max(Number(v.start), call.start) < 0.5) continue;
      delete v.moment; v.title = ""; delete v.third;
      if (memorial(ownRecord(v), lock)) continue;
      const donor = stills.length ? stills[next++ % stills.length] : null;
      if (donor) { o.hold(v, { ...donor, sourceTitle: donor.title ?? donor.sourceTitle }); memorials.push({ id: String(v.id), to: String(donor.title ?? donor.sourceTitle) }); continue; }
      // No true picture: the names stand alone on plain ground.
      for (const k of ["url", "sourcePageUrl", "sourceTitle", "still", "split", "backdrop", "moment"]) delete v[k];
      Object.assign(v, { type: "card", shotType: "kinetic-type", style: "plain", motion: "none", text: call.text });
      memorials.push({ id: String(v.id), to: "names on plain ground" });
    }
  }
  return { removed, kept, memorials };
}
