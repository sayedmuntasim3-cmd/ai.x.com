/**
 * Packaging, second pass (W7): the five titles the owner chooses from, scored against the niche market ledger's
 * winning patterns; the title/thumbnail pair check; the end-screen and next-video suggestion.
 * Pure (browser + Node). The market ledger is engine/data/niche-market.json (engine/src/niche-market.mjs).
 *
 * A title here is at most 60 characters (YouTube cuts longer ones in search and on phones), has a stake or a
 * curiosity gap, and passes squad 10's rules (no accusation without a finding, no clickbait, no promise of views).
 * The ledger only changes the ORDER of titles that already pass; it never lets a rule through.
 * Squad 10's rule check (upload-kit.mjs `titleCheck`) is handed in as `ctx.check`: upload-kit imports this module, so
 * this module must not import it back (the engine has a no-cycle test).
 */
import { TITLE_MARKET, titleMarket } from "./packaging.mjs";
import { titleFormulas } from "./reference-prior.mjs";

export const PACK = Object.freeze({ titleMaxChars: 60, shortlist: 5, endScreenSeconds: 20 });

/** @param {string} t */
const keyWords = (t) => String(t ?? "").replace(/[“”"]/g, "").toLowerCase().split(/\s+/).filter(Boolean).map((w) => w.replace(/[^a-z0-9]/g, "")).filter((w) => w.length > 2 || /\d/.test(w));
const STOP = new Set(["the", "and", "for", "that", "this", "with", "from", "what", "why", "how", "was", "were", "who"]);

/**
 * One title against the ledger: which winning formulas it uses (lift from the niche winners), plus the stake and gap
 * that squad 10 asks for. Score 0-100 (ranks only; never a view promise).
 * @param {string} title
 * @param {{ patterns?: { titleFormulas?: { name: string, lift: number }[], titleChars?: { winnersMedian?: number } } } | null} market
 * @param {{ stake?: string, opening?: string, check?: (title: string, ctx: any) => { problems: string[] }, lifts?: Map<string, number> }} [ctx]
 */
export function scoreTitleAgainstLedger(title, market, ctx = {}) {
  const text = String(title ?? "").replace(/\s+/g, " ").trim();
  const chars = [...text].length;
  const formulas = titleFormulas(text);
  const lifts = new Map((market?.patterns?.titleFormulas ?? []).map((f) => [f.name, f.lift]));
  /** @type {string[]} */
  const reasons = [];
  let score = 50;
  for (const f of formulas) {
    const lift = lifts.get(f);
    if (typeof lift === "number") { score += Math.round((lift - 1) * 40); reasons.push(`${f}: niche winners use it ${lift}x as often as other films`); }
  }
  if (/\d/.test(text)) { score += 8; reasons.push("a concrete number"); }
  if (/[?]/.test(text) || /\b(why|how|what really)\b/i.test(text)) { score += 8; reasons.push("a curiosity gap"); }
  // A title made from this film's own story (story-packaging.mjs) carries the measured lift of its shape.
  const own = ctx.lifts?.get(text.toLowerCase());
  if (own && chars <= PACK.titleMaxChars) return { title: text, chars, formulas, score: 100, raw: 100 + Math.round(own * 100), reasons: ["the narration says its fact, and the best channels of the niche use its shape", ...reasons], problems: [], ok: true };
  const m = titleMarket(text);
  if (m) { score += Math.round(m * 20); reasons.push(`${m > 0 ? "worded like" : "worded unlike"} the films that beat their own channel (${TITLE_MARKET.filter((x) => x.test.test(text)).map((x) => x.name).join(", ")})`); }
  const median = market?.patterns?.titleChars?.winnersMedian;
  if (chars <= PACK.titleMaxChars && chars >= 25) { score += 6; reasons.push(`${chars} characters, fits the ${PACK.titleMaxChars} cut`); }
  const check = ctx.check ? ctx.check(text, { stake: ctx.stake ?? "stake", opening: ctx.opening }) : { problems: [] };
  const problems = [...check.problems.filter((/** @type {string} */ p) => !/\d+ characters; over/.test(p))];
  if (chars > PACK.titleMaxChars) problems.push(`${chars} characters; YouTube cuts titles over ${PACK.titleMaxChars}`);
  if (median && chars > median + 20) problems.push(`far longer than the niche winners' median (${median})`);
  score -= problems.length * 20;
  return { title: text, chars, formulas, score: Math.max(0, Math.min(100, score)), raw: score, reasons, problems, ok: problems.length === 0 };
}

/**
 * The five titles: every candidate scored, failures named, the best five that pass (ledger order).
 * @param {string[]} candidates @param {any} market @param {{ stake?: string, opening?: string, check?: (title: string, ctx: any) => { problems: string[] }, lifts?: Map<string, number> }} [ctx]
 */
export function titleShortlist(candidates, market, ctx = {}) {
  const seen = new Set();
  const scored = [];
  for (const c of candidates ?? []) {
    const key = String(c ?? "").toLowerCase().replace(/\s+/g, " ").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    scored.push(scoreTitleAgainstLedger(c, market, ctx));
  }
  scored.sort((a, b) => b.raw - a.raw || a.title.localeCompare(b.title));
  const passing = scored.filter((s) => s.ok);
  return { titles: passing.slice(0, PACK.shortlist), refused: scored.filter((s) => !s.ok).map((s) => ({ title: s.title, problems: s.problems })), short: passing.length < PACK.shortlist };
}

/**
 * The thumbnail's words must not repeat the title's: the title carries the claim, the picture the object.
 * Checked for the chosen title against every thumbnail (YouTube shows one title in Test & Compare) and for each
 * thumbnail with the title paired to it.
 * @param {string} title @param {{ id: string, words: string }[]} thumbnails @param {{ thumbnail: string, words: string, title: string }[]} [pairs]
 */
export function pairCheck(title, thumbnails, pairs = []) {
  /** @param {string} t @param {string} words */
  const overlap = (t, words) => { const a = new Set(keyWords(t).filter((w) => !STOP.has(w))); return [...new Set(keyWords(words).filter((w) => !STOP.has(w) && a.has(w)))]; };
  const rows = thumbnails.map((t) => {
    const shared = overlap(title, t.words);
    const own = pairs.find((p) => p.thumbnail === t.id);
    const ownShared = own ? overlap(own.title, t.words) : [];
    return { thumbnail: t.id, words: t.words, title, shared, pairedTitle: own?.title ?? null, pairedShared: ownShared, ok: shared.length === 0 };
  });
  return { rows, ok: rows.every((r) => r.ok), repeats: rows.filter((r) => !r.ok).map((r) => `${r.thumbnail} "${r.words}" repeats ${r.shared.join(", ")} from the title`) };
}

/** Words half the ledger's titles carry: sharing one says nothing about two films being close. */
const COMMON_NEXT = new Set("failure collapse disaster crisis building built engineering engineers system years work structure water people first what that".split(" "));
/**
 * The end screen and the next video. YouTube end screens run in the last 5-20 s; the film keeps that area clear
 * (holding.mjs). The suggestion is the best measured topic of the market ledger that is not this film's own.
 * @param {{ durationSeconds: number, topic?: string, narration?: string, market?: { topics?: any[] } | null }} o
 */
export function endScreen(o) {
  const total = Math.max(0, Number(o.durationSeconds) || 0);
  const at = Math.max(0, total - PACK.endScreenSeconds);
  const mine = new Set(keyWords(o.topic ?? "").filter((w) => !STOP.has(w) && w.length > 3));
  const own = (/** @type {any} */ t) => { const w = keyWords(t.title).filter((x) => x.length > 3); return w.length > 0 && w.filter((x) => mine.has(x)).length >= Math.min(2, w.length); };
  const pool = (o.market?.topics ?? []).filter((t) => !own(t));
  // The next film is the one closest to what this film talks about (a river film leads to a spillway or levee film,
  // not to a reactor); the ledger's own order decides only when none is close.
  const said = keyWords(o.narration ?? "");
  const close = (/** @type {any} */ t) => [...new Set(keyWords(`${t.title} ${t.angle ?? ""}`).filter((w) => w.length > 3 && !/^\d+$/.test(w) && !STOP.has(w) && !COMMON_NEXT.has(w)))].reduce((n, w) => n + Math.min(5, said.filter((x) => x === w).length), 0);
  const scored = pool.map((t) => ({ t, n: close(t) })).filter((x) => x.n >= 3).sort((a, b) => b.n - a.n);
  const next = scored[0]?.t ?? pool.find((t) => t.measured) ?? pool[0] ?? null;
  const m = Math.floor(at / 60), s = Math.floor(at % 60);
  return {
    startsAt: at,
    stamp: `${m}:${String(s).padStart(2, "0")}`,
    elements: ["one video element (the next film or the best earlier one)", "subscribe button"],
    next: next ? { title: next.title, reason: next.reason, id: next.id } : null,
    descriptionLine: next ? `Next: ${next.title}` : "",
    note: next ? "Not made yet: the next-video element points at an earlier film until this one is published." : "No next topic in the market ledger.",
  };
}
