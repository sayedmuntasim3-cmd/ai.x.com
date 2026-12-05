/**
 * Sync auditor (role: quality-timeline-qc).
 *
 * The owner's voice is the clock. Every shot, number card, mechanism animation, map, SFX and music
 * drop is measured against the word it belongs to. A shot is "off" when it starts more than `tolerance`
 * seconds away from its word; the release fails when more than `maxOffPct` of the measured items are off.
 *
 * Pure and side-effect free: it takes the measured items and the word timings and returns a report.
 * Re-timing is a separate, explicit step (`retime`) so callers decide whether to apply it.
 */

/** Default tolerance in seconds. */
export const DEFAULT_TOLERANCE = 0.3;
/** Default maximum share of off items that still passes (5%). */
export const DEFAULT_MAX_OFF_PCT = 0.05;

/**
 * An item to measure: { id, type, actual (seconds), expected (seconds) }.
 * `type` is one of "shot", "card", "animation", "map", "sfx", "drop"; only used for reporting.
 * @typedef {{ id: string, type?: string, actual: number, expected: number, tolerance?: number }} SyncItem
 */

/**
 * Measure one item.
 * @param {SyncItem} item
 * @param {number} tolerance
 * @returns {{ id: string, type: string, actual: number, expected: number, offset: number, tolerance: number, off: boolean }}
 */
export function measureItem(item, tolerance = DEFAULT_TOLERANCE) {
  const tol = Number.isFinite(item?.tolerance) ? Number(item.tolerance) : tolerance;
  const actual = Number(item?.actual);
  const expected = Number(item?.expected);
  const offset = Math.abs((Number.isFinite(actual) ? actual : 0) - (Number.isFinite(expected) ? expected : 0));
  return {
    id: String(item?.id ?? ""),
    type: String(item?.type ?? "item"),
    actual: Number.isFinite(actual) ? actual : 0,
    expected: Number.isFinite(expected) ? expected : 0,
    offset: Math.round(offset * 1000) / 1000,
    tolerance: tol,
    off: offset > tol,
  };
}

/**
 * Audit a list of measured items.
 * @param {{ items?: SyncItem[], tolerance?: number, maxOffPct?: number }} [o]
 * @returns {{ items: ReturnType<typeof measureItem>[], total: number, offCount: number, offPct: number, tolerance: number, maxOffPct: number, pass: boolean }}
 */
export function auditSync(o = {}) {
  const tolerance = Number.isFinite(o?.tolerance) ? o.tolerance : DEFAULT_TOLERANCE;
  const maxOffPct = Number.isFinite(o?.maxOffPct) ? o.maxOffPct : DEFAULT_MAX_OFF_PCT;
  const items = Array.isArray(o.items) ? o.items : [];
  const measured = items.map((it) => measureItem(it, tolerance));
  const total = measured.length;
  const offCount = measured.filter((m) => m.off).length;
  const offPct = total ? offCount / total : 0;
  return {
    items: measured,
    total,
    offCount,
    offPct: Math.round(offPct * 10000) / 10000,
    tolerance: Number(tolerance ?? DEFAULT_TOLERANCE),
    maxOffPct: Number(maxOffPct ?? DEFAULT_MAX_OFF_PCT),
    pass: offPct <= Number(maxOffPct ?? DEFAULT_MAX_OFF_PCT),
  };
}

/**
 * Re-time off items: set actual = expected (autofix). Returns a new list; does not mutate input.
 * @param {SyncItem[]} items
 * @returns {SyncItem[]}
 */
export function retime(items) {
  if (!Array.isArray(items)) return [];
  return items.map((it) => ({ ...it, actual: Number.isFinite(Number(it?.expected)) ? Number(it.expected) : it.actual }));
}

/**
 * Build measured items from word timings and shot starts: a shot is matched to the word whose start
 * is closest to the shot's start (within `matchWindow` seconds). Returns items for shots that matched.
 * @param {{ shots?: { id: string, start: number }[], words?: { text: string, start: number }[], type?: string, tolerance?: number, matchWindow?: number }} [o]
 * @returns {SyncItem[]}
 */
export function itemsFromShots(o = {}) {
  const shots = Array.isArray(o.shots) ? o.shots : [];
  const words = Array.isArray(o.words) ? o.words : [];
  const matchWindow = Number.isFinite(o?.matchWindow) ? Number(o.matchWindow) : 2;
  const type = o.type ?? "shot";
  const tolerance = o.tolerance;
  const out = [];
  for (const sh of shots) {
    const s = Number(sh?.start);
    if (!Number.isFinite(s)) continue;
    // nearest word
    let best = null; let bestD = Infinity;
    for (const w of words) {
      const ws = Number(w?.start);
      if (!Number.isFinite(ws)) continue;
      const d = Math.abs(ws - s);
      if (d < bestD) { bestD = d; best = w; }
    }
    if (best && bestD <= matchWindow) {
      out.push({ id: String(sh?.id ?? ""), type, actual: s, expected: Number(best.start), tolerance });
    }
  }
  return out;
}

/**
 * Score card: a number card lands on its spoken number. `cards` = [{ id, start, number }], `words` = [{text,start}].
 * Match by finding the word containing the number.
 * @param {{ cards?: { id: string, start: number, number: string|number }[], words?: { text: string, start: number }[], tolerance?: number }} [o]
 * @returns {SyncItem[]}
 */
export function itemsFromCards(o = {}) {
  const cards = Array.isArray(o.cards) ? o.cards : [];
  const words = Array.isArray(o.words) ? o.words : [];
  const tolerance = o.tolerance;
  const out = [];
  for (const c of cards) {
    const num = String(c?.number ?? "").trim();
    if (!num) continue;
    const start = Number(c?.start);
    if (!Number.isFinite(start)) continue;
    // find word whose text contains the number (or nearest word containing a digit)
    let expected = null;
    for (const w of words) {
      if (String(w?.text ?? "").includes(num)) { expected = Number(w.start); break; }
    }
    if (expected == null) {
      // fallback: nearest word by time
      let best = null; let bestD = Infinity;
      for (const w of words) {
        const ws = Number(w?.start);
        if (!Number.isFinite(ws)) continue;
        const d = Math.abs(ws - start);
        if (d < bestD) { bestD = d; best = w; }
      }
      if (best) expected = Number(best.start);
    }
    if (expected != null) out.push({ id: String(c?.id ?? ""), type: "card", actual: start, expected, tolerance });
  }
  return out;
}

/**
 * SFX items: each SFX's start against its event time. `sfx` = [{token, start}], `events` = [{token, time}].
 * @param {{ sfx?: { token: string, start: number }[], events?: { token: string, time: number }[], tolerance?: number }} [o]
 * @returns {SyncItem[]}
 */
export function itemsFromSfx(o = {}) {
  const sfx = Array.isArray(o.sfx) ? o.sfx : [];
  const events = Array.isArray(o.events) ? o.events : [];
  const tolerance = o.tolerance;
  const byToken = new Map(events.map((e) => [String(e?.token), Number(e?.time)]));
  const out = [];
  for (const s of sfx) {
    const t = byToken.get(String(s?.token));
    const start = Number(s?.start);
    if (!Number.isFinite(start)) continue;
    if (t == null || !Number.isFinite(t)) continue;
    out.push({ id: String(s?.token ?? ""), type: "sfx", actual: start, expected: t, tolerance });
  }
  return out;
}

export default { auditSync, measureItem, retime, itemsFromShots, itemsFromCards, itemsFromSfx, DEFAULT_TOLERANCE, DEFAULT_MAX_OFF_PCT };
