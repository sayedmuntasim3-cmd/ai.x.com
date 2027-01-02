import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { gatherDelivery, sendExtras, writeDelivery } from "./voice-delivery.mjs";
import { deliverExtras, sendThumbs } from "./voice-runner.mjs";

/** A finished voiceover film's three folders: run (prep), out (film artifact), shorts. */
function folders({ thumbs = 3, shorts = 3, kit = true, judge = "ran" } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "vdel-"));
  const run = join(dir, "run");
  const out = join(dir, "out");
  const sh = join(dir, "shorts");
  for (const d of [run, out, sh]) mkdirSync(d);
  if (kit) {
    writeFileSync(join(run, "upload-kit.json"), JSON.stringify({ title: "T", titles: ["T"] }));
    writeFileSync(join(run, "upload-kit.md"), "# Upload kit");
    writeFileSync(join(run, "packaging.json"), "{}");
    writeFileSync(join(run, "film.srt"), "1\n00:00:00,000 --> 00:00:01,000\nhi\n");
  }
  writeFileSync(join(run, "boss-review.md"), "# Boss");
  writeFileSync(join(run, "research-crew.json"), JSON.stringify({ seeables: [], shotsWithExactQueries: 12 }));
  if (kit) writeFileSync(join(out, "credits.txt"), "Picture | CC BY 4.0 | https://example.org/source");
  writeFileSync(join(out, "film.report.json"), JSON.stringify({ warnings: ["w"], durationSeconds: 60 }));
  for (const k of ["A", "B", "C"].slice(0, thumbs)) writeFileSync(join(out, `thumb-${k}.jpg`), "jpg");
  const made = [];
  for (let i = 1; i <= shorts; i += 1) { const f = join(sh, `short-${i}.mp4`); writeFileSync(f, "mp4"); made.push({ id: `short-${i}`, file: f, seconds: 30 }); }
  writeFileSync(join(sh, "shorts.json"), JSON.stringify({ shorts: [...made, { id: "short-9", failed: "ffmpeg exited 234" }] }));
  if (judge === "ran") writeFileSync(join(out, "film.judge.json"), "{}");
  else if (judge === "sheet") writeFileSync(join(out, "film.judge.sheet.json"), "{}");
  else if (judge) writeFileSync(join(out, "film.judge.skipped.json"), JSON.stringify({ why: judge }));
  return { dir, run, out, shorts: sh };
}

test("the kit, review and crew summary are copied into out/, so the film artifact carries them", () => {
  const f = folders();
  try {
    const g = gatherDelivery(f);
    for (const name of ["upload-kit.json", "upload-kit.md", "credits.txt", "packaging.json", "boss-review.md", "research-crew.json", "film.srt"]) assert.ok(existsSync(join(f.out, name)), `out/${name}`);
    assert.deepEqual(Object.keys(g.files).filter((n) => n.startsWith("short-")), ["short-1.mp4", "short-2.mp4", "short-3.mp4"], "a failed Short is not offered");
    assert.deepEqual(g.facts, { film: true, thumbnails: 3, kit: true, srt: true, shorts: 3, bossReview: true, crew: true, shotMatch: true, judge: "ran", gate: null });
  } finally { rmSync(f.dir, { recursive: true, force: true }); }
});

test("a film that lacks things is listed 'missing: ...' in delivery.json/.md and in its report, and is still delivered", () => {
  const f = folders({ thumbs: 0, shorts: 1, kit: false, judge: "Gemini never finished reading the film" });
  try {
    const g = gatherDelivery(f);
    const lines = [];
    const rec = writeDelivery({ out: f.out, facts: g.facts, log: (l) => lines.push(l) });
    assert.deepEqual(rec.missing, ["thumbnails", "kit", "srt", "judge"]);
    assert.deepEqual(rec.warnings, ["shorts"]);
    assert.match(rec.line, /^missing: 3 thumbnails, the upload kit, the .srt subtitles, the reference judge$/);
    assert.match(rec.lineBn, /^বাদ পড়েছে:/);
    assert.match(readFileSync(join(f.out, "delivery.md"), "utf8"), /MISSING: The upload kit was not made\./);
    const report = JSON.parse(readFileSync(join(f.out, "film.report.json"), "utf8"));
    assert.equal(report.warnings[0], rec.line, "the report says it first");
    assert.equal(report.delivery.ok, false);
    assert.ok(lines.some((l) => /^missing: /.test(l)), "and the log");
  } finally { rmSync(f.dir, { recursive: true, force: true }); }
});

test("each file goes to the studio by name; a 4xx is not retried; the checklist is measured without what the studio refused", async () => {
  const f = folders();
  try {
    /** @type {{ name: string, ct: string | null }[]} */
    const puts = [];
    const refuse = "short-2.mp4";
    const fetchMock = async (/** @type {string} */ url, /** @type {any} */ init) => {
      const name = new URL(url).pathname.split("/extra/")[1];
      puts.push({ name, ct: init.headers["content-type"] });
      return name === refuse ? new Response("too big", { status: 413 }) : new Response("{}", { status: 201 });
    };
    const c = { site: "https://s.example", id: "11111111-2222-3333-4444-555555555555", ticket: "tk", fetch: /** @type {any} */ (fetchMock) };
    const done = await deliverExtras(c, { out: f.out, run: f.run, shorts: f.shorts, sleep: async () => {} });
    const names = puts.map((p) => p.name);
    assert.equal(names.filter((n) => n === refuse).length, 1, "a 4xx is final");
    assert.equal(names.at(-1), "delivery.json", "the checklist goes last");
    assert.ok(names.includes("thumb-A.jpg") && names.includes("upload-kit.json") && names.includes("credits.txt") && names.includes("film.srt") && names.includes("boss-review.md"));
    assert.equal(puts.find((p) => p.name === "credits.txt")?.ct, "text/plain; charset=utf-8");
    assert.equal(puts.find((p) => p.name === "thumb-B.jpg")?.ct, "image/jpeg");
    assert.deepEqual(done.failed.map((x) => x.name), [refuse]);
    // The refused Short is not counted as delivered: two of three, a warning.
    assert.deepEqual(done.record.warnings, ["shorts"]);
    assert.equal(JSON.parse(readFileSync(join(f.out, "delivery.json"), "utf8")).warnings[0], "shorts");
  } finally { rmSync(f.dir, { recursive: true, force: true }); }
});

test("a studio that is down for a moment is retried; one that stays down is listed, never thrown", async () => {
  const f = folders({ thumbs: 1, shorts: 0 });
  try {
    let tries = 0;
    const c = { site: "https://s.example", id: "i", ticket: "t", fetch: /** @type {any} */ (async () => { tries += 1; return new Response("", { status: 503 }); }) };
    const r = await sendExtras(c, { "thumb-A.jpg": join(f.out, "thumb-A.jpg") }, { sleep: async () => {} });
    assert.equal(tries, 3);
    assert.deepEqual(r.sent, []);
    assert.equal(r.failed[0].name, "thumb-A.jpg");
  } finally { rmSync(f.dir, { recursive: true, force: true }); }
});

test("a film the master gate blocked says BLOCKED at the top of delivery.md, never 'everything is here'", () => {
  const f = folders();
  try {
    writeFileSync(join(f.out, "film.master-gate.json"), JSON.stringify({ verdict: "block", findings: [{ severity: "block", message: { en: "The renderer reported 5 problem(s): SC0005 picture could not be downloaded\nffmpeg log" } }] }));
    const g = gatherDelivery(f);
    assert.equal(g.facts.gate?.verdict, "block");
    const rec = writeDelivery({ out: f.out, facts: g.facts });
    const md = readFileSync(join(f.out, "delivery.md"), "utf8");
    assert.equal(rec.blocked, true);
    assert.match(md.split("\n").slice(0, 4).join("\n"), /BLOCKED/);
    assert.doesNotMatch(md, /Everything this film should come with is here/);
    assert.match(md, /5 problem\(s\)/);
  } finally { rmSync(f.dir, { recursive: true, force: true }); }
});

test("narration delivery keeps exact slots across render failure and upload refusal", async()=>{
  const f=folders();
  try{
    writeFileSync(join(f.shorts,"shorts.json"),JSON.stringify({kind:"narration",shorts:[
      {id:"short-1",failed:"/workspace/secret"},{id:"short-2",file:"/outside/no",start:0,end:30,seconds:30},
      {id:"short-3",file:"/outside/no",start:31,end:60,seconds:29}]}));
    const puts=[];
    const fetchMock=async (url,init)=>{const n=new URL(url).pathname.split("/extra/")[1];puts.push(n);return new Response("{}",{status:n==="short-3.mp4"?413:201});};
    const done=await deliverExtras({site:"https://s.example",id:"i",ticket:"t",fetch:fetchMock},{out:f.out,run:f.run,shorts:f.shorts,sleep:async()=>{}});
    assert.deepEqual(puts.filter(n=>n.startsWith("short-")),["short-2.mp4","short-3.mp4"]);
    assert.equal(puts.at(-1),"delivery.json");
    assert.deepEqual(done.record.shortDetails.map(s=>s.state),["render-failed","delivered","upload-refused"]);
    assert.equal(done.record.shortDetails[1].quality.ready,false);
    assert.doesNotMatch(JSON.stringify(done.record.shortDetails),/workspace|outside/);
  }finally{rmSync(f.dir,{recursive:true,force:true});}
});

test("the thumbnails go to the studio before the film, alone and without the checklist", async () => {
  const out = mkdtempSync(join(tmpdir(), "thumbs-first-"));
  for (const n of ["thumb-A.jpg", "thumb-C.jpg", "thumb-chosen.jpg", "thumbnails.json", "delivery.json", "upload-kit.json"]) writeFileSync(join(out, n), "x");
  /** @type {string[]} */
  const put = [];
  const r = await sendThumbs({ site: "https://s", id: "i", ticket: "t", fetch: async (/** @type {any} */ u) => { put.push(String(u).split("/extra/")[1].split("?")[0]); return new Response("{}", { status: 201 }); } }, { out });
  assert.deepEqual(put, ["thumb-A.jpg", "thumb-C.jpg", "thumb-chosen.jpg", "thumbnails.json"]);
  assert.equal(r.failed.length, 0);
  rmSync(out, { recursive: true });
  // The order in the film machine itself: drawn and sent, then the film, then the second look that never draws them again.
  const yml = readFileSync(new URL("../.github/workflows/voice-film.yml", import.meta.url), "utf8");
  const [gate, sent, film, again] = ["- name: Check the finished film", "voice-runner.mjs thumbs", "- name: Send the film to the studio (private)", "thumb-guarantee.mjs --keep"].map((x) => yml.indexOf(x));
  assert.ok(gate > 0 && gate < sent && sent < film && film < again, `${gate} ${sent} ${film} ${again}`);
});

test("delivery follows the final release decision even with every extra and a clean technical master", () => {
  const f = folders();
  try {
    const path = join(f.out, "film.master-gate.json");
    const check = () => writeDelivery({ out: f.out, facts: gatherDelivery(f).facts });
    writeFileSync(join(f.out, "film.mp4"), "mp4");
    assert.equal(check().blocked, true, "no gate for a rendered film");
    writeFileSync(path, "{");
    assert.equal(check().blocked, true, "unreadable gate");
    writeFileSync(path, JSON.stringify({ verdict: "pass", status: "draft" }));
    assert.equal(check().blocked, true, "old draft without reason codes");
    writeFileSync(path, JSON.stringify({ verdict: "pass", status: "draft", blockedBy: ["critic", "words"] }));
    const record = check();
    assert.equal(record.ok, false);
    assert.equal(record.blocked, true);
    assert.deepEqual(record.missing, ["gate"]);
    assert.match(readFileSync(join(f.out, "delivery.md"), "utf8"), /critic, words/);
    writeFileSync(path, JSON.stringify({ verdict: "pass", status: "released", blockedBy: [] }));
    assert.equal(check().ok, true);
    writeFileSync(path, JSON.stringify({ verdict: "pass" }));
    assert.equal(check().ok, true, "legacy technical pass");
  } finally { rmSync(f.dir, { recursive: true, force: true }); }
});
