/**
 * The voiceover form's Quran fields, kept apart from the page so they can be tested without a browser.
 * A surah is optional: empty means the film machine reads the recording and finds every surah and ayah
 * itself (engine/src/quran-locate.mjs), and asks instead of guessing when it is not sure.
 */

/**
 * What the surah field says, checked. Empty is valid and means "find it for me".
 * @param {unknown} value
 * @returns {{ ok: true, surah: number | null } | { ok: false, surah: null, error: string }}
 */
export function surahAsk(value) {
  const text = String(value ?? "").trim();
  if (!text) return { ok: true, surah: null };
  const n = Number(text);
  if (!Number.isInteger(n) || n < 1 || n > 114) {
    return { ok: false, surah: null, error: "A surah is a number from 1 to 114, or leave it empty and we find it for you." };
  }
  return { ok: true, surah: n };
}
