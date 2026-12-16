/**
 * E6: the film's own score out of 10 and its 5 weakest moments, from what the run measured.
 *
 * It needs no model and no Gemini day: every number comes from a file the film already wrote (the picture-match
 * agent, sync-audit, attention, hold, sound score). "Ready" is 8/10 or more; the score is never rounded up.
 * Pure: the caller passes the parsed files by name (the same shape as agents-report.mjs).
 */

export const READY_SCORE = 8;

/** @param {number} v */
const clamp = (v) => Math.max(0, Math.min(10, v));
/** @param {number} v */
const r1 = (v) => Math.round(v * 10) / 10;

/**
 * @param {Record<string, any>} files parsed JSON by file name (agents.json, sync-audit.json, attention.json, hold.json, sound-score.json, shots.json)
 * @returns {{ score: number|null, ready: boolean, parts: { id: string, label: string, score: number, of: string }[], behind: string[], weakest: { at: number, kind: string, why: string }[], measured: number }}
 */
export function scoreFilm(files) {
  const f = (/** @type {string} */ n) => files[n] ?? files["film." + n] ?? null;
  /** @type {{ id: string, label: string, score: number, of: string }[]} */
  const parts = [];
  const match = (f("agents.json")?.agents ?? []).find((/** @type {any} */ a) => a.role === "quality-picture-match");
  const pct = /\((\d+) ?%\)/.exec(String(match?.note ?? ""));
  if (pct) parts.push({ id: "picture-match", label: "pictures that name their line", score: r1(clamp((Number(pct[1]) / 85) * 10)), of: `${pct[1]} % against the 85 % floor` });
  const sync = f("sync-audit.json");
  if (typeof sync?.share === "number") parts.push({ id: "sync", label: "cuts and cards on his words", score: r1(clamp((sync.share / 0.95) * 10)), of: `${Math.round(sync.share * 100)} % within 0.3 s against 95 %` });
  const att = f("attention.json");
  if (typeof att?.score === "number") parts.push({ id: "attention", label: "attention every 5 s", score: r1(clamp(att.score / 10)), of: `${att.score} of 100` });
  const hold = f("hold-seen.json") ?? f("hold.json"); // the film as rendered first (phase 3), else the plan's prediction
  if (hold && hold.points?.length && hold.target) {
    const ratio = Math.min(1, Number(hold.first30) / Number(hold.target.first30 || 70), Number(hold.midpoint) / Number(hold.target.midpoint || 50));
    parts.push({ id: "hold", label: "predicted holding", score: r1(clamp(ratio * 10)), of: `first 30 s ${hold.first30}/${hold.target.first30}, middle ${hold.midpoint}/${hold.target.midpoint}` });
  }
  const sound = f("sound-score.json");
  if (typeof sound?.score === "number") parts.push({ id: "sound", label: "sound", score: r1(clamp(sound.score)), of: `${sound.score} of 10` });
  const score = parts.length ? r1(parts.reduce((s, p) => s + p.score, 0) / parts.length) : null;
  const behind = parts.filter((p) => p.score < READY_SCORE).sort((a, b) => a.score - b.score).map((p) => `${p.label}: ${p.of}`);

  /** @type {{ at: number, kind: string, why: string, weight: number }[]} */
  const cand = [];
  const starts = new Map((f("shots.json")?.shots ?? f("shots.json") ?? []).map((/** @type {any} */ s) => [s.id, s.start]));
  for (const x of match?.findings ?? []) {
    const at = starts.get(x.shot);
    if (at !== undefined && x.severity !== "block") cand.push({ at, kind: "picture", why: String(x.reason ?? "").slice(0, 140), weight: 3 });
  }
  for (const x of sync?.worst ?? []) cand.push({ at: Number(x.at), kind: "sync", why: `${x.kind} ${x.off} s off his words`, weight: Math.min(5, 1 + Number(x.off) / 2) });
  for (const w of att?.weak ?? []) if (!w.changed) cand.push({ at: Number(w.start), kind: "attention", why: (w.reasons ?? []).join(", ") || "nothing new on screen", weight: 4 });
  for (const t of hold?.below ?? []) cand.push({ at: Number(t), kind: "hold", why: "predicted holding below the floor", weight: 4 });
  cand.sort((a, b) => b.weight - a.weight);
  /** @type {{ at: number, kind: string, why: string }[]} */
  const weakest = [];
  for (const c of cand) {
    if (weakest.some((w) => Math.abs(w.at - c.at) < 10)) continue;
    weakest.push({ at: Math.round(c.at * 10) / 10, kind: c.kind, why: c.why });
    if (weakest.length === 5) break;
  }
  return { score, ready: score !== null && score >= READY_SCORE, parts, behind, weakest, measured: parts.length };
}

/** @param {ReturnType<typeof scoreFilm>} r */
export function filmScoreMarkdown(r) {
  const clock = (/** @type {number} */ s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
  const L = [`# Film score: ${r.score === null ? "not measurable" : `${r.score}/10`} (${r.ready ? "Ready, 8 or more" : "not Ready: 8 is the floor"})`, ""];
  for (const p of r.parts) L.push(`- ${p.label}: ${p.score}/10 (${p.of})`);
  if (r.weakest.length) { L.push("", "## The 5 weakest moments"); for (const w of r.weakest) L.push(`- ${clock(w.at)} ${w.kind}: ${w.why}`); }
  return L.join("\n") + "\n";
}
