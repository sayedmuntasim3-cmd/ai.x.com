/**
 * What the event's own encyclopedia article knows, for any subject: its title, its Wikimedia Commons category, its year and the
 * pictures the article shows (editors chose them for this event, so they are the event's). This is how a subject nobody prepared
 * gets a real bank: the film names it, Wikipedia and Wikidata say which archive drawer is its own. No key, free.
 */
import { eventYearIn } from "./bank-phase.mjs";
import { http, net } from "./bank-sources.mjs";

const WIKI = "https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2";
const DATA = "https://www.wikidata.org/w/api.php?format=json&action=wbgetentities";
/** Words that say what kind of thing happened; they never tell one subject from another. */
const KIND = new Set("the of and in at on a disaster collapse collapses failure accident explosion fire flood spill crash incident bridge dam building tower tunnel project construction history".split(" "));
const squash = (/** @type {any} */ x) => String(x ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** The words that name this subject and no other ("vajont", "hyatt regency"). @param {string} title */
export const nameWords = (title) => squash(String(title).replace(/\([^)]*\)/g, " ")).split(" ").filter((w) => w.length > 2 && !KIND.has(w) && !/^\d+$/.test(w));

/**
 * Whether a search hit is the subject's own article: it carries every naming word of the subject, in its title or (a redirected
 * or renamed subject) its first lines, and at least one of them in the title. Pure.
 * @param {{ title: string, extract?: string }} page @param {string} subject
 */
export function sameSubject(page, subject) {
  const want = nameWords(subject);
  if (!want.length) return false;
  const title = ` ${squash(page?.title)} `;
  const all = `${title}${squash(page?.extract)} `;
  return want.some((w) => title.includes(` ${w} `)) && want.every((w) => all.includes(` ${w} `));
}

async function json(/** @type {string} */ url) {
  const res = await http(url, {}, { attempts: 4 });
  if (!res.ok) throw new Error(`${new URL(url).hostname}: ${res.status}`);
  return res.json();
}

/**
 * @param {string} subject the film's subject
 * @returns {Promise<{ article: string, extract: string, categories: string[], images: string[], year: string } | null>}
 */
export async function wikiFacts(subject) {
  const found = await json(`${WIKI}&generator=search&gsrsearch=${encodeURIComponent(subject)}&gsrlimit=5&prop=extracts|pageprops&exintro=1&explaintext=1&exlimit=5`);
  const pages = (found?.query?.pages ?? []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const page = pages.find((p) => !("disambiguation" in (p.pageprops ?? {})) && sameSubject(p, subject));
  if (!page) return null;
  const extract = String(page.extract ?? "");
  const out = { article: String(page.title), extract: extract.slice(0, 600), categories: /** @type {string[]} */ ([]), images: /** @type {string[]} */ ([]), names: /** @type {string[]} */ ([]), year: eventYearIn(extract) };
  const qid = page.pageprops?.wikibase_item;
  if (qid) {
    const claims = (await json(`${DATA}&ids=${qid}&props=claims`).catch(() => null))?.entities?.[qid]?.claims ?? {};
    for (const c of claims.P373 ?? []) { const v = c?.mainsnak?.datavalue?.value; if (v) out.categories.push(`Category:${v}`); }
  }
  await net.sleep(500);
  // The names that lead to the same article ("Vaiont Dam" for "Vajont Dam"): old records use them.
  const redirects = await json(`${WIKI}&titles=${encodeURIComponent(page.title)}&prop=redirects&rdnamespace=0&rdlimit=50&rdprop=title`).catch(() => null);
  out.names = (redirects?.query?.pages?.[0]?.redirects ?? []).map((r) => String(r.title).replace(/\s*\([^)]*\)/g, "").toLowerCase())
    .filter((n) => n.length >= 8 && n.includes(" ") && nameWords(page.title).some((w) => squash(n).includes(w.slice(0, 4)))).slice(0, 12);
  let cont = "";
  for (let i = 0; i < 3; i += 1) {
    const data = await json(`${WIKI}&titles=${encodeURIComponent(page.title)}&generator=images&gimlimit=100&prop=info${cont}`).catch(() => null);
    for (const p of data?.query?.pages ?? []) if (/\.(jpe?g|png)$/i.test(p.title)) out.images.push(String(p.title));
    if (!data?.continue) break;
    cont = `&gimcontinue=${encodeURIComponent(data.continue.gimcontinue)}`;
  }
  return out;
}

/**
 * The seed with what the article adds. A curated seed keeps everything it has; a bare subject gets its category, its article's
 * name as an alias and a `mustSay` wall of its own names, so nothing foreign gets in. Pure.
 * @param {any} topic @param {NonNullable<Awaited<ReturnType<typeof wikiFacts>>>} facts
 */
export function withWiki(topic, facts) {
  const bare = facts.article.replace(/\s*\([^)]*\)/g, "").toLowerCase();
  // "Vajont Dam disaster" is filed as "Vajont Dam": the structure's name without the word for what happened.
  const names = [bare, ...(facts.names ?? [])].flatMap((n) => [n, n.replace(/\s+(?:disaster|collapse|failure|accident|tragedy|crisis)$/, "")]).filter((n) => n.length >= 8);
  // A seed made from a script (`auto`) takes the article's other names too, never the bare name that other places share ("buffalo creek").
  const own = topic.subject ? names : topic.auto ? names.filter((n) => n !== topic.sharedName?.name) : [bare];
  // The year a script's numbers gave is checked against the article: "1966" was the inspection, 1972 the flood.
  const year = topic.auto && topic.year && facts.year && !String(facts.extract ?? "").includes(topic.year) ? facts.year : topic.year || facts.year;
  const categories = [...new Set([...(topic.commonsCategories ?? []), ...facts.categories])];
  return {
    ...topic,
    year,
    aliases: [...new Set([...(topic.aliases ?? []), ...own])],
    commonsCategories: categories,
    commonsQueries: [...new Set([...(topic.commonsQueries ?? []), facts.article])],
    ...(topic.mustSay?.length ? { mustSay: [...new Set([...topic.mustSay, ...own, ...facts.categories.map((c) => c.slice(9).toLowerCase())])] } : {}),
  };
}
