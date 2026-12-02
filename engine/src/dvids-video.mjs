/**
 * DVIDS video harvest: validates DVIDS video metadata and prepares
 * download plans for video files. DVIDS provides US military footage
 * that is public domain.
 *
 * Pure: takes DVIDS asset metadata, validates it, and returns a
 * download plan with quality tiers and frame extraction points.
 */

/** Quality tiers for video download. */
const QUALITY_TIERS = Object.freeze([
  { name: "1080p", minWidth: 1920, minHeight: 1080 },
  { name: "720p", minWidth: 1280, minHeight: 720 },
  { name: "480p", minWidth: 854, minHeight: 480 },
]);

/**
 * Validate a DVIDS video asset.
 * @param {{ id?: string, title?: string, url?: string, thumbnailUrl?: string, width?: number, height?: number, duration?: number, date?: string, credit?: string }} asset
 * @returns {{ valid: boolean, problems: string[] }}
 */
export function validateAsset(asset = {}) {
  const problems = [];
  if (!asset.id) problems.push("missing id");
  if (!asset.title) problems.push("missing title");
  if (!asset.url && !asset.thumbnailUrl) problems.push("no downloadable URL");
  if (asset.width && asset.height && asset.width < 640) problems.push("resolution too low (under 640px wide)");
  return { valid: problems.length === 0, problems };
}

/**
 * Pick the best quality tier for a video.
 * @param {number} width @param {number} height
 * @returns {string}
 */
export function bestQuality(width, height) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  for (const tier of QUALITY_TIERS) {
    if (w >= tier.minWidth && h >= tier.minHeight) return tier.name;
  }
  return "low";
}

/**
 * Plan frame extraction points for a video.
 * Extracts key frames at regular intervals for the documentary.
 * @param {{ duration?: number, interval?: number, maxFrames?: number }} [o]
 * @returns {number[]}
 */
export function framePlan(o = {}) {
  const duration = Number(o.duration) || 0;
  const interval = Number(o.interval) || 5;
  const maxFrames = Number(o.maxFrames) || 20;
  if (duration <= 0) return [];
  const frames = [];
  for (let t = 0; t < duration && frames.length < maxFrames; t += interval) {
    frames.push(Math.round(t * 10) / 10);
  }
  // Always include the last frame.
  if (frames.length < maxFrames && !frames.includes(duration)) {
    frames.push(Math.round(duration * 10) / 10);
  }
  return frames;
}

/**
 * Build a download plan for a DVIDS video.
 * @param {{ id?: string, title?: string, url?: string, thumbnailUrl?: string, width?: number, height?: number, duration?: number, date?: string, credit?: string }} [asset]
 * @returns {{ valid: boolean, problems: string[], quality: string, frames: number[], metadata: { title: string, duration: number, date: string, credit: string } }}
 */
export function downloadPlan(asset = {}) {
  const v = validateAsset(asset);
  const quality = bestQuality(asset?.width ?? 0, asset?.height ?? 0);
  const frames = framePlan({ duration: asset?.duration ?? 0 });
  return {
    valid: v.valid,
    problems: v.problems,
    quality,
    frames,
    metadata: {
      title: String(asset.title ?? "Untitled"),
      duration: Number(asset.duration) || 0,
      date: String(asset.date ?? ""),
      credit: String(asset.credit ?? "US DoD / DVIDS"),
    },
  };
}

/**
 * Filter a list of DVIDS assets, keeping only valid ones.
 * @param {any[]} assets
 * @returns {any[]}
 */
export function filterValid(assets) {
  const list = Array.isArray(assets) ? assets : [];
  return list.filter((a) => validateAsset(a).valid);
}
