/**
 * Thumbnail variant generator: creates A/B test variants for YouTube
 * thumbnails following viral study patterns (dark base + red accent,
 * 0-4 words, single subject).
 *
 * Pure: takes a film's metadata, returns 2 thumbnail variants.
 */

/**
 * Generate thumbnail text (0-4 words, max 26 chars).
 * @param {string} title
 * @returns {string}
 */
export function thumbnailText(title) {
  const words = String(title ?? "").split(/\s+/).filter(Boolean);
  // Pick the most impactful 2-4 words.
  const impactful = words.filter((w) => /^(the|a|an|of|in|to|for|and|or|but)$/i.test(w) === false);
  const selected = impactful.slice(0, 4);
  let text = selected.join(" ");
  if (text.length > 26) {
    // Trim to 2 words.
    text = selected.slice(0, 2).join(" ");
  }
  return text.toUpperCase();
}

/**
 * Generate 2 thumbnail variants.
 * @param {{ title?: string, subject?: string, hasFace?: boolean }} o
 * @returns {{ variants: { name: string, style: string, text: string, description: string }[] }}
 */
export function thumbnailVariants(o = {}) {
  const text = thumbnailText(o.title ?? "");
  const variants = [
    {
      name: "object-only",
      style: "dark-base-red-accent",
      text,
      description: "Single subject on dark background, 0-4 words in red/white, no face. Matches viral pattern (b): black + red, high contrast.",
    },
    {
      name: "face-style",
      style: "face-plus-object",
      text,
      description: "Human face (owner or licensed) + single object, 0-4 words. Matches viral pattern (a): face in dangerous/odd place. Use only if a face is available.",
    },
  ];
  return { variants };
}

/**
 * Check if a thumbnail meets viral standards.
 * @param {{ text?: string, wordCount?: number, hasContrast?: boolean }} o
 * @returns {{ ok: boolean, problems: string[] }}
 */
export function thumbnailCheck(o = {}) {
  const problems = [];
  const text = String(o.text ?? "");
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length > 4) problems.push(`${words.length} words, max 4`);
  if (text.length > 26) problems.push(`${text.length} chars, max 26`);
  if (!o.hasContrast) problems.push("contrast not verified (need 4.5:1 minimum)");
  if (words.length === 0) problems.push("no text — consider adding 2-4 impactful words");
  return { ok: problems.length === 0, problems };
}
