/**
 * The fact check: every claim of a narration (dates, times, tolls, sizes, sums, causes) held against the fact pack,
 * before a picture is searched or a second is rendered. It never edits the owner's words: it says which line, what the
 * source says, and where.
 *
 * Verdicts:
 *   confirmed  a source sentence about the same thing states the same value
 *   disputed   confirmed, but another good source gives another value
 *   wrong      no source gives this value, and an official source (or two sites) gives another for the same thing
 *   doubtful   no source gives this value, and one page gives another for what looks like the same thing: look at it
 *   unsure     the value is on the pages, but not clearly about the same thing
 *   unsourced  the opened pages do not speak of it (nothing is known either way; never shown as an error)
 * Pure: no model, no network, the same answer every run.
 *
 * @typedef {{ line: number, at: number | null, sc: string, sentence: string, said: string, value: number, dim: string, concept: string, verdict: "confirmed" | "disputed" | "wrong" | "doubtful" | "unsure" | "unsourced", found: string, quote: string, source: { url: string, title: string, site: string, tier: number } | null, others: { found: string, quote: string, url: string }[], near: { found: string, quote: string, url: string } | null, score: number }} FactFinding
 */
import { factSentences, measuresIn, MONTHS } from "./fact-measures.mjs";
import { causeStage, CONCEPTS, conceptOf, factWords, sameValue, stem } from "./fact-pack.mjs";

export const CHECK = Object.freeze({ confirm: 0.38, specific: 0.3, common: 0.5, seen: 0.2, conflict: 0.55, sure: 0.66, dispute: 0.5, cause: 0.3 });

/** One pack is read once, however many lines are checked against it. @type {WeakMap<object, any>} */
const INDEX = new WeakMap();

/** @param {any} pack */
function indexPack(pack) {
  if (pack && INDEX.has(pack)) return INDEX.get(pack);
  const ix = readPack(pack);
  if (pack && typeof pack === "object") INDEX.set(pack, ix);
  return ix;
}

/** @param {any} pack */
function readPack(pack) {
  const src = new Map((pack?.sources ?? []).map((/** @type {any} */ s) => [s.id, s]));
  const topic = new Set(factWords(pack?.subject ?? ""));
  const rows = (pack?.evidence ?? []).map((/** @type {any} */ e) => ({ ...e, source: src.get(e.src) ?? null, words: factWords(e.text), measures: measuresIn(e.text).map((m) => ({ ...m, concept: conceptOf(e.text, m) })) }));
  const df = new Map();
  for (const r of rows) for (const w of r.words) df.set(w, (df.get(w) ?? 0) + 1);
  const n = Math.max(1, rows.length);
  // The film's own name is in every sentence: sharing it says nothing about which fact is told.
  const idf = (/** @type {string} */ w) => (topic.has(w) ? 0.15 : Math.log(1 + n / (1 + (df.get(w) ?? 0))) / Math.log(1 + n));
  const eventDate = eventDateOf(pack);
  return { rows, idf, topic, eventDate };
}

/** The whole structure, not a wave, a wall of water or a part of it. */
const THING = /\b(?:dam|bridge|tower|building|tank|barrier)\b(?! (?:above|below|downstream))/i;

/** The day it happened: the full date most sources give beside the failure. @param {any} pack */
export function eventDateOf(pack) {
  /** @type {Map<string, number>} */
  const votes = new Map();
  for (const e of pack?.evidence ?? []) for (const m of measuresIn(e.text)) if (m.dim === "date" && m.year && m.day && conceptOf(e.text, m) === "failed") { const k = `${m.year}-${m.month}-${m.day}`; votes.set(k, (votes.get(k) ?? 0) + 1); }
  const top = [...votes].sort((a, b) => b[1] - a[1])[0];
  if (!top) return null;
  const [year, month, day] = top[0].split("-").map(Number);
  return { year, month, day };
}

/** Words of a claim's clause that say what is measured, without the number itself. @param {string} sentence @param {any} m */
function claimWords(sentence, m) {
  const a = Math.max(0, m.index - 130), b = Math.min(sentence.length, m.end + 110);
  return factWords(`${sentence.slice(a, m.index)} ${m.noun ?? ""} ${sentence.slice(m.end, b)}`).filter((w) => !UNIT_WORD.has(w));
}
const UNIT_WORD = new Set(["feet", "foot", "mile", "gallon", "cubic", "yard", "pound", "ton", "dollar", "million", "thousand", "billion", "hundred", "percent", "inche", "inch", "hour", "minute", "day", "year", "second", "month", "acre", "about", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety", "ninete", "eighte", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "morning", "later", "time", "people", ...MONTHS].map(stem));

/** How much a source sentence tells the same fact as the claim, 0 to 1. @param {any} claim @param {any} row @param {any} em @param {(w: string) => number} idf */
function kinship(claim, row, em, idf) {
  const want = claim.words;
  const total = want.reduce((/** @type {number} */ s, /** @type {string} */ w) => s + idf(w), 0) || 1;
  const near = claimWords(row.text, em);
  let hit = 0;
  for (const w of want) if (near.includes(w)) hit += idf(w); else if (row.words.includes(w)) hit += idf(w) * 0.6;
  let s = Math.min(1, hit / Math.max(total * 0.75, 0.9));
  if (claim.m.concept && em.concept) s = claim.m.concept === em.concept ? s * 0.75 + 0.25 : s * 0.35;
  return s;
}

/** The words that only name the attribute ("feet high", "died"): sharing them does not make it the same dam. */
const attribute = (/** @type {string} */ w) => CONCEPTS.some(([, rx]) => rx.test(w));

/**
 * Before a line is called doubtful, the source must speak of the same thing: two words beyond the attribute and the
 * unit are shared next to the number ("the dam", "the crest", "the contract"), so a drill hole's depth never corrects
 * the reservoir's.
 * @param {any} claim @param {any} x
 */
function sameThing(claim, x) {
  const near = claimWords(x.row.text, x.em);
  const shared = claim.words.filter((/** @type {string} */ w) => near.includes(w) && !attribute(w));
  return shared.length >= 2 || (["dead", "injured", "missing"].includes(claim.m.concept) && !partOf(x.row.text)) || (claim.m.concept === "failed" && shared.length >= 1);
}

const sayMeasure = (/** @type {any} */ m) => String(m.said).replace(/\s+/g, " ").trim();

/**
 * Check a narration.
 * @param {{ pack: any, text?: string, scenes?: { sc?: string, start?: number, narration?: string, text?: string }[] }} o
 * @returns {{ findings: FactFinding[], causes: any[], counts: Record<string, number>, checked: number, backed: number | null, eventDate: any }}
 */
export function factCheck(o) {
  const ix = indexPack(o.pack);
  /** @type {{ sentence: string, sc: string, at: number | null }[]} */
  const lines = [];
  if (o.scenes?.length) {
    // A recording's scene can end inside a sentence; the sentence is read whole and keeps the scene it starts in.
    let carry = "", from = /** @type {any} */ (null);
    for (const s of o.scenes) {
      const t = `${carry} ${s.narration ?? s.text ?? ""}`.trim();
      const parts = factSentences(t);
      const open = parts.length && !/[.!?]["'”’)]*$/.test(parts[parts.length - 1]) ? /** @type {string} */ (parts.pop()) : "";
      parts.forEach((p, i) => lines.push({ sentence: p, sc: String((i === 0 && from ? from : s).sc ?? ""), at: Number((i === 0 && from ? from : s).start ?? NaN) || null }));
      from = open ? (parts.length || !from ? s : from) : null;
      carry = open;
    }
    if (carry) lines.push({ sentence: carry, sc: String(from?.sc ?? ""), at: from?.start ?? null });
  } else for (const s of factSentences(String(o.text ?? ""))) lines.push({ sentence: s, sc: "", at: null });

  /** @type {FactFinding[]} */
  const findings = [];
  let year = /** @type {number | null} */ (null);
  lines.forEach((l, line) => {
    const prev = lines[line - 1]?.sentence ?? "";
    for (const m of measuresIn(l.sentence)) {
      if (m.year) year = m.year;
      if (m.dim === "duration" || m.dim === "degrees") continue;
      if (m.dim === "count" && (!m.noun || (m.value < 13 && !conceptOf(l.sentence, m)))) continue;
      const cm = { ...m, concept: conceptOf(l.sentence, m) };
      const own = claimWords(l.sentence, m);
      const words = own.length >= 4 ? own : [...new Set([...own, ...factWords(prev).filter((w) => !UNIT_WORD.has(w)).slice(0, 6)])];
      const claim = { m: cm, words };
      const equal = [], other = [];
      for (const row of ix.rows) for (const em of row.measures) {
        if (!comparable(cm, em)) continue;
        const score = kinship(claim, row, em, ix.idf) + (4 - (row.source?.tier ?? 3)) * 0.02;
        if (sameValue(cm, em)) equal.push({ row, em, score }); else other.push({ row, em, score });
      }
      equal.sort((a, b) => b.score - a.score);
      other.sort((a, b) => b.score - a.score);
      const best = equal[0];
      // A long report holds almost every small number somewhere, so a common value (a clock time, "a hundred feet") needs a
      // sentence that really tells the same thing; a rare one ("322 million", "234,259") needs less.
      const digits = String(Math.round(m.value)).replace(/0+$/, "").length;
      const isEvent = m.dim === "date" && !!m.day && !!ix.eventDate && m.month === ix.eventDate.month && m.day === ix.eventDate.day && (!m.year || m.year === ix.eventDate.year);
      const need = isEvent ? 0 : m.dim === "clock" ? CHECK.common : m.dim === "year" || (digits < 2 && !cm.concept) ? CHECK.common : digits >= 3 || (m.dim === "date" && m.day) ? CHECK.specific : CHECK.confirm;
      /** @type {FactFinding["verdict"]} */
      let verdict = "unsourced";
      let main = null;
      // The same attribute told more closely with another value: the matching number is a coincidence, not a proof.
      const closer = !isEvent && best ? other.find((x) => sameKind(cm, x.em) && x.score > best.score + 0.08) : null;
      // The very month and year, in a sentence about the same thing: a looser date in another sentence takes nothing from it.
      const dated = m.dim === "date" && !!m.year && !!best && best.score >= CHECK.specific;
      if (best && best.score >= need && (!closer || dated)) { verdict = "confirmed"; main = best; }
      else if (best && best.score >= CHECK.seen) { verdict = "unsure"; main = best; }
      const rival = other.find((x) => x.score >= CHECK.conflict && sameKind(cm, x.em) && sameThing(claim, x) && !(cm.dim === "count" && partOf(x.row.text)) && (!best || x.score > best.score + 0.12));
      if (verdict !== "confirmed" && rival && !(m.dim === "date" && best && best.score >= CHECK.seen)) {
        const backing = other.filter((x) => x.score >= CHECK.conflict - 0.1 && sameKind(cm, x.em) && sameValue(rival.em, x.em));
        const sites = new Set(backing.map((x) => x.row.source?.site)).size;
        verdict = rival.score >= CHECK.sure && (sites >= 2 || (rival.row.source?.tier === 1 && backing.length >= 2)) ? "wrong" : "doubtful";
        // A height is counted from the river bed, the canyon floor or the foundation: two figures are a question, not a mistake.
        if (cm.concept === "height" && verdict === "wrong") verdict = "doubtful";
        main = rival;
        // A toll one source gives and another does not is the sources' own disagreement, not the script's slip.
        if (best && best.score >= CHECK.seen && ["dead", "injured"].includes(cm.concept)) { verdict = "disputed"; main = best; other.sort((a, b) => Number(b === rival) - Number(a === rival)); }
      }
      else if (verdict === "confirmed" && ["dead", "injured", "height"].includes(cm.concept)) {
        // Two sites must give the other value, each in a sentence that names the subject: another disaster's toll in the
        // same report is not a disagreement.
        const rivals = other.filter((x) => x.score >= CHECK.seen && x.em.concept === cm.concept && sameKind(cm, x.em) && !partOf(x.row.text) && !partOf(l.sentence) && !/[.)\]"”]$/.test(x.row.text.slice(0, x.em.index)) && [...ix.topic].some((w) => x.row.words.includes(w)) && (cm.concept !== "height" || sameThing(claim, x)));
        const alt = rivals.find((x) => new Set(rivals.filter((y) => sameValue(x.em, y.em)).map((y) => y.row.source?.site)).size >= 2);
        // "Over 2,200" and "2,209" are one toll, rounded.
        const rounded = alt && Math.abs(alt.em.base - cm.base) / Math.max(1, cm.base) < 0.01 && /00$/.test(String(Math.round(Math.min(alt.em.base, cm.base) === alt.em.base ? alt.em.value : cm.value)));
        if (alt && !rounded && x3(cm, alt.em)) verdict = "disputed";
      }
      // The structure's own height, in a sentence too short to be matched by its words ("The dam was 162 metres high"): two
      // sites that give one other height, and none that gives this one, are worth his eyes.
      if (["unsourced", "unsure"].includes(verdict) && cm.concept === "height" && THING.test(l.sentence) && [...ix.topic].some((w) => own.includes(w) || factWords(l.sentence).includes(w)) && !equal.some((x) => x.em.concept === "height")) {
        const tall = ix.rows.flatMap((/** @type {any} */ row) => row.measures.filter((/** @type {any} */ em) => em.dim === "length" && THING.test(row.text)).map((/** @type {any} */ em) => ({ row, em, score: 0.5 })));
        const heights = tall.filter((/** @type {any} */ x) => x.em.concept === "height" && sameKind(cm, x.em) && !tall.some((/** @type {any} */ y) => sameValue(cm, y.em)));
        const agreed = heights.find((/** @type {any} */ x) => new Set(tall.filter((/** @type {any} */ y) => sameValue(x.em, y.em) || sameValue(y.em, x.em)).map((/** @type {any} */ y) => y.row.source?.site)).size >= 2);
        if (agreed) { verdict = "doubtful"; main = agreed; }
      }
      const show = (/** @type {any} */ x) => ({ found: sayMeasure(x.em), quote: x.row.text, url: x.row.source?.url ?? "" });
      findings.push({
        line: line + 1, at: l.at, sc: l.sc, sentence: l.sentence, said: sayMeasure(m), value: m.value, dim: m.dim, concept: cm.concept, verdict,
        found: main ? sayMeasure(main.em) : "", quote: main?.row.text ?? "", source: main?.row.source ? { url: main.row.source.url, title: main.row.source.title, site: main.row.source.site, tier: main.row.source.tier } : null,
        others: ["disputed", "wrong", "doubtful"].includes(verdict) ? other.filter((x) => x !== main && x.score >= CHECK.conflict && sameKind(cm, x.em)).slice(0, 2).map(show) : [],
        // Nothing states this value: the closest thing the sources do say, for the owner's own eyes (never a verdict).
        near: verdict === "unsourced" ? (() => { const x = other.find((y) => y.score >= 0.4 && (y.em.concept === cm.concept || !cm.concept)); return x ? show(x) : null; })() : null,
        score: Math.round((main?.score ?? 0) * 100) / 100,
      });
    }
  });
  const causes = checkCauses(lines, ix);
  const counts = { confirmed: 0, disputed: 0, wrong: 0, doubtful: 0, unsure: 0, unsourced: 0 };
  for (const f of findings) counts[f.verdict] += 1;
  return { findings, causes, counts, checked: findings.length, backed: findings.length ? Math.round(((counts.confirmed + counts.disputed) / findings.length) * 100) : null, eventDate: ix.eventDate };
}

/** A part of the whole ("six of them drowned", "two children among the dead") is not another toll. @param {string} t */
const partOf = (t) => /\b(?:of them|of the (?:dead|victims)|among|including|part of the|in (?:one|the) (?:town|family)|others?|per |each|another|additional|more)\b/i.test(t);
/** Two tolls of the same event are the same size. @param {any} a @param {any} b */
const x3 = (a, b) => b.value > a.value / 2.5 && b.value < a.value * 2.5;

/** Can the two measures state the same fact at all? @param {any} c @param {any} e */
function comparable(c, e) {
  const cal = (/** @type {string} */ d) => d === "date" || d === "year";
  if (cal(c.dim)) return cal(e.dim);
  if (c.dim !== e.dim) return false;
  if (c.dim !== "count") return true;
  return c.concept && e.concept ? c.concept === e.concept : !!c.noun && !!e.noun && stem(c.noun) === stem(e.noun);
}

/**
 * Close enough in kind that a different value means a different claim, not a different thing: the same attribute, and a
 * size a slip or a mishearing could explain. A 150-foot whirlpool does not contradict a 1,700-foot base.
 * @param {any} c @param {any} e
 */
function sameKind(c, e) {
  // "Over a hundred feet" is not contradicted by 140.
  if ((c.approx === "over" && e.base > c.base) || (e.approx === "over" && c.base > e.base && c.base < e.base * 1.5) || (c.approx === "under" && e.base < c.base) || (e.approx === "under" && c.base < e.base)) return false;
  const near = (/** @type {number} */ r) => e.base > 0 && c.base > 0 && e.base / c.base < r && c.base / e.base < r;
  if (["length", "money", "mass", "speed", "volume", "area", "power"].includes(c.dim)) return c.concept === e.concept && c.concept !== "distance" && near(c.dim === "money" ? 1.7 : 1.8);
  if (c.dim === "date" || c.dim === "year") {
    if (!["failed", "opened", "begun"].includes(c.concept) || c.concept !== e.concept || !e.year || !c.year || Math.abs(c.year - e.year) > 12) return false;
    // "1976" does not contradict "September 1976": the source must state something else, not something less.
    return c.year !== e.year || (!!c.month && !!e.month && c.month !== e.month) || (!!c.day && !!e.day && c.day !== e.day && c.month === e.month);
  }
  if (c.dim === "clock") return c.concept === "failed" && e.concept === "failed" && Math.abs(c.value - e.value) <= 150;
  if (c.dim === "count") return !!c.concept && c.concept === e.concept && x3(c, e);
  return !!c.concept && c.concept === e.concept && near(1.6);
}

const CAUSE_LINE = /\b(?:caused?|because|due to|the reason|led to|result(?:ed)? (?:in|from)|failed (?:because|when|by)|most probable cause|the flaw|triggered)\b/i;

/** The lines that say why it failed, each with the source sentence that says the same (or none). @param {{ sentence: string, sc: string, at: number | null }[]} lines @param {any} ix */
function checkCauses(lines, ix) {
  /** @type {any[]} */
  const out = [];
  lines.forEach((l, i) => {
    if (!CAUSE_LINE.test(l.sentence) || /\?$/.test(l.sentence)) return;
    const words = factWords(l.sentence);
    if (words.length < 4) return;
    const total = words.reduce((s, w) => s + ix.idf(w), 0) || 1;
    let best = null, top = 0;
    for (const row of ix.rows) {
      const s = words.reduce((x, w) => x + (row.words.includes(w) ? ix.idf(w) : 0), 0) / total;
      if (s > top) { top = s; best = row; }
    }
    const ok = top >= CHECK.cause;
    out.push({ line: i + 1, at: l.at, sc: l.sc, sentence: l.sentence, stage: causeStage(l.sentence), verdict: ok ? "supported" : "unsourced", quote: ok ? best?.text : "", url: ok ? best?.source?.url ?? "" : "", score: Math.round(top * 100) / 100 });
  });
  return out;
}
