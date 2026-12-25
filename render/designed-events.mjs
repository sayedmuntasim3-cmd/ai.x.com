/**
 * W3 round 2: a jump of brightness or picture that the edit drew on purpose is not a glitch or a flicker. A flash, whip, glitch or
 * leak transition into a shot, a camera shake, a punch-in and the cut between two beats of one picture (a new framing) all change
 * the frame in under half a second. The glitch and flicker detectors measure the finished master at two frames a second, so they read
 * those as faults (run 50332059096: 4 "glitch" shots, 21 "flicker" jumps, each next to such an event). Pure.
 */

/** Transition kinds the renderer draws into the start of a shot. */
export const DRAWN_TRANSITIONS = Object.freeze(["flash", "whip", "glitch", "leak"]);

/** How close (seconds) a drawn event must be to a jump to explain it. */
export const EVENT_WINDOW = 0.6;

/**
 * Whether a designed event sits within `win` seconds of time `t` in the shot at `index` of `video` (shots in time order).
 * @param {any[]} video @param {number} index @param {number} t seconds on the film clock @param {number} [win]
 */
export function designedEventNear(video, index, t, win = EVENT_WINDOW) {
  const v = video[index];
  if (!v) return false;
  const start = Number(v.start), end = Number(v.end);
  const near = (/** @type {number} */ at) => Math.abs(at - t) <= win + 1e-3;
  // Events this shot carries (times are relative to its start).
  for (const k of ["punchIns", "shakes"]) for (const r of Array.isArray(v[k]) ? v[k] : []) if (near(start + Number(r))) return true;
  if (DRAWN_TRANSITIONS.includes(String(v.transition)) && near(start)) return true;
  if (v.fadeIn && near(start)) return true;
  const next = video[index + 1];
  // The next shot's drawn transition begins at its start: its first frames are in this shot's last half second as the master is sampled.
  if (next && (DRAWN_TRANSITIONS.includes(String(next.transition)) || next.fadeIn) && near(Number(next.start))) return true;
  // A cut between two beats of the same picture changes its framing on purpose (split-shots.mjs gives each part its own move).
  const prev = video[index - 1];
  if (prev && prev.url && String(prev.url) === String(v.url) && near(start)) return true;
  if (next && next.url && String(next.url) === String(v.url) && near(end)) return true;
  return false;
}

/** How long each transition the renderer draws into the start of a shot changes the picture (render/render-film.mjs), in seconds. */
export const TRANSITION_SECONDS = Object.freeze({ flash: 0.3, glitch: 0.3, leak: 0.7, whip: 0.25, slide: 0.4, zoom: 0.35, iris: 0.5, wipe: 0.45, blur: 0.4 });

/** A half-second sample shows a frame up to this far from its own time (ffmpeg's fps filter takes the nearest). */
export const SAMPLE_SLACK = 0.25;

/**
 * Whether the shot's own transition was still on screen between two samples of the master, so their difference in
 * brightness is the transition and not flicker. Johnstown run 51658502740 and Deepwater run 51662354523: all six
 * "flicker" findings were a light leak, a zoom or a whip, seen frame by frame as smooth moves.
 * @param {any} v the shot @param {number} from the earlier sample's time @param {number} to the later one's
 */
export function transitionBetween(v, from, to) {
  const wanted = TRANSITION_SECONDS[/** @type {keyof typeof TRANSITION_SECONDS} */ (String(v?.transition))];
  if (!wanted) return false;
  const start = Number(v.start), d = Math.min(wanted, (Number(v.end) - start) / 3);
  return from - SAMPLE_SLACK < start + d && to + SAMPLE_SLACK > start;
}
