/**
 * One picture under two ids: the topic bank keeps a copy of a Commons photo ("d087d49d3289c873.jpg") whose record names
 * the same source as the Commons file ("2176_Teton_Dam_Flood_1976_(7006616533).jpg"). The picker kept them apart by id,
 * and the critic then blocked the pair (selftest=teton run 50668837745: 7 different-file pairs at 0 bits apart, all a
 * Commons file beside a bank copy). These keys name the picture itself: its source page, an archive's long number in it
 * (a Flickr, NARA or DPLA id), and its title without the size prefix and extension. Two candidates that share any key are
 * one picture. Pure: no network.
 */

const SIZE = /^(?:lossy-page\d+-)?\d{2,4}px-/i;

/** A crop of a file is named after it: "X (cropped)", "X (cropped 3 to 2).jpg", "X cropped". The same photograph. */
const uncropped = (/** @type {string} */ s) => s.replace(/[_ ]*\((?:cropped|crop)\b[^()]*\)|[_ ]+cropped(?=\.[a-z0-9]{2,4}$|$)/gi, "");

/**
 * A source page as an identity: no query, no fragment, except the page and figure of a printed report ("…/cir667#page=9&n=1").
 * Every picture of one report shares the address and differs only there: cut off, the 19 report pictures of the Buffalo
 * Creek bank were "one picture", so a film could show only one of them (film run 53099089402, 1 Jan 2027).
 * @param {unknown} url
 */
export function recordPage(url) {
  const raw = String(url ?? "").trim();
  const part = /#(page=\d+(?:&(?:n|figure)=[^&#]+)?)/i.exec(raw)?.[1] ?? "";
  return raw.replace(/[?#].*$/, "").replace(/\/+$/, "") + (part ? `#${part}` : "");
}

/** @param {unknown} s */
const plain = (s) => {
  let t = String(s ?? "");
  try { t = decodeURIComponent(t); } catch { /* keep as is */ }
  return t;
};

/**
 * The keys of one candidate (or a pick): "page:", "num:" and "title:" strings. Empty for a candidate with nothing to go on.
 * @param {{ sourcePageUrl?: string | null, mediaUrl?: string | null, url?: string | null, title?: string | null }} c
 * @returns {string[]}
 */
export function pictureKeys(c) {
  const keys = new Set();
  const page = uncropped(recordPage(plain(c?.sourcePageUrl)).toLowerCase());
  // A bank's own file address is not a source page: every bank file would share its folder's pattern.
  // One film's page holds many moments: a link that names its second ("#t=67") is that moment, not the whole film.
  const moment = /#t=(\d+)/.exec(String(c?.sourcePageUrl ?? ""))?.[1];
  if (/^https?:\/\//.test(page) && !/\/api\/banks\//.test(page)) keys.add(`page:${page.replace(/^https?:\/\/(?:www\.)?/, "")}${moment ? `@${moment}` : ""}`);
  const words = [plain(c?.title), plain(String(c?.mediaUrl ?? c?.url ?? "").replace(/[?#].*$/, "").split("/").pop()), page.split("/").pop()].join(" ");
  // A long archive number (Flickr 7006616533, a NARA id): eight digits or more, never a year or a size.
  for (const n of words.match(/(?<!\d)\d{8,}(?!\d)/g) ?? []) keys.add(`num:${n}`);
  const title = uncropped(plain(c?.title).trim()).replace(/^file:/i, "").replace(SIZE, "").replace(/\.[a-z0-9]{2,4}$/i, "").replace(/[_\s]+/g, " ").trim().toLowerCase();
  // The archive number stays in the title: "May 6 Open Water Oil Burn (4592119243)" and "(4592738608)" are two photographs of one
  // series, and they were counted as one picture (Deepwater 51662354523). The same number still matches by itself (num:).
  // A title of a few words ("thumbnail", "Teton Dam") names a subject, not one picture.
  if (title.split(/\s+/).filter((w) => w.length > 1).length >= 4 && title.length >= 20) keys.add(`title:${title}`);
  return [...keys];
}

/**
 * Whether two candidates are one picture by their records.
 * @param {any} a @param {any} b
 */
export function samePictureRecord(a, b) {
  if (!a || !b) return false;
  const ka = new Set(pictureKeys(a));
  return pictureKeys(b).some((k) => ka.has(k));
}
