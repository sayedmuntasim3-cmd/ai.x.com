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
  assert.match(readFileSync(join(out, "credits.txt"), "utf8"), /Beam A \| CC BY 4\.0 \|/);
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
