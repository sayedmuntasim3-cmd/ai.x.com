/**
 * Proof on screen (winning edge 1, research/WINNING-EDGES.md, 20 Dec 2026): a borrowed picture says whose it is, on screen,
 * the first time it appears: "NASA", "U.S. Bureau of Reclamation", "Photo: Jane Doe / Wikimedia Commons, CC BY 4.0".
 * Top channels rarely do this; it is what a viewer who doubts a claim looks for, and CC BY asks for it anyway. Stock
 * (Pixabay, Pexels), the owner's own pictures and our drawings carry no chip: they are not evidence of anything.
 *
 * The chip is the renderer's existing source chip (render/render-film.mjs draws `chip` small, bottom-left), so nothing new is
 * drawn. A shot that already carries a lower-third title keeps it; its picture is credited on its next showing. Pure.
 */

/** Hosts whose pictures are stock or ours: never credited on screen. */
const NO_CHIP = /(^|\.)(pixabay\.com|pexels\.com|workers\.dev|unsplash\.com)$/i;

/** The bodies a documentary names, by the host of the picture's own page. @type {[RegExp, string][]} */
const BODIES = [
  [/(^|\.)nasa\.gov$/i, "NASA"],
  [/(^|\.)usbr\.gov$/i, "U.S. Bureau of Reclamation"],
  [/(^|\.)archives\.gov$/i, "U.S. National Archives"],
  [/(^|\.)loc\.gov$/i, "Library of Congress"],
  [/(^|\.)usgs\.gov$/i, "USGS"],
  [/(^|\.)noaa\.gov$/i, "NOAA"],
  [/(^|\.)fema\.gov$/i, "FEMA"],
  [/(^|\.)usace\.army\.mil$/i, "U.S. Army Corps of Engineers"],
  [/(^|\.)dvidshub\.net$/i, "DVIDS"],
  [/(^|\.)si\.edu$/i, "Smithsonian"],
  [/(^|\.)archive\.org$/i, "Internet Archive"],
  [/(^|\.)wikimedia\.org$|(^|\.)wikipedia\.org$/i, "Wikimedia Commons"],
  [/(^|\.)flickr\.com$/i, "Flickr"],
  [/(^|\.)europeana\.eu$/i, "Europeana"],
  [/(^|\.)digitalnz\.org$/i, "DigitalNZ"],
  [/(^|\.)metmuseum\.org$/i, "The Met"],
  [/(^|\.)artic\.edu$/i, "Art Institute of Chicago"],
  [/(^|\.)nypl\.org$/i, "New York Public Library"],
  [/(^|\.)digitalcommonwealth\.org$/i, "Digital Commonwealth"],
  [/(^|\.)wellcomecollection\.org$/i, "Wellcome Collection"],
];

/** The longest chip, in characters: it sits small in a corner and must be read in a second. */
export const CHIP_MAX = 60;

/** @param {unknown} url */
function hostOf(url) { try { return new URL(String(url ?? "")).hostname.toLowerCase(); } catch { return ""; } }

/** A licence short enough for a corner: "CC BY 4.0", "CC BY-SA 4.0". @param {unknown} licence */
function shortLicence(licence) {
  const t = String(licence ?? "");
  if (/\b(NC|ND)\b/i.test(t)) return "";
  const sa = /\bCC[- ]?BY[- ]SA(?:[- ](\d\.\d))?\b/i.exec(t);
  if (sa) return `CC BY-SA${sa[1] ? ` ${sa[1]}` : ""}`;
  const m = /\bCC[- ]?BY(?:[- ](\d\.\d))?\b/i.exec(t) ?? /^(?:attribution licence)()/i.exec(t);
  return m && !/\bSA\b/i.test(t) ? `CC BY${m[1] ? ` ${m[1]}` : ""}` : "";
}

/** A creator name that reads as a person or body, not a username, path or "Unknown". @param {unknown} name */
function cleanCreator(name) {
  const n = String(name ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  if (!n || n.length > 50 || /^(unknown|anonymous|n\/?a|none|author)$/i.test(n) || /[/\\@]|https?:|\.(jpe?g|png)$/i.test(n)) return "";
  return n;
}

/**
 * The on-screen credit of one picture, or "" when it carries none (stock, ours, no page).
 * @param {{ sourcePageUrl?: string | null, mediaUrl?: string | null, url?: string | null, creator?: string | null, licence?: any, illustration?: boolean, ai?: boolean }} pick
 */
export function creditText(pick) {
  if (!pick || pick.illustration || pick.ai) return "";
  const page = String(pick.sourcePageUrl ?? "");
  const host = hostOf(page) || hostOf(pick.mediaUrl ?? pick.url);
  if (!host || NO_CHIP.test(host) || /owner-ai-/.test(`${pick.url ?? ""} ${page}`)) return "";
  const body = BODIES.find(([re]) => re.test(host))?.[1] ?? host.replace(/^www\./, "");
  const licenceText = typeof pick.licence === "string" ? pick.licence : `${pick.licence?.licenseId ?? ""} ${pick.licence?.name ?? ""}`;
  const by = shortLicence(licenceText);
  const creator = cleanCreator(pick.creator ?? pick.licence?.creator);
  // CC BY asks for the AUTHOR: when the line is too long the archive's name goes, never the photographer's.
  const named = by && creator && creator.toLowerCase() !== body.toLowerCase() ? [`Photo: ${creator} / ${body}, ${by}`, `Photo: ${creator}, ${by}`, `${creator}, ${by}`] : [];
  const line = named.find((l) => l.length <= CHIP_MAX) ?? (by ? `${body}, ${by}` : body);
  return line.length <= CHIP_MAX ? line : by ? `${body}, ${by}`.slice(0, CHIP_MAX) : body.slice(0, CHIP_MAX);
}

/** The licence in words, the numbered name ("CC BY 2.0") before our own reason for allowing it. @param {any} licence a licence record or its text @returns {string | null} */
export function licenceText(licence) {
  if (typeof licence === "string") return licence;
  return (/^CC BY \d/i.test(String(licence?.label ?? "")) ? String(licence.label) : null) ?? licence?.name ?? licence?.licenseId ?? null;
}

/** The author on record for the credits file, whole ("" when the archive names none). @param {any} p a pick, a bank picture or a spare */
export function authorName(p) {
  const n = String(p?.creator ?? p?.licence?.creator ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return !n || /^(unknown( author)?|anonymous|n\/?a|none|author)$/i.test(n) ? "" : n.slice(0, 120);
}

/** One picture's rights as one record: its file, page, title, author and licence always travel together. @param {any} p @returns {{ url: string, sourcePageUrl: string, title: string, creator: string, licence: string | null } | null} */
export function creditRecord(p) {
  const url = String(p?.mediaUrl ?? p?.url ?? ""), page = String(p?.sourcePageUrl ?? "");
  if (!url || !page) return null;
  return { url, sourcePageUrl: page, title: String(p?.sourceTitle ?? p?.title ?? "").slice(0, 160), creator: authorName(p), licence: licenceText(p?.licence) };
}

/**
 * Source names on screen are OFF by default (owner, 25 Dec 2026: "why do Wikimedia and brand names sit on the pictures?
 * clear them away"). The Deepwater film of that day (run 51698831831) wrote its source on 155 shots, Johnstown
 * (51658502740) on 148. Every credit still goes where a viewer who doubts looks: the description, credits.txt and
 * sources-by-time.tsv of the upload kit (render/kit-finish.mjs), which read `credit`, not the chip.
 * ZUPONA_SCREEN_CREDITS=on brings the corner credits back.
 */
// The studio page reads this file in a browser too, where there is no `process`.
export const screenCredits = () => /** @type {any} */ (globalThis).process?.env?.ZUPONA_SCREEN_CREDITS === "on";

/** Labels a viewer must see whatever the setting: honesty, not a source name. */
const DISCLOSURE_LABEL = /^(?:colouri[sz]ed|illustration|ai[- ]generated|ai illustration|illustrative|paraphrased(?: throughout)?|reconstruction|dramati[sz]ation|representative(?: footage| image)?|archive footage|file footage|stock footage)\.?$/i;

/**
 * The words the corner chip really draws. With screen credits off only the disclosure labels stay ("COLOURISED",
 * "Illustration", "Reconstruction"); a source name, archive, licence or photographer is never drawn. Pure.
 * @param {any} v a shot @param {{ screen?: boolean }} [o] @returns {string}
 */
export function screenChip(v, o = {}) {
  const chip = String(v?.chip ?? "").trim();
  if (o.screen ?? screenCredits()) return chip;
  return chip.split(" · ").map((x) => x.trim()).filter((x) => DISCLOSURE_LABEL.test(x)).join(" · ");
}

/** The top-left credit the renderer draws: none while screen credits are off. @param {any} v @param {{ screen?: boolean }} [o] */
export const screenCreditTop = (v, o = {}) => ((o.screen ?? screenCredits()) ? String(v?.creditTop ?? "") : "");

/** The author of the picture a shot shows NOW: a name written for another file is not this picture's author. @param {any} v */
export function shotAuthor(v) { return v?.author && String(v.author.of) === String(v.url) ? String(v.author.name) : ""; }

/**
 * A shot that takes another picture takes that picture's whole record. Five places swapped only the file, so on 21 Dec
 * 40 of 302 Teton shots still carried the OLD picture's title and credit: the credits file named a photograph nobody saw,
 * and every check that reads the record judged the wrong picture. The shot's own lower-third is left alone.
 * @param {any} v the shot, changed in place @param {any} p the new picture (a candidate, a spare or another shot)
 */
export function wearRecord(v, p) {
  const page = p?.sourcePageUrl ?? null, url = p?.mediaUrl ?? p?.url ?? null;
  const licence = licenceText(p?.licence);
  const before = String(v.credit ?? "");
  const credit = String(p?.credit ?? "") || creditText({ sourcePageUrl: page, url, creator: p?.creator, licence: p?.licence, illustration: p?.illustration, ai: p?.ai });
  v.sourcePageUrl = page;
  v.licence = licence;
  v.sourceTitle = String(p?.sourceTitle ?? p?.title ?? "").slice(0, 160);
  if (p?.elsewhere) v.elsewhere = p.elsewhere; else delete v.elsewhere;
  if (before && String(v.chip ?? "") === before) v.chip = credit;
  if (v.creditTop) { if (credit) v.creditTop = credit; else delete v.creditTop; }
  const name = authorName(p);
  if (name && url) v.author = { name, of: url }; else delete v.author;
  if (credit) v.credit = credit; else delete v.credit;
  return v;
}

/**
 * Put each borrowed picture's credit on screen once: on the first showing of it whose shot has no lower-third title and no
 * chip of its own: a later beat of the same shot ("SC0004-1.2", no lower-third) takes the chip when the first beat carried a
 * title (selftest=teton run 50648837399: 41 of 116 pictures were never credited that way). Returns a new video list.
 * @param {any[]} video timeline shots, each a clip may carry `credit` (creditText of its pick)
 * @param {{ screen?: boolean }} [o] screen: put credits on screen (default: ZUPONA_SCREEN_CREDITS=on)
 * @returns {{ video: any[], credited: number, top: number, waiting: number }}
 */
export function placeCredits(video, o = {}) {
  const done = new Set();
  let credited = 0;
  const out = (video ?? []).map((v) => ({ ...v }));
  // Screen credits off: no shot gets a source chip; each keeps its `credit` for the upload kit's credits.
  if (!(o.screen ?? screenCredits())) return { video: out, credited: 0, top: 0, waiting: 0 };
  for (const v of out) {
    const credit = String(v?.credit ?? "");
    if (v?.type !== "clip" || !credit) continue;
    const key = String(v.sourcePageUrl || v.url || "").replace(/[?#].*$/, "");
    if (!key || done.has(key)) continue;
    if (String(v.title ?? "").trim() || String(v.chip ?? "").trim()) continue; // a lower-third owns that corner; credit on the next showing
    v.chip = credit;
    done.add(key);
    credited += 1;
  }
  // Every showing carried a lower-third title (selftest=teton run 50668438381: 82 of 164 pictures): the credit goes top
  // left on the first showing instead (`creditTop`), unless a chapter opener holds that corner.
  let top = 0;
  for (const v of out) {
    const credit = String(v?.credit ?? "");
    if (v?.type !== "clip" || !credit || v.chapterTitle) continue;
    const key = String(v.sourcePageUrl || v.url || "").replace(/[?#].*$/, "");
    if (!key || done.has(key)) continue;
    v.creditTop = credit;
    done.add(key);
    top += 1;
  }
  const wanted = new Set(out.filter((v) => v?.type === "clip" && v.credit).map((v) => String(v.sourcePageUrl || v.url || "").replace(/[?#].*$/, "")));
  return { video: out, credited: credited + top, top, waiting: [...wanted].filter((k) => !done.has(k)).length };
}

/**
 * The last word on credits. About fifteen steps can change a shot's picture (spares, holds, repairs, the topic bank, the
 * cold open), and some changed the file only: on 23 Dec the Teton film (run 51247132161) showed Idaho flood photographs
 * under "rijksmuseum.nl" and named almost no CC BY photographer. So no step is trusted: each shot's page, title, author
 * and credit are read again from the record of the file it really shows.
 * `place` true (the one plan): every chip is placed again. False (a repaired plan, where only re-picked shots are drawn
 * again): only a shot whose credit was wrong changes.
 * @param {any[]} video @param {{ records?: any[], place?: boolean }} [o] records: creditRecord of every picture the film could use
 * @returns {{ video: any[], corrected: string[], unnamed: string[] }} unnamed: pages of CC BY pictures whose author no record names
 */
export function settleCredits(video, o = {}) {
  /** @type {Map<string, any>} */
  const byUrl = new Map();
  for (const r of o.records ?? []) if (r?.url && (!byUrl.has(r.url) || (r.creator && !byUrl.get(r.url).creator))) byUrl.set(r.url, r);
  for (const v of video ?? []) for (const s of v?.spares ?? []) { const r = creditRecord(s); if (r && !byUrl.has(r.url)) byUrl.set(r.url, r); }
  // The same archive page under another file address (Commons itself, or the bank's copy) is the same photograph.
  /** @type {Map<string, string>} */
  const authorOf = new Map();
  for (const r of byUrl.values()) if (r.creator) authorOf.set(String(r.sourcePageUrl), r.creator);
  /** @type {string[]} */
  const corrected = [];
  const unnamed = new Set();
  const out = (video ?? []).map((v) => {
    if (v?.type !== "clip" || !v.url) {
      if (!v?.credit && !v?.creditTop && !v?.author) return v;
      const { credit, creditTop, author, ...rest } = v;
      return credit && rest.chip === credit ? { ...rest, chip: "" } : rest;
    }
    const n = { ...v };
    const r = byUrl.get(String(v.url));
    if (r) { n.sourcePageUrl = r.sourcePageUrl; n.sourceTitle = r.title || n.sourceTitle; n.licence = r.licence ?? n.licence; }
    const name = r?.creator || shotAuthor(v) || authorOf.get(String(n.sourcePageUrl ?? "")) || "";
    if (name) n.author = { name, of: v.url }; else delete n.author;
    const credit = creditText({ sourcePageUrl: n.sourcePageUrl, url: v.url, creator: name, licence: n.licence, illustration: v.illustration, ai: v.ai });
    if (shortLicence(n.licence) && !name) unnamed.add(String(n.sourcePageUrl ?? v.url));
    const was = String(v.credit ?? "");
    if (was !== credit || String(v.sourcePageUrl ?? "") !== String(n.sourcePageUrl ?? "")) corrected.push(String(v.id));
    if (credit) n.credit = credit; else delete n.credit;
    // The colouriser adds its own word to the corner ("NASA · COLOURISED"): only the credit in front of it changes.
    const chip = String(n.chip ?? "");
    if (was && (chip === was || chip.startsWith(`${was} · `))) n.chip = [o.place ? "" : credit, chip.slice(was.length + 3)].filter(Boolean).join(" · ");
    if (n.creditTop) { if (o.place || !credit) delete n.creditTop; else n.creditTop = credit; }
    return n;
  });
  if (o.place) return { video: placeCredits(out).video, corrected, unnamed: [...unnamed] };
  // A repair brought in a CC BY picture: its own shot says whose it is (decided on the shot alone, so a part and the join agree).
  const fixed = new Set(corrected);
  if (screenCredits()) for (const v of out) if (v?.credit && fixed.has(String(v.id)) && shortLicence(v.licence) && !v.chapterTitle && !String(v.chip ?? "").startsWith(v.credit)) v.creditTop = v.credit;
  return { video: out, corrected, unnamed: [...unnamed] };
}

/** Shots whose words on screen credit another picture than the one shown, or a CC BY picture with no author named. @param {any[]} video */
export function creditFaults(video) {
  /** @type {{ id: string, page: string, why: "wrong-credit" | "no-author" }[]} */
  const out = [];
  for (const v of video ?? []) {
    if (v?.type !== "clip" || !v.url) continue;
    const page = String(v.sourcePageUrl ?? "");
    const right = creditText({ sourcePageUrl: page, url: v.url, creator: shotAuthor(v), licence: v.licence, illustration: v.illustration, ai: v.ai });
    if ((v.credit || v.creditTop) && ((v.credit ?? "") !== right || (v.creditTop && v.creditTop !== right))) out.push({ id: String(v.id), page, why: "wrong-credit" });
    else if (page && shortLicence(v.licence) && !shotAuthor(v)) out.push({ id: String(v.id), page, why: "no-author" });
  }
  return out;
}
