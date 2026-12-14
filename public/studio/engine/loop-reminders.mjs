/**
 * Loop reminders (W6, long films): a 20-40 minute documentary re-hooks with a question every 2-3 minutes. The narration is the owner's
 * and fixed, so the question cards the holding rules already put at each loop opening are extended: where more than `every` seconds pass
 * with no loop opening (and no reminder), the film asks a real question again, as a card. The question is the narration's own words
 * (never invented); a stretch with no real question asked earlier gets no reminder.
 *
 * Pure. Takes `identifyLoops` output ({ id, openedAt, question, paidAt, paid }) and the shots; returns where to put the reminders.
 */
export const REMINDER = Object.freeze({ every: 180, firstAfter: 150, maxChars: 84, endScreenSeconds: 20 });

/** The loop's question as a card line: "The question remains, how did X happen" -> "How did X happen?". Null when it is not a real question. @param {string} text */
export function questionLine(text) {
  let t = String(text ?? "").replace(/\s+/g, " ").trim().replace(/^(and|but|so)\s+/i, "");
  t = t.replace(/^the question (remains|is|was)[,:]?\s*/i, "").trim();
  if (!/\?$/.test(t) && !/^(why|how|what|who|whether|where|when)\b/i.test(t)) return null;
  t = t.replace(/[.!]+$/, "").replace(/\?$/, "");
  t = t.charAt(0).toUpperCase() + t.slice(1);
  if (t.length > REMINDER.maxChars) {
    const cut = t.slice(0, REMINDER.maxChars).replace(/\s+\S*$/, "");
    if (cut.split(" ").length < 5) return null;
    t = cut.replace(/[,;:]$/, "") + "…";
    return t + "?";
  }
  return t.split(" ").length >= 3 ? t + "?" : null;
}

/**
 * @param {{ loops: any[], duration: number, every?: number, endScreenSeconds?: number, marks?: number[] }} o
 *   marks: other seconds a question already re-hooks the viewer (the cards the plan already has)
 * @returns {{ at: number, loop: string, text: string }[]}
 */
export function loopReminders(o) {
  const every = o.every ?? REMINDER.every;
  const body = (o.duration ?? 0) - (o.endScreenSeconds ?? REMINDER.endScreenSeconds);
  const loops = (o.loops ?? []).filter((l) => Number.isFinite(Number(l?.openedAt)));
  const real = loops.map((l) => ({ l, q: questionLine(l.question) })).filter((x) => x.q);
  if (!real.length || !(body > every)) return [];
  const events = [...loops.map((l) => Number(l.openedAt)), ...(o.marks ?? [])].filter((t) => t < body).sort((a, b) => a - b);
  /** @type {{ at: number, loop: string, text: string }[]} */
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
        // A question the narration has not paid by then; else the film's central one (the first real question).
        const open = asked.filter((x) => !x.l.paid || x.l.paidAt === null || Number(x.l.paidAt) > at + 20);
        const pool = open.length ? open : asked.slice(0, 1);
        const pick = pool.filter((x) => !used.has(x.l.id))[0] ?? pool[pool.length - 1];
        if (!pick) continue;
        used.add(pick.l.id);
        out.push({ at: Math.round(at * 10) / 10, loop: String(pick.l.id), text: /** @type {string} */ (pick.q) });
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
