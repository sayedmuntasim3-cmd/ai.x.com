// The picture must run as long as the voice (owner, Dec 17: "a 10-minute voice gave a 7-minute video"). A re-make of
// film 2dfa4afb planned 93 shots ending at 420.7 s against a 598.4 s voice: the script it was rebuilt from stopped at
// SC0053, the renderer cut the film where the script ended and the last three minutes of the owner's voice were lost.
// Whatever the cause upstream, the renderer now never ends the picture before the voice: the scenes the script lacks are
// written back from the film's own shot rows (the pictures it already chose) and, where there are none, from the words.
// Pure, no I/O.
import { parseSceneLines } from "./scene-lines.mjs";

/** h:mm:ss.sss, the clock the scene lines are written in. @param {number} s */
function stamp(s) {
  const t = Math.max(0, Math.round(s * 1000) / 1000);
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = (t % 60).toFixed(3);
  return `${h}:${String(m).padStart(2, "0")}:${sec.padStart(6, "0")}`;
}

const MAX_FILL = 6;
const clean = (/** @type {string} */ s) => String(s ?? "").replace(/[|()\n\r]/g, " ").replace(/\s+/g, " ").trim();

/**
 * @param {{ markdown: string, rows?: any[], words?: { text: string, start: number, end: number }[], voiceSeconds: number, slack?: number }} o
 * @returns {{ markdown: string, added: number, fromRows: number, scriptEnd: number, voiceSeconds: number }}
 */
export function coverVoice(o) {
  const markdown = String(o.markdown ?? "");
  const scenes = parseSceneLines(markdown);
  const scriptEnd = scenes.reduce((n, s) => Math.max(n, Number.isFinite(s.end) ? s.end : 0), 0);
  const voice = Number(o.voiceSeconds);
  const none = { markdown, added: 0, fromRows: 0, scriptEnd, voiceSeconds: voice };
  if (!Number.isFinite(voice) || voice - scriptEnd <= (o.slack ?? 1.5)) return none;
  const have = new Set(scenes.map((s) => s.sc));
  let nextId = scenes.reduce((n, s) => Math.max(n, s.id), 0) + 1;
  const words = (o.words ?? []).filter((w) => Number.isFinite(Number(w?.start)));
  const said = (/** @type {number} */ a, /** @type {number} */ b) => clean(words.filter((w) => Number(w.start) >= a && Number(w.start) < b).map((w) => w.text).join(" "));
  /** @type {Map<string, any[]>} the film's own shot rows past the script's end, by scene */
  const groups = new Map();
  for (const r of o.rows ?? []) {
    const a = Number(r?.start), b = Number(r?.end), sc = String(r?.scene ?? "");
    if (!/^SC\d{4,5}$/.test(sc) || have.has(sc) || !(b > a) || a < scriptEnd - 0.05 || a >= voice) continue;
    groups.set(sc, [...(groups.get(sc) ?? []), r]);
  }
  /** @type {string[]} */
  const lines = [];
  let at = scriptEnd, fromRows = 0;
  const fill = (/** @type {number} */ to) => {
    while (to - at > 0.3) {
      const n = Math.max(1, Math.ceil((to - at) / MAX_FILL));
      const b = Math.min(to, at + (to - at) / n);
      const text = said(at, b);
      lines.push(`SC${String(nextId).padStart(4, "0")} | ${stamp(at)}-${stamp(b)} | NARR: ${text} | SHOTS: (1) ${stamp(at)}-${stamp(b)} ${text.split(" ").slice(0, 8).join(" ") || "the story goes on"}`);
      nextId += 1;
      at = b;
    }
  };
  for (const [sc, rows] of [...groups.entries()].sort((x, y) => Math.min(...x[1].map((r) => Number(r.start))) - Math.min(...y[1].map((r) => Number(r.start))))) {
    rows.sort((x, y) => (Number(x.shot) || 0) - (Number(y.shot) || 0));
    const a = Math.max(at, Math.min(...rows.map((r) => Number(r.start))));
    const b = Math.min(voice, Math.max(...rows.map((r) => Number(r.end))));
    if (!(b - a > 0.3)) continue;
    fill(a);
    // Shot k of the line is picture row k (the renderer looks a picture up by scene#shot), so every index up to the last is written.
    const top = Math.max(...rows.map((r) => Number(r.shot) || 1));
    const byIndex = new Map(rows.map((r) => [Number(r.shot) || 1, r]));
    const parts = [];
    let t = a;
    for (let k = 1; k <= top; k += 1) {
      const r = byIndex.get(k);
      const s = Math.max(t, r ? Number(r.start) : t), e = Math.min(b, r ? Number(r.end) : s);
      parts.push(`(${k}) ${stamp(s)}-${stamp(Math.max(s, e))} ${clean(r?.query ?? r?.words ?? "") || "the story goes on"}`);
      t = Math.max(s, e);
    }
    lines.push(`${sc} | ${stamp(a)}-${stamp(b)} | NARR: ${said(a, b)} | SHOTS: ${parts.join(" ")}`);
    fromRows += 1;
    at = b;
  }
  fill(voice);
  if (!lines.length) return none;
  return { markdown: markdown.replace(/\s*$/, "\n") + lines.join("\n") + "\n", added: lines.length, fromRows, scriptEnd, voiceSeconds: voice };
}
