// Stored 3D moment-of-failure shots (render/cinema/failures/<name>.json, rendered once by failure-3d.yml into
// banks/cinema-failure-<name>/). A script's visuals file names one for a sentence: {"failure": {"sequence", "shot"}} on a
// drawing entry. The clip is a schematic DRAWING, never footage; the entry's flat drawing stands in when it cannot be fetched.
// A new sequence = its spec and <kind>_failure.py in render/cinema (select_renderer), one row here, `gh workflow run failure-3d.yml -f sequence=<name>`.
import { DEFAULT_BANK_BASE_URL, bankFileUrl, bankManifestUrl } from "../engine/src/topic-banks.mjs";
import { CUTAWAYS, cutawayClock } from "./cutaway-clips.mjs";

/**
 * A ship takes a bridge's pier away. Each spec draws ONE bridge's own shape (NTSB figures), so the story must name that
 * bridge: no other bridge is shown as it. @param {string} bridge @param {RegExp} named
 */
function shipStrike(bridge, named) {
  return Object.freeze({
    kind: "ship striking bridge pier",
    cause: `a ship struck a pier of ${bridge}`,
    tells: new RegExp(`^(?=[\\s\\S]*${named.source})(?=[\\s\\S]*\\b(?:struck|hit|rammed)\\b[\\s\\S]{0,60}\\b(?:pier|column|support)\\b)`, "i"),
    seconds: 5.5,
    shots: Object.freeze({
      whole: /\b(?:bridge|Skyway|spans?|piers?)\b/i,
      "off-channel": /\b(?:out of|left|off) (?:the |its )?(?:shipping |navigation\w* )?channel\b/i,
      contact: /\b(?:struck|hit|rammed)\b.*\b(?:pier|column|support)\b|\b(?:pier|column|support)\b.*\b(?:struck|hit|rammed)\b/i,
      "pier-failure": /\b(?:pier|column|support)\b.*\b(?:broke|failed|gave way|crushed|collapsed)\b/i,
      "deck-drop": /\b(?:arm|spans?|roadway|deck|truss)\b.*\b(?:fell|collapsed|dropped|tore)\b|\b(?:fell|collapsed)\b.*\b(?:arm|spans?|roadway|deck|truss)\b/i,
      gap: /\b(?:gap|missing section|still standing|stayed standing)\b/i,
    }),
  });
}

/**
 * A kind-based sequence: the close shots show a mechanism any story with that cause may use; the `own` shots show one
 * structure's own shape, so the story must name it. `auto`: the shots a line may take without a visuals file, each on a
 * line that speaks of its `subject`; the flat drawing that stands in when the clip cannot be fetched is `flat`.
 */
const MEMBER = Object.freeze({
  "bridge-gusset": Object.freeze({
    kind: "steel deck truss",
    cause: "a gusset plate too thin for its load",
    tells: /^(?=[\s\S]*\bgusset)(?=[\s\S]*\b(?:too thin|half an inch|half as thick|undersized|inadequate)\b)/i,
    seconds: 5.5,
    own: { shots: ["whole", "fall"], named: /\bI-35W\b|\binterstate (?:thirty[- ]five|35) ?w\b/i },
    shots: Object.freeze({
      whole: /\b(?:bridge|truss)\b/i,
      joint: /\b(?:gussets?|joints?|knot)\b/i,
      load: /\b(?:forces?|push\w*|pull\w*|squeez\w*|load\w*|carr\w+)\b/i,
      bow: /\b(?:bow|bowed|bowing|bend\w*|bent|buckl\w+)\b/i,
      break: /\b(?:plates?|joint|gussets?|knot)\b.*\b(?:tore|torn|broke|fail\w*|gave way|ripped|buckled)\b|\b(?:tore|broke|failed|gave way|buckled)\b.*\b(?:plates?|joint|gussets?)\b/i,
      fall: /\b(?:spans?|bridge|truss)\b.*\b(?:fell|collapsed|came down|dropped)\b|\b(?:fell|collapsed|came down)\b.*\b(?:spans?|bridge|river)\b/i,
    }),
    auto: Object.freeze(["break", "bow", "load", "joint"]),
    subject: /\b(?:gussets?|plates?|joint)\b/i,
    flat: { scene: "gJoint", a: "join", g: { thing: "" } },
  }),
  "bridge-eyebar": Object.freeze({
    kind: "eyebar chain bridge",
    cause: "a cracked eyebar",
    tells: /^(?=[\s\S]*\beye[- ]?bars?\b)(?=[\s\S]*\b(?:crack\w*|fractur\w+)\b)/i,
    seconds: 5.5,
    own: { shots: ["whole", "fall"], named: /\bSilver Bridge\b|\bPoint Pleasant\b/i },
    shots: Object.freeze({
      whole: /\b(?:bridge|chains?)\b/i,
      joint: /\b(?:eye[- ]?bars?|pins?|joints?|links?)\b/i,
      load: /\b(?:chains?|eye[- ]?bars?|ring)\b.*\b(?:carr\w+|held|hold\w*|pull\w*|tension|stress|load|weight)\b|\b(?:carr\w+|hold\w*|pull\w*|tension|stress|load|weight)\b.*\b(?:chains?|eye[- ]?bars?|ring)\b/i,
      crack: /\b(?:crack|cracks|cracked|flaw)\b/i,
      break: /\b(?:broke|broken|snapped|split|fractured|slipped|came apart|cut)\b/i,
      fall: /\b(?:bridge|spans?|towers?)\b.*\b(?:fell|fallen|collapsed|came down|topple\w*)\b|\b(?:fell|fallen|collapsed)\b.*\b(?:bridge|river)\b|\b(?:It|tower) fell\b/,
    }),
    auto: Object.freeze(["break", "crack", "load", "joint"]),
    subject: /\b(?:eye[- ]?bars?|pin|chain|eye)\b/i,
    flat: { scene: "gCrack", a: "crack", g: { material: "steel" } },
  }),
  "slab-column": Object.freeze({
    kind: "flat slab on columns",
    cause: "punching shear at a column",
    tells: /^(?=[\s\S]*\bpunch\w*)(?=[\s\S]*\b(?:slab|flat plate|deck)\b)/i,
    seconds: 5.5,
    own: { shots: ["whole", "water", "hanging", "down"], named: /\bSurfside\b|\bChamplain Towers\b/i },
    shots: Object.freeze({
      whole: /\b(?:building|tower|condominium|balconies)\b|\b(?:twelve|12) stories\b/i,
      below: /\b(?:columns?|garage|slab)\b/i,
      water: /\b(?:water|rain|salt|leak\w*|weight|heavy|heavier|load|planters?|rust\w*)\b/i,
      punching: /\bpunch\w*\b|\bslab\b.*\b(?:drop\w*|fell|broke|gave way)\b/i,
      hanging: /\b(?:hang\w*|hung|sag\w*|pull\w*)\b/i,
      down: /\b(?:tower|building|section)\b.*\b(?:came down|fell|collapsed|began to fall)\b|\b(?:came down|collapsed)\b.*\b(?:tower|building)\b|\bprogressive collapse\b/i,
    }),
    auto: Object.freeze(["punching", "below"]),
    subject: /\b(?:slab|columns?)\b/i,
    flat: { scene: "gColumns", a: "punch", g: {} },
  }),
});

/**
 * Per sequence: the kind of structure, the CAUSE, the words by which a story tells of that cause (line or facts), and per
 * shot the words the line itself must say (its moment). `seconds` is each stored clip's length.
 */
export const FAILURES = Object.freeze({
  "earth-dam": Object.freeze({
    kind: "earth dam",
    cause: "internal erosion",
    tells: /\binternal erosion\b|\bpiping\b/i,
    seconds: 5.5,
    shots: Object.freeze({
      whole: /\b(?:dam|embankment|reservoir)\b/i,
      cutaway: /\b(?:seep\w*|leak\w*|core|inside|through the|under|internal erosion|piping|path)\b/i,
      erosion: /\b(?:erod\w+|erosion|piping|carr\w+|wash\w+|soil|grains?|sand|muddy|material)\b/i,
      cavity: /\b(?:hole|tunnel|cavity|void|gap|sinkhole|erosion)\b/i,
      break: /\b(?:collaps\w+|breach\w*|gave way|broke|burst|failed|failure|crest\b[^.!?]{0,30}\b(?:fell|dropped|sank|sagged))\b/i,
      outflow: /\b(?:reservoir|water|flood)\b.*\b(?:rush\w*|pour\w*|burst|discharg\w+|through|down the valley|broke)\b/i,
    }),
  }),
  "ship-skyway": shipStrike("the Sunshine Skyway", /\bSunshine Skyway\b/i),
  "ship-key-bridge": shipStrike("the Francis Scott Key Bridge", /\bKey Bridge\b/i),
  "hanging-walkway": Object.freeze({
    kind: "hanging walkway",
    cause: "the nut pulled through the box beam under a doubled load",
    // Both halves of the cause: a nut that pulled through, and a load that was doubled.
    tells: /^(?=[\s\S]*\bpull\w* through\b)(?=[\s\S]*\bdoubl\w+)/i,
    seconds: 5.5,
    shots: Object.freeze({
      whole: /\bwalkways?\b.*\b(?:hang\w*|hung|float\w*|across|atrium)\b|\b(?:hang\w*|hung)\b.*\bwalkways?\b/i,
      connection: /\b(?:box|channels?|welded|weld|seam|hole|nut|washer)\b/i,
      loadpath: /\b(?:same rod|second rod|two rods|hung from the (?:same )?rod|doubled the load|twice the load|goes up through)\b/i,
      deform: /\b(?:beam|seam|weld)\b.*\b(?:bent|bend\w*|split|opened|deform\w*)\b|\b(?:bent|split)\b.*\b(?:beam|seam|weld)\b/i,
      pullthrough: /\b(?:pull\w*|slip\w*) through\b/i,
    }),
  }),
  ...MEMBER,
  ...CUTAWAYS,
});

const NAME = "failure-";
export const failureBank = (/** @type {string} */ sequence) => `cinema-${NAME}${sequence}`;
/**
 * The stored clip's address, from the bank's own record (a clip filmed again has a new name). Throws when there is none.
 * @param {string} sequence @param {string} shot @param {{ fetch?: typeof fetch, base?: string }} [o]
 */
export async function failureUrl(sequence, shot, o = {}) {
  const base = o.base ?? DEFAULT_BANK_BASE_URL, bank = failureBank(sequence);
  const r = await (o.fetch ?? fetch)(bankManifestUrl(bank, base), { signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`no stored shots yet (HTTP ${r.status})`);
  const clip = (await r.json())?.clips?.[shot];
  if (!clip?.ok || !clip.file) throw new Error("that shot is not stored");
  return bankFileUrl(bank, clip.file, base);
}

/**
 * Why a named sequence and shot may not stand on a sentence; "" when it may.
 * @param {{ sequence?: string, shot?: string }} f @param {string} text the sentence @param {string} facts
 * @param {string} [story] the whole narration: a cutaway is about the kind of structure the STORY tells of
 */
export function whyNoFailure(f, text, facts, story = "") {
  const row = /** @type {any} */ (FAILURES)[String(f?.sequence)];
  if (!row) return `no stored sequence "${f?.sequence}"`;
  const says = row.shots[String(f.shot)];
  if (!says) return `"${f.sequence}" has no shot "${f.shot}"`;
  if (!row.tells.test(`${row.cutaway ? story : ""}\n${text}\n${facts}`)) return `neither the line nor the facts tell of ${row.cause}`;
  if (!says.test(text)) return `the line does not tell the "${f.shot}" moment`;
  if (row.own?.shots.includes(String(f.shot)) && !row.own.named.test(`${text}\n${facts}`)) return `the "${f.shot}" shot draws one structure's own shape and the story does not name it`;
  return "";
}

/**
 * The stored shot a line takes by itself: only a kind-based sequence, only when the story's own words or facts tell its
 * cause, the line speaks of its subject and tells the moment, and it is neither a question nor a comparison.
 * @param {string} text the sentence @param {string} story the story's facts and words
 * @returns {{ sequence: string, shot: string, scene: string, a: string, at: number, g: Record<string, string> } | null}
 */
export function failureByItself(text, story) {
  if (/\?["”']?$/.test(text) || /\b(?:like an?|think of|imagine|not|never|no)\b/i.test(text)) return null;
  for (const [sequence, row] of Object.entries(MEMBER)) {
    const subject = row.subject.exec(text);
    if (!subject || !row.tells.test(`${text}\n${story}`)) continue;
    for (const shot of row.auto) {
      if (!(/** @type {any} */ (row.shots)[shot]).test(text)) continue;
      /** @type {Record<string, string>} */ const g = { ...row.flat.g };
      if ("thing" in g || sequence !== "bridge-gusset") g.thing = subject[0];
      if (sequence === "slab-column") delete g.thing;
      return { sequence, shot, scene: row.flat.scene, a: row.flat.a, at: subject.index, g };
    }
  }
  return null;
}

/** What the film writes in the corner over a stored shot. */
export const FAILURE_LABEL = "SCHEMATIC · TIME COMPRESSED";

/**
 * One card's part of a stored shot (a cutaway's change is lined up with the spoken word, cutawayClock): the whole clip is fitted to the sentence's drawing (never faster than 1.25x, never
 * slower than 2.5x, then its last picture holds: a held picture counts against the film as a freeze), and this card starts where its offset stands in it.
 * @param {{ frames: number, fps: number, width: number, height: number }} s @param {{ span?: number, offset?: number, failure?: { sequence?: string }, cues?: { at?: number }[] }} data
 * @param {number} clipSeconds
 */
export function failureFilter(s, data, clipSeconds) {
  const need = s.frames / s.fps, span = Number(data.span) || need;
  const ratio = Math.min(2.5, Math.max(0.8, span / clipSeconds));
  const cut = /** @type {any} */ (CUTAWAYS)[String(data.failure?.sequence)], cue = Number(data.cues?.[0]?.at);
  const clock = cut && Number.isFinite(cue) ? cutawayClock(cue, span, clipSeconds) : `(PTS-STARTPTS)*${ratio.toFixed(5)}`;
  return `setpts=${clock},fps=${s.fps},tpad=stop_mode=clone:stop_duration=${Math.ceil(span)},trim=start=${Math.max(0, Number(data.offset) || 0).toFixed(3)},setpts=PTS-STARTPTS,scale=${s.width}:${s.height}:flags=lanczos,setsar=1`;
}
