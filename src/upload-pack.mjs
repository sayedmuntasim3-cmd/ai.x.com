/**
 * What the owner's film page shows beside the film: the three thumbnails, the ranked titles, the description,
 * the chapters, the tags, the pinned comment, the .srt, the Shorts, the safety advice, and what is missing.
 *
 * Plain data, kept free of React so it is tested as a unit (src/upload-pack.test.mjs). The kit is the
 * upload-kit.json the film machine wrote (engine/src/upload-kit.mjs) and the Worker serves under
 * /api/voice/:id/extra/upload-kit.json; the links are the film view's `extras`.
 */

import { cleanShortDetails } from "../engine/src/shorts-delivery.mjs";

/** @typedef {{ id: string, name: string, url: string, preview: string }} Thumb */

/**
 * The links the page offers, from the film view's `extras` ({ "thumb-A.jpg": "/api/voice/<id>/extra/thumb-A.jpg?ticket=..." }).
 * @param {Record<string, string> | null | undefined} extras
 * @returns {{ thumbs: Thumb[], shorts: { name: string, n: number, url: string }[], srt: string | null, kit: string | null, files: { name: string, url: string }[] }}
 */
export function packLinks(extras) {
  const e = extras && typeof extras === "object" ? extras : {};
  const url = (/** @type {string} */ name) => (typeof e[name] === "string" ? e[name] : null);
  /** @type {Thumb[]} */
  const thumbs = [];
  for (const k of ["A", "B", "C"]) {
    const name = `thumb-${k}.jpg`;
    const u = url(name);
    if (u) thumbs.push({ id: `TH-${k}`, name, url: u, preview: u + (u.includes("?") ? "&" : "?") + "inline=1" });
  }
  const shorts = [1, 2, 3].map((n) => ({ name: `short-${n}.mp4`, n, url: url(`short-${n}.mp4`) })).filter((s) => s.url).map((s) => ({ name: s.name, n: s.n, url: /** @type {string} */ (s.url) }));
  const files = ["upload-kit.md", "upload-kit.json", "packaging.json", "boss-review.md", "research-crew.json", "delivery.json"].map((name) => ({ name, url: url(name) })).filter((f) => f.url).map((f) => ({ name: f.name, url: /** @type {string} */ (f.url) }));
  return { thumbs, shorts, srt: url("film.srt"), kit: url("upload-kit.json"), files };
}

/**
 * Whether a finished film may still be sent something: the thumbnails and the kit follow the film, and the delivery
 * checklist comes last. A film whose last word is over three hours old gets nothing more.
 * @param {{ status?: string, delivery?: unknown, progress?: { at?: string }[] } | null | undefined} view @param {number} [now]
 */
export function stillArriving(view, now = Date.now()) {
  if (!view || !["done", "awaiting-review", "draft"].includes(String(view.status)) || view.delivery) return false;
  const last = Date.parse(String(view.progress?.at(-1)?.at ?? ""));
  return Number.isFinite(last) && now - last < 3 * 3600_000;
}

/** A safety finding as one plain line: a string, or the text of an object. @param {any} f */
function lineOf(f) {
  if (typeof f === "string") return f;
  return String(f?.advice ?? f?.detail ?? f?.message?.en ?? f?.en ?? f?.text ?? f?.code ?? "").slice(0, 300);
}

/**
 * The kit as the page shows it. Missing parts come back empty, never invented.
 * @param {any} kit
 */
export function packFromKit(kit) {
  const k = kit && typeof kit === "object" ? kit : {};
  const list = (/** @type {any} */ v) => (Array.isArray(v) ? v : []);
  return {
    title: String(k.title ?? ""),
    titles: list(k.titles).map(String).filter(Boolean).slice(0, 10),
    description: String(k.description ?? ""),
    chapters: list(k.chapters).map((/** @type {any} */ c) => ({ stamp: String(c?.stamp ?? ""), title: String(c?.title ?? "") })).filter((c) => c.stamp && c.title),
    tags: list(k.tags).map(String).filter(Boolean),
    hashtags: list(k.hashtags).map(String).filter(Boolean),
    pinnedComment: String(k.pinnedComment ?? ""),
    advice: [...list(k.advice), ...list(k.safety).map(lineOf)].map(lineOf).filter(Boolean).slice(0, 12),
  };
}

/** The chapters as YouTube wants them pasted: "0:00 Title" per line. @param {{ stamp: string, title: string }[]} chapters */
export const chaptersText = (chapters) => chapters.map((c) => `${c.stamp} ${c.title}`).join("\n");

/**
 * What the film still lacks, in the page's language: the line the film machine wrote, and each missing or
 * half-done item with its plain words. An unmeasured film (no delivery list yet) says nothing, never "complete".
 * @param {any} delivery the film view's `delivery`
 * @param {"en" | "bn"} lang
 * @returns {{ known: boolean, ok: boolean, line: string, items: { code: string, status: string, text: string }[] }}
 */
export function packMissing(delivery, lang) {
  if (!delivery || typeof delivery !== "object") return { known: false, ok: false, line: "", items: [] };
  const items = (Array.isArray(delivery.items) ? delivery.items : []).filter((/** @type {any} */ i) => i?.status === "missing" || i?.status === "warn").map((/** @type {any} */ i) => ({ code: String(i.code), status: String(i.status), text: String(lang === "bn" ? i.bn || i.en : i.en || i.bn) }));
  return { known: true, ok: delivery.ok === true, line: String(lang === "bn" ? delivery.lineBn || delivery.line : delivery.line || delivery.lineBn || ""), items };
}

/** New narration Shorts details only. Legacy/Quran records keep their old
 * links. For current records, all planned slots appear even when missing.
 * @param {ReturnType<typeof packLinks>} links
 * @param {any} delivery
 * @param {"en"|"bn"} lang
 */
export function packShortRows(links,delivery,lang){
  const rows=cleanShortDetails(delivery?.shortDetails);
  if(!rows)return null;
  const bn=lang==="bn";
  const say=(/** @type {string} */ en,/** @type {string} */ bangla)=>bn?bangla:en;
  return rows.map((r,i)=>{
    const link=links.shorts.find(s=>s.name===r.name);
    const url=r.state==="delivered"&&link?link.url:null;
    const hasKit=Boolean(r.kit.title&&r.kit.description&&r.kit.hashtags.length);
    const ready=Boolean(url&&r.quality.ready&&hasKit);
    const score=r.quality.score===null?say("Score not measured","স্কোর মাপা হয়নি"):
      `${r.quality.score}/10${r.quality.calibrated?"":say(" (uncalibrated)"," (তুলনামূলক যাচাই বাকি)")}`;
    let reason="";
    if(!url){
      reason=r.state==="render-failed"?say("Short render failed","শর্ট রেন্ডার ব্যর্থ"):
        r.state==="upload-refused"?say("Short upload failed","শর্ট আপলোড ব্যর্থ"):
        say("No current Short file available","এই শর্টের বর্তমান ফাইল নেই");
    }else if(r.quality.reason==="quality-check-failed")reason=say("Required quality checks failed","প্রয়োজনীয় মান যাচাই পাস করেনি");
    else if(r.quality.reason==="below-minimum")reason=say("Score or dimension below the required minimum","স্কোর বা কোনো মান ন্যূনতম সীমার নিচে");
    else if(r.quality.reason==="quality-unmeasured")reason=say("Full quality evidence is missing","সম্পূর্ণ মান যাচাই বাকি");
    else if(r.quality.reason==="calibration-pending")reason=say("Benchmark validation pending","তুলনামূলক মান যাচাই বাকি");
    else if(!r.quality.ready)reason=say("Quality checks have not passed","মান যাচাই পাস করেনি");
    else if(!hasKit)reason=say("Upload title, description or tags missing","আপলোডের শিরোনাম, বিবরণ বা ট্যাগ বাকি");
    const checkGroups=[
      {ids:["opening-pixels","opening-motion-proxy","hook-words","hook-pixels","standalone-voice-hook"],label:say("Opening and hook","শুরু ও হুক")},
      {ids:["setup-turn-payoff","general-audience-review","loop-proxy"],label:say("Story and ending","গল্প ও সমাপ্তি")},
      {ids:["picture-fit-variety","portrait-format","premium-portrait","crop-fallback","subject-bars"],label:say("Pictures and framing","ছবি ও ফ্রেমিং")},
      {ids:["video-stream-coverage","black-intervals","freeze-intervals","dark-flat-flags","source-holds","premium-motion-floor","flash"],label:say("Motion and flash review","মোশন ও আলো যাচাই")},
      {ids:["source-rights-review"],label:say("Source rights review","উৎসের অধিকার যাচাই")},
      {ids:["reference-word-events","phone-safe-pixels"],label:say("Captions","ক্যাপশন")},
      {ids:["audio-stream-coverage","integrated-lufs","true-peak","voice-clarity"],label:say("Sound","সাউন্ড")},
      {ids:["duration","container-span"],label:say("Length","দৈর্ঘ্য")},
    ];
    const issues=checkGroups.filter(g=>g.ids.some(id=>r.quality.failedChecks.includes(id))).map(g=>g.label);
    const coverText=r.kit.coverFrame===null?null:say(`Review video frame at ${(r.kit.coverFrame/30).toFixed(2)}s for the cover`,`কভারের জন্য ভিডিওর ${(r.kit.coverFrame/30).toFixed(2)} সেকেন্ডের ফ্রেম যাচাই করুন`);
    return {...r,n:i+1,url,ready,scoreText:score,reason,issues,coverText,
      statusText:ready?say("Ready","তৈরি"):say("Not ready","তৈরি নয়"),
      reviewText:say("Draft upload text — verify before publishing.","খসড়া আপলোড লেখা — প্রকাশের আগে যাচাই করুন।"),
      missingKitText:say("Upload text incomplete","আপলোডের লেখা অসম্পূর্ণ")};
  });
}
