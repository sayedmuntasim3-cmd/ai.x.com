/**
 * Our own planning brain (docs/CAPACITY.md, milestone 3): a small open model (Qwen3-VL-4B, Apache-2.0) on the runner's CPU,
 * started by scripts/own-models.sh, which exports ZUPONA_OWN_BRAIN_URL. It answers when no outside free brain does, so the
 * director, the scene pictures, the searches and the edit are never left silent by a used-up day.
 *
 * It is the same brain to every stage (`call({ stage, system, messages })`) but it does not read their long instructions: a
 * model this size loses a 4,600-token brief and writes for ten minutes. For each stage it asks one short question a scene
 * (about 3 s each) and code writes the answer in the stage's own format, which the stage then checks as always.
 * What it is not good enough for (the plan audit V6, the viewer panel V7, choosing by titles) it refuses, and those stages
 * finish in code as they do today.
 */
import { appendFile, readFile, writeFile } from "node:fs/promises";
import { MECHANISM_WORDS } from "../engine/src/sentence-tags.mjs";
import { THING } from "./draw-rules.mjs";

export const OWN_BRAIN = "Qwen3-VL-4B-Instruct-Q4_K_M";
/** The most one film may spend on it, all stages together. */
export const OWN_BRAIN_MINUTES = 40;

/** @param {Record<string, string | undefined>} [env] */
export const ownBrainUrl = (env = process.env) => String(env.ZUPONA_OWN_BRAIN_URL ?? "").trim().replace(/\/+$/, "");

const flat = (/** @type {any} */ c) => (typeof c === "string" ? c : (c ?? []).map((/** @type {any} */ x) => x?.text ?? "").join("\n"));

const PICTURE = [
  "You are the picture editor of a documentary. For the narration line you get, name the one picture that shows exactly that line.",
  "Write it as a noun phrase of 6 to 14 words that starts with the kind of picture: archival photo, newspaper front page, report page, engineering drawing, map, aerial photo, or animated diagram (for how something works or fails).",
  "Use the line's own nouns. Never add a name, number, date or fact the line does not say. No sentence, no quotes, nothing else.",
].join(" ");
const SEARCH = [
  "You write searches for a free stock video library. For the narration line you get, write three searches that would find footage showing exactly those words.",
  "Each is 2 to 4 plain words a camera can film: objects, places, actions. An abstract line becomes a concrete image of its meaning. Never a person's name.",
  "Answer on one line: search one ; search two ; search three",
].join(" ");
const EDIT = [
  "You are the edit director of a documentary. You get numbered scenes with the words spoken. Most scenes stay plain cuts.",
  "Choose the 2 or 3 scenes that most need a transition or a camera punch-in. For each write one line: number | transition | the one spoken word the picture punches in on | reason in 5 words.",
  "The transition is one of: cut, whip (energy, a jump forward), slide (a calm move), zoom (into a detail or place), flash (a reveal or a jump in time). Never choose two scenes in a row. Only those lines.",
].join(" ");
const TRANSITIONS = new Set(["cut", "whip", "slide", "zoom", "flash"]);
// The drawing plan (local/draw-plan.mjs, stage VP), one sentence a question: the long plan brief is too much for a model this size
// (of 22 passages it answered one, wrongly), so it only names what a sentence shows, in that sentence's own words, and code builds
// the drawings and checks every box against the voice (draw-plan.mjs checkBoxes), as it does for a large brain.
const DRAW = [
  "You make simple box diagrams for an engineering documentary. Read the one sentence and answer with ONE line in one of these forms,",
  "using only words copied from the sentence, 2 to 4 words a box:",
  "STEPS: first thing > what it caused > what that caused",
  "PARTS: what they are of: one ; two ; three",
  "FAILED: the safeguard that failed, was ignored, cancelled or missing",
  "WORKED: the safeguard that worked",
  "NONE",
  "STEPS only when each thing physically causes the next. PARTS only for two or more reasons, jobs or parts of one thing that the sentence names.",
  "A safeguard is a test, an alarm, a warning, an inspection, a rule or a repair. A feeling, a scene or a question is NONE. When unsure, NONE.",
].join("\n");
const JUDGE_ONE = {
  steps: "You check a box diagram against a documentary's narration. Answer yes only if, as the narration says, each box directly causes the next one. Otherwise no. One word.",
  parts: "You check a box diagram against a documentary's narration. Answer yes only if every box is one of the things the head names, as the narration says. Otherwise no. One word.",
  barriers: "You check a box diagram against a documentary's narration. Answer yes only if every box marked failed is a safeguard the narration says failed or was ignored, and every box marked worked is one it says worked. Otherwise no. One word.",
};
/** Sentences worth a question: a cause, a list or a safeguard may be in them. A question to the viewer never is. */
const CUE = new RegExp(`\\b(?:${[...MECHANISM_WORDS, "because", "caused", "causing", "led to", "so", "which", "until", "forced", "allowed", "made", "pushed", "pulled", "carried", "rose", "rising", "pressure", "weight", "water", "warn\\w*", "alarm\\w*", "tests?", "inspect\\w*", "repairs?", "rules?", "reasons?", "jobs?", "parts?", "two", "three", "four"].join("|")})\\b`, "i");
/** The most sentences one film asks about: about 3 s each. */
export const DRAW_QUESTIONS = 140;

/** One answer as a drawing in draw-plan's own form, or null. @param {string} answer @param {number} s the sentence's number */
export function drawingAnswer(answer, s) {
  const line = String(answer ?? "").split("\n").map((l) => l.trim()).find(Boolean) ?? "";
  const words = (/** @type {string} */ t) => t.replace(/^["'“”\s]+|["'“”.\s]+$/g, "").trim();
  let m = /^STEPS?\s*:\s*(.+)$/i.exec(line);
  if (m) { const boxes = m[1].split(/\s*(?:>|→|->)\s*/).map(words).filter(Boolean); return boxes.length >= 3 ? { k: "steps", boxes: boxes.slice(0, 4).map((t) => ({ t, s })) } : null; }
  m = /^PARTS?\s*:\s*([^:]+?)\s*:\s*(.+)$/i.exec(line);
  if (m) { const boxes = m[2].split(/\s*;\s*/).map(words).filter(Boolean); return boxes.length >= 2 ? { k: "parts", head: { t: words(m[1]), s }, boxes: boxes.slice(0, 4).map((t) => ({ t, s })) } : null; }
  m = /^(FAILED|WORKED)\s*:\s*(.+)$/i.exec(line);
  if (m) return { k: "safeguard", t: words(m[2]), s, held: /^WORKED$/i.test(m[1]) };
  return null;
}

/**
 * What a small model gets wrong, refused by code before its judge (Surfside fast tests 52975093076 and 52975119284, 31 Dec: it said
 * yes to "Building was built → First residents moved in → For years nothing happened", "Collected → Tested → Reviewed → Built" and
 * "Deterioration → Repairs → Destabilize"): steps are physical things acting on one another, so at least two boxes name a thing, no box
 * is a bare act or starts with "it" or "what", and nothing that only might happen is drawn as a cause.
 * @param {any} d a drawing in draw-plan's form @param {string} said the sentence
 */
export function physicalEnough(d, said) {
  const word = (/** @type {string} */ t) => t.toLowerCase().replace(/[^a-z\s-]/g, " ").split(/\s+/).filter(Boolean);
  const names = (/** @type {string} */ t) => word(t).some((w) => THING.has(w) || THING.has(w.replace(/s$/, "")));
  const bad = (/** @type {string} */ t) => /^(?:it|its|they|them|this|that|these|those|what|which|who|there|he|she)\b/i.test(t.trim()) || (word(t).length === 1 && !names(t));
  if (d.k === "steps") return !/\b(?:might|may|could|would|if)\b/i.test(said) && d.boxes.filter((/** @type {any} */ b) => names(b.t)).length >= 2 && !d.boxes.some((/** @type {any} */ b) => bad(b.t));
  if (d.k === "parts") return !bad(d.head.t) && !d.boxes.some((/** @type {any} */ b) => /^(?:it|they|what|which)\b/i.test(b.t.trim()));
  return true;
}

/** Safeguards near one another as barriers drawings: 2 to 4 within 7 sentences, at least one failed. @param {{ t: string, s: number, held: boolean }[]} list */
export function barriersOf(list) {
  /** @type {any[]} */ const out = [];
  for (let i = 0; i < list.length;) {
    const run = list.filter((x) => x.s >= list[i].s && x.s - list[i].s <= 6).filter((x, j, all) => all.findIndex((y) => y.t.toLowerCase() === x.t.toLowerCase()) === j).slice(0, 4);
    if (run.length >= 2 && run.some((x) => !x.held)) { out.push({ k: "barriers", boxes: run.map((x) => ({ t: x.t, s: x.s, held: x.held })) }); i = list.indexOf(run[run.length - 1]) + 1; } else i += 1;
  }
  return out;
}


/** The voice spells its numbers out, so a digit in the answer was made up by the model or restates one; a search is safer without. @param {string} text @param {string} line */
export function plainPicture(text, line) {
  let t = String(text ?? "").split("\n")[0].replace(/["“”`*|;]/g, "").replace(/\s+/g, " ").trim();
  t = t.replace(/,?\s*\b(?:in|at|on|dated|from|by|since)\s+(?:(?:early|late|mid|january|february|march|april|may|june|july|august|september|october|november|december)\s+)*\d[\d:,./-]*(?:st|nd|rd|th)?(?:\s*(?:am|pm|a\.m\.|p\.m\.))?(?:,?\s*\d{4})?/gi, "");
  const said = new Set(String(line).match(/\d[\d,.]*/g) ?? []);
  t = t.replace(/\s*\b\d[\d,.:]*\b/g, (d) => (said.has(d.trim()) ? d : ""));
  return t.replace(/\s+([,.])/g, "$1").replace(/[\s,.:]+$/, "").slice(0, 160);
}

/** @param {string} t h:mm:ss.s */
const seconds = (t) => t.split(":").reduce((n, x) => n * 60 + Number(x), 0);
const clock = (/** @type {number} */ t) => `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, "0")}:${(t % 60).toFixed(1).padStart(4, "0")}`;

/**
 * @param {{ url: string, fetch?: typeof fetch, minutes?: number, now?: () => number, log?: (line: string) => void, timingFile?: string }} o
 * @returns {{ model: string, call: (req: any) => Promise<{ text: string, stopReason: string, model: string, usage: any }>, limitSeconds: number, save: (file: string) => Promise<void>, load: (file: string) => Promise<number>, stats: { asked: number, reused: number, seconds: number, stages: Record<string, number> } }}
 */
export function ownBrain(o) {
  const base = o.url.replace(/\/+$/, ""), fetcher = o.fetch ?? fetch, now = o.now ?? Date.now;
  const limit = (o.minutes ?? OWN_BRAIN_MINUTES) * 60;
  const stats = { asked: 0, reused: 0, seconds: 0, stages: /** @type {Record<string, number>} */ ({}) };
  // The minutes are the time the model was busy: calls sent together wait for each other, and adding their waits up counted
  // the same minute four times (run 51145296277 stopped its searches after 10 real minutes as if they were 40).
  let open = 0, since = 0;
  const busy = () => stats.seconds + (open ? (now() - since) / 1000 : 0);
  /** @type {Map<string, string>} the director and the scene pictures ask about the same lines: asked once */
  const kept = new Map();
  /** @param {string} system @param {string} user @param {number} max */
  const ask = async (system, user, max) => {
    const k = `${system}\n${user}`, hit = kept.get(k);
    if (hit !== undefined) { stats.reused += 1; return hit; }
    if (busy() > limit) throw Object.assign(new Error(`our own brain used its ${Math.round(limit / 60)} minutes for this film`), { status: 429 });
    if (open++ === 0) since = now();
    const res = await fetcher(`${base}/chat/completions`, {
      method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(180_000),
      body: JSON.stringify({ messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: max, temperature: 0, cache_prompt: true }),
    }).finally(() => { if (--open === 0) stats.seconds += (now() - since) / 1000; });
    if (!res.ok) throw Object.assign(new Error(`our own brain ${res.status} ${(await res.text().catch(() => "")).slice(0, 120)}`), { status: 501 });
    const text = String((/** @type {any} */ (await res.json()))?.choices?.[0]?.message?.content ?? "").trim();
    stats.asked += 1;
    kept.set(k, text);
    return text;
  };
  const about = (/** @type {string} */ brief) => (/The film is about: ([^\n]+?)\.?(?:\s|$)/.exec(brief)?.[1] ?? /^Film: ([^\n]+?)\. World/m.exec(brief)?.[1] ?? "").slice(0, 90);
  const picture = async (/** @type {string} */ brief, /** @type {string} */ line) => plainPicture(await ask(`${PICTURE}${about(brief) ? ` The film is about ${about(brief)}.` : ""}`, line, 36), line);

  /** @type {Record<string, (user: string, stop?: () => boolean) => Promise<string>>} */
  const stages = {
    // The director's beats: one beat a scene, or two short ones; every field left out is filled from the voice's words by the stage.
    async director(user) {
      const [brief] = user.split(/\n\s*\n/);
      const rows = [...user.matchAll(/^(SC\d{4,5}) \| ([\d.]+)-([\d.]+) \| (.*)$/gm)].map((m) => ({ sc: m[1], end: Number(m[3]), start: Number(m[2]), line: m[4] }));
      const out = [];
      for (let i = 0; i < rows.length; i += 1) {
        const a = rows[i], b = rows[i + 1], two = b && b.end - a.start < 9;
        const line = two ? `${a.line} ${b.line}` : a.line;
        if (two) i += 1;
        if (line.trim().split(/\s+/).length < 4) continue;
        out.push(`BEAT | ${a.sc}-${two ? b.sc : a.sc} | VISUAL: ${await picture(brief, line)}`);
      }
      return out.join("\n");
    },
    // The scene lines with their TODO fields filled.
    async scenes(user) {
      const [brief] = user.split(/\n\s*\n/);
      const out = [];
      for (const row of user.split("\n").filter((l) => /SC\d{4,5}/.test(l) && /TODO/.test(l))) {
        const line = /NARR:\s*([^|]*)/.exec(row)?.[1]?.replace(/^["“\s]+|["”\s]+$/g, "") ?? "";
        if (line.split(/\s+/).length < 4) continue;
        const what = await picture(brief, line);
        if (!what) continue;
        const kind = /animated|diagram|drawing|map/i.test(what) ? "R3" : "R2";
        const query = what.replace(/^(?:an?\s+)?(?:archival|aerial|newspaper|report|engineering|animated)?\s*(?:photo(?:graph)?|front page|page|drawing|diagram|map)\s*(?:of|showing|shows|:)?\s*/i, "").split(/\s+/).slice(0, 6).join(" ");
        out.push(row.replace(/ANCHOR: TODO/, `ANCHOR: ${what}`).replace(/SHOTS: TODO/, `SHOTS: (1) ${kind} ${what}`).replace(/SRC: TODO/, `SRC: (1) Q1 "${query}"`).replace(/LOOK: TODO/, "LOOK: natural colour, slow push"));
      }
      return out.join("\n");
    },
    async searches(user, stop) {
      const [brief] = user.split(/\n\s*\n/);
      const out = [];
      for (const m of user.matchAll(/^(SC\d{4,5}-\d+) \| heard: "(.*?)"(?: \| sentence: "(.*)")?$/gm)) {
        if (stop?.()) break;
        const line = m[2].split(/\s+/).length < 5 && m[3] ? m[3] : m[2];
        const qs = (await ask(`${SEARCH}${about(brief) ? ` The film is about ${about(brief)}.` : ""}`, line, 36)).split("\n")[0].split(/\s*;\s*/).map((q) => plainPicture(q, line).toLowerCase()).filter((q) => q && q.split(/\s+/).length <= 5).slice(0, 3);
        if (qs.length) out.push(`${m[1]} | ${qs.join(" ; ")}`);
      }
      return out.join("\n");
    },
    // The drawing plan's first stage: numbered sentences in, {"d": [...]} out (local/draw-plan.mjs PLAN).
    async drawings(user, stop) {
      const rows = [...user.matchAll(/^(\d+)\. (.+)$/gm)].map((m) => ({ s: Number(m[1]), line: m[2] })).filter((r) => r.line.split(/\s+/).length >= 5 && !/\?["”']?$/.test(r.line) && CUE.test(r.line));
      /** @type {any[]} */ const d = []; /** @type {any[]} */ const guards = [];
      for (const r of rows.slice(0, DRAW_QUESTIONS)) {
        if (stop?.()) break;
        const a = drawingAnswer(await ask(DRAW, r.line, 48), r.s);
        // The opening teaser says a line twice: it is drawn once, at its later telling.
        if (a?.k === "safeguard") guards.push(a); else if (a && physicalEnough(a, r.line)) d.push(a);
      }
      for (let i = d.length - 1; i >= 0; i -= 1) {
        const key = JSON.stringify((d[i].boxes ?? []).map((/** @type {any} */ b) => b.t.toLowerCase()));
        if (d.slice(i + 1).some((x) => JSON.stringify((x.boxes ?? []).map((/** @type {any} */ b) => b.t.toLowerCase())) === key)) d.splice(i, 1);
      }
      d.push(...barriersOf(guards));
      return JSON.stringify({ d });
    },
    // The judge: one yes or no a drawing, in words a small model can answer; a yes is on air (draw-plan.mjs ON_AIR), a no is not.
    async judge(user) {
      const v = [];
      for (const m of user.matchAll(/^(\d+)\. VOICE: (.*)\n\s*DRAWING \((steps|parts|barriers)\): (.*)$/gm)) {
        const drawing = m[3] === "barriers" ? m[4].replace(/ ✗/g, " (failed)").replace(/ ✓/g, " (worked)") : m[4];
        const yes = /^\W*yes\b/i.test(await ask(JUDGE_ONE[/** @type {"steps" | "parts" | "barriers"} */ (m[3])], `NARRATION: ${m[2]}\nDIAGRAM: ${drawing}`, 4));
        v.push({ i: Number(m[1]), mark: yes ? 9 : 3, why: yes ? "own brain: true to the voice" : "own brain: not true to the voice" });
      }
      return JSON.stringify({ v });
    },
    // Mending a refused drawing needs the long brief: nothing is mended, the drawing stays out.
    async mend() { return JSON.stringify({ d: [] }); },
    // Transitions and punch-ins, a dozen scenes at a time; the moment of a punch-in is the word's place in the scene.
    async edit(user) {
      const rows = [...user.matchAll(/^(SC\d{4,5}) ([\d:.]+)-([\d:.]+) \([\d.]+ s\) \| NARR: ([^|]*)/gm)].map((m) => ({ sc: m[1], start: seconds(m[2]), end: seconds(m[3]), line: m[4].trim() })).filter((r) => !/^\(wordless\)/.test(r.line));
      const scenes = [];
      for (let i = 0; i < rows.length; i += 12) {
        const part = rows.slice(i, i + 12);
        const text = await ask(EDIT, part.map((r, k) => `${k + 1}. ${r.line.slice(0, 220)}`).join("\n"), 90);
        let last = -2;
        for (const l of text.split("\n")) {
          const m = /^\s*(\d+)[.)]?\s*\|\s*([a-z]+)\s*(?:\|\s*([^|]*))?(?:\|\s*(.*))?$/i.exec(l);
          const k = m ? Number(m[1]) - 1 : -1, r = part[k];
          if (!m || !r || k - last < 2 || !TRANSITIONS.has(m[2].toLowerCase())) continue;
          last = k;
          const words = r.line.split(/\s+/), clean = (/** @type {string} */ w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
          const key = clean(String(m[3] ?? "").trim().split(/\s+/).at(-1) ?? "");
          const at = key ? words.findIndex((w) => clean(w) === key) : -1;
          const t = r.start + ((at + 0.5) / words.length) * (r.end - r.start);
          scenes.push({ scene: r.sc, transition: m[2].toLowerCase(), punchIns: at >= 0 && t > r.start + 0.5 && t < r.end - 0.5 ? [clock(t)] : [], shakes: [], hits: [], why: String(m[4] ?? "").trim().slice(0, 80) });
        }
      }
      return "```json\n" + JSON.stringify({ scenes }) + "\n```";
    },
  };

  return {
    model: OWN_BRAIN,
    stats,
    limitSeconds: limit,
    /** The answers so far, by exact question, for the film's next step (another process). @param {string} file */
    async save(file) { await writeFile(file, JSON.stringify({ model: OWN_BRAIN, answers: [...kept] })).catch(() => {}); },
    /** Answers an earlier step of this film wrote; another model's are not used. @param {string} file @returns {Promise<number>} */
    async load(file) {
      try {
        const saved = JSON.parse(await readFile(file, "utf8"));
        if (saved?.model !== OWN_BRAIN || !Array.isArray(saved.answers)) return 0;
        for (const [k, v] of saved.answers) if (typeof k === "string" && typeof v === "string" && !kept.has(k)) kept.set(k, v);
        return saved.answers.length;
      } catch { return 0; }
    },
    async call(req) {
      const system = flat(req?.system), user = flat(req?.messages?.at(-1)?.content);
      const kind = req?.stage === "V3" ? "director" : req?.stage === "V5" ? "edit"
        : req?.stage === "V4" && /Replace only the TODO fields/.test(system) ? "scenes"
          : req?.stage === "V4" && /search one ; search two/.test(system) ? "searches"
            : req?.stage === "VP" && /graphics editor/.test(system) ? "drawings"
              : req?.stage === "VP" && /chief editor/.test(system) ? "judge"
                : req?.stage === "VP" && /mend drawings/.test(system) ? "mend" : "";
      if (!kind) throw Object.assign(new Error(`our own brain does not do this stage (${req?.stage ?? "?"})`), { status: 501, notMine: true });
      const t = now(), before = stats.asked;
      const text = await stages[kind](user, req?.stop);
      if (!text) throw Object.assign(new Error("our own brain found nothing to answer"), { status: 501 });
      // An empty plan is an answer: the code-made drawings (draw-rules.mjs) then plan the film.
      stats.stages[kind] = (stats.stages[kind] ?? 0) + 1;
      o.log?.(`Own brain: ${kind}, ${stats.asked - before} questions in ${Math.round((now() - t) / 1000)} s.`);
      if (o.timingFile) await appendFile(o.timingFile, JSON.stringify({ kind, asked: stats.asked - before, seconds: (now() - t) / 1000 }) + "\n").catch(() => {});
      return { text, stopReason: "end_turn", model: OWN_BRAIN, usage: {} };
    },
  };
}

/**
 * The outside free brain with our own behind it: an answer the outside brain cannot give (a used-up day, a busy minute that
 * did not end, no key at all) comes from our own. When ours does not do that stage, the first error stands as before.
 * @param {any} outside a Model, or null @param {ReturnType<typeof ownBrain> | null} own
 * @returns {any}
 */
export function withOwnBrain(outside, own) {
  if (!own) return outside;
  const wrapped = outside ? Object.create(outside) : { model: own.model };
  /** The stages our own brain answered, for the film's report. @type {{ stage: string, reason: string }[]} */
  wrapped.ownStages = [];
  wrapped.ownStats = own.stats;
  if (!outside) wrapped.codeStages = [];
  let spent = false;
  wrapped.own = own;
  /** True when our own brain is the one that answers: nothing outside is left to ask. */
  wrapped.ownOnly = () => !outside || spent;
  wrapped.call = async (/** @type {any} */ req) => {
    /** @type {any} */ let first = null;
    if (outside && !spent) {
      try { return await outside.call(req); } catch (e) { first = e; if (first?.daily && !outside.codeStages) spent = true; }
    }
    try {
      const reply = await own.call(req);
      if (first && wrapped.codeStages?.at(-1)?.stage === String(req?.stage ?? "")) wrapped.codeStages.pop(); // answered after all
      wrapped.ownStages.push({ stage: String(req?.stage ?? ""), reason: first ? String(first.message ?? first).slice(0, 160) : outside ? "the outside brains' day is used up" : "no outside brain" });
      return reply;
    } catch (e) {
      if (first) throw first;
      if (outside) throw Object.assign(new Error(`The free brains' day is used up; this stage finishes in code.`), { status: 429 });
      wrapped.codeStages.push({ stage: String(req?.stage ?? ""), reason: String(/** @type {any} */ (e)?.message ?? e).slice(0, 160) });
      throw e;
    }
  };
  return wrapped;
}

/** @param {Record<string, string | undefined>} env @param {{ log?: (line: string) => void }} [o] */
export function ownBrainFromEnv(env = process.env, o = {}) {
  const url = ownBrainUrl(env);
  return url ? ownBrain({ url, minutes: Number(env.ZUPONA_OWN_BRAIN_MINUTES) || OWN_BRAIN_MINUTES, ...o }) : null;
}
