// The house look: one gentle grade on every picture, so clips from many sources read as one film
// (task B2 §1). Kept in its own module so the film renderer and the motion proof reel grade
// identically: one grade, never a second copy. Pure, no I/O.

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
});

/** @typedef {keyof typeof LOOKS} LookName */

/**
 * The ffmpeg filter of one look. An unknown name falls back to the documentary grade, so a film
 * never renders ungraded.
 * @param {string | null | undefined} name
 */
export function houseLook(name) {
  return LOOKS[/** @type {LookName} */ (name)] ?? LOOKS.documentary;
}
