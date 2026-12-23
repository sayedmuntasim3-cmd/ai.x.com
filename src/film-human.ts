/**
 * Plain words for a film that stopped. The studio and the film machine report raw text
 * ("POST /brain failed: 429 {...}", "SC0155 type-missing", "288.26666666665 s"); a visitor never sees
 * that. Every stop reason becomes one short sentence (English and Bangla, from ./i18n); the raw text
 * is kept for a collapsed "Details" toggle, with its long numbers rounded.
 */
import { t, type Lang } from "./i18n";

/** "288.26666666665" becomes "288"; "0.4217" becomes "0.4". */
export function roundNumbers(text: string): string {
  return text.replace(/\d+\.\d{3,}/g, (m) => {
    const n = Number(m);
    return n >= 10 ? String(Math.round(n)) : String(Math.round(n * 10) / 10);
  });
}

/** Whole hours until the free daily limit resets (midnight, Pacific time), never under 1. */
export function hoursToReset(now: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(now);
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return Math.max(1, Math.ceil((24 * 60 - (h * 60 + m)) / 60));
  } catch {
    return 12;
  }
}

/** Text that is already a plain sentence for a person is shown as it is. */
function looksTechnical(raw: string): boolean {
  return (
    raw.length > 140 ||
    /\b[1-5]\d\d\b|[{}]|https?:\/\/|\bSC\d{3,}\b|failed:|spentModels|quota|exception|undefined|\.mjs|\bat \w+\.|type-missing|RESOURCE_EXHAUSTED|\d+\.\d{3,}/i.test(raw) ||
    /without (saying why|a message)/i.test(raw)
  );
}

/** One short human sentence for a raw reason, and the raw text (rounded) for the Details toggle. */
export function humanReason(raw: string, lang: Lang, now: Date = new Date()): { text: string; details: string } {
  const src = String(raw ?? "").trim();
  if (!src) return { text: t("why.generic", lang), details: "" };
  // The dead GitHub token (worker/voice-api.mjs voice.github.token): the same plain words in the reader's language.
  if (/GitHub (key has expired|token is wrong)/i.test(src)) return { text: t("why.github", lang), details: "" };
  if (!looksTechnical(src)) return { text: src, details: "" };
  const details = roundNumbers(src).slice(0, 600);
  let key = "why.generic";
  if (/\b429\b|quota|RESOURCE_EXHAUSTED|rate.?limit|spentModels|FreeTier/i.test(src)) key = "why.quota";
  else if (/budget/i.test(src)) key = "why.budget";
  else if (/timed? ?out|timeout|took too long|exceeded/i.test(src)) key = "why.time";
  else if (/\bSC\d{3,}\b|type-missing|gate|critic|check/i.test(src)) key = "why.check";
  else if (/picture|image|media|footage|photo/i.test(src)) key = "why.pictures";
  else if (/no connection|network|fetch|ECONN|offline/i.test(src)) key = "why.net";
  const text = t(key, lang).replace("{h}", String(hoursToReset(now)));
  return { text, details };
}

/** The critic's reasons for a draft: at most three, short, with long numbers rounded. */
export function shortReasons(list: string[], max = 3): string[] {
  return list
    .map((r) => roundNumbers(String(r)).replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, max)
    .map((r) => (r.length > 110 ? `${r.slice(0, 107).trimEnd()}…` : r));
}
