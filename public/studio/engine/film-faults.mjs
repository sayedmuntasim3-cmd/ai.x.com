/**
 * B3: a film's own faults, written into the memory the next film reads.
 *
 * The critic and the eyes already remember bad pictures. What the next film never learned was what the finished
 * film measured about itself: a black stretch on a still, an off-topic picture, a picture used again too soon, a
 * wall of cards, a still held too long, a sound score under 6. Those are recorded per film (and per picture URL),
 * and the next film on the topic is told to avoid them: the planning step fixes what it can fix (a long still is
 * cut, a repeated picture becomes a worded card) and the rest is a policy the run reports.
 *
 * Pure: no network, no filesystem (the caller keeps the memory; render/voice-runner.mjs moves it through R2).
 */

export const FAULTS_VERSION = 1;

/** The fault codes, in the order a film is read. */
export const FAULT_CODES = Object.freeze([
  "blank-frame",
  "off-topic-picture",
  "repeated-picture",
  "card-share",
  "still-over-6",
  "sound-under-6",
]);

/** The target each fault is measured against. */
export const FAULT_TARGETS = Object.freeze({
  blankFrames: 0,
  cardShare: 0.1,
  stillSeconds: 6,
  soundScore: 6,
  repeatSeconds: 60,
});

const seconds = (/** @type {any} */ v, /** @type {any} */ next) => {
  const end = Number.isFinite(Number(v?.end)) ? Number(v.end) : Number(next?.start);
  const d = end - Number(v?.start);
  return Number.isFinite(d) && d > 0 ? Math.round(d * 100) / 100 : 0;
};

/**
 * Every fault the finished film measured, with the codes it could not measure named (never counted as a pass).
 * @param {any[]} video the timeline's shots
 * @param {{ report?: any, match?: any, sound?: any }} [o]
 * @returns {{ faults: { code: string, detail: string, shot?: string, url?: string }[], byCode: Record<string, number>, unmeasured: string[], ok: boolean }}
 */
export function filmFaults(video = [], o = {}) {
  const timed = [...(video ?? [])].filter((v) => v && Number.isFinite(Number(v.start))).sort((a, b) => Number(a.start) - Number(b.start));
  /** @type {{ code: string, detail: string, shot?: string, url?: string }[]} */
  const faults = [];
  const add = (/** @type {string} */ code, /** @type {string} */ detail, /** @type {any} */ extra = {}) => faults.push({ code, detail, ...extra });

  // 1. A shot that was on screen during a black stretch of the master.
  const black = o.report?.master?.black;
  if (Array.isArray(black)) {
    for (const b of black) {
      const hit = timed.find((v) => Number(v.start) < Number(b.end) && (Number(v.start) + seconds(v, timed[timed.indexOf(v) + 1])) > Number(b.start));
      if (hit) add("blank-frame", `black from ${Number(b.start).toFixed(1)} to ${Number(b.end).toFixed(1)} s over ${hit.id}`, { shot: String(hit.id), ...(hit.url ? { url: String(hit.url) } : {}) });
    }
  }

  // 2. A picture the picture-to-voice match called off-topic.
  const worst = Array.isArray(o.match?.worst5) ? o.match.worst5.map(String) : null;
  if (worst) {
    for (const v of timed) {
      if (!worst.includes(String(v.id)) && !worst.includes(String(v.url))) continue;
      add("off-topic-picture", `${v.id} was on screen while its words were not what it shows`, { shot: String(v.id), ...(v.url ? { url: String(v.url) } : {}) });
    }
  }

  // 3. A picture that comes back inside a minute (or carries four shots of one film).
  /** @type {Map<string, { last: number, uses: number }>} */
  const seen = new Map();
  let repeats = 0;
  for (const v of timed) {
    const url = v?.url ? String(v.url) : "";
    if (!url || v.type === "black") continue;
    const at = Number(v.start);
    const was = seen.get(url);
    // Two beats of one cut (A, A.2) are one use of the picture, not a return to it.
    const base = (/** @type {any} */ x) => String(x?.id ?? "").replace(/\.\d+$/, "");
    const beat = timed[timed.indexOf(v) - 1] && base(timed[timed.indexOf(v) - 1]) === base(v);
    if (was && !beat && at - was.last < FAULT_TARGETS.repeatSeconds) {
      add("repeated-picture", `${url.slice(-40)} shown again at ${at.toFixed(1)} s, ${(at - was.last).toFixed(1)} s after its last use`, { shot: String(v.id), url });
      repeats += 1;
    }
    seen.set(url, { last: at, uses: (was?.uses ?? 0) + 1 });
  }
  for (const [url, use] of seen) {
    if (use.uses >= 4 && !faults.some((f) => f.code === "repeated-picture" && f.url === url)) {
      add("repeated-picture", `${url.slice(-40)} carried ${use.uses} shots of one film`, { url });
      repeats += 1;
    }
  }

  // 4. Cards taking over the film: over a tenth of its shots.
  const shots = timed.filter((v) => v.type !== "black");
  const cards = shots.filter((v) => v.type === "card");
  if (shots.length >= 5) {
    const share = cards.length / shots.length;
    if (share > FAULT_TARGETS.cardShare) add("card-share", `${cards.length} of ${shots.length} shots are cards (${Math.round(share * 100)}%, target at most 10%)`);
  }

  // 5. A still held past six seconds.
  const stills = timed.filter((v) => v.still === true);
  stills.forEach((v, i) => {
    void i;
    const len = seconds(v, timed[timed.indexOf(v) + 1]);
    if (len > FAULT_TARGETS.stillSeconds) add("still-over-6", `still ${v.id} holds ${len} s (target at most ${FAULT_TARGETS.stillSeconds} s)`, { shot: String(v.id), ...(v.url ? { url: String(v.url) } : {}) });
  });

  // 6. The sound score.
  if (typeof o.sound?.score === "number" && o.sound.score < FAULT_TARGETS.soundScore) add("sound-under-6", `sound score ${o.sound.score} of 10 (target at least ${FAULT_TARGETS.soundScore})`);

  /** @type {Record<string, number>} */
  const byCode = {};
  for (const f of faults) byCode[f.code] = (byCode[f.code] ?? 0) + 1;
  const unmeasured = [
    ...(Array.isArray(black) ? [] : ["blank-frame"]),
    ...(worst ? [] : ["off-topic-picture"]),
    ...(shots.length ? [] : ["repeated-picture", "card-share", "still-over-6"]),
    ...(typeof o.sound?.score === "number" ? [] : ["sound-under-6"]),
  ];
  return { faults, byCode, unmeasured, ok: faults.length === 0 };
}

/** @returns {{ version: number, topic: string, updatedAt: string, films: { filmId: string, at: string, byCode: Record<string, number>, faults: any[] }[], byCode: Record<string, number> }} */
export function emptyFaultMemory(/** @type {string} */ topic = "") {
  return { version: FAULTS_VERSION, topic, updatedAt: "", films: [], byCode: {} };
}

/** A stored fault memory that may be anything, as a safe one. @param {any} raw @param {string} [topic] */
export function normalizeFaultMemory(raw, topic = "") {
  const out = emptyFaultMemory(topic || String(raw?.topic ?? ""));
  if (!raw || typeof raw !== "object") return out;
  for (const f of Array.isArray(raw.films) ? raw.films : []) {
    if (!f || typeof f !== "object") continue;
    out.films.push({
      filmId: String(f.filmId ?? ""),
      at: String(f.at ?? ""),
      byCode: f.byCode && typeof f.byCode === "object" ? Object.fromEntries(Object.entries(f.byCode).map(([k, n]) => [k, Number(n) || 0])) : {},
      faults: Array.isArray(f.faults) ? f.faults.slice(0, 40).map((/** @type {any} */ x) => ({ code: String(x?.code ?? ""), detail: String(x?.detail ?? ""), ...(x?.shot ? { shot: String(x.shot) } : {}), ...(x?.url ? { url: String(x.url) } : {}) })) : [],
    });
  }
  if (raw.byCode && typeof raw.byCode === "object") out.byCode = Object.fromEntries(Object.entries(raw.byCode).map((/** @type {[string, any]} */ [k, n]) => [k, Number(n) || 0]));
  out.updatedAt = String(raw.updatedAt ?? "");
  out.films = out.films.slice(-20);
  return out;
}

/**
 * One film's faults into the memory. Counts add; the films stay the newest 20.
 * @param {ReturnType<typeof emptyFaultMemory>} mem
 * @param {{ filmId?: string, faults: { code: string, detail: string, shot?: string, url?: string }[], at?: string }} o
 */
export function rememberFilmFaults(mem, o) {
  const next = normalizeFaultMemory(mem, mem?.topic);
  for (const f of o.faults ?? []) next.byCode[f.code] = (next.byCode[f.code] ?? 0) + 1;
  next.films.push({ filmId: String(o.filmId ?? ""), at: o.at ?? new Date().toISOString(), byCode: { ...byCodeOf(o.faults) }, faults: (o.faults ?? []).slice(0, 40) });
  next.films = next.films.slice(-20);
  next.updatedAt = new Date().toISOString();
  return next;
}

/** @param {{ code: string }[]} faults */
function byCodeOf(faults) {
  /** @type {Record<string, number>} */
  const out = {};
  for (const f of faults ?? []) out[f.code] = (out[f.code] ?? 0) + 1;
  return out;
}

/** Two memories as one (counts add). @param {any} a @param {any} b */
export function mergeFaultMemory(a, b) {
  const out = normalizeFaultMemory(a, a?.topic || b?.topic);
  const other = normalizeFaultMemory(b);
  for (const [k, n] of Object.entries(other.byCode)) out.byCode[k] = (out.byCode[k] ?? 0) + n;
  const byFilm = new Map(out.films.map((f) => [`${f.filmId}|${f.at}`, f]));
  for (const f of other.films) byFilm.set(`${f.filmId}|${f.at}`, f);
  out.films = [...byFilm.values()].sort((x, y) => String(x.at).localeCompare(String(y.at))).slice(-20);
  out.updatedAt = new Date().toISOString();
  return out;
}

/**
 * The faults of this film that the memory already knows: the ones that repeat.
 * @param {ReturnType<typeof emptyFaultMemory>} mem @param {{ code: string, detail: string }[]} faults
 * @returns {{ code: string, detail: string, repeated: true }[]}
 */
export function repeatFaults(mem, faults) {
  const known = normalizeFaultMemory(mem).byCode;
  return (faults ?? []).filter((f) => (known[f.code] ?? 0) > 0).map((f) => ({ ...f, repeated: true }));
}

/** The lines the next film's writer reads, one per fault code the channel has measured. @param {any} mem */
export function faultAdvice(mem) {
  const m = normalizeFaultMemory(mem);
  /** @type {Record<string, string>} */
  const lines = {
    "blank-frame": "never let a shot hold a picture that blacked out before",
    "off-topic-picture": "never use a picture the match already called off-topic",
    "repeated-picture": "never bring a picture back inside a minute",
    "card-share": "keep cards under a tenth of the shots",
    "still-over-6": "never hold a still past six seconds",
    "sound-under-6": "the sound score must reach 6",
  };
  return FAULT_CODES.filter((c) => (m.byCode[c] ?? 0) > 0).map((c) => lines[c]);
}

/**
 * The planning fixes for the faults a plan can fix. A still over six seconds is cut into beats, each with its
 * own move; a picture that came back too soon becomes a worded card. Nothing is deleted; the rest of the faults
 * (a black master, a low sound score) stay in the memory and are reported, not quietly dropped.
 * @param {any[]} video
 * @param {{ code: string, shot?: string }[]} faults
 * @param {{ spokenOver?: (start: number, end: number) => string, fps?: number }} [o]
 * @returns {{ video: any[], fixed: { code: string, count: number }[] }}
 */
export function applyFaultPlan(video, faults, o = {}) {
  const fps = o.fps ?? 30;
  const stills = new Set((faults ?? []).filter((f) => f.code === "still-over-6" && f.shot).map((f) => String(f.shot)));
  const repeats = new Set((faults ?? []).filter((f) => f.code === "repeated-picture" && f.shot).map((f) => String(f.shot)));
  // The film's own unused pictures, for a repeat that must not come back: a different picture from the same bank,
  // never a new search. Its last use is tracked so the replacement does not make a second repeat.
  /** @type {Map<string, number>} */
  const lastUse = new Map();
  for (const v of video ?? []) if (v?.url) lastUse.set(String(v.url), Number(v.start));
  const spare = (/** @type {number} */ at, /** @type {string} */ not) => [...lastUse.entries()].filter(([url, last]) => url !== not && Math.abs(at - last) >= FAULT_TARGETS.repeatSeconds).sort((a, b) => a[1] - b[1])[0]?.[0] ?? null;
  /** @type {Record<string, number>} */
  const fixed = {};
  const out = [];
  for (const v of video ?? []) {
    if (stills.has(String(v.id)) && v.still) {
      const len = seconds(v, video[video.indexOf(v) + 1]);
      const n = Math.max(2, Math.ceil(len / FAULT_TARGETS.stillSeconds));
      const frames = Math.floor(Number(v.frames) / n);
      const beats = [["push", 1], ["pan", -1], ["pull", -1], ["tilt", 1]];
      for (let k = 0; k < n; k += 1) {
        const part = { ...v, id: k ? `${v.id}.${k + 1}` : v.id, start: Math.round((Number(v.start) + (k * len) / n) * 1000) / 1000, frames: k === n - 1 ? Number(v.frames) - frames * (n - 1) : frames, move: { kind: beats[k % beats.length][0], amount: 0.04, dir: beats[k % beats.length][1], ease: "linear", why: "B3: a still over six seconds is cut, each beat moving its own way" } };
        part.end = Math.round((Number(part.start) + Number(part.frames) / fps) * 1000) / 1000;
        out.push(part);
      }
      fixed["still-over-6"] = (fixed["still-over-6"] ?? 0) + 1;
      continue;
    }
    if (repeats.has(String(v.id))) {
      // The shot's own spare first (the picker offered it), then the film's unused bank, then a worded card.
      const own = (v.spares ?? []).map((/** @type {any} */ s) => String(s?.url ?? "")).find((/** @type {string} */ u) => u && u !== String(v.url ?? "") && Math.abs(Number(v.start) - (lastUse.get(u) ?? -999)) >= FAULT_TARGETS.repeatSeconds) ?? "";
      const url = own || spare(Number(v.start), String(v.url ?? ""));
      if (url) {
        out.push({ ...v, url, sourcePageUrl: null, sourceTitle: undefined, sourceIn: Number((v.spares ?? []).find((/** @type {any} */ s) => s?.url === url)?.sourceIn) || 0, still: undefined, move: undefined });
        lastUse.set(url, Number(v.start));
      } else {
        const said = String(o.spokenOver?.(Number(v.start), Number(v.end)) ?? "").trim() || String(v.text ?? "").trim() || String(v.brief ?? "").replace(/^R\d\s+/, "").trim() || "—";
        out.push({ ...v, type: "card", url: null, still: undefined, move: undefined, graphic: undefined, shotType: "kinetic-type", text: said });
      }
      fixed["repeated-picture"] = (fixed["repeated-picture"] ?? 0) + 1;
      continue;
    }
    out.push(v);
  }
  return { video: out, fixed: Object.entries(fixed).map(([code, count]) => ({ code, count })) };
}
