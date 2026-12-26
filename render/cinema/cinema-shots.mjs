// Cinema 3D in a film: the filmed reconstructions of a place (render/cinema/scene.py) take the lines they show.
// A place's spec (engine/data/cinema/<place>.json) names, shot by shot, the words that ask for it ("the crest of the dam
// sagged"); its clips are rendered once by cinema-3d.yml and kept in the place's bank. The moments go through the same
// door as every planned drawing (render/visual-plan.mjs), so the film's own laws hold and nothing covers a title or a map.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PLAN } from "../visual-plan.mjs";
import { DEFAULT_BANK_BASE_URL, bankFileUrl, bankManifestUrl } from "../../engine/src/topic-banks.mjs";
import { MOTION_TARGETS } from "../../engine/src/film-motion.mjs";

const DIR = fileURLToPath(new URL("../../engine/data/cinema/", import.meta.url));
/** What a viewer reads in the corner: a reconstruction is never passed off as footage. */
export const CINEMA_LABEL = "3D reconstruction";
/** The same corner over a place shown as it stands now (render/cinema/new-place.mjs): nothing that happened there is rebuilt. */
export const TODAY_LABEL = "The place today · 3D view";
/** And over a room built for a line no archive has a picture of (render/cinema/rooms.py): it is nobody's real room. */
export const ROOM_LABEL = "3D illustration";
export const cinemaLabel = (/** @type {any} */ c) => (c?.room ? ROOM_LABEL : c?.today ? TODAY_LABEL : CINEMA_LABEL);
/** A line said in a film's first seconds asks for no reconstruction: only the shot its spec marks `opens` stands there. */
export const CINEMA_FROM = 3;
/** The shortest time a reconstruction is on screen, seconds. */
const LEAST = 4.5;
/** The longest one stands: the film's own motion law (MOTION_TARGETS.maxShotSeconds). Film 752 held seven of them 7-8 s and one, the filling lake, was dull by the fifth. */
const MOST = MOTION_TARGETS.maxShotSeconds;
/** Where a place's clips live among the topic banks (worker/banks-api.mjs). */
export const cinemaBank = (/** @type {string} */ place) => `cinema-${place}`;

const plain = (/** @type {unknown} */ s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Every place that has a spec. @param {string} [dir] @returns {any[]} */
export function cinemaPlaces(dir = DIR) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));
}

/** @param {string} name */
export const placeId = (name) => name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

/** The place's own name in a film's topic: "The St. Francis Dam failure, 1928" is about St. Francis Dam. @param {unknown} topic */
export const placeName = (topic) => String(topic ?? "").replace(/\b(?:the|failure|collapse|disaster|catastrophe|tragedy|1[6-9]\d\d|20\d\d|of|in)\b/gi, " ").replace(/[,:;()]+/g, " ").replace(/\s+/g, " ").trim();

/** The place a film is about, by its typed topic only: a film that merely names a place never borrows its disaster. @param {unknown} topic @param {any[]} [places] */
export function placeForTopic(topic, places = cinemaPlaces()) {
  const t = ` ${plain(topic)} `;
  if (t.trim().length < 4) return null;
  return places.find((p) => (p.aliases ?? []).some((/** @type {string} */ a) => t.includes(` ${plain(a)} `))) ?? null;
}

/**
 * The moments a film can show, each shot once: where its words are said, in the spec's order of preference.
 * @param {any} place @param {any} manifest the clips' manifest (render/cinema/join.py): only clips that passed count
 * @param {{ words?: { text: string, start: number, end: number }[], text?: string, start: number, end: number }[]} captions
 * @param {{ url: (file: string) => string }} o
 */
export function cinemaMoments(place, manifest, captions, o) {
  const words = (captions ?? []).flatMap((c) => c.words ?? []);
  // One long line of plain words, and where in it each spoken word begins.
  let line = "";
  /** @type {{ at: number, start: number }[]} */
  const marks = [];
  for (const w of words) for (const p of plain(w.text).split(" ").filter(Boolean)) { marks.push({ at: line.length, start: Number(w.start) }); line += `${p} `; }
  // A reconstruction of a failure is not the monitoring period before it.
  // A place can declare explicit chronology resets from the spoken words.
  // The downstream visual plan may lengthen a graphic up to its own maximum
  // (even if its requested seconds are shorter), so fail closed before that
  // window would cross a known reset. Do not alter pictures or the voice.
  const stops = (place?.phaseStops ?? []).flatMap((/** @type {any} */ rule) =>
    (rule.say ?? []).flatMap((/** @type {string} */ phrase) =>
      [...line.matchAll(new RegExp(`\\b(?:${phrase})\\b`, "gi"))].flatMap((m) => {
        const mark = marks.filter((x) => x.at <= m.index).pop();
        return mark ? [{ at: mark.start, shots: rule.shots ?? [] }] : [];
      })));
  // A repeated phrase may have an unsafe early hit and a valid later hit:
  // reject the known reset before picking one candidate, then check the
  // actual scheduled window again after spacing neighboring moments.
  const phaseEnd = (/** @type {string} */ shot, /** @type {number} */ spokenAt) => Math.min(Infinity, ...stops.filter((s) => s.at > spokenAt && s.shots.includes(shot)).map((s) => s.at));
  const guarded = (/** @type {string} */ shot) => (place?.phaseStops ?? []).some((/** @type {any} */ rule) => (rule.shots ?? []).includes(shot));
  const crossesStop = (/** @type {string} */ shot, /** @type {number} */ spokenAt, /** @type {number} */ placedAt = spokenAt) => placedAt + PLAN.most + 0.5 / 24 > phaseEnd(shot, spokenAt);
  /** @type {any[]} */
  const moments = [];
  const graphicOf = (/** @type {any} */ shot, /** @type {any} */ clip) => ({ template: "mechanism", data: { title: String(place.title ?? ""), steps: [""], parts: [{ kind: "path", d: "M10,70 L150,70", tone: "steel", step: 0, w: 1 }], cinema: { place: place.id, shot: shot.id, url: o.url(clip.file), seconds: Number(clip.seconds), ...(place.today ? { today: true } : {}), ...(place.rooms ? { room: true } : {}), ...(shot.sound ? { sound: shot.sound } : {}) } } });
  for (const shot of place?.shots ?? []) {
    const clip = manifest?.clips?.[shot.id];
    if (!clip?.ok || !clip.file) continue;
    /** @type {any} */
    let first = null;
    for (const say of shot.say ?? []) {
      // Said in the first seconds and again later, it waits for the later time: film 741 lost its breaking of the dam to the opening line.
      const re = new RegExp(`\\b(?:${say.replace(/,\??/g, "").replace(/\[- \]/g, " ")})\\b`, "gi");
      const hits = [...line.matchAll(re)].map((m) => ({ quote: m[0], at: marks.filter((x) => x.at <= m.index).pop()?.start ?? -1 })).filter((x) => x.at >= CINEMA_FROM && !crossesStop(shot.id,x.at));
      if (!hits.length) continue;
      // A room whose first line is taken may stand on a later one (filmMoments); a place's shot belongs to its own line only.
      if (first) { first.others.push(...hits); continue; }
      first = { ...hits[0], source: "cinema", seconds: Math.min(MOST, Number(clip.seconds)), graphic: graphicOf(shot, clip), ...(place.rooms ? { others: hits.slice(1) } : {}) };
      moments.push(first);
      if (!place.rooms) break;
    }
  }
  // The event itself is the film's first picture, sharp and at once (film 741 opened on six blurred seconds of old tape). It still comes back on its own line.
  const opens = (place?.shots ?? []).find((/** @type {any} */ s) => s.opens && manifest?.clips?.[s.id]?.ok && manifest.clips[s.id].file);
  if (opens && moments.length) {
    const seconds = Number(manifest.clips[opens.id].seconds);
    moments.push({ at: 0, opens: true, quote: "(the opening)", source: "cinema", seconds: Math.min(6, seconds), graphic: graphicOf(opens, manifest.clips[opens.id]) });
  }
  moments.sort((a, b) => a.at - b.at);
  // The breaking is told in a few quick lines: each shot gives way to the next one's words, and none is too short to be seen.
  const accepted = [];
  for (const m of moments) {
    const spokenAt = m.at;
    const before = accepted[accepted.length - 1];
    if (before && m.at < before.at + LEAST) m.at = before.at + LEAST;
    const end = phaseEnd(m.graphic.data.cinema.shot, spokenAt);
    if (crossesStop(m.graphic.data.cinema.shot, spokenAt, m.at)) continue;
    if (Number.isFinite(end)) m.graphic.data.cinema.phaseEnd = end;
    // Guarded event shots may not lead their own narrated cue, even if the
    // visual plan later borrows space beside a map or title. The intentional
    // event-first cold open is the one explicit exception.
    if (guarded(m.graphic.data.cinema.shot)) m.graphic.data.cinema.phaseStart = m.opens ? 0 : spokenAt;
    if (before) before.seconds = Math.min(before.seconds, m.at - before.at);
    accepted.push(m);
  }
  return accepted;
}

const ONES = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

/** The time a film is about: the middle one of all the years its voice says, in digits or in words ("nineteen seventy-six"). @param {string} text */
export function filmYear(text) {
  const w = plain(text).split(" "), years = /** @type {number[]} */ ([]);
  w.forEach((t, i) => {
    if (/^(?:1[6-9]|20)\d\d$/.test(t)) return years.push(Number(t));
    const century = t === "seventeen" ? 1700 : t === "eighteen" ? 1800 : t === "nineteen" ? 1900 : t === "twenty" ? 2000 : 0;
    const ten = /** @type {any} */ (TENS)[w[i + 1]], one = /** @type {any} */ (ONES)[w[i + 1]];
    if (century && ten) years.push(century + ten + ((/** @type {any} */ (ONES)[w[i + 2]] ?? 10) < 10 ? /** @type {any} */ (ONES)[w[i + 2]] : 0));
    else if (century && one >= 10) years.push(century + one);
  });
  return years.sort((a, b) => a - b)[years.length >> 1] ?? null;
}

/** Seconds a room keeps from any other 3D shot: it is a breath between pictures, not a second film. */
const APART = 9;

/**
 * Every 3D moment of a film: the place's own shots, and between them the rooms (a hearing, a report, the claims) whose line has no
 * picture anywhere. A room keeps to its own time (no microphone in 1889, no dial telephone in 2010) and to films it belongs to, and never takes a place's line.
 * @param {any} cinema what cinemaFor returned @param {any[]} captions
 */
export function filmMoments(cinema, captions) {
  const own = cinema?.manifest ? cinemaMoments(cinema.place, cinema.manifest, captions, { url: (f) => cinema.base + f }) : [];
  const r = cinema?.rooms;
  if (!r) return own;
  const text = (captions ?? []).flatMap((c) => (c.words ?? []).map((/** @type {any} */ w) => w.text)).join(" ");
  const year = filmYear(text), about = plain(cinema.topic);
  const fit = r.place.shots.filter((/** @type {any} */ s) => year !== null && year >= Number(s.from ?? 0) && year <= Number(s.until ?? 9999) && (!s.about || new RegExp(`\\b(?:${s.about})\\b`).test(about)));
  const all = [...own];
  for (const m of cinemaMoments({ ...r.place, shots: fit }, r.manifest, captions, { url: (f) => r.base + f })) {
    const { others = [], ...room } = m, clip = r.manifest.clips[room.graphic.data.cinema.shot];
    const seconds = Math.min(MOST, Number(clip.seconds));
    const spot = [{ at: room.at, quote: room.quote }, ...others].find((x) => all.every((o) => x.at >= o.at + o.seconds + APART || x.at + seconds + APART <= o.at));
    if (spot && seconds >= LEAST) all.push({ ...room, ...spot, seconds });
  }
  return all.sort((a, b) => a.at - b.at);
}

/** The rooms' clips, or null: a silent server costs a film only these. @param {{ log?: (l: string) => void, fetch?: typeof fetch, bank?: string }} o */
async function roomsReady(o) {
  const place = cinemaPlaces().find((p) => p.rooms);
  if (!place) return null;
  try {
    const r = await (o.fetch ?? fetch)(bankManifestUrl(cinemaBank(place.id), o.bank ?? DEFAULT_BANK_BASE_URL), { signal: AbortSignal.timeout(20_000) });
    if (!r.ok) return null;
    const manifest = await r.json();
    const n = Object.values(manifest?.clips ?? {}).filter((/** @type {any} */ c) => c.ok).length;
    if (n) o.log?.(`3D rooms: ${n} clip(s) ready.`);
    return n ? { place, manifest, base: bankFileUrl(cinemaBank(place.id), "", o.bank ?? DEFAULT_BANK_BASE_URL) } : null;
  } catch { return null; }
}

/** Everything 3D a film can show: its place's reconstructions and the rooms. @param {unknown} topic @param {{ log?: (l: string) => void, fetch?: typeof fetch, bank?: string }} [o] */
export async function cinemaAll(topic, o = {}) {
  const [place, rooms] = await Promise.all([cinemaFor(topic, o), roomsReady(o)]);
  return place || rooms ? { ...(place ?? {}), rooms, topic: String(topic ?? "") } : null;
}

/**
 * The reconstructions a film's topic has, ready to place: its spec, the clips' manifest and where they are. Null when there
 * are none; a silent server costs a film nothing but the shots.
 * @param {unknown} topic @param {{ log?: (l: string) => void, fetch?: typeof fetch, bank?: string }} [o]
 */
export async function cinemaFor(topic, o = {}) {
  const planned = placeForTopic(topic);
  // A place filmed from its name alone has no spec in the code: its bank carries it.
  const id = planned?.id ?? placeId(placeName(topic));
  if (id.length < 4) return null;
  const base = bankFileUrl(cinemaBank(id), "", o.bank ?? DEFAULT_BANK_BASE_URL);
  let place = planned ?? { title: placeName(topic) };
  try {
    const r = await (o.fetch ?? fetch)(bankManifestUrl(cinemaBank(id), o.bank ?? DEFAULT_BANK_BASE_URL), { signal: AbortSignal.timeout(20_000) });
    if (!planned && r.status === 404) return null;
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const manifest = await r.json();
    if (!planned) { if (!manifest?.spec?.shots?.length) return null; place = manifest.spec; }
    o.log?.(`3D reconstructions of ${place.title}: ${Object.values(manifest?.clips ?? {}).filter((/** @type {any} */ c) => c.ok).length} clip(s) ready.`);
    return { place, manifest, base };
  } catch (e) {
    o.log?.(`3D reconstructions of ${place.title}: none this time (${e instanceof Error ? e.message : e}).`);
    return null;
  }
}

/** The clip behind a shot, or null. @param {any} v */
export const cinemaOf = (v) => (v?.type === "card" && v.graphic?.data?.cinema?.url ? v.graphic.data.cinema : null);

/** What is heard over the reconstructions: a flood is not silent. One bed for each shot whose spec names a sound. @param {any[]} video */
export const cinemaSounds = (video) => (video ?? []).filter((v) => cinemaOf(v)?.sound).map((v) => ({ token: String(cinemaOf(v).sound), kind: "bed", timed: true, scene: v.scene, start: v.start, end: v.end }));

/** The ffmpeg picture chain of a cinema shot: its own colours with a light film finish, slowed (never looped) when the slot is longer. @param {{ frames: number, fps: number, width: number, height: number }} s @param {number} clipSeconds */
export function cinemaFilter(s, clipSeconds) {
  const need = s.frames / s.fps;
  const slow = Math.min(1.5, Math.max(1, need / Math.max(0.1, clipSeconds)));
  return `setpts=(PTS-STARTPTS)*${slow.toFixed(5)},scale=${s.width}:${s.height}:flags=lanczos,setsar=1,fps=${s.fps},tpad=stop_mode=clone:stop_duration=2,${CINEMA_GRADE}`;
}

/** The finish: deeper blacks, a little warmth in the light and cool in the shade, soft edges. */
export const CINEMA_GRADE = "eq=contrast=1.06:saturation=1.12:brightness=0.015:gamma=1.10,colorbalance=rs=-0.02:bs=0.03:rh=0.03:bh=-0.03,unsharp=5:5:0.35:5:5:0,vignette=PI/9";
