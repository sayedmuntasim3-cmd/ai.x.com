import test from "node:test";
import assert from "node:assert/strict";
import { afterKind, offItsLine } from "../engine/src/after-event.mjs";
import { afterPicturesToTheirLines, seaBackdrops } from "./after-pictures.mjs";

const clip = (id, start, title, said, extra = {}) => ({ id, scene: id, type: "clip", still: true, url: `https://x/${encodeURIComponent(title)}.jpg`, sourceTitle: title, sourcePageUrl: "https://x/p", licence: "Public domain", start, end: start + 4, said, ...extra });

test("titles of the Deepwater film: the days after are told from the thing itself", () => {
  for (const [title, kind] of [["BP Oil Flood Protest NOLA Plug The Hole", "protest"], ["Bird Kennels at Pensacola FL bird rehab facility (4910730468)", "wildlife"], ["EPA Administrator Meets with Gulf Region Scientists (4599095896)", "officials"], ["Deepwater Horizon Boom Decon (8743618599)", "clean-up"]]) assert.equal(afterKind({ title })?.kind, kind, title);
  for (const title of ["Deepwater Horizon offshore drilling unit on fire 2010", "Q4000 over the damaged blowout preventer", "Coast Guard helicopter rescue crew with rescued victom", "2116 Teton Flood (6860058606)"]) assert.equal(afterKind({ title }), null, title);
});

test("a file number is judged by its caption, a stock library's tags are not judged", () => {
  assert.equal(afterKind({ title: "Defense.gov photo essay 100506-N-6070S-554", caption: "Contractors clean oil booms." })?.kind, "clean-up");
  assert.equal(afterKind({ title: "dam, reservoir, spillway, floodgate, water, bird, shoreline" }), null);
});

test("each kind stands under its own lines", () => {
  const bird = { title: "Flying pelican grand bay" };
  assert.equal(offItsLine(bird, "The gas was already rising fast."), "wildlife");
  assert.equal(offItsLine(bird, "Seabirds, sea turtles and dolphins were found dead."), "");
  assert.equal(offItsLine({ title: "Community Meeting in Dulac" }, "The presidential commission looked at the regulator."), "");
});

test("a protest under the cement gives way to a picture that speaks of the line; under the settlement it stays", () => {
  const video = [clip("A", 0, "BP Oil Flood Protest", "The cement was meant to seal the pipe"), clip("B", 4, "BP Oil Flood Protest", "The company agreed to plead guilty")];
  const r = afterPicturesToTheirLines(video, { bank: [{ url: "https://x/cement.jpg", title: "Cement mixing unit", licence: "CC0", sourcePageUrl: "https://x/c" }] });
  assert.deepEqual(r.changed.map((c) => c.id), ["A"]);
  assert.equal(video[0].url, "https://x/cement.jpg");
  assert.equal(video[0].licence, "CC0");
  assert.match(video[1].sourceTitle, /Protest/);
});

test("with no fitting picture the good one beside it goes on, but never past its time; then the shot keeps its own", () => {
  const video = [clip("A", 0, "Blowout preventer", "The machine on the sea floor"), clip("B", 4, "Dune Closing beach", "It could not cut the pipe"), clip("C", 8, "Dune Closing beach", "So it could not seal")];
  const r = afterPicturesToTheirLines(video);
  assert.equal(video[1].url, video[0].url);
  assert.deepEqual(r.kept, ["C"]);
  assert.ok(video.every((v) => v.url));
});

test("owned and designed shots are not touched", () => {
  const video = [clip("A", 0, "Protest march", "The cement", { owner: true }), clip("B", 4, "Protest march", "The cement", { graphic: { preset: "x" } })];
  assert.equal(afterPicturesToTheirLines(video, { bank: [{ url: "https://x/cement.jpg", title: "Cement" }] }).changed.length, 0);
});

test("a general picture stands only where the scene names what it shows", () => {
  const general = (c) => (/drill/.test(c.title ?? "") ? ["drill"] : null);
  const video = [clip("A", 0, "Blowout preventer", "The machine"), clip("B", 4, "drill bit workshop", "The managers praised the crew"), clip("C", 8, "drill bit, close", "The drill went down")];
  const r = afterPicturesToTheirLines(video, { general });
  assert.deepEqual(r.changed.map((c) => `${c.id} ${c.kind}`), ["B general"]);
  assert.equal(video[2].sourceTitle, "drill bit, close");
});

test("a clean-up picture with nothing fitting gives way to the sea, the rig or the fire, else to the line's words", () => {
  const make = () => [clip("A", 0, "Boom cleanup on a beach", "They decided the well was safe")];
  const video = make();
  const r = afterPicturesToTheirLines(video, { bank: [{ url: "https://x/fire.jpg", title: "The burning rig at sea", licence: "CC0", sourcePageUrl: "https://x/f" }] });
  assert.equal(r.changed.length, 1);
  assert.equal(video[0].url, "https://x/fire.jpg");
  const bare = make();
  afterPicturesToTheirLines(bare, { cards: 1, captions: [{ start: 0, end: 4, text: "They decided the well was safe" }] });
  assert.equal(bare[0].type, "card");
  assert.match(bare[0].text, /well was safe/);
});

const sea = { id: "sea", type: "clip", url: "https://cdn.pixabay.com/video/1.mp4", licence: "Pixabay Content License", sourcePageUrl: "https://pixabay.com/videos/id-1/", sourceTitle: "sea, ocean, wave, water", sourceIn: 3, start: 10, end: 14 };
const card = { id: "words", type: "card", shotType: "kinetic-type", start: 100, end: 104, text: "The pressure stayed steady." };
const context = { captions: [{ start: 0, end: 4, text: "The offshore well in the Gulf." }], duration: async () => 20 };

test("a late card uses unshown water beyond all uses, never recycling the same film for the next card", async () => {
  const video = [{ ...sea }, { ...card }, { ...card, id: "two" }, { ...sea, sourceIn: 10, start: 144, end: 148 }];
  assert.deepEqual(await seaBackdrops(video, context), ["words"]);
  assert.equal(video[1].backdropIn, 14.5);
  assert.equal(video[1].backdrop, sea.url);
  assert.deepEqual(await seaBackdrops(video, context), []);
  assert.deepEqual(video[0], sea);
});

test("a late card can fit ahead of the first use, leaving room at both ends", async () => {
  const v = { ...card };
  await seaBackdrops([{ ...sea, sourceIn: 5 }, v], { ...context, duration: async () => 9 });
  assert.equal(v.backdropIn, 0.5);
});

test("late backgrounds leave unrelated films, credited choices and unavailable or unsuitable footage alone", async () => {
  for (const override of [{ licence: "" }, { owner: true }, { elsewhere: true }, { eyes: { fits: false } },
    { sourceTitle: "ocean, wave, people, boat" }, { sourceTitle: "ocean, wave, dark, 3d" }, { sourceTitle: "sea, wave, naval battle" }]) {
    assert.deepEqual(await seaBackdrops([{ ...sea, ...override }, { ...card }], context), []);
  }
  for (const options of [{ duration: async () => 8 }, { duration: async () => null }, { duration: async () => { throw Error("offline"); } },
    { bad: new Set([sea.url]) }, { refuse: () => true }, { captions: [{ text: "The bridge was closed." }] }]) {
    assert.deepEqual(await seaBackdrops([sea, { ...card }], { ...context, ...options }), []);
  }
  for (const override of [{ locked: true }, { backdrop: "picked" }, { coldOpen: true }, { map: {} }, { moment: {} }, { graphic: {} }]) {
    assert.deepEqual(await seaBackdrops([sea, { ...card, ...override }], context), []);
  }
});

test("a black prefix tries the tail, unreadable windows never take a card", async () => {
  const v = { ...card };
  const donor = { ...sea, sourceIn: 6 };
  const tried = [];
  await seaBackdrops([donor, v], { ...context, usable: async (_, at) => { tried.push(at); return at > 1; } });
  assert.deepEqual(tried, [0.5, 10.5]);
  assert.equal(v.backdropIn, 10.5);
  for (const usable of [async () => false, async () => { throw Error("decode"); }]) {
    assert.deepEqual(await seaBackdrops([donor, { ...card }], { ...context, usable }), []);
  }
});

test("the encoded kinetic card keeps visible footage under the words", async () => {
  const { execFileSync } = await import("node:child_process");
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { renderFilm } = await import("./render-film.mjs");
  const { emptyShare } = await import("./clip-probe.mjs");
  const dir = mkdtempSync(join(tmpdir(), "zupona-sea-"));
  try {
    const file = join(dir, "source.mp4"), outFile = join(dir, "test.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=640x360:r=30:d=6", "-c:v", "libx264", "-preset", "ultrafast", file]);
    const v = { ...card, end: 102, scene: "SC0077", text: "The negative pressure test.", frames: 60, motion: "none", style: "plain" };
    await seaBackdrops([{ ...sea, end: 11 }, v], { ...context, duration: async () => 6 });
    assert.equal(v.backdropIn, 0.5);
    const timeline = { width: 640, height: 360, fps: 30, frames: 60, durationSeconds: 2, video: [{ ...v, start: 0, end: 2 }], notes: [], captions: [], music: [], sfx: [], narration: [] };
    const report = await renderFilm({ timeline, outFile, canonical: true, workDir: dir, part: { index: 0, count: 1 }, fetchClip: async () => file, graphics: !!process.env.CI });
    if (process.env.CI) assert.equal(report.stats.designedShots, 1, report.warnings.join("\n"));
    assert.equal(await emptyShare({ file: outFile, at: 0, span: 2 }), 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
