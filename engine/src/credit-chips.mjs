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

/** A licence short enough for a corner: "CC BY 4.0", "CC BY-SA" is never here (refused for films). @param {unknown} licence */
function shortLicence(licence) {
  const t = String(licence ?? "");
  const m = /\bCC[- ]?BY(?:[- ](\d\.\d))?\b/i.exec(t);
  return m && !/\b(SA|NC|ND)\b/i.test(t) ? `CC BY${m[1] ? ` ${m[1]}` : ""}` : "";
}

/** A creator name that reads as a person or body, not a username, path or "Unknown". @param {unknown} name */
function cleanCreator(name) {
  const n = String(name ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  if (!n || n.length > 40 || /^(unknown|anonymous|n\/?a|none|author)$/i.test(n) || /[/\\@]|https?:|\.(jpe?g|png)$/i.test(n)) return "";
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
  const line = by && creator && creator.toLowerCase() !== body.toLowerCase() ? `Photo: ${creator} / ${body}, ${by}` : by ? `${body}, ${by}` : body;
  return line.length <= CHIP_MAX ? line : by ? `${body}, ${by}`.slice(0, CHIP_MAX) : body.slice(0, CHIP_MAX);
}

/**
 * A shot that takes another picture takes that picture's whole record. Five places swapped only the file, so on 21 Dec
 * 40 of 302 Teton shots still carried the OLD picture's title and credit: the credits file named a photograph nobody saw,
 * and every check that reads the record judged the wrong picture. The shot's own lower-third is left alone.
 * @param {any} v the shot, changed in place @param {any} p the new picture (a candidate, a spare or another shot)
 */
export function wearRecord(v, p) {
  const page = p?.sourcePageUrl ?? null, url = p?.mediaUrl ?? p?.url ?? null;
  const licence = p?.licence?.name ?? p?.licence?.licenseId ?? (typeof p?.licence === "string" ? p.licence : null);
  const before = String(v.credit ?? "");
  const credit = String(p?.credit ?? "") || creditText({ sourcePageUrl: page, url, creator: p?.creator, licence: p?.licence, illustration: p?.illustration, ai: p?.ai });
  v.sourcePageUrl = page;
  v.licence = licence;
  v.sourceTitle = String(p?.sourceTitle ?? p?.title ?? "").slice(0, 160);
  if (p?.elsewhere) v.elsewhere = p.elsewhere; else delete v.elsewhere;
  if (before && String(v.chip ?? "") === before) v.chip = credit;
  if (credit) v.credit = credit; else delete v.credit;
  return v;
}

/**
 * Put each borrowed picture's credit on screen once: on the first showing of it whose shot has no lower-third title and no
 * chip of its own: a later beat of the same shot ("SC0004-1.2", no lower-third) takes the chip when the first beat carried a
 * title (selftest=teton run 50648837399: 41 of 116 pictures were never credited that way). Returns a new video list.
 * @param {any[]} video timeline shots, each a clip may carry `credit` (creditText of its pick)
 * @returns {{ video: any[], credited: number, top: number, waiting: number }}
 */
export function placeCredits(video) {
  const done = new Set();
  let credited = 0;
  const out = (video ?? []).map((v) => ({ ...v }));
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
