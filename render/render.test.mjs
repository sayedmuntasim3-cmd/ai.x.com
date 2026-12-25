import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { buildTimeline } from "../engine/src/timeline.mjs";
import { loudnessFix, measureMaster, mediaDuration, partRange, renderFilm, run } from "./render-film.mjs";

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

test("a film renders to MP4 with picture, voice in its slots, captions and a report, and re-renders from cache", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-render-"));
  try {
    // Two-second stock clips stand in for downloads; the 4-second shot loops its clip.
    const clip = join(dir, "clip.mp4");
    await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=s=640x360:r=25:d=2", "-pix_fmt", "yuv420p", clip]);
    const voice1 = join(dir, "SC0001.wav");
    const voice2 = join(dir, "SC0002.wav");
    await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=f=440:d=2", voice1]);
    await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=f=330:d=6", voice2]);
    const m01 = join(dir, "M01.wav");
    await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=f=220:d=3", m01]);
    const amb = join(dir, "SND-AMB-01.wav");
    const hit = join(dir, "SND-FX-05.wav");
    await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "anoisesrc=d=1:a=0.3", amb]);
    await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=f=1200:d=0.2", hit]);
    const md = [
      `**SC0001** | 0:00:00-0:00:04 | C1 | b | E | C01 | NARR: The mill opens at dawn. | W 5/5 | ANCHOR: x | SHOTS: (1) 0:00:00-0:00:04 R3 mill | MOTION: 1.05x push | MUS: M01 in at 0:00:00 | LOOK: L`,
      `**SC0002** | 0:00:04-0:00:08 | C1 | b | E | C01 | NARR: By noon the wheel has stopped for good. | W 8/8 | ANCHOR: x | SHOTS: (1) R3 river; (2) R1 card "1887" | OST: "THE LAST DAY" | MUS: M01 | LOOK: L`,
      `**SC0003** | 0:00:08-0:00:10 | C1 | b | E | — | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R1 cut to black | MUS: M01 drops out with the black | SFX: SND-AMB-01 room tone; SND-FX-05 snip on cut 1; SND-FX-99 missing | LOOK: L`,
    ].join("\n");
    const pick = (/** @type {string} */ scene) => ({ scene, shot: 1, start: 0, end: 4, rung: "R3", description: "", queries: ["q"], status: "found", query: "q", alternates: [], trace: [], pick: { id: scene, source: "pexels", mediaUrl: "https://videos.example/" + scene + ".mp4", previewUrl: null, sourcePageUrl: "https://www.pexels.com/video/" + scene, creator: null, durationSeconds: 2, width: 640, height: 360, licence: { licenseId: "PEXELS", name: "Pexels License", licenseUrl: null, attributionRequired: false, creator: null, sourcePageUrl: "" } } });
    const media = { chapter: "C1", providers: ["pexels"], repeatWindowSeconds: 600, stats: { shots: 2, found: 2, missing: 0, noQuery: 0 }, shots: [pick("SC0001"), pick("SC0002")] };
    const timeline = buildTimeline({ chapters: [{ id: "C1", markdown: md, media: /** @type {any} */ (media) }], width: 320, height: 180, fps: 15 });
    const out = join(dir, "out", "film.mp4");
    /** @type {string[]} */
    const fetched = [];
    const options = { timeline, workDir: join(dir, "work"), outFile: out, voice: { SC0001: voice1, SC0002: voice2 }, music: { M01: m01 }, sfx: { "SND-AMB-01": amb, "SND-FX-05": hit }, fetchClip: async (/** @type {string} */ url) => { fetched.push(url); return clip; }, concurrency: 2 };
    const report = await renderFilm(options);

    assert.ok(Math.abs((await mediaDuration(out)) - 10) < 0.1, "the film is exactly as long as the timeline");
    const streams = (await run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,width,height", "-of", "csv=p=0", out])).trim().split("\n").sort();
    assert.deepEqual(streams, ["audio", "video,320,180"]);
    assert.equal(report.stats.segmentsRendered, 5, "clip in two beats (the hook cuts a 4 s take at 3.2 s), clip, card, black");
    assert.equal(report.voicedScenes, 2);
    assert.ok(report.warnings.some((w) => w.startsWith("SC0002: voice is 6.0 s for a 4.0 s scene")), report.warnings.join("\n"));
    assert.equal(report.licences.length, 2);
    assert.deepEqual(report.musicCues, { scripted: 1, played: 1 });
    assert.deepEqual(timeline.music, [{ cue: "M01", start: 0, end: 8 }], "one cue across two scenes, silent with the black");
    const level = async (/** @type {number} */ from, /** @type {number} */ to) => Number(/mean_volume: (-?[\d.]+) dB/.exec(await new Promise((ok) => { const p = spawnSync("ffmpeg", ["-v", "info", "-ss", String(from), "-t", String(to - from), "-i", out, "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" }); ok(p.stderr); }))?.[1] ?? -99);
    const musicOnly = await level(2.5, 3.5);
    const silent = await level(8.6, 9.6);
    assert.ok(musicOnly > -40, `music plays where nobody speaks (${musicOnly} dB)`);
    assert.ok(silent > -60 && silent < -25, `the black now holds only the scripted room tone and snip, quietly (${silent} dB)`);
    assert.equal(report.soundEffects.played, report.soundEffects.scripted - 1, "only the effect with no file is not played");
    assert.deepEqual(timeline.sfx.filter((e) => e.kind === "bed").map((e) => [e.token, e.scene]), [["AUTO-AMB-WIND", "SC0002"], ["SND-AMB-01", "SC0003"]], "the river sounds like wind; the room tone the script wrote stays");
    assert.ok(report.warnings.some((w) => w.includes("SND-FX-99")), "a missing effect is reported");
    assert.deepEqual(timeline.sfx.filter((e) => e.token.startsWith("SND-")).map((e) => [e.token, e.kind, e.start]), [["SND-AMB-01", "bed", 8], ["SND-FX-05", "hit", 8], ["SND-FX-99", "hit", 8]]);
    assert.match(readFileSync(join(dir, "out", "film.srt"), "utf8"), /^1\n00:00:00,000 --> 00:00:04,000\nThe mill opens at dawn\.\n/);
    assert.ok(existsSync(join(dir, "out", "film.report.json")));
    assert.ok(report.master && report.master.integratedLufs !== null && report.master.truePeakDbtp !== null, "the master's loudness is measured, not assumed");
    assert.ok(Math.abs(/** @type {number} */ (report.master.integratedLufs) + 14) <= 1, `the master is -14 LUFS within 1 LU (${report.master.integratedLufs})`);
    assert.ok(/** @type {number} */ (report.master.truePeakDbtp) <= -1, `true peak at or below -1 dBTP (${report.master.truePeakDbtp})`);
    assert.equal(report.master.black.length, 1, "the scripted black is measured");
    assert.ok(!report.warnings.some((w) => w.startsWith("Black picture")), "scripted black is not a defect");

    // W8: every picture is read for the cut's brightness, and a render from the cache reports the same readings.
    const read = (/** @type {any} */ r) => (r.stats.exposure ?? []).map((/** @type {any} */ e) => `${e.id}@${e.at}:${e.luma}`).sort();
    assert.ok(read(report).length >= 1, `the pictures' mid-tones are read (${JSON.stringify(report.stats.exposure)})`);
    const again = await renderFilm(options);
    assert.deepEqual(read(again), read(report), "a shot reused from the cache keeps its exposure reading");
    assert.equal(again.stats.segmentsRendered, 0, "a second render reuses every segment");
    assert.equal(again.stats.audioRendered, 0);
    assert.equal(readdirSync(join(dir, "work", "segments")).length, 5);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("run files are read from the film API the same way as from a folder", async () => {
  const { createServer } = await import("node:http");
  const { loadRunFiles } = await import("./render-film.mjs");
  const usa = new URL("../productions/ramesh-babu/USA/", import.meta.url);
  const id = "11111111-2222-3333-4444-555555555555";
  /** @type {string[]} */
  const asked = [];
  const server = createServer((req, res) => {
    asked.push(String(req.url));
    const m = new RegExp(`^/api/films/${id}/files/([a-z0-9.-]+)$`, "i").exec(String(req.url));
    const file = m ? new URL(m[1], usa) : null;
    if (!file || !existsSync(file)) { res.writeHead(404).end("{}"); return; }
    res.writeHead(200).end(readFileSync(file));
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(null)));
  try {
    const port = /** @type {import("node:net").AddressInfo} */ (server.address()).port;
    const fromApi = await loadRunFiles({ api: `http://127.0.0.1:${port}`, id });
    const fromDir = await loadRunFiles({ dir: new URL(".", usa).pathname });
    assert.equal(fromApi.length, 6);
    assert.deepEqual(fromApi, fromDir);
    assert.ok(asked.includes(`/api/films/${id}/files/media-C1.json`), "footage picks are asked for too");
  } finally {
    server.close();
  }
});

test("the three S7 thumbnail briefs become 1280×720 JPEGs from the named scene's clip", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const { renderThumbnails, thumbnailBriefs } = await import("./thumbnails.mjs");
  const briefs = thumbnailBriefs(readFileSync(new URL("../productions/ramesh-babu/USA/s7.md", import.meta.url), "utf8"));
  assert.deepEqual(briefs.map((b) => [b.id, b.words, b.scenes]), [["TH-A", "HE KEPT THIS", ["SC0227"]], ["TH-B", "PLUS TAX", ["SC0204"]], ["TH-C", "1 DAY =", ["SC0221", "SC0225"]]]);
  const dir = mkdtempSync(join(tmpdir(), "zupona-thumb-"));
  try {
    const clip = join(dir, "clip.mp4");
    await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=1920x1080:r=25:d=3", "-pix_fmt", "yuv420p", clip]);
    const seg = (/** @type {string} */ scene, /** @type {string} */ url) => ({ id: scene + "-1", scene, shot: 1, start: 0, end: 4, frames: 120, type: "clip", url, sourcePageUrl: null, licence: null, motion: "none", text: "", title: "", chip: "", brief: "" });
    const timeline = /** @type {any} */ ({ video: [seg("SC0001", "https://v/1"), seg("SC0227", "https://v/227"), seg("SC0300", "https://v/300")] });
    /** @type {string[]} */
    const fetched = [];
    const thumbs = await renderThumbnails({ briefs, timeline, fetchClip: async (url) => { fetched.push(url); return clip; }, outBase: join(dir, "film"), font: ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"].find((f) => existsSync(f)) });
    assert.equal(thumbs[0].frameFrom, "SC0227", "TH-A uses the scene it names");
    assert.equal(new Set(thumbs.map((t) => t.frameFrom)).size, 3, "each thumbnail uses a different clip");
    for (const t of thumbs) {
      assert.ok(t.bytes > 10000 && t.bytes < 2 * 1024 * 1024, `${t.id} is under YouTube's 2 MB limit`);
      assert.equal((await run("ffprobe", ["-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", t.file])).trim(), "1280,720");
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the S7 Shorts and Facebook cut are read and cut vertical with hook and captions", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const { cutBriefs, captionsFor, renderCuts } = await import("./cuts.mjs");
  const briefs = cutBriefs(readFileSync(new URL("../productions/ramesh-babu/USA/s7.md", import.meta.url), "utf8"));
  assert.deepEqual(briefs.map((b) => [b.id, b.start, b.end, `${b.width}x${b.height}`]), [["SH-01", 0, 58, "1080x1920"], ["SH-02", 2230, 2270, "1080x1920"], ["SH-03", 225, 275, "1080x1920"], ["FB-01", 2150, 2240, "1080x1350"]]);
  assert.equal(briefs[0].hook, "He bought a Rolls-Royce. He still cuts hair.");
  assert.deepEqual(captionsFor([{ start: 0, end: 2, text: "a" }, { start: 2, end: 5, text: "b" }, { start: 9, end: 10, text: "c" }], 3, 8), [{ start: 0, end: 2, text: "b" }]);
  const dir = mkdtempSync(join(tmpdir(), "zupona-cuts-"));
  try {
    const film = join(dir, "film.mp4");
    await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=640x360:r=30:d=6", "-f", "lavfi", "-i", "sine=d=6", "-shortest", "-pix_fmt", "yuv420p", "-c:a", "aac", film]);
    const cuts = await renderCuts({ film, briefs: [{ ...briefs[0], start: 1, end: 4 }, { ...briefs[3], start: 2, end: 5 }], captions: [{ start: 0, end: 6, text: "Its buyer cuts hair." }], outBase: join(dir, "film"), font: ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"].find((f) => existsSync(f)) });
    for (const [c, size] of [[cuts[0], "1080,1920"], [cuts[1], "1080,1350"]]) {
      assert.equal((await run("ffprobe", ["-v", "error", "-select_streams", "v", "-show_entries", "stream=width,height", "-of", "csv=p=0", c.file])).trim(), size);
      assert.ok(Math.abs((await mediaDuration(c.file)) - 3) < 0.15, `${c.id} is the brief's length`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("counter cards run up to quantities, never to years, ranges or decimals", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const { counterParts } = await import("./render-film.mjs");
  assert.deepEqual(counterParts("$20,000 a year"), { before: "$", value: 20000, after: " a year" });
  assert.deepEqual(counterParts("400 cars"), { before: "", value: 400, after: " cars" });
  for (const t of ["Year 2011", "500–750 haircuts", "1.5 million", "no number", "June 5th, 1976", "50% off"].slice(0, 5)) assert.equal(counterParts(t), null, t);
  assert.deepEqual(counterParts("50% more"), { before: "", value: 50, after: "\\% more" }, "a literal % is escaped for drawtext (a backslash; %% is not an escape there)");
  const md = `**SC0001** | 0:00:00-0:00:03 | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R1 card | FX: FX-COUNTER | OST: "$20,000 a year" | LOOK: L`;
  const timeline = buildTimeline({ chapters: [{ id: "C1", markdown: md }], width: 320, height: 180, fps: 10 });
  assert.equal(timeline.video[0].counter, true);
  const dir = mkdtempSync(join(tmpdir(), "zupona-counter-"));
  try {
    const out = join(dir, "c.mp4");
    await renderFilm({ timeline, workDir: join(dir, "w"), outFile: out });
    assert.ok(Math.abs((await mediaDuration(out)) - 3) < 0.15);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("2.39:1 bars only when asked for (ZUPONA_BARS=on): by default a picture fills the frame", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-look-"));
  try {
    const clip = join(dir, "clip.mp4");
    await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=white:s=640x360:r=10:d=3", "-pix_fmt", "yuv420p", clip]);
    const md = `**SC0001** | 0:00:00-0:00:02 | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R3 street | LOOK: L`;
    const media = { shots: [{ scene: "SC0001", shot: 1, status: "found", pick: { mediaUrl: "https://v/1", sourcePageUrl: "p", durationSeconds: 3, licence: { name: "Pexels License" } } }] };
    /** @param {string} look */
    const topBand = async (look) => {
      const timeline = buildTimeline({ chapters: [{ id: "C1", markdown: md, media: /** @type {any} */ (media) }], width: 320, height: 180, fps: 10, look: /** @type {any} */ (look) });
      const out = join(dir, `${look}.mp4`);
      await renderFilm({ timeline, workDir: join(dir, "w"), outFile: out, fetchClip: async () => clip });
      const p = spawnSync("ffmpeg", ["-v", "info", "-ss", "1", "-i", out, "-frames:v", "1", "-vf", "crop=iw:8:0:0,signalstats,metadata=print:key=lavfi.signalstats.YAVG", "-f", "null", "-"], { encoding: "utf8" });
      return Number(/YAVG=([\d.]+)/.exec(p.stderr)?.[1] ?? -1);
    };
    const full = await topBand("cinematic");
    assert.ok(full > 80, `no bars by default, even in the cinematic look (${full})`);
    rmSync(join(dir, "w"), { recursive: true, force: true });
    process.env.ZUPONA_BARS = "on";
    const cinematic = await topBand("cinematic");
    const documentary = await topBand("documentary");
    assert.ok(cinematic >= 0 && cinematic < 25, `the top band is black in the cinematic look (${cinematic})`);
    assert.ok(documentary > 150, `the picture reaches the top in the documentary look (${documentary})`);
  } finally {
    delete process.env.ZUPONA_BARS;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Shorts captions light up the word being spoken (ASS), shifted to the cut's own clock", async () => {
  const { captionsFor, toAss } = await import("./cuts.mjs");
  const captions = [{ start: 9, end: 12, text: "He still cuts hair.", words: [{ text: "He", start: 9, end: 9.3 }, { text: "still", start: 9.4, end: 9.9 }, { text: "cuts", start: 10, end: 10.5 }, { text: "hair.", start: 10.6, end: 11.2 }] }];
  const own = captionsFor(captions, 8, 11);
  assert.deepEqual(own[0].words?.map((w) => [w.text, w.start]), [["He", 1], ["still", 1.4], ["cuts", 2], ["hair.", 2.6]]);
  assert.equal(own[0].end, 3, "the line is cut at the end of the Short");
  const ass = toAss(own, { width: 1080, height: 1920 });
  assert.match(ass, /PlayResX: 1080\nPlayResY: 1920/);
  assert.match(ass, /Dialogue: 0,0:00:01\.40,0:00:02\.00,Cap,,0,0,0,,He \{\\c&H0000D7FF&\}still\{\\c&H00FFFFFF&\} cuts hair\./);
  assert.equal((ass.match(/^Dialogue:/gm) ?? []).length, 4, "one event per word");
  assert.doesNotMatch(toAss([{ start: 0, end: 1, text: "a {\\b1}b" }], { width: 1080, height: 1920 }), /\{\\b1\}/, "override codes in the text are neutralised");
});

test("an archive photograph moves like footage: framed over its own blur, pushed, pulled or panned", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-still-"));
  try {
    const photo = join(dir, "portrait.jpg");
    // A tall picture with detail, so a move shows up between the first and last frame.
    await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=600x900:d=1", "-frames:v", "1", photo]);
    const md = "**SC0001** | 0:00:00-0:00:03 | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R2 the launch pad, 1969 | SRC: Commons · Q1 \"launch pad\" | LOOK: L";
    const media = { chapter: "C1", shots: [{ scene: "SC0001", shot: 1, status: "found", pick: { id: "wikimedia:1", source: "wikimedia", kind: "image", mediaUrl: "https://upload.wikimedia.org/x/1920px-pad.jpg", sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Pad.jpg", durationSeconds: null, licence: { licenseId: "PUBLIC-DOMAIN", name: "Commons public-domain file" } } }] };
    const timeline = buildTimeline({ chapters: [{ id: "C1", markdown: md, media }], width: 320, height: 180, fps: 10 });
    assert.equal(timeline.video[0].still, true);
    assert.equal(timeline.video[0].motion, "push");
    const out = join(dir, "still.mp4");
    const report = await renderFilm({ timeline, workDir: join(dir, "w"), outFile: out, fetchClip: async () => photo });
    assert.equal(report.stats.clipsFailed, 0);
    assert.ok(Math.abs((await mediaDuration(out)) - 3) < 0.15);
    const frameAt = (/** @type {number} */ s) => spawnSync("ffmpeg", ["-v", "error", "-ss", String(s), "-i", out, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "gray", "-"]).stdout;
    const first = frameAt(0.1);
    const last = frameAt(2.8);
    let diff = 0;
    for (let k = 0; k < first.length; k += 1) diff += Math.abs(first[k] - last[k]);
    assert.ok(first.length > 0 && diff / first.length > 2, `the picture moves (${(diff / first.length).toFixed(1)})`);
    assert.ok(!report.warnings.some((w) => w.startsWith("Black picture")), report.warnings.join("\n"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("kinetic type rises in line by line; a landscape photo keeps the Ken Burns move", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-kinetic-"));
  try {
    const wide = join(dir, "wide.jpg");
    await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1200x700:d=1", "-frames:v", "1", wide]);
    const md = [
      "**SC0001** | 0:00:00-0:00:03 | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R1 kinetic card \"THE TAX AFTER IT NEARLY BROKE HIM, HE SAID\" | FX: FX-KINETIC | LOOK: L",
      "**SC0002** | 0:00:03-0:00:06 | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R2 the harbour, 1920 | SRC: Commons · Q1 \"harbour 1920\" | LOOK: L",
    ].join("\n");
    const media = { chapter: "C1", shots: [{ scene: "SC0002", shot: 1, status: "found", pick: { id: "w:2", source: "wikimedia", kind: "image", mediaUrl: "https://upload.wikimedia.org/x/harbour.jpg", sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Harbour.jpg", durationSeconds: null, licence: { licenseId: "PUBLIC-DOMAIN", name: "PD" } } }] };
    const timeline = buildTimeline({ chapters: [{ id: "C1", markdown: md, media }], width: 320, height: 180, fps: 10 });
    assert.equal(timeline.video[0].kinetic, true);
    const out = join(dir, "k.mp4");
    // The ffmpeg card is measured here, so the designed-graphic browser is kept out of it (M4 draws its own page).
    const report = await renderFilm({ timeline, workDir: join(dir, "w"), outFile: out, fetchClip: async () => wide, graphics: false });
    assert.equal(report.stats.clipsFailed, 0, report.warnings.join("\n"));
    const bright = (/** @type {number} */ s) => { const f = spawnSync("ffmpeg", ["-v", "error", "-ss", String(s), "-i", out, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "gray", "-"]).stdout; let n = 0; for (const b of f) if (b > 160) n += 1; return n; };
    const early = bright(0.2);
    const late = bright(1.8);
    assert.ok(late > early * 1.4, `more lines are on screen later (${early} -> ${late})`);
    const frameAt = (/** @type {number} */ s) => spawnSync("ffmpeg", ["-v", "error", "-ss", String(s), "-i", out, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "gray", "-"]).stdout;
    const a = frameAt(3.2);
    const b = frameAt(5.8);
    let diff = 0;
    for (let k = 0; k < a.length; k += 1) diff += Math.abs(a[k] - b[k]);
    assert.ok(diff / a.length > 2, "the landscape photo moves");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a whip pan moves from the last frame of the shot before; the film keeps its exact length", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-whip-"));
  try {
    const md = [
      "**SC0001** | 0:00:00-0:00:02 | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R1 card \"BEFORE\" | LOOK: L",
      "**SC0002** | 0:00:02-0:00:04 | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R1 card \"AFTER\" | TRANS: whip pan | LOOK: L",
      "**SC0003** | 0:00:04-0:00:06 | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R1 card \"FLASH\" | TRANS: white flash | LOOK: L",
    ].join("\n");
    const timeline = buildTimeline({ chapters: [{ id: "C1", markdown: md }], width: 320, height: 180, fps: 10 });
    const out = join(dir, "t.mp4");
    const report = await renderFilm({ timeline, workDir: join(dir, "w"), outFile: out });
    assert.equal(report.stats.transitions, 1);
    assert.ok(Math.abs((await mediaDuration(out)) - 6) < 0.15, "a transition never shifts the clock");
    const mean = (/** @type {number} */ s) => { const f = spawnSync("ffmpeg", ["-v", "error", "-ss", String(s), "-i", out, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "gray", "-"]).stdout; let n = 0; for (const b of f) n += b; return n / f.length; };
    assert.ok(mean(4.02) > 120, `the flash starts white (${mean(4.02).toFixed(0)})`);
    assert.ok(mean(5) < 60, "and settles into the card");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the Edit Director's moves are drawn: a punch-in holds, a shake jitters and settles, a glitch tears the colour", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-moves-"));
  try {
    const md = [
      "**SC0001** | 0:00:00-0:00:03 | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R1 card \"PUNCH\" | LOOK: L",
      "**SC0002** | 0:00:03-0:00:06 | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R1 card \"GLITCH\" | TRANS: glitch | LOOK: L",
    ].join("\n");
    const edit = { chapter: "C1", by: /** @type {const} */ ("edit-director"), problems: [], scenes: [{ scene: "SC0001", punchIns: [1], shakes: [2], hits: [] }] };
    const timeline = buildTimeline({ chapters: [{ id: "C1", markdown: md, edit }], width: 320, height: 180, fps: 10 });
    assert.equal(timeline.video[1].transition, "glitch", "the script's word becomes a glitch");
    const out = join(dir, "t.mp4");
    const report = await renderFilm({ timeline, workDir: join(dir, "w"), outFile: out });
    assert.deepEqual(report.stats.edit, { punchIns: 1, shakes: 1, glitches: 1 });
    assert.ok(Math.abs((await mediaDuration(out)) - 6) < 0.15, "the moves never shift the clock");
    const frame = (/** @type {number} */ s, fmt = "gray") => spawnSync("ffmpeg", ["-v", "error", "-ss", String(s), "-i", out, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", fmt, "-"]).stdout;
    const diff = (/** @type {Buffer} */ a, /** @type {Buffer} */ b) => { let n = 0; for (let i = 0; i < a.length; i += 1) n += Math.abs(a[i] - b[i]); return n / a.length; };
    // The card's word is bright on dark: punched in, more of the frame is lit.
    const lit = (/** @type {Buffer} */ f) => f.filter((b) => b > 128).length;
    assert.ok(lit(frame(1.5)) > lit(frame(0.5)) * 1.15, `the punch-in enlarges the picture (${lit(frame(0.5))} -> ${lit(frame(1.5))} lit pixels)`);
    assert.ok(lit(frame(2.9)) > lit(frame(0.5)) * 1.15, "and holds to the end of the shot");
    assert.ok(diff(frame(2.1), frame(1.9)) > 1, "the shake moves the frame");
    assert.ok(diff(frame(2.8), frame(2.7)) < 0.5, "and settles");
    // The glitch: colour channels pulled apart for the first frames of the shot, then the clean card.
    const tear = (/** @type {Buffer} */ f) => { let n = 0; for (let i = 0; i < f.length; i += 3) n += Math.abs(f[i] - f[i + 2]); return n / (f.length / 3); };
    assert.ok(tear(frame(3.05, "rgb24")) > tear(frame(4.5, "rgb24")) + 2, `the glitch tears the colour (${tear(frame(3.05, "rgb24")).toFixed(1)} vs ${tear(frame(4.5, "rgb24")).toFixed(1)})`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("motion graphics: a bar chart grows from the shot's own numbers, a highlighter sweeps only the marked words", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-mograph-"));
  try {
    const md = [
      "**SC0001** | 0:00:00-0:00:03 | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R1 FX-CHART \"Revenue\" 2019: 1; 2020: 4 | FX: FX-CHART | LOOK: L",
      "**SC0002** | 0:00:03-0:00:06 | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R1 FX-PAPER record, highlight \"guilty\" | FX: FX-PAPER | OST: \"Found guilty\" | LOOK: L",
    ].join("\n");
    const timeline = buildTimeline({ chapters: [{ id: "C1", markdown: md }], width: 320, height: 180, fps: 10 });
    assert.deepEqual(timeline.video[0].chart?.bars.map((b) => b.value), [1, 4]);
    assert.equal(timeline.video[1].highlight, "guilty");
    const out = join(dir, "t.mp4");
    // A chart and a highlighter are the ffmpeg drawing (from-shot.mjs keeps them off the templates).
    await renderFilm({ timeline, workDir: join(dir, "w"), outFile: out, graphics: false });
    const row = (/** @type {number} */ s, /** @type {number} */ y) => [...spawnSync("ffmpeg", ["-v", "error", "-ss", String(s), "-i", out, "-vf", `crop=320:2:0:${y}`, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]).stdout.subarray(0, 320 * 3)];
    // The taller bar (2020) stands in the right half; at 0.1 s nothing has grown yet, by 2.5 s it is up.
    const gold = (/** @type {number[]} */ r) => { let n = 0; for (let i = 0; i < r.length; i += 3) if (r[i] > 180 && r[i + 1] > 130 && r[i + 2] < 120) n += 1; return n; };
    assert.equal(gold(row(0.1, 100)), 0, "bars start at the baseline");
    assert.ok(gold(row(2.5, 100)) > 20, `the bar has grown (${gold(row(2.5, 100))} gold pixels)`);
    // The marker band sits behind "guilty" only: the right part of the line, not "Found".
    const yellow = (/** @type {number[]} */ r, /** @type {number} */ from, /** @type {number} */ to) => { let n = 0; for (let i = from * 3; i < to * 3; i += 3) if (r[i] > 200 && r[i + 1] > 170 && r[i + 2] < 140) n += 1; return n; };
    // The band sits behind "guilty" only. Seven rows around the middle are read rather than one: where
    // the line sits follows the typeface, and the houses faces (Fraunces, Inter) sit a few pixels off the
    // system serif this was written against.
    const inBand = (/** @type {number} */ s, /** @type {number} */ from, /** @type {number} */ to) => [80, 85, 90, 95, 100, 105, 110].reduce((n, y) => n + yellow(row(s, y), from, to), 0);
    assert.ok(inBand(5.5, 160, 260) > 15, "the marked word is highlighted");
    assert.equal(inBand(5.5, 60, 140), 0, "the word before it is not");
    assert.equal(inBand(3.2, 0, 320), 0, "the sweep starts after the words land");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("archive photos as the Edit Director asks: a print is asked for but never drawn as a polaroid, a focus zoom, a light leak", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-photo-"));
  try {
    await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x2050c0:s=600x400", "-frames:v", "1", join(dir, "p.png")]);
    const md = [1, 2, 3].map((n) => `**SC000${n}** | 0:00:0${(n - 1) * 2}-0:00:0${n * 2} | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R2 photo | ${n === 3 ? "TRANS: light leak | " : ""}LOOK: L`).join("\n");
    const media = /** @type {any} */ ({ shots: [1, 2, 3].map((n) => ({ scene: `SC000${n}`, shot: 1, pick: { mediaUrl: join(dir, "p.png"), kind: "image", sourcePageUrl: null, licence: { name: "PD" } } })) });
    const edit = { chapter: "C1", by: /** @type {const} */ ("edit-director"), problems: [], scenes: [{ scene: "SC0001", punchIns: [], shakes: [], hits: [], photo: { frame: /** @type {const} */ ("print") } }, { scene: "SC0002", punchIns: [], shakes: [], hits: [], photo: { focus: /** @type {const} */ ("left") } }] };
    const timeline = buildTimeline({ chapters: [{ id: "C1", markdown: md, media, edit }], width: 320, height: 180, fps: 10 });
    assert.deepEqual(timeline.video.map((v) => [v.frame ?? null, v.focus ?? null, v.transition ?? null]), [["print", null, null], [null, "left", null], [null, null, "leak"]]);
    const out = join(dir, "t.mp4");
    await renderFilm({ timeline, workDir: join(dir, "w"), outFile: out });
    const frame = (/** @type {number} */ s) => spawnSync("ffmpeg", ["-v", "error", "-ss", String(s), "-i", out, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]).stdout;
    const near = (/** @type {Buffer} */ f, /** @type {(r: number, g: number, b: number) => boolean} */ ok) => { let n = 0; for (let i = 0; i < f.length; i += 3) if (ok(f[i], f[i + 1], f[i + 2])) n += 1; return n; };
    const white = (/** @type {number} */ r, /** @type {number} */ g, /** @type {number} */ b) => r > 200 && g > 200 && b > 190;
    assert.equal(near(frame(1), white), 0, "an archive picture is full frame: no white print border (owner's note on film e0b87efb)");
    assert.equal(near(frame(3), white), 0, "a plain photo has none");
    const warm = (/** @type {Buffer} */ f) => { let n = 0; for (let i = 0; i < f.length; i += 3) n += f[i] - f[i + 2]; return n / (f.length / 3); };
    assert.ok(warm(frame(4.15)) > warm(frame(5.5)) + 15, `the light leak warms the frame, then passes (${warm(frame(4.15)).toFixed(0)} vs ${warm(frame(5.5)).toFixed(0)})`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("words with a percent sign are drawn, on cards and on counters (drawtext would blank them)", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-pct-"));
  try {
    const md = [
      "**SC0001** | 0:00:00-0:00:02 | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R1 card \"45% of people\" | LOOK: L",
      "**SC0002** | 0:00:02-0:00:04 | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R1 card \"50% more\" | FX: FX-COUNTER | LOOK: L",
    ].join("\n");
    const timeline = buildTimeline({ chapters: [{ id: "C1", markdown: md }], width: 320, height: 180, fps: 10 });
    assert.equal(timeline.video[1].counter, true);
    const out = join(dir, "t.mp4");
    // drawtext is what the percent sign has to survive, so this card stays on the ffmpeg drawing.
    await renderFilm({ timeline, workDir: join(dir, "w"), outFile: out, graphics: false });
    const lit = (/** @type {number} */ s) => spawnSync("ffmpeg", ["-v", "error", "-ss", String(s), "-i", out, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "gray", "-"]).stdout.filter((b) => b > 140).length;
    assert.ok(lit(1.5) > 150, `the card's words are on screen (${lit(1.5)} lit pixels)`);
    assert.ok(lit(2.6) > 100, `the counter runs with its % (${lit(2.6)})`);
    assert.ok(lit(3.8) > 150, `and settles on the words as written (${lit(3.8)})`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a thumbnail can come from an archive photograph (one frame, nothing to seek into)", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const { renderThumbnails } = await import("./thumbnails.mjs");
  const dir = mkdtempSync(join(tmpdir(), "zupona-thumb-"));
  try {
    const photo = join(dir, "p.jpg");
    await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=900x1200:d=1", "-frames:v", "1", photo]);
    const timeline = /** @type {any} */ ({ video: [{ id: "SC0001-1", scene: "SC0001", type: "clip", url: "https://upload.wikimedia.org/x.jpg", still: true, start: 0, end: 4 }] });
    const font = ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"].find((f) => existsSync(f));
    const made = await renderThumbnails({ briefs: [{ id: "TH-A", words: "He bought a Rolls-Royce with $50", image: "SC0001", scenes: ["SC0001"] }], timeline, fetchClip: async () => photo, outBase: join(dir, "film"), workDir: dir, font });
    assert.equal(made[0].frameFrom, "SC0001");
    assert.ok(made[0].bytes > 10_000 && made[0].bytes < 2_000_000, `a real JPEG under YouTube's 2 MB (${made[0].bytes})`);
    const size = (await run("ffprobe", ["-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", made[0].file])).trim();
    assert.equal(size, "1280,720");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("maps: Natural Earth shapes decode, a place finds its country, and a map shot renders with its pin at the centre", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const { countries, countryAt, mapSvg } = await import("./maps.mjs");
  assert.ok(countries().length > 200);
  assert.equal(countryAt(77.59, 12.97)?.name, "India");
  assert.equal(countryAt(31.23, 30.04)?.name, "Egypt");
  assert.equal(countryAt(-98, 39)?.name, "United States of America");
  assert.equal(countryAt(-30, 0), null, "the open Atlantic is no country");
  const { countryNear } = await import("./maps.mjs");
  assert.equal(countryNear(-74.0, 40.71)?.name, "United States of America", "a coastal city just offshore at 1:50m still lights its country");
  const svg = mapSvg({ lat: 12.97, lon: 77.59, width: 640, height: 360 });
  assert.match(svg, /stroke="#bef264"/, "the place's country is lit");
  const dir = mkdtempSync(join(tmpdir(), "zupona-map-"));
  try {
    const md = "**SC0001** | 0:00:00-0:00:03 | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R1 FX-MAP Bengaluru (12.97, 77.59) | LOOK: L";
    const timeline = buildTimeline({ chapters: [{ id: "C1", markdown: md }], width: 320, height: 180, fps: 10 });
    const out = join(dir, "map.mp4");
    // This test is about the drawn map; the satellite zoom (render/space-zoom.mjs) has its own tests.
    const before = process.env.ZUPONA_SPACE_ZOOM;
    process.env.ZUPONA_SPACE_ZOOM = "off";
    const report = await renderFilm({ timeline, workDir: join(dir, "w"), outFile: out }).finally(() => { if (before === undefined) delete process.env.ZUPONA_SPACE_ZOOM; else process.env.ZUPONA_SPACE_ZOOM = before; });
    assert.ok(!report.warnings.some((w) => /map could not/.test(w)), report.warnings.join("\n"));
    assert.ok(Math.abs((await mediaDuration(out)) - 3) < 0.15);
    const rgb = spawnSync("ffmpeg", ["-v", "error", "-ss", "1.5", "-i", out, "-frames:v", "1", "-vf", "crop=4:4:158:88", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]).stdout;
    const g = rgb[1];
    assert.ok(g > 150 && g > rgb[2] + 40, `the pin (lime) sits at the centre (rgb ${rgb[0]},${rgb[1]},${rgb[2]})`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a route map draws its line from the first place to the second over time", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-route-"));
  try {
    const md = "**SC0001** | 0:00:00-0:00:04 | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R1 FX-MAP route Mumbai (19.07, 72.88) to London (51.51, -0.13) | LOOK: L";
    const timeline = buildTimeline({ chapters: [{ id: "C1", markdown: md }], width: 320, height: 180, fps: 10 });
    assert.deepEqual(timeline.video[0].map?.to, { lat: 51.51, lon: -0.13, label: "London" });
    const out = join(dir, "route.mp4");
    const report = await renderFilm({ timeline, workDir: join(dir, "w"), outFile: out });
    assert.ok(!report.warnings.some((w) => /could not be drawn/.test(w)), report.warnings.join("\n"));
    assert.ok(Math.abs((await mediaDuration(out)) - 4) < 0.15);
    const lit = (/** @type {number} */ s) => { const f = spawnSync("ffmpeg", ["-v", "error", "-ss", String(s), "-i", out, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]).stdout; let n = 0; for (let k = 0; k < f.length; k += 3) if (f[k + 1] > 180 && f[k] > 150) n += 1; return n; };
    assert.ok(lit(3.6) > lit(0.15) + 40, `the line is longer later (${lit(0.15)} -> ${lit(3.6)})`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the synthesised sound design is heard under the edit", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-autosfx-"));
  try {
    const md = [
      "**SC0001** | 0:00:00-0:00:03 | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R1 card \"ONE\" | LOOK: L",
      "**SC0002** | 0:00:03-0:00:06 | C1 | b | E | C01 | NARR: (wordless) | W 0/0 | ANCHOR: x | SHOTS: (1) R1 card \"TWO\" | TRANS: whip pan | LOOK: L",
    ].join("\n");
    const timeline = buildTimeline({ chapters: [{ id: "C1", markdown: md }], width: 160, height: 90, fps: 10 });
    const out = join(dir, "s.mp4");
    await renderFilm({ timeline, workDir: join(dir, "w"), outFile: out });
    const level = (/** @type {number} */ from, /** @type {number} */ to) => Number(/mean_volume: (-?[\d.]+) dB/.exec(spawnSync("ffmpeg", ["-v", "info", "-ss", String(from), "-t", String(to - from), "-i", out, "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" }).stderr)?.[1] ?? -99);
    assert.ok(level(2.7, 3.3) > level(0.5, 1.5) + 15, `the whoosh into the whip is heard (${level(2.7, 3.3)} vs ${level(0.5, 1.5)} dB)`);
    assert.ok(Math.abs((await mediaDuration(out)) - 6) < 0.15);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("one-track film (voice system): the recording is the narration, sample for sample, never sped up", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-onetrack-"));
  try {
    const voice = join(dir, "voice.mp3");
    await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=f=300:d=5:sample_rate=44100", "-b:a", "128k", voice]);
    const seconds = await mediaDuration(voice);
    const md = [
      `**SC0001** | 0:00:00-0:00:02.500 | C1 | BEAT | SLOT | CLAIMS | NARR: One long sentence is spoken here. | W 6/6 | ANCHOR: x | SHOTS: (1) R1 card "one" | LOOK: L`,
      `**SC0002** | 0:00:02.500-0:00:05 | C1 | BEAT | SLOT | CLAIMS | NARR: And another one ends it. | W 5/5 | ANCHOR: x | SHOTS: (1) R1 card "two" | LOOK: L`,
    ].join("\n");
    const timeline = buildTimeline({ chapters: [{ id: "C1", markdown: md }], width: 320, height: 180, fps: 10 });
    const out = join(dir, "film.mp4");
    // A per-scene voice is given too, and must be ignored: the one recording is the whole narration.
    const report = await renderFilm({ timeline, workDir: join(dir, "w"), outFile: out, oneTrack: { file: voice }, voice: { SC0001: voice } });
    assert.ok(!report.warnings.some((w) => /sped up|cut\./.test(w)), report.warnings.join("\n"));
    assert.ok(Math.abs((await mediaDuration(out)) - timeline.durationSeconds) < 0.1);
    const ref = join(dir, "ref.wav");
    const samples = Math.round(timeline.durationSeconds * 48000);
    await run("ffmpeg", ["-v", "error", "-y", "-i", voice, "-af", `aresample=48000,apad,atrim=end_sample=${samples}`, "-ac", "1", "-c:a", "pcm_s16le", ref]);
    const pcm = (/** @type {string} */ f) => { const b = readFileSync(f); const at = b.indexOf("data") + 8; return b.subarray(at); };
    assert.ok(pcm(join(dir, "w", "narration.wav")).equals(pcm(ref)), "the narration is the recording itself");
    assert.ok(seconds > 4.9);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("card text wraps in balanced lines, never leaves one word alone, and is never cut", async () => {
  const { wrap } = await import("./render-film.mjs");
  assert.equal(wrap("his mother leased it", 18), "his mother\nleased it");
  assert.equal(wrap("NOBODY BELIEVED A BARBER COULD DO IT", 26), "NOBODY BELIEVED A\nBARBER COULD DO IT");
  const long = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen";
  assert.equal(wrap(long, 12).replace(/\n/g, " "), long, "every word is kept");
  assert.ok(wrap(long, 12).split("\n").length <= 4);
  assert.equal(wrap("short", 26), "short");
});

test("throttling archives get one download at a time; other hosts run together; Retry-After is honoured", async () => {
  const { politely, retryAfterSeconds } = await import("./render-film.mjs");
  let running = 0;
  let most = 0;
  const job = () => politely("upload.wikimedia.org", async () => { running += 1; most = Math.max(most, running); await new Promise((r) => setTimeout(r, 20)); running -= 1; return 1; });
  await Promise.all([job(), job(), job()]);
  assert.equal(most, 1, "Wikimedia: one at a time");
  let together = 0;
  let peak = 0;
  const other = () => politely("videos.pexels.com", async () => { together += 1; peak = Math.max(peak, together); await new Promise((r) => setTimeout(r, 20)); together -= 1; });
  await Promise.all([other(), other(), other()]);
  assert.equal(peak, 3);
  // A failed download does not block the ones after it.
  await assert.rejects(politely("upload.wikimedia.org", async () => { throw new Error("429"); }));
  assert.equal(await politely("upload.wikimedia.org", async () => 2), 2);
  assert.equal(retryAfterSeconds("30"), 30);
  assert.equal(retryAfterSeconds("99999"), 300);
  assert.equal(retryAfterSeconds("soon"), null);
});

test("M4: a download is streamed with a size cap, and an error page is not a picture", async () => {
  const { notMediaType, streamToFile } = await import("./render-film.mjs");
  assert.equal(notMediaType("text/html; charset=utf-8"), "text/html");
  assert.equal(notMediaType("application/json"), "application/json");
  assert.equal(notMediaType("image/jpeg"), "");
  assert.equal(notMediaType("video/mp4"), "");
  assert.equal(notMediaType(null), "");
  const dir = mkdtempSync(join(tmpdir(), "m4-"));
  const body = (n) => new Response(new ReadableStream({ start(c) { for (let i = 0; i < n; i += 1) c.enqueue(new Uint8Array(1000)); c.close(); } }));
  assert.equal(await streamToFile(body(5), join(dir, "ok.bin"), 10_000), 5000);
  assert.ok(existsSync(join(dir, "ok.bin")));
  await assert.rejects(streamToFile(body(50), join(dir, "big.bin"), 10_000), /over the/);
  assert.equal(existsSync(join(dir, "big.bin")), false, "an over-size file is removed");
  rmSync(dir, { recursive: true, force: true });
});

test("parts are runs of whole shots, about equal in frames, covering the film once", () => {
  const video = [30, 30, 60, 15, 45, 90, 30, 30].map((frames) => ({ frames }));
  for (const count of [1, 2, 3, 5, 8, 12]) {
    const parts = Array.from({ length: count }, (_, i) => partRange(video, i, count));
    assert.equal(parts[0].start, 0);
    assert.equal(parts.at(-1)?.end, video.length);
    for (let i = 1; i < count; i += 1) assert.equal(parts[i].start, parts[i - 1].end, "no gap, no overlap");
    assert.equal(parts.reduce((n, p) => n + p.frames, 0), 330);
  }
  assert.throws(() => partRange(video, 3, 3));
});

test("a chunked render (parts on separate runners, then a join) gives the same frames and sound as one render", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-parts-"));
  try {
    const clip = join(dir, "clip.mp4");
    await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=s=640x360:r=25:d=2", "-pix_fmt", "yuv420p", clip]);
    const voice = join(dir, "voice.wav");
    await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=f=330:d=12", voice]);
    const md = Array.from({ length: 6 }, (_, i) => `**SC000${i + 1}** | 0:00:${String(i * 2).padStart(2, "0")}-0:00:${String(i * 2 + 2).padStart(2, "0")} | C1 | b | E | — | NARR: Scene ${i + 1} of the mill. | W 5/5 | ANCHOR: x | SHOTS: (1) R3 mill ${i + 1} | LOOK: L`).join("\n");
    const pick = (/** @type {string} */ scene) => ({ scene, shot: 1, start: 0, end: 2, rung: "R3", description: "", queries: ["q"], status: "found", query: "q", alternates: [], trace: [], pick: { id: scene, source: "pexels", mediaUrl: "https://videos.example/" + scene + ".mp4", previewUrl: null, sourcePageUrl: "https://www.pexels.com/video/" + scene, creator: null, durationSeconds: 2, width: 640, height: 360, licence: { licenseId: "PEXELS", name: "Pexels License", licenseUrl: null, attributionRequired: false, creator: null, sourcePageUrl: "" } } });
    const media = { chapter: "C1", providers: ["pexels"], repeatWindowSeconds: 600, stats: { shots: 6, found: 6, missing: 0, noQuery: 0 }, shots: Array.from({ length: 6 }, (_, i) => pick(`SC000${i + 1}`)) };
    const make = () => {
      const t = buildTimeline({ chapters: [{ id: "C1", markdown: md, media: /** @type {any} */ (media) }], width: 320, height: 180, fps: 15 });
      // Moves from the shot before, two in a row across a part boundary: the hardest join.
      for (const i of [2, 3, 4]) t.video[i].transition = "slide";
      return t;
    };
    const common = { oneTrack: { file: voice }, fetchClip: async () => clip, concurrency: 2 };
    const single = join(dir, "single.mp4");
    await renderFilm({ ...common, timeline: make(), workDir: join(dir, "w-single"), outFile: single });
    const count = 3;
    const parts = [];
    for (let i = 0; i < count; i += 1) {
      const file = join(dir, `part${i + 1}.mp4`);
      const r = /** @type {any} */ (await renderFilm({ ...common, timeline: make(), workDir: join(dir, `w-part${i + 1}`), outFile: file, part: { index: i, count } }));
      assert.equal(r.part, i + 1);
      parts.push(file);
    }
    // More parts than shots: a part with no shot writes only its report (no crash, no picture), and the join skips it.
    const many = 8;
    const emptyIndex = Array.from({ length: many }, (_, i) => i).find((i) => { const r = partRange(make().video, i, many); return r.start >= r.end; });
    assert.ok(emptyIndex !== undefined, "6 shots in 8 parts leave a part empty");
    const emptyFile = join(dir, "part-empty.mp4");
    const empty = /** @type {any} */ (await renderFilm({ ...common, timeline: make(), workDir: join(dir, "w-empty"), outFile: emptyFile, part: { index: /** @type {number} */ (emptyIndex), count: many } }));
    assert.equal(empty.empty, true);
    assert.equal(empty.frames, 0);
    assert.equal(existsSync(emptyFile), false, "an empty part writes no picture");
    const joined = join(dir, "joined.mp4");
    const report = await renderFilm({ ...common, timeline: make(), workDir: join(dir, "w-join"), outFile: joined, joinParts: parts });
    assert.equal(report.stats.segmentsRendered, 0, "the join renders no shot");
    const hashes = async (/** @type {string} */ f, /** @type {string} */ stream) => (await run("ffmpeg", ["-v", "error", "-i", f, "-map", stream, "-f", "framemd5", "-"])).split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.split(",").at(-1)?.trim());
    const a = await hashes(single, "0:v");
    const b = await hashes(joined, "0:v");
    assert.equal(b.length, a.length, "no frame missing or added at the joins");
    assert.deepEqual(b, a, "every frame, the joins included, is the same as one render");
    assert.deepEqual(await hashes(joined, "0:a"), await hashes(single, "0:a"), "the sound is mixed once over the whole film: the same samples, no click at a join");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a part drawn again from its own segments gives the same frames and tells the same warnings, drawing only what was dropped", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-parts-"));
  try {
    const clip = join(dir, "clip.mp4");
    await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=s=640x360:r=25:d=2", "-pix_fmt", "yuv420p", clip]);
    const voice = join(dir, "voice.wav");
    await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=f=330:d=12", voice]);
    const md = Array.from({ length: 6 }, (_, i) => `**SC000${i + 1}** | 0:00:${String(i * 2).padStart(2, "0")}-0:00:${String(i * 2 + 2).padStart(2, "0")} | C1 | b | E | — | NARR: Scene ${i + 1} of the mill. | W 5/5 | ANCHOR: x | SHOTS: (1) R3 mill ${i + 1} | LOOK: L`).join("\n");
    const pick = (/** @type {string} */ scene) => ({ scene, shot: 1, start: 0, end: 2, rung: "R3", description: "", queries: ["q"], status: "found", query: "q", alternates: [], trace: [], pick: { id: scene, source: "pexels", mediaUrl: "https://videos.example/" + scene + ".mp4", previewUrl: null, sourcePageUrl: "https://www.pexels.com/video/" + scene, creator: null, durationSeconds: 2, width: 640, height: 360, licence: { licenseId: "PEXELS", name: "Pexels License", licenseUrl: null, attributionRequired: false, creator: null, sourcePageUrl: "" } } });
    const media = { chapter: "C1", providers: ["pexels"], repeatWindowSeconds: 600, stats: { shots: 6, found: 6, missing: 0, noQuery: 0 }, shots: Array.from({ length: 6 }, (_, i) => pick(`SC000${i + 1}`)) };
    const make = () => {
      const t = buildTimeline({ chapters: [{ id: "C1", markdown: md, media: /** @type {any} */ (media) }], width: 320, height: 180, fps: 15 });
      // Moves from the shot before, two in a row across a part boundary: the hardest join.
      for (const i of [2, 3, 4]) t.video[i].transition = "slide";
      return t;
    };
    const common = { oneTrack: { file: voice }, fetchClip: async () => clip, concurrency: 2 };
    // A picture that cannot be fetched leaves a warning, which a reused shot must tell again.
    const opts = { ...common, fetchClip: async (/** @type {string} */ u) => { if (u.includes("SC0002")) throw new Error("no such picture"); return clip; }, part: { index: 0, count: 2 } };
    const work = join(dir, "w");
    const first = /** @type {any} */ (await renderFilm({ ...opts, timeline: make(), workDir: work, outFile: join(dir, "a.mp4") }));
    assert.ok(first.warnings.some((/** @type {string} */ w) => w.includes("SC0002")));
    const { dropSegments } = await import("./segment-reuse.mjs");
    assert.ok(dropSegments(join(work, "segments"), new Set([0])) > 0);
    const again = /** @type {any} */ (await renderFilm({ ...opts, timeline: make(), workDir: work, outFile: join(dir, "b.mp4") }));
    assert.equal(again.stats.segmentsRendered, 1);
    assert.ok(again.stats.segmentsCached >= 1);
    assert.deepEqual([...again.warnings].sort(), [...first.warnings].sort());
    assert.equal(again.stats.clipsFailed, first.stats.clipsFailed);
    const frames = async (/** @type {string} */ f) => (await run("ffmpeg", ["-v", "error", "-i", f, "-f", "framemd5", "-"])).split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.split(",").at(-1)?.trim());
    assert.deepEqual(await frames(join(dir, "b.mp4")), await frames(join(dir, "a.mp4")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("B1: the master's own frames are sampled, so a one-second black flash between two shots is measured empty", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-empty-"));
  try {
    const film = join(dir, "film.mp4");
    // 4 s of detailed moving picture, 1 s of pure black (under blackdetect's 1.5 s floor), 4 s of picture.
    await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=320x180:d=4", "-f", "lavfi", "-i", "color=c=black:s=320x180:d=1", "-f", "lavfi", "-i", "testsrc2=s=320x180:d=4", "-f", "lavfi", "-i", "sine=f=440:d=9",
      "-filter_complex", "[0][1][2]concat=n=3:v=1:a=0,format=yuv420p[v]", "-map", "[v]", "-map", "3:a", "-r", "25", "-c:v", "libx264", "-c:a", "aac", "-shortest", film]);
    const m = await measureMaster(film);
    assert.equal(m.black.length, 0, "blackdetect alone would pass this film");
    assert.equal(m.empty.length, 1, "the half-second entropy samples catch it");
    assert.ok(Math.abs(m.empty[0].start - 4) <= 0.6 && Math.abs(m.empty[0].end - 5) <= 0.6, JSON.stringify(m.empty));
    // A film with no black at all measures clean, so the block is about the picture and nothing else.
    const clean = join(dir, "clean.mp4");
    await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=320x180:d=9", "-f", "lavfi", "-i", "sine=f=440:d=9", "-c:v", "libx264", "-c:a", "aac", "-shortest", clean]);
    assert.deepEqual((await measureMaster(clean)).empty, []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the loudness is the whole film's, even when the picture's format changes at a join", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-lufs-"));
  try {
    // A loud 8 s part, then a quiet one whose picture differs: ffmpeg rebuilds a shared filter graph there, and the reading used to be the last part's.
    for (const [i, size, vol] of [[0, "160x90", 0.5], [1, "192x108", 0.05]]) await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `testsrc2=s=${size}:r=25:d=8`, "-f", "lavfi", "-i", `sine=f=440:d=8,volume=${vol}`, "-c:v", "libx264", "-c:a", "aac", "-shortest", "-f", "mpegts", join(dir, `${i}.ts`)]);
    const film = join(dir, "film.ts");
    writeFileSync(film, Buffer.concat([readFileSync(join(dir, "0.ts")), readFileSync(join(dir, "1.ts"))]));
    const whole = await measureMaster(film);
    const loud = await measureMaster(join(dir, "0.ts")), quiet = await measureMaster(join(dir, "1.ts"));
    assert.ok(Number(whole.integratedLufs) > Number(quiet.integratedLufs) + 10, `${whole.integratedLufs} is not the quiet part's ${quiet.integratedLufs}`);
    assert.ok(Math.abs(Number(whole.truePeakDbtp) - Number(loud.truePeakDbtp)) < 1, "the peak is the loud part's");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a master off -14 LUFS gets one exact gain step; within 0.5 LU it is left alone", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  assert.equal(loudnessFix({ integratedLufs: -14.4, truePeakDbtp: -3 }), null);
  // On target but over -1 dBTP: a limiter alone, no gain.
  assert.deepEqual(loudnessFix({ integratedLufs: -14.1, truePeakDbtp: -0.8 }), { gain: 0, af: "alimiter=limit=0.7943:level=disabled" });
  assert.equal(loudnessFix({ integratedLufs: null, truePeakDbtp: null }), null);
  assert.deepEqual(loudnessFix({ integratedLufs: -20, truePeakDbtp: -12 }), { gain: 6, af: "volume=6dB" });
  assert.match(String(loudnessFix({ integratedLufs: -15.3, truePeakDbtp: -0.5 })?.af), /^volume=1\.3dB,alimiter=/);
  const dir = mkdtempSync(join(tmpdir(), "zupona-gain-"));
  try {
    // A quiet master (about -24 LUFS), as one-pass loudnorm can leave a rough take; one step brings it to -14.
    const film = join(dir, "film.mp4");
    await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=gray:s=160x90:r=30:d=8", "-f", "lavfi", "-i", "sine=f=440:d=8,volume=0.05", "-c:v", "libx264", "-c:a", "aac", "-shortest", film]);
    const before = await measureMaster(film);
    const fix = loudnessFix(before);
    assert.ok(fix && fix.gain > 5, `a quiet master needs gain (${before.integratedLufs})`);
    await run("ffmpeg", ["-v", "error", "-y", "-i", film, "-map", "0", "-c:v", "copy", "-af", fix.af, "-c:a", "aac", "-b:a", "192k", join(dir, "fixed.mp4")]);
    const after = await measureMaster(join(dir, "fixed.mp4"));
    assert.ok(Math.abs(/** @type {number} */ (after.integratedLufs) + 14) <= 0.5, `corrected to -14 within 0.5 LU (${after.integratedLufs})`);
    assert.ok(/** @type {number} */ (after.truePeakDbtp) <= -1, `true peak at most -1 dBTP (${after.truePeakDbtp})`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the plan job writes the one plan (the repaired timeline) and draws no frame", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-plan-"));
  try {
    const still = join(dir, "mill.jpg");
    await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=s=320x180", "-frames:v", "1", still]);
    // One picture that is there, one whose file is gone: the plan job must repair the second one exactly once and write it.
    /** @returns {any} */
    const plan = () => ({
      width: 160, height: 90, fps: 10, durationSeconds: 4, frames: 40,
      video: [
        { id: "S1-1", scene: "S1", shot: 1, start: 0, end: 2, frames: 20, type: "clip", url: still, sourcePageUrl: null, licence: "Public domain", motion: "push", text: "", title: "", chip: "", brief: "the mill", still: true },
        { id: "S1-2", scene: "S1", shot: 2, start: 2, end: 4, frames: 20, type: "clip", url: join(dir, "gone.jpg"), sourcePageUrl: null, licence: "Public domain", motion: "push", text: "the wheel has stopped", title: "", chip: "", brief: "the mill", still: true },
      ],
      narration: [{ scene: "S1", text: "The mill at dawn, the wheel has stopped." }], captions: [{ start: 0, end: 4, text: "The mill at dawn, the wheel has stopped." }], music: [], sfx: [],
      look: "documentary", notes: [], stats: { clips: 2, cards: 0, black: 0, scenes: 1 },
    });
    const planFile = join(dir, "plan", "film.timeline.json");
    const out = join(dir, "film.mp4");
    const report = await renderFilm({ timeline: plan(), planFile, guard: true, workDir: join(dir, "work"), outFile: out, fetchClip: async (url) => { if (String(url).includes("gone")) throw new Error("HTTP 404"); return still; }, concurrency: 1 });
    assert.equal(existsSync(planFile), true, "the plan job writes the plan");
    assert.equal(existsSync(out), false, "the plan job draws nothing");
    const saved = JSON.parse(readFileSync(planFile, "utf8"));
    assert.deepEqual(saved.video.map((/** @type {any} */ v) => v.id), ["S1-1", "S1-2"], "the plan keeps every shot");
    assert.equal(saved.video[0].type, "clip");
    assert.notEqual(saved.video[1].url, join(dir, "gone.jpg"), `the picture that is gone was repaired once, in the plan: ${JSON.stringify(saved.video[1])}`);
    assert.equal(report.shots, 2);
    assert.ok(report.blankShots, "the plan records the repair it made");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a shot of 0 frames in a plan never moves the picture away from the voice", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  // Run 51360071052 (Old River): one 0-frame shot, and from 0:40 on every picture ran 97 s ahead of its line.
  const dir = mkdtempSync(join(tmpdir(), "zupona-clock-"));
  try {
    const clip = join(dir, "clip.mp4");
    await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=s=320x180:r=30:d=3", "-pix_fmt", "yuv420p", clip]);
    const voice = join(dir, "voice.wav");
    await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=f=330:d=6", voice]);
    const shot = (/** @type {string} */ id, /** @type {number} */ start, /** @type {number} */ frames) => ({ id, scene: "S1", shot: 1, start, end: start + frames / 30, frames, type: "clip", url: `https://pictures.example/${id}.mp4`, sourcePageUrl: "https://archive.example/a", licence: "Public domain", motion: "none", text: "", title: "", chip: "", brief: "the mill" });
    const plan = () => /** @type {any} */ ({
      width: 160, height: 90, fps: 30, durationSeconds: 6, frames: 180,
      video: [shot("A", 0, 60), { ...shot("B", 1.9933, 0), end: 2 }, shot("C", 2, 60), shot("D", 4, 60)],
      narration: [], captions: [], music: [], sfx: [], look: "documentary", notes: [], stats: { clips: 4, cards: 0, black: 0, scenes: 1 },
    });
    for (const canonical of [true, false]) {
      const timeline = plan();
      const out = join(dir, `${canonical}.mp4`);
      await renderFilm({ timeline, canonical, oneTrack: { file: voice }, workDir: join(dir, `w-${canonical}`), outFile: out, fetchClip: async () => clip, concurrency: 2 });
      const at = (await run("ffprobe", ["-v", "error", "-select_streams", "v", "-show_entries", "packet=pts_time", "-of", "csv=p=0", out])).split("\n").map((l) => parseFloat(l)).filter(Number.isFinite).sort((a, b) => a - b);
      assert.equal(at.length, 180);
      assert.ok(at.every((x, i) => Math.abs(x - i / 30) < 0.02), "every frame is shown at its own time");
      if (!canonical) assert.deepEqual(timeline.video.map((/** @type {any} */ v) => v.id), ["A", "C", "D"], "the plan itself loses the empty shot");
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a canonical plan is not repaired a second time: a part and the join render the timeline the plan wrote", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "zupona-canonical-"));
  try {
    const clip = join(dir, "clip.mp4");
    await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=s=320x180:r=10:d=2", "-pix_fmt", "yuv420p", clip]);
    /** @returns {any} one 2 s picture, one empty card that the guard would fill from the picture's own bank */
    const plan = () => ({
      width: 160, height: 90, fps: 10, durationSeconds: 4, frames: 40,
      video: [
        { id: "S1-1", scene: "S1", shot: 1, start: 0, end: 2, frames: 20, type: "clip", url: "https://pictures.example/mill.jpg", sourcePageUrl: "https://archive.example/mill", licence: "Public domain", motion: "push", text: "", title: "", chip: "", brief: "the mill", still: true, sourceTitle: "The mill at dawn" },
        { id: "S1-2", scene: "S1", shot: 2, start: 2, end: 4, frames: 20, type: "card", url: null, sourcePageUrl: null, licence: null, motion: "none", text: "the wheel has stopped", title: "", chip: "", brief: "the mill" },
      ],
      narration: [], captions: [{ start: 0, end: 4, text: "The mill at dawn, the wheel has stopped." }], music: [], sfx: [],
      look: "documentary", notes: [], stats: { clips: 1, cards: 1, black: 0, scenes: 1 },
    });
    const empty = async (canonical) => {
      const timeline = plan();
      await renderFilm({ timeline, canonical, workDir: join(dir, "work-" + (canonical ? "plan" : "part")), outFile: join(dir, (canonical ? "plan" : "part") + ".mp4"), fetchClip: async () => clip, concurrency: 1 });
      return timeline.video.map((/** @type {any} */ v) => v.type);
    };
    // A part that builds its own plan repairs the empty card into the picture it already holds.
    assert.deepEqual(await empty(false), ["clip", "clip"], "without a canonical plan the guard fills the card, as before");
    // The part and the join that read the plan's own file must draw exactly what the plan says: no second repair, no filler.
    assert.deepEqual(await empty(true), ["clip", "card"], "with the canonical plan the card stays the plan's card");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a stock clip over the size limit is asked for in its next smaller size, nothing else is", async () => {
  const { smallerStockFile } = await import("./render-film.mjs");
  assert.equal(smallerStockFile("https://cdn.pixabay.com/video/2026/03/04/338051_large.mp4"), "https://cdn.pixabay.com/video/2026/03/04/338051_medium.mp4");
  assert.equal(smallerStockFile("https://cdn.pixabay.com/video/2026/03/04/338051_medium.mp4"), "https://cdn.pixabay.com/video/2026/03/04/338051_small.mp4");
  assert.equal(smallerStockFile("https://cdn.pixabay.com/video/2026/03/04/338051_small.mp4"), "");
  assert.equal(smallerStockFile("https://archive.org/download/x/y_large.mp4"), "");
});

test("a slow download that keeps sending is finished; a silent one is cut once and not tried again", async () => {
  const { downloadClip } = await import("./render-film.mjs");
  const { createServer } = await import("node:http");
  const { mkdtemp } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const dir = await mkdtemp(join(tmpdir(), "slow-"));
  let asked = 0;
  const server = createServer((req, res) => {
    res.writeHead(200, { "content-type": "video/mp4" });
    if (req.url === "/silent.mp4") { asked += 1; res.write("x"); return; }
    let n = 0;
    const t = setInterval(() => { res.write("abcd"); if (++n === 8) { clearInterval(t); res.end(); } }, 60);
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(undefined)));
  const base = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`;
  const limits = { stallMs: 200, totalMs: 1500 };
  try {
    const file = await downloadClip(`${base}/slow.mp4`, dir, limits); // 480 ms in all, never silent for 200 ms
    assert.equal(readFileSync(file).length, 32);
    await assert.rejects(downloadClip(`${base}/silent.mp4`, dir, limits), /stalled|too long|abort/i);
    const tries = asked;
    await assert.rejects(downloadClip(`${base}/silent.mp4`, dir, limits), /stalled|too long|abort/i);
    assert.equal(asked, tries);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("a shot whose picture cannot be fetched holds the picture beside it, moving, and the report still says so", { skip: spawnSync("ffmpeg", ["-version"]).status !== 0 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "hold-"));
  try {
    const photo = join(dir, "p.jpg");
    spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=1280x720", "-frames:v", "1", photo]);
    const shot = (id, url, start) => ({ id, scene: id, type: "clip", url, still: true, motion: "push", start, end: start + 1.5, frames: 45 });
    const timeline = { title: "t", width: 320, height: 180, fps: 30, video: [shot("A", "https://x.test/a.jpg", 0), shot("B", "https://x.test/gone.jpg", 1.5)], narration: [], music: [], sfx: [], captions: [], notes: [], durationSeconds: 3 };
    const report = await renderFilm({ timeline, workDir: join(dir, "w"), outFile: join(dir, "o.mp4"), graphics: false, fetchClip: async (u) => { if (u.includes("gone")) throw new Error("HTTP 404"); return photo; } });
    assert.equal(timeline.video[1].type, "clip");
    assert.equal(timeline.video[1].url, "https://x.test/a.jpg");
    assert.ok(report.warnings.some((w) => /B: .*could not be downloaded.*held, moving/.test(w)), report.warnings.join("\n"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("opening overlay failure retains the sourced moving backdrop, not the opaque word card", { skip: !hasFfmpeg && "ffmpeg is not installed" }, async () => {
  const dir=mkdtempSync(join(tmpdir(),"zupona-hook-backdrop-")),old=process.env.PLAYWRIGHT_BROWSERS_PATH;
  try {
    const clip=join(dir,"event.mp4");
    await run("ffmpeg",["-v","error","-f","lavfi","-i","color=c=orange:s=320x180:r=15:d=2","-pix_fmt","yuv420p",clip]);
    const md='**SC0001** | 0:00:00-0:00:01 | C1 | b | E | — | NARR: 100 survivors escaped. | W 3/3 | ANCHOR: survivors | SHOTS: (1) R1 kinetic-type card "100 survivors"';
    const t=buildTimeline({chapters:[{id:"C1",markdown:md}],width:320,height:180,fps:15});
    Object.assign(t.video[0],{type:"card",text:"100 survivors",kinetic:true,coldOpen:true,backdrop:clip,backdropIn:0});
    process.env.PLAYWRIGHT_BROWSERS_PATH=join(dir,"intentionally-missing-browser");
    const out=join(dir,"out.mp4");
    const r=await renderFilm({timeline:t,canonical:true,workDir:join(dir,"work"),outFile:out,fetchClip:async()=>clip,part:{index:0,count:1},concurrency:1});
    const pixel=spawnSync("ffmpeg",["-v","error","-ss","0.5","-i",out,"-vf","crop=24:24:52:48,scale=1:1,format=rgb24","-frames:v","1","-f","rawvideo","-"]);
    assert.equal(pixel.status,0);
    assert.ok(pixel.stdout[0]>65 && pixel.stdout[0]>pixel.stdout[2]+30,"orange source stays visible outside the text, not a dark solid card: "+[...pixel.stdout].join(","));
    assert.equal(r.frames,15);
  } finally {
    if(old===undefined)delete process.env.PLAYWRIGHT_BROWSERS_PATH;else process.env.PLAYWRIGHT_BROWSERS_PATH=old;
    rmSync(dir,{recursive:true,force:true});
  }
});
