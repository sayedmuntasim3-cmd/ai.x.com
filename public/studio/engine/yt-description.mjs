/**
 * YouTube description generator: creates optimized video descriptions
 * with chapter timestamps, source links, and tags. Follows viral study
 * patterns (chapters every 1.5-3 min, chapter 1 = hook scene).
 *
 * Pure: takes film metadata and scenes, returns a formatted description.
 */

/**
 * Format a timestamp as M:SS or H:MM:SS.
 * @param {number} seconds
 * @returns {string}
 */
export function formatTimestamp(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

/**
 * Generate chapter markers from scenes.
 * Chapters every 1.5-3 min, first chapter at 0:00 = hook.
 * @param {{ start: number, end: number, title?: string, narration?: string }[]} scenes
 * @param {number} [maxChapters]
 * @returns {{ time: number, label: string }[]}
 */
export function buildChapters(scenes, maxChapters = 15) {
  const list = Array.isArray(scenes) ? scenes : [];
  if (!list.length) return [{ time: 0, label: "Introduction" }];
  const chapters = [];
  const minGap = 90; // 1.5 min minimum
  const maxGap = 180; // 3 min maximum
  let lastTime = -minGap;
  for (const s of list) {
    if (chapters.length >= maxChapters) break;
    const t = Number(s.start) || 0;
    if (t - lastTime < minGap) continue;
    const label = String(s.title ?? s.narration?.slice(0, 60) ?? `Chapter ${chapters.length + 1}`).trim();
    chapters.push({ time: t, label: label.length > 60 ? label.slice(0, 57) + "..." : label });
    lastTime = t;
  }
  // Ensure first chapter at 0:00
  if (!chapters.length || chapters[0].time > 0) {
    chapters.unshift({ time: 0, label: list[0].title ?? "Introduction" });
  }
  return chapters;
}

/**
 * Generate a full YouTube description.
 * @param {{
 *   title?: string,
 *   description?: string,
 *   scenes?: { start: number, end: number, title?: string, narration?: string }[],
 *   sources?: { title: string, url: string }[],
 *   tags?: string[],
 *   channelName?: string,
 * }} o
 * @returns {string}
 */
export function generateDescription(o = {}) {
  const lines = [];
  // Opening hook (first 2 lines visible before "Show more")
  const hook = o.description ? o.description.slice(0, 200) : (o.title ?? "A documentary.");
  lines.push(hook);
  lines.push("");

  // Chapters
  const chapters = buildChapters(o.scenes ?? []);
  if (chapters.length > 1) {
    lines.push("CHAPTERS:");
    for (const c of chapters) {
      lines.push(`${formatTimestamp(c.time)} ${c.label}`);
    }
    lines.push("");
  }

  // Sources
  if (o.sources && o.sources.length) {
    lines.push("SOURCES:");
    for (const s of o.sources) {
      lines.push(`- ${s.title}: ${s.url}`);
    }
    lines.push("");
  }

  // Tags
  if (o.tags && o.tags.length) {
    lines.push(o.tags.map((t) => `#${t.replace(/\s+/g, "")}`).join(" "));
    lines.push("");
  }

  // Footer
  if (o.channelName) {
    lines.push(`Subscribe to ${o.channelName} for more documentaries.`);
  }

  return lines.join("\n").trim();
}

/**
 * Generate a short description (for social media, under 280 chars).
 * @param {{ title?: string, description?: string }} o
 * @returns {string}
 */
export function shortDescription(o = {}) {
  const desc = o.description ?? o.title ?? "";
  if (desc.length <= 280) return desc;
  return desc.slice(0, 277) + "...";
}
