/**
 * The third and later showing of one picture gives way to a library picture chosen for that line. It runs after every other pass, the
 * fresh-pictures pass of the bank included: a real record the film has not shown yet always goes first. Pure (browser + Node).
 *
 * St. Francis run 51416961984: a bank of 49 pictures for 460 shots, so most of the film showed the same few again and again.
 * A repeat still beats a wrong picture: only a pick made for that very line and accepted by our eyes takes its place.
 */
import { aboutTheReal } from "./owner-choice.mjs";
import { STRATEGY_RULE, claimsFact, strategyKind } from "./photo-poor.mjs";
import { isVideoUrl } from "./split-shots.mjs";

/** A shot whose picture was chosen for itself (the owner's, the cold open's, a shot with its own words or drawing): never changed. */
const fixed = (/** @type {any} */ v) => Boolean(!v.still || v.owner || v.locked || v.coldOpen || v.chapterTitle || v.title || v.text || v.graphic || v.map || v.chart || v.counter || v.split || v.highlight || v.elsewhere || v.smallDocument || v.docMoment);

/**
 * @param {any[]} video the shots in time order, changed in place @param {any[]} picks entries with `for: {start, end}`
 * @param {{ bad?: Set<string>, people?: string[], names?: ReadonlySet<string>, narrationAt?: (a: number, b: number) => string, aiShareMax?: number, keep?: string[], window?: number, allowed?: number }} [o]
 * @returns {{ changed: { id: string, from: string, to: string }[], over: number }} over: showings past the allowed two inside the window
 */
export function replaceRepeats(video, picks, o = {}) {
  const window = o.window ?? STRATEGY_RULE.repeatSeconds, allowed = o.allowed ?? 2;
  /** Neighbouring shots on one file are one showing. @type {any[][]} */ const showings = [];
  let url = "";
  for (const v of video) {
    if (!v || v.type !== "clip" || !v.url) { url = ""; continue; }
    if (String(v.url) === url) showings[showings.length - 1].push(v); else showings.push([v]);
    url = String(v.url);
  }
  const kinds = video.map(strategyKind);
  const max = Math.floor((kinds.filter((k) => k !== "black").length || 1) * (o.aiShareMax ?? STRATEGY_RULE.aiShareMax));
  let used = kinds.filter((k) => k === "ai").length, over = 0;
  const keep = new Set(o.keep ?? []), onScreen = new Set(video.map((v) => String(v.url ?? "")));
  /** @type {Map<string, number[]>} */ const seen = new Map();
  /** @type {{ id: string, from: string, to: string }[]} */ const changed = [];
  for (const s of showings) {
    const file = String(s[0].url), a = Number(s[0].start), b = Number(s[s.length - 1].end);
    const before = (seen.get(file) ?? []).filter((t) => a - t < window);
    seen.set(file, [...before, a]);
    if (before.length < allowed) continue;
    over += 1;
    if (s.some((v) => fixed(v) || keep.has(String(v.id))) || used + s.length > max) continue;
    const at = video.indexOf(s[0]);
    // No run of three AI shots.
    if (s.length > STRATEGY_RULE.maxRun || (kinds[at - 1] === "ai" && (kinds[at - 2] === "ai" || kinds[at + s.length] === "ai")) || (kinds[at + s.length] === "ai" && kinds[at + s.length + 1] === "ai")) continue;
    const said = o.narrationAt ? o.narrationAt(a, b) : s.map((v) => String(v.said ?? "")).join(" ");
    if (claimsFact(said, o.people) || aboutTheReal(said, o.names)) continue;
    const overlap = (/** @type {any} */ p) => Math.min(b, p.for.end) - Math.max(a, p.for.start);
    const p = picks.filter((x) => x?.for && x.url && !onScreen.has(String(x.url)) && !o.bad?.has(String(x.url)) && overlap(x) >= (b - a) / 2).sort((x, y) => overlap(y) - overlap(x))[0];
    if (!p) continue;
    const moving = isVideoUrl(p.url);
    for (const v of s) {
      for (const f of ["kinetic", "style", "designFill", "spares", "crop", "framing", "frame", "creator"]) delete v[f];
      changed.push({ id: String(v.id), from: file, to: String(p.url) });
      Object.assign(v, { url: p.url, sourcePageUrl: p.sourcePageUrl ?? null, licence: p.licence ?? null, sourceTitle: p.title ?? "", sourceIn: 0, still: !moving, motion: moving ? "none" : "push", held: false, shotType: "reconstruction", ai: true, aiGenerated: true, chip: STRATEGY_RULE.aiChip });
    }
    onScreen.add(String(p.url));
    for (let i = 0; i < s.length; i += 1) kinds[at + i] = "ai";
    used += s.length;
  }
  return { changed, over };
}
