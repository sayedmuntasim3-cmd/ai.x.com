/**
 * E2: the director's choice of visual TYPE for every shot, from what its sentences say.
 *
 * real photo / footage -> map (a place the voice names) -> number (a figure) -> mechanism animation (the
 * thing that failed, explained) -> timeline (several dates) -> quote. Pure: reads the shots and the sentence
 * tags (sentence-tags.mjs); returns what each shot WANTS and which of those wants the plan did not meet, so
 * the film's report (and the crew's graphics) can close the gap. It never edits a shot.
 */

export const WANT_TYPES = ["map", "stat", "mechanism", "timeline", "quote"];
const PICTURE_TYPES = ["live-video", "photo", "archive", "stock", "footage"];

/** @param {any} t one sentence's tags */
function wantOf(t) {
  if (/["“”]/.test(t.sentence) || /\b(said|told|wrote|testified|called it)\b/i.test(t.sentence)) return "quote";
  if (t.facts?.some((/** @type {any} */ f) => /\d/.test(f.number)) && t.numbers?.length) return "stat";
  if (t.places?.length) return "map";
  if (t.mechanism?.length && t.objects?.length >= 2) return "mechanism";
  if (t.dates?.length >= 2) return "timeline";
  return null;
}

/**
 * @param {{ id: string, type: string, start: number, end: number, scene?: string }[]} shots
 * @param {any[]} tags the sentence tags
 * @param {{ perMinute?: number }} [o] wants per minute at most (a viewer must not be buried in cards)
 */
export function chooseVisualTypes(shots, tags, o = {}) {
  const minutes = Math.max(1 / 60, ((shots.at(-1)?.end ?? 0) - (shots[0]?.start ?? 0)) / 60);
  const maxWants = Math.ceil(minutes * (o.perMinute ?? 4));
  /** @type {{ id: string, now: string, want: string, why: string }[]} */
  const wants = [];
  for (const s of shots) {
    if (!PICTURE_TYPES.includes(s.type)) continue;
    const mid = (s.start + s.end) / 2;
    const t = [...tags].reverse().find((x) => x.at <= mid && x.sc === s.scene) ?? tags.find((x) => x.sc === s.scene);
    const want = t ? wantOf(t) : null;
    if (want) wants.push({ id: s.id, now: s.type, want, why: String(t.sentence).slice(0, 90) });
  }
  // Spread: keep the wants furthest apart when there are more than the film should carry.
  const kept = wants.length <= maxWants ? wants : wants.filter((_, i) => i % Math.ceil(wants.length / maxWants) === 0);
  const count = (/** @type {{ type: string }[]} */ a) => a.reduce((/** @type {Record<string, number>} */ m, x) => ({ ...m, [x.type]: (m[x.type] ?? 0) + 1 }), {});
  const wantCount = kept.reduce((/** @type {Record<string, number>} */ m, x) => ({ ...m, [x.want]: (m[x.want] ?? 0) + 1 }), {});
  return { byType: count(shots), wants: kept, wantCount, haveDesigned: shots.filter((s) => !PICTURE_TYPES.includes(s.type)).length, perMinute: Math.round((kept.length / minutes) * 10) / 10 };
}
