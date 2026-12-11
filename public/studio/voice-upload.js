// Voiceover tab: send the chosen recording to the studio's film machines (worker/voice-api.mjs)
// and follow the film. The recording stays private; its words are the script, unchanged.
import { filmRecipe, recipeRows } from "./engine/film-recipe.mjs";
import { say as sayMessage } from "./engine/messages.mjs";
const $ = (s) => document.querySelector(s);
const T = {
  en: { make: "Make the film on the studio's machines", key: "Studio key", up: (p) => `Uploading… ${p}%`, start: "Starting…", noFile: "Choose a recording first.", noKey: "Enter your studio key.", badKey: "That studio key is not right.", surah: "The surah is a number from 1 to 114, or leave it empty and the recording is read for you.", ask: "We could not be sure which passage this is. Please choose the surah.", pick: "Surah (1-114)", cont: "Continue", pickBad: "Choose the surah: a number from 1 to 114.", dl: "Download the film", cap: (e) => `Download captions (.${e})`, review: "A Quran film is never published before a qualified scholar has reviewed it.", stopped: "Stopped", net: "No connection. Try again.", judge: (s) => `Film score: ${s} of 100 against the best films in this niche.`, gap: "Biggest gap", unmeasured: "Some checks could not be measured and are left out of the score.", beside: "Our film beside the best films", judgeTitle: "How it compares" },
  bn: { make: "স্টুডিওর মেশিনে ফিল্ম বানান", key: "স্টুডিও কী", up: (p) => `আপলোড হচ্ছে… ${p}%`, start: "শুরু হচ্ছে…", noFile: "আগে একটি রেকর্ডিং বেছে নিন।", noKey: "স্টুডিও কী দিন।", badKey: "স্টুডিও কী ঠিক নয়।", surah: "সূরা ১ থেকে ১১৪-এর মধ্যে একটি সংখ্যা, অথবা খালি রাখুন—রেকর্ডিং পড়ে সূরাগুলো খুঁজে নেওয়া হবে।", ask: "কোন অংশটি তা নিশ্চিত হওয়া যায়নি। অনুগ্রহ করে সূরাটি বেছে নিন।", pick: "সূরা (১-১১৪)", cont: "এগিয়ে যান", pickBad: "সূরা বেছে নিন: ১ থেকে ১১৪-এর একটি সংখ্যা।", dl: "ফিল্ম ডাউনলোড করুন", cap: (e) => `ক্যাপশন ডাউনলোড (.${e})`, review: "কুরআনের ফিল্ম একজন যোগ্য আলেমের রিভিউ ছাড়া কখনো প্রকাশ হয় না।", stopped: "থেমে গেছে", net: "সংযোগ নেই। আবার চেষ্টা করুন।", judge: (s) => `ফিল্মের স্কোর: এই নিশের সেরা ফিল্মগুলোর তুলনায় ১০০-এর মধ্যে ${s}।`, gap: "সবচেয়ে বড় ঘাটতি", unmeasured: "কিছু পরীক্ষা মাপা যায়নি, তাই সেগুলো স্কোরের বাইরে।", beside: "সেরা ফিল্মগুলোর পাশে আমাদের ফিল্ম", judgeTitle: "তুলনা" },
};
const lang = () => (document.documentElement.lang === "bn" ? "bn" : "en");
const t = (k, ...a) => { const v = T[lang()][k]; return typeof v === "function" ? v(...a) : v; };
const read = (k) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

function init() {
  const form = $("#voice-form");
  if (!form) return;
  // W16: the one winning recipe, shown to the owner (en + bn from messages.mjs); each number says if it was measured in winning films or is our floor.
  const recipeBox = document.createElement("details");
  recipeBox.className = "recipe-table muted small";
  const drawRecipe = () => {
    const L = lang();
    recipeBox.textContent = "";
    const sum = document.createElement("summary");
    sum.textContent = sayMessage({ code: "recipe.title" }, L);
    recipeBox.appendChild(sum);
    const table = document.createElement("table");
    for (const r of recipeRows(filmRecipe())) {
      const tr = document.createElement("tr");
      for (const text of [sayMessage({ code: `recipe.${r.id}` }, L), r.value, sayMessage({ code: r.measured ? "recipe.measured" : "recipe.floor" }, L)]) { const td = document.createElement("td"); td.textContent = text; tr.appendChild(td); }
      table.appendChild(tr);
    }
    recipeBox.appendChild(table);
  };
  drawRecipe();
  new MutationObserver(drawRecipe).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  form.after(recipeBox);
  const box = document.createElement("div");
  box.className = "voice-make";
  box.innerHTML = `<label class="row"><span class="vk-label"></span><input id="vk-key" type="password" autocomplete="current-password"></label><button type="button" class="go" id="vk-go"></button><div id="vk-out" aria-live="polite"></div>`;
  form.appendChild(box);
  const key = $("#vk-key"), go = $("#vk-go"), out = $("#vk-out");
  key.value = read("zupona:studio-key") || read("studio-token");
  const label = () => { box.querySelector(".vk-label").textContent = t("key"); if (!go.disabled) go.textContent = t("make"); };
  new MutationObserver(label).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  label();
  const say = (text, error) => { out.textContent = ""; const p = document.createElement("p"); p.className = error ? "error" : "status"; p.textContent = text; out.appendChild(p); };

  const follow = async (id) => {
    const res = await fetch(`/api/voice/${id}`, { headers: { authorization: `Bearer ${key.value.trim()}` }, cache: "no-store" }).catch(() => null);
    if (!res?.ok) return setTimeout(() => follow(id), 15000);
    const v = await res.json();
    out.textContent = "";
    const ol = document.createElement("ol");
    for (const p of v.progress) { const li = document.createElement("li"); li.textContent = p.message[lang()]; if (!p.ok) li.className = "error"; ol.appendChild(li); }
    out.appendChild(ol);
    if (v.status === "awaiting-review") { const p = document.createElement("p"); p.className = "muted small"; p.textContent = t("review"); out.appendChild(p); }
    // Q4: the locator was not sure, so nothing was rendered; the creator names the surah and the film continues.
    if (v.status === "needs-surah") {
      const wrap = document.createElement("div");
      wrap.className = "voice-ask";
      const ask = document.createElement("p");
      ask.className = "status";
      ask.textContent = t("ask");
      const input = document.createElement("input");
      input.inputMode = "numeric";
      input.setAttribute("aria-label", t("pick"));
      const goOn = document.createElement("button");
      goOn.type = "button";
      goOn.className = "go";
      goOn.textContent = t("cont");
      goOn.addEventListener("click", async () => {
        const n = Number(input.value.replace(/\D/g, "").slice(0, 3));
        if (!(n >= 1 && n <= 114)) return say(t("pickBad"), true);
        goOn.disabled = true;
        const r = await fetch(`/api/voice/${id}/surah`, { method: "POST", headers: { authorization: `Bearer ${key.value.trim()}`, "content-type": "application/json" }, body: JSON.stringify({ surah: n }) }).catch(() => null);
        if (!r?.ok) { goOn.disabled = false; const d = await r?.json().catch(() => ({})); return say(d?.error || t("net"), true); }
        follow(id);
      });
      wrap.append(ask, input, goOn);
      out.appendChild(wrap);
    }
    if (v.download) { const a = document.createElement("a"); a.href = v.download; a.className = "go"; a.textContent = t("dl"); out.appendChild(a); }
    // The film's own caption track, for the YouTube upload: the documentary carries no burned-in subtitles.
    if (v.captions) for (const ext of ["srt", "vtt"]) {
      if (!v.captions[ext]) continue;
      const a = document.createElement("a");
      a.href = v.captions[ext];
      a.className = "go caption-file";
      a.textContent = t("cap", ext);
      out.appendChild(a);
    }
    // The reference judge (D1): our film watched with the winners' own eyes and scored against their medians.
    if (v.judge) {
      const box = document.createElement("section");
      box.className = "judge";
      const head = document.createElement("p");
      head.className = "status";
      head.textContent = `${t("judgeTitle")}: ${t("judge", v.judge.score)}`;
      box.appendChild(head);
      for (const g of (v.judge.gaps ?? []).slice(0, 5)) { const p = document.createElement("p"); p.className = "muted small"; p.textContent = `${t("gap")}: ${g.text?.[lang()] ?? g.id}`; box.appendChild(p); }
      if (v.judge.unmeasured) { const p = document.createElement("p"); p.className = "muted small"; p.textContent = t("unmeasured"); box.appendChild(p); }
      if (v.judge.image) { const a = document.createElement("a"); a.href = v.judge.image; a.className = "go"; a.textContent = t("beside"); box.appendChild(a); }
      out.appendChild(box);
    }
    // W14: the frame judge: the score out of 10 (Ready is 8 or more) and the 3 biggest weaknesses, in the reader's language.
    if (v.frameJudge) {
      const fj = v.frameJudge, bn = lang() === "bn";
      const box = document.createElement("section");
      box.className = "judge frame-judge";
      const head = document.createElement("p");
      head.className = "status";
      const score = fj.score === null || fj.score === undefined ? (bn ? "মাপা যায়নি" : "not measurable") : `${fj.score}/10`;
      head.textContent = `${bn ? "ফ্রেম বিচারক" : "Frame judge"}: ${score} — ${fj.ready ? (bn ? "প্রস্তুত" : "Ready") : (bn ? "প্রস্তুত নয়, ৮ লাগবে" : "not Ready, 8 is the floor")}`;
      box.appendChild(head);
      for (const w of (fj.weaknesses ?? []).slice(0, 3)) { const p = document.createElement("p"); p.className = "muted small"; p.textContent = `${bn ? "দুর্বলতা" : "Weak"}: ${w.text?.[lang()] ?? w.dimension}`; box.appendChild(p); }
      out.appendChild(box);
    }
    if (!["done", "awaiting-review", "failed", "needs-surah"].includes(v.status)) setTimeout(() => follow(id), 10000);
  };
  const last = read("studio-voice-id");
  if (last && key.value) follow(last);

  go.addEventListener("click", async () => {
    const file = $("#file").files[0];
    if (!file) return say(t("noFile"), true);
    const studioKey = key.value.trim();
    if (!studioKey) return say(t("noKey"), true);
    const quran = $("#ctype").value === "quran_recitation";
    // A surah may be left empty: the film machine then reads the recording and finds
    // every surah and ayah itself, across surah boundaries, asking rather than guessing.
    const asked = $("#q-surah").value.trim();
    const surah = Number((asked.match(/^\s*(\d{1,3})\s*$/) || [])[1]);
    if (quran && asked && !(surah >= 1 && surah <= 114)) return say(t("surah"), true);
    go.disabled = true; go.textContent = t("start");
    try {
      const auth = { authorization: `Bearer ${studioKey}` };
      const res = await fetch("/api/voice", { method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify({ fileName: file.name, bytes: file.size, kind: quran ? "quran" : "narration", ...(quran ? { ...(asked ? { surah } : {}), ayat: $("#q-ayat").value.trim(), reciter: $("#q-reciter").value.trim() } : {}) }) });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) return say(t("badKey"), true);
      if (!res.ok) return say(data.error || res.status, true);
      write("zupona:studio-key", studioKey);
      const parts = [];
      for (let n = 1; n <= data.parts; n += 1) {
        let done = null;
        for (let attempt = 1; attempt <= 4 && !done; attempt += 1) {
          const r = await fetch(`/api/voice/${data.id}/parts/${n}`, { method: "PUT", headers: auth, body: file.slice((n - 1) * data.partSize, n * data.partSize) }).catch(() => null);
          if (r?.ok) done = await r.json(); else await new Promise((w) => setTimeout(w, 1500 * attempt));
        }
        if (!done) throw new Error(t("net"));
        parts.push(done);
        go.textContent = t("up", Math.round((n / data.parts) * 100));
      }
      await fetch(`/api/voice/${data.id}/complete`, { method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify({ parts }) });
      write("studio-voice-id", data.id);
      follow(data.id);
    } catch (e) {
      say(e?.message || t("net"), true);
    } finally {
      go.disabled = false; label();
    }
  });
}
init();
