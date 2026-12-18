import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode, type RefObject } from "react";
import {
  AGES,
  CATEGORIES,
  DURATION_CHIPS,
  DURATION_PRESETS,
  INSPIRATIONS,
  MAX_MINUTES,
  MIN_MINUTES,
  MUSIC,
  SHOW_PREVIEW_AND_GALLERY,
  STYLES,
  estimateCredits,
  CREDIT_NOTE,
  findOption,
  formatClock,
  formatRuntime,
  planChapters,
  stepMinutes,
  suggestCategory,
  workingTitle,
  type AgeId,
  type CategoryId,
  type Chapter,
  type Mode,
  type MusicId,
  type StyleId,
} from "./data";
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  BulbIcon,
  CategoryIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ClockIcon,
  CloseIcon,
  CompassIcon,
  CopyIcon,
  FilmIcon,
  HomeIcon,
  LayersIcon,
  MicIcon,
  MinusIcon,
  MoonIcon,
  MusicIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  RecordIcon,
  SparkleIcon,
  ImageIcon,
  StopIcon,
  SunIcon,
  UploadIcon,
  UserIcon,
  UsersIcon,
  WandIcon,
  WaveformIcon,
} from "./icons";
import { FoxMark, HeroMountains, PosterArt } from "./art";
import { Select } from "./select";
import { Library } from "./library";
import { VoiceFilm } from "./voice-film";
import { TextVoicePanel } from "./text-voice";
import { href, useRoute, type Route } from "./routes";
import { readLang, t, useLang } from "./i18n";
import { AccountScreen, FilmScreen, GuideScreen, HowItWorks, LibraryScreen, MyFilmsScreen, NotFoundScreen, RunningStrip } from "./screens";

const DRAFT_KEY = "zupona:studio-draft:v1";
const THEME_KEY = "zupona:theme";
const IDEA_MAX = 500;
const MAX_AUDIO_BYTES = 200 * 1024 * 1024;
const PREVIEW_SECONDS = 12;

const container = "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8";
const eyebrow = "text-[12px] font-semibold uppercase tracking-[0.16em] text-brand-ink";

type Voice = { name: string; size: number; seconds: number; url: string; source: "upload" | "record" };

type Draft = {
  mode: Mode;
  idea: string;
  minutes: number;
  motionLevel?: string;
  category: CategoryId;
  age: AgeId;
  style: StyleId;
  music: MusicId;
  topic: string;
  /** true once the visitor picks an idea system by hand; until then it follows the idea's words */
  categoryLocked: boolean;
};

const DEFAULT_DRAFT: Draft = {
  mode: "idea",
  idea: "",
  minutes: 8,
  category: "engineering",
  age: "all",
  style: "cinematic",
  music: "epic",
  topic: "",
  categoryLocked: false,
};

function readDraft(): Partial<Draft> {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return {};
    const saved = JSON.parse(raw) as Partial<Record<keyof Draft, unknown>>;
    const pick = <T extends string>(value: unknown, allowed: { id: T }[]) =>
      allowed.some((o) => o.id === value) ? (value as T) : undefined;
    const out: Partial<Draft> = {};
    if (saved.mode === "idea" || saved.mode === "voice" || saved.mode === "tts") out.mode = saved.mode;
    if (typeof saved.idea === "string") out.idea = saved.idea.slice(0, IDEA_MAX);
    if (typeof saved.topic === "string") out.topic = saved.topic.slice(0, 140);
    if (typeof saved.minutes === "number" && Number.isFinite(saved.minutes))
      out.minutes = Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, Math.round(saved.minutes)));
    out.category = pick(saved.category, CATEGORIES);
    if (typeof saved.categoryLocked === "boolean") out.categoryLocked = saved.categoryLocked;
    out.age = pick(saved.age, AGES);
    out.style = pick(saved.style, STYLES);
    out.music = pick(saved.music, MUSIC);
    return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as Partial<Draft>;
  } catch {
    return {};
  }
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function stripExtension(name: string) {
  return name.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_-]+/g, " ");
}

/* ================================================================== */
/* Page                                                                */
/* ================================================================== */

export default function Landing() {
  const route = useRoute();
  const lang = useLang();
  const [draft, setDraft] = useState<Draft>(DEFAULT_DRAFT);
  const [ready, setReady] = useState(false);
  const [voice, setVoice] = useState<Voice | null>(null);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState(false);
  const [briefOpen, setBriefOpen] = useState(false);
  const ideaRef = useRef<HTMLTextAreaElement>(null);

  // The saved language is read after hydration, so the first paint matches the server.
  useEffect(() => {
    readLang();
  }, []);

  const update = useCallback(<K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
  }, []);

  // Restore the saved draft after hydration, then keep saving it.
  useEffect(() => {
    setDraft((d) => ({ ...d, ...readDraft() }));
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      /* storage can be unavailable (private mode); the page still works */
    }
  }, [draft, ready]);

  // The idea system follows what the idea is about until the visitor picks one by hand.
  useEffect(() => {
    if (!ready || draft.categoryLocked || draft.mode !== "idea") return;
    const suggested = suggestCategory(draft.idea);
    if (suggested && suggested !== draft.category) update("category", suggested);
  }, [ready, draft.idea, draft.mode, draft.categoryLocked, draft.category, update]);

  const category = findOption(CATEGORIES, draft.category);
  const voiceLocked = draft.mode === "voice" && voice !== null;
  const totalSeconds = voiceLocked ? voice.seconds : draft.minutes * 60;
  const billedMinutes = Math.max(1, Math.ceil(totalSeconds / 60));
  const credits = estimateCredits(billedMinutes);
  const chapters = useMemo(() => planChapters(totalSeconds), [totalSeconds]);

  const userText = draft.mode === "idea" ? draft.idea : draft.topic || (voice ? stripExtension(voice.name) : "");
  const hasOwnTitle = workingTitle(userText) !== "";
  const title = hasOwnTitle ? workingTitle(userText) : category.title;
  const subtitle = hasOwnTitle
    ? `${findOption(STYLES, draft.style).label} · ${findOption(MUSIC, draft.music).label}`
    : category.subtitle;

  const loadIdea = (id: CategoryId) => {
    const pick = findOption(CATEGORIES, id);
    setDraft((d) => ({ ...d, mode: "idea", category: id, idea: pick.idea }));
    setError("");
    const studio = document.getElementById("studio");
    studio?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    window.setTimeout(() => ideaRef.current?.focus({ preventScroll: true }), 450);
    setFlash(true);
    window.setTimeout(() => setFlash(false), 1400);
  };

  const create = () => {
    if (draft.mode === "idea" && draft.idea.trim().length < 12) {
      setError("Tell us a little more about your idea. One sentence with an angle (a question, a claim or a number) is plenty.");
      ideaRef.current?.focus();
      return;
    }
    if (draft.mode === "voice" && !voice) {
      setError("Add your narration first: upload an audio file or record one.");
      return;
    }
    setError("");
    setBriefOpen(true);
  };

  const brief = {
    title,
    minutes: Math.max(1, Math.round(totalSeconds / 60)),
    // Calm styles and children's films move gently (engine/src/motion.mjs); otherwise the genre decides.
    motionLevel: ["observational", "minimal", "storybook"].includes(draft.style) || draft.age === "kids" ? "calm" : undefined,
    mode: draft.mode,
    idea: draft.mode === "idea" ? draft.idea.trim() : draft.topic.trim(),
    voiceName: voice?.name,
    voiceUrl: voice?.url,
    runtime: formatRuntime(totalSeconds),
    category: category.label,
    age: findOption(AGES, draft.age).label,
    style: findOption(STYLES, draft.style).label,
    music: findOption(MUSIC, draft.music).label,
    credits,
    chapters,
  };

  return (
    <div id="top" className="relative min-h-screen overflow-x-clip bg-canvas pb-[calc(6.5rem_+_env(safe-area-inset-bottom))] font-sans text-ink md:pb-0">
      <a
        href="#main"
        className="sr-only z-50 rounded-full bg-ink px-4 py-2 text-canvas focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {t("skip", lang)}
      </a>

      <div className="pointer-events-none absolute right-0 top-0 h-[360px] w-full max-w-[960px] [mask-image:radial-gradient(120%_100%_at_100%_0%,#000_45%,transparent_80%)] sm:h-[520px]">
        <HeroMountains className="size-full" />
      </div>

      <Header route={route} />

      <main id="main">
        {route.screen === "home" && (
        <section className={`${container} relative z-10 pt-4 sm:pt-8 lg:pt-10`} aria-labelledby="hero-title">
          <h1
            id="hero-title"
            className="font-serif text-[clamp(38px,11.5vw,46px)] font-normal leading-[1] tracking-[-0.025em] text-ink motion-safe:animate-rise sm:text-[56px] lg:text-[64px]"
          >
            Create your own <em className="font-normal italic">documentary</em>
          </h1>
          <p className="mt-5 hidden max-w-[48rem] text-[18px] leading-[1.6] text-ink-2 motion-safe:animate-rise motion-safe:[animation-delay:90ms] sm:block sm:text-[20px]">
            Start with one idea or your own voiceover. Get a sourced, finished film.
          </p>
        </section>
        )}

        {route.screen === "create" && (
        <section className={`${container} relative z-10 pt-2 sm:pt-4`} aria-labelledby="create-title">
          <p className={eyebrow}>{t("nav.create", lang)}</p>
          <h1 id="create-title" className="mt-2 font-serif text-[34px] font-normal leading-[1.05] tracking-[-0.02em] text-ink sm:text-[46px]">
            {t("create.title", lang)}
          </h1>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-2 sm:text-[16px]">{t("create.sub", lang)}</p>
        </section>
        )}

        {(route.screen === "home" || route.screen === "create") && (
        <section
          id="studio"
          aria-label="Documentary studio"
          className={`${container} relative z-10 mt-4 grid scroll-mt-4 grid-cols-1 items-start gap-12 sm:mt-8 ${
            SHOW_PREVIEW_AND_GALLERY ? "lg:grid-cols-[minmax(0,1.06fr)_minmax(0,0.94fr)] lg:gap-14" : ""
          }`}
        >
          <div className={SHOW_PREVIEW_AND_GALLERY ? "min-w-0" : "mx-auto w-full min-w-0 max-w-[40rem]"}>
          <Composer
            draft={draft}
            update={update}
            voice={voice}
            setVoice={setVoice}
            voiceLocked={voiceLocked}
            totalSeconds={totalSeconds}
            credits={credits}
            error={error}
            setError={setError}
            onCreate={create}
            ideaRef={ideaRef}
            flash={flash}
          />
          </div>
          {SHOW_PREVIEW_AND_GALLERY && (
            <Preview
              category={draft.category}
              title={title}
              subtitle={subtitle}
              runtime={formatRuntime(totalSeconds)}
              age={findOption(AGES, draft.age).label}
              chapters={chapters}
              totalSeconds={totalSeconds}
            />
          )}
        </section>
        )}

        {route.screen === "films" && <MyFilmsScreen />}
        {route.screen === "film" && route.id && <FilmScreen id={route.id} />}
        {route.screen === "library" && (
          <LibraryScreen>
            <Library idea={userText} topic={draft.category} request={null} />
          </LibraryScreen>
        )}
        {route.screen === "guide" && <GuideScreen />}
        {route.screen === "account" && <AccountScreen />}
        {route.screen === "notfound" && <NotFoundScreen />}
        {route.screen === "home" && (
          <>
            <Showcase />
            <HowItWorks compact />
            <Closing />
          </>
        )}
      </main>

      <Footer />
      <MobileNav route={route} />
      <BriefDialog open={briefOpen} onClose={() => setBriefOpen(false)} brief={brief} />
    </div>
  );
}

/* ================================================================== */
/* Header                                                              */
/* ================================================================== */

const HEADER_NAV: { screen: Route["screen"]; key: string; to: string }[] = [
  { screen: "home", key: "nav.home", to: href.home },
  { screen: "create", key: "nav.create", to: href.create },
  { screen: "films", key: "nav.films", to: href.films },
  { screen: "library", key: "nav.library", to: href.library },
  { screen: "account", key: "nav.account", to: href.account },
];

function Header({ route }: { route: Route }) {
  const lang = useLang();
  return (
    <header className={`${container} relative z-20 flex items-center justify-between gap-4 py-4 sm:py-6`}>
      <a href={href.home} className="flex items-center gap-3 rounded-xl" aria-label="Zupona, home">
        <FoxMark className="size-10 sm:size-11" />
        <span className="text-[20px] font-medium tracking-[0.34em] text-ink sm:text-[22px]">ZUPONA</span>
      </a>
      <nav aria-label={t("nav.menu", lang)} className="hidden items-center gap-1 rounded-full border border-line bg-surface/70 p-1 backdrop-blur md:flex">
        {HEADER_NAV.map((item) => {
          const on = route.screen === item.screen;
          return (
            <a
              key={item.screen}
              href={item.to}
              aria-current={on ? "page" : undefined}
              className={`rounded-full px-3.5 py-2 text-[14.5px] transition-colors ${
                on ? "bg-sunken font-medium text-ink" : "text-ink-2 hover:bg-sunken hover:text-ink"
              }`}
            >
              {t(item.key, lang)}
            </a>
          );
        })}
      </nav>
      <div className="flex items-center gap-2">
        <ThemeToggle />
        <a
          href={href.account}
          aria-label={t("nav.account", lang)}
          title={t("nav.account", lang)}
          aria-current={route.screen === "account" ? "page" : undefined}
          className="grid size-11 place-items-center rounded-full border border-line-strong bg-surface/60 text-ink backdrop-blur transition hover:border-ink/40"
        >
          <UserIcon size={22} />
        </a>
      </div>
    </header>
  );
}

function ThemeToggle() {
  const toggle = () => {
    const root = document.documentElement;
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const current = root.dataset.theme ?? (systemDark ? "dark" : "light");
    const next = current === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch {
      /* ignore */
    }
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((m) => m.setAttribute("content", next === "dark" ? "#262624" : "#FAF9F5"));
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Switch between light and dark theme"
      title="Light or dark"
      className="grid size-11 place-items-center rounded-full text-ink-2 transition hover:bg-sunken hover:text-ink"
    >
      <MoonIcon size={20} className="dark:hidden" />
      <SunIcon size={20} className="hidden dark:block" />
    </button>
  );
}

/* ================================================================== */
/* Composer                                                            */
/* ================================================================== */

type ComposerProps = {
  draft: Draft;
  update: <K extends keyof Draft>(key: K, value: Draft[K]) => void;
  voice: Voice | null;
  setVoice: (v: Voice | null) => void;
  voiceLocked: boolean;
  totalSeconds: number;
  credits: number;
  error: string;
  setError: (e: string) => void;
  onCreate: () => void;
  ideaRef: RefObject<HTMLTextAreaElement>;
  flash: boolean;
};

function Composer(props: ComposerProps) {
  const lang = useLang();
  const { draft, update, voiceLocked, totalSeconds, credits, onCreate, flash, setError } = props;
  const tabs: { id: Mode; label: string; icon: ReactNode }[] = [
    { id: "idea", label: "Idea", icon: <BulbIcon size={21} /> },
    { id: "voice", label: "Voiceover", icon: <MicIcon size={21} /> },
    { id: "tts", label: t("tts.tab", lang), icon: <WaveformIcon size={21} /> },
  ];
  const modeIndex = Math.max(0, tabs.findIndex((x) => x.id === draft.mode));

  const selectMode = (mode: Mode) => {
    update("mode", mode);
    setError("");
  };

  const hours = Math.floor(draft.minutes / 60);
  const mins = draft.minutes % 60;
  const lockedClock = formatRuntime(totalSeconds);

  // A chip is selected until the visitor asks for a custom length (or a saved draft holds one).
  const [custom, setCustom] = useState(!(DURATION_CHIPS as readonly number[]).includes(draft.minutes));
  useEffect(() => {
    if (!(DURATION_CHIPS as readonly number[]).includes(draft.minutes)) setCustom(true);
  }, [draft.minutes]);

  return (
    <div
      className={`rounded-[28px] border border-line bg-surface p-4 shadow-card transition-shadow duration-500 motion-safe:animate-rise motion-safe:[animation-delay:160ms] sm:p-6 ${
        flash ? "ring-4 ring-brand/25" : "ring-0 ring-transparent"
      }`}
    >
      {/* Mode tabs */}
      <div role="tablist" aria-label="How do you want to start?" className="relative grid grid-cols-3 rounded-full bg-sunken p-1">
        <span
          aria-hidden="true"
          style={{ transform: `translateX(${modeIndex * 100}%)` }}
          className="absolute inset-y-1 left-1 w-[calc(33.333%-2.667px)] rounded-full bg-brand-gradient shadow-cta transition-transform duration-300 ease-[cubic-bezier(.3,.7,.2,1)]"
        />
        {tabs.map((tab) => {
          const selected = draft.mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => selectMode(tab.id)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                  e.preventDefault();
                  const step = e.key === "ArrowRight" ? 1 : -1;
                  const next = tabs[(tabs.findIndex((x) => x.id === tab.id) + step + tabs.length) % tabs.length].id;
                  selectMode(next);
                  document.getElementById(`tab-${next}`)?.focus();
                }
              }}
              className={`relative z-10 flex h-12 items-center justify-center gap-2.5 whitespace-nowrap rounded-full text-[15px] font-medium transition-colors duration-300 sm:text-[16px] ${
                selected ? "text-white" : "text-muted hover:text-ink"
              }`}
            >
              <span className={`hidden sm:inline ${selected ? "text-white" : ""}`}>{tab.icon}</span>
              {tab.label}
            </button>
          );
        })}
      </div>

      {draft.mode === "idea" && <IdeaPanel {...props} />}
      {draft.mode === "voice" && <VoicePanel {...props} />}
      {draft.mode === "tts" && (
        <TextVoicePanel
          onUseVoice={(v) => {
            props.setVoice(v);
            update("mode", "voice");
            setError("");
          }}
        />
      )}

      {draft.mode === "voice" && (
        <>
          <VoiceFilm fileName={props.voice?.name} voiceUrl={props.voice?.url} seconds={props.voice?.seconds} topic={draft.topic.trim()} />
        </>
      )}

      {draft.mode === "idea" && (
      <>
      {/* Duration: five chips, plus a stepper for anything else */}
      <div className="mt-4 sm:mt-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p id="duration-label" className="flex items-center gap-2 text-[17px] font-medium text-ink">
            <StepChip n={2} /> Duration
          </p>
          {voiceLocked && <p className="text-[13px] tabular-nums text-muted">{lockedClock}</p>}
        </div>
        {voiceLocked && <p className="mt-0.5 text-[13px] text-muted">Matched to your narration</p>}
        <div role="group" aria-labelledby="duration-label" className="mt-3 flex flex-wrap gap-2">
          {DURATION_CHIPS.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={custom ? false : draft.minutes === m}
              disabled={voiceLocked}
              onClick={() => {
                setCustom(false);
                update("minutes", m);
              }}
              className={durationChip(!custom && draft.minutes === m)}
            >
              {m} min
            </button>
          ))}
          <button type="button" aria-pressed={custom} disabled={voiceLocked} onClick={() => setCustom(true)} className={durationChip(custom)}>
            Custom
          </button>
        </div>
        {custom && (
        <div className="mt-3 flex items-center gap-2">
          <Select
            label="Preset lengths"
            triggerLabel="Choose a preset length"
            value={String(draft.minutes)}
            options={DURATION_PRESETS}
            onChange={(v) => update("minutes", Number(v))}
            align="end"
            disabled={voiceLocked}
            triggerClassName="grid size-11 place-items-center rounded-full border border-line-strong text-ink-2 transition hover:border-ink/40 hover:text-ink disabled:opacity-40 min-[380px]:size-12"
          >
            <ClockIcon size={22} />
          </Select>
          <div role="group" aria-label="Custom length" className="flex h-11 items-center rounded-full bg-sunken p-1 min-[380px]:h-12">
            <StepButton
              label="Shorter"
              disabled={voiceLocked || draft.minutes <= MIN_MINUTES}
              onClick={() => update("minutes", stepMinutes(draft.minutes, -1))}
            >
              <MinusIcon size={20} />
            </StepButton>
            <output aria-live="polite" className="w-[4.9rem] text-center text-[16px] font-medium tabular-nums text-ink min-[380px]:w-[5.6rem] min-[380px]:text-[17px]">
              {voiceLocked ? lockedClock : `${hours}h ${String(mins).padStart(2, "0")}m`}
            </output>
            <StepButton
              label="Longer"
              disabled={voiceLocked || draft.minutes >= MAX_MINUTES}
              onClick={() => update("minutes", stepMinutes(draft.minutes, 1))}
            >
              <PlusIcon size={20} />
            </StepButton>
          </div>
        </div>
        )}
      </div>

      {/* Everything the film really reads lives under "More options" (docs/missions/ux/BUTTONS.md). */}
      <details className="group mt-4 rounded-2xl border border-line bg-canvas/40 sm:mt-5">
        <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[14.5px] font-medium text-ink [&::-webkit-details-marker]:hidden">
          <span className="inline-flex items-center gap-2">
            <LayersIcon size={17} className="text-ink-2" /> {t("create.more", lang)}
          </span>
          <ChevronDownIcon size={18} className="shrink-0 text-muted transition-transform group-open:rotate-180" />
        </summary>
        <div className="px-3 pb-4">
      {/* Idea + age systems */}
      <div className="grid grid-cols-1 rounded-2xl border border-line min-[360px]:grid-cols-2">
        <div className="min-w-0 p-2.5 sm:p-4">
          <p className="flex items-center gap-2 pl-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted sm:text-[11.5px]">
            <CategoryIcon id={draft.category} size={16} /> Idea system
          </p>
          <Select
            label="Idea system"
            triggerLabel={`Idea system: ${findOption(CATEGORIES, draft.category).label}`}
            value={draft.category}
            options={CATEGORIES}
            onChange={(v) => {
              update("category", v);
              update("categoryLocked", true);
            }}
            renderIcon={(id) => <CategoryIcon id={id} size={18} />}
            triggerClassName="mt-3 flex h-11 w-full items-center justify-between gap-1 rounded-full border border-line-strong py-1 pl-1 pr-2.5 transition hover:border-ink/40 sm:pr-3"
          >
            <span className="inline-flex h-full min-w-0 items-center gap-1.5 rounded-full bg-brand-gradient px-2.5 font-semibold text-white sm:gap-2 sm:px-3">
              <CategoryIcon id={draft.category} size={17} className="shrink-0" />
              <span className="truncate text-[15px]">{findOption(CATEGORIES, draft.category).label}</span>
            </span>
            <ChevronDownIcon size={18} className="shrink-0 text-muted" />
          </Select>
        </div>
        <div className="min-w-0 border-t border-line p-2.5 min-[360px]:border-l min-[360px]:border-t-0 sm:p-4">
          <p className="flex items-center gap-2 pl-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted sm:text-[11.5px]">
            <UsersIcon size={16} /> Age system
          </p>
          <Select
            label="Age system"
            triggerLabel={`Age system: ${findOption(AGES, draft.age).label}`}
            value={draft.age}
            options={AGES}
            onChange={(v) => update("age", v)}
            align="end"
            renderIcon={() => <UsersIcon size={18} />}
            triggerClassName="mt-3 flex h-11 w-full items-center justify-between gap-1 rounded-full border border-line-strong pl-3 pr-2.5 transition hover:border-ink/40 sm:pl-3.5 sm:pr-3"
          >
            <span className="inline-flex min-w-0 items-center gap-1.5 text-ink sm:gap-2">
              <UsersIcon size={17} className="shrink-0 text-ink-2" />
              <span className="truncate text-[15px] font-medium">{findOption(AGES, draft.age).label}</span>
            </span>
            <ChevronDownIcon size={18} className="shrink-0 text-muted" />
          </Select>
        </div>
      </div>

      {/* Style + music */}
      <div className="mt-3 grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <Select
          label="Style"
          triggerLabel={`Style: ${findOption(STYLES, draft.style).label}`}
          value={draft.style}
          options={STYLES}
          onChange={(v) => update("style", v)}
          renderIcon={() => <FilmIcon size={18} />}
          triggerClassName={rowTrigger}
        >
          <RowContent icon={<FilmIcon size={20} />} label="Style" value={findOption(STYLES, draft.style).label} />
        </Select>
        <Select
          label="Music"
          triggerLabel={`Music: ${findOption(MUSIC, draft.music).label}`}
          value={draft.music}
          options={MUSIC}
          onChange={(v) => update("music", v)}
          align="end"
          renderIcon={() => <MusicIcon size={18} />}
          triggerClassName={rowTrigger}
        >
          <RowContent icon={<MusicIcon size={20} />} label="Music" value={findOption(MUSIC, draft.music).label} />
        </Select>
      </div>
        <p className="mt-3 px-1 text-[12.5px] leading-relaxed text-muted">{t("create.more.help", lang)}</p>
        </div>
      </details>

      {/* Create: a film that is being made shows its progress right here */}
      <RunningStrip />
      <button
        type="button"
        onClick={onCreate}
        className="group relative mt-5 flex h-[56px] w-full items-center justify-center overflow-hidden rounded-2xl bg-brand-gradient px-4 text-white shadow-cta transition hover:brightness-110 active:scale-[0.992]"
      >
        <span className="flex items-center gap-2.5 text-[16px] font-semibold sm:text-[17px]">
          <SparkleIcon size={20} className="transition-transform duration-300 group-hover:rotate-[20deg] group-hover:scale-110" />
          Create documentary
        </span>
      </button>
      <p className="mt-3 text-center text-[13px] text-muted">Free during the private beta.</p>
      </>
      )}
    </div>
  );
}

const durationChip = (on: boolean) =>
  `inline-flex h-11 items-center rounded-full border px-4 text-[15px] font-medium transition disabled:pointer-events-none disabled:opacity-40 ${
    on ? "border-transparent bg-brand-gradient text-white shadow-cta" : "border-line-strong text-ink-2 hover:border-ink/40 hover:text-ink"
  }`;

const rowTrigger =
  "flex h-full min-h-[64px] w-full items-center gap-2.5 rounded-2xl bg-sunken p-2.5 text-left transition hover:bg-sunken-strong sm:gap-3 sm:p-3";

/** The small numbered circle that makes the three steps of Create plain. */
function StepChip({ n }: { n: number }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-6 shrink-0 place-items-center rounded-full bg-brand/10 text-[12px] font-semibold text-brand-ink"
    >
      {n}
    </span>
  );
}

function RowContent({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface text-ink-2 shadow-thumb sm:size-10">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium text-ink">{label}</span>
        <span className="line-clamp-2 block text-[13px] leading-snug text-muted">{value}</span>
      </span>
      <ChevronRightIcon size={18} className="hidden shrink-0 text-muted min-[420px]:block" />
    </>
  );
}

function StepButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-9 place-items-center rounded-full text-ink-2 transition hover:bg-surface hover:text-ink active:scale-95 disabled:pointer-events-none disabled:opacity-35 min-[380px]:size-10"
    >
      {children}
    </button>
  );
}

/* ---------------------------- Idea panel ---------------------------- */

function IdeaPanel({ draft, update, error, setError, ideaRef }: ComposerProps) {
  const typing = useRef<number | null>(null);

  const stopTyping = () => {
    if (typing.current !== null) window.clearInterval(typing.current);
    typing.current = null;
  };
  useEffect(() => stopTyping, []);

  const inspire = () => {
    stopTyping();
    const pool = INSPIRATIONS.filter((i) => i.text !== draft.idea);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    update("category", pick.category);
    setError("");
    ideaRef.current?.focus();
    if (prefersReducedMotion()) {
      update("idea", pick.text);
      return;
    }
    let shown = 0;
    update("idea", "");
    typing.current = window.setInterval(() => {
      shown = Math.min(pick.text.length, shown + 2);
      update("idea", pick.text.slice(0, shown));
      if (shown >= pick.text.length) stopTyping();
    }, 18);
  };

  return (
    <div id="panel-idea" role="tabpanel" aria-labelledby="tab-idea" className="mt-4 sm:mt-6">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor="idea" className="flex items-center gap-2 text-[17px] font-medium text-ink">
          <StepChip n={1} />
          Describe your idea
        </label>
        <span className="text-[13px] tabular-nums text-muted" aria-hidden="true">
          {draft.idea.length}/{IDEA_MAX}
        </span>
      </div>
      <div
        className={`relative mt-3 rounded-2xl border bg-canvas/50 transition focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15 ${
          error ? "border-brand" : "border-line-strong"
        }`}
      >
        <textarea
          id="idea"
          ref={ideaRef}
          value={draft.idea}
          maxLength={IDEA_MAX}
          rows={3}
          onChange={(e) => {
            stopTyping();
            update("idea", e.target.value);
            if (error) setError("");
          }}
          placeholder="e.g. Why the Tacoma Narrows Bridge tore itself apart"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "studio-error" : undefined}
          className="block max-h-64 min-h-[116px] w-full resize-none bg-transparent px-4 pb-4 pr-14 pt-3.5 text-[16px] leading-relaxed text-ink outline-none placeholder:text-muted [field-sizing:content] focus-visible:outline-none"
        />
        <button
          type="button"
          onClick={inspire}
          aria-label="Inspire me with an idea"
          title="Inspire me"
          className="absolute bottom-2.5 right-2.5 grid size-10 place-items-center rounded-xl text-ink-2 transition hover:bg-sunken hover:text-brand-ink active:scale-95"
        >
          <WandIcon size={22} />
        </button>
      </div>
      {error && (
        <p id="studio-error" role="alert" className="mt-2 text-[14px] text-brand-ink">
          {error}
        </p>
      )}
    </div>
  );
}

/* ---------------------------- Voice panel --------------------------- */

function VoicePanel({ draft, update, voice, setVoice, error, setError }: ComposerProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recorder = useRef<{ mr: MediaRecorder; stream: MediaStream; started: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);

  // Stop the microphone and playback when leaving the panel.
  useEffect(
    () => () => {
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
      audioRef.current?.pause();
    },
    [],
  );

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      if (recorder.current) setElapsed((Date.now() - recorder.current.started) / 1000);
    }, 250);
    return () => window.clearInterval(timer);
  }, [recording]);

  const replaceVoice = (next: Voice | null) => {
    audioRef.current?.pause();
    audioRef.current = null;
    setPlaying(false);
    if (voice) URL.revokeObjectURL(voice.url);
    setVoice(next);
  };

  const acceptFile = (file: File | undefined) => {
    if (!file) return;
    const looksAudio = file.type.startsWith("audio/") || /\.(mp3|wav|m4a|aac|ogg|oga|flac|webm|opus)$/i.test(file.name);
    if (!looksAudio) {
      setError("That file doesn't look like audio. Try an MP3, WAV, M4A or OGG file.");
      return;
    }
    if (file.size > MAX_AUDIO_BYTES) {
      setError("That file is larger than 200 MB. Try a shorter or compressed recording.");
      return;
    }
    const url = URL.createObjectURL(file);
    const probe = new Audio();
    probe.preload = "metadata";
    probe.onloadedmetadata = () => {
      const seconds = Number.isFinite(probe.duration) ? probe.duration : 0;
      if (seconds < 1) {
        URL.revokeObjectURL(url);
        setError("We couldn't read the length of that file. Try another format.");
        return;
      }
      // A recording longer than the studio takes is refused with its real length, never shortened silently.
      if (seconds > MAX_MINUTES * 60) {
        URL.revokeObjectURL(url);
        setError(`That recording is ${formatRuntime(seconds)} long; the studio takes up to ${MAX_MINUTES / 60} hours. Split it into parts.`);
        return;
      }
      setError("");
      replaceVoice({ name: file.name, size: file.size, seconds, url, source: "upload" });
    };
    probe.onerror = () => {
      URL.revokeObjectURL(url);
      setError("Your browser can't play that file. Try an MP3 or WAV.");
    };
    probe.src = url;
  };

  const startRecording = async () => {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Recording isn't available in this browser. You can upload a file instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      const started = Date.now();
      mr.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const seconds = (Date.now() - started) / 1000;
        recorder.current = null;
        setRecording(false);
        if (seconds < 1 || !chunks.length) return;
        const type = mr.mimeType || "audio/webm";
        const blob = new Blob(chunks, { type });
        const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        replaceVoice({ name: `My narration.${ext}`, size: blob.size, seconds, url: URL.createObjectURL(blob), source: "record" });
      };
      recorder.current = { mr, stream, started };
      setElapsed(0);
      setRecording(true);
      mr.start(1000);
    } catch {
      setError("Microphone access was blocked. Allow it in your browser settings, or upload a file.");
    }
  };

  const stopRecording = () => {
    if (recorder.current?.mr.state === "recording") recorder.current.mr.stop();
  };

  const togglePlay = () => {
    if (!voice) return;
    if (!audioRef.current) {
      audioRef.current = new Audio(voice.url);
      audioRef.current.onended = () => setPlaying(false);
    }
    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      void audioRef.current.play().then(
        () => setPlaying(true),
        () => setPlaying(false),
      );
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    acceptFile(e.dataTransfer.files?.[0]);
  };

  return (
    <div id="panel-voice" role="tabpanel" aria-labelledby="tab-voice" className="mt-6">
      <p className="flex items-center gap-2 text-[17px] font-medium text-ink">
        <StepChip n={1} /> Add your narration
      </p>
      <p className="mt-1 text-[14px] text-muted">Your voice sets the length.</p>

      {voice ? (
        <div className="mt-3 flex items-center gap-3 rounded-2xl border border-line-strong bg-canvas/50 p-3">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? "Pause narration" : "Play narration"}
            className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-canvas transition hover:opacity-90"
          >
            {playing ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-medium text-ink">{voice.name}</p>
            <p className="text-[13px] tabular-nums text-muted">
              {formatRuntime(voice.seconds)} · {formatBytes(voice.size)} · {voice.source === "record" ? "Recorded here" : "From your device"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => replaceVoice(null)}
            aria-label="Remove narration"
            className="grid size-10 shrink-0 place-items-center rounded-full text-muted transition hover:bg-sunken hover:text-ink"
          >
            <CloseIcon size={18} />
          </button>
        </div>
      ) : recording ? (
        <div className="mt-3 flex items-center gap-4 rounded-2xl border border-brand/40 bg-brand/5 p-4" role="status">
          <span className="relative flex size-3 shrink-0">
            <span className="absolute inline-flex size-full rounded-full bg-brand opacity-60 motion-safe:animate-ping" />
            <span className="relative inline-flex size-3 rounded-full bg-brand" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-medium text-ink">Recording</p>
            <p className="text-[13px] tabular-nums text-muted">{formatClock(elapsed)}</p>
          </div>
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-[14px] font-medium text-canvas transition hover:opacity-90"
          >
            <StopIcon size={16} /> Stop
          </button>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`mt-3 rounded-2xl border border-dashed px-4 py-6 text-center transition ${
            dragging ? "border-brand bg-brand/5" : error ? "border-brand" : "border-line-strong bg-canvas/50"
          }`}
        >
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-sunken text-brand-ink">
            <WaveformIcon size={22} />
          </span>
          <p className="mt-3 text-[15px] font-medium text-ink">Drop an audio file here</p>
          <p className="mt-0.5 text-[13px] text-muted">MP3, WAV, M4A or OGG · up to 200 MB</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => fileRef.current?.click()} className={pillButton}>
              <UploadIcon size={18} /> Choose file
            </button>
            <button type="button" onClick={startRecording} className={pillButton}>
              <RecordIcon size={18} className="text-brand" /> Record
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="audio/*"
            tabIndex={-1}
            aria-hidden="true"
            className="hidden"
            onChange={(e) => {
              acceptFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
      )}
      {error && (
        <p id="studio-error" role="alert" className="mt-2 text-[14px] text-brand-ink">
          {error}
        </p>
      )}

      {voice && <p className="mt-2 text-[14px] font-medium text-ink">Your film will run {formatRuntime(voice.seconds)}, the length of your voice.</p>}

      <label htmlFor="topic" className="mt-5 flex items-center gap-2 text-[15px] font-medium text-ink">
        <StepChip n={2} /> What is it about? <span className="font-normal text-muted">Optional</span>
      </label>
      <input
        id="topic"
        value={draft.topic}
        maxLength={140}
        onChange={(e) => update("topic", e.target.value)}
        placeholder="e.g. My grandfather's village on the Padma river"
        className="mt-2 h-12 w-full rounded-2xl border border-line-strong bg-canvas/50 px-4 text-[16px] text-ink outline-none transition placeholder:text-muted focus:border-brand focus:ring-4 focus:ring-brand/15"
      />
    </div>
  );
}

const pillButton =
  "inline-flex h-10 items-center gap-2 rounded-full border border-line-strong bg-surface px-4 text-[14px] font-medium text-ink transition hover:border-ink/40";

/* ================================================================== */
/* Preview                                                             */
/* ================================================================== */

type PreviewProps = {
  category: CategoryId;
  title: string;
  subtitle: string;
  runtime: string;
  age: string;
  chapters: Chapter[];
  totalSeconds: number;
};

function Preview({ category, title, subtitle, runtime, age, chapters, totalSeconds }: PreviewProps) {
  const [playing, setPlaying] = useState(false);
  const [run, setRun] = useState(0);
  const label = findOption(CATEGORIES, category).label;
  const lang = useLang();

  useEffect(() => {
    if (!playing) return;
    const t = window.setTimeout(() => setPlaying(false), PREVIEW_SECONDS * 1000);
    return () => window.clearTimeout(t);
  }, [playing, run]);

  return (
    <aside aria-labelledby="preview-title" className="motion-safe:animate-rise motion-safe:[animation-delay:240ms] lg:sticky lg:top-6">
      <div className="flex items-end justify-between gap-4">
        <h2 id="preview-title" className="font-serif text-[23px] font-normal leading-[1.1] tracking-[-0.01em] text-ink min-[400px]:text-[26px] sm:text-[32px]">
          {t("preview.title", lang)}
        </h2>
        <a href={href.films} className="group -mb-3 inline-flex shrink-0 items-center gap-1 pb-3.5 pt-3 text-[14px] text-ink-2 sm:gap-1.5 sm:text-[15px] transition-colors hover:text-brand-ink">
          {t("preview.films", lang)} <ArrowRightIcon size={18} className="transition-transform group-hover:translate-x-0.5" />
        </a>
      </div>

      <div className="relative isolate mt-5 aspect-[16/11] overflow-hidden rounded-[24px] bg-[#101018] shadow-poster">
        <div key={category} className={`absolute inset-0 motion-safe:animate-fade ${playing ? "is-playing" : ""}`}>
          <PosterArt category={category} className={`size-full ${playing ? "motion-safe:animate-kenburns" : ""}`} />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/0" />
        <span className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-full border border-white/35 bg-black/20 px-3 py-1.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-white backdrop-blur-md sm:left-5 sm:top-5">
          <CategoryIcon id={category} size={16} /> {label}
        </span>
        <div className="absolute inset-x-0 bottom-0 p-5 pr-24 sm:p-6 sm:pr-28">
          <p className="line-clamp-2 text-balance font-serif text-[28px] leading-[1.05] text-white sm:text-[34px]">{title}</p>
          <p className="mt-2 line-clamp-1 text-[15px] text-white/85">{subtitle}</p>
          <p className="mt-3 flex items-center gap-3 text-[13.5px] text-white/85">
            <span className="inline-flex items-center gap-1.5">
              <ClockIcon size={16} /> {runtime}
            </span>
            <span aria-hidden="true" className="h-3.5 w-px bg-white/35" />
            <span className="inline-flex items-center gap-1.5">
              <UsersIcon size={16} /> {age}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setPlaying((p) => !p);
            setRun((r) => r + 1);
          }}
          aria-pressed={playing}
          aria-label={playing ? "Pause motion preview" : "Play motion preview"}
          className="absolute bottom-5 right-5 grid size-14 place-items-center rounded-full bg-white text-[#141413] shadow-lg transition hover:scale-105 active:scale-95 sm:bottom-6 sm:right-6"
        >
          {playing ? <PauseIcon size={22} /> : <PlayIcon size={22} className="translate-x-px" />}
        </button>
        {playing && <span key={run} className="absolute bottom-0 left-0 h-[3px] w-full origin-left bg-brand-gradient motion-safe:animate-progress" />}
      </div>

      <div className="mt-4 rounded-[24px] border border-line bg-surface p-5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[15px] font-medium text-ink">{t("preview.story", lang)}</p>
          <p className="text-[13px] tabular-nums text-muted">
            {chapters.length} {t("preview.chapters", lang)} · {runtime}
          </p>
        </div>
        <Timeline chapters={chapters} totalSeconds={totalSeconds} />
      </div>
      <p className="mt-3 flex items-center gap-2 text-[13px] text-muted">
        <span className="size-1.5 rounded-full bg-brand-gradient" /> {t("preview.updates", lang)}
      </p>
    </aside>
  );
}

function Timeline({ chapters, totalSeconds }: { chapters: Chapter[]; totalSeconds: number }) {
  return (
    <>
      <div className="relative mt-4 h-2 overflow-hidden rounded-full bg-brand-gradient" aria-hidden="true">
        {chapters.slice(1).map((c) => (
          <span
            key={c.title}
            style={{ left: `${(c.start / Math.max(1, totalSeconds)) * 100}%` }}
            className="absolute inset-y-0 w-1 -translate-x-1/2 bg-surface transition-[left] duration-500"
          />
        ))}
      </div>
      <ol className="mt-4 gap-x-6 sm:columns-2">
        {chapters.map((c) => (
          <li key={c.title} className="flex break-inside-avoid items-baseline gap-3 py-1 text-[14px]">
            <span className="w-14 shrink-0 tabular-nums text-muted">{formatClock(c.start)}</span>
            <span className="text-ink">{c.title}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

/* ================================================================== */
/* Explore                                                             */
/* ================================================================== */

function Explore({ onPick }: { onPick: (id: CategoryId) => void }) {
  return (
    <section id="explore" aria-labelledby="explore-title" className="relative z-10 mt-24 scroll-mt-6 sm:mt-32">
      <div className={container}>
        <p className={eyebrow}>Explore</p>
        <h2 id="explore-title" className="mt-3 max-w-xl text-balance font-serif text-[36px] font-normal leading-[1.06] tracking-[-0.015em] sm:text-[52px]">
          Start from a story worth telling
        </h2>
        <p className="mt-4 max-w-lg text-[16px] leading-relaxed text-ink-2 sm:text-[17px]">
          Pick an idea to load it into the studio, then make it entirely your own.
        </p>
      </div>
      <ul
        className={`${container} mt-9 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto pb-4 [scrollbar-width:none] sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 lg:grid-cols-3 [&::-webkit-scrollbar]:hidden`}
      >
        {CATEGORIES.map((c) => (
          <li key={c.id} className="w-[80%] max-w-[22rem] shrink-0 snap-start sm:w-auto sm:max-w-none">
            <button
              type="button"
              onClick={() => onPick(c.id)}
              className="group relative isolate block aspect-[4/5] w-full overflow-hidden rounded-[24px] bg-[#101018] text-left shadow-poster transition duration-300 hover:-translate-y-1 sm:aspect-[5/6]"
            >
              <PosterArt category={c.id} className="absolute inset-0 size-full transition-transform duration-700 ease-out group-hover:scale-[1.05]" />
              <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/5" />
              <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-white/35 bg-black/20 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white backdrop-blur-md">
                <CategoryIcon id={c.id} size={14} /> {c.label}
              </span>
              <span className="absolute inset-x-0 bottom-0 p-5">
                <span className="block text-balance font-serif text-[26px] leading-[1.05] text-white">{c.title}</span>
                <span className="mt-2 line-clamp-2 block text-[13.5px] leading-relaxed text-white/80">{c.idea}</span>
                <span className="mt-4 flex items-center justify-between text-[13px] text-white/85">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    Use this idea <ArrowRightIcon size={16} className="transition-transform group-hover:translate-x-1" />
                  </span>
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <ClockIcon size={15} /> {c.runtime}
                  </span>
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ================================================================== */
/* How it works                                                        */
/* ================================================================== */

/* How it works lives in ./screens so the Guide screen can use the same block. */

/* ================================================================== */
/* Showcase: real frames and a real clip from our own test reel        */
/* (docs/missions/proof/motion/kit/kit-reel.mp4). Nothing here is mocked. */
/* ================================================================== */

const SHOWCASE_STILLS = [
  { src: "/showcase/photo.jpg", label: "Archive photograph", alt: "The real US Coast Guard photograph of Deepwater Horizon on fire, 21 April 2010 (public domain)." },
  { src: "/showcase/map.jpg", label: "Sourced map", alt: "A map of the North Sea with a pin on the Piper Alpha platform and its source line." },
  { src: "/showcase/bars.jpg", label: "Data, drawn", alt: "A bar chart of the people on the Deepwater Horizon rig: 126 on board, 115 evacuated, 11 killed." },
  { src: "/showcase/number.jpg", label: "One number", alt: "A large number, 11, with the line workers never came home." },
] as const;

function Showcase() {
  const [playing, setPlaying] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const start = () => {
    setPlaying(true);
    const v = video.current;
    if (v) void v.play().catch(() => undefined);
  };
  return (
    <section id="made" aria-labelledby="made-title" className={`${container} relative z-10 mt-20 scroll-mt-6 sm:mt-28`}>
      <p className={eyebrow}>Made with Zupona</p>
      <h2 id="made-title" className="mt-3 max-w-2xl text-balance font-serif text-[32px] font-normal leading-[1.06] tracking-[-0.015em] text-ink sm:text-[44px]">
        See what the film looks like
      </h2>
      <p className="mt-3 max-w-lg text-[16px] leading-relaxed text-ink-2">Frames and a clip from our own test film. Maps, diagrams, data and real archive photographs.</p>
      <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <figure className="group relative col-span-2 overflow-hidden rounded-[22px] bg-[#07070B] shadow-card lg:row-span-2">
          <video
            ref={video}
            className="aspect-video size-full object-cover lg:aspect-auto"
            poster="/showcase/poster.jpg"
            preload="none"
            playsInline
            controls={playing}
            loop
            aria-label="Clip: how a failing cement barrier is drawn as a diagram"
          >
            <source src="/showcase/clip.mp4" type="video/mp4" />
          </video>
          {!playing && (
            <button
              type="button"
              onClick={start}
              aria-label="Play the clip"
              className="absolute inset-0 grid place-items-center bg-black/10 transition-colors hover:bg-black/0"
            >
              <span className="grid size-16 place-items-center rounded-full bg-white/95 text-[#0F1A2E] shadow-card transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none sm:size-[72px]">
                <PlayIcon size={28} />
              </span>
            </button>
          )}
          {!playing && (
            <figcaption className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/55 px-3 py-1 text-[12px] font-medium text-white backdrop-blur">
              Mechanism diagram, 8 seconds
            </figcaption>
          )}
        </figure>
        {SHOWCASE_STILLS.map((s) => (
          <figure key={s.src} className="group relative aspect-video overflow-hidden rounded-[18px] bg-[#07070B]">
            <img
              src={s.src}
              alt={s.alt}
              width={800}
              height={450}
              loading="lazy"
              decoding="async"
              className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none"
            />
            <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pb-2 pt-8 text-[12px] font-medium text-white">
              {s.label}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

/* ================================================================== */
/* Closing + footer                                                    */
/* ================================================================== */

function Closing() {
  const lang = useLang();
  return (
    <section className={`${container} relative z-10 mt-20 sm:mt-28`} aria-labelledby="closing-title">
      <div className="relative isolate overflow-hidden rounded-[28px] bg-[#07070B] px-6 py-12 text-center text-[#FAF8F3] ring-1 ring-inset ring-white/5 sm:px-12 sm:py-16">
        <span aria-hidden="true" className="absolute -left-24 top-1/4 -z-10 size-[26rem] rounded-full bg-[#2B63F6]/30 blur-[90px]" />
        <span aria-hidden="true" className="absolute -right-24 bottom-0 -z-10 size-[28rem] rounded-full bg-[#B43CC8]/30 blur-[100px]" />
        <h2 id="closing-title" className="mx-auto max-w-2xl text-balance font-serif text-[34px] font-normal leading-[1.08] tracking-[-0.015em] sm:text-[48px]">
          Every story deserves to be <em className="text-brand-gradient italic">seen.</em>
        </h2>
        <a
          href={href.create}
          className="mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-brand-gradient px-7 text-[15px] font-semibold text-white shadow-cta transition hover:brightness-110 active:scale-[0.98] motion-reduce:transition-none"
        >
          <SparkleIcon size={18} /> {t("home.start", lang)}
        </a>
      </div>
    </section>
  );
}

function Footer() {
  const lang = useLang();
  const link = "inline-flex min-h-11 items-center transition-colors hover:text-ink";
  return (
    <footer className={`${container} relative z-10 mt-16 border-t border-line py-8 text-[14px] text-muted`}>
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <a href={href.home} className="flex items-center gap-2.5 rounded-xl text-ink" aria-label="Zupona, home">
          <FoxMark className="size-7" />
          <span className="text-[15px] font-medium tracking-[0.3em]">ZUPONA</span>
        </a>
        <nav aria-label={t("nav.footer", lang)} className="-my-3 flex flex-wrap gap-x-6">
          <a href={href.create} className={link}>{t("nav.create", lang)}</a>
          <a href={href.films} className={link}>{t("nav.films", lang)}</a>
          <a href={href.library} className={link}>{t("nav.library", lang)}</a>
          <a href={href.guide} className={link}>{t("nav.guide", lang)}</a>
          <a href={href.account} className={link}>{t("nav.account", lang)}</a>
        </nav>
      </div>
      <p className="mt-6 text-[13px]">
        © <span suppressHydrationWarning>{new Date().getFullYear()}</span> Zupona AI
      </p>
    </footer>
  );
}

/* ================================================================== */
/* Mobile tab bar                                                      */
/* ================================================================== */

// The same five places the desktop nav names, in the same order.
const NAV_ITEMS = [
  { screen: "home", key: "nav.home", to: href.home, Icon: HomeIcon },
  { screen: "create", key: "nav.create", to: href.create, Icon: SparkleIcon },
  { screen: "films", key: "nav.films", to: href.films, Icon: FilmIcon },
  { screen: "library", key: "nav.library", to: href.library, Icon: ImageIcon },
  { screen: "account", key: "nav.account", to: href.account, Icon: UserIcon },
] as const;

function MobileNav({ route }: { route: Route }) {
  const lang = useLang();
  return (
    <nav
      aria-label={t("nav.sections", lang)}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {NAV_ITEMS.map(({ screen, key, to, Icon }) => {
          const on = route.screen === screen;
          return (
            <li key={screen}>
              <a
                href={to}
                aria-current={on ? "page" : undefined}
                className={`relative flex min-h-[56px] flex-col items-center justify-center gap-1 pb-3 pt-2.5 text-[11.5px] font-medium transition-colors ${on ? "text-brand-ink" : "text-muted"}`}
              >
                <Icon size={22} />
                {t(key, lang)}
                <span
                  aria-hidden="true"
                  className={`absolute bottom-1 h-[3px] w-7 rounded-full bg-brand-gradient transition-opacity ${on ? "opacity-100" : "opacity-0"}`}
                />
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/* ================================================================== */
/* Brief dialog                                                        */
/* ================================================================== */

type Brief = {
  title: string;
  minutes: number;
  mode: Mode;
  idea: string;
  voiceName?: string;
  voiceUrl?: string;
  runtime: string;
  category: string;
  age: string;
  style: string;
  music: string;
  credits: number;
  chapters: Chapter[];
};

function briefText(b: Brief) {
  return [
    "Zupona documentary brief",
    "",
    `Working title: ${b.title}`,
    b.mode === "idea" ? `Idea: ${b.idea}` : `Voiceover: ${b.voiceName ?? "—"}${b.idea ? ` (about: ${b.idea})` : ""}`,
    `Length: ${b.runtime} · Audience: ${b.age}`,
    `Idea system: ${b.category} · Style: ${b.style} · Music: ${b.music}`,
    "Cost: free during the private beta",
    "",
    "Chapters:",
    ...b.chapters.map((c) => `${formatClock(c.start)}  ${c.title}`),
  ].join("\n");
}

function BriefDialog({ open, onClose, brief }: { open: boolean; onClose: () => void; brief: Brief }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setCopied(false);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const copy = async () => {
    const text = briefText(brief);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
  };

  const facts = [
    ["Starts from", brief.mode === "idea" ? "Your idea" : "Your voiceover"],
    ["Style", brief.style],
    ["Music", brief.music],
    ["Cost", "Free during beta"],
  ];

  return (
    <dialog
      ref={ref}
      aria-labelledby="brief-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-[28px] border border-line bg-surface p-0 text-ink shadow-pop backdrop:bg-[#141413]/50 backdrop:backdrop-blur-[2px] open:motion-safe:animate-sheet sm:m-auto sm:max-w-lg sm:rounded-[28px]"
    >
      <div className="max-h-[92dvh] overflow-y-auto p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className={`${eyebrow} flex items-center gap-1.5`}>
              <CheckIcon size={16} /> Brief ready
            </p>
            <h2 id="brief-title" className="mt-2 text-balance font-serif text-[30px] font-normal leading-[1.1] text-ink">
              {brief.title}
            </h2>
            <p className="mt-2 text-[14px] text-muted">
              {brief.runtime} · {brief.category} · {brief.age}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 -mt-1 grid size-10 shrink-0 place-items-center rounded-full text-muted transition hover:bg-sunken hover:text-ink"
          >
            <CloseIcon size={20} />
          </button>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line">
          {facts.map(([k, v]) => (
            <div key={k} className="bg-surface p-4">
              <dt className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-muted">{k}</dt>
              <dd className="mt-1 text-[15px] font-medium text-ink">{v}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-6">
          <p className="text-[15px] font-medium text-ink">Chapters</p>
          <Timeline chapters={brief.chapters} totalSeconds={brief.chapters[brief.chapters.length - 1]?.end ?? 60} />
        </div>

        <MakeFilm brief={brief} open={open} />

        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={copy}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-line-strong text-[15px] font-medium text-ink transition hover:border-ink/40"
          >
            {copied ? <CheckIcon size={18} className="text-brand-ink" /> : <CopyIcon size={18} />}
            {copied ? "Copied" : "Copy brief"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-12 items-center justify-center rounded-full border border-line-strong text-[15px] font-medium text-ink transition hover:border-ink/40"
          >
            Keep editing
          </button>
        </div>
        <p className="sr-only" aria-live="polite">
          {copied ? "Brief copied to clipboard" : ""}
        </p>
      </div>
    </dialog>
  );
}

/* ================================================================== */
/* Make the film: the landing studio talks to the film engine          */
/* ================================================================== */

const KEY_STORE = "zupona:studio-key";
const FILMS_STORE = "zupona:films";

type FilmView = {
  id: string;
  status: string;
  done: number;
  stages: string[];
  costUsd: number;
  error?: string;
  warning?: string;
  progress?: { stage: string | null; running: boolean; done: number; total: number };
  resumeAt?: string;
};

const STAGE_NAMES: Record<string, string> = {
  market: "Studying what viewers want",
  s01: "Title and plan",
  research: "Researching the facts",
  sources: "Checking every source",
  s2: "Building the evidence",
  s3: "Planning the chapters",
  s4: "Characters, music and look",
  media: "Finding the footage",
  qa: "Quality check",
  edit: "Editing",
  viewer: "First-viewer test",
  originality: "Originality check",
  s6: "Final review",
  s7: "Titles, thumbnails and description",
};

function stageName(id: string) {
  if (id.startsWith("s5:")) return `Writing chapter ${id.slice(3).replace(/^C/, "")}`;
  if (id.startsWith("media:")) return `Footage for chapter ${id.slice(6).replace(/^C/, "")}`;
  if (id.startsWith("edit:")) return `Editing chapter ${id.slice(5).replace(/^C/, "")}`;
  return STAGE_NAMES[id] ?? id;
}

const STATUS_TEXT: Record<string, string> = {
  queued: "Getting ready",
  running: "Your film is being made",
  revising: "Improving the script",
  done: "Your film is ready",
  "done-with-gaps": "Your film is ready (a few shots need pictures)",
  paused: "Paused",
  "paused-quota": "Paused: the free AI limit is used up for today",
  failed: "Stopped",
  "stopped-budget": "Stopped at the budget limit",
};

/** The reset time in the reader's own clock, or empty when it cannot be read. */
function resetTime(at?: string) {
  if (!at) return "";
  const when = new Date(at);
  if (Number.isNaN(when.getTime())) return "";
  return when.toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" });
}

function readStore(key: string) {
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeStore(key: string, value: string) {
  try {
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
  } catch {
    /* private mode: the key is asked again next time */
  }
}

function rememberFilm(id: string, title: string) {
  try {
    const list = JSON.parse(readStore(FILMS_STORE) || "[]") as { id: string; title: string; at: string }[];
    const next = [{ id, title, at: new Date().toISOString() }, ...list.filter((f) => f.id !== id)].slice(0, 20);
    writeStore(FILMS_STORE, JSON.stringify(next));
  } catch {
    writeStore(FILMS_STORE, JSON.stringify([{ id, title, at: new Date().toISOString() }]));
  }
}

function lastFilmFor(title: string) {
  try {
    const list = JSON.parse(readStore(FILMS_STORE) || "[]") as { id: string; title: string }[];
    return list.find((f) => f.title === title)?.id ?? "";
  } catch {
    return "";
  }
}

function MakeFilm({ brief, open }: { brief: Brief; open: boolean }) {
  const [key, setKey] = useState("");
  const [askKey, setAskKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [film, setFilm] = useState<FilmView | null>(null);

  useEffect(() => {
    if (!open) return;
    const saved = readStore(KEY_STORE);
    setKey(saved);
    setAskKey(!saved);
    setError("");
    const last = lastFilmFor(brief.title);
    setFilm(last ? { id: last, status: "queued", done: 0, stages: [], costUsd: 0 } : null);
  }, [open, brief.title]);

  // Follow the film while the sheet is open.
  useEffect(() => {
    if (!open || !film?.id) return;
    let stop = false;
    let timer = 0;
    const poll = async () => {
      try {
        const res = await fetch(`/api/films/${film.id}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          const run = data.run ?? {};
          const stages = Object.keys(run.stages ?? {});
          if (!stop)
            setFilm({
              id: film.id,
              status: String(run.status ?? data.workflow?.status ?? "queued"),
              done: stages.length,
              stages,
              costUsd: Number(run.costUsd ?? 0),
              error: run.error ? String(run.error) : undefined,
              warning: run.status === "running" && run.lastError ? String(run.lastError.message ?? "") : undefined,
              progress: run.progress ?? undefined,
              resumeAt: run.resumeAt ? String(run.resumeAt) : undefined,
            });
          const finished = ["done", "done-with-gaps", "failed", "stopped-budget", "paused", "paused-quota"].includes(String(run.status));
          if (finished) return;
        }
      } catch {
        /* offline for a moment: try again */
      }
      if (!stop) timer = window.setTimeout(poll, 8000);
    };
    poll();
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [open, film?.id]);

  const start = async () => {
    if (brief.mode !== "idea") return;
    const studioKey = key.trim();
    if (!studioKey) {
      setAskKey(true);
      setError("Enter your studio key to start.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const notes = `Audience: ${brief.age}. Idea system: ${brief.category}. Style: ${brief.style}. Music: ${brief.music}.`;
      const res = await fetch("/api/films", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${studioKey}` },
        body: JSON.stringify({ topic: brief.idea, minutes: brief.minutes, notes, formatId: "auto", allowAi: false, ...(brief.motionLevel ? { motionLevel: brief.motionLevel } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        writeStore(KEY_STORE, "");
        setFilm(null);
        setAskKey(true);
        setError("That studio key is not right. Check it and try again.");
        return;
      }
      if (!res.ok || !data.id) {
        setError(String(data.error ?? "The studio could not start the film. Try again in a minute."));
        return;
      }
      writeStore(KEY_STORE, studioKey);
      setAskKey(false);
      rememberFilm(data.id, brief.title);
      setFilm({ id: data.id, status: "queued", done: 0, stages: [], costUsd: 0 });
      // Straight to the film's own page: watch it being born instead of a sheet that says "started".
      window.location.hash = href.film(String(data.id));
    } catch {
      setError("No connection. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  };

  if (brief.mode !== "idea") {
    // Voiceover mode: the creator's own recording becomes the film (src/voice-film.tsx).
    return null;
  }

  // Resume the same film: finished stages are kept and are not paid for again. A new film would throw
  // away the work already done, so a stopped film is never started over by "Try again".
  const resume = async () => {
    const studioKey = key.trim();
    if (!studioKey) {
      setAskKey(true);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/films/${film?.id}/resume`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${studioKey}` }, body: "{}" });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        writeStore(KEY_STORE, "");
        setAskKey(true);
        setError("That studio key is not right. Check it and try again.");
        return;
      }
      if (!res.ok) {
        setError(String(data.error ?? "The film could not be resumed."));
        return;
      }
      setFilm((now) => (now ? { ...now, status: "queued", error: undefined, resumeAt: undefined } : now));
    } catch {
      setError("No connection. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  };

  if (film) {
    const finished = film.status === "done" || film.status === "done-with-gaps";
    const stopped = film.status === "failed" || film.status === "stopped-budget" || film.status === "paused" || film.status === "paused-quota";
    const quota = film.status === "paused-quota";
    return (
      <div className="mt-6 rounded-2xl border border-line bg-canvas/50 p-4" aria-live="polite">
        <p className={`${eyebrow} flex items-center gap-1.5`}>
          {finished ? <CheckIcon size={16} /> : <span className="inline-block size-2 animate-pulse rounded-full bg-brand" />}
          {STATUS_TEXT[film.status] ?? film.status}
        </p>
        {!finished && !stopped && (
          <p className="mt-2 text-[14px] leading-relaxed text-ink-2">
            You can close this and come back: the film keeps being made. A short film takes a while on the free plan.
          </p>
        )}
        {!finished && !stopped && film.progress && film.progress.total > 0 && (
          <div className="mt-3">
            <p className="text-[13px] text-muted">
              Stage {Math.min(film.progress.done + 1, film.progress.total)} of {film.progress.total}
              {film.progress.stage ? ` · ${stageName(film.progress.stage)}` : ""}
            </p>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sunken" aria-hidden="true">
              <span className="block h-full rounded-full bg-brand-gradient" style={{ width: `${Math.round((Math.min(film.progress.done, film.progress.total) / Math.max(1, film.progress.total)) * 100)}%` }} />
            </div>
          </div>
        )}
        {quota && (
          <p className="mt-3 text-[14px] leading-relaxed text-ink-2">
            Your finished stages are saved. The free daily AI limit resets {resetTime(film.resumeAt) ? `around ${resetTime(film.resumeAt)}` : "at midnight California time (early afternoon in Bangladesh)"}; press Resume then and the film goes on from where it stopped.
          </p>
        )}
        {film.stages.length > 0 && (
          <ol className="mt-3 space-y-1.5 text-[14px] text-ink">
            {film.stages.slice(-6).map((s) => (
              <li key={s} className="flex items-center gap-2">
                <CheckIcon size={15} className="shrink-0 text-brand-ink" /> {stageName(s)}
              </li>
            ))}
          </ol>
        )}
        {film.warning && (
          <p className="mt-3 text-[13px] text-muted">
            {/PerDay|daily limit/i.test(film.warning)
              ? "The free AI limit was used up and the stage is being retried. If it stays used up, the film pauses with its work saved."
              : `Waiting and retrying: ${film.warning}`}
          </p>
        )}
        {stopped && !quota && film.error && <p className="mt-3 text-[14px] text-[#c2410c]">{film.error}</p>}
        {error && <p role="alert" className="mt-3 text-[14px] text-[#c2410c]">{error}</p>}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <a
            href={`/api/films/${film.id}/page`}
            target="_blank"
            rel="noopener"
            className="inline-flex h-11 items-center justify-center rounded-full bg-ink text-[14px] font-medium text-canvas transition hover:opacity-90"
          >
            Open the film
          </a>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              // A stopped film is resumed where it stopped (its finished stages are kept); otherwise back to the form.
              if (stopped) resume();
              else setFilm(null);
            }}
            className="inline-flex h-11 items-center justify-center rounded-full border border-line-strong text-[14px] font-medium text-ink transition hover:border-ink/40 disabled:opacity-60"
          >
            {stopped ? (busy ? "Resuming…" : quota ? "Resume now" : "Resume") : "Make another"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-6">
      {askKey && (
        <label className="block">
          <span className="text-[14px] font-medium text-ink">Studio key</span>
          <input
            type="password"
            autoComplete="current-password"
            autoCapitalize="off"
            spellCheck={false}
            value={key}
            onChange={(e) => {
              setKey(e.target.value);
              setError("");
            }}
            className="mt-2 h-12 w-full rounded-2xl border border-line bg-canvas/50 px-4 text-[16px] text-ink outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/15"
          />
          <span className="mt-1.5 block text-[12.5px] text-muted">Asked once, then saved on this device. Zupona is in private beta: no key yet? Copy the brief and keep it.</span>
        </label>
      )}
      <button
        type="button"
        onClick={start}
        disabled={busy}
        className="mt-4 flex h-[56px] w-full items-center justify-center rounded-2xl bg-brand-gradient px-4 text-[16px] font-semibold text-white shadow-cta transition hover:brightness-110 disabled:opacity-60"
      >
        {busy ? "Starting…" : "Make my film"}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-[14px] text-[#c2410c]">
          {error}
        </p>
      )}
    </div>
  );
}
