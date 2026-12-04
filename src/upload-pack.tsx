import { useEffect, useState } from "react";
import { fill, t, useLang } from "./i18n";
import { chaptersText, packFromKit, packLinks, packMissing } from "./upload-pack.mjs";

/**
 * What a finished voiceover film comes with, on the film's own page: the three thumbnails (tap to download),
 * the ranked titles each with a copy button, the description, chapters, tags, pinned comment, the .srt, the
 * Shorts and the safety advice, in English and Bangla. Reads the upload kit the Worker keeps beside the film
 * (GET /api/voice/:id/extra/upload-kit.json); the card styles are the ones the rest of the page uses.
 */

const eyebrow = "text-[12px] font-semibold uppercase tracking-[0.16em] text-brand-ink";
const chip = "inline-flex h-9 items-center justify-center rounded-full border border-line-strong px-3 text-[13px] font-medium text-ink transition hover:border-ink/40";

function Copy({ text, lang }: { text: string; lang: "en" | "bn" }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        const finish = () => {
          setDone(true);
          window.setTimeout(() => setDone(false), 1600);
        };
        try {
          navigator.clipboard.writeText(text).then(finish, finish);
        } catch {
          finish();
        }
      }}
      className={chip}
    >
      {done ? t("pack.copied", lang) : t("pack.copy", lang)}
    </button>
  );
}

function Block({ title, children, copy, lang }: { title: string; children: React.ReactNode; copy?: string; lang: "en" | "bn" }) {
  return (
    <section className="mt-4 rounded-2xl border border-line bg-canvas/50 p-4">
      <div className="flex items-center justify-between gap-3">
        <h4 className={eyebrow}>{title}</h4>
        {copy ? <Copy text={copy} lang={lang} /> : null}
      </div>
      <div className="mt-2">{children}</div>
    </section>
  );
}

/** What this film still lacks, plainly (also used in the "My films" rows). */
export function DeliveryNote({ delivery }: { delivery: unknown }) {
  const lang = useLang();
  const d = packMissing(delivery, lang);
  if (!d.known || d.ok) return null;
  return (
    <div className="mt-2 rounded-xl bg-sunken px-3 py-2">
      <p className="text-[12.5px] font-medium text-ink-2">{t("pack.missing", lang)}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-[12.5px] leading-relaxed text-muted">
        {d.items.map((i) => (
          <li key={i.code}>{i.text}</li>
        ))}
      </ul>
    </div>
  );
}

export function UploadPack({ extras, delivery }: { extras?: Record<string, string> | null; delivery?: unknown }) {
  const lang = useLang();
  const links = packLinks(extras);
  const [kit, setKit] = useState<ReturnType<typeof packFromKit> | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "none">("idle");
  const kitUrl = links.kit;

  useEffect(() => {
    if (!kitUrl) {
      setState("none");
      return;
    }
    let stop = false;
    setState("loading");
    fetch(kitUrl, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (stop) return;
        if (data) {
          setKit(packFromKit(data));
          setState("idle");
        } else setState("none");
      })
      .catch(() => {
        if (!stop) setState("none");
      });
    return () => {
      stop = true;
    };
  }, [kitUrl]);

  const nothing = !links.thumbs.length && !links.shorts.length && !links.srt && !kitUrl;
  const miss = packMissing(delivery, lang);
  if (nothing && !miss.known) return null;

  return (
    <div className="mt-6" aria-label={t("pack.title", lang)}>
      <p className={eyebrow}>{t("pack.title", lang)}</p>
      <DeliveryNote delivery={delivery} />
      {miss.known && miss.ok && <p className="mt-2 text-[13px] text-muted">{t("pack.complete", lang)}</p>}

      {links.thumbs.length > 0 && (
        <Block title={t("pack.thumbs", lang)} lang={lang}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {links.thumbs.map((th) => (
              <a key={th.id} href={th.url} download className="block overflow-hidden rounded-xl border border-line">
                <img src={th.preview} alt={th.id} loading="lazy" className="aspect-video w-full object-cover" />
              </a>
            ))}
          </div>
        </Block>
      )}

      {state === "loading" && <p className="mt-4 text-[13px] text-muted">{t("pack.loading", lang)}</p>}
      {state === "none" && !kit && !links.thumbs.length && <p className="mt-4 text-[13px] text-muted">{t("pack.nokit", lang)}</p>}

      {kit && kit.titles.length > 0 && (
        <Block title={t("pack.titles", lang)} lang={lang}>
          <ol className="space-y-2">
            {kit.titles.map((title, i) => (
              <li key={title} className="flex items-start justify-between gap-3">
                <span className="text-[14px] leading-snug text-ink">
                  {i + 1}. {title}
                </span>
                <Copy text={title} lang={lang} />
              </li>
            ))}
          </ol>
        </Block>
      )}
      {kit && kit.description && (
        <Block title={t("pack.description", lang)} copy={kit.description} lang={lang}>
          <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink-2">{kit.description}</pre>
        </Block>
      )}
      {kit && kit.chapters.length > 0 && (
        <Block title={t("pack.chapters", lang)} copy={chaptersText(kit.chapters)} lang={lang}>
          <ul className="space-y-1 text-[13px] text-ink-2">
            {kit.chapters.map((c) => (
              <li key={c.stamp + c.title}>
                <span className="font-mono text-muted">{c.stamp}</span> {c.title}
              </li>
            ))}
          </ul>
        </Block>
      )}
      {kit && kit.tags.length > 0 && (
        <Block title={t("pack.tags", lang)} copy={kit.tags.join(", ")} lang={lang}>
          <p className="text-[13px] leading-relaxed text-ink-2">{[...kit.tags, ...kit.hashtags].join(", ")}</p>
        </Block>
      )}
      {kit && kit.pinnedComment && (
        <Block title={t("pack.pinned", lang)} copy={kit.pinnedComment} lang={lang}>
          <p className="text-[13.5px] leading-relaxed text-ink-2">{kit.pinnedComment}</p>
        </Block>
      )}
      {kit && kit.advice.length > 0 && (
        <Block title={t("pack.advice", lang)} lang={lang}>
          <ul className="list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-ink-2">
            {kit.advice.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </Block>
      )}

      {(links.srt || links.shorts.length > 0) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {links.srt && (
            <a href={links.srt} download className={chip}>
              {t("pack.captions", lang)}
            </a>
          )}
          {links.shorts.map((s) => (
            <a key={s.name} href={s.url} download className={chip}>
              {fill(t("pack.short", lang), { n: s.n })}
            </a>
          ))}
        </div>
      )}
      {links.files.length > 0 && (
        <details className="mt-3">
          <summary className="inline-flex min-h-8 cursor-pointer list-none items-center text-[12.5px] text-muted hover:text-ink [&::-webkit-details-marker]:hidden">{t("pack.files", lang)}</summary>
          <div className="mt-2 flex flex-wrap gap-2">
            {links.files.map((f) => (
              <a key={f.name} href={f.url} download className={chip}>
                {f.name}
              </a>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
