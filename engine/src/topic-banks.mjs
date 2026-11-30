// @ts-nocheck
// B1 — Topic picture banks: helpers for the "no shot may ever render black or empty" rule.
// Pure module (browser + Node). The harvesters live in scripts; this file holds the
// quality filter, the fallback ladder, and the bank lookup the renderer/pipeline use.

export const MIN_PHOTO_WIDTH = 1280;
export const MIN_VIDEO_HEIGHT = 720;

export const LICENCE_OK = Object.freeze([
  "PD", "PDM-1.0", "CC0-1.0", "CC-BY", "CC-BY-SA",
  "US-GOV-PD", "PUBLIC-DOMAIN", "PEXELS", "PIXABAY",
]);

export function isLicenceOk(licence) {
  if (!licence) return false;
  return LICENCE_OK.includes(String(licence).toUpperCase());
}

export function qualityOk(asset) {
  if (!asset || typeof asset !== "object") return false;
  const w = Number(asset.width);
  const h = Number(asset.height);
  const kind = String(asset.kind || "").toLowerCase();
  if (kind === "video") {
    if (!Number.isFinite(h) || h < MIN_VIDEO_HEIGHT) return false;
  } else {
    if (!Number.isFinite(w) || w < MIN_PHOTO_WIDTH) {
      // unique historical photos may be marked archive-small
      if (asset.archiveSmall !== true) return false;
    }
  }
  if (asset.watermark === true || asset.logo === true) return false;
  return isLicenceOk(asset.licence || asset.license);
}

export function filterBank(assets) {
  if (!Array.isArray(assets)) return [];
  const seen = new Set();
  const out = [];
  for (const a of assets) {
    if (!qualityOk(a)) continue;
    const key = a.fileUrl || a.url || a.id;
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    out.push(a);
  }
  return out;
}

// The ladder from B1 §0, in order. Each entry is a rung name; callers try rungs in order
// and stop at the first that yields a usable asset.
export const FALLBACK_LADDER = Object.freeze([
  "topic-bank",
  "free-sources",
  "designed-moment",
  "labelled-illustration",
  "related-crop",
  "fallback-card",
]);

export function nextRung(current) {
  const i = FALLBACK_LADDER.indexOf(current);
  if (i < 0 || i + 1 >= FALLBACK_LADDER.length) return null;
  return FALLBACK_LADDER[i + 1];
}

/** @param {any} banks @param {any} topic */
export function bankForTopic(banks, topic) {
  if (!banks || typeof banks !== "object") return [];
  const key = String(topic || "").toLowerCase().trim();
  if (banks[key]) return filterBank(banks[key]);
  // fuzzy: first bank whose key contains the topic
  for (const k of Object.keys(banks)) {
    if (k.includes(key) || key.includes(k)) return filterBank(banks[k]);
  }
  return [];
}

/** @param {any} bank @param {any} usedIds */
export function pickFromBank(bank, usedIds = new Set()) {
  if (!Array.isArray(bank) || !bank.length) return null;
  for (const a of bank) {
    const id = a.id || a.fileUrl || a.url;
    if (id && usedIds.has(id)) continue;
    return a;
  }
  return bank[0] || null;
}
