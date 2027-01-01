/**
 * The film list and one film's state, read from the routes the site already has:
 *
 *   GET /api/films            my idea films, newest first   (studio key)
 *   GET /api/films/:id        one idea film's run           (open)
 *   GET /api/voice            my voiceover films            (studio key)
 *   GET /api/voice/:id        one voiceover film + download (studio key)
 *   GET /api/voice/:id/edit   the film's real chosen shots  (studio key)
 *
 * Nothing here invents progress: every percent, stage, picture and sentence
 * comes from what the run itself reported, or is absent.
 */
import { stillArriving } from "./upload-pack.mjs";


export const KEY_STORE = "zupona:studio-key";
export const IDEA_STORE = "zupona:films";
export const VOICE_STORE = "zupona:voice-films";

export function readKey(): string {
  try {
    return window.localStorage.getItem(KEY_STORE) ?? "";
  } catch {
    return "";
  }
}

export function saveKey(key: string) {
  try {
    if (key) window.localStorage.setItem(KEY_STORE, key);
    else {
      window.localStorage.removeItem(KEY_STORE);
      window.localStorage.removeItem("zupona:films-list"); // LIST_STORE: the films are not shown without the key
    }
  } catch {
    /* private mode */
  }
}

export type FilmShot = { src: string; caption: string };

export type Film = {
  id: string;
  product: "idea" | "voice";
  title: string;
  at: string | null;
  status: string;
  /** 0 Uploaded · 1 Listening · 2 Finding pictures · 3 Building · 4 Checking · 5 Ready */
  step: number;
  percent: number;
  reason: string;
  runUrl?: string;
  /** the finished MP4, from the studio's short-lived link */
  download?: string;
  /** the readable film page (idea films) */
  watch?: string;
  seconds?: number | null;
  /** the real last messages of the run, oldest first */
  lines: string[];
  /** real chosen pictures, from the edit pack the run wrote */
  shots: FilmShot[];
  /** the chosen thumbnail */
  cover?: string;
  /** what came with the film (thumbnails, kit, Shorts), and the checklist of it */
  extras?: Record<string, string>;
  delivery?: unknown;
  /** finished, but its extras are still being sent */
  arriving?: boolean;
  checks: string[];
  /** a draft's plain reasons from the critic, both languages (at most three) */
  reasons: { en: string; bn: string }[];
  score?: number | null;
  /** running but nothing new for 20 minutes */
  stale: boolean;
  draft: boolean;
};

const STEP_PERCENT = [6, 22, 46, 72, 90, 100];
const STEP_LABEL = ["stage.1", "stage.2", "stage.3", "stage.4", "stage.5", "stage.6"];

export const stepKeys = STEP_LABEL;

/** Which of the six steps a voiceover stage belongs to (worker/voice-api.mjs stages). */
const VOICE_STEP: Record<string, number> = {
  script: 1,
  narrate: 1,
  words: 1,
  marked: 1,
  understand: 1,
  master: 1,
  intake: 0,
  queued: 0,
  started: 0,
  uploaded: 0,
  "need-surah": 0,
  pictures: 2,
  render: 3,
  check: 4,
  deliver: 5,
  done: 5,
};

/** Which of the six steps an idea-film stage belongs to (worker/index.mjs stages). */
function ideaStep(stage: string): number {
  if (stage.startsWith("s5:")) return 3;
  if (stage.startsWith("media:")) return 2;
  if (stage.startsWith("edit:")) return 3;
  switch (stage) {
    case "market":
    case "s01":
    case "research":
    case "sources":
      return 1;
    case "media":
      return 2;
    case "s2":
    case "s3":
    case "s4":
    case "edit":
      return 3;
    case "qa":
    case "viewer":
    case "originality":
    case "s6":
    case "s7":
      return 4;
    default:
      return 0;
  }
}

const FINISHED = ["done", "done-with-gaps", "awaiting-review", "draft"];
const STOPPED = ["failed", "stopped-budget", "paused", "paused-quota"];

function stepPercent(step: number, status: string): number {
  if (FINISHED.includes(status)) return 100;
  return STEP_PERCENT[Math.max(0, Math.min(5, step))] ?? 6;
}

export function stepOf(film: Film): number {
  return film.step;
}

export function isFinished(film: Film): boolean {
  return FINISHED.includes(film.status) || film.percent >= 100;
}

export function isStopped(film: Film): boolean {
  return STOPPED.includes(film.status);
}

const META_STORE = "zupona:voice-meta";

/** The length of a voiceover the creator gave, remembered on this device (src/voice-film.tsx). */
function savedSeconds(id: string): number {
  try {
    const all = JSON.parse(window.localStorage.getItem(META_STORE) || "{}") as Record<string, number>;
    return Number(all[id]) || 0;
  } catch {
    return 0;
  }
}

/**
 * An honest estimate of the time left, never a promise.
 * Voiceover: measured, a film takes 3 to 4.5 minutes of work per minute of voice (src/voice-film.tsx,
 * estimateRange), so the middle is used: total = 3.75 x the voice, never under 10 minutes; the time left is
 * that total minus the time already spent, and no less than a quarter of what the stage reached still leaves.
 * Idea film (no measured length): only once a fifth is done, from the speed so far.
 * "longer" means it has run past the estimate; null means there is nothing honest to say yet.
 */
export function etaOf(film: Film, now: number = Date.now()): { kind: "left"; min: number } | { kind: "longer" } | null {
  if (film.percent >= 100 || !film.at) return null;
  const started = Date.parse(film.at);
  if (!Number.isFinite(started) || now <= started) return null;
  const elapsedMin = (now - started) / 60000;
  const voice = film.seconds || savedSeconds(film.id);
  if (voice > 0) {
    const total = Math.max(10, (voice / 60) * 3.75);
    if (elapsedMin > total * 1.25) return { kind: "longer" };
    const left = Math.max(total - elapsedMin, total * (1 - film.percent / 100) * 0.25);
    return { kind: "left", min: Math.max(1, Math.round(left)) };
  }
  if (film.percent < 20 || elapsedMin < 3) return null;
  return { kind: "left", min: Math.max(1, Math.round((elapsedMin * (100 - film.percent)) / film.percent)) };
}

export function minutesLeft(film: Film): number | null {
  const eta = etaOf(film);
  return eta && eta.kind === "left" ? eta.min : null;
}

/** Ids of the films this device started, newest first (idea films, then voiceover films). */
export function localFilmIds(): string[] {
  const idea = readLocal(IDEA_STORE)
    .slice()
    .sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? "")))
    .map((f) => f.id);
  return [...idea.slice(0, 2), ...readVoiceIds().slice(-2).reverse()];
}

type Local = { id: string; title: string; at?: string };

function readLocal(key: string): Local[] {
  try {
    const raw = window.localStorage.getItem(key);
    const list = raw ? (JSON.parse(raw) as Local[]) : [];
    return Array.isArray(list) ? list.filter((f) => f && typeof f.id === "string") : [];
  } catch {
    return [];
  }
}

function readVoiceIds(): string[] {
  try {
    const raw = window.localStorage.getItem(VOICE_STORE);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    return Object.values(map).filter((v): v is string => typeof v === "string" && v.length > 10);
  } catch {
    return [];
  }
}

function newestMessage(progress: { stage?: string; ok?: boolean; message?: { en?: string }; at?: string }[]): {
  step: number;
  lines: string[];
  reason: string;
  last: string;
} {
  const lines = progress
    .map((p) => String(p.message?.en ?? "").trim())
    .filter(Boolean)
    .slice(-6);
  let step = 0;
  for (const p of progress) {
    const mapped = VOICE_STEP[String(p.stage ?? "")];
    if (typeof mapped === "number" && mapped > step) step = mapped;
  }
  const failed = [...progress].reverse().find((p) => p.ok === false);
  return { step, lines, reason: String(failed?.message?.en ?? "").trim(), last: String(progress.at(-1)?.at ?? "") };
}

type ShotLike = {
  words?: string;
  text?: string;
  sentence?: string;
  thumbnailUrl?: string;
  candidate?: { thumbnailUrl?: string };
  candidates?: { thumbnailUrl?: string }[];
};

function shotFrom(s: ShotLike): FilmShot | null {
  const src =
    s.thumbnailUrl ||
    s.candidate?.thumbnailUrl ||
    (Array.isArray(s.candidates) ? s.candidates.find((c) => c?.thumbnailUrl)?.thumbnailUrl : "") ||
    "";
  if (!src) return null;
  return { src, caption: String(s.words ?? s.sentence ?? s.text ?? "").trim().slice(0, 160) };
}

function scoreOf(value: unknown): number | null {
  if (!value || typeof value !== "object") return null;
  const obj = value as Record<string, unknown>;
  for (const key of ["score", "total", "overall"]) {
    const n = Number(obj[key]);
    if (Number.isFinite(n) && n > 0) return Math.min(10, n > 10 ? n / 10 : n);
  }
  return null;
}

async function getJson(url: string, key: string): Promise<{ res: Response; data: any } | null> {
  try {
    const res = await fetch(url, { cache: "no-store", headers: key ? { authorization: `Bearer ${key}` } : {} });
    const data = await res.json().catch(() => ({}));
    return { res, data };
  } catch {
    return null;
  }
}

async function shotsOf(id: string, key: string, step: number): Promise<FilmShot[]> {
  if (!key || step < 2) return [];
  const got = await getJson(`/api/voice/${id}/edit?lean=1`, key);
  if (!got?.res.ok) return [];
  const pack = got.data ?? {};
  const shots: ShotLike[] = Array.isArray(pack.shots) ? pack.shots : Array.isArray(pack.pack?.shots) ? pack.pack.shots : [];
  return shots.map(shotFrom).filter((s): s is FilmShot => s !== null).slice(0, 12);
}

function stale(progress: { at?: string }[], status: string): boolean {
  if (FINISHED.includes(status) || status === "failed") return false;
  const last = String(progress.at(-1)?.at ?? "");
  const at = Date.parse(last);
  return Number.isFinite(at) && Date.now() - at > 20 * 60 * 1000;
}

/** One voiceover film, in the site's shape. */
export function voiceFilm(view: any, localTitle?: string): Film {
  const progress = Array.isArray(view.progress) ? view.progress : [];
  const { step, lines, reason } = newestMessage(progress);
  const status = String(view.status ?? "queued");
  const finished = FINISHED.includes(status);
  const percent = finished ? 100 : stepPercent(step, status);
  const started = String(view.createdAt ?? "");
  const score = scoreOf(view.report) ?? scoreOf(view.judge);
  const checks: string[] = [];
  if (status === "draft") checks.push("draft");
  return {
    id: String(view.id),
    product: "voice",
    title: String(view.topic || localTitle || view.fileName || ""),
    at: Number.isFinite(Date.parse(started)) ? started : null,
    status,
    step: finished ? 5 : step,
    percent,
    reason: reason || (status === "failed" ? "The film machine stopped without a message." : ""),
    runUrl: view.run?.runUrl ? String(view.run.runUrl) : undefined,
    download: typeof view.download === "string" ? view.download : undefined,
    seconds: Number.isFinite(Number(view.film?.seconds)) ? Number(view.film.seconds) : null,
    lines,
    shots: [],
    cover: typeof view.cover === "string" ? view.cover : undefined,
    extras: view.extras && typeof view.extras === "object" ? view.extras : undefined,
    delivery: view.delivery ?? undefined,
    arriving: stillArriving(view),
    checks,
    reasons: Array.isArray(view.blocks)
      ? view.blocks.slice(0, 3).map((b: any) => ({ en: String(b?.en ?? b ?? ""), bn: String(b?.bn ?? b?.en ?? b ?? "") })).filter((b: { en: string }) => b.en)
      : [],
    score,
    stale: stale(progress, status),
    draft: status === "draft" || view.draft === true,
  };
}

/** One idea film, in the site's shape. */
function ideaFilm(id: string, run: any, localTitle?: string, createdAt?: string): Film {
  const stages = Object.keys(run?.stages ?? {});
  const stage = String(run?.progress?.stage ?? "");
  const total = Number(run?.progress?.total ?? 0);
  const done = Number(run?.progress?.done ?? stages.length);
  const status = String(run?.status ?? "queued");
  const step = FINISHED.includes(status) ? 5 : ideaStep(stage);
  const finished = FINISHED.includes(status);
  let percent = finished ? 100 : stepPercent(step, status);
  if (!finished && total > 0) percent = Math.max(percent, Math.min(97, Math.round((done / total) * 100)));
  const lines = (stage ? Object.keys(run?.stages ?? {}) : stages).slice(-6);
  return {
    id,
    product: "idea",
    title: String(run?.film?.topic ?? localTitle ?? ""),
    at: createdAt ?? (run?.startedAt ? String(run.startedAt) : null),
    status,
    step,
    percent,
    reason: run?.error ? String(run.error) : "",
    runUrl: run?.runUrl ? String(run.runUrl) : undefined,
    watch: `/api/films/${id}/page`,
    lines,
    shots: [],
    checks: [],
    reasons: [],
    score: scoreOf(run?.quality),
    stale: false,
    draft: false,
  };
}

/** One film, whichever product it is. */
export async function loadFilm(id: string): Promise<Film | null> {
  const key = readKey();
  const ideaLocal = readLocal(IDEA_STORE).find((f) => f.id === id);

  // Both routes are tried: a voiceover film answers on /api/voice, an idea film on /api/films
  // (the other one answers 404, which costs one short request and finds the right product).
  const voice = await getJson(`/api/voice/${id}`, key);
  if (voice?.res.ok && voice.data?.id) {
    const film = voiceFilm(voice.data, ideaLocal?.title);
    if (film.step >= 2) film.shots = await shotsOf(id, key, film.step);
    return film;
  }

  const idea = await getJson(`/api/films/${id}`, "");
  if (idea?.res.ok && idea.data) return ideaFilm(id, { ...idea.data.run, film: idea.data.film }, ideaLocal?.title, ideaLocal?.at);
  return null;
}

/**
 * The last list this device showed, so My films opens at once while the studio is asked again (reading a hundred films takes it
 * 5 to 7 seconds). Shown only while a studio key is saved. Thumbnail links live two hours, so older ones are left out.
 */
const LIST_STORE = "zupona:films-list";
const LINK_MS = 2 * 3600_000;
export function savedFilms(): Film[] | null {
  try {
    if (!readKey()) return null;
    const saved = JSON.parse(window.localStorage.getItem(LIST_STORE) ?? "null");
    if (!Array.isArray(saved?.films) || !saved.films.length) return null;
    const fresh = Date.now() - Number(saved.at) < LINK_MS;
    return (saved.films as Film[]).map((f) => (fresh ? f : { ...f, cover: undefined, shots: [] }));
  } catch {
    return null;
  }
}
function keepFilms(films: Film[]) {
  try {
    // Download links are short-lived and the machine's log lines are long: neither is kept.
    if (readKey()) window.localStorage.setItem(LIST_STORE, JSON.stringify({ at: Date.now(), films: films.map((f) => ({ ...f, download: undefined, extras: undefined, delivery: undefined, lines: f.lines.slice(-3) })) }));
  } catch {
    /* no room or private mode: the list is only slower next time */
  }
}

/** Every film this device knows: newest first. `early` gets the list as soon as it is there, before the pictures of unfinished films. */
export async function loadFilms(early?: (films: Film[]) => void): Promise<Film[]> {
  const key = readKey();
  // Both lists are asked at the same time; one after the other, the page waited for the sum of the two.
  const asked = key ? [getJson("/api/films", key), getJson("/api/voice", key)] : [];
  const localIdea = readLocal(IDEA_STORE);
  const localVoice = readVoiceIds();
  const byId = new Map<string, Film>();

  const ideaIds = new Set(localIdea.map((f) => f.id));
  if (key) {
    const list = await asked[0];
    if (list?.res.ok && Array.isArray(list.data?.films)) {
      for (const f of list.data.films as any[]) {
        const id = String(f.id ?? "");
        if (!id) continue;
        ideaIds.add(id);
        byId.set(
          id,
          ideaFilm(id, { status: f.status, film: { topic: f.topic }, error: "" }, undefined, f.createdAt ?? undefined),
        );
      }
    }
  }
  for (const local of localIdea.slice(0, 20)) {
    if (!byId.has(local.id)) byId.set(local.id, ideaFilm(local.id, { status: "queued", film: { topic: local.title } }, local.title, local.at));
  }

  if (key) {
    const list = await asked[1];
    // The studio did not answer: keep what is on the screen instead of showing an empty list.
    if ((!list || list.res.status >= 500) && savedFilms()) throw new Error("the studio did not answer");
    if (list?.res.ok && Array.isArray(list.data?.films)) {
      for (const view of list.data.films as any[]) byId.set(String(view.id), voiceFilm(view));
    }
  }
  for (const id of localVoice) {
    if (!byId.has(id)) {
      const got = await getJson(`/api/voice/${id}`, key);
      if (got?.res.ok && got.data?.id) byId.set(id, voiceFilm(got.data));
      else byId.set(id, { ...emptyFilm(id), product: "voice" });
    }
  }

  // Idea films saved on this device have no stored run: read each one's real state (public route).
  const bare = [...byId.values()].filter((f) => f.product === "idea" && f.status === "queued" && !f.lines.length);
  await Promise.all(
    bare.slice(0, 12).map(async (f) => {
      const got = await getJson(`/api/films/${f.id}`, "");
      if (got?.res.ok && got.data) byId.set(f.id, ideaFilm(f.id, { ...got.data.run, film: got.data.film }, f.title, f.at ?? undefined));
    }),
  );

  const sorted = () => [...byId.values()].sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? "")));
  early?.(sorted());

  // A film without a thumbnail yet shows its own first chosen shot.
  if (key) {
    const withPictures = [...byId.values()].filter((f) => f.product === "voice" && f.step >= 2 && !f.cover).slice(0, 8);
    await Promise.all(
      withPictures.map(async (f) => {
        f.shots = (await shotsOf(f.id, key, f.step)).slice(0, 1);
      }),
    );
  }

  const films = sorted();
  keepFilms(films);
  return films;
}

function emptyFilm(id: string): Film {
  return {
    id,
    product: "voice",
    title: "",
    at: null,
    status: "queued",
    step: 0,
    percent: 6,
    reason: "",
    lines: [],
    shots: [],
    checks: [],
    reasons: [],
    stale: false,
    draft: false,
  };
}

/** Start a stopped voiceover film again from the recording already saved. */
export async function retryFilm(id: string): Promise<{ ok: boolean; error?: string }> {
  const key = readKey();
  if (!key) return { ok: false, error: "key" };
  try {
    const res = await fetch(`/api/voice/${id}/retry`, { method: "POST", headers: { authorization: `Bearer ${key}` } });
    if (res.status === 401) return { ok: false, error: "key" };
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: String(data.error ?? "") };
    return { ok: true };
  } catch {
    return { ok: false, error: "offline" };
  }
}
