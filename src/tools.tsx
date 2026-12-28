/**
 * Tools (#/tools): what only the old advanced studio (/studio/) had, brought into the one studio
 * on 28 Dec 2026 (owner: "one studio, nothing important left behind"). Same engine code as before:
 *
 *   Script check   engine/src/script-coach.mjs + script-doctor.mjs (the free brain through /api/coach)
 *   Topic radar    engine/src/topic-radar.mjs + /api/ideas + the market ledger's top 10
 *   YouTube        /api/youtube/connect, and /api/films/:id/retention (learn where viewers left a published film)
 *   Daily report   /api/health/report
 */
import { useEffect, useState } from "react";
import { useLang } from "./i18n";
import { href } from "./routes";
import { loadFilms, readKey, type Film } from "./film-data";


/**
 * The engine's own modules, loaded only when this screen opens, from the copy the site already serves
 * (/studio/engine/, kept identical to engine/src by `cd engine && npm run sync`), so Home and Create stay as light as before.
 */
type Engine = Record<string, any>;
let enginePromise: Promise<Engine> | null = null;
const load = (name: string) => import(/* the served copy, not bundled */ `/studio/engine/${name}.mjs`);
function loadEngine(): Promise<Engine> {
  enginePromise ??= Promise.all(["script-coach", "script-doctor", "doctor-report", "fact-check", "fact-lookup", "topic-radar", "messages"].map(load))
    .then((mods) => Object.assign({}, ...mods))
    .catch((e) => { enginePromise = null; throw e; });
  return enginePromise;
}
function useEngine(): Engine | null {
  const [e, setE] = useState<Engine | null>(null);
  useEffect(() => { void loadEngine().then(setE).catch(() => setE(null)); }, []);
  return e;
}
let E: Engine = {};
const coachMarkedHtml = (...a: any[]) => E.coachMarkedHtml(...a);
const coachReportMarkdown = (...a: any[]) => E.coachReportMarkdown(...a);
const coachScript = (...a: any[]) => E.coachScript(...a);
const brainThrough = (...a: any[]) => E.brainThrough(...a);
const clockOf = (...a: any[]) => E.clockOf(...a);
const doctorScript = (...a: any[]) => E.doctorScript(...a);
const doctorWithBrain = (...a: any[]) => E.doctorWithBrain(...a);
const improveByCode = (...a: any[]) => E.improveByCode(...a);
const doctorMarkdown = (...a: any[]) => E.doctorMarkdown(...a);
const flaggedRows = (...a: any[]) => E.flaggedRows(...a);
const factCheck = (...a: any[]) => E.factCheck(...a);
const lookupPack = (...a: any[]) => E.lookupPack(...a);
const anniversariesAhead = (...a: any[]) => E.anniversariesAhead(...a);
const radarSuggestions = (...a: any[]) => E.radarSuggestions(...a);
const say = (...a: any[]) => E.say(...a);

const container = "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8";
const eyebrow = "text-[12px] font-semibold uppercase tracking-[0.16em] text-brand-ink";
const card = "rounded-[26px] border border-line bg-surface p-5 sm:p-6";
const field = "mt-2 block w-full rounded-2xl border border-line-strong bg-canvas/50 px-4 py-3 text-[15px] text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/15";
const chip = "inline-flex h-10 items-center rounded-full border border-line-strong px-4 text-[14px] font-medium text-ink-2 transition hover:border-ink/40 hover:text-ink disabled:opacity-40";
const go = "inline-flex h-11 items-center rounded-full bg-brand-gradient px-5 text-[15px] font-semibold text-white shadow-cta transition hover:brightness-110 disabled:opacity-50";

type L = "en" | "bn";
const S = (lang: L, code: string, params?: Record<string, unknown>) => say({ code, params } as any, lang);
const T = (lang: L, en: string, bn: string) => (lang === "bn" ? bn : en);

function download(name: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

const authed = (key: string) => ({ authorization: `Bearer ${key}` });

/* ------------------------------------------------------------------ */
/* Script check: coach marks + story doctor                            */
/* ------------------------------------------------------------------ */

function ScriptCheck({ lang }: { lang: L }) {
  const [topic, setTopic] = useState("");
  const [text, setText] = useState("");
  const [coach, setCoach] = useState<any>(null);
  const [doctor, setDoctor] = useState<any>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const run = () => {
    setStatus("");
    if (!text.trim()) { setCoach(null); setDoctor(null); setStatus(S(lang, "coach.empty")); return; }
    const t = topic.trim();
    setCoach(coachScript({ text, topic: t }));
    const before = doctorScript({ text, topic: t });
    if (before.total === null) { setDoctor(null); return; }
    const code = improveByCode({ text, topic: t });
    const d = { topic: t, source: text, before, text: code.text, after: doctorScript({ text: code.text, topic: t }), changes: code.changes, by: "code", pack: null as any, check: null as any, factsWhy: "" };
    setDoctor(d);
    if (t) {
      void lookupPack({ topic: t, base: "/studio/facts", fetch: (u: string) => fetch(u) }).then((r: any) => {
        setDoctor((cur: any) => (cur?.source === text ? { ...cur, pack: r.pack, factsWhy: r.error, check: r.pack ? factCheck({ pack: r.pack, text }) : null } : cur));
      });
    }
  };

  const brainCoach = async () => {
    const key = readKey();
    if (!coach) return;
    if (!key) { setStatus(S(lang, "coach.brainNeeds")); return; }
    setBusy(true);
    setStatus(T(lang, "The free brain is reading…", "ফ্রি-ব্রেইন পড়ছে…"));
    try {
      const res = await fetch("/api/coach", { method: "POST", headers: { "content-type": "application/json", ...authed(key) }, body: JSON.stringify({ text, topic: topic.trim() }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.report) { setStatus(S(lang, "coach.brainError", { why: String(body.error ?? res.status) })); return; }
      const r = body.report;
      setCoach(r);
      setStatus(r.stopped ? S(lang, "coach.brainStopped", { why: r.stopped }) : r.brainUsed ? S(lang, "coach.brainUsed", { count: r.marks.filter((m: any) => m.rule === "brain").length }) : S(lang, "coach.brainNone"));
    } catch (e) {
      setStatus(S(lang, "coach.brainError", { why: String((e as Error).message ?? e) }));
    } finally { setBusy(false); }
  };

  const brainDoctor = async () => {
    const key = readKey();
    if (!doctor || busy) return;
    if (!key) { setStatus(S(lang, "coach.brainNeeds")); return; }
    setBusy(true);
    const brain = brainThrough(async (ask: unknown) => {
      const res = await fetch("/api/coach", { method: "POST", headers: { "content-type": "application/json", ...authed(key) }, body: JSON.stringify({ doctor: ask }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(String(body.error ?? res.status));
      return String(body.text ?? "");
    });
    try {
      const r = await doctorWithBrain({ text: doctor.source, topic: doctor.topic, pack: doctor.pack, brain, onPart: (part: number, parts: number) => setStatus(S(lang, "doctor.working", { part, parts })) });
      setDoctor((d: any) => ((r.after.total ?? 0) >= (d.after.total ?? 0) ? { ...d, text: r.text, after: r.after, by: r.by, changes: r.by === "code" ? d.changes : [] } : d));
      setStatus(r.stopped ? S(lang, "doctor.stopped", { why: r.stopped }) : S(lang, "doctor.done", { changed: r.parts.filter((p: any) => p.changed).length, parts: r.parts.length }));
    } finally { setBusy(false); }
  };

  const rows = doctor?.check ? flaggedRows(doctor.check) : [];
  return (
    <div className={card}>
      <p className="text-[18px] font-medium text-ink">{T(lang, "Script check (coach and story doctor)", "স্ক্রিপ্ট চেক (কোচ আর গল্পের ডাক্তার)")}</p>
      <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{S(lang, "coach.lead")}</p>
      <label className="mt-4 block text-[14px] font-medium text-ink">{S(lang, "coach.topic")}
        <input className={field} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Teton Dam" />
      </label>
      <label className="mt-3 block text-[14px] font-medium text-ink">{S(lang, "coach.scriptLabel")}
        <textarea className={`${field} min-h-[180px]`} dir="auto" value={text} onChange={(e) => setText(e.target.value)} placeholder={T(lang, "Paste your draft here…", "আপনার খসড়া এখানে পেস্ট করুন…")} />
      </label>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={go} onClick={run}>{S(lang, "coach.run")}</button>
        {coach && <button type="button" className={chip} disabled={busy} onClick={brainCoach}>{S(lang, "coach.brain")}</button>}
        {coach && <button type="button" className={chip} onClick={() => download("script-coach.md", coachReportMarkdown(coach, { title: topic.trim() || "draft" }))}>{S(lang, "coach.download")}</button>}
      </div>
      {status && <p role="status" className="mt-3 text-[13.5px] text-ink-2">{status}</p>}

      {doctor && (
        <div className="mt-6 rounded-2xl border border-line p-4">
          <p className="text-[16px] font-medium text-ink">{S(lang, "doctor.title")}</p>
          <p className="mt-1 text-[14px] text-ink-2">{S(lang, "doctor.total", { before: doctor.before.total, after: doctor.after.total })}</p>
          <p className="mt-1 text-[12.5px] text-muted">{S(lang, "doctor.ruler")}</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(E.DOCTOR_DIMS ?? []).map((x: any) => {
              const v = doctor.before.score[x.id], w = doctor.after.score[x.id];
              return (
                <div key={x.id} className={`rounded-xl px-3 py-2 ${w >= 7 ? "bg-brand/10" : "bg-sunken"}`}>
                  <p className="text-[12px] font-semibold text-ink">{S(lang, `doctor.dim.${x.id}`)}</p>
                  <p className="text-[14px] tabular-nums text-ink-2">{v === w ? `${v}` : `${v} → ${w}`}</p>
                </div>
              );
            })}
          </div>
          {doctor.check ? (
            <div className="mt-4">
              <p className="text-[14px] font-medium text-ink">{S(lang, "doctor.facts", { checked: doctor.check.checked, sources: doctor.pack.sources.length, confirmed: doctor.check.counts.confirmed, flagged: rows.length })}</p>
              <ul className="mt-2 space-y-2">
                {rows.map((r: any, i: number) => (
                  <li key={i} className="text-[13.5px] text-ink-2">
                    {S(lang, "doctor.factRow", { said: r.said, found: r.found })}{" "}
                    <a className="underline" href={r.url} target="_blank" rel="noopener noreferrer">{r.site}</a>
                    <blockquote dir="auto" className="mt-1 border-l-2 border-line pl-3 text-muted">{r.sentence}</blockquote>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-3 text-[12.5px] text-muted">{doctor.topic ? (doctor.factsWhy ? S(lang, "doctor.factsNone", { reason: doctor.factsWhy }) : "…") : S(lang, "doctor.factsTopic")}</p>
          )}
          <details className="mt-4">
            <summary className="cursor-pointer text-[14px] font-medium text-ink">{S(lang, "doctor.notes", { count: doctor.before.notes.length })}</summary>
            <ol className="mt-2 space-y-2">
              {doctor.before.notes.map((n: any, i: number) => (
                <li key={i} className="text-[13.5px] text-ink-2">
                  <span className="text-muted">{clockOf(n.at)}</span> <span dir="auto">{n.text}</span>
                  <p className="text-ink">{S(lang, n.code, n.params)}</p>
                </li>
              ))}
            </ol>
          </details>
          <p className="mt-4 text-[14px] font-medium text-ink">{S(lang, "doctor.improved")}</p>
          <p className="text-[12.5px] text-muted">{S(lang, doctor.by === "brain" ? "doctor.byBrain" : "doctor.byCode")}</p>
          <textarea className={`${field} min-h-[220px]`} dir="auto" aria-label={S(lang, "doctor.improved")} value={doctor.text} onChange={(e) => setDoctor({ ...doctor, text: e.target.value })} />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={chip} onClick={async () => { await navigator.clipboard.writeText(doctor.text); setStatus(S(lang, "doctor.copied")); }}>{S(lang, "doctor.copy")}</button>
            <button type="button" className={chip} onClick={() => download("story-doctor.md", doctorMarkdown({ ...doctor, sources: doctor.pack?.sources.length, lang }))}>{S(lang, "doctor.download")}</button>
            <button type="button" className={chip} disabled={busy} onClick={brainDoctor}>{S(lang, "doctor.rewrite")}</button>
          </div>
        </div>
      )}

      {coach && (
        <div className="mt-6">
          <p className="text-[16px] font-medium text-ink">{S(lang, "coach.scores")}</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {coach.scores.map((s: any) => (
              <div key={s.id ?? s.label.en} className={`rounded-xl px-3 py-2 ${s.value === null ? "bg-sunken" : s.value >= 7 ? "bg-brand/10" : "bg-sunken"}`}>
                <p className="text-[12px] font-semibold text-ink">{s.label[lang]}</p>
                <p className="text-[14px] tabular-nums text-ink-2">{s.value === null ? "—" : `${s.value}/10`}</p>
                <p className="text-[11.5px] text-muted">{s.measured[lang]}</p>
              </div>
            ))}
          </div>
          <p className="mt-5 text-[16px] font-medium text-ink">
            {coach.marks.length ? S(lang, "coach.marks", { count: coach.marks.length, fail: coach.marks.filter((m: any) => m.kind === "fail").length }) : S(lang, "coach.noMarks")}
          </p>
          <ol className="mt-2 space-y-3">
            {coach.marks.map((m: any) => (
              <li key={m.id} className="rounded-xl border border-line p-3 text-[13.5px]">
                <p className="text-muted">{m.rule} · {clockOf(m.time ?? 0)}</p>
                <blockquote dir="auto" className="mt-1 border-l-2 border-line pl-3 text-ink">{m.quote}</blockquote>
                <p className="mt-1 text-ink-2">{m.why[lang]}</p>
                <p className="mt-1 font-medium text-ink">{m.fix[lang]}</p>
              </li>
            ))}
          </ol>
          <p className="mt-5 text-[16px] font-medium text-ink">{S(lang, "coach.marked")}</p>
          {/* coachMarkedHtml escapes every character of the draft; only its own <mark> and <br> are markup. */}
          <div dir="auto" className="mt-2 rounded-2xl border border-line p-4 text-[14.5px] leading-relaxed text-ink [&_mark]:rounded [&_mark]:bg-brand/15 [&_mark]:px-0.5" dangerouslySetInnerHTML={{ __html: coachMarkedHtml(text, coach.marks, lang) }} />
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Topic radar + market ledger                                         */
/* ------------------------------------------------------------------ */

function TopicRadar({ lang }: { lang: L }) {
  const [niche, setNiche] = useState("engineering disaster documentary");
  const [picks, setPicks] = useState<any[] | null>(null);
  const [status, setStatus] = useState("");
  const [market, setMarket] = useState<any>(null);
  useEffect(() => {
    fetch("/studio/data/niche-market-top.json").then((r) => (r.ok ? r.json() : null)).then(setMarket).catch(() => setMarket(null));
  }, []);
  const run = async () => {
    const ahead = anniversariesAhead({ now: Date.now() });
    let outliers: any[] | null = null;
    const key = readKey();
    if (key) {
      setStatus(T(lang, "Searching YouTube…", "ইউটিউবে খোঁজা হচ্ছে…"));
      try {
        const res = await fetch(`/api/ideas?q=${encodeURIComponent(niche.trim() || "engineering disaster documentary")}&months=3`, { headers: authed(key) });
        const body = await res.json().catch(() => ({}));
        if (res.ok && Array.isArray(body.picks)) { outliers = body.picks; setStatus(""); } else setStatus(String(body.error ?? res.status));
      } catch { setStatus(S(lang, "radar.keyNeeded")); }
    } else setStatus(S(lang, "radar.keyNeeded"));
    setPicks(radarSuggestions({ anniversaries: ahead, outliers, now: Date.now() }));
  };
  return (
    <div className={card}>
      <p className="text-[18px] font-medium text-ink">{S(lang, "radar.tab")}</p>
      <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{S(lang, "radar.lead")}</p>
      <label className="mt-4 block text-[14px] font-medium text-ink">{S(lang, "radar.niche")}
        <input className={field} value={niche} onChange={(e) => setNiche(e.target.value)} />
      </label>
      <button type="button" className={`${go} mt-4`} onClick={run}>{S(lang, "radar.run")}</button>
      {status && <p role="status" className="mt-3 text-[13.5px] text-ink-2">{status}</p>}
      {picks && (picks.length ? (
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-[14px] text-ink-2">
          {picks.map((p: any, i: number) => <li key={i}>{S(lang, p.kind === "anniversary" ? "radar.anniversary" : "radar.outlier", { title: p.title, ours: p.ours, ...p.why })}</li>)}
        </ol>
      ) : <p className="mt-4 text-[14px] text-muted">{S(lang, "radar.none")}</p>)}
      <div className="mt-6 rounded-2xl border border-line p-4">
        <p className="text-[16px] font-medium text-ink">{S(lang, "market.title")}</p>
        {market?.topics?.length ? (
          <>
            <p className="mt-1 text-[12.5px] text-muted">{S(lang, "market.lead", { n: market.topics.length, films: market.nicheFilms })}</p>
            <ul className="mt-2 space-y-1 text-[14px] text-ink-2">{market.topics.map((t: any, i: number) => <li key={i}>{S(lang, "market.row", t)}</li>)}</ul>
          </>
        ) : <p className="mt-1 text-[13.5px] text-muted">{S(lang, "market.none")}</p>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* YouTube: connect, learn from a published film; the daily report     */
/* ------------------------------------------------------------------ */

function YouTubeAndReport({ lang }: { lang: L }) {
  const [films, setFilms] = useState<Film[]>([]);
  const [filmId, setFilmId] = useState("");
  const [video, setVideo] = useState("");
  const [note, setNote] = useState("");
  const [report, setReport] = useState<string[] | null>(null);
  useEffect(() => {
    void loadFilms().then((f) => { setFilms(f); setFilmId(f[0]?.id ?? ""); }).catch(() => setFilms([]));
    const key = readKey();
    if (!key) return;
    fetch("/api/health/report", { headers: authed(key) })
      .then((r) => r.json().catch(() => null).then((b) => ({ ok: r.ok, b })))
      .then(({ ok, b }) => {
        const d = b?.report;
        if (!ok || !d) { setReport([T(lang, "No daily report yet.", "আজকের রিপোর্ট এখনো নেই।")]); return; }
        const f = d.films ?? {};
        const n = (p: any) => `${p?.total ?? 0} (${p?.passed ?? p?.done ?? 0}✓ ${p?.failed ?? 0}✗)`;
        setReport([
          `${String(d.generatedAt).slice(0, 16).replace("T", " ")} UTC · ${T(lang, "voiceover films", "ভয়েসওভার ফিল্ম")}: ${n(f.voiceover)} · ${T(lang, "idea films", "আইডিয়া ফিল্ম")}: ${n(f.idea)}`,
          ...(d.topFixes ?? []).slice(0, 3).map((x: unknown) => `${T(lang, "Fix first", "আগে ঠিক করুন")}: ${String(x).slice(0, 220)}`),
        ]);
      })
      .catch(() => setReport(null));
  }, [lang]);
  const connect = async () => {
    const key = readKey();
    if (!key) { setNote(T(lang, "Save the studio key in Account first.", "আগে অ্যাকাউন্টে স্টুডিও কী সেভ করুন।")); return; }
    const res = await fetch("/api/youtube/connect", { headers: authed(key) }).catch(() => null);
    const r = res ? await res.json().catch(() => ({})) : { error: "offline" };
    if (r.url && /^https:\/\/accounts\.google\.com\//.test(r.url)) window.open(r.url, "_blank", "noopener");
    else setNote(String(r.error ?? T(lang, "YouTube is not connected yet.", "ইউটিউব এখনো যুক্ত হয়নি।")));
  };
  const learn = async () => {
    const key = readKey();
    if (!key || !filmId || !video.trim()) { setNote(T(lang, "Choose the film, paste its YouTube link, and save the studio key in Account.", "ফিল্ম বাছুন, তার ইউটিউব লিংক দিন, আর অ্যাকাউন্টে স্টুডিও কী সেভ করুন।")); return; }
    setNote("…");
    const res = await fetch(`/api/films/${encodeURIComponent(filmId)}/retention`, { method: "POST", headers: { "content-type": "application/json", ...authed(key) }, body: JSON.stringify({ video: video.trim() }) }).catch(() => null);
    const r = res ? await res.json().catch(() => ({})) : { error: "offline" };
    setNote(r.ok
      ? T(lang, `Learned: 0:30 ${r.report.at30 ?? "?"}%, 1:00 ${r.report.at60 ?? "?"}%, ${r.report.drops} drops, ${r.report.holds} holds. The next films use it.`, `শেখা হলো: ০:৩০-এ ${r.report.at30 ?? "?"}%, ১:০০-তে ${r.report.at60 ?? "?"}%, ${r.report.drops}টা পতন, ${r.report.holds}টা ধরে রাখা। পরের ফিল্ম এটা কাজে লাগাবে।`)
      : String(r.error ?? res?.status));
  };
  return (
    <div className={card}>
      <p className="text-[18px] font-medium text-ink">{T(lang, "YouTube and the daily report", "ইউটিউব আর রোজকার রিপোর্ট")}</p>
      <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{T(lang, "Connect your channel once (read-only analytics). Then paste a published film's link: the studio learns where viewers left, and the next films use it.", "একবার চ্যানেল যুক্ত করুন (শুধু অ্যানালিটিক্স পড়া)। তারপর প্রকাশিত ফিল্মের লিংক দিন: দর্শক কোথায় চলে গেছে স্টুডিও তা শেখে, পরের ফিল্ম সেটা কাজে লাগায়।")}</p>
      <button type="button" className={`${chip} mt-4`} onClick={connect}>{T(lang, "Connect YouTube", "ইউটিউব যুক্ত করুন")}</button>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block text-[14px] font-medium text-ink">{T(lang, "Film", "ফিল্ম")}
          <select className={field} value={filmId} onChange={(e) => setFilmId(e.target.value)}>
            {films.map((f) => <option key={f.id} value={f.id}>{f.title || f.id}</option>)}
          </select>
        </label>
        <label className="block text-[14px] font-medium text-ink">{T(lang, "Its YouTube link", "এর ইউটিউব লিংক")}
          <input className={field} type="url" placeholder="https://youtu.be/..." value={video} onChange={(e) => setVideo(e.target.value)} />
        </label>
      </div>
      <button type="button" className={`${go} mt-4`} onClick={learn}>{T(lang, "Learn from it", "এখান থেকে শিখুন")}</button>
      {note && <p role="status" className="mt-3 text-[13.5px] text-ink-2">{note}</p>}
      <div className="mt-6 rounded-2xl border border-line p-4">
        <p className="text-[16px] font-medium text-ink">{T(lang, "Daily health report", "রোজকার স্বাস্থ্য রিপোর্ট")}</p>
        {report ? <ul className="mt-2 space-y-1 text-[13.5px] text-ink-2">{report.map((l, i) => <li key={i}>{l}</li>)}</ul>
          : <p className="mt-1 text-[13.5px] text-muted">{T(lang, "Save the studio key in Account to see it.", "দেখতে অ্যাকাউন্টে স্টুডিও কী সেভ করুন।")}</p>}
      </div>
    </div>
  );
}

export function ToolsScreen() {
  const lang = useLang() as L;
  const engine = useEngine();
  if (engine) E = engine;
  if (!engine) {
    return (
      <section className={`${container} relative z-10 pt-4 sm:pt-8`} aria-busy="true">
        <p className={eyebrow}>{T(lang, "Tools", "টুলস")}</p>
        <p className="mt-3 text-[15px] text-ink-2">{T(lang, "Opening the tools…", "টুলস খুলছে…")}</p>
      </section>
    );
  }
  return (
    <section className={`${container} relative z-10 pt-4 sm:pt-8`} aria-labelledby="tools-title">
      <p className={eyebrow}>{T(lang, "Tools", "টুলস")}</p>
      <h1 id="tools-title" className="mt-2 font-serif text-[34px] font-normal leading-[1.05] tracking-[-0.02em] text-ink sm:text-[46px]">
        {T(lang, "Before and after the film", "ফিল্মের আগে আর পরে")}
      </h1>
      <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-2">
        {T(lang, "Check a script before you record it, find the next topic, and learn from published films. The film itself is made in Create.", "রেকর্ড করার আগে স্ক্রিপ্ট চেক করুন, পরের বিষয় খুঁজুন, আর প্রকাশিত ফিল্ম থেকে শিখুন। ফিল্ম নিজে বানানো হয় Create-এ।")}{" "}
        <a className="underline" href={href.create}>{T(lang, "Create", "তৈরি")}</a>
      </p>
      <div className="mt-7 grid gap-4">
        <ScriptCheck lang={lang} />
        <div className="grid gap-4 lg:grid-cols-2">
          <TopicRadar lang={lang} />
          <YouTubeAndReport lang={lang} />
        </div>
      </div>
    </section>
  );
}
