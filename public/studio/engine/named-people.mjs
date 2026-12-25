// @ts-check
/**
 * Truth first: while the narration names a person, no picture of other people may stand (pure, browser + Node).
 *
 * Deepwater film 725: the voice read the eleven dead, the screen showed five other named people and then eight living
 * "ASPECT team members". For every topic:
 *   - a shot under a sentence that names somebody shows no people, unless the picture's own record names that somebody;
 *   - under a reading of the dead (three or more names beside words of death) it shows a quiet picture without people.
 * A replacement comes from the film's own bank. Nothing fitting free: the shot is left and listed, never invented.
 * The names are found by the research crew's own finder (research-crew.mjs); here only what proves a name is a person.
 */
import { capitalisedRuns, classify } from "./research-crew.mjs";
import { MIN_PHOTO_WIDTH } from "./topic-banks.mjs";

const COMPASS = /^(?:North|South|East|West|New|Fort|Saint|San|Los|Upper|Lower|Old|Great)\b/;
/** A verb after the name, or a role before it, says a person is meant ("Ezell said", "a tool pusher named ..."). */
const DOES = "said|says|told|called|asked|replied|wrote|testified|found|agreed|ordered|offered|met|crawled|leapt|jumped|swam|ran|hit|realized|realised|saw|went|stood|took|knew|designed|warned|reported|is|was|had";
const ROLE = "named|man|woman|officer|engineer|technician|mechanic|operator|captain|chief|manager|supervisor|pusher|driller|superintendent|inspector|professor|architect|mr|mrs|ms|dr|president|governor|senator|judge|colonel|general|mayor";
const DEATH = /\b(?:dead|died|dies|death|deaths|killed|missing|victims?|never (?:found|came home|returned)|lost their lives|bodies|drowned|perished|mourn\w*)\b/i;

const escape = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const whole = (/** @type {string} */ name) => new RegExp(`(?<![\\p{L}])${escape(name)}(?![\\p{L}])`, "u");

/** The narration as sentences with their own times, from the captions' words. @param {any[]} captions @returns {{ text: string, start: number, end: number }[]} */
export function sentencesOf(captions) {
  const words = (captions ?? []).flatMap((c) => (c.words?.length ? c.words : [c]));
  /** @type {{ text: string, start: number, end: number }[]} */ const out = [];
  let cur = null;
  for (const w of words) {
    const text = String(w.text ?? "").trim();
    if (!text) continue;
    if (!cur) cur = { text, start: Number(w.start), end: Number(w.end) };
    else { cur.text += ` ${text}`; cur.end = Number(w.end); }
    if (/[.!?]["')\]”’]*$/.test(text) && !/\b(?:Mr|Mrs|Ms|Dr|St|Mt|Jr|Sr|[A-Z])\.$/.test(text)) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * The people a narration names, each with the short forms it calls them by, and which sentences name whom.
 * @param {{ text: string }[]} sentences
 * @returns {{ named: string[][], roll: boolean[], people: string[] }}
 */
export function peopleNamed(sentences) {
  const texts = sentences.map((s) => String(s.text ?? ""));
  const all = texts.join(" ");
  const runs = texts.map((t) => capitalisedRuns(t));
  const full = [...new Set(runs.flat().filter((n) => classify(n) === "person" && !COMPASS.test(n) && !/\b(?:of|the|de|la)\b/.test(n)))];
  const people = full.filter((name) => {
    const parts = name.replace(/^(?:President|Governor|Senator|Captain|Judge|Dr|Mr|Mrs|Colonel|General|Mayor)\.? /, "").split(" ");
    const last = parts[parts.length - 1];
    // "the Damon Bankston" / "the Bankston": a thing that carries a person's name.
    if (new RegExp(`\\bthe\\s+(?:${escape(name)}|${escape(last)})(?![\\p{L}])(?!\\s+(?:family|brothers))`, "u").test(all)) return false;
    if (parts.length < name.split(" ").length) return true;
    if (new RegExp(`${whole(name).source},?\\s+(?:${DOES})\\b`, "u").test(all)) return true;
    if (new RegExp(`\\b(?:${ROLE})\\.?,?\\s+(?:for [A-Z]+,\\s+)?${escape(name)}`, "iu").test(all)) return true;
    const alone = all.split(name).join(" ");
    if (whole(last).test(alone)) return true;
    return runs.some((r) => r.includes(name) && r.filter((n) => classify(n) === "person").length >= 3);
  });
  // Every way the narration says each of them: the whole name, the surname, and a first name it uses alone.
  const forms = new Map(people.map((name) => {
    const parts = name.split(" ");
    return [name, [name, ...[parts[parts.length - 1], parts[0]].filter((p, i) => p.length > 2 && !new RegExp(`^(?:${ROLE})$`, "i").test(p) && (i === 0 || runs.some((r) => r.includes(p))))]];
  }));
  const named = texts.map((t) => people.filter((p) => (forms.get(p) ?? []).some((f) => whole(f).test(t))));
  const roll = named.map((n, i) => n.length >= 3 && texts.slice(Math.max(0, i - 3), i + 4).some((t) => DEATH.test(t)));
  return { named, roll, people };
}

const PEOPLE = /\b(?:people|persons?|man|men|wom[ae]n|crews?|crew ?members?|teams?|members?|workers?|officials?|officers?|sailors?|soldiers?|guardsm[ae]n|airm[ae]n|medics?|firefighters?|rescuers?|personnel|staff|volunteers?|responders?|students?|residents?|famil(?:y|ies)|group|crowd|speaks?|speaking|speech|address(?:es|ing)|briefs?|briefing|conference|meeting|hearing|testif\w+|interview\w*|visits?|meets?|president|secretary|admiral|governor|senator|commander|captain|director|portrait|wearing|looks? on|poses?|posing|questions?)\b/i;
/** Two or more names in a row, comma or "and" between them ("Sam Gibbs, John Schmerfeld, ..."). */
const NAME_LIST = /\b\p{Lu}\p{Ll}+ (?:\p{Lu}\. )?\p{Lu}\p{Ll}+(?:, | and )\p{Lu}\p{Ll}+ (?:\p{Lu}\. )?\p{Lu}\p{Ll}+/u;

/** A picture's own words. @param {any} r a shot or a bank entry */
export const recordText = (r) => [r?.sourceTitle ?? r?.title, r?.caption, r?.eyes?.sees].map((x) => String(x ?? "")).join(" . ");

/** Do the picture's own words say there are people in it? @param {any} r */
export const showsPeople = (r) => PEOPLE.test(recordText(r)) || NAME_LIST.test(recordText(r));

/**
 * Does the record name one of these people? By the whole name, or by the surname with no other first name before it:
 * "Suni Williams" is not Mike Williams (an orbiting crew passed as him, Deepwater film 725, SC0136-2).
 * @param {any} r @param {string[]} people
 */
export const recordNames = (r, people) => people.some((p) => {
  const text = recordText(r), parts = p.split(" "), last = parts[parts.length - 1] ?? p;
  if (whole(p).test(text)) return true;
  // "President Obama": the narration gave no first name, so the record's ("Barack Obama") cannot tell against it.
  if (new RegExp(`^(?:${ROLE})\\.?$`, "i").test(parts[0] ?? "")) return whole(last).test(text);
  return [...text.matchAll(new RegExp(whole(last).source, "gu"))].some((m) => {
    const before = /(\p{Lu}[\p{L}'’.-]*) $/u.exec(text.slice(0, m.index))?.[1];
    return !before || before === parts[0] || new RegExp(`^(?:${ROLE}|the)\\.?$`, "i").test(before);
  });
});

/** What may stand quietly over a name, best first. */
const QUIET = [/\b(?:memorial|remembrance|wreath|candles?|monument|gravestones?)\b/i, /\b(?:sunset|sunrise|dusk|dawn|calm (?:water|sea))\b/i, /\b(?:rig|platform|drill ?ship|drilling unit)\b/i, /\b(?:sea|ocean|water|river|lake|sky|dam|bridge|tower|vessels?|ships?|boats?|tanker|cutter|helicopter|aircraft)\b/i];
// Read in the title and in what the eyes saw only: a caption speaks of the whole event.
const NOT_QUIET = /\b(?:ASTER|MODIS|MISR|TerraSAR|SAR|satellite|top-?hat|dome|observations?|fishermen|sampling|samples?|contain\w*|crude|reference material|burns?|leak|slick|spill(?:ed)?|animation|flight|map|chart|graph|diagram|figure|schematic|document|page|report|logo|seal|poster|newspaper|protest\w*|birds?|turtles?|dolphins?|oiled|globs?|separat\w*|dead|body|bodies|skim\w*|booms?|clean\w*|work\w*|deploy\w*|tar ?balls?|egrets?|beach\w*|marsh\w*|dispersant|photo essay)\b|closure|oilspill/i;
/** A quiet picture without people: its rank (lower is better), or -1. @param {any} r */
export function quietRank(r) {
  // `document` is a small figure shown framed. The bank build also marks every hand-picked Commons photograph so, at 1920 px
  // (scripts/build-bank.mjs pickAssets): Deepwater's own fire and drill-ship pictures were lost here.
  const figure = r?.document && !(Number(r.width) >= MIN_PHOTO_WIDTH);
  if (showsPeople(r) || NOT_QUIET.test(`${r?.sourceTitle ?? r?.title ?? ""} . ${r?.eyes?.sees ?? ""}`) || figure) return -1;
  return QUIET.findIndex((q, i) => q.test(i < 3 ? recordText(r) : String(r?.sourceTitle ?? r?.title ?? "")));
}

const PICTURED = new Set(["clip", "photo", "image"]);
const STILL = /\.(?:jpe?g|png|webp)(?:$|[?#])/i;
const urlOf = (/** @type {any} */ e) => String(e?.url ?? e?.mediaUrl ?? "");
const stem = (/** @type {string} */ t) => new Set(String(t ?? "").toLowerCase().match(/[a-z]{4,}/g) ?? []);

/**
 * The shots heard under a named person. A sentence counts when the shot hears at least 0.4 s of it (less is the cut).
 * @param {any[]} video @param {any[]} captions
 */
export function shotsUnderNames(video, captions) {
  const sentences = sentencesOf(captions);
  const { named, roll, people } = peopleNamed(sentences);
  const shots = video.filter((v) => PICTURED.has(String(v.type)) && v.url).map((v) => {
    const heard = sentences.map((s, i) => i).filter((i) => Math.min(Number(v.end), sentences[i].end) - Math.max(Number(v.start), sentences[i].start) >= 0.4);
    return { v, who: [...new Set(heard.flatMap((i) => named[i]))], dead: heard.some((i) => roll[i]), line: heard.map((i) => sentences[i].text).join(" ") };
  }).filter((x) => x.who.length);
  return { shots, people };
}

/** Where every picture already stands. @param {any[]} video */
export function timesShown(video) {
  /** @type {Map<string, number[]>} */ const at = new Map();
  for (const v of video) if (v.url) at.set(String(v.url), [...(at.get(String(v.url)) ?? []), Number(v.start)]);
  return at;
}

/**
 * The bank's pictures that may stand on one of those shots, best first.
 * @param {{ v: any, who: string[], dead: boolean, line: string }} shot
 * @param {{ bank?: any[], at: Map<string, number[]>, bad?: Set<string>, accept?: (e: any) => boolean, refuse?: (url: string) => boolean, again?: boolean }} o `again`: a repeat inside a minute may be listed, last
 */
export function quietChoices({ v, who, dead, line }, o) {
  const want = stem(line);
  const times = (/** @type {any} */ e) => o.at.get(urlOf(e)) ?? [];
  return (o.bank ?? [])
    .filter((e) => STILL.test(urlOf(e)) && urlOf(e) !== String(v.url) && !o.bad?.has(urlOf(e)) && !o.refuse?.(urlOf(e)) && (!o.accept || o.accept(e)) && !e.elsewhere && e.origin !== "owner-library" && !e.ai)
    .map((e) => {
      const names = !dead && recordNames(e, who), rank = quietRank(e);
      if (names) return { e, score: 100 };
      if (rank < 0 || (dead && rank > 2)) return null;
      return { e, score: dead ? (4 - rank) * 10 : [...stem(`${e.title} ${e.caption}`)].filter((w) => want.has(w)).length + (4 - rank) / 10 };
    })
    .filter((x) => x !== null)
    // Not one that stands within a minute (the dead may hold one quiet picture); then the least shown, then the best.
    .map((x) => ({ ...x, near: !dead && times(x.e).some((s) => Math.abs(s - Number(v.start)) < 60) }))
    .filter((x) => o.again || !x.near)
    .sort((a, b) => { const shown = times(a.e).length - times(b.e).length, better = b.score - a.score; return Number(a.near) - Number(b.near) || (dead ? better || shown : shown || better); })
    .map((x) => x.e);
}

/** Does the shot's own record already allow it under these names? @param {{ v: any, who: string[], dead: boolean }} shot */
export const trueUnderNames = ({ v, who, dead }) => (dead ? [0, 1, 2].includes(quietRank(v)) || (recordNames(v, who) && !NAME_LIST.test(recordText(v))) : !showsPeople(v) || recordNames(v, who));

/** One picture is shown at most this often, and a picture that stays on over the next shot stays this long at most (render/hold-limit.mjs LIMIT). */
export const NAMES_LIMIT = Object.freeze({ showings: 5, hold: 9 });

/** How often a picture comes on screen: one that stays on over neighbouring shots counts once. @param {any[]} video @param {string} url */
export const showingsOf = (video, url) => video.filter((v, i) => String(v.url ?? "") === url && String(video[i - 1]?.url ?? "") !== url).length;

/**
 * The picture beside the shot, when it may stay on over it: a still that is quiet or names these people, and the whole stretch
 * stays within the hold limit. No new showing, so no new return.
 * @param {any[]} video @param {{ v: any, who: string[], dead: boolean }} shot @param {Map<string, any>} records
 * @returns {any} the entry to put, or undefined
 */
function besideToHold(video, { v, who, dead }, records) {
  const i = video.indexOf(v);
  for (const step of [-1, 1]) {
    const n = video[i + step];
    const url = String(n?.url ?? "");
    if (!n || !PICTURED.has(String(n.type)) || !STILL.test(url) || url === String(v.url) || n.elsewhere || n.owner) continue;
    const record = { ...records.get(url), ...n, caption: records.get(url)?.caption };
    const rank = quietRank(record);
    if (!((!dead && recordNames(record, who)) || (rank >= 0 && (!dead || rank <= 2)))) continue;
    let from = Number(v.start), to = Number(v.end);
    for (const d of [-1, 1]) for (let k = i + d; String(video[k]?.url ?? "") === url; k += d) { from = Math.min(from, Number(video[k].start)); to = Math.max(to, Number(video[k].end)); }
    if (to - from > NAMES_LIMIT.hold) continue;
    return records.get(url) ?? { url, title: n.sourceTitle, sourcePageUrl: n.sourcePageUrl, licence: n.licence, credit: n.credit };
  }
  return undefined;
}

/** A public office-holder as the subject of a picture: named at the start of its title or caption. */
const OFFICE = /^.{0,40}?\b(President|Vice President|Prime Minister|Senator|Governor|Secretary(?: of (?:the )?\p{Lu}\p{Ll}+)?) +((?:\p{Lu}[\p{L}.'’-]* +){0,2}\p{Lu}[\p{L}'’-]+)/u;

/**
 * Shots showing an office-holder while neither the line nor the one before or after it names them or their office: a known
 * face under somebody else's blame (Deepwater film 726, SC0205-1.2: President Obama under "What failed was the willingness").
 * @param {any[]} video @param {any[]} captions @param {Map<string, any>} records bank entries by url
 */
export function officialsOffTheirLines(video, captions, records) {
  const sentences = sentencesOf(captions);
  return video.filter((v) => PICTURED.has(String(v.type)) && v.url).flatMap((v) => {
    const found = [v.sourceTitle, records.get(String(v.url))?.caption, v.eyes?.sees].map((t) => OFFICE.exec(String(t ?? ""))).find(Boolean);
    if (!found) return [];
    const heard = sentences.map((s, i) => i).filter((i) => Math.min(Number(v.end), sentences[i].end) - Math.max(Number(v.start), sentences[i].start) > 0);
    if (!heard.length) return [];
    const around = sentences.slice(Math.max(0, heard[0] - 1), heard[heard.length - 1] + 2).map((s) => s.text).join(" ");
    const office = found[1].split(" of ")[0], surname = found[2].split(" ").pop() ?? found[2];
    if (whole(surname).test(around) || new RegExp(`\\b${office}\\b`, "i").test(around)) return [];
    return [{ v, who: [], dead: false, official: true, line: heard.map((i) => sentences[i].text).join(" ") }];
  });
}

/**
 * The last check on the finished plan: every shot under a named person is judged by the pictures' own words. A wrong one takes
 * a quiet picture of the bank not yet shown, else the fitting picture beside it stays on, else the quiet one least shown: a bank
 * with four quiet pictures put one on screen six times (Deepwater film 725). What the words do not say the eyes look for
 * (render/last-look.mjs).
 * @param {any[]} video changed in place through `put`
 * @param {{ captions: any[], bank?: any[], bad?: Set<string>, accept?: (e: any) => boolean, refuse?: (url: string) => boolean,
 *   put: (shot: any, entry: any) => void }} o
 * @returns {{ under: number, rollShots: number, changed: { id: string, from: string, to: string }[], left: { id: string, title: string }[], people: string[] }}
 */
export function keepNamesTrue(video, o) {
  const { shots, people } = shotsUnderNames(video, o.captions);
  const out = { under: shots.length, rollShots: shots.filter((x) => x.dead).length, changed: /** @type {any[]} */ ([]), left: /** @type {any[]} */ ([]), people };
  const at = timesShown(video);
  const records = new Map((o.bank ?? []).map((e) => [urlOf(e), e]));
  const officials = officialsOffTheirLines(video, o.captions, records).filter((x) => !shots.some((y) => y.v === x.v));
  for (const shot of [...shots, ...officials].sort((a, b) => Number(a.v.start) - Number(b.v.start))) {
    // A bank picture's caption is part of its own words; the shot carries only the title.
    if (!(/** @type {any} */ (shot).official) && trueUnderNames({ ...shot, v: { caption: records.get(String(shot.v.url))?.caption, ...shot.v } })) continue;
    const v = shot.v;
    // Truth first: a quiet picture seen a moment ago is better than other people under this name.
    const choices = quietChoices(shot, { ...o, at, again: true });
    const shown = (/** @type {any} */ e) => showingsOf(video, urlOf(e));
    // Past the limit only when there is nothing else: a repeat still beats other people under the name.
    const pick = choices.find((e) => !shown(e)) ?? besideToHold(video, shot, records) ?? choices.find((e) => shown(e) < NAMES_LIMIT.showings) ?? choices[0];
    if (!pick) { out.left.push({ id: String(v.id), title: String(v.sourceTitle ?? "") }); continue; }
    const from = String(v.sourceTitle ?? "");
    o.put(v, pick);
    at.set(urlOf(pick), [...(at.get(urlOf(pick)) ?? []), Number(v.start)]);
    out.changed.push({ id: String(v.id), from, to: String(v.sourceTitle ?? "") });
  }
  return out;
}
