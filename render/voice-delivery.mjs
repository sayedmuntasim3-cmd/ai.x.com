/**
 * What a voiceover film comes with, gathered, checked and sent (the "no gap" autopilot).
 *
 * After the film is rendered, judged and its Shorts are cut, this reads the run folder (the prep artifact), the
 * out folder (the film artifact) and the shorts folder, then:
 *   1. copies the upload kit, the packaging, the Boss review and the research crew's summary into out/, so the
 *      film artifact carries them (they used to stay in the prep artifact);
 *   2. lists what the film has and what it lacks (engine/src/delivery.mjs), in plain Bangla and English, and
 *      writes out/delivery.json and out/delivery.md; a missing extra never blocks the film and is never hidden;
 *   3. sends every file to the studio by name (PUT /api/voice/:id/extra/:name), so the owner's film page shows
 *      the thumbnails, the titles, the description, the chapters, the .srt and the Shorts.
 *
 *   node render/voice-runner.mjs extras --out out --run run --shorts shorts
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deliveryChecklist, EXTRA_FILES } from "../engine/src/delivery.mjs";
import { cleanShortDetails, makeShortKit, SHORT_IDS } from "../engine/src/shorts-delivery.mjs";

/** @param {string} file */
const readJson = (file) => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; } };
/** @param {string} file */
const has = (file) => existsSync(file) && statSync(file).size > 0;

/** The kit and review files that live in run/ and must also ride in out/. */
const FROM_RUN = ["upload-kit.json", "upload-kit.md", "packaging.json", "boss-review.md", "boss-review.json", "voice-coach.md", "voice-coach.json", "fact-check.md", "fact-check.json", "research-crew.json", "film.srt", "hold.json", "hold-rules.json", "hold-rules.md"];

/**
 * @param {{ out: string, run: string, shorts?: string, exclude?: string[] }} o  exclude: names the studio did not take, left out of the facts
 * @returns {{ files: Record<string, string>, facts: import("../engine/src/delivery.mjs").Facts, shorts: { id: string, name: string, seconds: number | null }[], shortDetails?: ReturnType<typeof cleanShortDetails> }}
 */
export function gatherDelivery(o) {
  mkdirSync(o.out, { recursive: true });
  // 1. Into out/ (the film artifact), never overwriting what the render already wrote there.
  for (const name of FROM_RUN) {
    const from = join(o.run, name);
    const to = join(o.out, name);
    if (has(from) && !has(to)) copyFileSync(from, to);
  }
  /** @type {Record<string, string>} */
  const files = {};
  const take = (/** @type {string} */ name, /** @type {string} */ path) => { if (has(path) && !o.exclude?.includes(name)) files[name] = path; };
  let thumbs = 0;
  for (const k of ["A", "B", "C"]) { take(`thumb-${k}.jpg`, join(o.out, `thumb-${k}.jpg`)); if (files[`thumb-${k}.jpg`]) thumbs += 1; }
  take("thumb-chosen.jpg", join(o.out, "thumb-chosen.jpg"));
  take("thumbnails.json", join(o.out, "thumbnails.json"));
  const thumbRec = readJson(join(o.out, "thumbnails.json"));
  const chosenCount = thumbRec ? (thumbRec.thumbnails ?? []).filter((/** @type {any} */ t) => t.chosen).length : 0;
  for (const name of ["upload-kit.json", "upload-kit.md", "credits.txt", "packaging.json", "boss-review.md", "voice-coach.md", "voice-coach.json", "fact-check.md", "fact-check.json", "research-crew.json", "film.srt", "hold.json"]) take(name, join(o.out, name));
  // The render's own caption track (out/film.srt) is the one that matches the film's timing; the kit's is the fallback (copied above).
  const report = o.shorts ? readJson(join(o.shorts, "shorts.json")) : null;
  const made = report?.kind === "narration" ? [] : (Array.isArray(report?.shorts) ? report.shorts : []).filter((/** @type {any} */ s) => !s.failed && s.file && has(s.file));
  /** @type {{ id: string, name: string, seconds: number | null }[]} */
  const shorts = [];
  /** @type {ReturnType<typeof cleanShortDetails>} */
  let shortDetails = null;
  if (report?.kind === "narration" && o.shorts) {
    const words = readJson(join(o.run, "words.json"));
    const filmKit = readJson(join(o.out, "upload-kit.json"));
    // Stable IDs: a failed or refused slot is never replaced by a later Short.
    const raw = SHORT_IDS.map(id => {
      const matches = (Array.isArray(report.shorts) ? report.shorts : []).filter((/** @type {any} */ s) => s?.id === id);
      const s = matches.length === 1 ? matches[0] : null;
      const name = id + ".mp4";
      const path = join(/** @type {string} */ (o.shorts), name);
      const state = !s ? "not-made" : s.failed ? "render-failed" : !has(path) ? "file-missing" : o.exclude?.includes(name) ? "upload-refused" : "delivered";
      if (state === "delivered") {
        files[name] = path;
        shorts.push({ id, name, seconds: Number.isFinite(s.seconds) ? s.seconds : null });
      }
      return { id, state, seconds: s?.seconds, quality: s?.quality, kit: s ? makeShortKit(s, words, filmKit) : null };
    });
    shortDetails = cleanShortDetails(raw);
  } else for (const [i, s] of made.slice(0, 3).entries()) {
    // Preserve legacy (including Quran) extras behavior unchanged.
    const name = `short-${i + 1}.mp4`;
    if (o.exclude?.includes(name)) continue;
    files[name] = s.file;
    shorts.push({ id: String(s.id), name, seconds: Number.isFinite(s.seconds) ? s.seconds : null });
  }
  // The judge: the full judge ran, or only the contact sheet was read, or it wrote down why it did not run.
  const judgeBase = join(o.out, "film.judge");
  const skipped = readJson(`${judgeBase}.skipped.json`);
  const judge = has(`${judgeBase}.json`) ? "ran" : has(`${judgeBase}.sheet.json`) ? "sheet" : skipped?.why ? String(skipped.why).slice(0, 200) : null;
  const crew = readJson(join(o.out, "research-crew.json"));
  // "verdict" only describes the technical master. Final "status" also
  // includes the critic, motion, word match, hold, retention and sound.
  const gatePath = join(o.out, "film.master-gate.json");
  const master = readJson(gatePath);
  const needsGate = existsSync(gatePath) || (has(join(o.out, "film.mp4")) && has(join(o.out, "film.report.json")));
  const reasons = Array.isArray(master?.blockedBy) ? master.blockedBy : [];
  const failed = Array.isArray(master?.findings) ? master.findings.find((/** @type {any} */ f) => f?.severity === "block") : null;
  const passed = ["pass", "release"].includes(master?.verdict) && !failed && !reasons.length &&
    (master.status === "released" || master.status === undefined);
  const why = failed?.message?.en || failed?.code || reasons.join(", ") || (master?.status === "draft" ? "release.draft" : "master-gate.json");
  const picturesPlan = readJson(join(o.run, "pictures-plan.json"));
  const facts = {
    film: true,
    thumbnails: thumbs,
    // Only films that went through render/thumb-guarantee.mjs (it writes thumbnails.json) are held to "exactly 1 chosen".
    ...(thumbRec ? { thumbnailsChosen: chosenCount, thumbnailChosenReason: String(thumbRec.chosen?.reason ?? "") } : {}),
    kit: Boolean(files["upload-kit.json"]),
    srt: Boolean(files["film.srt"]),
    shorts: shorts.length,
    bossReview: Boolean(files["boss-review.md"]),
    crew: Boolean(crew),
    // The crew's exact queries went into the shot plan, or a shot script matched the film's world: a line that says so exists.
    shotMatch: Boolean(crew && (Number(crew.shotsWithExactQueries) > 0 || picturesPlan?.shotScript)),
    judge,
    gate: needsGate ? { verdict: passed ? "pass" : "block", why: passed ? "" : String(why).split("\n")[0] } : null,
  };
  return { files, facts, shorts, ...(shortDetails ? { shortDetails } : {}) };
}

/**
 * Write the checklist beside the film: out/delivery.json (the studio reads it), out/delivery.md (a person does),
 * and add its "missing: ..." line to the film's report. Never throws.
 * @param {{ out: string, run?: string, facts: import("../engine/src/delivery.mjs").Facts, thumbnails?: any, shorts?: any[], shortDetails?: ReturnType<typeof cleanShortDetails>, log?: (l: string) => void }} o
 */
export function writeDelivery(o) {
  const list = deliveryChecklist(o.facts);
  const shortDetails = cleanShortDetails(o.shortDetails);
  const record = { at: new Date().toISOString(), ok: list.ok, blocked: list.blocked, missing: list.missing, warnings: list.warnings, line: list.line, lineBn: list.lineBn, items: list.items, ...(shortDetails ? { shortDetails } : {}) };
  writeFileSync(join(o.out, "delivery.json"), JSON.stringify(record, null, 1));
  writeFileSync(join(o.out, "delivery.md"), [
    "# Delivery checklist",
    "",
    ...(list.blocked ? ["**BLOCKED: the master gate stopped this film. It is not ready to upload.**  ", "**আটকে আছে: মাস্টার গেট ফিল্মটি থামিয়েছে। এটি আপলোডের জন্য তৈরি নয়।**", ""] : []),
    ...list.items.map((i) => `- [${i.status === "ok" ? "x" : " "}] ${i.status === "ok" ? "" : i.status === "warn" ? "WARN: " : "MISSING: "}${i.message.en}  \n  ${i.message.bn}`),
    "",
    list.blocked ? "**This film is BLOCKED by the master gate: it is not ready to upload.**" : list.ok ? "Everything this film should come with is here." : `${list.line}`,
    list.ok ? "" : list.lineBn,
    ...(shortDetails ? ["", "## Shorts upload kit and quality", ...shortDetails.map(s => `- ${s.id}: ${s.state}; ${s.quality.ready ? "ready" : "NOT READY"}; score ${s.quality.score ?? "unmeasured"}${s.quality.calibrated ? "" : " (uncalibrated)"}; ${s.quality.reason}.`)] : []),
    "",
  ].join("\n"));
  // BIG-6 part 2/3: the pictures against the words, in the checklist a person reads (the audit the voice run
  // made: pictures-plan.json pictures). A film whose lines do not name their pictures says so here.
  const plan = readJson(join(o.run ?? o.out, "pictures-plan.json"));
  const audit = plan?.pictures ?? null;
  if (audit && Number.isFinite(audit.checked) && audit.checked > 0) {
    const md = readFileSync(join(o.out, "delivery.md"), "utf8");
    const share = Math.round((audit.share ?? 0) * 100);
    writeFileSync(join(o.out, "delivery.md"), [md.trimEnd(), "", "## Pictures against the words (BIG-6)", "",
      `- ${audit.matched} of ${audit.checked} lines show a picture that names them (${share} %; the floor is ${Math.round((audit.floor ?? 0.85) * 100)} %).`,
      `- Generic stock: ${Math.round((audit.stockShare ?? 0) * 100)} % of the pictures (the best films' share + 10 points = ${Math.round((audit.stockCeiling ?? 0) * 100)} %).`,
      `- Sources that gave a picture: ${Object.entries(audit.steps ?? {}).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join(", ") || "none"}.`,
      ...(audit.graphics?.length ? [`- ${audit.graphics.length} line(s) carry a designed graphic of their own facts instead of a refused picture.`] : []),
      ""].join("\n"));
  }
  // BIG-8 part 3: the predicted holding curve in the checklist a person reads (hold.json, written by the voice run).
  const hold = readJson(join(o.out, "hold.json")) ?? readJson(join(o.run ?? o.out, "hold.json"));
  if (hold && Array.isArray(hold.points)) {
    const md = readFileSync(join(o.out, "delivery.md"), "utf8");
    const clock = (/** @type {number} */ s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
    const step = Math.max(1, Math.ceil(hold.points.length / 24));
    writeFileSync(join(o.out, "delivery.md"), [md.trimEnd(), "", "## Predicted hold (BIG-8)", "",
      `- 0:30: **${hold.first30}** of 100 still watching (the floor is ${hold.target?.first30 ?? 70}); midpoint: **${hold.midpoint}** (floor ${hold.target?.midpoint ?? 50}) — ${hold.ok ? "above the floor" : "**BELOW THE FLOOR: the release gate blocks this film**"}.`,
      `- Lowest point: ${hold.minimum?.hold ?? hold.min} at ${clock(Number(hold.minimum?.at ?? 0))}; windows losing most: ${(hold.below ?? []).slice(0, 6).map(clock).join(", ") || "none"}.`,
      "- The top films' real retention is private; this is the house floor (7 in 10 at 0:30, half at the middle) and it is replaced by the channel's own numbers after upload.",
      "", "| Time | Predicted still watching | What moved it |", "|---|---|---|",
      ...hold.points.filter((/** @type {any} */ _p, /** @type {number} */ i) => i % step === 0).map((/** @type {any} */ p) => `| ${clock(Number(p.at))} | ${p.hold} | ${(p.events ?? []).slice(0, 4).join(", ") || "nothing new on screen"} |`),
      ""].join("\n"));
  }
  // The film's report names it too: "missing: ..." in the warnings, so a report reader cannot miss a gap.
  const reportFile = join(o.out, "film.report.json");
  const report = readJson(reportFile);
  if (report) {
    report.delivery = { ok: list.ok, missing: list.missing, warnings: list.warnings, line: list.line, lineBn: list.lineBn };
    if (o.thumbnails) report.thumbnails = o.thumbnails;
    if (o.shorts) report.shorts = o.shorts;
    if (shortDetails) report.shortDetails = shortDetails;
    if (!list.ok) report.warnings = [list.line, ...(Array.isArray(report.warnings) ? report.warnings : [])];
    try { writeFileSync(reportFile, JSON.stringify(report, null, 1)); } catch { /* the report is a courtesy copy */ }
  }
  for (const i of list.items.filter((x) => x.status !== "ok")) o.log?.(`${i.status === "missing" ? "missing" : "warning"}: ${i.message.en}`);
  o.log?.(list.ok ? "delivery: complete" : `delivery: ${list.line}`);
  return record;
}

/**
 * Send each gathered file to the studio by name. A file that cannot be sent is listed, never thrown: the film
 * is already delivered.
 * @param {{ site: string, id: string, ticket: string, fetch?: typeof fetch }} c @param {Record<string, string>} files
 * @param {{ log?: (l: string) => void, sleep?: (ms: number) => Promise<void> }} [o]
 * @returns {Promise<{ sent: string[], failed: { name: string, why: string }[] }>}
 */
export async function sendExtras(c, files, o = {}) {
  const get = c.fetch ?? fetch;
  const sleep = o.sleep ?? ((/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms)));
  /** @type {string[]} */
  const sent = [];
  /** @type {{ name: string, why: string }[]} */
  const failed = [];
  // The delivery list goes last: it is the one the film page reads to say what is missing.
  const names = Object.keys(files).filter((n) => n in EXTRA_FILES).sort((a, b) => Number(a === "delivery.json") - Number(b === "delivery.json"));
  for (const name of names) {
    const spec = /** @type {Record<string, { type: string, max: number }>} */ (EXTRA_FILES)[name];
    const bytes = readFileSync(files[name]);
    if (bytes.byteLength > spec.max) { failed.push({ name, why: `${Math.round(bytes.byteLength / 1e6)} MB is over the ${Math.round(spec.max / 1e6)} MB limit` }); continue; }
    let why = "";
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const res = await get(`${c.site}/api/voice/${c.id}/extra/${name}?ticket=${encodeURIComponent(c.ticket)}`, { method: "PUT", headers: { "content-type": spec.type }, body: bytes }).catch((/** @type {any} */ e) => ({ ok: false, status: 0, text: async () => String(e?.message ?? e) }));
      if (res.ok) { why = ""; break; }
      why = `${res.status} ${String(await res.text().catch(() => "")).slice(0, 120)}`;
      if (res.status >= 400 && res.status < 500) break;
      await sleep(2000 * attempt);
    }
    if (why) { failed.push({ name, why }); o.log?.(`could not send ${name}: ${why}`); } else sent.push(name);
  }
  return { sent, failed };
}
