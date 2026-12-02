/**
 * The US federal archives that hold real motion about an engineering disaster, and the reading of
 * YouTube's answer about them (pure; no network).
 *
 * ADD-ON §7 asks for real motion from the US federal archives on the Deepwater film. Two separate
 * questions are answered here, and they are never mixed:
 *
 *  - **What exists.** The archives publish their own films on YouTube; the Data API says which ones are
 *    real, how long they run and whether they may be embedded. That is a measurement of the archive's
 *    catalogue, not a licence to download from YouTube: the film's picture ladder may only use a file the
 *    archive itself serves (NASA's library, DVIDS, csb.gov), which `scripts/build-bank.mjs` cuts into the
 *    topic bank. A YouTube id is provenance and a credit line here, never a picture source.
 *  - **What is worth watching.** The same search also finds the Deepwater and offshore documentaries the
 *    reference bar should be measured against (GAPS.md §5.2). Those become watcher rows, with the numbers
 *    the API actually returned.
 */

/** The archives §7 names, plus NASA, which is the one whose own library serves downloadable 720p files. */
export const FEDERAL_CHANNELS = Object.freeze([
  { handle: "@USCSB", archive: "CSB", name: "U.S. Chemical Safety Board", owns: "investigation films of the blowout preventer, the cement job and the gas alarm" },
  { handle: "@USCG", archive: "USCG", name: "U.S. Coast Guard", owns: "the response at sea: skimmers, controlled burns, the vessels" },
  { handle: "@NOAA", archive: "NOAA", name: "NOAA", owns: "the slick from above and the science of the Gulf" },
  { handle: "@BOEMgov", archive: "BOEM", name: "Bureau of Ocean Energy Management", owns: "the lease, the well and the regulator's own record" },
  { handle: "@DVIDShub", archive: "DVIDS", name: "DVIDS (US military media)", owns: "Coast Guard and Navy footage of the response" },
  { handle: "@NASA", archive: "NASA", name: "NASA", owns: "satellite passes over the spill, public domain and downloadable" },
]);

/** A title that is about this film's subject (the offshore rig, the spill, the well) rather than the genre. */
export const SAME_TOPIC = /\b(deepwater|horizon|oil[\s-]+spill|oil[\s-]+rig|offshore|blowout|macondo|gulf(?:\s+of\s+mexico)?)\b/i;

/** What a film by the archive has to be to count as motion a documentary can use. */
export const FEDERAL_MOTION = Object.freeze({
  /** A clip shorter than this is a social cut, not footage. */
  minSeconds: 30,
  /** Longer than this is a hearing or a lecture, not a shot. */
  maxSeconds: 3600,
});

/**
 * The comparators GAPS §5.2 names by hand. A search ranks by views and can leave one of them outside its top
 * 25, so they are asked for by id and kept in the watcher's list whatever the search returns.
 */
export const PINNED_REFERENCES = Object.freeze([
  { id: "ABIkWS_YavM", why: "Wendover Productions, How Offshore Oil Rigs Work — the niche's own offshore reference (3,088,533 views, 12.1 min)" },
]);

/** The two queries §7 and GAPS §5.2 need, in the words a person would type. */
export const FEDERAL_QUERIES = Object.freeze([
  { id: "deepwater-motion", q: "Deepwater Horizon oil spill", why: "ADD-ON §7: real federal motion about the spill" },
  { id: "offshore-motion", q: "offshore oil rig", why: "ADD-ON §7: the rig and the sea, from a federal camera" },
]);

/**
 * ISO 8601 duration ("PT1H2M3S") to seconds. YouTube returns this shape, never a number.
 * @param {unknown} iso
 */
export function parseIsoDuration(iso) {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(String(iso ?? "").trim());
  if (!m) return 0;
  const [, d, h, min, s] = m;
  return (Number(d ?? 0) * 86400) + (Number(h ?? 0) * 3600) + (Number(min ?? 0) * 60) + Number(s ?? 0);
}

/**
 * One video from `videos.list` (part=snippet,contentDetails,statistics,status), read as a row.
 * Nothing is invented: a field the API did not return stays empty.
 * @param {any} item @param {Map<string, { archive: string, name: string }>} channels
 */
export function videoRow(item, channels) {
  const id = String(item?.id ?? "");
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
  const snippet = item?.snippet ?? {};
  const channelId = String(snippet.channelId ?? "");
  const federal = channels.get(channelId);
  return {
    id,
    title: String(snippet.title ?? "").trim(),
    channel: String(snippet.channelTitle ?? "").trim(),
    channelId,
    seconds: parseIsoDuration(item?.contentDetails?.duration),
    publishedAt: String(snippet.publishedAt ?? "").slice(0, 10),
    views: Number(item?.statistics?.viewCount ?? 0),
    embeddable: item?.status?.embeddable !== false,
    privacy: String(item?.status?.privacyStatus ?? ""),
    archive: federal?.archive ?? "",
    federal: Boolean(federal),
    url: `https://www.youtube.com/watch?v=${id}`,
  };
}

/**
 * §7's answer: the archive films that are real motion, long enough to cut a shot from, and embeddable.
 * @param {any[]} items `videos.list` items
 * @param {Map<string, { archive: string, name: string }>} channels
 */
export function federalMotion(items, channels) {
  return videoRows(items, channels)
    .filter((row) => row.federal && row.privacy === "public" && row.embeddable)
    .filter((row) => row.seconds >= FEDERAL_MOTION.minSeconds && row.seconds <= FEDERAL_MOTION.maxSeconds)
    .sort((a, b) => a.archive.localeCompare(b.archive) || b.seconds - a.seconds);
}

/**
 * The rows of a `videos.list` answer, without the items that are not a video (a playlist id, a channel id).
 * @param {any[]} items @param {Map<string, { archive: string, name: string }>} channels
 */
function videoRows(items, channels) {
  /** @type {NonNullable<ReturnType<typeof videoRow>>[]} */
  const out = [];
  for (const item of items ?? []) {
    const row = videoRow(item, channels);
    if (row) out.push(row);
  }
  return out;
}

/**
 * GAPS §5.2's answer: the same-topic films the reference bar should be measured against. The watcher's
 * own floors are used (1M views, 8 to 45 minutes, English title) so a row added here is a row the watch
 * job would pick, not a note beside it.
 * @param {any[]} items `videos.list` items
 * @param {Map<string, { archive: string, name: string }>} channels
 */
export function watchRows(items, channels) {
  /** @type {Set<string>} */
  const seen = new Set();
  return videoRows(items, channels)
    // Two searches can return the same film; the watcher gets one row per video.
    .filter((row) => (seen.has(row.id) ? false : seen.add(row.id)))
    .filter((row) => row.privacy === "public" && row.embeddable)
    // Same topic, not the whole genre: GAPS §5.2 asks for the Deepwater/offshore comparators.
    .filter((row) => SAME_TOPIC.test(row.title))
    .filter((row) => row.views >= 1_000_000 && row.seconds >= 480 && row.seconds <= 2700)
    .filter((row) => {
      const letters = [...row.title].filter((c) => /\p{L}/u.test(c));
      return letters.length >= 8 && letters.filter((c) => /[A-Za-z]/.test(c)).length / letters.length >= 0.95;
    })
    .map((row) => ({
      id: row.id,
      title: row.title,
      channel: row.channel,
      channelId: row.channelId,
      publishedAt: row.publishedAt,
      views: row.views,
      durationSeconds: row.seconds,
      // The niche is fixed: disasters, megaprojects, hidden infrastructure.
      pillar: /deepwater|horizon|oil spill/i.test(row.title) ? "engineering-disaster" : "hidden-infrastructure",
      why: "GAPS §5.2: same-topic reference for the first film",
    }))
    .sort((a, b) => b.views - a.views);
}

/** The channels map the two readers take, from `channels.list` items. @param {any[]} items */
export function channelMap(items) {
  /** @type {Map<string, { archive: string, name: string }>} */
  const map = new Map();
  for (const item of items ?? []) {
    const id = String(item?.id ?? "");
    const handle = String(item?.snippet?.customUrl ?? "").toLowerCase();
    const known = FEDERAL_CHANNELS.find((c) => c.handle.toLowerCase() === handle || c.handle.slice(1).toLowerCase() === handle.replace(/^@/, ""));
    if (id && known) map.set(id, { archive: known.archive, name: known.name });
  }
  return map;
}
