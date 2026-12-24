/**
 * Adaptive motion: how each picture moves, decided scene by scene, not by turns.
 *
 * Before this module a still photo moved by rota (push, pull, pan, push ...) at a fixed 9 %
 * whatever the shot's length, linearly, and the MOTION field was read only for "push" and slow
 * motion. Now one decision per still, in this order:
 *   1. what the script locks (MOTION: "static", "pan left", "tilt up", "pull out" ...): kept;
 *   2. the Edit Director's focus (the renderer pushes toward it): kept, nothing decided here;
 *   3. the film's motion level (reduced, calm, balanced, dynamic) and its genre's motion language;
 *   4. the scene's purpose read from the script (hook, opening a chapter, tension, reveal,
 *      reflection, a document to read, a wide place to establish, a face);
 *   5. the shot itself (a 1-second shot barely moves; the move's speed is capped per second);
 *   6. a budget: never the same move three times running, pans alternate, flashes are rationed.
 * Moving footage gets no added movement unless the script asks: it already moves.
 * Every decision carries its reason. Pure module (browser + Node).
 */

/**
 * @typedef {"reduced" | "calm" | "balanced" | "dynamic"} MotionLevel
 * @typedef {"hold" | "push" | "pull" | "pan" | "tilt" | "drift"} MoveKind
 * @typedef {"inOut" | "out" | "linear"} Ease
 * @typedef {{ kind: MoveKind, amount: number, dir: 1 | -1, ease: Ease, why: string, locked?: boolean }} Move
 *   amount: zoom gained (push, pull, drift) or zoom used to travel (pan, tilt), as a share; dir: pan right / tilt down = 1
 * @typedef {"hook" | "open" | "tension" | "reveal" | "reflect" | "read" | "establish" | "detail" | "question" | "plain"} Intent
 * @typedef {{ id: string, name: string, level: MotionLevel, rotation: MoveKind[], intents: Partial<Record<Intent, MoveKind>>, flashGap: number, allow: { flash: boolean, glitch: boolean, shake: boolean } }} MotionProfile
 */

/** Motion levels: how far a still moves at most, and how fast (share of zoom per second). */
export const MOTION_LEVELS = Object.freeze({
  reduced: { amount: 0.02, perSecond: 0.004, min: 0 },
  calm: { amount: 0.06, perSecond: 0.008, min: 0.02 },
  balanced: { amount: 0.09, perSecond: 0.013, min: 0.025 },
  dynamic: { amount: 0.13, perSecond: 0.022, min: 0.03 },
});

/**
 * Motion languages by genre. The rotation is used only when nothing in the scene asks for more;
 * intents override it. A History film can still hold on a document; a Nature film never shakes.
 * @type {Readonly<Record<string, MotionProfile>>}
 */
export const MOTION_PROFILES = Object.freeze({
  documentary: { id: "documentary", name: "General documentary", level: "balanced", rotation: ["push", "pan", "pull", "drift"], intents: { establish: "pan", detail: "push", reflect: "pull", read: "drift", tension: "push" }, flashGap: 10, allow: { flash: true, glitch: true, shake: true } },
  motivation: { id: "motivation", name: "Motivation and personal growth", level: "dynamic", rotation: ["push", "drift", "push", "pull"], intents: { hook: "push", reveal: "push", reflect: "pull", tension: "push" }, flashGap: 20, allow: { flash: true, glitch: false, shake: true } },
  biography: { id: "biography", name: "Biography and success stories", level: "balanced", rotation: ["push", "pan", "pull", "drift"], intents: { open: "pull", detail: "push", reflect: "pull", read: "drift" }, flashGap: 40, allow: { flash: true, glitch: false, shake: false } },
  education: { id: "education", name: "Education and explainers", level: "calm", rotation: ["drift", "push", "pan", "hold"], intents: { read: "hold", question: "push", establish: "pan" }, flashGap: 60, allow: { flash: false, glitch: false, shake: false } },
  history: { id: "history", name: "History and civilisation", level: "balanced", rotation: ["push", "pan", "pull", "drift"], intents: { read: "drift", establish: "pan", detail: "push", reflect: "pull", open: "pull" }, flashGap: 45, allow: { flash: true, glitch: false, shake: false } },
  war: { id: "war", name: "War and battles", level: "dynamic", rotation: ["push", "pan", "push", "pull"], intents: { tension: "push", establish: "pan", read: "drift", reflect: "pull" }, flashGap: 15, allow: { flash: true, glitch: false, shake: true } },
  nature: { id: "nature", name: "Nature and wildlife", level: "calm", rotation: ["pan", "drift", "pull", "push"], intents: { establish: "pan", detail: "push", reflect: "pull" }, flashGap: 0, allow: { flash: false, glitch: false, shake: false } },
  science: { id: "science", name: "Science and space", level: "balanced", rotation: ["push", "drift", "pull", "pan"], intents: { question: "push", establish: "pull", read: "hold", reveal: "push" }, flashGap: 60, allow: { flash: false, glitch: false, shake: false } },
  technology: { id: "technology", name: "Technology and innovation", level: "balanced", rotation: ["push", "pan", "drift", "hold"], intents: { read: "hold", detail: "push" }, flashGap: 40, allow: { flash: true, glitch: true, shake: false } },
  business: { id: "business", name: "Business, finance and economics", level: "balanced", rotation: ["push", "pan", "hold", "pull"], intents: { read: "hold", reveal: "push", tension: "push" }, flashGap: 40, allow: { flash: true, glitch: false, shake: false } },
  investigative: { id: "investigative", name: "Investigation, mystery and crime", level: "balanced", rotation: ["push", "drift", "push", "pan"], intents: { tension: "push", question: "push", read: "drift", reveal: "push" }, flashGap: 30, allow: { flash: true, glitch: true, shake: false } },
  geography: { id: "geography", name: "Geography, travel and culture", level: "calm", rotation: ["pan", "pull", "drift", "push"], intents: { establish: "pan", detail: "push", reflect: "pull" }, flashGap: 60, allow: { flash: false, glitch: false, shake: false } },
  story: { id: "story", name: "Dramatised stories", level: "dynamic", rotation: ["push", "drift", "pan", "pull"], intents: { tension: "push", reveal: "push", reflect: "pull", establish: "pan" }, flashGap: 20, allow: { flash: true, glitch: false, shake: true } },
});

/** The studio's 25 formats (formats.mjs) and their motion language. Unknown formats: general documentary. */
const FORMAT_PROFILE = Object.freeze({
  "true-story-reenactment": "war", "rags-to-riches": "motivation", "motivational-life-story": "motivation", "place-nobody-can-visit": "geography",
  "deadliest-journey": "geography", "history-epic": "history", "history-in-minutes": "history", "other-side": "history", "inner-circle": "biography",
  "dark-business-expose": "investigative", "money-explainer": "business", "big-question-science": "science", "mystery-investigation": "investigative",
  "numbered-compilation": "education", biography: "biography", "company-rise-fall": "business", "true-crime-case": "investigative",
  "survival-story": "story", "war-battle": "war", "geography-why": "geography", "space-mission": "science", "disaster-minute-by-minute": "investigative",
  "ancient-civilization": "history", "sports-legend": "motivation", "dramatized-story": "story",
});

/** Words that mark each motion language, for a film with no format (a voiceover, a free idea). */
const GENRE_CUES = /** @type {[string, RegExp][]} */ ([
  ["nature", /\b(wildlife|animals?|forests?|oceans?|reefs?|species|migration|birds?|jungles?|predators?|habitat|lions?|whales?)\b/g],
  ["science", /\b(space|planets?|galax(y|ies)|universe|physics|quantum|black holes?|stars?|mars|atoms?|cells?|dna|experiment|scientists?|nasa|orbit)\b/g],
  ["technology", /\b(ai|software|computers?|internet|chips?|robots?|technology|algorithm|app|startup|code)\b/g],
  ["war", /\b(war|battles?|army|soldiers?|aircraft|tanks?|navy|bombers?|pilots?|troops|invasion|front line|squadron|marines?|last stand|siege|enemy|fighters?|battleships?|garrison|surrender)\b/g],
  ["history", /\b(empires?|ancient|centur(y|ies)|kings?|queens?|dynast(y|ies)|history|historians?|medieval|pharaohs?|civili[sz]ations?|revolution)\b/g],
  ["motivation", /\b(success|dreams?|discipline|mindset|habits?|motivat\w*|hard truths?|life lessons?|goals?|confidence|failure|grind|self[- ]improvement|teen(s|agers?)?)\b/g],
  ["business", /\b(compan(y|ies)|markets?|money|econom(y|ics)|billions?|millions?|profit|stocks?|investors?|revenue|brand|ceo)\b/g],
  ["investigative", /\b(myster(y|ies)|crimes?|murders?|disappear\w*|unsolved|secrets?|investigat\w*|evidence|detectives?|suspects?|cover[- ]up)\b/g],
  ["biography", /\b(born|childhood|life of|career|his life|her life|grew up|legend|biography)\b/g],
  ["geography", /\b(countr(y|ies)|borders?|maps?|islands?|rivers?|mountains?|population|climate|cities|capital|desert)\b/g],
  ["education", /\b(how (does|do|to)|why (does|do|is|are)|explained|learn|lesson|step by step|tutorial|guide)\b/g],
]);

/**
 * The motion language of a film: its format's when it has one; otherwise the genre its own
 * words point to most clearly (the topic counts three times, the narration or voiceover once),
 * so an education film is not cut like a history epic. Too few cues: general documentary.
 * @param {{ formatId?: string | null, contentType?: string, topic?: string, text?: string }} film
 */
export function profileFor(film) {
  const byFormat = film.formatId ? FORMAT_PROFILE[/** @type {keyof typeof FORMAT_PROFILE} */ (film.formatId)] : undefined;
  if (byFormat) return MOTION_PROFILES[byFormat];
  if (film.contentType === "story") return MOTION_PROFILES.story;
  const topic = String(film.topic ?? "").toLowerCase();
  const text = String(film.text ?? "").toLowerCase().slice(0, 40000);
  let best = "documentary";
  let most = 0;
  for (const [id, re] of GENRE_CUES) {
    const score = 3 * (topic.match(re) ?? []).length + (text.match(re) ?? []).length;
    if (score > most) { best = id; most = score; }
  }
  return most >= 3 ? MOTION_PROFILES[/** @type {keyof typeof MOTION_PROFILES} */ (best)] : MOTION_PROFILES.documentary;
}

/** @param {string | null | undefined} level */
export function motionLevel(level, profile = MOTION_PROFILES.documentary) {
  return level && Object.hasOwn(MOTION_LEVELS, level) ? /** @type {MotionLevel} */ (level) : profile.level;
}

/**
 * A move the script writes in its MOTION field, locked: the decision never overrides it.
 * Slow motion and speed ramps are not camera moves (timeline.mjs reads those).
 * @param {string} motion
 * @returns {Move | null}
 */
export function writtenMove(motion) {
  const m = String(motion ?? "").toLowerCase();
  if (!m.trim()) return null;
  const lock = (/** @type {MoveKind} */ kind, /** @type {1 | -1} */ dir = 1, /** @type {Ease} */ ease = "inOut") => ({ kind, amount: 0, dir, ease, why: `the script asks for "${motion.trim().slice(0, 40)}"`, locked: true });
  if (/\b(static|locked[- ]?off|lock[- ]?off|hold|no (camera )?move(ment)?|still frame)\b/.test(m)) return lock("hold");
  if (/\b(pull[- ]?(out|back)|zoom[- ]?out|dolly[- ]?out|reveal wide)\b/.test(m)) return lock("pull");
  if (/\b(pan|track|truck|slide)[- ]?(to the )?left\b/.test(m)) return lock("pan", -1);
  if (/\b(pan|track|truck|slide)[- ]?(to the )?right\b|\bpan\b/.test(m)) return lock("pan", 1);
  if (/\btilt[- ]?up\b|\bpedestal up\b/.test(m)) return lock("tilt", -1);
  if (/\btilt[- ]?down\b|\btilt\b|\bpedestal down\b/.test(m)) return lock("tilt", 1);
  if (/\b(drift|float|parallax|breath(e|ing))\b/.test(m)) return lock("drift");
  if (/\bslam|crash[- ]?zoom|snap[- ]?zoom\b/.test(m)) return lock("push", 1, "out");
  if (/\b(push|zoom[- ]?in|dolly[- ]?in|creep)\b/.test(m)) return lock("push");
  return null;
}

/**
 * What a scene is for, read from the script itself (position, delivery, words, shot brief).
 * @param {{ start: number, narration: string, fields: Record<string, string> }} scene
 * @param {{ shotText?: string, chapterOpen?: boolean, chapterClose?: boolean }} [at]
 * @returns {Intent}
 */
export function sceneIntent(scene, at = {}) {
  const delivery = String(scene.fields.DELIVERY ?? "").toLowerCase();
  const text = String(scene.narration ?? "");
  const brief = String(at.shotText ?? "").toLowerCase();
  if (/\b(document|letter|newspaper|headline|ledger|page|manuscript|report|contract|map)\b/.test(brief)) return "read";
  if (scene.start < 0.5) return "hook"; // only the opening picture: pushing every early shot is the constant-zoom habit
  // The written delivery is a direction and wins over the words: a soft line about the dead is a reflection.
  if (/\b(tense|urgent|ominous|dark|grave|menac|dread|alarm)/.test(delivery)) return "tension";
  if (/\b(soft|quiet|gentle|warm|reflect|tender|calm|wistful|hushed|somber|sombre)/.test(delivery) || at.chapterClose) return "reflect";
  if (/\b(killed|died|dead|crash(ed)?|explo(de|ded|sion)|attack(ed)?|bomb(ed|s)?|fire|shot down|sank|collapse|ignit(ed|ion)|roar(ed)?|blast|shook|thunder(ed)?|struck)\b/i.test(text)) return "tension";
  if (/\b(wide|aerial|drone|landscape|establishing|skyline|panorama|horizon|valley|coast)\b/.test(brief)) return "establish";
  if (at.chapterOpen) return "open";
  if (/\b(face|portrait|eyes|close[- ]?up|hands)\b/.test(brief)) return "detail";
  if (/\?\s*$/.test(text.trim())) return "question";
  if (/\b(never|only|first|secret|truth|until|but then|nobody knew|turned out)\b/i.test(text)) return "reveal";
  return "plain";
}

/** What a scene's purpose asks for when its genre has no word of its own on it. */
const DEFAULT_INTENTS = /** @type {Record<Intent, MoveKind | null>} */ ({ hook: "push", tension: "push", reveal: "push", reflect: "pull", read: "drift", establish: "pan", detail: "push", question: "push", open: "pull", plain: null });

const EASE_FOR = /** @type {Record<Intent, Ease>} */ ({ hook: "out", reveal: "out", tension: "inOut", reflect: "inOut", read: "linear", establish: "inOut", open: "inOut", detail: "inOut", question: "inOut", plain: "inOut" });

/**
 * The move for one still, with its reason. `previous` is the moves already decided in this film.
 * W4: `energy` (energyOf of the narration over the shot) scales the speed: a hushed line drifts slowly, an urgent one pushes harder
 * (never below the level's own floor, so a quiet line is still seen to move). `box`/`focus` (the eyes' subject box) steer a pan
 * or tilt toward the subject (subjectMove) when the scene asks for no particular move.
 * @param {{ intent: Intent, seconds: number, written?: Move | null, profile: MotionProfile, level: MotionLevel, previous: Move[], index: number, energy?: keyof typeof MOTION_ENERGY, box?: { x: number, y: number, w: number, h: number } | null, focus?: string | null }} o
 * @returns {Move}
 */
export function decideMove(o) {
  const lv = MOTION_LEVELS[o.level];
  const energy = o.energy ? MOTION_ENERGY[o.energy] : 1;
  const cap = Math.max(lv.min * 1.2, Math.min(lv.amount * energy, lv.perSecond * energy * o.seconds));
  if (o.written) return { ...o.written, amount: o.written.kind === "hold" ? 0 : Math.max(cap, lv.min || 0.02) };
  if (o.level === "reduced") return { kind: "hold", amount: 0, dir: 1, ease: "linear", why: "reduced motion is on" };
  if (o.seconds < 1.2) return { kind: "hold", amount: 0, dir: 1, ease: "linear", why: "a shot this short reads better still" };
  const last = o.previous.slice(-2);
  const asked = o.profile.intents[o.intent] ?? DEFAULT_INTENTS[o.intent];
  // The picture's own subject decides the move when the scene asks for none (a plain line): the camera travels to it.
  if (!asked && (o.box || o.focus)) {
    const sm = subjectMove({ box: o.box, focus: o.focus, seconds: o.seconds, level: o.level, energy: o.energy });
    if (sm) return sm;
  }
  let kind = asked ?? o.profile.rotation[o.index % o.profile.rotation.length];
  let why = asked ? `${o.intent} scene in a ${o.profile.name.toLowerCase()} film` : `${o.profile.name.toLowerCase()} rotation`;
  // Never the same move three times running: the eye stops seeing it.
  if (kind !== "hold" && last.length === 2 && last.every((m) => m.kind === kind)) {
    const other = o.profile.rotation.find((k) => k !== kind && k !== "hold") ?? "drift";
    why += `; ${kind} twice already, so ${other}`;
    kind = other;
  }
  const prevPan = [...o.previous].reverse().find((m) => m.kind === kind && (kind === "pan" || kind === "tilt"));
  /** @type {1 | -1} */
  const dir = prevPan ? /** @type {1 | -1} */ (-prevPan.dir) : 1;
  const strength = o.intent === "tension" || o.intent === "reveal" || o.intent === "hook" ? 1 : o.intent === "read" || o.intent === "reflect" ? 0.6 : 0.8;
  const amount = kind === "hold" ? 0 : Math.round(Math.max(lv.min, cap * strength) * 1000) / 1000;
  return { kind, amount, dir, ease: kind === "drift" ? "linear" : EASE_FOR[o.intent], why };
}

/**
 * Transitions under the film's motion language and level: reduced motion and genres that never
 * flash get dips or cuts instead; flashes and glitches are rationed so no two land close together
 * (photosensitivity: a single flash, never a sequence). Returns what it changed.
 * @param {{ start: number, transition?: string, shakes?: number[], punchIns?: number[] }[]} video
 * @param {MotionProfile} profile @param {MotionLevel} level
 */
export function governTransitions(video, profile, level) {
  const changed = { flash: 0, glitch: 0, whip: 0, shakes: 0, punchIns: 0 };
  let lastFlash = -Infinity;
  for (const v of video) {
    const t = v.transition;
    if (t === "flash" || t === "glitch") {
      const allowed = level !== "reduced" && profile.allow[t] && v.start - lastFlash >= Math.max(10, profile.flashGap);
      if (allowed) lastFlash = v.start;
      else { delete v.transition; changed[t] += 1; }
    } else if (t === "whip" && (level === "reduced" || level === "calm")) { v.transition = "slide"; changed.whip += 1; }
    if (v.shakes?.length && (level === "reduced" || !profile.allow.shake)) { changed.shakes += v.shakes.length; delete v.shakes; }
    if (v.punchIns?.length && level === "reduced") { changed.punchIns += v.punchIns.length; delete v.punchIns; }
  }
  return changed;
}

/**
 * The ffmpeg expression for eased progress 0 -> 1 over n frames (zoompan's frame counter `on`).
 * @param {Ease} ease @param {number} n
 */
export function easeExpr(ease, n) {
  const p = `min(1,on/${Math.max(1, n - 1)})`;
  if (ease === "linear") return p;
  // BIG-5 Part 1: a documentary camera never stops at the cut. The ease is blended with a constant speed, so a move
  // starts and ends at 60 % ("inOut") or 50 % ("out") of its average speed instead of at zero ("pulls in, gets stuck").
  if (ease === "out") return `(0.5*${p}+0.5*(1-(1-${p})*(1-${p})))`;
  return `(0.6*${p}+0.4*${p}*${p}*(3-2*${p}))`;
}

/**
 * The speed of an eased move at progress x (0..1), relative to its average speed: the slowest point of a move.
 * Mirrors easeExpr, so a test can hold the "never stops" rule. @param {Ease} ease @param {number} x
 */
export function easeSpeed(ease, x) {
  if (ease === "linear") return 1;
  if (ease === "out") return 0.5 + 0.5 * 2 * (1 - x);
  return 0.6 + 0.4 * 6 * x * (1 - x);
}

/**
 * A still's move as a zoompan filter on a plate twice the frame size (sub-pixel smooth),
 * without d/s/fps (the renderer adds them).
 * @param {Move} m @param {number} n frames
 */
export function moveFilter(m, n) {
  const e = easeExpr(m.ease, n);
  const a = Math.max(0, m.amount);
  const cx = "iw/2-(iw/zoom/2)";
  const cy = "ih/2-(ih/zoom/2)";
  if (m.kind === "hold" || a === 0) return `zoompan=z='1':x='${cx}':y='${cy}'`;
  if (m.kind === "push") return `zoompan=z='1+${a}*${e}':x='${cx}':y='${cy}'`;
  if (m.kind === "pull") return `zoompan=z='1+${a}-${a}*${e}':x='${cx}':y='${cy}'`;
  // A pan or tilt travels across the room a small zoom leaves; drift adds a little zoom to a slow sideways float.
  const z = Math.max(0.04, a);
  const travel = m.dir === 1 ? `(${e})` : `(1-${e})`;
  if (m.kind === "pan") return `zoompan=z='${1 + z}':x='(iw-iw/zoom)*${travel}':y='${cy}'`;
  if (m.kind === "tilt") return `zoompan=z='${1 + z}':x='${cx}':y='(ih-ih/zoom)*${travel}'`;
  return `zoompan=z='1.03+${Math.round(a * 500) / 1000}*${e}':x='(iw-iw/zoom)*(0.5+${m.dir * 0.35}*(${e}-0.5))':y='${cy}'`;
}

/**
 * The motion report of a film: how often each move was used, what the script locked,
 * and what the governor changed. Shown in the render report.
 * @param {(Move | undefined)[]} moves @param {ReturnType<typeof governTransitions>} governed
 */
export function motionReport(moves, governed, profile = MOTION_PROFILES.documentary, level = /** @type {MotionLevel} */ ("balanced")) {
  /** @type {Record<string, number>} */
  const byKind = {};
  let locked = 0;
  let longestRepeat = 0;
  let run = 0;
  let prev = "";
  for (const m of moves) {
    if (!m) continue;
    byKind[m.kind] = (byKind[m.kind] ?? 0) + 1;
    if (m.locked) locked += 1;
    run = m.kind === prev ? run + 1 : 1;
    prev = m.kind;
    longestRepeat = Math.max(longestRepeat, run);
  }
  return { profile: profile.id, level, stills: moves.filter(Boolean).length, byKind, locked, longestRepeat, governed };
}

// ---------------------------------------------------------------------------------------------------------------
// BIG-11 Part 2: motion that breathes. The move now answers to the picture's own content and to the energy of the
// line, a calm modern shot keeps the breath of a handheld camera, and an impact sound gets its shake on the hit.

/** How much a line's delivery pushes the camera: share of the level's own amount. */
export const MOTION_ENERGY = Object.freeze({ still: 0.6, calm: 0.8, moving: 1, urgent: 1.25 });

/**
 * The energy of one spoken line, in code: the written delivery first (a direction wins over words), then the
 * sentence's own stress (an exclamation, a number, an impact verb, a short punchy line), and finally how fast it
 * is spoken when the timings are known. Returns a key of MOTION_ENERGY.
 * @param {{ text?: string, delivery?: string, seconds?: number }} line
 * @returns {keyof typeof MOTION_ENERGY}
 */
export function energyOf(line) {
  const text = String(line?.text ?? "");
  const delivery = String(line?.delivery ?? "").toLowerCase();
  if (/\b(soft|quiet|gentle|warm|reflect|tender|calm|wistful|hushed|somber|sombre|still)\b/.test(delivery)) return "calm";
  if (/\b(tense|urgent|ominous|dark|grave|menac|dread|alarm|shout|scream)\b/.test(delivery)) return "urgent";
  let score = 0;
  if (/!/.test(text)) score += 1;
  if (/\b(killed|died|dead|crash(ed)?|explo(de|ded|sion)|collaps(e|ed|ing)|blast|fire|flood|sank|struck|slam(med)?|burst)\b/i.test(text)) score += 1;
  if (/\b\d[\d,]*\b/.test(text)) score += 0.5;
  const words = text.split(/\s+/).filter(Boolean).length;
  const seconds = Number(line?.seconds);
  if (Number.isFinite(seconds) && seconds > 0 && words > 0) {
    const perSecond = words / seconds;
    if (perSecond >= 3.4) score += 0.75;
    else if (perSecond <= 1.9) score -= 0.75;
  }
  if (words > 0 && words <= 5 && seconds && seconds < 3) score += 0.25;
  if (score >= 1.25) return "urgent";
  if (score >= 0.5) return "moving";
  if (score <= -0.5) return "calm";
  return "still";
}

/**
 * A still's move toward what the picture is about: the subject box the eyes measured (0-1 across the frame), else
 * the Edit Director's focus. A subject to the left pulls the camera left, a low subject is looked down to, a small
 * subject is pushed in on, a subject that fills the frame is pulled back from. `null` when the box says nothing
 * (a centred or unmeasured subject), so the caller keeps its own decision.
 * @param {{ box?: { x: number, y: number, w: number, h: number } | null, focus?: string | null, seconds: number, level: MotionLevel, intent?: Intent, energy?: keyof typeof MOTION_ENERGY }} o
 * @returns {Move | null}
 */
export function subjectMove(o) {
  const lv = MOTION_LEVELS[o.level];
  const energy = MOTION_ENERGY[o.energy ?? "moving"];
  const cap = Math.max(lv.min, Math.min(lv.amount, lv.perSecond * Math.max(1, o.seconds))) * energy;
  const box = o.box;
  if (box && Number.isFinite(box.x) && Number.isFinite(box.w)) {
    const cx = box.x + box.w / 2;
    const cy = Number.isFinite(box.y) && Number.isFinite(box.h) ? box.y + box.h / 2 : 0.5;
    const area = Math.max(0, Math.min(1, box.w)) * Math.max(0, Math.min(1, Number(box.h) || 0.5));
    const amount = Math.round(Math.max(lv.min, cap) * 1000) / 1000;
    // The subject is off to one side: pan (or tilt) toward it, never away.
    if (Math.abs(cx - 0.5) >= 0.12) {
      const dir = /** @type {1 | -1} */ (cx > 0.5 ? -1 : 1);
      return { kind: "pan", amount, dir, ease: "inOut", why: `the subject box sits ${cx > 0.5 ? "right" : "left"} of centre, so the camera travels to it` };
    }
    if (Math.abs(cy - 0.5) >= 0.14) {
      const dir = /** @type {1 | -1} */ (cy > 0.5 ? -1 : 1);
      return { kind: "tilt", amount, dir, ease: "inOut", why: `the subject box sits ${cy > 0.5 ? "low" : "high"} in the frame, so the camera tilts to it` };
    }
    if (area > 0 && area < 0.22) return { kind: "push", amount, dir: 1, ease: "out", why: "the subject is small in the frame, so the camera pushes in on it" };
    if (area > 0.55) return { kind: "pull", amount, dir: 1, ease: "inOut", why: "the subject fills the frame, so the camera pulls back to show it whole" };
  }
  if (o.focus === "left" || o.focus === "right") {
    return { kind: "pan", amount: Math.round(Math.max(lv.min, cap) * 1000) / 1000, dir: o.focus === "right" ? -1 : 1, ease: "inOut", why: `the Edit Director framed the subject on the ${o.focus}` };
  }
  if (o.focus === "top" || o.focus === "bottom") {
    return { kind: "tilt", amount: Math.round(Math.max(lv.min, cap) * 1000) / 1000, dir: o.focus === "bottom" ? -1 : 1, ease: "inOut", why: `the Edit Director framed the subject ${o.focus === "bottom" ? "low" : "high"}` };
  }
  return null;
}

/**
 * The gentle handheld drift of a calm modern shot: moving footage already moves, but a locked-off frame reads as a
 * tripod in a documentary. The drift is tiny (about 0.6 % of the frame) and slow, and only for a calm film and a
 * shot of some length. Null when it would add nothing (a short shot, a moving genre, reduced motion).
 * @param {{ seconds: number, level: MotionLevel, live: boolean }} o
 */
export function handheldMove(o) {
  if (!o.live || o.level === "reduced" || o.level === "dynamic") return null;
  if (!(o.seconds >= 3)) return null;
  const size = o.level === "calm" ? 0.008 : 0.005;
  return { kind: /** @type {MoveKind} */ ("drift"), amount: size, dir: 1, ease: /** @type {Ease} */ ("linear"), why: "a calm modern shot keeps the breath of a handheld camera" };
}

/**
 * The drift as an ffmpeg filter for real footage: a slightly larger crop that floats over the frame and is scaled
 * back, so the picture never shows an empty edge. Two slow sines (x and y, different periods) read as a hand, not
 * a machine. Empty for a still (its move is the zoompan) or when there is no drift.
 * @param {Move | null | undefined} m @param {{ width: number, height: number, fps: number }} f
 */
export function handheldFilter(m, f) {
  if (!m || m.kind !== "drift" || !(m.amount > 0)) return "";
  const zoom = 1 + Math.max(0.004, m.amount);
  // The swing is a share of the spare edge the zoom leaves (in_w-out_w), so it uses that edge; a share of `amount` itself
  // moved the crop 0.03 px and every frame came out the same. The crop works on a picture twice the size, in single
  // pixels (exact=1), so the float glides instead of stepping.
  return `scale=iw*2:ih*2:flags=bicubic,crop=iw/${zoom.toFixed(4)}:ih/${zoom.toFixed(4)}:'(in_w-out_w)*(0.5+0.45*sin(t*0.55))':'(in_h-out_h)*(0.5+0.35*cos(t*0.41))':exact=1,scale=${f.width}:${f.height}:flags=lanczos`;
}

/** The sound tokens that are an impact: a collapse, an explosion, a hit. */
export const IMPACT_TOKENS = /(BOOM|CRASH|IMPACT|COLLAPSE|EXPLO|SMASH|THUD|HIT|BLAST)/i;

/**
 * Whether every impact sound gets its camera shake on the hit (BIG-11 Part 2: within 0.1 s), and whether every
 * shake has a sound under it. Measured on the timeline, so a shake that was planned but never written is a finding,
 * not an assumption.
 * @param {{ token: string, start: number }[]} sfx @param {{ id?: string, start: number, shakes?: number[] }[]} video
 * @param {{ window?: number }} [o]
 */
export function impactSync(sfx, video, o = {}) {
  const window = o.window ?? 0.1;
  const hits = (sfx ?? []).filter((s) => IMPACT_TOKENS.test(String(s?.token ?? "")) && Number.isFinite(Number(s?.start)));
  const shakes = (video ?? []).flatMap((v) => (v.shakes ?? []).map((at) => ({ id: String(v.id ?? ""), at: Number(v.start) + Number(at) })));
  /** @type {{ token: string, at: number, shot: string }[]} */
  const paired = [];
  /** @type {{ token: string, at: number }[]} */
  const missing = [];
  const used = new Set();
  for (const h of hits) {
    const hit = Number(h.start);
    const near = shakes.find((s) => !used.has(s) && Math.abs(s.at - hit) <= window);
    if (near) { used.add(near); paired.push({ token: String(h.token), at: hit, shot: near.id }); }
    else missing.push({ token: String(h.token), at: hit });
  }
  const orphanShakes = shakes.filter((s) => !used.has(s)).map((s) => ({ shot: s.id, at: Math.round(s.at * 1000) / 1000 }));
  return { hits: hits.length, shakes: shakes.length, paired, missing, orphanShakes, ok: missing.length === 0 };
}

/**
 * The breathing of the film's motion, from the timeline alone: stills that do not move, clips with no handheld
 * breath in a calm film, and the slow-motion moments a reveal asks for.
 * @param {{ id?: string, type?: string, still?: boolean, seconds?: number, frames?: number, move?: Move | null, speed?: number, start?: number, end?: number, floated?: boolean }[]} video
 * @param {{ level?: MotionLevel, profile?: MotionProfile }} [o]
 */
export function motionBreath(video, o = {}) {
  const level = o.level ?? MOTION_PROFILES.documentary.level;
  /** @type {{ shot: string, seconds: number }[]} */
  const frozen = [];
  /** @type {{ shot: string, seconds: number }[]} */
  const noBreath = [];
  let stills = 0;
  let moved = 0;
  let slow = 0;
  for (const v of video ?? []) {
    if (!v || v.type === "card" || v.type === "black") continue;
    // A segment's length: its own field first, then its start and end (the timeline's own clock), then its frames.
    const seconds = Number(v.seconds ?? (Number.isFinite(Number(v.end)) && Number.isFinite(Number(v.start)) ? Number(v.end) - Number(v.start) : (Number(v.frames) || 0) / 30));
    if (Number(v.speed) > 0 && Number(v.speed) < 0.85) slow += 1;
    if (v.still !== true) {
      // `floated` is written by the renderer for a clip it really gave a float or a push (render/render-film.mjs).
      if (level !== "reduced" && seconds >= 3 && !v.speed && !v.floated) noBreath.push({ shot: String(v.id ?? ""), seconds: Math.round(seconds * 10) / 10 });
      continue;
    }
    stills += 1;
    const m = v.move;
    if (m && m.kind !== "hold" && (Number(m.amount) || 0) > 0) moved += 1;
    else if (seconds >= 1.2) frozen.push({ shot: String(v.id ?? ""), seconds: Math.round(seconds * 10) / 10 });
  }
  return { stills, moved, frozen, noBreath, slow, ok: frozen.length === 0, level };
}

/**
 * T2, "stills that remain must move": the finished segment list is checked once, after every pass that can put a
 * still on a shot (the variety pass's Ken Burns stand-ins and pool stills, the autofixer, the spares), so no
 * archive photograph is ever shown frozen. A still with no move, or with a plain "hold", gets the gentle move its
 * length allows, decided by the same rules as every other still; a frame the script locked still and reduced
 * motion are left exactly as they are. Returns how many stills it had to move.
 * @param {any[]} video @param {{ profile?: MotionProfile, level?: MotionLevel, fps?: number }} [o]
 */
export function stillMoves(video, o = {}) {
  const profile = o.profile ?? MOTION_PROFILES.documentary;
  const level = o.level ?? profile.level;
  const fps = o.fps ?? 30;
  /** @type {Move[]} */
  const moves = [];
  let added = 0;
  for (const v of video ?? []) {
    if (!v || v.type === "card" || v.type === "black") continue;
    const seconds = Number(v.seconds ?? (Number.isFinite(Number(v.end)) && Number.isFinite(Number(v.start)) ? Number(v.end) - Number(v.start) : (Number(v.frames) || 0) / fps));
    if (v.still !== true) { if (v.move) moves.push(v.move); continue; }
    const now = v.move;
    // A written lock ("static", "hold") and reduced motion are the script's and the film's own decisions: kept.
    if (now && (now.locked || (now.kind !== "hold" && Number(now.amount) > 0))) { moves.push(now); continue; }
    if (level === "reduced") { if (now) moves.push(now); continue; }
    const move = decideMove({ intent: "plain", seconds, written: null, profile, level, previous: moves, index: moves.length });
    if (move.kind === "hold") { if (now) moves.push(now); continue; }
    v.move = move;
    moves.push(move);
    added += 1;
  }
  return { video, added };
}

/** Titles and kinds of pictures that are read, not looked at: they never get the depth camera. */
const FLAT_PICTURE = /\b(figure|fig\.|newspaper|front page|headline|map|diagram|chart|graph|document|report|memo|letter|blueprint|drawing|table|page \d+|certificate)\b/i;

/**
 * Box 9 (BIG-17 Part 5): which stills get the depth camera (render/depth/depth.mjs, the 2.5D parallax). Archive stills of
 * people, buildings and equipment, at most every third still; never a document, map, report figure or newspaper (they are
 * read, so a moving plane would only blur the words). Pure.
 * @param {{ id?: string, still?: boolean, frame?: string, shotType?: string, title?: string, brief?: string, sourceTitle?: string }[]} video
 * @returns {Set<string>} the ids of the shots that get depth
 */
export function depthShots(video) {
  const chosen = new Set();
  let eligible = 0;
  for (const v of video ?? []) {
    if (!v?.still) continue;
    const flat = v.frame === "print" || (v.shotType && /^(photo-designed|document|diagram|timeline|stat|quote|title|kinetic-type)$/.test(v.shotType)) || FLAT_PICTURE.test(`${v.title ?? ""} ${v.sourceTitle ?? ""}`);
    if (flat) continue;
    if (eligible % 3 === 0) chosen.add(String(v.id));
    eligible += 1;
  }
  return chosen;
}

/** What the words name, and the camera move that goes with it. First match wins, so the most physical come first. */
const WORD_MOVES = /** @type {{ re: RegExp, kind: MoveKind, dir: 1 | -1, does: string }[]} */ ([
  { re: /\b(fell|fall(s|en|ing)?|collaps(e|es|ed|ing)|sank|sink(s|ing)?|below|beneath|underneath|underground|bottom|foundations?|downward)\b/i, kind: "tilt", dir: 1, does: "goes down" },
  { re: /\b(rose|rises|rising|tall(er|est)?|towers?|towering|height|upward|climb(s|ed|ing)?|overhead)\b/i, kind: "tilt", dir: -1, does: "goes up" },
  { re: /\b(rivers?|channel|downstream|upstream|flow(s|ed|ing)?|across|along|miles?|valley|coast(line)?|shore|pipeline|highway|railroad)\b/i, kind: "pan", dir: 1, does: "travels along it" },
  { re: /\b(whole|entire|towns?|city|cities|villages?|region|countryside|landscape|everything|thousands|vast)\b/i, kind: "pull", dir: 1, does: "draws back to take it in" },
  { re: /\b(cracks?|leaks?|holes?|gates?|pipes?|seams?|bolts?|valves?|sill|walls?|concrete|steel|rock|soil|face|eyes|hands?|engineers?|workers?|report|look|inside|here)\b/i, kind: "push", dir: 1, does: "closes in on it" },
]);

/**
 * Every still's move gets a reason the viewer can feel: the thing the words over it name (a river is travelled along, a fall goes
 * down, a town is drawn back from). With no such word the camera eases in on the picture's subject (the framing already centres
 * it); a sideways float with no reason is not kept. Left alone: the opening (the hook's own pace), a move the script wrote, reduced
 * motion, a highlighted document. Never the same kind three times running. Changes `move` in place; run again it changes nothing.
 * @param {any[]} video @param {{ words?: { text: string, start: number, end: number }[], after?: number }} [o]
 * @returns {{ aimed: number }}
 */
export function aimMoves(video, o = {}) {
  const words = o.words ?? [];
  const after = o.after ?? 30;
  let aimed = 0;
  /** @type {MoveKind[]} */
  const before = [];
  for (const v of video ?? []) {
    const m = v?.move;
    if (!m || v.type !== "clip" || v.still !== true) continue;
    const keep = Number(v.start) < after || m.locked || v.docMoment || v.highlight || /^(the script asks|reduced motion)/.test(String(m.why)) || !words.length;
    if (!keep) {
      const said = words.filter((w) => w.end > Number(v.start) + 0.05 && w.start < Number(v.end) - 0.05);
      const thrice = (/** @type {MoveKind} */ k) => before.length >= 2 && before[before.length - 1] === k && before[before.length - 2] === k;
      let word = "", hit = null;
      for (const rule of WORD_MOVES) { const w = said.find((x) => rule.re.test(x.text)); if (w && !thrice(rule.kind)) { word = w.text.replace(/[^\p{L}\p{N}'-]/gu, ""); hit = rule; break; } }
      const kind = hit?.kind ?? (thrice("push") ? "pull" : "push");
      const prev = before[before.length - 1];
      const dir = hit ? (kind === "pan" && prev === "pan" ? /** @type {1 | -1} */ (-m.dir) : hit.dir) : 1;
      // The move is seen: the documentary's own speed over the shot's length, between a small and a gentle whole zoom.
      const amount = Math.round(Math.min(0.08, Math.max(0.045, 0.012 * (Number(v.end) - Number(v.start)))) * 1000) / 1000;
      v.move = { kind, amount, dir, ease: "inOut", why: hit ? `the words say "${word}": the camera ${hit.does}` : kind === "push" ? "eases in on what the picture shows" : "steps back from the picture after two moves in" };
      aimed += 1;
    }
    before.push(v.move.kind);
  }
  return { aimed };
}
