/**
 * Loop reminders (W6, long films): a 20-40 minute documentary re-hooks with a question every 2-3 minutes. The narration is the owner's
 * and fixed: where more than `every` seconds pass with no loop opening (and no reminder), the film asks a real question again, as a
 * LOWER-THIRD over the picture already on screen (the shot's `title`, which the renderer draws bottom-left), never as a new card shot,
 * so it does not touch the card share. The question is the narration's own words
 * (never invented); a stretch with no still-open, verified-payoff question gets no reminder.
 *
 * Pure. Takes `identifyLoops` output ({ id, openedAt, question, paidAt, paid }) and the shots; returns where to put the reminders.
 */
export const REMINDER = Object.freeze({ every: 180, firstAfter: 150, maxChars: 66, endScreenSeconds: 20 });

/** The loop's question as a card line: "The question remains, how did X happen" -> "How did X happen?". Null when it is not a real question. @param {string} text */
export function questionLine(text) {
  let t = String(text ?? "").replace(/\s+/g, " ").trim().replace(/^(and|but|so)\s+/i, "");
  t = t.replace(/^the question (remains|is|was)[,:]?\s*/i, "").trim();
  if (!/\?$/.test(t) && !/^(why|how|what|who|whether|where|when)\b/i.test(t)) return null;
  t = t.replace(/[.!]+$/, "").replace(/\?$/, "");
  t = t.charAt(0).toUpperCase() + t.slice(1);
  // A cropped question may lose the actual object of the promise. Keep complete text or abstain.
  if (t.length > REMINDER.maxChars) return null;
  return t.split(" ").length >= 3 ? t + "?" : null;
}

/**
 * @param {{ loops: any[], duration: number, every?: number, endScreenSeconds?: number, marks?: number[] }} o
 *   marks: other seconds a question already re-hooks the viewer (the cards the plan already has)
 * @returns {{ at: number, loop: string, text: string, openedAt?: number, paidAt?: number }[]}
 */
export function loopReminders(o) {
  const every = o.every ?? REMINDER.every;
  const body = (o.duration ?? 0) - (o.endScreenSeconds ?? REMINDER.endScreenSeconds);
  const loops = (o.loops ?? []).filter((l) => l?.paid === true && typeof l.openedAt === "number" && typeof l.paidAt === "number" &&
    Number.isFinite(l.openedAt) && Number.isFinite(l.paidAt) && l.openedAt >= 0 && l.paidAt > l.openedAt && l.paidAt <= o.duration);
  const real = loops.map((l) => ({ l, q: questionLine(l.question) })).filter((x) => x.q);
  if (!real.length || !(body > every)) return [];
  const events = [...loops.map((l) => Number(l.openedAt)), ...(o.marks ?? [])].filter((t) => t < body).sort((a, b) => a - b);
  /** @type {{ at: number, loop: string, text: string, openedAt?: number, paidAt?: number }[]} */
  const out = [];
  const used = new Set();
  let last = 0;
  const next = () => events.find((t) => t > last + 1) ?? body;
  while (last < body) {
    const upto = next();
    if (upto - last > every) {
      // Reminders inside this gap, each `firstAfter` s after the previous event, never in the last 40 s before the next one.
      for (let at = last + REMINDER.firstAfter; at < upto - 40; at += REMINDER.firstAfter) {
        const asked = real.filter((x) => Number(x.l.openedAt) < at - 30);
        // Do not repeat a paid or unverified question merely to fill the cadence counter.
        const open = asked.filter((x) => x.l.paidAt > at + 20);
        const pick = open.filter((x) => !used.has(x.l.id))[0] ?? open[open.length - 1];
        if (!pick) continue;
        used.add(pick.l.id);
        out.push({ at: Math.round(at * 10) / 10, loop: String(pick.l.id), text: /** @type {string} */ (pick.q), openedAt: pick.l.openedAt, paidAt: pick.l.paidAt });
        events.push(at);
        events.sort((a, b) => a - b);
      }
    }
    last = upto;
    if (upto >= body) break;
  }
  return out.sort((a, b) => a.at - b.at);
}

/** The longest stretch between question moments (openings, reminders, marks). @param {number[]} times @param {number} duration */
export function longestWithoutQuestion(times, duration) {
  const t = [0, ...times.filter((x) => x > 0 && x < duration).sort((a, b) => a - b), duration];
  let best = 0;
  for (let i = 1; i < t.length; i += 1) best = Math.max(best, t[i] - t[i - 1]);
  return Math.round(best * 10) / 10;
}

/**
 * Put the reminders on the timeline as lower-thirds: the clip shot under the reminder (or the nearest plain clip within `window` s) gets the
 * question as its `title`. A shot that already carries a title, a card, a counter or a chart is never overwritten; no shot is added or removed.
 * @param {any[]} video @param {{ at: number, loop: string, text: string, openedAt?: number, paidAt?: number }[]} reminders @param {{ window?: number }} [o]
 */
export function reminderOverlays(video, reminders, o = {}) {
  const window = o.window ?? 12;
  const out = (video ?? []).map((v) => ({ ...v }));
  /** @type {{ at: number, shot: string, text: string }[]} */ const placed = [];
  /** @type {{ at: number, reason: string }[]} */ const skipped = [];
  const plain = (/** @type {any} */ v) => v.type === "clip" && v.url && !v.title && !v.chapterTitle && !v.counter && !v.chart && !v.graphic && !v.map && !v.highlight && !v.dateStamp;
  for (const r of reminders ?? []) {
    const under = out.findIndex((v) => r.at >= Number(v.start) && r.at < Number(v.end));
    const cand = out.map((v, i) => ({ v, i })).filter(({ v }) => plain(v) && Math.abs(Number(v.start) - r.at) <= window
      && (r.openedAt === undefined || Number(v.start) > r.openedAt)
      && (r.paidAt === undefined || Number(v.end) <= r.paidAt))
      .sort((a, b) => (a.i === under ? -1 : b.i === under ? 1 : Math.abs(Number(a.v.start) - r.at) - Math.abs(Number(b.v.start) - r.at)))[0];
    if (!cand) { skipped.push({ at: r.at, reason: "no plain picture near that second to carry the question" }); continue; }
    cand.v.title = r.text;
    cand.v.loopReminder = r.loop;
    placed.push({ at: Number(cand.v.start), shot: String(cand.v.id ?? ""), text: r.text });
  }
  return { video: out, placed, skipped };
}
