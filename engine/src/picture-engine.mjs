/**
 * The picture engine (round 3, BIG-6 part 2): one line of the voice → its true picture, never generic filler.
 *
 * The top films' rule: a line about the event shows the event — its real archive photograph or footage, a map
 * of its place, a diagram of its mechanism, a document of it, or a designed number/quote card. Generic stock
 * is allowed only for a line that is truly generic, and only up to the share the best films really use
 * (measured in `engine/src/craft-ledger.mjs`, BIG-6 part 1).
 *
 * This module is the decision layer, pure code (no disk, no network, no brain):
 *
 *   stepOfPicture(pick)     which rung of the order gave a picture (script beat → bank → open archive → graphic → stock)
 *   refusalSummary(trace)   why the candidates that never became a picture were refused, by reason
 *   graphicForLine(line)    the designed graphic (step 4) for a beat whose pictures were all refused
 *   namesLine(title, said)  does the picture name what the line says? (the match measure)
 *   pictureAudit({plan})     the film's own matched share, stock share and archive share, shot by shot
 *   matchGate({...})        the release rule (BIG-6 part 3, floor now the one 90 % picture floor): 90 % matched, stock within the measured share
 *
 * `plan` is the voice pictures plan (`pictures-plan.json`, `plan[]`): { sc, narration, assets: [{ title, source,
 * page, url }] }. The audit never looks at a shot's planned description, only at the picture that was chosen.
 */
import { DANGLING } from "./card-text.mjs";

/** The order of sources per beat (BIG-6 part 2). A picture records the step that gave it. */
export const PICTURE_STEPS = Object.freeze([
  { id: "script-beat", label: "the shot script's own beat query" },
  { id: "topic-bank", label: "the film's own topic bank" },
  { id: "open-archive", label: "an open archive (LoC, NARA, Commons, NYPL, Smithsonian, Europeana, DigitalNZ)" },
  { id: "designed-graphic", label: "a designed graphic of the line's own facts" },
  { id: "stock", label: "generic stock (only for a truly generic line, within the measured share)" },
]);

/** Sources that are the film's own harvested bank. */
export const PICTURE_BANK_SOURCES = Object.freeze(["topic-bank", "bank", "own", "own-picture"]);

/** Sources that are open archives (real history). */
export const PICTURE_ARCHIVE_SOURCES = Object.freeze(["wikimedia", "nasa", "loc", "smithsonian", "met", "artic", "openverse", "open-archives", "internet-archive", "flickr", "europeana", "digitalnz", "nypl"]);

/** Sources that are stock libraries. */
export const PICTURE_STOCK_SOURCES = Object.freeze(["pexels", "pixabay", "mixkit", "coverr", "videvo", "stock"]);

/** BIG-13 Part 3: the exact-picture gate. A film must show its words on at least 90 % of its shots. A new gate, not a lowered one. */
export const EXACT_PICTURE_FLOOR = 0.90;
/** The BIG-6 release rule used 85 %; since BIG-13 the one picture-match floor is EXACT_PICTURE_FLOOR (90 %), so the picture agent
 * (render/film-agents.mjs) and the release gate (render/release-gate.mjs) never judge one film by two numbers. Never lowered. */
export const MATCH_FLOOR = EXACT_PICTURE_FLOOR;
export const EXACT_MATCH_FLOOR = EXACT_PICTURE_FLOOR;
export const BIG13_FLOOR = EXACT_PICTURE_FLOOR;
export const STOCK_ALLOWANCE = 0.1;
/** Share of a film's shots that must be named by their own line, and the stock share's fallback when the
 * best films were not measured yet: the task's own numbers, used only until Part 1 measures the real ones. */
export const HOUSE_STOCK_SHARE = 0.25;

/**
 * Which step of the order gave a picture.
 * @param {{ source?: string, page?: string | null, url?: string | null, title?: string } | null | undefined} pick
 * @returns {string} one of PICTURE_STEPS' ids
 */
export function stepOfPicture(pick) {
  const source = String(pick?.source ?? "").toLowerCase();
  if (!source) return "designed-graphic";
  if (PICTURE_BANK_SOURCES.some((s) => source === s || source.startsWith(`${s}-`))) return "topic-bank";
  if (PICTURE_STOCK_SOURCES.some((s) => source === s || source.startsWith(`${s}-`))) return "stock";
  if (PICTURE_ARCHIVE_SOURCES.some((s) => source === s || source.startsWith(`${s}-`))) return "open-archive";
  return "script-beat";
}

/** A picture class for the audit (the same classes as the measured recipe). */
export function classOfPicture(/** @type {any} */ pick) {
  const step = stepOfPicture(pick);
  if (step === "topic-bank" || step === "open-archive") return "event-archive";
  if (step === "designed-graphic") return "diagram";
  if (step === "stock") return "stock";
  return "event-archive";
}

/** Words that name nothing in particular: a picture titled only with these is filler, whatever its source. */
export const FILLER_WORDS = new Set((
  "stock stockvideo footage clip clips video videos free download two one three man men woman women people person persons worker workers " +
  "crane cranes garage garages table tables tree trees building buildings city town street road house houses wall walls sky clouds " +
  "water river sea ocean field grass rock rocks sand smoke fire light dark night day old new big small large high low long short " +
  "walk walking standing sitting looking view aerial drone close up shot scene image photo photograph picture pictures background " +
  "texture abstract nature outdoor outdoors industrial industry machine machines metal steel construction site area place"
).split(" "));

const STOP = new Set("the a an and or but of to in on at by for from with that this these those it its is are was were be been we us our you your he she they them their his her not no can will shall have has had who which what when where how all any so as than then there here do did does about above across against along among around into onto over under upon through throughout toward towards up down out off near past since until via within without if because while whether yet nor just too also very more most only still even once".split(" "));

/**
 * The words of a text that could name a subject: four letters or more, not a stop word. Plural and simple
 * verb endings are folded, so "walkways" and "walkway" are the same word.
 * @param {string} text
 * @returns {string[]}
 */
export function nameWords(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[’']s\b/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => (w.length >= 4 || /^\d{4}$/.test(w)) && !STOP.has(w))
    .map((w) => w.replace(/(?:ing|ed|es|s)$/, ""))
    .filter((w) => w.length >= 3);
}

/**
 * The distinctive words of a text: the ones a picture has to name to be the right picture.
 * @param {string} text
 * @returns {Set<string>}
 */
export function distinctiveWords(text) {
  return new Set(nameWords(text).filter((w) => !FILLER_WORDS.has(w) && !FILLER_WORDS.has(`${w}s`)));
}

/**
 * Does a picture name what the line says? True when a distinctive word of the line is in the picture's own
 * title (or its eyes' description, passed as `seen`). A title of filler words only never matches.
 * `null` when the line names nothing distinctive (there is nothing to match, so it is not counted either way).
 * @param {{ title?: string | null, seen?: string | null }} picture
 * @param {string} said the line spoken over the picture
 * @returns {boolean | null}
 */
export function namesLine(picture, said) {
  const wanted = distinctiveWords(said);
  if (!wanted.size) return null;
  const shown = new Set([...nameWords(String(picture?.title ?? "")), ...nameWords(String(picture?.seen ?? ""))]);
  if (!shown.size) return false;
  for (const w of wanted) if (shown.has(w)) return true;
  return false;
}

/** A clause cut to at most 9 words, without a dangling end (the dangling list is card-text.mjs, the film's one card-text module). @param {string} clause */
export function cardCut(clause) {
  const cut = String(clause ?? "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean).slice(0, 9);
  while (cut.length > 3 && DANGLING.test(cut[cut.length - 1].replace(/[^A-Za-z]/g, ""))) cut.pop();
  return cut.join(" ");
}

/**
 * The designed graphic of step 4 for a line whose pictures were all refused: a map when the line names a
 * place, a timeline when it names years, a number card when it says a figure, a document card when it quotes
 * or cites, else a quote card of the line's own shortest sentence. Never a repeated clip.
 * @param {string} said
 * @param {{ topic?: string }} [o]
 * @returns {{ kind: "map" | "timeline" | "number" | "document" | "quote", text: string }}
 */
export function graphicForLine(said, o = {}) {
  const line = String(said ?? "").replace(/\s+/g, " ").trim();
  const years = [...line.matchAll(/\b(1[5-9]\d\d|20[0-4]\d)\b/g)].map((m) => m[1]);
  if (years.length >= 2) return { kind: "timeline", text: years.slice(0, 5).join(" · ") };
  const figure = /\b\d[\d,.]*\s*(?:(?:square|cubic)\s+)?(?:people|persons|tonnes?|tons?|feet|ft|metres?|meters?|miles?|km|percent|%|seconds?|minutes?|hours?|years?|storeys?|stories|floors?)\b/i.exec(line);
  if (figure) return { kind: "number", text: figure[0] };
  const quote = /["“”']([^"“”']{12,90})["“”']/.exec(line);
  if (quote) return { kind: "quote", text: quote[1] };
  if (/\b(report|commission|board of engineers|NTSB|NIST|investigation|hearing|court|testimony|stated|wrote)\b/i.test(line)) return { kind: "document", text: line.split(/[,.;]/)[0].slice(0, 80) };
  if (/\b(city|county|state|river|valley|street|avenue|road|bridge|dam|plant|site|harbou?r|port|coast|mountain|lake|island)\b/i.test(line)) return { kind: "map", text: o.topic || line.split(/[,.;]/)[0].slice(0, 60) };
  // The shortest whole clause: a line the viewer can read in two seconds.
  // Agent exam (card-text cutter, Hyatt run 48670780051: 26 of 48 cards bad): a comma inside a number is not a clause break ("2,700"
  // became "700"), the clause is the one with the most to say (not the shortest: "Then came the change"), and a cut never ends on a
  // word that needs the next one ("...through the fourth").
  const clauses = line.split(/[;:]|\.(?!\d)|,(?!\d{3}\b)/).map((c) => c.trim()).filter((c) => c.split(" ").length >= 3);
  const weight = (/** @type {string} */ c) => distinctiveWords(c).size;
  const clause = [...clauses].sort((a, b) => weight(b) - weight(a) || a.length - b.length)[0] ?? line;
  return { kind: "quote", text: cardCut(clause) };
}

/** Why a candidate never became a picture, in a reader's words.
 * @type {Readonly<Record<string, string>>}
 */
export const REFUSAL_REASONS = Object.freeze({
  "too-short": "a moving clip too short to show",
  unreachable: "the file could not be fetched",
  refused: "the item was refused (rights, logo or the shot's own words)",
  none: "nothing came back for the query",
  unavailable: "the source could not be reached",
  reused: "no picture found, a strong one of the chapter was held",
  "not-fit": "the brain that looked at it said it does not fit",
});

/**
 * Why the candidates were refused, tallied by reason (BIG-6 part 2: "log why each was refused, by reason").
 * Reads the search trace `chapterMedia` already writes for every shot.
 * @param {{ trace?: { outcome?: string, returned?: number, allowed?: number, provider?: string }[] }[]} rows
 */
export function refusalSummary(rows) {
  /** @type {Record<string, number>} */
  const byReason = {};
  /** @type {Record<string, number>} */
  const byProvider = {};
  let returned = 0, allowed = 0;
  for (const row of rows ?? []) {
    for (const t of row?.trace ?? []) {
      const outcome = String(t?.outcome ?? "none");
      const lost = Math.max(0, Number(t?.returned ?? 0) - Number(t?.allowed ?? 0));
      returned += Number(t?.returned ?? 0);
      allowed += Number(t?.allowed ?? 0);
      if (!lost) continue;
      byReason[outcome] = (byReason[outcome] ?? 0) + lost;
      const provider = String(t?.provider ?? "unknown");
      byProvider[provider] = (byProvider[provider] ?? 0) + lost;
    }
  }
  const total = Object.values(byReason).reduce((n, v) => n + v, 0);
  const reasons = Object.entries(byReason).sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ id, count, why: REFUSAL_REASONS[id] ?? String(id) }));
  return { returned, allowed, refused: total, reasons, byProvider };
}

/**
 * The audited picture plan: for every scene with a line, does its picture name what the line says?
 * A scene whose pictures were all refused is a miss and asks for its designed graphic (step 4), so a film
 * never answers a refused beat with a repeated clip.
 * @param {{ plan: { sc: string, narration?: string, assets?: { title?: string, source?: string, page?: string | null, url?: string | null, review?: string, seen?: string }[] }[], targets?: any, topic?: string }} o
 */
export function pictureAudit(o) {
  const plan = Array.isArray(o.plan) ? o.plan : [];
  /** @type {{ sc: string, why: string, said: string, picture: string }[]} */
  const misses = [];
  /** @type {{ sc: string, kind: string, text: string }[]} */
  const graphics = [];
  let checked = 0, matched = 0, pictures = 0;
  /** @type {Record<string, number>} */
  const steps = Object.fromEntries(PICTURE_STEPS.map((s) => [s.id, 0]));
  /** @type {Record<string, number>} */
  const classes = {};
  for (const scene of plan) {
    const said = String(scene?.narration ?? "");
    const assets = Array.isArray(scene?.assets) ? scene.assets.filter((a) => a && (a.url || a.title)) : [];
    if (!assets.length) {
      // No picture at all for a line: the designed graphic stands in (step 4), and it is a miss until it does.
      const g = graphicForLine(said, { topic: o.topic });
      graphics.push({ sc: String(scene?.sc ?? ""), ...g });
      if (said.trim()) { checked += 1; misses.push({ sc: String(scene?.sc ?? ""), why: "no picture at all: the designed graphic stands in", said: said.slice(0, 80), picture: `graphic: ${g.kind}` }); }
      steps["designed-graphic"] += 1;
      classes.diagram = (classes.diagram ?? 0) + 1;
      continue;
    }
    // A scene's picture is the first asset that names the line; the rest are spares.
    const verdicts = assets.map((a) => namesLine(a, said));
    const known = verdicts.filter((v) => v !== null);
    if (!known.length) continue;
    checked += 1;
    pictures += assets.length;
    for (const a of assets) {
      const step = stepOfPicture(a);
      steps[step] += 1;
      const c = classOfPicture(a);
      classes[c] = (classes[c] ?? 0) + 1;
    }
    if (verdicts.some((v) => v === true)) matched += 1;
    else {
      const g = graphicForLine(said, { topic: o.topic });
      graphics.push({ sc: String(scene?.sc ?? ""), ...g });
      misses.push({ sc: String(scene?.sc ?? ""), why: "the picture does not name the line's subject", said: said.slice(0, 80), picture: assets.map((a) => String(a.title ?? a.source ?? "untitled")).join(" / ").slice(0, 90) });
    }
  }
  const share = checked ? Math.round((matched / checked) * 100) / 100 : null;
  const stockShare = pictures ? Math.round(((classes.stock ?? 0) / pictures) * 100) / 100 : null;
  const archiveShare = pictures ? Math.round((((classes["event-archive"] ?? 0) + (classes.document ?? 0)) / pictures) * 100) / 100 : null;
  return {
    checked,
    matched,
    share,
    pictures,
    steps,
    classes,
    stockShare,
    archiveShare,
    graphics,
    misses,
    floor: MATCH_FLOOR,
    stockCeiling: stockCeiling(o.targets),
  };
}

/**
 * The most stock a film may use: the best films' measured stock share plus ten points, and never below the
 * house's own fallback when no film has been measured yet.
 * @param {any} targets the craft ledger's targets (CRAFT_TARGETS)
 */
export function stockCeiling(targets) {
  const measured = Number(targets?.stockShare);
  const base = Number.isFinite(measured) && targets?.visualFilms > 0 ? measured : HOUSE_STOCK_SHARE;
  return Math.round(Math.min(1, base + STOCK_ALLOWANCE) * 100) / 100;
}

/**
 * The release rule of BIG-6 part 3: the picture matches at least 90 % of its lines (MATCH_FLOOR = EXACT_PICTURE_FLOOR), and stock stays within the
 * measured share + 10 points. Never loosened here.
 * @param {{ share: number | null, stockShare: number | null, checked?: number, targets?: any }} audit
 * @returns {{ pass: boolean, findings: { code: string, severity: "block", reason: string }[] }}
 */
export function matchGate(audit) {
  /** @type {{ code: string, severity: "block", reason: string }[]} */
  const findings = [];
  const share = audit?.share ?? null;
  if (share !== null && share < MATCH_FLOOR) findings.push({ code: "critic.pictureMismatch", severity: "block", reason: `only ${Math.round(share * 100)} % of the lines show a picture that names them (floor ${Math.round(MATCH_FLOOR * 100)} %): ${audit.checked ?? 0} shots checked` });
  const ceiling = stockCeiling(audit?.targets);
  const stock = audit?.stockShare ?? null;
  if (stock !== null && stock > ceiling) findings.push({ code: "critic.stockShare", severity: "block", reason: `generic stock is ${Math.round(stock * 100)} % of the pictures (the best films' share + ${Math.round(STOCK_ALLOWANCE * 100)} points = ${Math.round(ceiling * 100)} %)` });
  return { pass: findings.length === 0, findings };
}

/**
 * BIG-13 Part 3: the exact-picture gate. Fails a film whose match score is below 90 %.
 * @param {{ share: number | null, held?: number | null, checked?: number }} audit
 * @returns {{ pass: boolean, findings: { code: string, severity: "block", reason: string }[] }}
 */
export function exactPictureGate(audit) {
  /** @type {{ code: string, severity: "block", reason: string }[]} */
  const findings = [];
  const share = audit?.share ?? null;
  if (share !== null && share < EXACT_PICTURE_FLOOR) findings.push({ code: "critic.exactPicture", severity: "block", reason: `only ${Math.round(share * 100)} % of the shots show their words (floor ${Math.round(EXACT_PICTURE_FLOOR * 100)} %): ${audit.checked ?? 0} shots checked` });
  return { pass: findings.length === 0, findings };
}
export const exactMatchGate = exactPictureGate;
export const big13Gate = exactPictureGate;
