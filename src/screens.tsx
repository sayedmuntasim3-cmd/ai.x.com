import { UploadPack } from "./upload-pack";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  BulbIcon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  FilmIcon,
  LayersIcon,
  MicIcon,
  PlayIcon,
  SparkleIcon,
  UserIcon,
} from "./icons";
import { FoxMark } from "./art";
import { fill, setLang, t, useLang, useT } from "./i18n";
import { href } from "./routes";
import { humanReason, shortReasons } from "./film-human";
import {
  etaOf,
  isFinished,
  isStopped,
  loadFilm,
  loadFilms,
  localFilmIds,
  readKey,
  retryFilm,
  saveKey,
  stepKeys,
  type Film,
} from "./film-data";

const container = "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8";
const eyebrow = "text-[12px] font-semibold uppercase tracking-[0.16em] text-brand-ink";
const card = "rounded-[26px] border border-line bg-surface";

/* ==================================================================== */
/* Shared: the six-step bar and the film's plain status                  */
/* ==================================================================== */

const STATUS_WORDS: Record<string, string> = {
  queued: "Waiting for a film machine",
  uploading: "Uploading your voiceover",
  uploaded: "Voiceover received",
  running: "Making your film",
  revising: "Improving the script",
  done: "Ready",
  "done-with-gaps": "Ready",
  "awaiting-review": "Ready for the scholar's review",
  draft: "Draft",
  failed: "Stopped",
  "stopped-budget": "Stopped at the budget limit",
  paused: "Paused",
  "paused-quota": "Paused: the free daily limit is used up",
  "needs-surah": "Choose the surah",
};

/** The step name, or the one plain sentence that replaces it when the film is not moving. */
function plainStatus(film: Film, lang: ReturnType<typeof useLang>): string {
  if (film.draft || film.status === "draft") return t("chip.draft", lang);
  if (film.percent >= 100 && !isStopped(film)) return t("stage.6", lang);
  if (film.status === "failed") return lang === "bn" ? "থেমে গেছে" : "Stopped";
  if (film.status === "paused-quota") return lang === "bn" ? "থেমে আছে: আজকের ফ্রি লিমিট শেষ" : "Paused: the free daily limit is used up";
  if (film.status === "draft") return t("chip.draft", lang);
  if (film.product === "idea") {
    const words = STATUS_WORDS[film.status];
    if (words && film.status !== "queued") return words;
  }
  return t(stepKeys[film.step] ?? "stage.1", lang);
}

/** The raw text of a problem is never shown: one plain sentence, and the details behind a small toggle. */
export function ErrorNote({ raw, className = "" }: { raw: string; className?: string }) {
  const lang = useLang();
  const { text, details } = humanReason(raw, lang);
  return (
    <div role="alert" className={className}>
      <p className="text-[14px] leading-relaxed text-[#c2410c]">{text}</p>
      {details && (
        <details className="mt-1">
          <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 text-[12.5px] text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
            {t("common.details", lang)} <ChevronDownIcon size={14} className="transition-transform [details[open]>summary_&]:rotate-180" />
          </summary>
          <p className="mt-1 break-words rounded-xl bg-sunken px-3 py-2 text-[12px] leading-relaxed text-muted">{details}</p>
        </details>
      )}
    </div>
  );
}

/** A draft's reasons: at most three short ones, behind the same toggle. */
export function DetailsList({ items, max = 3 }: { items: string[]; max?: number }) {
  const lang = useLang();
  const list = shortReasons(items, max);
  if (!list.length) return null;
  return (
    <details className="mt-1">
      <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 text-[12.5px] text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
        {t("common.details", lang)} <ChevronDownIcon size={14} className="transition-transform [details[open]>summary_&]:rotate-180" />
      </summary>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-[12.5px] leading-relaxed text-muted">
        {list.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
    </details>
  );
}

/** The small status word on a film card. */
export function chipKey(status: string, draft = false): string {
  if (draft) return "chip.draft";
  switch (status) {
    case "done":
    case "done-with-gaps":
      return "chip.ready";
    case "draft":
      return "chip.draft";
    case "failed":
    case "stopped-budget":
      return "chip.stopped";
    case "paused":
    case "paused-quota":
      return "chip.paused";
    case "awaiting-review":
      return "chip.review";
    case "needs-surah":
      return "chip.surah";
    case "queued":
    case "uploading":
    case "uploaded":
      return "chip.waiting";
    default:
      return "chip.making";
  }
}

export function StatusChip({ status, draft = false }: { status: string; draft?: boolean }) {
  const lang = useLang();
  const key = chipKey(status, draft);
  const tone =
    key === "chip.stopped" || key === "chip.paused"
      ? "bg-[#c2410c]/10 text-[#c2410c]"
      : key === "chip.making" || key === "chip.waiting"
        ? "bg-brand/10 text-brand-ink"
        : "bg-sunken text-ink-2";
  return <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-medium ${tone}`}>{t(key, lang)}</span>;
}

/**
 * The film's progress like a volume bar: a thin bar, the percent, the step in plain words and an honest
 * estimate of the time left (always worded as an estimate; src/film-data.ts etaOf).
 */
export function FilmProgress({ film }: { film: Film }) {
  const lang = useLang();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 20000);
    return () => window.clearInterval(timer);
  }, []);
  const stopped = isStopped(film);
  const eta = etaOf(film, now);
  const left =
    !eta
      ? t(film.step > 0 ? "film.estimating" : "film.wait", lang)
      : eta.kind === "longer"
        ? t("film.longer", lang)
        : eta.min >= 90
          ? fill(t("film.left.h", lang), { h: Math.round(eta.min / 6) / 10 })
          : fill(t("film.left", lang), { min: eta.min });
  return (
    <div aria-live="polite">
      {/* A stopped film shows no bar and no percent: a frozen "46%" says it is still moving. The reason is under it (ErrorNote). */}
      {!stopped && <div className="h-1.5 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={film.percent} aria-label={t("film.title", lang)}>
        <span
          className={`block h-full rounded-full transition-[width] duration-700 motion-reduce:transition-none ${stopped ? "bg-[#c2410c]" : "bg-brand-gradient"}`}
          style={{ width: `${Math.max(3, film.percent)}%` }}
        />
      </div>}
      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[13px]">
        <span className="font-medium text-ink">
          {stopped ? "" : `${film.percent}% · `}{plainStatus(film, lang)}
        </span>
        {!isFinished(film) && !stopped && <span className="text-muted">{left}</span>}
      </div>
    </div>
  );
}

/** The newest film of this device that is still being made, followed live. */
export function useRunningFilm(): Film | null {
  const [film, setFilm] = useState<Film | null>(null);
  useEffect(() => {
    let stop = false;
    let timer = 0;
    const tick = async () => {
      let found: Film | null = null;
      if (document.visibilityState === "visible") {
        for (const id of localFilmIds()) {
          const f = await loadFilm(id);
          if (stop) return;
          if (f && !isFinished(f) && !isStopped(f)) {
            found = f;
            break;
          }
        }
        if (stop) return;
        setFilm(found);
      }
      timer = window.setTimeout(tick, found ? 10000 : 30000);
    };
    void tick();
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, []);
  return film;
}

/** In the Create card, above the button: the film that is being made now. */
export function RunningStrip() {
  const film = useRunningFilm();
  const lang = useLang();
  if (!film) return null;
  return (
    <div className="mt-5 rounded-2xl border border-line bg-canvas/50 p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="line-clamp-2 min-w-0 text-[14.5px] font-medium text-ink">{film.title || t("film.title", lang)}</p>
        <a href={href.film(film.id)} className="inline-flex min-h-11 shrink-0 items-center gap-1 text-[13.5px] font-medium text-brand-ink">
          {t("films.open", lang)} <ArrowRightIcon size={14} />
        </a>
      </div>
      <div className="mt-1">
        <FilmProgress film={film} />
      </div>
    </div>
  );
}

export function StepBar({ film, compact = false }: { film: Film; compact?: boolean }) {
  const lang = useLang();
  const stopped = isStopped(film);
  return (
    <div className={compact ? "mt-2" : "mt-4"}>
      <ol className="flex items-center gap-1" aria-label={t("stage.1", lang)}>
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const done = i < film.step || (i === film.step && film.percent >= 100);
          const current = i === film.step && film.percent < 100;
          return (
            <li key={i} className="flex-1">
              <span
                className={`block h-1.5 rounded-full ${
                  done ? (stopped && i > film.step ? "bg-sunken" : "bg-brand-gradient") : current ? (stopped ? "bg-[#c2410c]" : "bg-brand/40") : "bg-sunken"
                }`}
              />
            </li>
          );
        })}
      </ol>
      <p className={`mt-2 ${compact ? "text-[12.5px]" : "text-[13.5px]"} ${stopped ? "text-[#c2410c]" : "text-muted"}`}>
        {film.step + 1 > 6 ? 6 : film.step + 1}/6 · {plainStatus(film, lang)}
      </p>
    </div>
  );
}

/* ==================================================================== */
/* My films                                                             */
/* ==================================================================== */

function FilmThumb({ film }: { film: Film }) {
  const src = film.cover ?? film.shots[0]?.src;
  if (src) {
    return <img src={src} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" />;
  }
  return (
    <span className="absolute inset-0 grid place-items-center bg-[#07070B]">
      <FoxMark className="size-12 opacity-90" glow />
    </span>
  );
}

function FilmCard({ film }: { film: Film }) {
  const t = useT();
  const lang = useLang();
  const ready = isFinished(film);
  const running = !ready && !isStopped(film);
  const { text: why, details } = humanReason(film.reason, lang);
  return (
    <li className={`${card} overflow-hidden`}>
      <a href={href.film(film.id)} className="group block focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/25">
        <div className={`relative w-full overflow-hidden bg-sunken ${film.cover || film.shots[0]?.src ? "aspect-video" : "aspect-[21/9] sm:aspect-video"}`}>
          <FilmThumb film={film} />
          {/* A thumbnail carries its own words: no badge over them. */}
          {!film.cover && (
            <span className="absolute left-3 top-3 inline-flex h-7 items-center gap-1.5 rounded-full bg-black/55 px-2.5 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-white backdrop-blur">
              {film.product === "voice" ? <MicIcon size={13} /> : <BulbIcon size={13} />}
              {film.product === "voice" ? t("films.voice") : t("films.idea")}
            </span>
          )}
        </div>
        <div className="p-4 sm:p-5">
          <p className="line-clamp-2 text-[16px] font-medium leading-snug text-ink group-hover:text-brand-ink sm:min-h-[2.7em]">
            {film.title || film.id.slice(0, 8)}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
            <StatusChip status={film.status} draft={film.draft} />
            <span>
              {film.at ? new Date(film.at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : t("films.notstarted")}
              {film.seconds ? ` · ${Math.round(film.seconds / 60)} min` : ""}
            </span>
          </div>
          {running && (
            <div className="mt-3">
              <FilmProgress film={film} />
            </div>
          )}
          {film.draft && <p className="mt-3 text-[13.5px] leading-relaxed text-ink-2">{t("film.draft.line")}</p>}
        </div>
      </a>
      {film.draft && film.reasons.length > 0 && (
        <div className="-mt-2 px-4 pb-4 sm:px-5">
          <DetailsList items={film.reasons.map((r) => (lang === "bn" ? r.bn : r.en))} max={2} />
        </div>
      )}
      {isStopped(film) && (
        <div className="-mt-1 px-4 pb-4 sm:px-5">
          <p className="text-[13.5px] leading-relaxed text-ink-2">{why}</p>
          {details && (
            <details className="mt-1">
              <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 text-[12.5px] text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
                {t("common.details")} <ChevronDownIcon size={14} className="transition-transform [details[open]>summary_&]:rotate-180" />
              </summary>
              <p className="mt-1 break-words rounded-xl bg-sunken px-3 py-2 text-[12px] leading-relaxed text-muted">{details}</p>
            </details>
          )}
        </div>
      )}
    </li>
  );
}

export function MyFilmsScreen() {
  const t = useT();
  const [films, setFilms] = useState<Film[] | null>(null);
  const [error, setError] = useState("");
  const [key, setKey] = useState("");

  useEffect(() => {
    setKey(readKey());
  }, []);

  const load = useCallback(async () => {
    try {
      const list = await loadFilms();
      setFilms(list);
      setError("");
    } catch {
      setFilms((now) => now ?? []);
      setError(t("common.offline"));
    }
  }, [t]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [load]);

  const today = useMemo(
    () => (films ?? []).filter((f) => f.at && new Date(f.at).toDateString() === new Date().toDateString()).length,
    [films],
  );

  return (
    <section className={`${container} relative z-10 pt-4 sm:pt-8`} aria-labelledby="films-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className={eyebrow}>{t("nav.films")}</p>
          <h1 id="films-title" className="mt-2 font-serif text-[34px] font-normal leading-[1.05] tracking-[-0.02em] text-ink sm:text-[46px]">
            {t("films.title")}
          </h1>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-2 sm:text-[16px]">{t("films.sub")}</p>
        </div>
        <div className="flex items-center gap-2">
          {today > 0 && <span className="text-[13px] text-muted">{fill(t("films.today"), { n: today })}</span>}
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-line-strong px-4 text-[14px] font-medium text-ink transition hover:border-ink/40"
          >
            {t("films.refresh")}
          </button>
        </div>
      </div>

      {!key && (
        <div className={`${card} mt-6 flex flex-wrap items-center justify-between gap-4 p-5`}>
          <p className="max-w-md text-[14.5px] leading-relaxed text-ink-2">{t("films.key")}</p>
          <a href={href.account} className="inline-flex h-11 items-center gap-2 rounded-full bg-brand-gradient px-5 text-[14px] font-semibold text-white shadow-cta">
            {t("films.keycta")} <ArrowRightIcon size={16} />
          </a>
        </div>
      )}

      {films === null ? (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label={t("films.loading")}>
          {[0, 1, 2].map((i) => (
            <li key={i} className={`${card} overflow-hidden`}>
              <div className="aspect-video w-full animate-pulse bg-sunken" />
              <div className="space-y-2 p-4">
                <div className="h-4 w-3/4 animate-pulse rounded-full bg-sunken" />
                <div className="h-3 w-1/2 animate-pulse rounded-full bg-sunken" />
              </div>
            </li>
          ))}
        </ul>
      ) : films.length === 0 ? (
        <div className={`${card} mt-6 flex flex-col items-center gap-4 p-10 text-center`}>
          <span className="grid size-14 place-items-center rounded-2xl bg-brand/10 text-brand-ink">
            <FilmIcon size={26} />
          </span>
          <p className="max-w-sm text-[17px] font-medium text-ink">{t("films.empty")}</p>
          <a href={href.create} className="inline-flex h-12 items-center gap-2 rounded-full bg-brand-gradient px-6 text-[15px] font-semibold text-white shadow-cta">
            <SparkleIcon size={18} /> {t("films.emptycta")}
          </a>
        </div>
      ) : (
        <>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {films.filter((f) => !isStopped(f)).map((film) => (
              <FilmCard key={film.id} film={film} />
            ))}
          </ul>
          {films.some((f) => isStopped(f)) && (
            <details className="mt-8">
              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 text-[15px] font-medium text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
                {fill(t("films.stoppedgroup"), { n: films.filter((f) => isStopped(f)).length })}
                <ChevronDownIcon size={16} className="transition-transform [details[open]>summary_&]:rotate-180" />
              </summary>
              <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {films.filter((f) => isStopped(f)).map((film) => (
                  <FilmCard key={film.id} film={film} />
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="mt-4 text-[14px] text-[#c2410c]">
          {error}
        </p>
      )}
    </section>
  );
}

/* ==================================================================== */
/* One film: watch it being born                                        */
/* ==================================================================== */

function Waveform({ active }: { active: boolean }) {
  return (
    <div className="flex h-24 items-center justify-center gap-1.5" aria-hidden="true">
      {Array.from({ length: 34 }).map((_, i) => (
        <span
          key={i}
          className={`w-[3px] rounded-full bg-white/80 ${active ? "motion-safe:animate-pulse" : "opacity-40"}`}
          style={{
            height: `${18 + Math.round(46 * Math.abs(Math.sin(i * 0.7)))}%`,
            animationDelay: `${(i % 9) * 90}ms`,
            animationDuration: `${900 + (i % 5) * 180}ms`,
          }}
        />
      ))}
    </div>
  );
}

function Frame({ film }: { film: Film }) {
  const t = useT();
  const lang = useLang();
  const ready = isFinished(film);

  if (ready && film.download) {
    return (
      <video
        controls
        preload="metadata"
        playsInline
        poster={film.cover ?? film.shots[0]?.src}
        src={film.download}
        className="absolute inset-0 size-full bg-black object-contain"
      >
        {t("film.filmnotready")}
      </video>
    );
  }

  if (ready) {
    return (
      <div className="absolute inset-0 grid place-items-center px-6 text-center">
        <div>
          <FoxMark className="mx-auto size-14" glow />
          <p className="mt-4 font-serif text-[24px] text-[#FAF8F3]">{film.draft ? t("chip.draft") : t("film.ready")}</p>
          {film.watch && (
            <a
              href={film.watch}
              target="_blank"
              rel="noopener"
              className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[14px] font-semibold text-[#07070B]"
            >
              <PlayIcon size={16} /> {t("film.play")}
            </a>
          )}
        </div>
      </div>
    );
  }

  if (film.shots.length > 0) {
    return (
      <div className="absolute inset-0 grid grid-cols-3 gap-1 p-1 sm:grid-cols-4">
        {film.shots.slice(0, 12).map((shot, i) => (
          <figure key={`${shot.src}-${i}`} className="relative overflow-hidden rounded-lg bg-white/5">
            <img src={shot.src} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
            {shot.caption && (
              <figcaption className="absolute inset-x-0 bottom-0 line-clamp-2 bg-gradient-to-t from-black/85 to-transparent px-1.5 pb-1 pt-4 text-[10.5px] leading-snug text-white/90">
                {shot.caption}
              </figcaption>
            )}
          </figure>
        ))}
      </div>
    );
  }

  return (
    <div className="absolute inset-0 grid place-items-center px-6 text-center">
      <div className="w-full max-w-lg">
        {film.step === 1 ? (
          <>
            <Waveform active />
            <p className="mt-2 text-[13px] uppercase tracking-[0.16em] text-white/60">{t("film.words")}</p>
          </>
        ) : (
          <FoxMark className="mx-auto size-12" glow />
        )}
        <p className="mt-4 text-[14px] font-medium text-white/85">{plainStatus(film, lang)}</p>
        {film.lines.length > 0 && (
          <ul className="mt-2 space-y-1 text-[13px] leading-relaxed text-white/60">
            {film.lines.slice(-3).map((line, i) => (
              <li key={`${line}-${i}`} className="line-clamp-1">
                {line}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function FilmScreen({ id }: { id: string }) {
  const t = useT();
  const lang = useLang();
  const [film, setFilm] = useState<Film | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [round, setRound] = useState(0);

  useEffect(() => {
    let stop = false;
    let timer = 0;
    const poll = async () => {
      const next = await loadFilm(id);
      if (stop) return;
      if (!next) {
        setMissing(true);
        return;
      }
      // The player keeps the link it has: a new one would start the film again while it is being watched.
      setFilm((now) => (now?.download && next.download && isFinished(now) ? { ...next, download: now.download } : next));
      if (next.status === "failed" || (isFinished(next) && !next.arriving)) return;
      timer = window.setTimeout(poll, isFinished(next) ? 20000 : 8000);
    };
    void poll();
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [id, round]);

  const retry = async () => {
    setBusy(true);
    setNote("");
    const result = await retryFilm(id);
    setBusy(false);
    if (result.ok) {
      setRound((n) => n + 1);
      const next = await loadFilm(id);
      if (next) setFilm(next);
      return;
    }
    setNote(result.error === "key" ? t("films.key") : result.error === "offline" ? t("common.offline") : String(result.error || t("common.offline")));
  };

  if (missing) {
    return (
      <section className={`${container} relative z-10 pt-6`}>
        <a href={href.films} className="text-[14px] font-medium text-brand-ink">
          ← {t("film.back")}
        </a>
        <p className={`${card} mt-4 p-8 text-[16px] text-ink-2`}>{t("film.missing")}</p>
      </section>
    );
  }

  if (!film) {
    return (
      <section className={`${container} relative z-10 pt-6`} aria-busy="true">
        <div className="h-5 w-32 animate-pulse rounded-full bg-sunken" />
        <div className="mt-4 aspect-video w-full animate-pulse rounded-[24px] bg-sunken" />
        <div className="mt-4 h-2 w-full animate-pulse rounded-full bg-sunken" />
      </section>
    );
  }

  const ready = isFinished(film);
  const stopped = isStopped(film);
  const headline = film.draft ? t("chip.draft") : ready ? t("film.ready") : stopped ? t("film.stopped") : t("film.title");

  return (
    <section className={`${container} relative z-10 pt-3 sm:pt-6`} aria-labelledby="film-title">
      <a href={href.films} className="inline-flex min-h-11 items-center gap-1.5 text-[14px] font-medium text-brand-ink">
        ← {t("film.back")}
      </a>
      <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12.5px] text-muted">
            {film.product === "voice" ? t("films.voice") : t("films.idea")}
            {film.at ? ` · ${new Date(film.at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}
          </p>
          <h1 id="film-title" className="mt-1.5 font-serif text-[27px] font-normal leading-[1.1] tracking-[-0.02em] text-ink sm:text-[38px]">
            {film.title || headline}
          </h1>
        </div>
        {ready && film.download && (
          <a
            href={film.download}
            className="inline-flex h-12 items-center gap-2 rounded-full bg-brand-gradient px-5 text-[15px] font-semibold text-white shadow-cta transition hover:brightness-110"
          >
            {film.draft ? t("film.draftdl") : t("film.download")}
          </a>
        )}
      </div>

      {/* The one big frame */}
      <div className="mt-4 overflow-hidden rounded-[22px] border border-line bg-[#07070B] shadow-card sm:rounded-[28px]">
        <div className="relative aspect-video w-full">
          <Frame film={film} />
          {!ready && (
            <span className="absolute left-3 top-3 inline-flex h-7 items-center gap-1.5 rounded-full bg-white/10 px-2.5 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-white backdrop-blur">
              <ClockIcon size={13} /> {t(stepKeys[film.step] ?? "stage.1", lang)}
            </span>
          )}
        </div>
      </div>

      {/* Player-style timeline: the same bar as in the Create card */}
      <div className="mt-4">
        <FilmProgress film={film} />
      </div>

      {film.stale && !ready && (
        <p role="status" className="mt-4 rounded-2xl border border-line bg-sunken px-4 py-3 text-[14px] leading-relaxed text-ink-2">
          {t("film.stale")}
        </p>
      )}

      {stopped && (
        <div className={`${card} mt-4 p-5`}>
          <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-[#c2410c]">{t("film.stopped")}</p>
          <ErrorNote raw={film.reason} className="mt-2 [&>p]:text-[15.5px] [&>p]:text-ink" />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {film.product === "voice" && (
              <button
                type="button"
                onClick={() => void retry()}
                disabled={busy}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-brand-gradient px-5 text-[15px] font-semibold text-white shadow-cta disabled:opacity-60"
              >
                {busy ? t("film.trying") : t("film.tryagain")}
              </button>
            )}
            {film.runUrl && (
              <a
                href={film.runUrl}
                target="_blank"
                rel="noopener"
                className="inline-flex h-12 items-center gap-1.5 rounded-full border border-line-strong px-5 text-[15px] font-medium text-ink transition hover:border-ink/40"
              >
                {t("film.details")} <ArrowUpRightIcon size={16} />
              </a>
            )}
          </div>
          {note && <ErrorNote raw={note} className="mt-3" />}
        </div>
      )}

      {film.draft && (
        <div className={`${card} mt-4 p-5`}>
          <p className="text-[15px] leading-relaxed text-ink">{t("film.draft.line")}</p>
          <DetailsList items={film.reasons.map((r) => (lang === "bn" ? r.bn : r.en))} max={2} />
        </div>
      )}

      {ready && (
        <>
          {film.score != null && (
            <div className={`${card} mt-4 flex items-center gap-3 p-5`}>
              <span className="grid size-12 place-items-center rounded-2xl bg-brand/10 font-serif text-[20px] text-brand-ink">{film.score.toFixed(1)}</span>
              <div>
                <p className="text-[15px] font-medium text-ink">{t("film.quality")}</p>
                <p className="text-[13px] text-muted">{film.score.toFixed(1)} / 10</p>
              </div>
            </div>
          )}
          {film.extras && <UploadPack extras={film.extras} delivery={film.delivery} />}
          <div className={`${card} mt-4 p-5`}>
            <p className="text-[15px] font-medium text-ink">{t("film.edit")}</p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2">{t("film.edithelp")}</p>
            <a
              href={`/studio/#${film.id}`}
              className="mt-3 inline-flex h-11 items-center gap-1.5 rounded-full border border-line-strong px-4 text-[14px] font-medium text-ink transition hover:border-ink/40"
            >
              {t("film.openstudio")} <ArrowUpRightIcon size={15} />
            </a>
          </div>
        </>
      )}
    </section>
  );
}

/* ==================================================================== */
/* Account                                                              */
/* ==================================================================== */

function applyTheme(next: "light" | "dark") {
  document.documentElement.dataset.theme = next;
  try {
    window.localStorage.setItem("zupona:theme", next);
  } catch {
    /* ignore */
  }
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", next === "dark" ? "#0C0C12" : "#FAF8F3"));
}

function currentTheme(): "light" | "dark" {
  const set = document.documentElement.dataset.theme;
  if (set === "dark" || set === "light") return set;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function AccountScreen() {
  const t = useT();
  const lang = useLang();
  const [saved, setSaved] = useState(false);
  const [draftKey, setDraftKey] = useState("");
  const [note, setNote] = useState("");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [health, setHealth] = useState<{ brain?: string; connected?: boolean } | null>(null);
  const [films, setFilms] = useState<Film[]>([]);
  const [hasKey, setHasKey] = useState(false);

  useEffect(() => {
    setSaved(Boolean(readKey()));
    setTheme(currentTheme());
    void loadFilms().then(setFilms).catch(() => setFilms([]));
    fetch("/api/health", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setHealth(d ? { brain: String(d.brain?.kind ?? d.brain?.model ?? ""), connected: Boolean(d.brain?.connected) } : null))
      .catch(() => setHealth(null));
  }, []);

  const today = films.filter((f) => f.at && new Date(f.at).toDateString() === new Date().toDateString()).length;
  const running = films.filter((f) => !isFinished(f) && !isStopped(f)).length;

  return (
    <section className={`${container} relative z-10 pt-4 sm:pt-8`} aria-labelledby="account-title">
      <p className={eyebrow}>{t("nav.account")}</p>
      <h1 id="account-title" className="mt-2 font-serif text-[34px] font-normal leading-[1.05] tracking-[-0.02em] text-ink sm:text-[46px]">
        {t("account.title")}
      </h1>
      <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-2">{t("account.sub")}</p>

      <div className="mt-7 grid gap-4 lg:grid-cols-2">
        {/* Studio key */}
        <div className={`${card} p-5 sm:p-6`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[16px] font-medium text-ink">{t("account.key")}</p>
              <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{t("account.key.what")}</p>
            </div>
            <span
              className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold ${
                saved ? "bg-brand/10 text-brand-ink" : "bg-sunken text-muted"
              }`}
            >
              {saved && <CheckIcon size={13} />}
              {saved ? t("account.key.on") : t("account.key.off")}
            </span>
          </div>
          {saved ? (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-canvas/50 px-4 font-mono text-[14px] tracking-[0.2em] text-ink-2">
                ••••••••••
              </span>
              <button
                type="button"
                onClick={() => {
                  saveKey("");
                  setSaved(false);
                  setHasKey(false);
                  setNote(t("account.key.removed"));
                }}
                className="inline-flex h-11 items-center rounded-full border border-line-strong px-4 text-[14px] font-medium text-ink transition hover:border-ink/40"
              >
                {t("account.key.remove")}
              </button>
            </div>
          ) : (
            <div className="mt-4">
              <label htmlFor="studio-key" className="sr-only">
                {t("account.key.paste")}
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  id="studio-key"
                  type="password"
                  autoComplete="current-password"
                  autoCapitalize="off"
                  spellCheck={false}
                  value={draftKey}
                  onChange={(e) => {
                    setDraftKey(e.target.value);
                    setNote("");
                  }}
                  placeholder={t("account.key.paste")}
                  className="h-12 min-w-0 flex-1 rounded-2xl border border-line-strong bg-canvas/50 px-4 text-[16px] text-ink outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/15"
                />
                <button
                  type="button"
                  onClick={() => {
                    const value = draftKey.trim();
                    if (!value) {
                      setNote(t("account.key.empty"));
                      return;
                    }
                    saveKey(value);
                    setDraftKey("");
                    setSaved(true);
                    setHasKey(true);
                    setNote(t("account.key.saved"));
                  }}
                  className="inline-flex h-12 items-center rounded-full bg-brand-gradient px-5 text-[15px] font-semibold text-white shadow-cta"
                >
                  {t("account.key.save")}
                </button>
              </div>
            </div>
          )}
          <p className="mt-3 text-[12.5px] text-muted">{t("account.key.never")}</p>
          {note && (
            <p role="status" className="mt-2 text-[13.5px] text-brand-ink">
              {note}
            </p>
          )}
        </div>

        {/* Language */}
        <div className={`${card} p-5 sm:p-6`}>
          <p className="text-[16px] font-medium text-ink">{t("account.lang")}</p>
          <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{t("account.lang.help")}</p>
          <div role="group" aria-label={t("account.lang")} className="mt-4 flex gap-2">
            {([
              ["en", "English"],
              ["bn", "বাংলা"],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={lang === id}
                onClick={() => setLang(id)}
                className={`inline-flex h-11 items-center rounded-full border px-5 text-[15px] font-medium transition ${
                  lang === id ? "border-transparent bg-brand-gradient text-white shadow-cta" : "border-line-strong text-ink-2 hover:border-ink/40 hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <p className="mt-6 text-[16px] font-medium text-ink">{t("account.theme")}</p>
          <div role="group" aria-label={t("account.theme")} className="mt-3 flex gap-2">
            {(["light", "dark"] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={theme === id}
                onClick={() => {
                  applyTheme(id);
                  setTheme(id);
                }}
                className={`inline-flex h-11 items-center rounded-full border px-5 text-[15px] font-medium transition ${
                  theme === id ? "border-transparent bg-brand-gradient text-white shadow-cta" : "border-line-strong text-ink-2 hover:border-ink/40 hover:text-ink"
                }`}
              >
                {id === "light" ? t("account.light") : t("account.dark")}
              </button>
            ))}
          </div>
        </div>

        {/* Today */}
        <div className={`${card} p-5 sm:p-6`}>
          <p className="text-[16px] font-medium text-ink">{t("account.today")}</p>
          <dl className="mt-4 grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-line bg-line">
            {[
              [t("account.today.films"), hasKey || films.length ? String(today) : "—"],
              [t("account.today.running"), hasKey || films.length ? String(running) : "—"],
              [t("account.today.brain"), health ? (health.connected ? t("account.today.on") : t("account.today.off")) : "—"],
            ].map(([label, value]) => (
              <div key={label} className="bg-surface p-3">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</dt>
                <dd className="mt-1 text-[15px] font-medium text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Tools: what only the old advanced studio had (28 Dec) */}
        <div className={`${card} flex flex-col justify-between gap-4 p-5 sm:p-6`}>
          <div>
            <p className="text-[16px] font-medium text-ink">{t("account.tools")}</p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{t("account.tools.what")}</p>
          </div>
          <a href={href.tools} className="inline-flex h-11 w-fit items-center gap-2 rounded-full border border-line-strong px-4 text-[14px] font-medium text-ink transition hover:border-ink/40">
            {t("account.tools.open")} <ArrowRightIcon size={15} />
          </a>
        </div>

        {/* Help */}
        <div className={`${card} flex flex-col justify-between gap-4 p-5 sm:p-6`}>
          <div>
            <p className="text-[16px] font-medium text-ink">{t("account.help")}</p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-muted">
              {t("faq.1.q")} · {t("faq.2.q")}
            </p>
          </div>
          <a href={href.guide} className="inline-flex h-11 w-fit items-center gap-2 rounded-full border border-line-strong px-4 text-[14px] font-medium text-ink transition hover:border-ink/40">
            {t("account.guide")} <ArrowRightIcon size={15} />
          </a>
        </div>
      </div>
    </section>
  );
}

/* ==================================================================== */
/* Guide: how it works + plain FAQ                                      */
/* ==================================================================== */

const STEPS = [
  { icon: <BulbIcon size={22} />, en: ["Bring an idea", "One line is enough."], bn: ["একটা আইডিয়া দিন", "এক লাইনই যথেষ্ট।"] },
  { icon: <LayersIcon size={22} />, en: ["We research and write", "Every claim keeps a source."], bn: ["রিসার্চ আর স্ক্রিপ্ট", "প্রতিটি দাবির সোর্স থাকে।"] },
  { icon: <FilmIcon size={22} />, en: ["Watch your film", "Real archive pictures under your narration."], bn: ["ফিল্ম দেখুন", "আপনার নারেশনের নিচে আসল আর্কাইভ ছবি।"] },
];

export function HowItWorks({ compact = false }: { compact?: boolean } = {}) {
  const lang = useLang();
  return (
    <section id="how" aria-labelledby="how-title" className={`${container} relative z-10 mt-20 scroll-mt-6 sm:mt-28`}>
      <p className={eyebrow}>{lang === "bn" ? "যেভাবে কাজ করে" : "How it works"}</p>
      <h2 id="how-title" className="mt-3 max-w-2xl text-balance font-serif text-[32px] font-normal leading-[1.06] tracking-[-0.015em] text-ink sm:text-[44px]">
        {lang === "bn" ? "একটা বাক্য থেকে তৈরি ফিল্ম" : "From one sentence to a film"}
      </h2>
      <ol className="mt-8 grid gap-6 md:grid-cols-3 md:gap-8">
        {STEPS.map((s, i) => {
          const [title, text] = lang === "bn" ? s.bn : s.en;
          return compact ? (
            <li key={title} className="flex gap-4 border-t border-line pt-5">
              <span className="font-serif text-[36px] italic leading-none text-brand-ink" aria-hidden="true">{i + 1}</span>
              <div>
                <h3 className="font-serif text-[22px] font-normal leading-tight text-ink">{title}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">{text}</p>
              </div>
            </li>
          ) : (
            <li key={title} className={`${card} p-6 sm:p-7`}>
              <div className="flex items-center justify-between">
                <span className="grid size-12 place-items-center rounded-2xl bg-brand/10 text-brand-ink">{s.icon}</span>
                <span className="font-serif text-[40px] italic leading-none text-line-strong">{i + 1}</span>
              </div>
              <h3 className="mt-8 font-serif text-[25px] font-normal leading-tight text-ink">{title}</h3>
              <p className="mt-2.5 text-[15px] leading-relaxed text-ink-2">{text}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function GuideScreen() {
  const t = useT();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <>
      <section className={`${container} relative z-10 pt-4 sm:pt-8`} aria-labelledby="guide-title">
        <p className={eyebrow}>{t("nav.guide")}</p>
        <h1 id="guide-title" className="mt-2 font-serif text-[34px] font-normal leading-[1.05] tracking-[-0.02em] text-ink sm:text-[46px]">
          {t("guide.title")}
        </h1>
        <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-2">{t("guide.sub")}</p>
      </section>
      <HowItWorks />
      <section className={`${container} relative z-10 mt-14`} aria-labelledby="faq-title">
        <h2 id="faq-title" className="text-balance font-serif text-[28px] font-normal leading-tight text-ink sm:text-[38px]">
          {t("guide.faq")}
        </h2>
        <ul className="mt-6 divide-y divide-line overflow-hidden rounded-[26px] border border-line bg-surface">
          {[1, 2, 3, 4, 5, 6, 7].map((n, i) => {
            const on = open === i;
            return (
              <li key={n}>
                <button
                  type="button"
                  aria-expanded={on}
                  onClick={() => setOpen(on ? null : i)}
                  className="flex min-h-[56px] w-full items-center justify-between gap-4 px-5 py-4 text-left"
                >
                  <span className="text-[15.5px] font-medium text-ink">{t(`faq.${n}.q`)}</span>
                  <ChevronDownIcon size={18} className={`shrink-0 text-muted transition-transform ${on ? "rotate-180" : ""}`} />
                </button>
                {on && <p className="px-5 pb-5 text-[14.5px] leading-relaxed text-ink-2">{t(`faq.${n}.a`)}</p>}
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

/* ==================================================================== */
/* 404                                                                  */
/* ==================================================================== */

export function NotFoundScreen() {
  const t = useT();
  return (
    <section className={`${container} relative z-10 py-16 text-center sm:py-24`} aria-labelledby="nf-title">
      <FoxMark className="mx-auto size-14" glow />
      <h1 id="nf-title" className="mt-6 font-serif text-[32px] font-normal leading-tight text-ink sm:text-[44px]">
        {t("404.title")}
      </h1>
      <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-ink-2">{t("404.body")}</p>
      <a href={href.home} className="mt-7 inline-flex h-12 items-center gap-2 rounded-full bg-brand-gradient px-6 text-[15px] font-semibold text-white shadow-cta">
        {t("404.home")} <ArrowRightIcon size={16} />
      </a>
    </section>
  );
}

/* ==================================================================== */
/* Library                                                              */
/* ==================================================================== */

export function LibraryScreen({ children, panel }: { children: ReactNode; panel?: ReactNode }) {
  const t = useT();
  return (
    <>
      {/* Voice: the script-to-voice panel comes first; the Library keeps its content below it, under its own heading. */}
      <section className={`${container} relative z-10 pt-4 sm:pt-8`} aria-labelledby="voice-screen-title">
        <div className="mx-auto w-full max-w-[44rem]">
          <p className={eyebrow}>{t("nav.voice")}</p>
          <h1 id="voice-screen-title" className="mt-2 font-serif text-[34px] font-normal leading-[1.05] tracking-[-0.02em] text-ink sm:text-[46px]">
            {t("voice.title")}
          </h1>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-2 sm:text-[16px]">{t("voice.sub")}</p>
          <div className="mt-6 rounded-[28px] border border-line bg-surface p-5 shadow-card sm:mt-8 sm:p-8">{panel}</div>
        </div>
      </section>
      <section className={`${container} relative z-10 -mb-12 mt-14 sm:-mb-16 sm:mt-20`} aria-labelledby="library-screen-title">
        <div className="border-t border-line pt-10 sm:pt-12">
          <h2 id="library-screen-title" className="font-serif text-[30px] font-normal leading-[1.05] tracking-[-0.02em] text-ink sm:text-[38px]">
            {t("library.title")}
          </h2>
        </div>
      </section>
      {children}
    </>
  );
}
