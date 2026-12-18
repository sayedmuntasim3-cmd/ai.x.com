// Every film its own look (owner, Dec 17: "each video different in style, not all the same"). A voiceover film has no
// format, so render/render-film.mjs gave every one the same documentary grade. The film's own words now pick one of a
// few house styles: the same words always get the same style (every render part, the join and a re-make agree), and
// two different films land on different styles most of the time. Pure, no I/O.

/**
 * The house styles a narration film can wear. `look` is a grade in render/look.mjs LOOKS; `letterbox` adds the 2.39:1
 * bars. Each one suits a disaster or megaproject story: none is cartoon-bright and none crushes the blacks.
 */
export const FILM_STYLES = Object.freeze([
  Object.freeze({ id: "forensic", look: "forensic", letterbox: false, label: "investigation: navy shadows, warm highlights, firm vignette" }),
  Object.freeze({ id: "cinematic", look: "cinematic", letterbox: true, label: "feature film: teal and orange, 2.39:1 bars" }),
  Object.freeze({ id: "steel", look: "steel", letterbox: false, label: "cold engineering: steel blue, low saturation, hard contrast" }),
  Object.freeze({ id: "ember", look: "ember", letterbox: true, label: "warm drama: amber highlights, soft lifted blacks, 2.39:1 bars" }),
  Object.freeze({ id: "documentary", look: "documentary", letterbox: false, label: "clean documentary: true colour, light grain" }),
]);

/** FNV-1a over the text: a stable number from the film's own words. @param {string} s */
function hashText(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

/**
 * The style of one film. `seed` is what makes the film itself (its words); `avoid` lists style ids the owner's last films
 * wore, so the next one differs from them while any style is left. `style` names one outright (an owner's choice).
 * @param {{ seed?: string, avoid?: string[], style?: string | null }} [o]
 * @returns {{ id: string, look: string, letterbox: boolean, label: string, why: string }}
 */
export function pickFilmStyle(o = {}) {
  const named = FILM_STYLES.find((s) => s.id === String(o.style ?? ""));
  if (named) return { ...named, why: "named for this film" };
  const seed = String(o.seed ?? "").replace(/\s+/g, " ").trim();
  if (!seed) return { ...FILM_STYLES[0], why: "no words to read: the first house style" };
  const avoid = new Set((o.avoid ?? []).map(String));
  const open = FILM_STYLES.filter((s) => !avoid.has(s.id));
  const pool = open.length ? open : FILM_STYLES;
  const pick = pool[hashText(seed) % pool.length];
  return { ...pick, why: open.length < FILM_STYLES.length && open.length ? `picked from this film's words, not ${[...avoid].join(", ")} (recent films)` : "picked from this film's words" };
}
