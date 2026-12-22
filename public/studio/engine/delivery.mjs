/**
 * The delivery checklist of every voiceover film (the "no gap" autopilot).
 *
 * The owner's complaint (4 Dec 2026): things the team built did not show up in his videos: no thumbnails, the
 * upload kit stayed in the prep artifact, two of three Shorts failed, the judge was skipped without a word.
 * This module is the one list of what a finished voiceover film must come with, and it says in plain Bangla and
 * English what is missing. A missing extra never blocks the film, and is never hidden: it is listed on the
 * film page and in the report as "missing: ...".
 *
 * Pure (browser + Node + Worker): no disk, no network.
 */
import { msg } from "./messages.mjs";

/** The files a voiceover film may carry beside the MP4, with their type and size limit. One name = one file, so a retry replaces it. */
export const EXTRA_FILES = Object.freeze({
  "thumb-A.jpg": { type: "image/jpeg", max: 4_000_000 },
  "thumb-B.jpg": { type: "image/jpeg", max: 4_000_000 },
  "thumb-C.jpg": { type: "image/jpeg", max: 4_000_000 },
  "thumb-chosen.jpg": { type: "image/jpeg", max: 4_000_000 },
  "thumbnails.json": { type: "application/json; charset=utf-8", max: 100_000 },
  "short-1.mp4": { type: "video/mp4", max: 95_000_000 },
  "short-2.mp4": { type: "video/mp4", max: 95_000_000 },
  "short-3.mp4": { type: "video/mp4", max: 95_000_000 },
  "upload-kit.json": { type: "application/json; charset=utf-8", max: 400_000 },
  "upload-kit.md": { type: "text/markdown; charset=utf-8", max: 400_000 },
  "credits.txt": { type: "text/plain; charset=utf-8", max: 400_000 },
  "packaging.json": { type: "application/json; charset=utf-8", max: 400_000 },
  "film.srt": { type: "application/x-subrip; charset=utf-8", max: 2_000_000 },
  "boss-review.md": { type: "text/markdown; charset=utf-8", max: 400_000 },
  "voice-coach.md": { type: "text/markdown; charset=utf-8", max: 100_000 },
  "voice-coach.json": { type: "application/json; charset=utf-8", max: 100_000 },
  "fact-check.md": { type: "text/markdown; charset=utf-8", max: 400_000 },
  "fact-check.json": { type: "application/json; charset=utf-8", max: 1_000_000 },
  "research-crew.json": { type: "application/json; charset=utf-8", max: 400_000 },
  "delivery.json": { type: "application/json; charset=utf-8", max: 100_000 },
  // BIG-8 part 3: the predicted holding curve every 5 s, and where the film stands against the floor.
  "hold.json": { type: "application/json; charset=utf-8", max: 400_000 },
});

/** @param {unknown} name @returns {name is keyof typeof EXTRA_FILES} */
export const isExtraName = (name) => typeof name === "string" && Object.prototype.hasOwnProperty.call(EXTRA_FILES, name);

/**
 * @typedef {{ thumbnails?: number, thumbnailsChosen?: number, thumbnailChosenReason?: string, kit?: boolean, srt?: boolean, shorts?: number, bossReview?: boolean, crew?: boolean, shotMatch?: boolean, judge?: "ran" | "sheet" | string | null, film?: boolean, gate?: { verdict: string, why?: string } | null, pictureFailures?: number }} Facts
 * @typedef {{ code: string, status: "ok" | "missing" | "warn", message: { code: string, en: string, bn: string } }} Item
 */

/**
 * What a voiceover film must come with, checked against what it really has.
 * @param {Facts} f
 * @returns {{ items: Item[], missing: string[], warnings: string[], ok: boolean, blocked: boolean, line: string, lineBn: string }}
 */
export function deliveryChecklist(f) {
  /** @type {Item[]} */
  const items = [];
  const add = (/** @type {string} */ code, /** @type {"ok" | "missing" | "warn"} */ status, /** @type {Record<string, any>} */ params = {}) => items.push({ code, status, message: msg(`delivery.${code}.${status}`, params) });
  add("film", f.film === false ? "missing" : "ok");
  // The master gate's verdict comes first: a film it blocked is never "everything is here", whatever extras it has.
  const blocked = f.gate?.verdict === "block";
  if (f.gate) add("gate", blocked ? "missing" : "ok", { why: String(f.gate.why ?? "").slice(0, 200) || "no reason was recorded" });
  const th = Number(f.thumbnails ?? 0);
  add("thumbnails", th >= 3 ? "ok" : "missing", { have: th });
  // W5 gate: three thumbnails AND exactly one marked as the chosen best (only checked when the film reports it).
  if (f.thumbnailsChosen !== undefined) add("thumbChosen", Number(f.thumbnailsChosen) === 1 ? "ok" : "missing", { have: Number(f.thumbnailsChosen), why: String(f.thumbnailChosenReason ?? "").slice(0, 200) });
  add("kit", f.kit ? "ok" : "missing");
  add("srt", f.srt ? "ok" : "missing");
  const sh = Number(f.shorts ?? 0);
  add("shorts", sh >= 3 ? "ok" : sh >= 1 ? "warn" : "missing", { have: sh });
  add("bossReview", f.bossReview ? "ok" : "missing");
  add("crew", f.crew ? "ok" : "missing");
  add("shotMatch", f.shotMatch ? "ok" : "missing");
  const pf = Number(f.pictureFailures ?? 0);
  add("pictureFailures", pf === 0 ? "ok" : "warn", { have: pf });
  // The judge: it ran (ok), it read the contact sheet only (warn, said plainly), or it did not run and says why (missing, with the reason).
  const j = f.judge;
  if (j === "ran") add("judge", "ok");
  else if (j === "sheet") add("judge", "warn");
  else add("judge", "missing", { why: typeof j === "string" && j ? j : "no judge answer was recorded" });
  const missing = items.filter((i) => i.status === "missing").map((i) => i.code);
  const warnings = items.filter((i) => i.status === "warn").map((i) => i.code);
  const names = (/** @type {"en" | "bn"} */ l) => items.filter((i) => i.status === "missing").map((i) => msg(`delivery.${i.code}.name`)[l]).join(l === "bn" ? ", " : ", ");
  return {
    items, missing, warnings, ok: missing.length === 0, blocked,
    line: blocked ? `BLOCKED by the master gate${missing.length > 1 ? `; missing: ${names("en")}` : ""}` : missing.length ? `missing: ${names("en")}` : "complete",
    lineBn: blocked ? `মাস্টার গেট ফিল্মটি আটকে দিয়েছে${missing.length > 1 ? `; বাদ পড়েছে: ${names("bn")}` : ""}` : missing.length ? `বাদ পড়েছে: ${names("bn")}` : "সব আছে",
  };
}
