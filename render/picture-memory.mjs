/**
 * Picture memory: what the eyes and the critic learned about pictures, kept per topic (R2 picture-memory/<topic>.json
 * through the Worker's ticket route) so the next film on that topic starts smarter.
 *
 *   refused  a url the eyes or a critic/agent found wrong more often than right is refused BEFORE a download
 *   bonus    a url verified right for matching words is preferred (a small sort bonus; no threshold ever moves)
 *
 * Pure (no network, no filesystem) except the CLI helpers in render/voice-runner.mjs that move the file.
 */

import { emptyFaultMemory, mergeFaultMemory, normalizeFaultMemory } from "../engine/src/film-faults.mjs";

export const MEMORY_VERSION = 2;
/** Most lessons of one kind one topic remembers (the newest stay). */
export const LESSON_CAP = 40;
/** Most pictures one topic remembers (oldest verdicts leave first). */
export const MEMORY_CAP = 4000;
/** The sort bonus of a known-good picture, and the extra when the beat's words match what it was good for. Small on purpose. */
export const GOOD_BONUS = 0.4;
export const GOOD_BEAT_BONUS = 0.4;

/** The topic folder name: lower case, dashes. @param {string} text */
export function topicSlug(text) {
  return String(text ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
}

/** The memory key of a picture: its url without query or fragment (a CDN token must not make a bad picture new). @param {string} url */
export function pictureKey(url) {
  const u = String(url ?? "").trim();
  if (!u || u.startsWith("data:")) return "";
  return u.replace(/[?#].*$/, "").slice(0, 300);
}

/** @param {string} text */
const words = (text) => new Set(String(text ?? "").toLowerCase().match(/[a-z]{4,}/g) ?? []);

/** @returns {{ version: number, topic: string, updatedAt: string, pictures: Record<string, any>, lessons: { cards: { beat: string, at: string }[], weak: { beat: string, code: string, at: string }[], sound: any | null } }} @param {string} [topic] */
export function emptyMemory(topic = "") {
  return { version: MEMORY_VERSION, topic, updatedAt: "", pictures: {}, lessons: { cards: [], weak: [], sound: null }, filmFaults: emptyFaultMemory(topic) };
}

/** The lessons of a memory that may predate F3 (or be anything at all). @param {any} raw */
function normalizeLessons(raw) {
  const cards = Array.isArray(raw?.cards) ? raw.cards.filter((/** @type {any} */ c) => c && typeof c.beat === "string" && c.beat.trim()).map((/** @type {any} */ c) => ({ beat: String(c.beat).slice(0, 160), at: String(c.at ?? "") })).slice(-LESSON_CAP) : [];
  const weak = Array.isArray(raw?.weak) ? raw.weak.filter((/** @type {any} */ w) => w && typeof w.beat === "string").map((/** @type {any} */ w) => ({ beat: String(w.beat).slice(0, 160), code: String(w.code ?? "").slice(0, 80), at: String(w.at ?? "") })).slice(-LESSON_CAP) : [];
  const sound = raw?.sound && typeof raw.sound === "object" ? { score: Number(raw.sound.score) || 0, lufs: raw.sound.lufs ?? null, fixes: Array.isArray(raw.sound.fixes) ? raw.sound.fixes.map(String).slice(0, 4) : [], at: String(raw.sound.at ?? "") } : null;
  return { cards, weak, sound };
}

/** A memory file that may be anything (a failed download, old shape) as a safe memory. @param {any} raw @param {string} [topic] */
export function normalizeMemory(raw, topic = "") {
  const out = emptyMemory(topic || String(raw?.topic ?? ""));
  if (!raw || typeof raw !== "object" || typeof raw.pictures !== "object" || !raw.pictures) return out;
  for (const [k, v] of Object.entries(raw.pictures)) {
    if (!k || !v || typeof v !== "object") continue;
    const e = /** @type {any} */ (v);
    out.pictures[k] = { url: String(e.url ?? k), yes: Number(e.yes) || 0, no: Number(e.no) || 0, findings: Number(e.findings) || 0, verdicts: Array.isArray(e.verdicts) ? e.verdicts.slice(-6) : [], at: String(e.at ?? "") };
  }
  out.lessons = normalizeLessons(raw.lessons);
  out.updatedAt = String(raw.updatedAt ?? "");
  // B3: the film faults ride with the picture memory, so the next film on this topic reads both.
  out.filmFaults = normalizeFaultMemory(raw.filmFaults, out.topic);
  return out;
}

/**
 * Record one verdict or finding. yes === true: the eyes said it shows the subject; false: it does not;
 * kind "finding": a critic or agent flagged it in the finished film (counts against it, harder than one "no").
 * @param {ReturnType<typeof emptyMemory>} mem
 * @param {{ url: string, topic?: string, beat?: string, yes?: boolean | null, reason?: string, finding?: string, at?: string }} v
 */
export function remember(mem, v) {
  const key = pictureKey(v.url);
  if (!key) return mem;
  const e = mem.pictures[key] ?? { url: key, yes: 0, no: 0, findings: 0, verdicts: [], at: "" };
  if (v.finding) e.findings += 1;
  else if (v.yes === true) e.yes += 1;
  else if (v.yes === false) e.no += 1;
  else return mem;
  e.verdicts = [...e.verdicts, { yes: v.finding ? false : v.yes === true, beat: String(v.beat ?? "").slice(0, 160), reason: String(v.finding ?? v.reason ?? "").slice(0, 160), topic: v.topic ?? mem.topic }].slice(-6);
  e.at = v.at ?? new Date().toISOString();
  mem.pictures[key] = e;
  return mem;
}

/** The newest MEMORY_CAP pictures stay. @param {ReturnType<typeof emptyMemory>} mem */
export function trim(mem) {
  const rows = Object.entries(mem.pictures);
  if (rows.length <= MEMORY_CAP) return mem;
  rows.sort((a, b) => String(b[1].at).localeCompare(String(a[1].at)));
  mem.pictures = Object.fromEntries(rows.slice(0, MEMORY_CAP));
  return mem;
}

/** Two memories as one (counts add; the older run's counts stay). @param {any} a @param {any} b */
export function mergeMemory(a, b) {
  const out = normalizeMemory(a, a?.topic || b?.topic);
  for (const [k, e] of Object.entries(normalizeMemory(b).pictures)) {
    const x = out.pictures[k];
    if (!x) { out.pictures[k] = e; continue; }
    out.pictures[k] = { ...x, yes: Math.max(x.yes, e.yes), no: Math.max(x.no, e.no), findings: Math.max(x.findings, e.findings), verdicts: [...x.verdicts, ...e.verdicts].slice(-6), at: String(x.at) > String(e.at) ? x.at : e.at };
  }
  // F3: the lessons add up like the counts (the newest verdict on the sound wins).
  const aL = normalizeLessons(out.lessons), bL = normalizeLessons(b?.lessons);
  const uniq = (/** @type {any[]} */ rows, /** @type {(x: any) => string} */ key) => [...new Map([...rows].map((x) => [key(x), x])).values()].slice(-LESSON_CAP);
  out.lessons = {
    cards: uniq([...aL.cards, ...bL.cards], (c) => c.beat),
    weak: uniq([...aL.weak, ...bL.weak], (w) => `${w.beat}|${w.code}`),
    sound: String(bL.sound?.at ?? "") >= String(aL.sound?.at ?? "") ? bL.sound ?? aL.sound : aL.sound,
  };
  out.updatedAt = new Date().toISOString();
  out.filmFaults = mergeFaultMemory(a?.filmFaults, b?.filmFaults);
  return trim(out);
}

/**
 * Is this picture known bad? Wrong at least once more than it was right, or flagged by a critic/agent in a finished film
 * without ever being verified right. A picture the eyes verified twice is never refused on one finding.
 * @param {ReturnType<typeof emptyMemory>} mem @param {string} url
 */
export function isKnownBad(mem, url) {
  const e = mem?.pictures?.[pictureKey(url)];
  if (!e) return false;
  if (e.findings > 0 && e.yes < 2) return true;
  // A "no" that was only the small local model's identity doubt ("does not show the subject") is not evidence; those were
  // written before 5 Dec and must not keep refusing the right event's pictures. A remote second opinion or a hard finding still counts.
  const hardNo = (e.verdicts ?? []).filter((v) => v && v.yes === false && !/^does not show the subject/.test(String(v.reason ?? ""))).length;
  const no = (e.verdicts ?? []).length ? Math.min(e.no, hardNo + Math.max(0, e.no - (e.verdicts ?? []).length)) : e.no;
  return no > e.yes;
}

/** Known good: verified right, never wrong, never flagged. @param {ReturnType<typeof emptyMemory>} mem @param {string} url */
export function isKnownGood(mem, url) {
  const e = mem?.pictures?.[pictureKey(url)];
  return Boolean(e && e.yes > 0 && e.no === 0 && e.findings === 0);
}

/**
 * Drop the known-bad candidates before anything is downloaded.
 * @template {{ previewUrl?: string, mediaUrl?: string }} C
 * @param {ReturnType<typeof emptyMemory>} mem @param {C[]} candidates
 * @returns {{ kept: C[], refused: number }}
 */
export function refuseKnownBad(mem, candidates) {
  const kept = candidates.filter((c) => !(isKnownBad(mem, c.previewUrl ?? "") || (c.mediaUrl && isKnownBad(mem, c.mediaUrl))));
  return { kept, refused: candidates.length - kept.length };
}

/** The sort bonus of a candidate for a beat: 0 when unknown, GOOD_BONUS when verified, more when its words match. @param {ReturnType<typeof emptyMemory>} mem @param {{ previewUrl?: string }} c @param {string} beatText */
export function goodBonus(mem, c, beatText) {
  const e = mem?.pictures?.[pictureKey(c.previewUrl ?? "")];
  if (!e || !isKnownGood(mem, c.previewUrl ?? "")) return 0;
  const mine = words(beatText);
  const matched = e.verdicts.some((/** @type {any} */ v) => v.yes && [...words(v.beat)].some((w) => mine.has(w)));
  return GOOD_BONUS + (matched ? GOOD_BEAT_BONUS : 0);
}

/**
 * The finished film's critic and agent findings, turned into findings against the pictures that were on those shots.
 * @param {{ shots?: { id?: string, pick?: { previewUrl?: string, url?: string, id?: string } }[] }} media media-C1.json
 * @param {{ findings?: { shot?: string, code?: string, severity?: string, reason?: string }[] }[]} results film-agents results and critic checks
 * @returns {{ url: string, finding: string, beat: string }[]}
 */
export function findingsToPictures(media, results) {
  const byShot = new Map((media?.shots ?? []).map((s) => [String(s.id), s]));
  const out = [];
  for (const r of results ?? []) {
    for (const f of r?.findings ?? []) {
      if (f?.severity && f.severity !== "block") continue;
      const s = /** @type {any} */ (byShot.get(String(f?.shot)));
      const url = s?.pick?.previewUrl ?? s?.pick?.url ?? "";
      if (!pictureKey(url)) continue;
      out.push({ url, finding: `${f.code ?? "finding"}: ${f.reason ?? ""}`.slice(0, 160), beat: String(s?.sentence ?? s?.heard ?? "") });
    }
  }
  return out;
}

/**
 * T7: the film's own measured faults, per picture, for the next film to avoid. A picture on screen during a black stretch of the
 * master, or used at least `2 * limit` times (a clip that carried the film), is a fault the next film on this topic must not repeat.
 * (A repeat over the plain limit is only counted, not refused: the picture may be right, it was just overused.)
 * @param {{ start?: number, end?: number, url?: string | null }[]} video the timeline's shots
 * @param {{ master?: { black?: { start: number, end: number }[] } } | null} report
 * @param {number} [limit] the repeat rule's use limit (footage-variety REPEAT_RULE.limit)
 * @returns {{ url: string, finding: string, beat: string }[]}
 */
export function faultsOfFilm(video, report, limit = 3) {
  /** @type {Map<string, { url: string, finding: string }>} */
  const out = new Map();
  const shots = (video ?? []).filter((v) => v?.url);
  for (const b of report?.master?.black ?? []) {
    for (const v of shots) {
      const s = Number(v.start), e = Number.isFinite(Number(v.end)) ? Number(v.end) : s;
      if (s < Number(b.end) && e > Number(b.start) && !out.has(String(v.url))) out.set(String(v.url), { url: String(v.url), finding: `black frames: on screen during a black stretch (${Number(b.start).toFixed(1)}-${Number(b.end).toFixed(1)} s)` });
    }
  }
  /** @type {Map<string, number>} */
  const uses = new Map();
  for (const v of shots) uses.set(String(v.url), (uses.get(String(v.url)) ?? 0) + 1);
  for (const [url, n] of uses) if (n >= 2 * limit && !out.has(url)) out.set(url, { url, finding: `overused: carried ${n} shots of one film` });
  return [...out.values()].map((f) => ({ ...f, beat: "" }));
}

/**
 * F3: a card that carries words the film wanted a picture for. A designed moment (graphic, counter, chart, map,
 * kinetic type, chapter title) is the plan's own choice, never a picture that failed to arrive.
 * @param {any} v
 */
const plainCard = (v) => Boolean(v && v.type === "card" && !v.graphic && !v.counter && !v.chart && !v.map && !v.kinetic && !v.moment && !v.highlight && !v.chapterTitle && !v.title);

/** The finding codes that say a picture is weak or about the wrong thing. */
const WEAK_CODE = /weak|off.?topic|relevance|out.?of.?place|mismatch|stranger|wrong.?place|not.?about/i;

/** The words of a line, for matching a learned fault to the shot that would repeat it. @param {string} text */
const lineWords = (text) => new Set(String(text ?? "").toLowerCase().match(/[a-z]{4,}/g) ?? []);

/**
 * F3: every fault a finished film can teach, not only two. T7 learned black stretches and over-used clips; this reads
 * the film's own record for the rest:
 *   pictures  a picture on screen during black frames, a clip that carried the film, and a picture the critic or an
 *             agent called weak / off-topic (named by shot, mapped to the picture that was on it);
 *   cards     a plain text card standing where the plan wanted a picture (a shot of the media with words);
 *   sound     the judge's own sound check under 6/10, with the fix it named (loudness / silence).
 * @param {{ video?: any[], report?: any, media?: any, limit?: number }} o
 * @returns {{ pictures: { url: string, finding: string, beat: string }[], lessons: { cards: { beat: string, at: string }[], weak: { beat: string, code: string, at: string }[], sound: { score: number, lufs: number | null, fixes: string[], at: string } | null } }}
 */
export function learnedFaults(o) {
  const video = o?.video ?? [];
  const report = o?.report ?? null;
  const media = o?.media ?? null;
  const byShot = new Map((media?.shots ?? []).map((/** @type {any} */ s) => [String(s?.id), s]));
  const pictures = faultsOfFilm(video, report, o?.limit ?? undefined).map((f) => ({ url: f.url, finding: f.finding, beat: f.beat }));
  /** @type {{ beat: string, code: string, at: string }[]} */
  const weak = [];
  const now = new Date().toISOString();
  const results = [...(report?.agents?.results ?? []), { findings: report?.critic?.findings ?? [] }];
  for (const r of results) {
    for (const f of r?.findings ?? []) {
      const severity = String(f?.severity ?? "");
      if (severity && severity !== "block" && severity !== "warn") continue;
      const code = String(f?.code ?? "");
      if (!WEAK_CODE.test(code)) continue;
      const named = Array.isArray(f?.shots) ? f.shots : f?.shot ? [f.shot] : [];
      for (const id of named) {
        const s = /** @type {any} */ (byShot.get(String(id)));
        if (!s) continue;
        const url = s?.pick?.previewUrl ?? s?.pick?.url ?? "";
        const beat = String(s?.sentence ?? s?.heard ?? "").slice(0, 160);
        if (pictureKey(url)) pictures.push({ url, finding: `${code}: ${String(f.reason ?? "")}`.slice(0, 160), beat });
        if (beat) weak.push({ beat, code: code.slice(0, 80), at: now });
      }
    }
  }
  /** @type {{ beat: string, at: string }[]} */
  const cards = [];
  for (const v of video) {
    if (!plainCard(v)) continue;
    // The card's id is the timeline shot ("SC0008-1"); the media may name it the same way or only its scene ("SC0008").
    const base = (/** @type {any} */ id) => String(id ?? "").replace(/(-\d+)?(\.\d+)?$/, "");
    const s = /** @type {any} */ (byShot.get(String(v?.id)) ?? [...byShot.values()].find((x) => base(x?.id) === base(v?.id)));
    const beat = String(s?.sentence ?? s?.heard ?? v?.text ?? "").trim().slice(0, 160);
    if (beat) cards.push({ beat, at: now });
  }
  const soundCheck = (report?.judge?.checks ?? []).find((/** @type {any} */ c) => c?.id === "sound" && typeof c.earned === "number");
  const sound = soundCheck && soundCheck.earned < 6
    ? {
      score: soundCheck.earned,
      lufs: typeof soundCheck.value === "number" ? soundCheck.value : null,
      fixes: (report?.judge?.gaps ?? []).filter((/** @type {any} */ g) => /loud|silence|sound/i.test(String(g?.id ?? ""))).map((/** @type {any} */ g) => String(g.id)),
      at: now,
    }
    : null;
  return { pictures, lessons: { cards, weak, sound } };
}

/**
 * F3: write what the film taught into the topic's memory (the pictures through remember, the lessons beside them).
 * @param {ReturnType<typeof emptyMemory>} mem @param {ReturnType<typeof learnedFaults>} learned
 */
export function rememberFaults(mem, learned) {
  for (const p of learned?.pictures ?? []) remember(mem, { url: p.url, finding: p.finding, beat: p.beat, topic: mem.topic });
  const L = mem.lessons ?? (mem.lessons = normalizeLessons(null));
  const cards = [...L.cards, ...(learned?.lessons?.cards ?? [])];
  const weak = [...L.weak, ...(learned?.lessons?.weak ?? [])];
  L.cards = [...new Map(cards.map((c) => [c.beat, c])).values()].slice(-LESSON_CAP);
  L.weak = [...new Map(weak.map((w) => [`${w.beat}|${w.code}`, w])).values()].slice(-LESSON_CAP);
  if (learned?.lessons?.sound) L.sound = learned.lessons.sound;
  return mem;
}

/**
 * F3: the next film reads the lessons first. A shot whose line matches a learned card (two words in common) must have a
 * picture: it is marked, and the card's own words are added to its queries so the search can find one. The weak /
 * off-topic pictures never come back because they were written as findings and refuseKnownBad drops them. Pure: it only
 * marks the shots it is given.
 * @param {ReturnType<typeof emptyMemory>} mem @param {{ shots?: any[] }} media
 * @returns {{ mustPicture: string[], extraQueries: number, sound: any | null }}
 */
export function applyLessons(mem, media) {
  /** @type {string[]} */
  const mustPicture = [];
  let extraQueries = 0;
  const cards = mem?.lessons?.cards ?? [];
  for (const s of media?.shots ?? []) {
    const mine = lineWords(`${s?.sentence ?? ""} ${s?.heard ?? ""}`);
    if (!mine.size) continue;
    const hit = cards.find((/** @type {any} */ c) => {
      let shared = 0;
      for (const w of lineWords(c.beat)) if (mine.has(w)) shared += 1;
      return shared >= 2;
    });
    if (!hit) continue;
    s.mustPicture = true;
    s.lessons = [...(s.lessons ?? []), `a card stood here in an earlier film: ${hit.beat}`.slice(0, 160)];
    mustPicture.push(String(s.id ?? ""));
    const query = hit.beat.split(/\s+/).slice(0, 6).join(" ").trim();
    if (query) {
      s.queries = Array.isArray(s.queries) ? s.queries : [];
      if (!s.queries.includes(query)) { s.queries.push(query); extraQueries += 1; }
    }
  }
  return { mustPicture, extraQueries, sound: mem?.lessons?.sound ?? null };
}

/**
 * F3: what a film with a learned sound fault must hit next time (the judge's own numbers: -14 LUFS, no silence over
 * 0.8 s). Null when nothing was learned.
 * @param {ReturnType<typeof emptyMemory>} mem
 */
export function soundTargetFor(mem) {
  const s = mem?.lessons?.sound;
  if (!s) return null;
  return {
    lufs: -14,
    maxSilenceSeconds: 0.8,
    was: Number(s.score) || 0,
    fixes: Array.isArray(s.fixes) ? s.fixes : [],
    why: `the last film on this topic scored ${s.score}/10 on sound (any score under 6 is learned and fixed next time)`,
  };
}
