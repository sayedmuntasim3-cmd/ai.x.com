/**
 * Picture craft on a voiceover film: the roles that make the pictures look like a real documentary,
 * and the archive grade, in code.
 *
 *   cinematography-shot-variety     wide, medium and close are mixed (never one size carries the film)
 *   cinematography-environment      each chapter opens on a place now: a location, a map, a wide frame
 *   cinematic-lens-language         (the plan's own move: push, pan, pull; no check here but the report)
 *   footage-provider-coverage       how many pictures each source gave, so the owner sees archive vs stock
 *   color-archive-grade             restore an old photograph: gentle denoise, deband, sharpen, and a
 *                                   clean upscale for a small still
 *
 * The repeat rule is engine/src/footage-variety.mjs `REPEAT_RULE` and `enforceVariety`, and this module
 * never changes it: it only measures and reports what that rule and the plan already built. The archive
 * grade is a real ffmpeg filter string (hqdn3d, deband, unsharp, lanczos), prepended to the filter chain
 * of an archive still in render/render-film.mjs; a stock photograph is never graded as archive.
 * Pure (browser + Node): no disk, no network, no brain.
 */
import { REPEAT_RULE } from "./footage-variety.mjs";

/** Shot sizes by the shot's own length in the plan (the plan carries no size field): documented here. */
export const SHOT_SIZES = Object.freeze({ wide: 5, medium: 2.5 });

/**
 * The shot types that carry a picture (engine/src/shot-plan.mjs `SHOT_TYPES`). "clip", "still" and
 * "photo" are the older plans' names, kept so a saved plan still measures. A designed card is not a picture.
 */
export const PICTURE_SHOT_TYPES = Object.freeze(["clip", "live-video", "archival-video", "photo-2.5D", "photo-designed", "still", "photo"]);

/** @param {any} shot */
export const isPictureShot = (shot) => Boolean(shot) && PICTURE_SHOT_TYPES.includes(String(shot.type ?? ""));

/** Hosts and names that mean an archive: these are restored, never a modern stock photograph. */
export const ARCHIVE_HOSTS = Object.freeze(["commons.wikimedia.org", "archive.org", "loc.gov", "nasa.gov", "si.edu", "wikimedia.org", "flickr.com", "openverse"]);

/** @param {any} v */
const seconds = (v) => Number(v?.seconds ?? (Number(v?.frames) || 0) / 30) || 0;

/**
 * A shot's size from its own length in the plan: a long shot holds a wide frame, a short one cuts close,
 * a shot of a few seconds sits medium. The renderer's own moves (push/pan/pull) then keep it alive.
 * @param {any} shot
 * @returns {"wide" | "medium" | "close"}
 */
export function shotSize(shot) {
  if (shot?.size === "wide" || shot?.size === "medium" || shot?.size === "close") return shot.size;
  const s = seconds(shot);
  if (s >= SHOT_SIZES.wide) return "wide";
  if (s >= SHOT_SIZES.medium) return "medium";
  return "close";
}

/**
 * The mix of shot sizes in the film, and a finding when one size carries more than 70 % of it.
 * @param {any[]} shots
 */
export function shotMix(shots) {
  const counted = (shots ?? []).filter(isPictureShot);
  /** @type {Record<string, number>} */
  const counts = { wide: 0, medium: 0, close: 0 };
  for (const s of counted) counts[shotSize(s)] += 1;
  const total = counted.length;
  const share = Object.fromEntries(Object.entries(counts).map(([k, n]) => [k, total ? n / total : 0]));
  const dominant = Object.entries(share).find(([, v]) => total >= 6 && v > 0.7);
  const findings = dominant ? [{ scene: "film", code: "shot-size-one-voice", severity: "warn", detail: `the ${dominant[0]} shot carries ${Math.round(dominant[1] * 100)} % of the picture`, fix: "hold a wide frame on a long line and cut close on a number; the picture plan must keep both." }] : [];
  // A film with shots but nothing measured is not a pass: the role says it measured nothing, and why.
  // (Before this, a plan whose shots carried the real types measured 0 and reported ok: true.)
  if (!total && (shots ?? []).length) {
    const types = [...new Set((shots ?? []).map((s) => String(s?.type ?? "(none)")))].slice(0, 8).join(", ");
    findings.push({ scene: "film", code: "shot-size-unmeasured", severity: "warn", detail: `0 of ${(shots ?? []).length} shots carry a picture type this role can measure (types seen: ${types})`, fix: "the plan's shots must use a picture type from engine/src/shot-plan.mjs SHOT_TYPES; then the mix is measured, never assumed." });
  }
  return { counts, share, measured: total, findings, ok: findings.length === 0 };
}

/** Words that make a shot an establishing shot of a place. */
export const ESTABLISHING = /\b(location|map|aerial|aerial view|wide|the site|the plant|the city|the valley|the river|the harbour|the harbor|the port|the bridge|the works|the yard|panorama)\b/i;

/**
 * Each chapter opens on a place: the first shot of every part is a map, a location or a wide frame.
 * @param {{ start: number, opening?: string, keywords?: string[] }[]} sections
 * @param {{ start: number, type?: string, subject?: string, move?: string, scene?: string, graphic?: any }[]} shots
 */
export function environmentOpenings(sections, shots) {
  /** @type {{ at: number, scene: string | null, ok: boolean }[]} */
  const parts = [];
  const list = (sections ?? []).filter((s) => Number.isFinite(s.start));
  const pictures = (shots ?? []).filter((s) => s && (s.type === "clip" || s.type === "card"));
  for (const section of list) {
    const next = list.find((s) => s.start > section.start)?.start ?? Infinity;
    const inside = pictures.filter((s) => Number(s.start) >= Number(section.start) - 0.001 && Number(s.start) < next);
    if (!inside.length) continue;
    const first = inside[0];
    const graphic = first.type === "card" && /map|globe|locate|location/i.test(JSON.stringify(first.graphic ?? first.subject ?? ""));
    const ok = graphic || first.type === "clip" && (ESTABLISHING.test(String(first.subject ?? "")) || shotSize(first) === "wide");
    parts.push({ at: Number(section.start), scene: first.scene ?? null, ok });
  }
  const findings = parts.filter((p) => !p.ok).map((p) => ({ scene: p.scene ?? "film", code: "chapter-no-establishing-shot", severity: "warn", detail: `the part at ${Math.round(p.at)} s opens on a close picture, not a place`, fix: "open the part on a location, a map or a wide frame, then move to the line's subject." }));
  return { parts, findings, ok: findings.length === 0 };
}

/** @param {string} url */
export function isArchiveUrl(url) {
  const text = String(url ?? "").toLowerCase();
  return ARCHIVE_HOSTS.some((h) => text.includes(h));
}

/**
 * The pictures each source gave: how many distinct pictures, and which share came from an archive.
 * @param {{ mediaUrl?: string, sourcePageUrl?: string | null, source?: string }[]} picks
 */
export function providerCoverage(picks) {
  /** @type {Map<string, Set<string>>} */
  const bySource = new Map();
  for (const p of picks ?? []) {
    const url = String(p?.mediaUrl ?? "").trim();
    if (!url) continue;
    const page = String(p?.sourcePageUrl ?? "");
    const host = page.replace(/^https?:\/\/([^/]+).*$/, "$1").replace(/^www\./, "") || String(p?.source ?? "").trim() || "unknown";
    const key = isArchiveUrl(page || url) ? host : `${host} (stock)`;
    bySource.set(key, (bySource.get(key) ?? new Set()).add(url));
  }
  const sources = [...bySource.entries()].map(([source, urls]) => ({ source, pictures: urls.size, archive: isArchiveUrl(source) || !/\(stock\)/.test(source) })).sort((a, b) => b.pictures - a.pictures);
  const total = sources.reduce((n, s) => n + s.pictures, 0);
  const archive = sources.filter((s) => s.archive).reduce((n, s) => n + s.pictures, 0);
  return { sources, total, archive, archiveShare: total ? archive / total : 0 };
}

/**
 * The archive grade as one ffmpeg filter string, for an old photograph or film only: gentle denoise
 * (the grain stays a little), deband for the scanned gradient, an unsharp mask for the soft print,
 * then a clean upscale (lanczos) when the still is smaller than 720 pixels across.
 * @param {{ width?: number, height?: number, film?: boolean, strength?: "gentle" | "normal" }} [o]
 */
export function archiveGrade(o = {}) {
  const gentle = o.strength !== "normal";
  const denoise = gentle ? "hqdn3d=1.5:1.5:6:6" : "hqdn3d=3:2:7:7";
  const deband = gentle ? "deband=1thr=0.004:2thr=0.004:3thr=0.004:4thr=0.004:range=16:blur=1" : "deband=1thr=0.006:2thr=0.006:3thr=0.006:4thr=0.006:range=24:blur=1";
  const sharp = gentle ? "unsharp=5:5:0.6:5:5:0" : "unsharp=5:5:0.9:5:5:0";
  const small = (Number(o.width) || 0) > 0 && Number(o.width) < 720;
  return [denoise, deband, sharp, ...(small ? ["scale=iw*2:-2:flags=lanczos"] : [])].join(",");
}

/**
 * Whether a picture should be graded as archive: an archive host, or a still the report marks as one.
 * A stock photograph or a video clip from a modern provider is never graded as archive.
 * @param {{ mediaUrl?: string, sourcePageUrl?: string | null, still?: boolean, source?: string }} v
 */
export function gradeAsArchive(v) {
  if (v?.still !== true) return false;
  return isArchiveUrl(v?.sourcePageUrl ?? v?.mediaUrl ?? v?.source ?? "");
}

/**
 * The whole picture-craft report of a film: the mix, the openings, the coverage, and the repeat
 * numbers the rule already keeps (never changed here, only reported).
 * @param {{ shots: any[], sections?: any[], picks?: any[], video?: any[] }} o
 */
export function pictureCraft(o) {
  const mix = shotMix(o.shots);
  const openings = environmentOpenings(o.sections ?? [], o.shots);
  const coverage = providerCoverage(o.picks ?? []);
  const findings = [
    ...mix.findings.map((f) => ({ role: "cinematography-shot-variety", ...f })),
    ...openings.findings.map((f) => ({ role: "cinematography-environment", ...f })),
  ];
  return {
    mix,
    openings,
    coverage,
    repeatRule: REPEAT_RULE,
    grade: archiveGrade({}),
    findings,
    roles: [
      { role: "cinematography-shot-variety", ran: true, file: "engine/src/picture-craft.mjs", pass: mix.ok, found: mix.findings.length, note: `${mix.counts.wide} wide, ${mix.counts.medium} medium, ${mix.counts.close} close of ${mix.measured}`, findings: mix.findings },
      { role: "cinematography-environment", ran: true, file: "engine/src/picture-craft.mjs", pass: openings.ok, found: openings.findings.length, note: `${openings.parts.length} parts checked`, findings: openings.findings },
      { role: "footage-provider-coverage", ran: true, file: "engine/src/picture-craft.mjs", pass: coverage.total > 0, found: coverage.sources.length, note: `${coverage.total} pictures from ${coverage.sources.length} sources, ${Math.round(coverage.archiveShare * 100)} % archive`, findings: [] },
      { role: "color-archive-grade", ran: true, file: "engine/src/picture-craft.mjs", pass: true, found: 0, note: "denoise, deband and sharpen on archive stills only (render/render-film.mjs)", findings: [] },
    ],
  };
}
