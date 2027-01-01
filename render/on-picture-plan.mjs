import { composeMechanism } from "./graphics/compose-mechanism.mjs";
// No office slides (owner, 26 Dec 2026). One pass over the finished plan, after every step that adds or moves a card:
//  1. A dial stays only for a real reading (a number with a unit); "Not reliable" is never put under a dial.
//  2. Box-and-arrow, step, barrier and wordy dial cards go. Their place is taken by a real picture of the film, and only
//     where that picture is of the card's own subject, shows no people and the words are heard over it, one or two short
//     labels arrive on their spoken words (graphics/on-picture.mjs). Everywhere else the picture plays alone.
//  3. One number or quoted fact never comes on two cards in a row.
//  4. At most MAX_NUMBER_CARDS full-screen number cards, those with the strongest stake; the rest are set on a picture.
// The old card types stay in the code; they are only no longer chosen. A card with no picture to give its place to is kept.
import { graphicFor } from "./graphics/from-shot.mjs";
import { offItsLine } from "../engine/src/after-event.mjs";
import { isVideoUrl, quotedComment } from "../engine/src/split-shots.mjs";
import { showsPeople } from "../engine/src/named-people.mjs";

export const MAX_NUMBER_CARDS = 5;
/** A film's label sets: more becomes the next slide template. */
export const MAX_LABEL_SETS = 8;
export const LABEL_GAP = 60;
/** Two cards are "in a row" when no other card stands between them and no more than this many seconds part them. */
const IN_A_ROW = 15;

const UNIT = /%|°|\$|£|€|\b(?:percent|psi|bar|pascals?|mph|miles?(?: an hour| per hour)?|km\/h|kph|knots|feet|foot|ft|inch(?:es)?|met(?:er|re)s?|km|gallons?|barrels?|litres?|liters?|acre-?feet|cubic (?:feet|yards|met(?:er|re)s)|cfs|tons?|tonnes?|pounds?|kg|degrees?|volts?|rpm|hz|decibels?|seconds?|minutes?|hours?|days?)\b/i;
/** A dial reading: a figure, and a unit on the figure or on the dial's own name. @param {{ text?: unknown, label?: unknown }} it */
export const isReading = (it) => /\d/.test(String(it?.text ?? "")) && UNIT.test(`${it?.text ?? ""} ${it?.label ?? ""}`);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SCALE = { thousand: 1e3, million: 1e6, billion: 1e9 };
const grouped = (/** @type {unknown} */ v) => typeof v === "number" ? v.toLocaleString("en-US") : String(v ?? "");

/**
 * The one figure a full-screen card is about, or null when it is not a number card.
 * @param {{ template: string, data: any } | null} g
 * @returns {{ number: string, note: string, key: string } | null}
 */
export function cardFigure(g) {
  if (!g) return null;
  const d = g.data ?? {};
  let number = "", note = "";
  switch (g.template) {
    case "kinetic": { const m = /^\s*((?:about |over |nearly |more than |~)?[$£€]?\d[\d,.]*(?:\s*(?:%|percent|thousand|million|billion))?)\s*(.{0,40})$/i.exec(String(d.text ?? "")); if (!m) return null; [, number, note] = m; break; }
    case "counter": number = grouped(d.value); note = `${d.before ?? ""} ${d.after ?? ""}`.trim(); break;
    case "callout": number = `${d.prefix ?? ""}${grouped(d.value)}${d.suffix ?? ""}`; note = String(d.text ?? ""); break;
    case "cube": number = grouped(d.value); note = String(d.unit ?? ""); break;
    case "toscale": number = `${grouped(d.feet)} ft`; note = String(d.text ?? ""); break;
    case "distance": number = `${grouped(d.miles)} miles`; note = String(d.text ?? ""); break;
    case "span": case "people": number = grouped(d.value); note = String(d.text ?? ""); break;
    case "share": number = `${d.value}%`; note = String(d.text ?? ""); break;
    case "clockface": number = `${d.hour}:${String(d.minute ?? 0).padStart(2, "0")}`; note = String(d.text ?? ""); break;
    case "calpage": if (!MONTHS[d.month - 1]) return null; number = `${MONTHS[d.month - 1]} ${d.day}`; note = d.year ? String(d.year) : ""; break;
    default: return null;
  }
  const m = /(\d[\d,]*(?:\.\d+)?)\s*(thousand|million|billion)?/i.exec(number);
  if (!m) return null;
  const scale = SCALE[/** @type {keyof typeof SCALE} */ (String(m[2] ?? "").toLowerCase())] ?? 1;
  // A date or a clock time is its whole text; any other figure is its value, whatever card draws it.
  const key = g.template === "calpage" || g.template === "clockface" ? number : String(Number(m[1].replace(/,/g, "")) * scale);
  return { number: number.trim(), note: note.trim(), key };
}

/** A card that draws the size beside something known: it says more than the bare figure, so it is kept first. */
const DRAWN_SIZE = new Set(["toscale", "cube", "distance"]);
/** What a viewer stands to lose in this figure: the dead first, then money and water, then sizes. */
function stake(/** @type {string} */ words, /** @type {number} */ start) {
  const s = /\b(dead|died|deaths?|killed|lost their lives|victims?|missing|bodies)\b/i.test(words) ? 6
    : /\b(survivors?|people|men|women|children|workers|families)\b/i.test(words) ? 4
    : /[$£€]|\b(dollars|billion|million)\b|\b(gallons|barrels|acre-?feet|cubic)\b/i.test(words) ? 3
    : /\b(feet|ft|miles?|metres?|meters?|tons?|high|deep|long)\b/i.test(words) ? 2 : 1;
  return s + (start < 45 ? 0.5 : 0);
}

/**
 * The names the film is about: the lock's own, else the three proper names its narration says most. Labels sit only on a
 * picture whose own title names one of them or what the card says.
 * @param {{ entities?: string[] } | null | undefined} lock @param {any[]} [captions]
 */
export function subjectOf(lock, captions = []) {
  if (lock?.entities?.length) return lock.entities;
  /** @type {Map<string, number>} */ const n = new Map();
  for (const c of captions) for (const m of String(c?.text ?? "").matchAll(/(?<=[a-z0-9,;:] )[A-Z][a-z]{2,}/g)) if (!MONTHS.includes(m[0])) n.set(m[0], (n.get(m[0]) ?? 0) + 1);
  return [...n].filter(([, k]) => k > 1).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w]) => w);
}

/** The words of a slide card as a layer over a picture, or null when the card is not one of the slides. */
export function slideLabels(/** @type {{ template: string, data: any } | null} */ g) {
  if (!g) return null;
  const d = g.data ?? {};
  if (g.template === "links") {
    const to = (d.to ?? []).map(String);
    return d.row ? { title: d.title || "", items: [String(d.from), ...to].map((text) => ({ text })), joined: true } : { title: d.title || String(d.from), items: to.map((text) => ({ text })) };
  }
  if (g.template === "barriers") return { title: d.title || "", items: (d.items ?? []).map((/** @type {any} */ i) => ({ text: String(i.label), state: i.held === false ? "bad" : i.held === true ? "ok" : "" })) };
  // A numbered step ("1", "2") keeps only its words; a date or a clock time stays with them.
  if (g.template === "timeline") return { title: d.title || "", joined: true, items: (d.items ?? []).map((/** @type {any} */ i) => ({ text: /^\d$/.test(String(i.year)) ? String(i.label) : `${i.year} · ${i.label}` })) };
  if (g.template === "gauges") return { title: d.title || "", items: (d.items ?? []).map((/** @type {any} */ i) => ({ text: `${i.label}: ${i.text}` })) };
  return null;
}

const WEAK = new Set("water oil gulf river sea flood rock air fire site area view photo day new first".split(" "));
const STOP = new Set("about after before their there which would could were been from with that this they what when over under into than then them more most only just also dam rig the and".split(" "));
const stems = (/** @type {unknown} */ s) => new Set((String(s ?? "").toLowerCase().match(/[a-z]{3,}/g) ?? []).map((w) => w.replace(/(ing|ed|es|s)$/, "")).filter((w) => w.length > 2 && !STOP.has(w)));
const madeUp = (/** @type {any} */ v) => Boolean(v?.ai || v?.aiGenerated || v?.kind === "ai-illustration" || v?.chip === "Illustration" || /owner-ai-/.test(String(v?.url ?? "")));
/** A stock library's picture is of some other place: it may carry a figure, never the names of this film's parts. */
const stock = (/** @type {any} */ v) => /pixabay|pexels|unsplash|coverr|mixkit/i.test(`${v?.url ?? ""} ${v?.sourcePageUrl ?? ""}`);
/** People in a picture make a label about a part or a fault read as theirs. */
const OFFICIALS = /\b(officials?|officers?|attorney|administrator|secretary|president|governor|admiral|briefing|press|conference|meet(s|ing)?|staff|workers?|crew|team|volunteers?|residents?|people|men|women|rostering|visits?|tours?|speaks?)\b/i;
const people = (/** @type {any} */ v) => showsPeople(v) || OFFICIALS.test(`${v?.sourceTitle ?? v?.title ?? ""} ${v?.caption ?? ""}`);
/** Labels that name a fault: they may sit only on a picture whose own title names the thing. */
const FAULT = /\b(dead|broken|miswired|fail\w*|leak\w*|crack\w*|damaged|poor|missing|too|not)\b/i;

const plain = (/** @type {unknown} */ s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9$ ]+/g, "").replace(/(ing|ed|es|s)\b/g, "");
const LITTLE = new Set(["the", "and", "was", "were", "for", "from", "with", "that", "this", "its", "not", "but", "had", "has", "are"]);

/**
 * Seconds into the shot at which the narrator says one of the item's words (up to 3 s before the shot counts, as the
 * line runs into it), or null when none of them is heard: such a label is not shown.
 * @param {string} text @param {{ start: number, end: number }} v @param {any[]} captions
 */
export function wordHeardAt(text, v, captions) {
  const want = new Set(plain(text).split(" ").filter((w) => w.length >= 3 && !LITTLE.has(w)));
  const heard = (captions ?? []).flatMap((c) => c.words ?? []).find((w) => w.start >= Number(v.start) - 3 && w.start <= Number(v.end) - 0.6 && want.has(plain(w.text)));
  return heard ? Math.max(0, Math.round((heard.start - Number(v.start)) * 100) / 100) : null;
}

/** At most two labels, each heard over this shot, a failed one first; no heading, so it never reads as a slide. */
function heardLabels(/** @type {any} */ data, /** @type {any} */ v, /** @type {any[]} */ captions) {
  const heard = (data.items ?? []).map((/** @type {any} */ it) => ({ ...it, when: wordHeardAt(it.text, v, captions) })).filter((/** @type {any} */ it) => it.when !== null);
  const items = heard.sort((a, b) => Number(b.state === "bad") - Number(a.state === "bad") || a.when - b.when).slice(0, 2).sort((a, b) => a.when - b.when);
  // Two labels heard at one moment still come one after the other.
  if (items.length > 1) items[1].when = Math.max(items[1].when, items[0].when + 1.2);
  return items.length ? { items } : null;
}

/** A picture that can carry words: a photograph or a clip, not a page of print, a map, a quoted comment or another place's. */
const carries = (/** @type {any} */ v) => Boolean(v?.url) && !v.elsewhere && !v.smallDocument && !v.docMoment && !v.moment && !v.graphic && !v.map && !quotedComment(v);

/**
 * The picture for card `i`: an unused bank picture whose own title names what the card says, else the nearest shot of the
 * film. `truth` is false when only an illustration or a general picture of the kind is near: it plays alone, unlabelled.
 * @returns {{ donor: any, fromBank: boolean, truth: boolean } | null}
 */
function pictureFor(video, i, words, o, strict = false) {
  const shown = new Set(video.map((v) => String(v.url ?? "")));
  const wanted = stems(words);
  // A picture of the days after (a clean-up, a news conference) is not the subject of a line that speaks of something else.
  const about = stems((o.subject ?? []).join(" "));
  // A subject counts only whole ("Teton Dam", not any Teton view), and never a word like "Gulf" on its own.
  const whole = (/** @type {any} */ c) => { const title = stems(`${c.sourceTitle ?? c.title ?? ""} ${c.caption ?? ""}`); return (o.subject ?? []).some((n) => { const w = [...stems(n)]; return w.length > 0 && !(w.length === 1 && WEAK.has(w[0])) && w.every((x) => title.has(x)); }); };
  // The picture's own title names what the card speaks of; the film's subject alone is enough only for words that
  // accuse no part.
  const shows = (/** @type {any} */ c) => [...stems(`${c.sourceTitle ?? c.title ?? ""} ${c.caption ?? ""}`)].some((w) => wanted.has(w) && !about.has(w) && !WEAK.has(w)) || (!strict && whole(c));
  const real = (/** @type {any} */ c) => !madeUp(c) && !stock(c) && !people(c) && !o.general?.(c) && !offItsLine({ sourceTitle: c.sourceTitle ?? c.title, caption: c.caption }, words) && shows(c);
  let best = null, score = 1;
  for (const e of o.bank ?? []) {
    const url = String(e?.url ?? "");
    if (!url || shown.has(url) || o.bad?.has(url) || !carries(e) || !real(e) || (o.accept && !o.accept(e)) || isVideoUrl(url) && !e.seconds) continue;
    const n = [...stems(e.title)].filter((w) => wanted.has(w)).length;
    if (n > score) [best, score] = [e, n];
  }
  if (best) return { donor: { ...best, sourceTitle: best.title }, fromBank: true, truth: true };
  const near = [-1, 1, -2, 2, -3, 3, -4, 4].map((d) => video[i + d]).filter((d) => d?.type === "clip" && carries(d) && !o.bad?.has(String(d.url)));
  const rank = (/** @type {any} */ d) => (real(d) ? 0 : 4) + (people(d) ? 2 : 0) + (d.scene === video[i].scene ? 0 : 1)
    // The picture the slide before just took is passed over, so one picture does not stay on through several of them.
    + (video[i - 1]?.moment && video[i - 1].url === d.url ? 1 : 0);
  const donor = near.map((d, k) => [rank(d) * 10 + k, d]).sort((a, b) => a[0] - b[0])[0]?.[1];
  return donor ? { donor, fromBank: false, truth: real(donor) } : null;
}

/** Turn the card into a shot of that picture, with `data` laid over it (none: the picture alone). */
function onto(v, pick, data, o) {
  const said = String(v.said || v.text || "");
  for (const k of ["graphic", "map", "chart", "counter", "kinetic", "backdrop", "backdropIn", "style", "highlight", "split", "chapterTitle", "mechFill"]) delete v[k];
  Object.assign(v, { type: "clip", shotType: "archival-video", said, text: "", title: "" });
  o.hold(v, pick.donor);
  if (data) v.moment = { id: `ON-${v.id}`, kind: data.number ? "number" : "labels", template: "onPicture", data, at: Number(v.start), seconds: Math.round((Number(v.end) - Number(v.start)) * 100) / 100 };
}

const quoteWords = (/** @type {{ template: string, data: any } | null} */ g) => g?.template === "quote" ? stems(g.data.quote) : null;

/**
 * @param {any[]} video @param {{ hold: (v: any, donor: any) => void, bank?: any[], bad?: Set<string>, accept?: (c: any) => boolean,
 *   general?: (c: any) => unknown, subject?: string[], captions?: any[], max?: number }} o `hold` puts the donor's picture on the shot (render-film.mjs holdPicture).
 */
export function putOnPictures(video, o) {
  const out = { dials: 0, slides: /** @type {string[]} */ ([]), alone: /** @type {string[]} */ ([]), repeats: /** @type {string[]} */ ([]), numbers: /** @type {string[]} */ ([]), kept: /** @type {string[]} */ ([]) };
  const at = (/** @type {number} */ i) => { const v = video[i]; return v?.type === "card" && !v.map ? graphicFor(v) : null; };
  const captions = o.captions ?? [];
  /** When each label set so far begins. @type {number[]} */
  const labelled = [];
  const give = (/** @type {number} */ i, /** @type {any} */ data, /** @type {string[]} */ list) => {
    const v = video[i], original = at(i)?.template, words = `${data?.title ?? ""} ${(data?.items ?? []).map((/** @type {any} */ x) => x.text).join(" ")} ${data?.note ?? ""} ${v.said ?? v.text ?? ""}`;
    let say = data?.number ? data : null, strict = false;
    if (data && !data.number && labelled.length < MAX_LABEL_SETS && !labelled.some((at) => Math.abs(at - Number(v.start)) < LABEL_GAP)) {
      say = heardLabels(data, v, captions);
      strict = Boolean(say && say.items.some((/** @type {any} */ x) => x.state || FAULT.test(x.text)));
    }
    const pick = pictureFor(video, i, say?.items ? say.items.map((/** @type {any} */ x) => x.text).join(" ") : words, o, strict);
    // An unrelated neighbour cannot explain a moving part. Require a full
    // spoken sentence in this shot, not a caption fragment or the slide title.
    if (!pick?.truth && list === out.slides && !v.locked && !v.owner && !v.moment && v.start >= 30 && v.end - v.start >= 3) {
      const line = String(v.said ?? "").trim();
      const heard = captions.find(c => c.start >= v.start && c.end <= v.end && String(c.text).trim() === line);
      if (heard && /^[^.!?]+[.!]$/.test(line) && !/\b(?:denied|unconfirmed|suppose|imagine|simulation|fictional|myth|mistaken|disputed)\b/i.test(line)) {
        const motion = composeMechanism(line);
        if (motion?.template === "mechanism" && motion.data?.parts?.length) {
          v.drawingChange = { original, reason: "spoken mechanism instead of unrelated picture" };
          v.graphic = motion;
          v.shotType = "diagram";
          return;
        }
      }
    }
    if (!pick) { out.kept.push(String(v.id)); return; }
    // A figure may sit on any picture: it points at nothing. Labels want a picture of their own subject.
    if (say?.items && !pick.truth) say = null;
    if (say?.items) labelled.push(Number(v.start));
    onto(v, pick, say, o);
    v.drawingChange = { original, reason: say ? "fact moved onto picture" :
      list === out.repeats ? "repeated figure removed" :
      pick.truth ? "matching picture preferred" : "neighbour picture without matching labels" };
    list.push(String(v.id));
    if (data && !say) out.alone.push(String(v.id));
  };
  // Two in a row first, so a repeated figure never takes one of the five places.
  let last = /** @type {{ i: number, g: any } | null} */ (null);
  for (let i = 0; i < video.length; i += 1) {
    const g = at(i);
    if (!g) { if (video[i]?.type === "card") last = null; continue; }
    if (last && Number(video[i].start) - Number(video[last.i].end) <= IN_A_ROW) {
      const a = cardFigure(last.g), b = cardFigure(g), qa = quoteWords(last.g), qb = quoteWords(g);
      const sameQuote = Boolean(qa && qb && [...qb].filter((w) => qa.has(w)).length >= Math.max(2, 0.6 * Math.min(qa.size, qb.size)));
      if ((a && b && a.key === b.key) || sameQuote) {
        // The bare words give way to the drawn figure; of two alike, the second goes.
        const drop = last.g.template === "kinetic" && g.template !== "kinetic" ? last.i : i;
        give(drop, null, out.repeats);
        if (video[drop].type === "clip") { if (drop !== i) last = { i, g }; continue; }
      }
    }
    last = { i, g };
  }
  for (let i = 0; i < video.length; i += 1) {
    const g = at(i);
    if (g?.template === "gauges") {
      const real = (g.data.items ?? []).filter(isReading);
      if (real.length) { if (real.length < g.data.items.length) { video[i].graphic = { ...video[i].graphic, template: "gauges", data: { ...g.data, items: real } }; out.dials += 1; } continue; }
      out.dials += 1;
    }
    const data = slideLabels(g);
    if (data) give(i, data, out.slides);
  }
  const numbered = video.map((v, i) => ({ v, i, n: cardFigure(at(i)), drawn: DRAWN_SIZE.has(String(at(i)?.template)) ? 4 : 0 })).filter((x) => x.n);
  const ranked = [...numbered].sort((a, b) => b.drawn - a.drawn || stake(`${b.n?.number} ${b.n?.note} ${b.v.said ?? b.v.text ?? ""}`, Number(b.v.start)) - stake(`${a.n?.number} ${a.n?.note} ${a.v.said ?? a.v.text ?? ""}`, Number(a.v.start)) || a.i - b.i);
  for (const x of ranked.slice(o.max ?? MAX_NUMBER_CARDS).sort((a, b) => a.i - b.i)) give(x.i, { number: x.n?.number, note: x.n?.note }, out.numbers);
  return out;
}
