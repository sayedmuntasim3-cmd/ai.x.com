// One page per cutaway: the flat drawing of a sentence beside the 3D shot that takes its place (JOB 04, "a sheet of
// flat against 3D for each"). Run in failure-3d.yml's stills job:  node render/cinema/flat_sheet.mjs cut-earth-dam <stills> <out>
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { replay } from "../../scripts/check-visuals.mjs";
import { MOTION_TEMPLATES } from "../graphics/motion-kit.mjs";
import { loadPlaywright } from "../graphics/render-graphic.mjs";
import { CUTAWAYS, withCutaways } from "../cutaway-clips.mjs";
import { sentenceShows } from "../explain-general.mjs";

const SCRIPTS = ["v5/22-old-river-control-v7", "v5/23-teton-dam-v7", "v5/24-johnstown-flood-v7", "v5/25-st-francis-dam-v7", "v6/13-oroville-dam-v7", "v6/16-i35w-bridge-v7", "v6/20-tacoma-narrows-v7"];
/** No script of ours tells of these three yet: one plain sentence each, so the flat drawing can still be set beside it. */
const SAMPLE = {
  "cut-tall-building": { scene: "gColumns", a: "hold", g: { thing: "Floor", support: "Columns", load: "Weight" }, said: "Columns carry the weight of every floor above them, all the way down to the ground." },
  "cut-oil-well": { scene: "gWell", a: "drill", g: { cement: true, mud: true }, said: "They drill the well down through the rock and then cement the steel casing in place." },
  "cut-tunnel-boring": { scene: "gLayers", a: "pile", g: { thing: "Ground" }, said: "The machine works its way forward through one layer of ground after another." },
};

/** The first card in our scripts that each shot of `sequence` takes. */
function placed(sequence) {
  const cards = new Map();
  for (const f of SCRIPTS) {
    const url = (end) => new URL(`../../docs/voices/${f}${end}`, import.meta.url);
    const plan = JSON.parse(readFileSync(url(".visuals.json"), "utf8"));
    const r = replay(readFileSync(url(".txt"), "utf8"), { never: plan.never, drawings: plan.drawings, facts: existsSync(url(".facts.md")) ? readFileSync(url(".facts.md"), "utf8") : "" });
    for (const v of r.video) {
      const s = v.graphic?.data?.failure;
      if (s?.sequence === sequence && !cards.has(s.shot)) cards.set(s.shot, v);
    }
  }
  return cards;
}

const [sequence, stills, out] = process.argv.slice(2);
if (!CUTAWAYS[sequence]) throw new Error(`no cutaway "${sequence}"`);
const cards = placed(sequence);
const browser = await loadPlaywright().chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const flat = async (card) => {
    const f = { width: 1920, height: 1080, seconds: card.frames / 30, fps: 30 };
    await page.setContent(MOTION_TEMPLATES[card.graphic.template].html(card.graphic.data, f));
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate((n) => { for (let i = 0; i <= n; i += 1) window.__seek(i / 30); }, Math.max(0, card.frames - 2));
    return (await page.screenshot({ type: "jpeg", quality: 85 })).toString("base64");
  };
  const rows = [];
  for (const file of readdirSync(stills).filter((x) => x.endsWith(".jpg")).sort()) {
    const shot = file.replace(/^\d+-|\.jpg$/g, "");
    const card = cards.get(shot);
    rows.push({ shot, flat: card ? await flat(card) : "", solid: readFileSync(join(stills, file)).toString("base64") });
  }
  if (!rows.some((r) => r.flat) && SAMPLE[sequence]) {
    const q = SAMPLE[sequence];
    const words = q.said.split(" ");
    // After a minute and a half of plain talk, because a film's opening takes no drawing.
    const lead = "We stood there and looked around us for a while. ".repeat(22);
    const r = replay(`${lead}${q.said} ${lead}`, { drawings: [{ quote: q.said, scene: q.scene, actions: [{ a: q.a, word: words[1] }], g: q.g }] });
    const card = r.video.find((v) => v.sequence);
    if (card) rows[0].flat = await flat(card);
  }
  const cell = (b64) => (b64 ? `<img src="data:image/jpeg;base64,${b64}">` : "<div>no flat drawing on such a line in our scripts</div>");
  await page.setViewportSize({ width: 1600, height: 40 + rows.length * 450 });
  await page.setContent(`<style>body{margin:0;background:#000;color:#ccc;font:22px sans-serif}h3{margin:0;height:40px;line-height:40px;display:grid;grid-template-columns:1fr 1fr;text-align:center}.r{display:grid;grid-template-columns:1fr 1fr;height:450px;align-items:center;text-align:center}img{width:800px;height:450px;display:block}</style><h3><span>Flat (before)</span><span>3D cutaway (after)</span></h3>${rows.map((r) => `<div class="r">${cell(r.flat)}${cell(r.solid)}</div>`).join("")}`);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  mkdirSync(out, { recursive: true });
  await page.screenshot({ path: join(out, `flat-vs-3d-${sequence}.jpg`), type: "jpeg", quality: 82 });
} finally {
  await browser.close();
}
