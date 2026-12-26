// The house look: one gentle grade on every picture, so clips from many sources read as one film
// (task B2 §1). Kept in its own module so the film renderer and the motion proof reel grade
// identically: one grade, never a second copy. Pure, no I/O.
//
// BIG-11 Part 1 (the finish): the grade now answers to the picture's own date. An archive still of 1929 is
// not graded like a drone shot of 2024: an era look (mono/sepia, faded colour, light video softness) sits on
// the old picture, and modern pictures get the one documentary grade, so a film that cuts between 1929 and
// today still reads as one film. Our own graphics are never graded (they are already our colours).
// Every era grade is gentle: no crushed blacks (a black level is lifted, never pulled down), no cast strong
// enough to change skin, and the grain is FIXED (one pattern, so it compresses).
import { ERAS, eraOfYear, yearOfShot, yearOfText } from "../engine/src/era.mjs";

export { ERAS, eraOfYear, yearOfShot, yearOfText };

/**
 * A slight contrast and saturation pull, a small black-level lift (never crushed) and a very light
 * FIXED grain (the same pattern every frame, so it compresses: random grain on every frame made a
 * 45-minute film grow past 1.5 GB at 360p).
 */
export const LOOKS = Object.freeze({
  documentary: "eq=contrast=1.05:saturation=0.9:gamma=0.98,curves=all='0/0.012 1/0.99',noise=alls=3:allf=u",
  cinematic: "eq=contrast=1.12:saturation=1.06:gamma=0.97,colorbalance=rs=-0.05:gs=-0.01:bs=0.06:rh=0.07:gh=0.02:bh=-0.06,vignette=PI/5",
  // Engineering-disaster films: navy shadows, warm highlights, a firm vignette and fixed grain (the same pattern every frame, so it compresses).
  forensic: "eq=contrast=1.1:saturation=0.9:gamma=0.97,colorbalance=rs=-0.04:gs=0.0:bs=0.07:rh=0.06:gh=0.02:bh=-0.05,vignette=PI/4.2,noise=alls=3:allf=u",
  archive: "eq=contrast=1.08:saturation=0.7:gamma=0.97,colorbalance=rh=0.06:gh=0.03:bh=-0.05,vignette=PI/4.5",
  // Per-film styles (engine/src/film-style.mjs): cold engineering steel, and warm amber drama. Blacks lifted, never crushed.
  steel: "eq=contrast=1.14:saturation=0.78:gamma=0.98,colorbalance=rs=-0.06:gs=0.0:bs=0.08:rm=-0.03:bm=0.04:rh=-0.02:bh=0.03,curves=all='0/0.015 1/0.99',vignette=PI/4.6,noise=alls=3:allf=u",
  ember: "eq=contrast=1.07:saturation=1.0:gamma=0.97,colorbalance=rs=0.03:gs=0.0:bs=-0.04:rh=0.08:gh=0.03:bh=-0.07,curves=all='0/0.03 1/0.985',vignette=PI/4.8,noise=alls=3:allf=u",
});

/** @typedef {keyof typeof LOOKS} LookName */

/** The looks that wear 2.39:1 bars (a feature-film frame). @type {readonly string[]} */
export const LETTERBOX_LOOKS = Object.freeze(["cinematic", "ember"]);

/**
 * The ffmpeg filter of one look. An unknown name falls back to the documentary grade, so a film
 * never renders ungraded.
 * @param {string | null | undefined} name
 */
export function houseLook(name) {
  return LOOKS[/** @type {LookName} */ (name)] ?? LOOKS.documentary;
}

// ---------------------------------------------------------------------------------------------------------------
// Era looks (BIG-11 Part 1): the picture's own date decides its grade, never the film's topic alone.

/**
 * The four eras of the finish, with the gentle grade each one gets. Numbers are the picture's date in years.
 * `sepia` is near-mono with a warm print tone and a soft vignette; `faded` is colour that has lost its bite;
 * `video` is the light softness of tape; `clean` is nothing at all (the film's house grade is the look).
 */
export const ERA_LOOKS = Object.freeze({
  sepia: {
    ...ERAS.sepia,
    filter: "hue=s=0.12,colorbalance=rs=0.07:gs=0.02:bs=-0.09:rh=0.05:gh=0.015:bh=-0.06,eq=contrast=1.03:brightness=0.012,curves=all='0/0.02 1/0.97',vignette=PI/3.8,noise=alls=4:allf=u",
  },
  faded: {
    ...ERAS.faded,
    filter: "eq=contrast=0.98:saturation=0.62:brightness=0.015:gamma=0.99,colorbalance=rh=0.05:gh=0.01:bh=-0.03,vignette=PI/4.6,noise=alls=3:allf=u",
  },
  video: {
    ...ERAS.video,
    filter: "eq=contrast=1.0:saturation=0.88:brightness=0.006,gblur=sigma=0.35",
  },
  clean: { ...ERAS.clean, filter: "" },
});

/** @typedef {keyof typeof ERA_LOOKS} EraName */

/**
 * The look of one shot (BIG-11 Part 1). Our own graphics stay clean; a picture with a known date gets its era's
 * grade; a picture with no date gets the film's house grade. An era grade replaces the house grade (never both:
 * two grades on one picture is the muddy look this task exists to remove), and a modern picture gets the house
 * grade untouched.
 * @param {any} v
 * @param {string | null | undefined} filmLook
 * @returns {{ filter: string, era: EraName | "graphics" | "house", look: string, year: number | null, why: string }}
 */
export function lookForShot(v, filmLook) {
  const r = lookForShotRaw(v, filmLook);
  return r.filter ? { ...r, filter: unifiedFinish(r.filter) } : r;
}

/**
 * W4 (BOSS 11): one finish on every graded picture, whatever its era or source (archive photo, AI clip, stock): the SAME
 * vignette and the SAME fixed grain, so a cut between a sepia print and a modern clip never jumps in edge darkness or
 * texture. Each grade keeps its own colour; its own vignette/grain words are replaced by the one finish at the end.
 * @param {string} filter
 */
export function unifiedFinish(filter) {
  const colour = String(filter).split(",").filter((p) => p && !/^(vignette|noise)=/.test(p.trim().replace(/^\s+/, ""))).join(",");
  return [colour, FINISH].filter(Boolean).join(",");
}

/**
 * A light sharpening of a still after its camera move, which samples between pixels and softens it. Before the grade, so the
 * grain is not sharpened. Tried 24 Dec on the frames of Deepwater film 711: blurry 5.3 % -> 0.8 %, soft 32.5 % -> 14.4 %.
 */
export const STILL_CRISP = "unsharp=5:5:0.6:5:5:0";

/** The one vignette and grain of every graded picture (a fixed grain pattern compresses; see LOOKS). */
export const FINISH = "vignette=PI/5.5,noise=alls=3:allf=u";

/**
 * Before the house grade on a colourised photograph: an old black-and-white print is already hard, and its colour is a model's
 * guess. The film look on top crushed its shadows and made it loud (Teton film 704: a yellow and navy flood at 0:25).
 */
export const SOFT_COLOUR = "eq=saturation=0.8,curves=all='0/0.05 0.25/0.29 0.75/0.73 1/0.95'";

/** @param {any} v @param {string | null | undefined} filmLook */
function lookForShotRaw(v, filmLook) {
  const house = houseLook(filmLook);
  if (!v) return { filter: house, era: "house", look: String(filmLook ?? "documentary"), year: null, why: "no shot: the film's house grade" };
  const graphic = v.type === "card" || v.graphic || v.chart || v.map || v.counter || (v.kinetic && v.type !== "clip") || v.split?.length || v.chapterTitle;
  if (graphic) return { filter: "", era: "graphics", look: "clean", year: null, why: "our own graphic stays clean: it is already in the house colours" };
  // D4: a report figure, drawing or page is not a photograph: no film-stock treatment (Hyatt run 47777311874 graded 48 of 66 pictures,
  // mostly NBS report figures, as 1980s video). It gets the house grade, like every other picture.
  if (v.type === "clip" && /\b(figures?|fig\.?|NBSIR|NBS|report|drawings?|diagrams?|plans?|charts?|tables?|pages?|sketch)\b/i.test(String(v.sourceTitle ?? ""))) {
    return { filter: house, era: "house", look: String(filmLook ?? "documentary"), year: null, why: "a report figure or drawing is not a photograph: the film's house grade, no film-stock look" };
  }
  // A colourised archive photograph (render/colorize/colourise.mjs) keeps its new colour: no faded or sepia era grade.
  if (v.colourised) return { filter: [SOFT_COLOUR, house].filter(Boolean).join(","), era: "house", look: String(filmLook ?? "documentary"), year: yearOfShot(v), why: "a colourised archive photograph: the film's house grade, so the colour stays" };
  const year = yearOfShot(v);
  const era = year === null ? null : eraOfYear(year);
  if (!era || era === "clean") {
    return { filter: house, era: "house", look: String(filmLook ?? "documentary"), year, why: year === null ? "the picture carries no date: the film's house grade" : `${year}: modern footage, the one documentary grade` };
  }
  return { filter: ERA_LOOKS[era].filter, era, look: era, year, why: `${year}: ${ERA_LOOKS[era].label}` };
}

// ---------------------------------------------------------------------------------------------------------------
// Exposure and white-balance matching (BIG-11 Part 1): neighbouring cuts must not jump.

/**
 * The finish's exposure numbers. An anchor rather than a neighbour: every picture is pulled toward the film's
 * one mid-tone, which is what makes a cut between two sources read as one film. The correction is small and
 * one-sided-safe: brightness may move at most 0.05 and a black level is never pulled below its own value.
 */
export const EXPOSURE = Object.freeze({
  anchor: 0.46, // mid-grey, 0-1 (118/255)
  maxBrightness: 0.05,
  minBrightness: -0.05,
  jump: 18, // levels of mean luma between two neighbouring pictures that reads as a jump
  maxCast: 0.12, // ln(R/G) or ln(B/G) correction
});

/** @param {number} n @param {number} lo @param {number} hi */
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const r3 = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;

/**
 * The per-picture correction that pulls every measured picture toward the film's anchor, and the cuts that still
 * jump after it. `readings` are the measured pictures: `{ id, luma }` with luma 0-1 (0.46 is mid-grey), and
 * optionally `rg`/`bg` (the ln colour cast, as render/film-agents.mjs castOf measures it).
 *
 * Nothing is invented: a picture with no reading has no fix and is not counted. The correction is clamped, so the
 * grade can never crush a black or blow a highlight to fix a neighbour.
 * @param {{ id: string, luma?: number | null, rg?: number | null, bg?: number | null }[]} readings
 * @param {{ anchor?: number }} [o]
 */
export function exposureMatch(readings, o = {}) {
  const anchor = o.anchor ?? EXPOSURE.anchor;
  /** @type {{ rg: number, bg: number } | null} */
  let filmCast = null;
  const casts = (readings ?? []).filter((r) => Number.isFinite(r?.rg) && Number.isFinite(r?.bg));
  if (casts.length) {
    const mid = (/** @type {string} */ key) => {
      const xs = casts.map((c) => Number(/** @type {any} */ (c)[key])).sort((a, b) => a - b);
      return xs[Math.floor(xs.length / 2)];
    };
    filmCast = { rg: mid("rg"), bg: mid("bg") };
  }
  /** @type {{ id: string, luma: number, brightness: number, cast: { rg: number, bg: number } | null, why: string }[]} */
  const fixes = [];
  for (const r of readings ?? []) {
    if (!r || !Number.isFinite(r.luma)) continue;
    const luma = Number(r.luma);
    const brightness = r3(clamp(anchor - luma, EXPOSURE.minBrightness, EXPOSURE.maxBrightness));
    /** @type {{ rg: number, bg: number } | null} */
    let cast = null;
    if (filmCast && Number.isFinite(r.rg) && Number.isFinite(r.bg)) {
      const rg = r3(clamp(filmCast.rg - Number(r.rg), -EXPOSURE.maxCast, EXPOSURE.maxCast));
      const bg = r3(clamp(filmCast.bg - Number(r.bg), -EXPOSURE.maxCast, EXPOSURE.maxCast));
      cast = { rg, bg };
    }
    fixes.push({
      id: String(r.id), luma: r3(luma), brightness, cast,
      why: brightness === 0 && !cast ? "already on the film's grade" : `pulled ${brightness > 0 ? "up" : "down"} ${Math.abs(Math.round(brightness * 255))} levels toward the film's mid-grey`,
    });
  }
  // The jumps that survive the correction: the two pictures a viewer sees on either side of a cut.
  /** @type {{ after: string, before: string, jump: number }[]} */
  const jumps = [];
  for (let i = 1; i < fixes.length; i += 1) {
    const a = fixes[i - 1], b = fixes[i];
    const jump = Math.abs(Math.round((b.luma + b.brightness - (a.luma + a.brightness)) * 255));
    if (jump >= EXPOSURE.jump) jumps.push({ before: a.id, after: b.id, jump });
  }
  return { anchor, fixes, jumps, measured: fixes.length, ok: jumps.length === 0 };
}

/** The colorist's mid-tone match of one picture (exposureFixForLuma). Luma is 0-1, as measured. */
export const MATCH = Object.freeze({
  night: 0.22, // darker than this (56 levels) is night or deep shadow: it keeps only the small old correction
  bright: 0.75, // brighter than this is paper, snow or open sky: the same
  pull: 0.75, // share of the distance to mid-grey a picture far from it is moved
  most: 0.12, // never more than 31 levels
});

/**
 * The exposure fix of one measured picture, from its own mean luma (0-255, as ffmpeg's signalstats reports it):
 * a mid-tone (gamma) move toward the film's mid-grey, so black stays black and white stays white. A picture near
 * mid-grey is put on it; one far from it goes most of the way; a night or a paper-white picture hardly moves.
 * `brightness` is the shift of the mean the move makes, 0-1, which the jump count reads.
 * Null when nothing was measured: an unmeasured picture is never corrected on a guess.
 * @param {number | null | undefined} luma
 * @returns {{ brightness: number, gamma: number, cast: null } | null}
 */
export function exposureFixForLuma(luma) {
  // `null` and `undefined` are not zero: an unmeasured picture is never corrected on a guess.
  if (luma === null || luma === undefined || !Number.isFinite(Number(luma))) return null;
  const L = Number(luma) / 255;
  const far = EXPOSURE.anchor - L;
  const held = L < MATCH.night || L > MATCH.bright;
  const want = held ? EXPOSURE.maxBrightness : Math.min(MATCH.most, Math.max(EXPOSURE.maxBrightness, Math.abs(far) * MATCH.pull));
  const shift = Math.sign(far) * Math.min(Math.abs(far), want);
  // Under half a level of correction is not worth an ffmpeg pass (and would make a cached shot render again).
  if (Math.abs(shift) < 0.005) return null;
  // The picture's mean on the video scale (16 black, 235 white), and the gamma that moves it by the shift.
  const p = clamp((Number(luma) - 16) / 219, 0.02, 0.98);
  const to = clamp(p + (shift * 255) / 219, 0.02, 0.98);
  const gamma = r3(clamp(Math.log(to) / Math.log(p), 0.7, 1.4));
  const moved = (Math.pow(p, gamma) - p) * 219;
  return { brightness: r3(moved / 255), gamma, cast: null };
}

/**
 * The ffmpeg filter of one exposure fix (empty when the picture already sits on the grade). A measured picture's
 * `gamma` bends the mid-tones between black and white (no clipping); a bare `brightness` uses `eq`; `colorbalance`
 * the cast. All are gentle by construction (see EXPOSURE and MATCH).
 * @param {{ brightness?: number, gamma?: number, cast?: { rg: number, bg: number } | null } | null | undefined} fix
 */
export function exposureFilter(fix) {
  if (!fix) return "";
  /** @type {string[]} */
  const parts = [];
  if (Number.isFinite(fix.gamma)) { if (fix.gamma !== 1) parts.push(`lutyuv=y='if(between(val,16,235),16+219*pow((val-16)/219,${r3(Number(fix.gamma))}),val)'`); }
  else if (Number.isFinite(fix.brightness) && Math.abs(Number(fix.brightness)) >= 0.002) parts.push(`eq=brightness=${r3(Number(fix.brightness))}`);
  if (fix.cast && (Math.abs(fix.cast.rg) >= 0.005 || Math.abs(fix.cast.bg) >= 0.005)) {
    parts.push(`colorbalance=rs=${r3(fix.cast.rg)}:bs=${r3(fix.cast.bg)}`);
  }
  return parts.join(",");
}

/**
 * The jumps left between neighbouring pictures after their corrections, in shot order. `fixes` are the renderer's own
 * records (`{ id, at, luma, brightness }`, luma 0-255, `at` the shot's place in the film); a fix with no reading is
 * skipped, never guessed. Only a real cut is measured: when both records carry `at`, they must be next to each other in
 * the film, so a card, a black dip or an unmeasured shot between two pictures is not read as a jump between them (W8).
 * A shot read twice (a part drawn again, a spare that took its place) counts once, with its last reading.
 * @param {{ id: string, at?: number, luma?: number | null, brightness?: number }[]} fixes
 */
export function exposureJumps(fixes) {
  /** @type {Map<string, any>} */
  const last = new Map();
  for (const f of fixes ?? []) if (f && Number.isFinite(f.luma)) last.set(Number.isFinite(f.at) ? `@${f.at}` : `#${f.id}`, f);
  const list = [...last.values()].sort((a, b) => Number(a.at ?? 0) - Number(b.at ?? 0));
  /** @type {{ before: string, after: string, jump: number }[]} */
  const jumps = [];
  for (let i = 1; i < list.length; i += 1) {
    const a = list[i - 1], b = list[i];
    if (Number.isFinite(a.at) && Number.isFinite(b.at) && Number(b.at) - Number(a.at) !== 1) continue;
    const jump = Math.abs(Math.round((Number(b.luma) + (Number(b.brightness) || 0) * 255) - (Number(a.luma) + (Number(a.brightness) || 0) * 255)));
    if (jump >= EXPOSURE.jump) jumps.push({ before: String(a.id), after: String(b.id), jump });
  }
  return jumps;
}

/**
 * The whole grade of one picture: its exposure fix first (so the era grade works on a level picture), then its
 * look. One string for the renderer's chain, and the reasons for the report.
 * @param {any} v @param {string | null | undefined} filmLook @param {{ brightness?: number, cast?: { rg: number, bg: number } | null } | null} [fix]
 */
export function gradeForShot(v, filmLook, fix) {
  const look = lookForShot(v, filmLook);
  const exposure = exposureFilter(fix);
  return { ...look, exposure, filter: [exposure, look.filter].filter(Boolean).join(","), fix: fix ?? null };
}
