/**
 * Size probe (phase 2, pictures): many free archives answer a search without the picture's pixel size
 * (NASA, Smithsonian, The Met, the Art Institute, most open-archive harvesters). The pre-download gate
 * refuses a candidate whose size is unknown ("size unknown"), so every result of those archives was
 * thrown away before anyone looked at it (Fresnel film, Dec 16: 1660 found, 1635 refused, 0 chosen).
 *
 * This reads only the first bytes of the picture's own file (a JPEG's SOF marker, a PNG's IHDR, a GIF's
 * header, a WebP's VP8 header) and writes the real width and height on the candidate, so the size gate
 * judges the true picture: a big archive scan passes, a small one is still refused. Nothing is guessed.
 */
// jpegSize lives here, in a leaf with no imports; render/thumb-guarantee.mjs imports it from here. The other way round
// made a cycle (own-place -> rerank -> size-probe -> thumb-guarantee -> voice-thumbnails -> render-film) that left
// render-film's top-level await unsettled (exit 13) in run 49843537917.
/** The pixel size of a JPEG (its SOFn marker), or null. Pure. @param {Buffer} buf */
export function jpegSize(buf) {
  if (!buf || buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) { i += 1; continue; }
    const m = buf[i + 1];
    if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01 || m === 0xff) { i += m === 0xff ? 1 : 2; continue; }
    const len = buf.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  return null;
}

const UA = "ZuponaStudio/1.0 (documentary media search; https://github.com/sayedmuntasim3-cmd/ai.x.com)";
export const PROBE_BYTES = 65_535;

/** Width and height from the first bytes of a picture file, or null. Pure. @param {Buffer} buf */
export function pictureSize(buf) {
  if (!buf || buf.length < 24) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8) return jpegSize(buf);
  // PNG: signature, then the IHDR chunk with width and height.
  if (buf.readUInt32BE(0) === 0x89504e47 && buf.toString("ascii", 12, 16) === "IHDR") return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  if (buf.toString("ascii", 0, 3) === "GIF") return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP" && buf.length >= 30) {
    const kind = buf.toString("ascii", 12, 16);
    if (kind === "VP8X") return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    if (kind === "VP8 ") return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    if (kind === "VP8L") { const b = buf.readUInt32LE(21); return { width: 1 + (b & 0x3fff), height: 1 + ((b >> 14) & 0x3fff) }; }
  }
  return null;
}

/** A still whose size the archive did not state and whose licence already passes. @param {any} c */
export function needsProbe(c) {
  return Boolean(c && c.mediaType === "image" && !(c.width && c.height) && typeof c.mediaUrl === "string" && /^https:\/\//.test(c.mediaUrl) && c.rights?.allowed !== false);
}

/**
 * Reads the size of the first bytes of one URL.
 * @param {string} url @param {{ fetch?: typeof fetch, timeoutMs?: number }} [o]
 */
export async function probeSize(url, o = {}) {
  const get = o.fetch ?? fetch;
  const res = await get(url, { headers: { range: `bytes=0-${PROBE_BYTES}`, "user-agent": UA }, redirect: "follow", signal: AbortSignal.timeout(o.timeoutMs ?? 6000) });
  if (!res.ok && res.status !== 206) return null;
  // Read at most PROBE_BYTES even when the server ignores the range and sends the whole file.
  const reader = res.body?.getReader?.();
  if (!reader) return pictureSize(Buffer.from(await res.arrayBuffer()).subarray(0, PROBE_BYTES));
  const parts = [];
  let got = 0;
  try {
    while (got < PROBE_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(Buffer.from(value)); got += value.length;
      const size = pictureSize(Buffer.concat(parts));
      if (size) return size;
    }
  } finally { reader.cancel().catch(() => {}); }
  return pictureSize(Buffer.concat(parts));
}

/**
 * Fills width and height on the best candidates of each shot that lack them (mutates the candidates).
 * lists: one candidate list per shot, already filtered; rank: orders a shot's list best first.
 * cache: url -> [width, height] or 0 (unreadable), kept between runs by the caller.
 * @param {any[][]} lists
 * @param {{ rank?: (list: any[], i: number) => any[], perShot?: number, concurrency?: number, timeoutMs?: number, budgetMs?: number, cache?: Record<string, number[] | 0>, fetch?: typeof fetch }} [o]
 */
export async function fillSizes(lists, o = {}) {
  const cache = o.cache ?? {};
  const perShot = o.perShot ?? 8;
  /** @type {Map<string, any[]>} */
  const byUrl = new Map();
  lists.forEach((list, i) => {
    const todo = (o.rank ? o.rank(list, i) : list).filter(needsProbe).slice(0, perShot);
    for (const c of todo) { const a = byUrl.get(c.mediaUrl); if (a) a.push(c); else byUrl.set(c.mediaUrl, [c]); }
  });
  const stats = { asked: byUrl.size, fromCache: 0, read: 0, unreadable: 0, big: 0 };
  const put = (/** @type {any[]} */ cs, /** @type {{ width: number, height: number } | null} */ s) => { if (!s?.width || !s?.height) return; for (const c of cs) { c.width = s.width; c.height = s.height; c.sizeProbed = true; } };
  const queue = [];
  for (const [url, cs] of byUrl) {
    const hit = cache[url];
    if (Array.isArray(hit)) { put(cs, { width: hit[0], height: hit[1] }); stats.fromCache += 1; }
    else if (hit === 0) stats.fromCache += 1;
    else queue.push([url, cs]);
  }
  const stopAt = Date.now() + (o.budgetMs ?? 90_000);
  await Promise.all(Array.from({ length: Math.min(o.concurrency ?? 8, queue.length) }, async () => {
    for (let job = queue.shift(); job && Date.now() < stopAt; job = queue.shift()) {
      const [url, cs] = /** @type {[string, any[]]} */ (job);
      let s = null;
      // A timeout or a refused connection is not remembered (the next run asks again); an unreadable file is.
      try { s = await probeSize(url, o); } catch { stats.unreadable += 1; continue; }
      if (s?.width) { cache[url] = [s.width, s.height]; put(cs, s); stats.read += 1; if (s.width >= 1600) stats.big += 1; }
      else { cache[url] = 0; stats.unreadable += 1; }
    }
  }));
  return stats;
}
