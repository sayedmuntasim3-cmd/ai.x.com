import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { kitFinish } from "./kit-finish.mjs";

test("a finished film's kit gets every picture's licence, the music credit and the AI disclosure", () => {
  const dir = mkdtempSync(join(tmpdir(), "kitfin-"));
  const run = join(dir, "run"), out = join(dir, "out"), music = join(dir, "music");
  for (const d of [run, out, music]) mkdirSync(d);
  const description = "Hook line\n\nChapters\n0:00 A\n\nPictures: free-licence archives, each credited in the film's report.\n\nNext: X";
  writeFileSync(join(run, "upload-kit.json"), JSON.stringify({ title: "T", description, advice: [] }));
  writeFileSync(join(run, "upload-kit.md"), `# Upload kit\n\`\`\`\n${description}\n\`\`\`\n`);
  writeFileSync(join(out, "film.report.json"), JSON.stringify({ licences: [{ url: "u1", sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Beam_A.jpg", licence: "CC BY 4.0" }], musicCues: { played: 2 } }));
  writeFileSync(join(out, "film.timeline.json"), JSON.stringify({ video: [{ id: "owner-ai-3" }] }));
  writeFileSync(join(music, "music-kit.json"), JSON.stringify([{ title: "Cold Morning", creator: "A Composer", licence: "CC-BY", attribution: "“Cold Morning” by A Composer, CC BY 4.0" }]));
  const r = kitFinish({ run, out, music });
  assert.ok(r);
  const kit = JSON.parse(readFileSync(join(out, "upload-kit.json"), "utf8"));
  assert.match(kit.description, /Beam A \(CC BY 4\.0, commons\.wikimedia\.org\)/);
  assert.match(kit.description, /Music\n- “Cold Morning” by A Composer, CC BY 4\.0/);
  assert.doesNotMatch(kit.description, /Pictures: free-licence archives/);
  assert.match(kit.aiNote, /Altered or synthetic content/);
  assert.match(readFileSync(join(out, "credits.txt"), "utf8"), /Beam A, AUTHOR NOT ON RECORD \| CC BY 4\.0,/);
  assert.match(readFileSync(join(out, "upload-kit.md"), "utf8"), /pictures-licensed: pass/);
  assert.equal(JSON.parse(readFileSync(join(run, "upload-kit.json"), "utf8")).description, description, "the planning-time kit is untouched");
});

test("no report, no kit: nothing to finish", () => {
  const dir = mkdtempSync(join(tmpdir(), "kitfin-"));
  assert.equal(kitFinish({ run: dir, out: dir }), null);
});

test("an unsafe or unknown picture licence is flagged in the kit, the credits and the safety list (W1 sees it before launch)", () => {
  const dir = mkdtempSync(join(tmpdir(), "kitfin-"));
  const run = join(dir, "run"), out = join(dir, "out");
  for (const d of [run, out]) mkdirSync(d);
  writeFileSync(join(run, "upload-kit.json"), JSON.stringify({ title: "T", description: "Hook\n\nPictures: free-licence archives, each credited.", advice: [] }));
  writeFileSync(join(out, "film.report.json"), JSON.stringify({ licences: [
    { url: "a", sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Dam.jpg", licence: "Public domain" },
    { url: "b", sourcePageUrl: "https://example.com/p/1", licence: "CC BY-NC 4.0" },
    { url: "c", sourcePageUrl: "https://example.com/p/2", licence: "" },
  ] }));
  const r = kitFinish({ run, out });
  assert.equal(r.licence.safe, 1);
  assert.equal(r.licence.unsafe.length, 2);
  const kit = JSON.parse(readFileSync(join(out, "upload-kit.json"), "utf8"));
  assert.equal(kit.safety.filter((x) => x.severity === "warn" && x.code === "licence-unsafe").length, 2);
  assert.match(readFileSync(join(out, "upload-kit.md"), "utf8"), /^## LICENCE FLAGS[\s\S]*CC BY-NC 4\.0/);
  assert.match(readFileSync(join(out, "credits.txt"), "utf8"), /UNSAFE OR UNKNOWN LICENCE/);
  assert.match(readFileSync(join(out, "upload-kit.md"), "utf8"), /licences-safe: FAIL/);
});

test("sourceLog: every borrowed picture by its time, own and drawn pictures left out", async () => {
  const { sourceLog } = await import("./kit-finish.mjs");
  const log = sourceLog({ video: [
    { id: "SC0001-1", type: "clip", start: 0, end: 5.5, url: "https://a/x.mp4", sourcePageUrl: "https://a/page", licence: "CC BY 4.0" },
    { id: "SC0002-1", type: "card", start: 5.5, end: 9 },
    { id: "SC0003-1", type: "clip", start: 751.2, end: 756, url: "https://news/clip.mp4", sourcePageUrl: "https://news/story", licence: null },
    { id: "SC0004-1", type: "clip", start: 760, end: 765, url: "file:///run/own/proof-SC0004-1.jpg", licence: "Public domain" },
    { id: "SC0005-1", type: "clip", start: 765, end: 770, url: "https://w/ai.jpg", illustration: true },
  ] });
  const lines = log.trim().split("\n");
  assert.equal(lines.length, 3);
  assert.equal(lines[1], "00:00:00\t00:00:05\tSC0001-1\tCC BY 4.0\t\thttps://a/page\thttps://a/x.mp4", "an author nobody recorded stays empty");
  assert.equal(lines[2].split("\t").slice(0, 4).join(" "), "00:12:31 00:12:36 SC0003-1 unknown");
});

test("T19: a kit that said no AI picture says so once the drawn film has one", () => {
  const dir = mkdtempSync(join(tmpdir(), "kit-ai-"));
  writeFileSync(join(dir, "upload-kit.json"), JSON.stringify({ description: "A dam.", aiIllustrations: 0 }));
  writeFileSync(join(dir, "film.report.json"), JSON.stringify({ licences: [] }));
  writeFileSync(join(dir, "film.timeline.json"), JSON.stringify({ video: [{ id: "a", type: "clip", url: "u", ai: true, start: 0, end: 4 }] }));
  const r = kitFinish({ run: dir, out: dir });
  assert.match(r.description, /Altered or synthetic content: 1 illustration/);
  assert.equal(JSON.parse(readFileSync(join(dir, "upload-kit.json"), "utf8")).aiIllustrations, 1);
});

test("a filmed 3D reconstruction is said to be one, and the upload is told to disclose it", () => {
  const dir = mkdtempSync(join(tmpdir(), "kitfin-"));
  const run = join(dir, "run"), out = join(dir, "out");
  for (const d of [run, out]) mkdirSync(d);
  writeFileSync(join(run, "upload-kit.json"), JSON.stringify({ title: "T", description: "Hook\n\nPictures: free-licence archives, each credited.", advice: [] }));
  writeFileSync(join(out, "film.report.json"), JSON.stringify({ licences: [] }));
  writeFileSync(join(out, "film.timeline.json"), JSON.stringify({ video: [{ id: "A", type: "card", graphic: { template: "mechanism", data: { cinema: { url: "https://a/fall.mp4" } } } }] }));
  kitFinish({ run, out });
  const kit = JSON.parse(readFileSync(join(out, "upload-kit.json"), "utf8"));
  assert.match(kit.description, /Altered or synthetic content: 1 shot\(s\) are 3D reconstructions/);
  assert.ok(kit.advice.some((/** @type {string} */ a) => /set "Altered or synthetic content" to Yes/.test(a)));
});
