/**
 * Source lines (31 Dec 2026, lane C): the voice says "researchers later found" or "today historians believe" and its words are
 * fixed. When a page the run itself opened (fact-pack.json) names who found it, or says the same thing in the present, the
 * film shows that as a small line on the picture: "SOURCE: J. DAVID ROGERS", "AS OF 2026". No name or no support: no line,
 * and the finding (script-agents.mjs research-peer-review, research-freshness) stays. A finding counts as resolved only when its
 * line is on the rendered timeline (resolvedOnScreen, read by the scorecard). Pure.
 */

/** @typedef {{ id: string, text: string, src: string }} Evidence */

/** Words that name the claim's speaker or time, never its subject. */
const GENERIC = new Set(("researchers researcher research engineers engineer investigators investigator scientists experts historians historian " +
  "studies study later found finds concluded conclude suggested said says believe believed report reports today still currently nowadays " +
  "that this with from into than then them they their there were have been would could should might what when where which about after before " +
  "over very much many some more most other also only even because least against the and was had its his her not for but has are who can may all one two " +
  "end sat old new that's").split(" "));
const stem = (/** @type {string} */ w) => w.slice(0, 6);
/** @param {string} t */
const stems = (t) => new Set((String(t).toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => !GENERIC.has(w)).map(stem));
const numbers = (/** @type {string} */ t) => (String(t).match(/\b\d[\d,]*\b/g) ?? []).map((n) => n.replace(/,/g, "")).filter((n) => !/^(?:1[6-9]|20)\d\d$/.test(n));

const PERSON = "(?:(?:[A-Z]\\. ?){1,3}(?:[A-Z][a-z]+ )?[A-Z][a-z]+|(?:Professor |Dr\\. )?[A-Z][a-z]+ [A-Z][a-z]+)";
const BODY = "(?:NIST|NTSB|USGS|National Institute of Standards and Technology|U\\.S\\. Geological Survey|(?:[A-Z][A-Za-z]+ )+(?:Commission|Board|Consultants|University|Institute|Department|Agency|Committee|Survey))";
const VERB = "(?:investigated|concluded|found|determined|reported|attributed|estimated|argued|pointed out|said)";
const BY_NAME = new RegExp(`(?:^|[,;:] |\\bthe )(${BODY}|${PERSON})(?:,[^,]{0,80},)?(?: also| later| then)? (?:had )?${VERB}\\b`);
const ACCORDING = new RegExp(`\\b[Aa]ccording to (?:the )?(${BODY}|${PERSON})`);
const PRONOUN = new RegExp(`^(?:He|She) (?:also |later |then )?(?:had )?${VERB}\\b`);
/** A capitalised pair that is a title of a thing, not a name. */
const NOT_A_NAME = /^(?:The|This|That|Its|His|Her|Their|In|On|At|After|Before|But|And|However|Although|Los Angeles|San|New York|St)\b|\b(?:Dam|Canyon|River|County|City|Towers)$/;

/** Who one evidence sentence names as the finder, else null; "He attributed ..." is the name of the sentence just before it. @param {Evidence} e @param {Map<string, Evidence>} byId */
export function namedIn(e, byId) {
  const direct = ACCORDING.exec(e.text)?.[1] ?? BY_NAME.exec(e.text)?.[1];
  if (direct && !NOT_A_NAME.test(direct)) return direct.replace(/^(?:Professor|Dr\.) /, "");
  if (!PRONOUN.test(e.text)) return null;
  const n = Number(String(e.id).slice(1));
  const before = byId.get(`E${n - 1}`);
  if (!before || before.src !== e.src) return null;
  const name = BY_NAME.exec(before.text)?.[1];
  return name && !NOT_A_NAME.test(name) ? name.replace(/^(?:Professor|Dr\.) /, "") : null;
}

/** How often each stem appears in the pack. @param {Evidence[]} evidence */
function frequencies(evidence) {
  /** @type {Map<string, number>} */
  const n = new Map();
  for (const e of evidence) for (const w of stems(e.text)) n.set(w, (n.get(w) ?? 0) + 1);
  return n;
}

/**
 * The evidence sentences that are about the claim: they hold the claim's rarest subject word and at least one more.
 * @param {string} claim @param {Evidence[]} evidence @param {Map<string, number>} freq
 */
function about(claim, evidence, freq) {
  const own = [...stems(claim)];
  if (own.length < 2) return [];
  const rarest = Math.min(...own.map((w) => freq.get(w) ?? 0));
  if (!rarest) return [];
  const keys = own.filter((w) => freq.get(w) === rarest);
  return evidence.filter((e) => { const w = stems(e.text); return keys.some((k) => w.has(k)) && own.filter((k) => w.has(k)).length >= 2; });
}

/** Who the run's pages name behind this claim, else null. @param {string} claim @param {any} pack fact-pack.json */
export function sourceFor(claim, pack) {
  const evidence = /** @type {Evidence[]} */ (pack?.evidence ?? []);
  const byId = new Map(evidence.map((e) => [e.id, e]));
  const official = new Map((pack?.sources ?? []).map((/** @type {any} */ s) => [s.id, Number(s.tier) || 9]));
  const hits = about(claim, evidence, frequencies(evidence)).map((e) => ({ e, name: namedIn(e, byId) })).filter((x) => x.name)
    .sort((a, b) => (official.get(a.e.src) ?? 9) - (official.get(b.e.src) ?? 9));
  return hits.length ? { name: /** @type {string} */ (hits[0].name), evidence: hits[0].e.id } : null;
}

/** A sentence that speaks of the present. */
const PRESENT = /\b(?:currently|today|still|now|nowadays|is (?:now )?estimated|estimated to be|remains?|as of)\b/i;
const DOUBT = /\b(?:not|no longer|disputed|wrong|incorrect|previously|originally|once thought|was thought)\b/i;

/** For a claim with no figure: pages sharing three of its words that are not the film's everyday ones ("dam"). @param {string} claim @param {Evidence[]} evidence */
function telling(claim, evidence) {
  const freq = frequencies(evidence);
  const own = [...stems(claim)].filter((w) => (freq.get(w) ?? 0) <= Math.max(3, evidence.length * 0.02));
  return about(claim, evidence, freq).filter((e) => own.filter((w) => stems(e.text).has(w)).length >= 3);
}

/** Whether a page of this run says the same thing in the present; the year the pages were opened, else null. @param {string} claim @param {any} pack */
export function asOfFor(claim, pack) {
  const evidence = /** @type {Evidence[]} */ (pack?.evidence ?? []);
  const year = new Date(pack?.builtAt ?? NaN).getUTCFullYear();
  if (!evidence.length || !Number.isFinite(year)) return null;
  const said = numbers(claim);
  const own = [...stems(claim)];
  const pool = said.length
    ? evidence.filter((e) => said.some((n) => numbers(e.text).includes(n)) && own.some((w) => stems(e.text).has(w) || /^(?:died|killed)$/.test(w) && /\b(?:deaths?|died|killed|toll)\b/i.test(e.text)))
    : telling(claim, evidence);
  const hit = pool.find((e) => PRESENT.test(e.text) && !DOUBT.test(e.text));
  return hit ? { year, evidence: hit.id } : null;
}

const flat = (/** @type {string} */ t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * The lines the film's two source findings can earn. `sentences` are the voice's, with their times.
 * @param {{ agents: any[], sentences: { text: string, start: number }[], pack: any }} o
 * @returns {{ sc: string, role: string, detail: string, at: number, text: string, evidence: string }[]}
 */
export function sourceLines(o) {
  /** @type {ReturnType<typeof sourceLines>} */
  const out = [];
  for (const a of o.agents ?? []) {
    if (a?.role !== "research-peer-review" && a?.role !== "research-freshness") continue;
    for (const f of a.findings ?? []) {
      const quoted = /^"(.*?)" (?:is true|cites)/s.exec(String(f.detail ?? ""))?.[1];
      if (!quoted) continue;
      const said = (o.sentences ?? []).find((s) => flat(s.text).startsWith(flat(quoted)));
      if (!said) continue;
      const hit = a.role === "research-peer-review" ? sourceFor(said.text, o.pack) : asOfFor(said.text, o.pack);
      if (!hit) continue;
      const text = "name" in hit ? `SOURCE: ${hit.name.toUpperCase()}` : `AS OF ${hit.year}`;
      out.push({ sc: String(f.scene ?? ""), role: a.role, detail: String(f.detail), at: said.start, text, evidence: hit.evidence });
    }
  }
  return out;
}

/** Put each line on the picture that runs while its sentence is said (the next free one). @param {any[]} video @param {ReturnType<typeof sourceLines>} lines */
export function placeSourceLines(video, lines) {
  const out = (video ?? []).map((v) => ({ ...v }));
  const placed = [];
  for (const l of lines ?? []) {
    const v = out.find((x) => x.type !== "black" && !x.dateStamp && !x.chapterTitle && !x.openingTitle && Number(x.end) > l.at + 0.5 && Number(x.start) < l.at + 6 && Number(x.end) - Number(x.start) >= 2);
    if (!v) continue;
    v.dateStamp = l.text;
    placed.push({ ...l, shot: String(v.id ?? "") });
  }
  return { video: out, placed };
}

/**
 * Whether a finding's line is on the film: its record names a shot of the timeline that still wears the line.
 * @param {{ scene?: string, detail?: string }} finding @param {string} role @param {any} timeline
 */
export function resolvedOnScreen(finding, role, timeline) {
  return (timeline?.sourceLines ?? []).some((/** @type {any} */ l) => l.role === role && l.detail === finding?.detail && l.sc === finding?.scene
    && (timeline.video ?? []).some((/** @type {any} */ v) => String(v.dateStamp ?? "") === l.text && Number(v.end) > l.at && Number(v.start) < l.at + 8));
}
