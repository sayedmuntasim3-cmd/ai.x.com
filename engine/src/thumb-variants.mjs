/**
 * Thumbnail variant generator: creates A/B test variants for YouTube
 * thumbnails following viral study patterns (dark base + red accent,
 * 0-4 words, single subject).
 *
 * Pure: takes a film's metadata, returns 2 thumbnail variants.
 */

/**
 * Generate thumbnail text (0-4 words, max 26 chars).
 * @param {string} title
 * @returns {string}
 */
export function thumbnailText(title) {
  const words = String(title ?? "").split(/\s+/).filter(Boolean);
  // Pick the most impactful 2-4 words.
  const impactful = words.filter((w) => /^(the|a|an|of|in|to|for|and|or|but)$/i.test(w) === false);
  const selected = impactful.slice(0, 4);
  let text = selected.join(" ");
  if (text.length > 26) {
    // Trim to 2 words.
    text = selected.slice(0, 2).join(" ");
  }
  return text.toUpperCase();
}

/**
 * Generate 2 thumbnail variants.
 * @param {{ title?: string, subject?: string, hasFace?: boolean }} o
 * @returns {{ variants: { name: string, style: string, text: string, description: string }[] }}
 */
export function thumbnailVariants(o = {}) {
  const text = thumbnailText(o.title ?? "");
  const variants = [
    {
      name: "object-only",
      style: "dark-base-red-accent",
      text,
      description: "Single subject on dark background, 0-4 words in red/white, no face. Matches viral pattern (b): black + red, high contrast.",
    },
    {
      name: "face-style",
      style: "face-plus-object",
      text,
      description: "Human face (owner or licensed) + single object, 0-4 words. Matches viral pattern (a): face in dangerous/odd place. Use only if a face is available.",
    },
  ];
  return { variants };
}

/**
 * Check if a thumbnail meets viral standards.
 * @param {{ text?: string, wordCount?: number, hasContrast?: boolean }} o
 * @returns {{ ok: boolean, problems: string[] }}
 */
export function thumbnailCheck(o = {}) {
  const problems = [];
  const text = String(o.text ?? "");
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length > 4) problems.push(`${words.length} words, max 4`);
  if (text.length > 26) problems.push(`${text.length} chars, max 26`);
  if (!o.hasContrast) problems.push("contrast not verified (need 4.5:1 minimum)");
  if (words.length === 0) problems.push("no text — consider adding 2-4 impactful words");
  return { ok: problems.length === 0, problems };
}

/*
 * Picture roles and thumbnail concepts (4 Dec 2026, DEPT THUMBNAIL & PACKAGING). The film's own frames were often
 * off-topic (Hyatt film 477c6f27: a European village under "600 PEOPLE"), so a thumbnail now starts from the
 * strongest TRUE picture of the subject (the topic bank, then Commons, then the film), and each of the three
 * thumbnails is a different idea, the way the niche's best channels test them. Topic is data: nothing here names
 * a disaster.
 */

/** Words that say a picture shows the event itself or its aftermath. */
const EVENT = /\b(collaps\w*|wreck\w*|debris|ruin\w*|rubble|explo\w*|blast|fire|burn\w*|flame\w*|damage\w*|aftermath|disaster|failure|failed|fractur\w*|crack\w*|flood\w*|sink\w*|sank|spill\w*|derail\w*|crash\w*|destroy\w*|rescue\w*|victims?)\b/i;
/** Words that say a picture shows the part that failed, close. */
const DETAIL = /\b(connection|rod|rods|hanger|bolt|bolts|weld\w*|beam|joint|support|bearing|gusset|rivet\w*|valve|seal|o-ring|pipe|cable|close-?up|detail|fracture surface|failure point|nut|washer|preventer|wellhead|casing|ram|rams|shear|girder|pier|anchor|cofferdam)\b/i;
/** Words a topic name shares with every other disaster: never enough on their own to say a picture is of this one. */
const GENERIC = /^(the|a|an|of|in|on|at|and|disaster|collapse|collapsed|explosion|failure|fire|accident|crash|spill|sinking|flood|tragedy|incident|walkway|walkways|bridge|dam|tower|building|hotel|plant|mine|rig|ship|story|history|\d{4}|\d+)$/i;

/** Pictures that are not photographs of the place or the event. */
const NOT_A_PHOTO = /\b(chart|organi[sz]ational|diagram|schematic|maps?|locator|logo|emblem|seal of|document|letter|memo|page \d|pdf|cover|signature|portrait|headshot|infographic|graph|table|closure|boundary|trajectory|forecast|satellite image)\b/i;

/** @param {string} s */
const toks = (s) => String(s ?? "").toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").split(/\s+/).filter(Boolean);

/**
 * The words that name THIS subject (not any disaster): "Hyatt Regency walkway collapse, Kansas City, 1981" ->
 * ["hyatt", "regency"], places ["kansas", "city"]. Pure.
 * @param {string} topic
 */
export function topicKeys(topic) {
  const [head, ...rest] = String(topic ?? "").split(",");
  const name = toks(head).filter((w) => !GENERIC.test(w) && w.length > 1);
  const place = toks(rest.join(" ")).filter((w) => !GENERIC.test(w) && w.length > 1);
  return { name, place };
}

/**
 * What a candidate picture can do for a thumbnail. `on` is how surely it shows this subject (0-1, from its own
 * title, description and categories), `role` is the job it fits best. Pure.
 * @param {{ title?: string, description?: string, tags?: string[], width?: number | null, height?: number | null, source?: string }} pic
 * @param {string} topic
 * @returns {{ on: number, role: "event" | "detail" | "place", landscape: boolean, pixels: number }}
 */
export function pictureRole(pic, topic) {
  const keys = topicKeys(topic);
  const text = `${pic.title ?? ""} ${pic.description ?? ""} ${(pic.tags ?? []).join(" ")}`;
  const have = new Set(toks(text));
  const nameHit = keys.name.length ? keys.name.filter((w) => have.has(w)).length / keys.name.length : 0;
  const placeHit = keys.place.length ? keys.place.filter((w) => have.has(w)).length / keys.place.length : 0;
  // The film's own picked shots already passed the picture pass for this topic; they still need the name to count.
  const on = Math.min(1, nameHit * 0.8 + placeHit * 0.2 + (pic.source === "bank" ? 0.2 : 0));
  const role = DETAIL.test(text) ? "detail" : EVENT.test(text) ? "event" : "place";
  const w = Number(pic.width) || 0;
  const h = Number(pic.height) || 0;
  return { on, role, landscape: w >= h, pixels: w * h };
}

/**
 * The pictures a film's thumbnails may use, strongest first per role: only ones that name the subject
 * (on >= 0.5), at least 300 px on the short side, landscape and larger first. Pure.
 * @template {{ title?: string, description?: string, tags?: string[], width?: number | null, height?: number | null, source?: string }} P
 * @param {P[]} pictures @param {string} topic
 * @returns {{ event: (P & { fit: ReturnType<typeof pictureRole> })[], detail: (P & { fit: ReturnType<typeof pictureRole> })[], place: (P & { fit: ReturnType<typeof pictureRole> })[] }}
 */
export function rankThumbPictures(pictures, topic) {
  /** @type {{ event: any[], detail: any[], place: any[] }} */
  const out = { event: [], detail: [], place: [] };
  for (const p of pictures ?? []) {
    const fit = pictureRole(p, topic);
    if (fit.on < 0.5) continue;
    // The left of the seam is a real photograph: never a chart, map, logo, page or document (Deepwater's redo picked
    // an organisational chart as "the failed part").
    // Its Commons categories count too: a NOAA closure map's title says "Fishing Closure", its category says "Maps".
    if (NOT_A_PHOTO.test(`${p.title ?? ""} ${p.description ?? ""}`) || (p.tags ?? []).some((t) => /^maps?\b|\bmaps of\b|\bcharts?\b|\bdiagrams?\b|\blogos?\b/i.test(t))) continue;
    if (Math.min(Number(p.width) || 0, Number(p.height) || 0) < 300) continue;
    out[fit.role].push({ ...p, fit });
  }
  // A scanned report figure ("Figure 5.6 - NARA") is real but carries its page border and label: a photo is preferred.
  const score = (/** @type {any} */ p) => p.fit.on * 2 + (p.fit.landscape ? 1 : 0) + Math.min(1, p.fit.pixels / 1.5e6) + (p.source === "bank" ? 0.5 : 0) - (/\b(fig|figure)\b|\bNARA\b/i.test(String(p.title ?? "")) ? 1.6 : 0);
  for (const k of /** @type {const} */ (["event", "detail", "place"])) out[k].sort((a, b) => score(b) - score(a));
  return out;
}

/**
 * The three thumbnail concepts of a film, each a different idea (YouTube's Test & Compare needs a real choice):
 *   TH-A stake:     the strongest picture of the event, the key number ("114 DEAD");
 *   TH-B mechanism: the failed part, the cause ("A SMALL CHANGE");
 *   TH-C story:     another picture of the event or the place, the story line ("THEY CAME TO DANCE").
 * All three are drawn in The Seam (see below).
 * A concept with no picture for its role borrows the next best (never an off-topic one); with no true picture at
 * all the caller falls back to the film's own frames. Pure.
 * @param {{ pictures: ReturnType<typeof rankThumbPictures>, words: string[] }} o
 */
export function thumbConcepts(o) {
  const { event, detail, place } = o.pictures;
  const any = [...event, ...detail, ...place];
  const used = new Set();
  const take = (/** @type {any[][]} */ ...lists) => { for (const l of lists) for (const p of l) { const k = p.url ?? p.file ?? p.title; if (!used.has(k)) { used.add(k); return p; } } return null; };
  const a = take(event, detail, place);
  const b = take(detail, event, place);
  const after = take(event, detail);
  // "Before" is only ever a picture of the place itself, never a second wreck dressed as one.
  const before = place.length ? take(place) : null;
  const fallbackFor = (/** @type {any} */ p) => p ?? any[0] ?? null;
  // Every variant is the channel's one signature, "The Seam" (decided 3 Dec from 72 top-channel thumbnails,
  // docs/research/THUMBNAIL-STYLE.md section 4): the real frame left, its cyan drawing right, one orange ring on the
  // seam, a read-out, at most four huge words on the navy plate. The variants differ in picture, words and lean.
  return [
    { id: "TH-A", concept: "stake", layout: "seam", seamTop: 700, words: o.words[0] ?? "", picture: fallbackFor(a), ring: true },
    { id: "TH-B", concept: "mechanism", layout: "seam", seamTop: 660, words: o.words[1] ?? "", picture: fallbackFor(b ?? a), ring: true },
    { id: "TH-C", concept: "story", layout: "seam", seamTop: 720, words: o.words[2] ?? "", picture: fallbackFor(after ?? before ?? a), before: null, ring: true },
  ];
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/**
 * The Seam's mono read-out: one sourced fact the film says (its date, its toll), never needed to understand the
 * picture and never a repeat of the words ("114 DEAD" on the plate -> "17 JUL 1981 · KANSAS CITY"). Pure.
 * @param {{ narration: string, topic: string, words: string }} o
 * @returns {{ text: string, source: string } | null}
 */
export function seamReadout(o) {
  const text = String(o.narration ?? "").replace(/(\d) ([,.]\d)/g, "$1$2");
  const year = /\b(1[89]\d\d|20\d\d)\b/.exec(String(o.topic ?? ""))?.[1];
  // "April 20th, 2010" or "April 20, 2010": the first date of the event's year the film says (its opening states it).
  const re = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(1[89]\d\d|20\d\d)\b/g;
  let date = "";
  for (const m of text.matchAll(re)) { if (!year || m[3] === year) { date = `${Number(m[2])} ${MONTHS[["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].indexOf(m[1])]} ${m[3]}`; break; } }
  const toll = /\b(\d{1,3}(?:,\d{3})*)\s+(?:people|men|women|workers|lives)?\s*(?:were\s+)?(?:died|dead|killed|lost)\b/i.exec(text)?.[1];
  const place = String(o.topic ?? "").split(",").slice(1).map((x) => x.trim()).find((x) => x && !/^\d+$/.test(x)) ?? "";
  const words = String(o.words ?? "").toUpperCase();
  /** @type {string[]} */
  const parts = [];
  if (toll && !words.includes(toll)) parts.push(`${toll} LOST`);
  if (date) parts.push(date);
  if (parts.length < 2 && place && `${parts.join(" · ")} · ${place}`.length <= 28) parts.push(place.toUpperCase());
  const out = parts.join(" · ").slice(0, 28).trim();
  return out && /\d/.test(out) ? { text: out, source: "said in the film's narration" } : null;
}
