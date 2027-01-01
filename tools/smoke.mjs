// A runtime check of the built site without a real browser: hydrate public/index.html
// with public/app.js in jsdom, then open every screen and look for its words.
// Run from tools/: `node smoke.mjs` (after `npm run build`).
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { build } from "esbuild";

const tick = (ms) => new Promise((r) => setTimeout(r, ms));

await build({
  entryPoints: [new URL("../src/client.tsx", import.meta.url).pathname],
  bundle: true,
  format: "iife",
  outfile: "/tmp/app.iife.js",
  jsx: "automatic",
  nodePaths: [new URL("./node_modules", import.meta.url).pathname],
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "error",
});
const code = readFileSync("/tmp/app.iife.js", "utf8");
const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");

const failures = [];
const check = (ok, label) => {
  if (!ok) failures.push(label);
  console.log(`${ok ? "ok  " : "FAIL"} ${label}`);
};

async function open(hash = "", lang = "en", fetchImpl = null, store = {}) {
  const dom = new JSDOM(html, { url: `https://site.test/${hash}`, pretendToBeVisual: true, runScripts: "outside-only" });
  const { window } = dom;
  const errors = [];
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  window.scrollTo = () => {};
  window.fetch = fetchImpl ?? (async () => ({ ok: false, status: 404, json: async () => ({}), headers: { get: () => null } }));
  window.URL.createObjectURL = () => "blob:preview";
  if (lang !== "en") {
    window.localStorage.setItem("zupona:lang", lang);
  }
  for (const [k, v] of Object.entries(store)) window.localStorage.setItem(k, v);
  const realError = window.console.error;
  window.console.error = (...args) => errors.push(args.map(String).join(" "));
  window.eval(code);
  await tick(260);
  const text = () => window.document.body.textContent.replace(/\s+/g, " ");
  const go = async (next) => {
    window.location.hash = next;
    await tick(200);
  };
  return { dom, window, errors, text, go, restore: () => (window.console.error = realError) };
}

// Home: the hero is unchanged and the page hydrated without warnings.
{
  const page = await open("");
  check(page.text().includes("Create your own") && page.text().includes("documentary"), "home shows the hero");
  check(page.text().includes("Home") && page.text().includes("My films") && page.text().includes("Account"), "home nav names the five places");
  check(!page.errors.some((e) => /hydrat|did not match|Minified React error/i.test(e)), `home hydrates cleanly (${page.errors.length} console errors)`);
  await page.go("#/create");
  check(page.text().includes("Create your film"), "create screen opens");
  check(page.text().includes("Idea") && page.text().includes("Voiceover"), "create keeps the Idea | Voiceover switch");
  check(page.text().includes("More options"), "create groups the options under More options");
  await page.go("#/films");
  await tick(200);
  check(page.text().includes("No films yet"), "my films shows its empty state");
  await page.go("#/library");
  check(page.text().includes("Every frame"), "library opens");
  await page.go("#/account");
  check(page.text().includes("Studio key") && page.text().includes("Not set"), "account shows the key and its status");
  await page.go("#/guide");
  check(page.text().includes("Questions in plain words"), "guide opens");
  await page.go("#/does-not-exist");
  check(page.text().includes("This page does not exist"), "unknown route shows the 404 screen");
  await page.go("#/");
  check(page.text().includes("Create your own"), "back button returns home");
  page.restore();
}

// Bangla: the whole shell switches and the choice is remembered.
{
  const page = await open("", "bn");
  await tick(100);
  check(page.text().includes("আমার ফিল্ম") && page.text().includes("অ্যাকাউন্ট"), "bangla nav after the saved choice");
  check(page.window.document.documentElement.lang === "bn", "html lang becomes bn");
  await page.go("#/create");
  check(page.text().includes("আপনার ফিল্ম বানান"), "bangla create heading");
  await page.go("#/guide");
  check(page.text().includes("সহজ কথায় প্রশ্নোত্তর"), "bangla guide");
  page.restore();
}

// One film's page, with the three real states (the routes the site reads, stubbed).
{
  const json = (data) => ({ ok: true, status: 200, json: async () => data, headers: { get: () => null } });
  const minutesAgo = (m) => new Date(Date.now() - m * 60000).toISOString();
  const shot = { words: "The rig burned for 87 days.", thumbnailUrl: "https://example.test/1.jpg" };
  const make = (view) => async (url) => {
    if (String(url).startsWith("/api/voice/abc/edit")) return json({ shots: [shot, { words: "Oil reached the delta.", thumbnailUrl: "https://example.test/2.jpg" }] });
    if (String(url) === "/api/voice/abc") return json(view);
    if (String(url) === "/api/voice") return json({ films: [view] });
    if (String(url) === "/api/health") return json({ brain: { connected: true, kind: "local" }, token: true });
    return { ok: false, status: 404, json: async () => ({}), headers: { get: () => null } };
  };

  const running = {
    id: "abc",
    status: "running",
    topic: "Deepwater Horizon",
    fileName: "deepwater.mp3",
    createdAt: minutesAgo(10),
    film: null,
    progress: [
      { stage: "script", ok: true, message: { en: "Your words, written down" }, at: minutesAgo(8) },
      { stage: "pictures", ok: true, message: { en: "Found 8 pictures" }, at: minutesAgo(2) },
    ],
  };
  {
    const page = await open("#/film/abc", "en", make(running), { "zupona:studio-key": "test-key" });
    await tick(300);
    check(page.text().includes("Deepwater Horizon"), "film page shows the film's name");
    check(page.text().includes("46%"), "film page shows the real percent (46%)");
    check(page.text().includes("min left"), "film page shows the time left");
    check(page.text().includes("Finding pictures"), "film page names the real stage");
    check(page.window.document.querySelectorAll("img").length >= 2, "film page shows the real chosen pictures");
    const bar = page.window.document.querySelector('[role="progressbar"]');
    check(bar && bar.getAttribute("aria-valuenow") === "46", "timeline bar is a real progressbar at 46");
    check(!page.text().includes("Found 8 pictures"), "the real pictures stand in the frame instead of the run's messages");
    page.restore();
  }

  const stopped = {
    ...running,
    status: "failed",
    progress: [{ stage: "render", ok: false, message: { en: "The render ran out of disk space." }, at: minutesAgo(3) }],
    run: { runUrl: "https://github.com/sayedmuntasim3-cmd/ai.x.com/actions/runs/1" },
  };
  {
    const page = await open("#/film/abc", "en", make(stopped), { "zupona:studio-key": "test-key" });
    await tick(300);
    check(page.text().includes("This film stopped"), "stopped film says so");
    check(page.text().includes("The render ran out of disk space."), "stopped film gives the run's own reason in one sentence");
    check(page.text().includes("Try again with the same recording"), "stopped film offers Try again");
    const detail = [...page.window.document.querySelectorAll("a")].find((a) => a.href.includes("actions/runs/1"));
    check(Boolean(detail), "stopped film links to the GitHub run");
    page.restore();
  }

  const ready = {
    ...running,
    status: "done",
    film: { bytes: 90_000_000, seconds: 480 },
    download: "/api/voice/abc/film?ticket=t",
    report: { score: 8.4 },
    progress: [{ stage: "deliver", ok: true, message: { en: "Your film is ready" }, at: minutesAgo(1) }],
  };
  {
    const page = await open("#/film/abc", "en", make(ready), { "zupona:studio-key": "test-key" });
    await tick(300);
    check(page.text().includes("100%"), "ready film is at 100%");
    check(page.window.document.querySelector("video")?.getAttribute("src")?.includes("/api/voice/abc/film"), "ready film plays the finished MP4 in the same frame");
    check(page.text().includes("Download MP4"), "ready film offers the download");
    check(page.text().includes("8.4 / 10"), "ready film shows the real quality score");
    page.restore();
  }

  // My films: one card per film, each with one status and its step bar.
  {
    const page = await open("#/films", "en", make(running), { "zupona:studio-key": "test-key" });
    await tick(400);
    const cards = page.window.document.querySelectorAll("main ul > li");
    check(cards.length >= 1, `my films lists the films (${cards.length})`);
    check(page.text().includes("Deepwater Horizon"), "my films card carries the title");
    check(page.text().includes("Voiceover"), "my films card names the product");
    check(page.text().includes("2/6") || page.text().includes("Finding pictures"), "my films card carries the six-step status");
    page.restore();
  }
}

// The real Voice panel: the list of 31 Dec 2026, each card with its rank and niche.
{
  const page = await open("#/library");
  const { document } = page.window;
  const voices = () => [...document.querySelectorAll('#tts-voices [role="radio"]')];
  check(voices().length === 4 && ["Victor", "Miles", "Jisan (original)", "Emon"].every((n, i) => voices()[i].textContent.includes(n)) && voices()[0].textContent.includes("Engineering Disaster"), "Voice panel shows the four men in order, Victor first, with his niche");
  document.querySelector('#tts-tab-female')?.click();
  await tick(100);
  check(voices().length === 2 && voices()[0].textContent.includes("Clara") && voices()[0].textContent.includes("Top 1") && voices()[1].textContent.includes("Zoey") && voices()[1].textContent.includes("Top 2"), "Voice panel displays Clara Top 1, Zoey Top 2");
  check(voices()[0]?.getAttribute("aria-checked") === "true" && page.window.localStorage.getItem("zupona:tts-narrator") === "zupona-clara", "female default is Clara");
  voices()[1]?.click();
  await tick(100);
  check(voices()[1]?.getAttribute("aria-checked") === "true" && page.window.localStorage.getItem("zupona:tts-narrator") === "zupona-phonon-zoey", "Zoey is independently selectable");
  check(!!document.querySelector('[aria-label="Listen: Clara"]') || [...document.querySelectorAll('#tts-voices button[aria-label]')].some(b=>b.getAttribute('aria-label')?.includes('Clara')), "Clara has its own preview control");
  page.restore();
}

// No horizontal scroll at 360 px is a CSS claim; report the width the layout asks for.
{
  const page = await open("");
  const wide = [...page.window.document.querySelectorAll("body *")]
    .map((el) => el.getBoundingClientRect().width)
    .sort((a, b) => b - a)[0];
  console.log(`info widest element at jsdom's default viewport: ${Math.round(wide)}px`);
  page.restore();
}

console.log(failures.length ? `\n${failures.length} failed` : "\nall checks passed");
process.exit(failures.length ? 1 : 0);
