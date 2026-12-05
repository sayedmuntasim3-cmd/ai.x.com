import assert from "node:assert/strict";
import test from "node:test";
import { entryPoints, importsOf } from "./wiring-check.mjs";

test("box 15: entry points are the files a workflow runs with node, imports are followed from real files", () => {
  const yml = "run: |\n  node local/voice-film.mjs --out run\n  node --max-old-space-size=4096 render/render-film.mjs --x 1\n  echo node not-a-file\n";
  assert.deepEqual(entryPoints(yml), ["local/voice-film.mjs", "render/render-film.mjs"]);
  const src = 'import { a } from "../engine/src/timeline.mjs";\nconst m = await import("./clip-probe.mjs");\nexport { b } from "../engine/src/motion.mjs";\nimport x from "node:fs";\nimport y from "./does-not-exist.mjs";';
  assert.deepEqual(importsOf("render/render-film.mjs", src).sort(), ["engine/src/motion.mjs", "engine/src/timeline.mjs", "render/clip-probe.mjs"]);
});
