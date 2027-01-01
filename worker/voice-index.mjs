/**
 * My films in about a second. The list read every film's record from R2 on every ask (130 films, 5 s), though almost none had changed.
 * One file now keeps the records of films that are at rest. Every save and delete leaves a mark with R2's own time; a film is read
 * again when its mark is newer than the kept copy, when it is being made, when it changed in the last hour, or once a day.
 * The records stay the only truth: without the index file, or with a damaged one, every film is read as before.
 */
const INDEX_KEY = "voice-index/index.json";
const MARKS = "voice-index/changed/";
const REST_MS = 3600_000;
const KEEP_MS = 24 * 3600_000;
/** The Worker's clock and R2's may differ by some seconds. */
const CLOCK_MS = 60_000;

/** A record was written or deleted. Never stops the save itself. @param {any} bucket @param {string} id */
export async function markChanged(bucket, id) {
  await bucket.put(`${MARKS}${id}`, "1").catch(() => null);
}

/** @param {any} bucket @param {{ prefix: string, delimiter?: string }} o */
async function listAll(bucket, o) {
  const objects = [], prefixes = [];
  let cursor;
  for (let page = 0; page < 20; page += 1) {
    const got = await bucket.list({ ...o, ...(cursor ? { cursor } : {}) });
    objects.push(...(got.objects ?? []));
    prefixes.push(...(got.delimitedPrefixes ?? []));
    if (!got.truncated || !got.cursor) break;
    cursor = got.cursor;
  }
  return { objects, prefixes };
}

/**
 * Every film's record.
 * @param {any} bucket
 * @param {{ load: (id: string) => Promise<any>, isId: (id: string) => boolean, atRest: (rec: any) => boolean, changedAt: (rec: any) => number, now?: number }} o
 * @returns {Promise<any[]>}
 */
export async function allRecords(bucket, o) {
  const now = o.now ?? Date.now();
  const [folders, marks, kept] = await Promise.all([
    listAll(bucket, { prefix: "voice/", delimiter: "/" }),
    listAll(bucket, { prefix: MARKS }).catch(() => null),
    bucket.get(INDEX_KEY).then(async (/** @type {any} */ f) => (f ? JSON.parse(await f.text()) : null)).catch(() => null),
  ]);
  const ids = folders.prefixes.map((/** @type {string} */ p) => p.split("/")[1]).filter(o.isId);
  /** @type {Map<string, number>} */
  const changed = new Map((marks?.objects ?? []).map((/** @type {any} */ f) => [String(f.key).slice(MARKS.length), new Date(f.uploaded).getTime()]));
  const entries = marks && kept?.version === 1 && kept.entries && typeof kept.entries === "object" ? kept.entries : {};
  /** @type {Record<string, { readAt: number, rec: any }>} */
  const next = {};
  let fresh = 0;
  const recs = await Promise.all(ids.map(async (/** @type {string} */ id) => {
    const e = entries[id];
    const mark = changed.get(id) ?? 0;
    if (e?.rec?.id === id && Number.isFinite(mark) && e.readAt > mark + CLOCK_MS && now - e.readAt < KEEP_MS) { next[id] = e; return e.rec; }
    const rec = await o.load(id).catch(() => null);
    if (rec && o.atRest(rec) && now - o.changedAt(rec) > REST_MS) { next[id] = { readAt: now, rec: structuredClone(rec) }; fresh += 1; }
    return rec;
  }));
  if (marks && (fresh || Object.keys(entries).some((id) => !next[id]))) {
    await bucket.put(INDEX_KEY, JSON.stringify({ version: 1, entries: next }), { httpMetadata: { contentType: "application/json" } }).catch(() => null);
  }
  return recs.filter(Boolean);
}
