// A record whose own metadata names a broadcaster carries the station's logo in a corner of its footage. Pure; shared by the
// picture step (render/picture-taste.mjs re-exports it), the plan search (film-media.mjs) and the variety pool (footage-variety.mjs).

/**
 * A stock library that burns no mark into its files (Pixabay, Pexels): its footage is never judged by the corner-logo
 * detector. Teton film 51286365009: the detector flagged 15 Pixabay shots of rocks, mud and water as "TV logos",
 * 15 of 15 looked at had none; good clips were refused or had a corner cut away.
 * @param {unknown} url
 */
export function unmarkedStock(url) {
  return /^https?:\/\/(cdn\.pixabay\.com|videos\.pexels\.com|images\.pexels\.com)\//i.test(String(url ?? ""));
}

/** Broadcasters and TV collections whose footage carries the station's logo in a corner. */
const BROADCASTERS = /\b(?:cnn|bbc(?:\s*(?:news|world))?|abc\s*news|cbs(?:\s*news)?|nbc(?:\s*news)?|fox\s*news|msnbc|c-?span|pbs\s*newshour|sky\s*news|al\s*jazeera|rt\s*news|euronews|tv\s*news(?:\s*archive)?|tvnews|news\s*at\s*(?:six|ten|nine)|evening\s*news|nightly\s*news|kqed|kgo|kpix|ktvu|wnbc|wabc|wcbs|ntv|tbs|tnt|espn)\b/i;
/** Internet Archive identifiers of the TV News Archive: call letters, an 8-digit date, a show. */
const TV_IDENTIFIER = /(?:^|[\/_\s-])[A-Z]{3,5}_\d{8}_\d{6}_/;

/**
 * A record whose own metadata says a broadcaster made it (its title, collection, creator, tags or identifier): its footage carries a station logo.
 * @param {{ title?: string | null, id?: string, url?: string | null, mediaUrl?: string | null, previewUrl?: string | null, collection?: string | string[] | null, creator?: string | null, tags?: string[] | string | null, source?: string | null }} c
 */
export function logoSource(c) {
  const bag = [c.title, c.id, c.url, c.mediaUrl, c.previewUrl, Array.isArray(c.collection) ? c.collection.join(" ") : c.collection, c.creator, Array.isArray(c.tags) ? c.tags.join(" ") : c.tags].filter(Boolean).join(" ");
  const m = BROADCASTERS.exec(bag);
  if (m) return `a broadcaster (${m[0]})`;
  if (TV_IDENTIFIER.test(bag)) return "a TV News Archive recording";
  if (/\b(?:tvnews|tv-news|television news)\b/i.test(bag)) return "a TV news collection";
  return "";
}
