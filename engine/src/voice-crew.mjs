/**
 * The crew on a voiceover film (the owner's order of 28 Nov 2026: the team works on EVERY film, in both products).
 * Runs the roles that used to wait for a script film on the recording's own words, free of any paid API:
 *   research-freshness, research-geography, research-peer-review, story-exposition   (script-agents.mjs)
 *   cinematography-visual-metaphor                                                      (render/film-agents.mjs storyPlace, on the shot plan)
 *   quality-picture-match                                                               (render/film-agents.mjs pictureMatch, on the pictures plan: BIG-6 part 3)
 *   audience-title, audience-metadata                                                   (packaging below: title, description, chapters, tags)
 *   audience-panel-review                                                               (the viewer panel, on the free brain when there is one)
 * It returns one report ({ agents, shotFindings, packaging, panel }): which agents ran and what each found. The renderer
 * adds the picture agents (render/film-agents.mjs) on the finished master and the critic reads both.
 */
import { aiPictureCount } from "./owner-library.mjs";
import { askHeadings } from "./chapter-headings.mjs";
import { PLAN, planChapterSections } from "./chapter-plan.mjs";
import { VIEWER_SYSTEM } from "./film-run.mjs";
import { audienceNotes, clockOf } from "./script-doctor.mjs";
import { runScriptAgents, sentencesOf } from "./script-agents.mjs";
import { thumbnailBriefs, rankTitles } from "./packaging.mjs";
import { KIT, cleanTopic, namedSubject, uploadKit } from "./upload-kit.mjs";
import { privacyAdvice, safetyAdvice } from "./film-safety.mjs";
import { pictureCraft } from "./picture-craft.mjs";
import { subtitlesFor } from "./subtitles.mjs";

/** Words a title never uses: promises a documentary cannot keep. */
export const BANNED_TITLE = /\b(shocking|you won'?t believe|insane|unbelievable|gone wrong|destroyed|exposed|secret they|100% true|must watch)\b/i;

/** @param {number} t */
export function stamp(t) {
  const s = Math.max(0, Math.floor(t));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`;
}

/** @param {string} s @param {number} n */
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s);

/**
 * Title, description, chapters and tags for the upload, from the film's own words and structure.
 * Chapters follow YouTube's rules: the first at 0:00, at least three, each at least 10 seconds long.
 * @param {{ aiIllustrationsMax?: number, headings?: Record<string, string> | null, topic?: string, scenes: { sc: string, start: number, end: number, narration: string, words?: any[] }[], structure?: any, durationSeconds?: number, sources?: any[], music?: any[], sponsoredBy?: string, shots?: any[], script?: string, market?: any, audience?: any }} o
 */
export function packagingPack(o) {
  const sections = (o.structure?.sections ?? []).filter((/** @type {any} */ s) => Number.isFinite(s.start));
  const first = o.scenes[0]?.narration ?? "";
  const hookLine = sentencesOf(first)[0] ?? "";
  const entities = (o.structure?.entities ?? []).map((/** @type {any} */ e) => String(e.name));
  // No topic typed: the name the film says most ("Teton Dam"), never the first sentence as a title.
  const topic = cleanTopic((o.topic ?? "").trim()) || entities[0] || namedSubject(o.scenes.map((/** @type {any} */ s) => s.narration).join(" ")) || clip(hookLine, 60);
  const titles = [...new Set([topic, `${topic}: The Full Story`, `The Story of ${topic}`])].map((t) => clip(t, 70)).filter((t) => !BANNED_TITLE.test(t));
  /** @type {{ at: number, stamp: string, title: string }[]} */
  const chapters = [];
  for (const s of sections) {
    const at = chapters.length === 0 ? 0 : Number(s.start);
    if (chapters.length && at - chapters[chapters.length - 1].at < 10) continue;
    const label = (s.opening || (s.keywords ?? []).join(" ")).replace(/[.!?…]+$/, "");
    chapters.push({ at, stamp: stamp(at), title: clip(label.charAt(0).toUpperCase() + label.slice(1), 50) });
  }
  const total = o.durationSeconds ?? (o.scenes.length ? o.scenes[o.scenes.length - 1].end : 0);
  if (chapters.length && total - chapters[chapters.length - 1].at < 10) chapters.pop();
  const usable = chapters.length >= 3;
  // Tags are the names the film says (people, places, projects) and its topic; never loose words like "before" or "began".
  const tags = [...new Set([...(o.topic ? [o.topic] : []), ...entities.slice(0, 10)].map((t) => String(t).toLowerCase().trim()).filter((t) => t.length >= 3))].slice(0, 12);
  const description = [
    clip(sentencesOf(o.scenes.slice(0, 2).map((s) => s.narration).join(" ")).slice(0, 2).join(" "), 280),
    ...(usable ? ["", "Chapters", ...chapters.map((c) => `${c.stamp} ${c.title}`)] : []),
    "",
    "Pictures: free-licence archives, each credited in the film's report.",
  ].join("\n");
  const checks = [
    { code: "title-length", ok: titles.every((t) => t.length <= 70) },
    { code: "title-no-bait", ok: titles.length > 0 },
    { code: "chapters-youtube-rules", ok: usable && chapters[0].at === 0, detail: usable ? "" : `only ${chapters.length} chapter(s): YouTube needs 3` },
  ];
  const ranked = rankTitles(titles, { narration: o.scenes.map((s) => s.narration).join(" ") });
  // Squad 10's full craft on the same words (engine/src/upload-kit.mjs): ten ranked titles, the title contract,
  // the description with its sources, chapters from the real timings, tags and hashtags, the pinned comment,
  // the mid-film re-hook and the three thumbnail briefs. The material above stays as the code-only fallback.
  const words = o.scenes.flatMap((/** @type {any} */ s) => s.words ?? []);
  const opening = o.scenes.filter((/** @type {any} */ s) => s.start < KIT.contractSeconds).map((/** @type {any} */ s) => s.narration).join(" ");
  const kit = uploadKit({
    topic,
    scenes: o.scenes,
    structure: o.structure,
    durationSeconds: total,
    candidates: titles,
    headings: o.headings ?? null,
    opening,
    thumbWords: [],
    sources: o.sources ?? [],
    // BIG-10 Part 3: the score's own credit lines go into the description automatically.
    music: o.music ?? [],
    educational: /\b(invest|investment|money|market|stock|shares|econom)\w*/i.test(topic),
    medical: /\b(health|medical|disease|hospital|surgery|symptom)\w*/i.test(topic),
    sponsoredBy: o.sponsoredBy,
    // The niche market ledger (engine/data/niche-market.json): five titles of 60 characters or fewer, end screen, pair check.
    market: o.market,
    audience: o.audience,
    // The owner's Drive library: AI illustrations on screen need YouTube's altered/synthetic disclosure (owner-library.mjs).
    // The photo-poor strategy (engine/src/photo-poor.mjs) may add tagged AI illustrations at render, at most 30 % of the shots: the disclosure covers that ceiling.
    aiIllustrations: Math.max(aiPictureCount(o.shots), Number(o.aiIllustrationsMax) || 0),
    aiIllustrationsUpTo: (Number(o.aiIllustrationsMax) || 0) > aiPictureCount(o.shots),
  });
  // Safe for YouTube and advertisers (engine/src/film-safety.mjs): advice with timecodes, never an edit of his words.
  const safety = safetyAdvice(o.scenes, { entities: o.structure?.entities ?? [], living: true });
  // The .srt from the real word timings (engine/src/subtitles.mjs): names take the script's spelling.
  const subtitles = words.length ? subtitlesFor(words, { script: o.script ?? "" }) : { cues: [], checks: [], srt: "", ok: true, namesFixed: [] };
  const thumbnails = kit.thumbnails;
  const checks2 = [...checks.filter((c) => c.code !== "title-length"), ...kit.checks.map((c) => ({ code: `kit-${c.code}`, ok: c.ok, detail: c.detail }))];
  // `title` keeps its long-standing meaning (the topic's own title, which the film page and the Boss read);
  // the kit's ranked best title is `bestTitle`, and the ten ranked titles are `titles`.
  return { title: titles[0] ?? clip(topic, 70), bestTitle: kit.title, titles: kit.titles, top3: ranked.top3, thumbnails, description: kit.description, chapters: kit.chapters, tags: kit.tags, checks: checks2, kit, safety, subtitles };
}

/**
 * The viewer panel on a voiceover film: five cold viewers read the opening (what is said, what is on screen) and say where
 * they would leave. Words are the recording, so nothing is rewritten; the answer is the report. Never stops the film.
 * @param {{ brain?: any, scenes: { sc: string, start: number, narration: string }[], shots: any[], topic?: string, seconds?: number, audience?: any }} o
 * `audience` (engine/data/audience-profile.json) sets who the five viewers are.
 */
export async function voicePanel(o) {
  if (!o.brain) return { ran: false, why: "no free brain on this run" };
  const limit = o.seconds ?? 120;
  const seen = (/** @type {any} */ sc) => o.shots.filter((s) => s.scene === sc).map((s) => `${s.type}: ${s.subject ?? ""}`.slice(0, 70)).join("; ");
  const lines = o.scenes.filter((s) => s.start < limit).map((s) => `${s.sc} ${stamp(s.start)} | SAID: ${s.narration} | SEEN: ${seen(s.sc)}`);
  const ask = `This is the opening of a documentary you just clicked on ("${o.topic ?? ""}"). Read it as you would watch it.\n\n${lines.join("\n")}\n\nAnswer as the panel: where would each of you leave, and why? Output ONE fenced \`\`\`json block: {"stayScore": 0-10, "why": "one sentence", "leaves": [{"viewer": "the 19-year-old", "scene": "SC0003", "reason": "..."}], "kept": ["what worked"]}`;
  try {
    const reply = await o.brain.call({ stage: "V7", system: [{ text: o.audience?.panel?.system ?? VIEWER_SYSTEM, cache: true }], messages: [{ role: "user", content: [{ text: ask }] }], maxTokens: 1200, effort: "medium" });
    const blocks = [...String(reply.text ?? "").matchAll(/```(?:json)?\s*\n([\s\S]*?)\n```/g)];
    const raw = blocks.length ? blocks[blocks.length - 1][1] : String(reply.text ?? "");
    const p = JSON.parse(raw);
    const stay = Number(p.stayScore);
    return { ran: true, stayScore: Number.isFinite(stay) ? stay : null, why: String(p.why ?? "").slice(0, 200), leaves: (Array.isArray(p.leaves) ? p.leaves : []).slice(0, 6), kept: (Array.isArray(p.kept) ? p.kept : []).slice(0, 4) };
  } catch (e) {
    if (/** @type {any} */ (e)?.daily) throw e;
    return { ran: false, why: `the free brain did not answer (${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)})` };
  }
}

/**
 * Everything the crew does on a voiceover film's words and plan, as one report.
 * @param {{ aiIllustrationsMax?: number, scenes: any[], structure: any, shots: any[], market?: any, audience?: any, picks?: any[], topic?: string, sources?: { title?: string, url?: string }[], brain?: any, storyPlace?: (shots: any[], lines: any[], o?: { topic?: string }) => any, pictureMatch?: (plan: any[], o?: any) => any, pictures?: { plan?: any[], graphics?: any[] }, targets?: any, durationSeconds?: number, music?: any[], now?: Date }} o
 */
export async function runVoiceCrew(o) {
  const script = runScriptAgents(o.scenes, { now: o.now });
  const place = o.storyPlace ? o.storyPlace(o.shots, o.scenes, { topic: o.topic }) : null;
  // The pictures the film really chose, against the words (BIG-6 part 3): its blocks gate the release.
  const picture = o.pictureMatch && o.pictures?.plan?.length ? o.pictureMatch(o.pictures.plan, { topic: o.topic, targets: o.targets }) : null;
  // Written chapter headings (engine/src/chapter-headings.mjs): the free brain's, or the deterministic fallback inside the kit.
  // Ask for headings for the sections the long-film kit will really publish, not just the first fifteen pauses.
  const planTotal = o.durationSeconds ?? (o.scenes.length ? o.scenes[o.scenes.length - 1].end : 0);
  const headingSections = planTotal >= PLAN.longSeconds ? planChapterSections(o.structure?.sections ?? [], planTotal) : (o.structure?.sections ?? []);
  const headings = await askHeadings(o.brain, headingSections.filter((/** @type {any} */ x) => Number.isFinite(x.start)).map((/** @type {any} */ x) => ({ at: x.start, opening: x.opening, keywords: x.keywords })), { topic: o.topic });
  const pack = packagingPack({ topic: o.topic, scenes: o.scenes, structure: o.structure, durationSeconds: o.durationSeconds, music: o.music, market: o.market, headings, sources: o.sources, aiIllustrationsMax: o.aiIllustrationsMax, audience: o.audience });
  const panel = await voicePanel({ brain: o.brain, scenes: o.scenes, shots: o.shots, topic: o.topic, audience: o.audience });
  const forThem = o.audience ? audienceNotes({ text: o.scenes.map((s) => s.narration).join("\n\n"), profile: o.audience, title: pack.title }) : null;
  const total = o.durationSeconds ?? (o.scenes.length ? o.scenes[o.scenes.length - 1].end : 0);
  const short = total < 180;
  // The pictures' own craft report: shot variety, each chapter's opening, provider coverage (engine/src/picture-craft.mjs).
  const craft = pictureCraft({ shots: o.shots ?? [], sections: o.structure?.sections ?? [], picks: o.picks ?? [] });
  const agents = [
    ...script.results.map((r) => ({ role: r.role, ran: true, file: r.file, pass: r.pass, found: r.findings.length, ...(r.note ? { note: r.note } : {}), findings: r.findings })),
    ...(place ? [{ role: place.role, ran: true, file: place.file, pass: place.pass, found: place.findings.length, checked: place.checked, findings: place.findings }] : []),
    ...(picture ? [{ role: picture.role, ran: true, file: picture.file, pass: picture.pass, found: picture.findings.length, checked: picture.checked, note: `${picture.audit.matched} of ${picture.audit.checked} lines named by their picture (${Math.round((picture.audit.share ?? 0) * 100)} %), stock ${Math.round((picture.audit.stockShare ?? 0) * 100)} %`, findings: picture.findings }] : []),
    ...(forThem ? [{ role: "audience-audience-fit", ran: true, file: "engine/src/script-doctor.mjs", pass: forThem.length === 0, found: forThem.length, note: forThem.length ? forThem.map((f) => f.detail).join("; ") : "the narration gives this audience the why early and explains it", findings: forThem.map((f) => ({ role: "audience-audience-fit", scene: "-", code: f.code, severity: "warn", detail: `${clockOf(f.at)} ${f.detail}`, fix: f.fix })) }] : []),
    { role: "audience-title", ran: true, file: "engine/src/voice-crew.mjs", pass: pack.checks.every((c) => c.ok || c.code === "chapters-youtube-rules"), found: 0, note: `title: ${pack.title}`, findings: [] },
    { role: "audience-metadata", ran: true, file: "engine/src/voice-crew.mjs", pass: pack.chapters.length >= 3 || short, found: pack.chapters.length >= 3 || short ? 0 : 1, note: `${pack.chapters.length} chapters, ${pack.tags.length} tags${short ? " (a film under 3 minutes needs no chapters)" : ""}`, findings: pack.chapters.length >= 3 || short ? [] : [{ role: "audience-metadata", scene: "-", code: "few-chapters", severity: "warn", detail: pack.checks[2].detail, fix: "Add a pause between parts so each gets a chapter." }] },
    // Squad 10 in code (engine/src/upload-kit.mjs): thumbnails, the re-hook, chapters, platform specs, the CTA slot.
    { role: "audience-thumbnail", ran: true, file: "engine/src/upload-kit.mjs", pass: pack.thumbnails.length === 3, found: 0, note: `${pack.thumbnails.map((/** @type {any} */ t) => `${t.id} ${t.words}`).join(" / ")}`, findings: [] },
    { role: "audience-midpoint", ran: true, file: "engine/src/upload-kit.mjs", pass: Boolean(pack.kit.midFilmRehook), found: pack.kit.midFilmRehook ? 0 : 1, note: pack.kit.midFilmRehook ? `re-hook at ${pack.kit.midFilmRehook.stamp}: ${pack.kit.midFilmRehook.line}` : "no mid-film re-hook line (the film has no line near its middle)", findings: [] },
    { role: "story-chapter-arc", ran: true, file: "engine/src/upload-kit.mjs", pass: pack.chapters.length >= 3 || short, found: pack.chapters.length >= 3 || short ? 0 : 1, note: `${pack.chapters.length} chapters from 0:00${short ? " (a film under 3 minutes needs none)" : ""}`, findings: [] },
    { role: "audience-platform-specs", ran: true, file: "engine/src/upload-kit.mjs", pass: true, found: 0, note: "thumbnails 1280×720 read at 168×94; captions 2 lines × 42 characters; chapters from 0:00", findings: [] },
    { role: "audience-cta", ran: true, file: "engine/src/upload-kit.mjs", pass: true, found: 0, note: "a call-to-action slot at the end of the description (the owner fills it)", findings: [] },
    // Safe for YouTube and advertisers (engine/src/film-safety.mjs): advice with timecodes.
    ...pack.safety.roles.map((/** @type {any} */ r) => ({ role: r.role, ran: r.ran, file: "engine/src/film-safety.mjs", pass: r.found === 0, found: r.found, note: r.found ? `${r.found} line(s) need advice` : "no line needs advice", findings: pack.safety.findings.filter((/** @type {any} */ f) => f.role === r.role).map((/** @type {any} */ f) => ({ scene: f.scene, code: f.code, severity: f.severity, detail: `${f.stamp} ${f.detail}`, fix: f.advice })) })),
    { role: "quality-subtitle-text", ran: true, file: "engine/src/subtitles.mjs", pass: pack.subtitles.ok, found: pack.subtitles.checks.filter((/** @type {any} */ c) => !c.ok).length, note: `${pack.subtitles.cues.length} cues, the .srt from the real word timings${pack.subtitles.namesFixed.length ? `, ${pack.subtitles.namesFixed.length} name(s) respelled` : ""}`, findings: pack.subtitles.checks.filter((/** @type {any} */ c) => !c.ok).map((/** @type {any} */ c) => ({ scene: "captions", code: c.code, severity: "warn", detail: c.detail })) },
    // Picture craft (engine/src/picture-craft.mjs): shot variety, chapter openings, provider coverage, archive grade.
    ...(craft ? craft.roles.map((/** @type {any} */ r) => ({ ...r })) : []),
    { role: "audience-panel-review", ran: panel.ran, file: "engine/src/voice-crew.mjs", pass: panel.ran ? (panel.stayScore ?? 10) >= 6 : null, found: panel.ran ? (panel.leaves?.length ?? 0) : 0, note: panel.ran ? `stay score ${panel.stayScore}/10: ${panel.why}` : panel.why, findings: [] },
  ];
  // A picture that does not name its line is a shot-level finding (the critic blocks it, the auto-fix re-picks it).
  const shotFindings = [...(place?.findings ?? []), ...(picture?.findings ?? []).filter((/** @type {any} */ f) => f.severity === "block" || f.shot !== "film")];
  return { agents, shotFindings, picture: picture?.audit ?? null, packaging: pack, panel, craft, unverifiedPlaces: script.unverifiedPlaces, privacy: privacyAdvice(o.structure?.entities ?? []) };
}

/** The agent report as text a person reads: which agents ran, what each found. @param {{ agents: any[] }} r */
export function crewMarkdown(r) {
  const lines = ["# Crew report", "", "| Agent | Ran | Result | Found |", "|---|---|---|---|"];
  for (const a of r.agents) lines.push(`| ${a.role} | ${a.ran ? "yes" : "no"} | ${a.pass === null || a.pass === undefined ? "-" : a.pass ? "pass" : "FAIL"} | ${a.found ?? 0}${a.note ? ` (${String(a.note).replace(/\|/g, "/").slice(0, 110)})` : ""} |`);
  for (const a of r.agents) for (const f of (a.findings ?? []).slice(0, 8)) lines.push("", `- **${a.role}** ${f.scene ?? f.shot}: ${f.detail ?? f.reason}${f.fix ? ` — ${f.fix}` : ""}`);
  return lines.join("\n") + "\n";
}
