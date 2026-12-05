/**
 * Box 14 (BIG-12 Parts 3-4): the upload prepared and the lessons of an upload, both pure.
 *
 * - uploadPlan(): the exact YouTube `videos.insert` body for a film, PRIVATE or SCHEDULED (publishAt), never public
 *   without the owner's own click; if the owner has not connected a YouTube account with the upload scope the plan says
 *   "needs-oauth" and nothing is prepared to send. The upload itself (resumable PUT) is not in this module.
 * - shortsSchedule(): each Short leads the film by 1-2 days and links to it.
 * - publishingRhythm(): from the channel's own uploads, only once there are 3 or more.
 * - uploadLesson(): at 48 h and 7 days, what the numbers say (title formula, thumbnail concept, where viewers left).
 *   A number that was not measured is null and never shown as a guess; "own channel" entries weigh above other
 *   channels only after 3 films (ownChannelWeight).
 */

export const UPLOAD_SCOPE = "https://www.googleapis.com/auth/youtube.upload";

/**
 * @param {{ kit: { title: string, description: string, tags?: string[], chapters?: { at: number, title: string }[] }, connected: { scopes?: string[] } | null, mode?: "private" | "scheduled", publishAt?: string | null, categoryId?: string, now?: number }} o
 * @returns {{ state: "needs-oauth" | "ready", reason: string, request: null | { part: string, body: { snippet: any, status: any } } }}
 */
export function uploadPlan(o) {
  if (!o.connected || !(o.connected.scopes ?? []).includes(UPLOAD_SCOPE)) {
    return { state: "needs-oauth", reason: "The owner has not connected YouTube with the upload permission, so nothing is prepared to send.", request: null };
  }
  const mode = o.mode === "scheduled" ? "scheduled" : "private";
  if (mode === "scheduled") {
    const at = Date.parse(String(o.publishAt ?? ""));
    if (!Number.isFinite(at) || at < (o.now ?? Date.now()) + 15 * 60_000) return { state: "needs-oauth", reason: "A scheduled upload needs a publish time at least 15 minutes ahead.", request: null };
  }
  const chapters = (o.kit.chapters ?? []).map((c) => `${Math.floor(c.at / 60)}:${String(Math.floor(c.at % 60)).padStart(2, "0")} ${c.title}`).join("\n");
  const description = [o.kit.description, chapters && !/^0:00 /m.test(o.kit.description) ? `\nChapters\n${chapters}` : ""].join("").slice(0, 5000);
  return {
    state: "ready",
    reason: mode === "scheduled" ? `Scheduled for ${new Date(Date.parse(String(o.publishAt))).toISOString()}; private until then.` : "Private: only the owner sees it until he publishes it himself.",
    request: {
      part: "snippet,status",
      body: {
        snippet: { title: o.kit.title.slice(0, 100), description, tags: (o.kit.tags ?? []).slice(0, 15), categoryId: o.categoryId ?? "27", defaultLanguage: "en" },
        // Never "public": a scheduled video is private with publishAt, a private one has no publishAt.
        status: { privacyStatus: "private", selfDeclaredMadeForKids: false, ...(mode === "scheduled" ? { publishAt: new Date(Date.parse(String(o.publishAt))).toISOString() } : {}) },
      },
    },
  };
}

/**
 * Each Short goes out 1-2 days before the film (1 day for the last, 2 for the first).
 * @param {string} filmAt ISO time of the film @param {number} count
 * @returns {{ index: number, publishAt: string, linksTo: "film" }[]}
 */
export function shortsSchedule(filmAt, count) {
  const at = Date.parse(filmAt);
  if (!Number.isFinite(at) || count < 1) return [];
  return Array.from({ length: count }, (_, i) => ({ index: i + 1, publishAt: new Date(at - (count === 1 ? 1 : 2 - i / (count - 1)) * 86_400_000).toISOString(), linksTo: /** @type {const} */ ("film") }));
}

/**
 * A steady rhythm from the channel's own uploads: the median gap in days, only with 3 or more uploads.
 * @param {string[]} uploadedAt ISO times @returns {{ uploads: number, medianGapDays: number | null, advice: string | null }}
 */
export function publishingRhythm(uploadedAt) {
  const t = uploadedAt.map((x) => Date.parse(x)).filter(Number.isFinite).sort((a, b) => a - b);
  if (t.length < 3) return { uploads: t.length, medianGapDays: null, advice: null };
  const gaps = t.slice(1).map((x, i) => (x - t[i]) / 86_400_000).sort((a, b) => a - b);
  const median = Math.round(gaps[Math.floor(gaps.length / 2)] * 10) / 10;
  return { uploads: t.length, medianGapDays: median, advice: `Your own uploads are a median ${median} day(s) apart (${t.length} uploads): keep that gap.` };
}

/** Own-channel lessons weigh above other channels only after 3 films. @param {number} films */
export const ownChannelWeight = (films) => (films >= 3 ? 2 : 1);

/**
 * What an upload taught, from the numbers measured at 48 h or 7 days. Nothing is invented: a missing number is null.
 * @param {{ at: "48h" | "7d", titleFormula?: string | null, thumbnail?: string | null, ctr?: number | null, avgViewSeconds?: number | null, filmSeconds?: number | null, retentionAt30?: number | null, leftAtScenes?: string[] | null }} u
 * @returns {{ at: string, lessons: { code: string, text: string }[], measured: Record<string, number | null> }}
 */
export function uploadLesson(u) {
  const n = (/** @type {any} */ x) => (typeof x === "number" && Number.isFinite(x) ? x : null);
  const ctr = n(u.ctr), avg = n(u.avgViewSeconds), len = n(u.filmSeconds), r30 = n(u.retentionAt30);
  /** @type {{ code: string, text: string }[]} */
  const lessons = [];
  if (ctr !== null && u.titleFormula) lessons.push({ code: "title", text: `Title formula "${u.titleFormula}"${u.thumbnail ? ` with thumbnail "${u.thumbnail}"` : ""} drew a ${ctr}% click rate at ${u.at}.` });
  if (avg !== null && len) lessons.push({ code: "hold", text: `People watched ${Math.round(avg)} s of ${Math.round(len)} s on average (${Math.round((avg / len) * 100)}%) at ${u.at}.` });
  if (r30 !== null) lessons.push({ code: "hook", text: `${r30}% were still watching at 0:30.` });
  if (u.leftAtScenes?.length) lessons.push({ code: "left", text: `Viewers left most at ${u.leftAtScenes.slice(0, 3).join(", ")}.` });
  return { at: u.at, lessons, measured: { ctr, avgViewSeconds: avg, filmSeconds: len, retentionAt30: r30 } };
}
