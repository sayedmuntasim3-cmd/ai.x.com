/**
 * Hook picture floor (W6, with W13's photo-poor ladder): the first 30 seconds are never a wall of cards, even in a photo-poor film.
 *
 * A viewer decides in the first seconds. The opening pulls the strongest picture the bank has BEFORE any card:
 *   real archive photo > report figure > mechanism / 3D clip > tagged owner AI illustration (never for a line that claims a fact).
 * Cards are turned into pictures, plain text cards first and number cards last, until cards are at most `maxCardShare` of the
 * first 30 s. A card with nothing to replace it stays and is reported (`unfixed`); nothing is removed from the film otherwise. The title
 * card (shotType "title", or a chapter title) is never replaced: it counts toward the share but stays.
 *
 * Pure (browser + Node). Candidates are `{ url, sourcePageUrl?, licence?, title? }`, the same shape engine/src/photo-poor.mjs takes.
 */
export const HOOK_FLOOR = Object.freeze({ hookSeconds: 30, maxCardShare: 0.35, repeatSeconds: 60 });

const CARD_FIELDS = ["text", "kinetic", "graphic", "split", "highlight", "counter", "chart", "style", "designFill", "map"];
const r3 = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;

/** A shot the viewer reads rather than looks at. @param {any} v */
export function isCardShot(v) {
  if (!v || v.type === "black") return false;
  // In the hook a card is anything the viewer READS: kinetic type, a title, a stat, a date, a quote. Only a drawn picture (a map, a chart,
  // a diagram or document, a mechanism animation) is already visual. (Champlain: nine text cards in a row counted as "designed" and the floor never fired.)
  if (v.type === "card") return !(v.map || v.chart || ["map", "chart", "diagram", "document", "locator"].includes(String(v.shotType)) || /mechanism|3d/i.test(String(v.graphic?.template ?? "")));
  return !v.url && Boolean(v.text || v.kinetic || v.graphic || v.counter || v.chart);
}

/** A line that claims a person or a specific fact: no AI illustration may stand for it. @param {string} text @param {string[]} [people] */
export function claimsFactLine(text, people = []) {
  const t = String(text ?? "");
  if (/\d|["“”]/.test(t)) return true;
  if (/\b(killed|died|dead|death|victims?|injured|survivors?|fatal\w*|said|quote|named|called|blamed|negligen\w*|guilty|convicted)\b/i.test(t)) return true;
  if (/\b(mr|mrs|ms|dr|engineer|inspector|captain|president|mayor)\.?\s+[A-Z]/i.test(t)) return true;
  const lower = t.toLowerCase();
  return people.some((p) => p && lower.includes(String(p).toLowerCase()));
}

/** @param {any[]} video @param {number} hook */
export function hookCardShare(video, hook = HOOK_FLOOR.hookSeconds) {
  let total = 0, cards = 0;
  for (const v of video ?? []) {
    if (!v || v.type === "black" || !(Number(v.start) < hook)) continue;
    const span = Math.max(0, Math.min(hook, Number(v.end)) - Number(v.start));
    total += span;
    if (isCardShot(v)) cards += span;
  }
  return { cards: r3(cards), total: r3(total), share: total ? r3(cards / total) : 0 };
}

/**
 * @param {any[]} video the timeline's shots
 * @param {{ photos?: any[], figures?: any[], mechanism?: any[], ai?: any[], narrationAt?: (a: number, b: number) => string, hookSeconds?: number, maxCardShare?: number, people?: string[] }} [o]
 */
export function hookPictureFloor(video, o = {}) {
  const hook = o.hookSeconds ?? HOOK_FLOOR.hookSeconds;
  const limit = o.maxCardShare ?? HOOK_FLOOR.maxCardShare;
  const out = (video ?? []).map((v) => ({ ...v }));
  const before = hookCardShare(out, hook);
  /** @type {{ id: string, at: number, to: string, url: string }[]} */
  const changes = [];
  /** @type {{ id: string, at: number, reason: string }[]} */
  const unfixed = [];
  const usedHere = new Set(out.filter((v) => v.url && Number(v.start) < hook).map((v) => String(v.url)));
  const fresh = (/** @type {any} */ p, /** @type {number} */ at) => p?.url && !usedHere.has(String(p.url)) && !out.some((x) => x.url === p.url && Math.abs(Number(x.start) - at) < HOOK_FLOOR.repeatSeconds);
  // The film's own later pictures, real photo before report figure, never an illustration and never one already in the hook.
  const isFig = (/** @type {any} */ x) => /^figure\b|\(figure \d|\bfig\.? ?\d|\b(nist|nbs)\b|report/i.test(String(x?.sourceTitle ?? x?.title ?? "")) || x?.shotType === "document";
  const own = out.filter((x) => x.type === "clip" && x.url && !x.ai && Number(x.start) >= hook + HOOK_FLOOR.repeatSeconds)
    .map((x) => ({ url: x.url, sourcePageUrl: x.sourcePageUrl, licence: x.licence, title: x.sourceTitle ?? x.title ?? "", _fig: isFig(x) }));
  const ownPhotos = own.filter((x) => !x._fig), ownFigures = own.filter((x) => x._fig);
  // Plain text cards first (nothing is lost), number cards last; the longest first inside each group.
  // The film's title card is the open's own close (film-motion.mjs: the moment, a sound hit, then the title): it is never one of the
  // cards turned into a picture (Johnstown run 52797326835: the floor took it, and the first title came at 175 s).
  const order = out.map((v, i) => ({ v, i })).filter(({ v }) => isCardShot(v) && Number(v.start) < hook && v.shotType !== "title" && !v.chapterTitle)
    .sort((a, b) => (/\d/.test(String(a.v.text ?? "")) ? 1 : 0) - (/\d/.test(String(b.v.text ?? "")) ? 1 : 0) || (Number(b.v.end) - Number(b.v.start)) - (Number(a.v.end) - Number(a.v.start)));
  for (const { v } of order) {
    if (hookCardShare(out, hook).share <= limit) break;
    const said = o.narrationAt ? o.narrationAt(Number(v.start), Number(v.end)) : String(v.text ?? "");
    /** @type {[string, any[] | undefined, string][]} */
    const rungs = [
      ["photo", o.photos, "archival-photo"], ["figure", o.figures, "document"],
      ["recalled-photo", ownPhotos, "archival-photo"], ["recalled-figure", ownFigures, "document"], ["mechanism", o.mechanism, "diagram"],
      ...(claimsFactLine(said, o.people) ? [] : /** @type {[string, any[] | undefined, string][]} */ ([["ai", o.ai, "reconstruction"]])),
    ];
    let done = false;
    for (const [name, list, shotType] of rungs) {
      const cand = (list ?? []).find((p) => fresh(p, Number(v.start)));
      if (!cand) continue;
      for (const f of CARD_FIELDS) delete v[f];
      Object.assign(v, { type: "clip", url: cand.url, sourcePageUrl: cand.sourcePageUrl ?? null, licence: cand.licence ?? null, sourceTitle: cand.title ?? "", still: true, motion: "push", held: false, shotType, hookPicture: name,
        ...(name.endsWith("figure") ? { frame: "print", style: "paper" } : {}), ...(name === "ai" ? { ai: true, aiGenerated: true, chip: "Illustration" } : {}) });
      usedHere.add(String(cand.url));
      changes.push({ id: String(v.id ?? ""), at: Number(v.start), to: name, url: String(cand.url) });
      done = true;
      break;
    }
    if (!done) unfixed.push({ id: String(v.id ?? ""), at: Number(v.start), reason: "the bank has no unused photo, figure, mechanism clip or fact-free illustration for this card" });
  }
  return { video: out, changes, unfixed, before, after: hookCardShare(out, hook), ok: hookCardShare(out, hook).share <= limit };
}
