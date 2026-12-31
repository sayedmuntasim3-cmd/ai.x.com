/**
 * The ordered pictures a film may use (engine/src/ordered-pictures.mjs): the scene list and the files the index step accepted
 * (engine/data/commissioned-files.json, written by local/commissioned-index.mjs). No file, or ZUPONA_ORDERED_PICTURES=off: nothing changes.
 * ZUPONA_ORDERED_FILES=<path> reads another list (a replay with stand-in files).
 */
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { spokenOver, topicWords } from "../engine/src/blank-shots.mjs";
import { shotsUnderNames } from "../engine/src/named-people.mjs";
import { orderedUrl, setOf } from "../engine/src/ordered-pictures.mjs";
import { pictureKeys } from "../engine/src/picture-identity.mjs";
import { freshPictures } from "./fresh-pictures.mjs";

const data = (/** @type {string} */ name) => fileURLToPath(new URL(`../engine/data/${name}`, import.meta.url));

/** `first`: the best file of each scene, the ones worth opening before the film is planned.
 * @param {Record<string, string | undefined>} [env] @returns {{ scenes: any, sets: any, records: { url: string, ai: true }[], first: string[] } | null} */
export function loadOrdered(env = process.env) {
  if (String(env.ZUPONA_ORDERED_PICTURES ?? "").toLowerCase() === "off") return null;
  const file = env.ZUPONA_ORDERED_FILES || data("commissioned-files.json");
  if (!existsSync(file)) return null;
  const sets = JSON.parse(readFileSync(file, "utf8")).sets ?? {};
  const records = Object.entries(sets).flatMap(([set, byScene]) => Object.values(byScene ?? {}).flat().map((/** @type {any} */ f) => ({ url: orderedUrl(f, Boolean(setOf(set)?.clip)), ai: /** @type {const} */ (true) })));
  const first = Object.entries(sets).flatMap(([set, byScene]) => Object.values(byScene ?? {}).filter((/** @type {any} */ f) => f.length).map((/** @type {any} */ f) => orderedUrl(f[0], Boolean(setOf(set)?.clip))));
  return records.length ? { scenes: JSON.parse(readFileSync(data("commissioned-scenes.json"), "utf8")), sets, records, first } : null;
}

const keys = (/** @type {any} */ v) => pictureKeys({ sourcePageUrl: v.sourcePageUrl, title: v.sourceTitle ?? v.title, mediaUrl: String(v.url) });

/**
 * A real picture an ordered one took the last place of (nothing had tied it to its words) is first offered a shot that still shows a picture
 * again: by the same rules and the same proof as any fresh picture (render/fresh-pictures.mjs), it must fit those words at least as well as
 * it fitted its own, and no person is named there. Changes `video` in place. A picture none takes leaves the film.
 * @param {any[]} video the plan after seating @param {any[]} before the plan before it
 * @param {{ bank?: any[], lines?: any[], bad?: Set<string>, refuse?: (url: string) => boolean, accept?: (e: any) => boolean, captions?: any[], keep?: string[] }} o
 * @returns {{ displaced: string[], moved: { id: string, url: string, was: string }[], left: string[] }}
 */
export function rehomeDisplaced(video, before, o) {
  const onScreen = () => new Set(video.filter((v) => v.url).flatMap((v) => [String(v.url), ...keys(v)]));
  const shownNow = onScreen();
  const gone = before.filter((v) => v.type === "clip" && v.url && !v.ai && !shownNow.has(String(v.url)) && !keys(v).some((k) => shownNow.has(k)));
  const displaced = [...new Set(gone.map((v) => String(v.url)))];
  if (!displaced.length) return { displaced, moved: [], left: [] };
  const banked = new Map((o.bank ?? []).map((e) => [String(e?.url ?? e?.mediaUrl ?? ""), e]));
  const records = displaced.map((url) => {
    const v = gone.find((x) => String(x.url) === url);
    return banked.get(url) ?? { url, title: v.sourceTitle, sourcePageUrl: v.sourcePageUrl, licence: v.licence, author: v.author, still: v.still === true };
  });
  const words = (/** @type {string} */ url, /** @type {any[]} */ shots) => {
    const e = records.find((r) => String(r.url ?? r.mediaUrl) === url);
    const said = new Set(topicWords(shots.map((v) => `${v.said ?? ""} ${spokenOver(o.captions, Number(v.start), Number(v.end))}`).join(" ")));
    return [...new Set(topicWords(`${e?.title ?? ""} ${e?.caption ?? ""}`))].filter((w) => said.has(w)).length;
  };
  const had = new Map(displaced.map((url) => [url, Math.max(...gone.filter((v) => String(v.url) === url).map((v) => words(url, [v])))]));
  const probe = video.map((v, i) => ({ i, type: "clip", url: "x", start: v.start, end: v.end }));
  const named = new Set(shotsUnderNames(probe, o.captions ?? []).shots.map((x) => x.v.i));
  const matched = (/** @type {string} */ url, /** @type {any[]} */ shots) => (o.lines ?? []).some((l) => Math.min(Number(shots.at(-1).end), l.end) > Math.max(Number(shots[0].start), l.start) && l.options.some((/** @type {any} */ x) => String(x.url) === url));
  const r = freshPictures(video, { ...o, bank: records, fits: (url, shots) => !shots.some((v) => v.ordered || named.has(video.indexOf(v))) && (matched(url, shots) || words(url, shots) >= (had.get(url) ?? 0)) });
  const moved = r.changed.map((c) => ({ id: c.id, url: c.to, was: c.from }));
  const back = new Set(moved.map((m) => m.url));
  return { displaced, moved, left: displaced.filter((u) => !back.has(u)) };
}
