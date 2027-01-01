import { useCallback, useEffect, useRef, useState } from "react";
import { CheckIcon, DownloadIcon, FilmIcon, PauseIcon, PlayIcon, WaveformIcon } from "./icons";
import { KEY_STORE, KEY_WRONG, KeyDialog, readStore, writeStore } from "./voice-film";
import { fill, t, useLang } from "./i18n";
import { STUDIO_VOICE_IDS, TEXT_VOICE_LIBRARY as VOICE_LIBRARY } from "../engine/src/voice-library.mjs";

/**
 * Text → Voice (the landing page's third mode, 18 Dec 2026): paste a script, pick the studio's Female or Male
 * narrator, press one button, get the voice as an MP3. The studio makes it on a free GitHub machine with the
 * selected free narrator (worker/tts-api.mjs, .github/workflows/narrate-text.yml). Behind the studio key,
 * asked once, like the voiceover films. "Make the film from this voice" hands the MP3 to Voiceover mode.
 */

const TEXT_STORE = "zupona:tts-text";
const NARRATOR_STORE = "zupona:tts-narrator";
const STYLE_STORE = "zupona:tts-style";
const JOB_STORE = "zupona:tts-job";
const MAX_WORDS = 6000;
const WORDS_PER_SECOND = 2.4;
type Gender = "female" | "male";
const GENDERS: Gender[] = ["female", "male"];
const ALLROUNDER_IDS = new Set(["zupona-narrator-jisan", "zupona-narrator-rim"]);
const STYLES = ["conversation", "explain", "news", "story", "promotion"] as const;
type Style = (typeof STYLES)[number];
const isStyle = (v: string): v is Style => STYLES.some((s) => s === v);
const ALL_VOICES = [...VOICE_LIBRARY.female, ...VOICE_LIBRARY.male];
const topOf = (g: Gender) => VOICE_LIBRARY[g][0].id;
const genderOf = (id: string): Gender => (VOICE_LIBRARY.male.some((v) => v.id === id) ? "male" : "female");

type Job = { id: string; narrator?: string; status: "queued" | "running" | "done" | "failed"; seconds: number | null; message: { en: string; bn: string }; estimateSeconds: number; createdAt: string };
export type TtsVoice = { name: string; size: number; seconds: number; url: string; source: "upload"; ttsId?: string };

const eyebrowStep = "grid size-6 shrink-0 place-items-center rounded-full bg-brand/10 text-[12px] font-semibold text-brand-ink";

function store(key: string, value?: string) {
  try {
    if (value === undefined) return window.localStorage.getItem(key) ?? "";
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
  } catch {
    /* private window: nothing is remembered */
  }
  return "";
}

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** "3 min", "1 h 05 min" for a read of this many seconds. */
function minutesText(seconds: number, lang: "en" | "bn") {
  if (seconds < 45) return t("tts.lessThanMinute", lang);
  const m = Math.max(1, Math.round(seconds / 60));
  return fill(t("tts.about", lang), { m });
}

/** The machine needs about 3 minutes to start, then reads at roughly 4 to 10 times real time. */
function waitRange(seconds: number, slow = false) {
  // The studio voices, measured on GitHub's machines 25 Dec 2026: 5 minutes to get ready, then 3 to 9 minutes of work for a minute of voice, by the machine.
  if (slow) return `${Math.round(5 + seconds / 60 * 3)}–${Math.ceil(8 + seconds / 60 * 9)} min`;
  const lo = Math.max(2, Math.round(2.5 + seconds / 60 / 10));
  const hi = Math.max(lo + 2, Math.round(4 + seconds / 60 / 3));
  return `${lo}–${hi} min`;
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function TextVoicePanel({ onUseVoice }: { onUseVoice: (v: TtsVoice) => void }) {
  const lang = useLang();
  const [text, setText] = useState("");
  const [narrator, setNarrator] = useState<string>(topOf("male"));
  const [style, setStyle] = useState<Style>("conversation");
  const [gender, setGender] = useState<Gender>("male");
  const [job, setJob] = useState<Job | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [previewing, setPreviewing] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [dialog, setDialog] = useState({ open: false, error: "" });
  const resolver = useRef<((k: string) => void) | null>(null);
  const previewRef = useRef<HTMLAudioElement | null>(null);
  const blobRef = useRef<Blob | null>(null);

  // What was typed and chosen is kept on this device (a convenience only; the page works without it).
  useEffect(() => {
    setText(store(TEXT_STORE).slice(0, 60000));
    const n = store(NARRATOR_STORE);
    const savedStyle = store(STYLE_STORE);
    if (isStyle(savedStyle)) setStyle(savedStyle);
    if (ALL_VOICES.some((x) => x.id === n)) {
      setNarrator(n);
      setGender(genderOf(n));
    }
  }, []);
  useEffect(() => {
    store(TEXT_STORE, text);
  }, [text]);
  useEffect(() => {
    store(NARRATOR_STORE, narrator);
  }, [narrator]);
  useEffect(() => {
    store(STYLE_STORE, style);
  }, [style]);
  useEffect(
    () => () => {
      previewRef.current?.pause();
    },
    [],
  );

  const askKey = (err = "") =>
    new Promise<string>((resolve) => {
      resolver.current = resolve;
      setDialog({ open: true, error: err });
    });
  const answer = (k: string) => {
    setDialog({ open: false, error: "" });
    resolver.current?.(k);
    resolver.current = null;
  };
  /** Runs a request with the saved studio key; asks for it when missing or wrong (401). */
  const withKey = useCallback(async (run: (key: string) => Promise<Response>) => {
    let k = readStore(KEY_STORE);
    let err = "";
    for (let i = 0; i < 3; i += 1) {
      if (!k) {
        k = await askKey(err);
        if (!k) return null;
      }
      const res = await run(k);
      if (res.status !== 401) {
        writeStore(KEY_STORE, k);
        return res;
      }
      writeStore(KEY_STORE, "");
      k = "";
      err = KEY_WRONG;
    }
    return null;
  }, []);

  const words = wordCount(text);
  const seconds = words / WORDS_PER_SECOND;
  const tooLong = words > MAX_WORDS;
  const active = job && (job.status === "queued" || job.status === "running");

  // Follow a voice that is being made (also after a reload: the id is kept on this device).
  useEffect(() => {
    const saved = store(JOB_STORE);
    if (saved && !job && readStore(KEY_STORE)) setJob({ id: saved, status: "queued", seconds: null, message: { en: "", bn: "" }, estimateSeconds: 0, createdAt: new Date().toISOString() });
  }, []);
  useEffect(() => {
    if (!job || job.status === "failed" || (job.status === "done" && audioUrl)) return;
    let stop = false;
    const tick = async () => {
      try {
        const key = readStore(KEY_STORE);
        if (!key) return;
        const res = await fetch(`/api/tts/${job.id}`, { cache: "no-store", headers: { authorization: `Bearer ${key}` } });
        if (stop) return;
        if (res.status === 404) {
          store(JOB_STORE, "");
          setJob(null);
          return;
        }
        if (!res.ok) return;
        const next = (await res.json()) as Job;
        if (next.status === "done") {
          const audio = await fetch(`/api/tts/${job.id}/audio`, { headers: { authorization: `Bearer ${key}` } });
          if (!audio.ok || stop) return;
          const blob = await audio.blob();
          if (stop) return;
          blobRef.current = blob;
          setAudioUrl(URL.createObjectURL(blob));
        }
        setJob(next);
        if (next.status === "failed") store(JOB_STORE, "");
      } catch {
        /* a dropped connection: the next tick tries again */
      }
    };
    void tick();
    const timer = window.setInterval(() => {
      setNow(Date.now());
      void tick();
    }, 4000);
    const clockTimer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      stop = true;
      window.clearInterval(timer);
      window.clearInterval(clockTimer);
    };
  }, [job?.id, job?.status, audioUrl]);
  useEffect(() => () => void (audioUrl && URL.revokeObjectURL(audioUrl)), [audioUrl]);

  const reset = () => {
    store(JOB_STORE, "");
    setJob(null);
    setAudioUrl("");
    blobRef.current = null;
    setError("");
  };

  const make = async () => {
    setError("");
    if (!words) {
      setError(t("tts.noText", lang));
      return;
    }
    if (tooLong) return;
    previewRef.current?.pause();
    setPreviewing("");
    setBusy(true);
    try {
      const res = await withKey((k) => fetch("/api/tts", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${k}` }, body: JSON.stringify({ text, narrator, ...(ALLROUNDER_IDS.has(narrator) ? { style } : {}) }) }));
      if (!res) return;
      const data = (await res.json().catch(() => null)) as (Job & { error?: string; message?: { en: string; bn: string } }) | null;
      if (!data || !res.ok) {
        setError(data?.message?.[lang] ?? data?.error ?? t("tts.offline", lang));
        return;
      }
      store(JOB_STORE, data.id);
      setAudioUrl("");
      setJob(data);
    } catch {
      setError(t("tts.offline", lang));
    } finally {
      setBusy(false);
    }
  };

  const togglePreview = (id: string, src: string) => {
    if (previewing === id) {
      previewRef.current?.pause();
      setPreviewing("");
      return;
    }
    previewRef.current?.pause();
    const a = new Audio(src);
    a.onended = () => setPreviewing("");
    a.onerror = () => setPreviewing("");
    previewRef.current = a;
    setPreviewing(id);
    a.play().catch(() => setPreviewing(""));
  };

  const fileName = () => {
    const slug = text.trim().split(/\s+/).slice(0, 5).join("-").toLowerCase().replace(/[^a-z0-9-]+/g, "").replace(/-+/g, "-").replace(/^-|-$/g, "");
    return `${slug || "zupona-voice"}.mp3`;
  };

  const useForFilm = () => {
    const blob = blobRef.current;
    if (!blob || !job) return;
    onUseVoice({ name: fileName(), size: blob.size, seconds: job.seconds ?? Math.round(seconds), url: URL.createObjectURL(blob), source: "upload", ttsId: job.id });
  };

  const startedAt = job ? Date.parse(job.createdAt) : NaN;
  const showResult = job && !active && job.status !== "failed" && audioUrl;
  const showFailed = job && job.status === "failed";

  return (
    <div id="panel-tts">
      <KeyDialog open={dialog.open} error={dialog.error} onSubmit={answer} onCancel={() => answer("")} />

      {/* 1. The script */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <label htmlFor="tts-text" className="flex items-center gap-2 text-[17px] font-medium text-ink">
          <span aria-hidden="true" className={eyebrowStep}>1</span>
          {t("tts.script", lang)}
        </label>
        <span className={`text-[13px] tabular-nums ${tooLong ? "font-medium text-[#c2410c]" : "text-muted"}`} aria-live="polite">
          {words.toLocaleString()} {t("tts.words", lang)}
          {words > 0 && <> · {minutesText(seconds, lang)}</>}
        </span>
      </div>
      <div className="mt-3 rounded-2xl border border-line-strong bg-canvas/50 transition focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15">
        <textarea
          id="tts-text"
          value={text}
          rows={8}
          disabled={!!active}
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError("");
          }}
          placeholder={t("tts.placeholder", lang)}
          className="block max-h-[420px] min-h-[200px] w-full resize-y bg-transparent px-4 py-3.5 text-[16px] leading-relaxed text-ink outline-none placeholder:text-muted disabled:opacity-60 sm:min-h-[240px]"
        />
      </div>

      {/* 2. The voice: only the voices of TEXT_VOICE_LIBRARY (25 Dec 2026; Zoey added 27 Dec) */}
      <div className="mt-7 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 sm:mt-8">
        <p id="tts-voice-label" className="flex items-center gap-2 text-[17px] font-medium text-ink">
          <span aria-hidden="true" className={eyebrowStep}>2</span>
          {t("tts.voice", lang)}
        </p>
        <div role="tablist" aria-label={t("tts.voice", lang)} className="grid grid-cols-2 rounded-full bg-sunken p-1">
          {GENDERS.map((g) => (
            <button
              key={g}
              type="button"
              role="tab"
              id={`tts-tab-${g}`}
              aria-selected={gender === g}
              aria-controls="tts-voices"
              disabled={!!active}
              onClick={() => {
                setGender(g);
                if (genderOf(narrator) !== g) setNarrator(topOf(g));
              }}
              className={`h-10 min-w-[104px] rounded-full px-5 text-[15px] font-medium transition ${gender === g ? "bg-surface text-ink shadow-card" : "text-muted hover:text-ink"}`}
            >
              {t(g === "female" ? "tts.female" : "tts.male", lang)}
            </button>
          ))}
        </div>
      </div>
      <div id="tts-voices" role="radiogroup" aria-labelledby="tts-voice-label" className="mt-4 grid grid-cols-1 gap-2.5">
        {/* Two short lines a voice (the owner's order, 31 Dec 2026): the name; then rank and tone, and the kind of film it suits small in the right corner. */}
        {VOICE_LIBRARY[gender].map((v) => {
          const on = narrator === v.id;
          const playing = previewing === v.id;
          return (
            <div
              key={v.id}
              className={`relative rounded-2xl border transition ${on ? "border-brand bg-brand/5 ring-4 ring-brand/15" : "border-line-strong bg-canvas/50 hover:border-ink/40"}`}
            >
              <button
                type="button"
                role="radio"
                aria-checked={on}
                disabled={!!active}
                onClick={() => setNarrator(v.id)}
                title={v.character[lang]}
                className="flex w-full items-center gap-2.5 rounded-2xl p-3 text-left outline-none focus-visible:ring-4 focus-visible:ring-brand/25 disabled:cursor-default sm:gap-4 sm:px-4"
              >
                <span className={`grid size-9 shrink-0 place-items-center rounded-full text-[14px] font-semibold sm:size-11 ${on ? "bg-brand-gradient text-white shadow-cta" : "bg-sunken text-ink-2"}`}>
                  {on ? <CheckIcon size={17} /> : v.name[0]}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex min-h-8 items-center pr-11 text-[16px] font-semibold leading-tight text-ink sm:pr-32">{v.name}</span>
                  <span className="mt-1 flex items-center gap-2 text-[12px] leading-none">
                    <span
                      title={fill(t(v.rank === 1 ? "tts.recommendedTip" : "tts.rankTip", lang), { n: v.rank })}
                      className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-semibold ${v.rank === 1 ? "bg-brand/10 text-brand-ink" : "bg-sunken text-muted"}`}
                    >
                      {fill(t("tts.top", lang), { n: v.rank })}
                    </span>
                    {v.tone && <span className="shrink-0 text-muted">{v.tone[lang]}</span>}
                    {v.niche && <span className="ml-auto truncate py-0.5 font-medium text-brand-ink">{v.niche[lang]}</span>}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => togglePreview(v.id, `/voices/${v.id}.mp3`)}
                aria-label={`${playing ? t("tts.previewStop", lang) : t("tts.preview", lang)}: ${v.name}`}
                aria-pressed={playing}
                className="group absolute right-1.5 top-1.5 grid size-11 place-items-center text-ink-2 outline-none hover:text-ink sm:right-4 sm:w-auto"
              >
                <span className="inline-flex size-9 items-center justify-center gap-2 rounded-full border border-line-strong text-[13px] font-medium transition group-hover:border-ink/40 group-focus-visible:ring-4 group-focus-visible:ring-brand/25 sm:w-auto sm:px-3.5">
                  {playing ? <PauseIcon size={15} /> : <PlayIcon size={15} />}
                  <span className="hidden sm:inline">{playing ? t("tts.previewStop", lang) : t("tts.preview", lang)}</span>
                </span>
              </button>
            </div>
          );
        })}
      </div>
      <p className="mt-3 px-1 text-[13px] leading-relaxed text-muted">{t("tts.rankNote", lang)}</p>

      {ALLROUNDER_IDS.has(narrator) && (
        <div className="mt-5">
          <label htmlFor="tts-style" className="block text-[15px] font-medium text-ink">
            {t("tts.style", lang)}
          </label>
          <select
            id="tts-style"
            value={style}
            disabled={!!active || busy}
            onChange={(event) => {
              if (isStyle(event.target.value)) setStyle(event.target.value);
            }}
            className="mt-2 block h-12 w-full rounded-xl border border-line-strong bg-surface px-3 text-[15px] text-ink focus-visible:ring-4 focus-visible:ring-brand/25 disabled:opacity-60"
          >
            {STYLES.map((value) => (
              <option key={value} value={value}>{t(`tts.style.${value}`, lang)}</option>
            ))}
          </select>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">{t("tts.styleHint", lang)}</p>
        </div>
      )}

      {/* The one button */}
      {error && (
        <p role="alert" className="mt-4 rounded-2xl bg-brand/10 px-4 py-3 text-[14px] leading-relaxed text-ink">
          {error}
        </p>
      )}
      {tooLong && (
        <p role="alert" className="mt-4 text-[14px] text-[#c2410c]">
          {fill(t("tts.tooLong", lang), { n: words.toLocaleString(), max: MAX_WORDS.toLocaleString() })}
        </p>
      )}
      {!active && !showResult && (
        <>
          <button
            type="button"
            onClick={make}
            disabled={busy || tooLong}
            className="group relative mt-5 flex h-[56px] w-full items-center justify-center overflow-hidden rounded-2xl bg-brand-gradient px-4 text-white shadow-cta transition hover:brightness-110 active:scale-[0.992] disabled:opacity-60"
          >
            <span className="flex items-center gap-2.5 text-[16px] font-semibold sm:text-[17px]">
              <WaveformIcon size={20} />
              {busy ? "…" : showFailed ? t("tts.tryAgain", lang) : t("tts.make", lang)}
            </span>
          </button>
          <p className="mt-3 text-center text-[13px] text-muted">{t("tts.free", lang)}</p>
        </>
      )}

      {/* Progress */}
      {active && (
        <div role="status" aria-live="polite" className="mt-5 rounded-2xl bg-sunken p-4 sm:p-5">
          <p className="flex items-center gap-2.5 text-[16px] font-medium text-ink">
            <span className="inline-block size-2.5 shrink-0 animate-pulse rounded-full bg-brand" />
            {job.message[lang] || t("tts.working", lang)}
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
            <div className="h-full w-1/3 animate-pulse rounded-full bg-brand-gradient" />
          </div>
          <p className="mt-3 text-[14px] leading-relaxed text-ink-2">
            {Number.isFinite(startedAt) && <>{fill(t("tts.workingFor", lang), { t: clock(now - startedAt) })} </>}
            {fill(t("tts.usually", lang), { range: waitRange(job.estimateSeconds || seconds, STUDIO_VOICE_IDS.includes(job.narrator)) })}
          </p>
        </div>
      )}

      {showFailed && (
        <p role="alert" className="mt-5 rounded-2xl bg-brand/10 px-4 py-3 text-[14px] leading-relaxed text-ink">
          <span className="block font-medium">{t("tts.stopped", lang)}</span>
          {job.message[lang]}
        </p>
      )}

      {/* The voice */}
      {showResult && (
        <div className="mt-5 rounded-2xl border border-line bg-sunken p-4 sm:p-5">
          <p className="flex items-center gap-2 text-[16px] font-medium text-ink">
            <CheckIcon size={18} className="shrink-0 text-brand-ink" />
            {t("tts.ready", lang)}
            {job.seconds ? <span className="text-[14px] font-normal tabular-nums text-muted">{clock((job.seconds ?? 0) * 1000)}</span> : null}
          </p>
          <audio controls src={audioUrl} preload="metadata" aria-label={t("tts.player", lang)} className="mt-3 h-12 w-full" />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <a
              href={audioUrl}
              download={fileName()}
              className="inline-flex h-[52px] items-center justify-center gap-2.5 rounded-2xl border border-line-strong bg-surface text-[15px] font-semibold text-ink transition hover:border-ink/40"
            >
              <DownloadIcon size={19} />
              {t("tts.download", lang)}
            </a>
            <button
              type="button"
              onClick={useForFilm}
              className="inline-flex h-[52px] items-center justify-center gap-2.5 rounded-2xl bg-brand-gradient px-3 text-[15px] font-semibold text-white shadow-cta transition hover:brightness-110 active:scale-[0.992]"
            >
              <FilmIcon size={19} />
              {t("tts.film", lang)}
            </button>
          </div>
          <button type="button" onClick={reset} className="mt-3 h-11 w-full rounded-full text-[14px] font-medium text-muted transition hover:text-ink">
            {t("tts.again", lang)}
          </button>
        </div>
      )}
    </div>
  );
}
