# Explainer animations: what was built, what was measured, what was not

> **Boss, 5 Dec — NEXT after BIG-3:** do **BIG-6** (`docs/missions/round3/BIG-6-picture-engine-and-visual-recipe.txt`: the right picture for every line; the owner's biggest problem), then BIG-5, BIG-2, BIG-4, then BIG-7. What is still missing: `docs/missions/round3/REMAINING-WORK.md`. The full task files are in `docs/missions/round3/`.

The task: **every engineering failure is shown as a clear, correct animation** (BIG-3, `docs/missions/round3/`).
Four parts, in order, one PR each. This log is filled as each part lands, so nothing here is a claim
about work that is not in `main`.

## Part 1. The mechanism animation engine (this PR)

### Changed
- `render/graphics/motion-kit.mjs` (extended, never a second kit):
  - **Primitives** (`PARTS`, arrow functions in the kit's 160 x 90 box, each returning part objects):
    beam, column (with a lean when it fails), rod, plate, bolt, nut (hexagon), weld (zigzag bead),
    cable (a hanged tie that is paid out), deck, tower (tapering mast and cross member), dam body
    (trapezoid), spillway chute (curved channel), crack (jagged path that draws itself on, red only),
    pressure arrow, load arrows, iso box.
  - **Fake-3D isometric camera**: `isoProject()` is a pure, rounded projection (a drawing is
    byte-identical every render) and `isoSlab()` returns the front, top and side faces of a box.
  - **Camera move**: `cam: { orbit, push }` — a slow orbit (degrees, +/-4) or push (0-6 %) over the
    whole drawing, applied to the drawing's SVG per frame.
  - **Reveal**: `reveal: "cutaway" | "xray" | "exploded"`, with parts marked `reveal: "shell" | "core"`.
    The cutaway lifts the shell off its core, the x-ray drops the shell to an outline, the exploded view
    separates the parts outward and puts them back.
  - **Freeze-label-resume beat**: `beat: { at, hold, label }` and the pure `beatTime()` — the drawing
    holds on the failing frame, the label sits on it, then the motion carries on from where it held.
  - **Before/after split**: `split: { before, after }` — two drawings in one frame, the "after" one
    wiping in from the left over the "before" one.
  - `normMechanism()` now refuses an unknown `reveal` (or a part that is neither shell nor core), so a
    preset can never quietly lose the move it asked for. Steps, labels and captions keep the 4-words-a-line
    rule and the 6 % safe margins from PR #184.
- `engine/src/agent-roster.mjs`: ROLE_STATUS `animation-2d-animation` and `animation-3d-visualization`
  move from `planned` to `code`, each naming the module and the part that does its job.
- `public/studio/engine/agent-roster.mjs`: the studio's copy is synced (`cd engine && npm run sync`).

### Measured (this machine, 4 Dec 2026)
- `node --test render/graphics/motion-kit.test.mjs`: **16 of 16 pass**, including the two real-browser
  tests (a mechanism draws on, a failing part turns red, a morph reaches its end shape; the camera turns
  the drawing and the x-ray drops the shell).
  Chromium would not start on this VM (no `libglib-2.0.so.0` and no root), so its Ubuntu libraries were
  unpacked into `/tmp` and the run used `LD_LIBRARY_PATH` plus a local DejaVu font dir. Nothing of that
  is in the repo; CI installs them with `npx playwright install --with-deps chromium`.
- That run found a real bug in this PR and it was fixed: the new pane selector matched nothing because
  the drawing had lost its `.dA` wrapper, so nothing animated at all. The browser test caught it.
- The generated page's own script was extracted and `node --check`-ed for both a full mechanism and a
  split: syntax OK.
- `node --test render/graphics/motion-kit-layout.test.mjs` (not part of CI's `npm test`): 3 of 4 pass.
- `cd engine && npm test`: **779 pass, 0 fail**; `npm run typecheck`: 0; `npm run check` (wrangler
  dry-run): 0; `npm run sync`: 108 modules copied.

### Found, not fixed here (pre-existing, on `main` too)
- `motion-kit-layout.test.mjs` fails the same way on `origin/main` before this PR: at 5.5 s the kicker of
  the `well` preset sits **1 px** above the 5 % title-safe area (`48,26,190,53`), because the kit's slow
  push (`KIT_PUSH`, +2.4 % over the whole drawing) grows the stage outward. Every kit graphic, not only a
  mechanism, is pushed past that margin by a hair on its last frames. It is left for part 3's
  `animation-fx-qc`, which measures the safe area on every rendered animation anyway.

### Not measured
- **No frame has been rendered here**: this VM has no ffmpeg, so no animation of a film was produced and
  watched. The engine's timing maths is tested; its pixels are not.

## Part 2. The 25 presets for the owner's 11 films (this PR)

### Changed
- `render/graphics/motion-kit.mjs`: `MECH_PRESETS` now holds **25 drawings**, the 3 older ones (well,
cement, buckling) plus 22 curated for the owner's eleven films, built from the Part 1 primitives so each
is a short readable spec: Hyatt (one hanger rod, the two-rod-set design, the box beam weld seam, the nut
pulling through), Tacoma (torsional flutter, plate girder against a deep truss), Silver Bridge (eyebar
crack, pin joint), I-35W (gusset plate, truss load path), Deepwater (BOP stack, the mud-weight window),
Oroville (spillway head cut), Johnstown (clogged spillway, overtopping), Champlain (punching shear, rebar
corrosion), molasses (fatigue at the manhole, hoop stress bulge), Teton (piping through the core),
St. Francis (uplift, weak abutment slide). Each has its failing part marked, so it turns red.
- `mechanismPresetFor`: reads a sentence for those mechanisms, most specific first, so a diagram card the
director writes picks the right drawing; the BOP keeps its older, more detailed drawing (`templates.mjs`).
- `scripts/build-shot-scripts.mjs`: a mechanism beat now attaches the curated preset for **its own
narration sentence or its own show line**, keeping the written data as the fallback. The eleven scripts
were regenerated: 13 of the 14 curated mechanism beats now name a preset (the BOP is the exception).

### Measured (VM, 5 Dec 2026)
- `node scripts/build-shot-scripts.mjs`: 11 scripts written, every one `ok` (4.0 kinds/min, kit share 9-16 %).
- `node scripts/build-shot-scripts.mjs --check`: exit 0.
- `node --test engine/test/shot-script.test.mjs`: pass.
- `node --test render/graphics/motion-kit.test.mjs`: **18 pass, 0 fail, 2 browser tests skipped**
  (Playwright is not installed here). New tests: exactly 25 presets; every preset draws with its source
  line and no line over four words; a sentence for each of the 25 routes to its preset; every shot
  script's mechanism beat names a curated preset; the preset proof reel is 25 scenes.

### Not measured
- **No frame rendered and no real voice film made on this VM**: no `ffmpeg` and no Playwright here. The
  drawings are proved drawable as pages; their pixels are for Part 4's reel on a machine with both.

## Part 3. animation-fx-qc (this PR)

### Changed
- `render/graphics/animation-fx-qc.mjs` (new): measures an animation page the way the viewer sees it -
  (1) frozen frames, from a hash per sampled frame (`motionReport`); (2) title-safe overflow of every
  text element, 5 % box, 2 px tolerance for the kit's own slow push (`safeBox`, `boxOverflow`,
  `marginProblem`); (3) the failing part actually turning forest red. CLI:
  `node render/graphics/animation-fx-qc.mjs [--out file] [preset ...]` writes
  `docs/missions/proof/motion/fx-qc.json` for all 25 presets. Report-only: it never changes a gate.

### Measured
- Its pure maths is tested in `render/graphics/motion-kit.test.mjs` (safe box, overflow, tolerance,
  frozen runs, the all-frozen case): pass.
- The browser measurement itself **did not run here** (no Playwright, no ffmpeg): the module says so and
  exits 2 rather than passing silently.

## Part 4. Proof reel (this PR)

### Changed
- `render/graphics/motion-kit-reel.mjs`: `presetScenes()` exports the 25 curated drawings as a 3 s-each
  reel (70 s after the 24 xfades), and `--presets` renders it to
  `docs/missions/proof/motion/presets/presets-reel.mp4` with its contact sheet and JSON, in the film's
  own renderer. The existing kit reel is unchanged.

### Measured
- `node --test render/motion-kit.test.mjs`: the preset reel is 25 scenes, 70 s.
- `node --test render/motion-reel.test.mjs`: pass.

### Not measured
- The MP4 itself: **this VM has no ffmpeg and no Playwright**, so no reel was rendered. Run
  `node render/graphics/motion-kit-reel.mjs --presets` on a machine with both, then read
  `presets-reel.json` and `fx-qc.json`.

## Polish of the 25-preset reel (Boss's read, 5 Dec) — this PR

### What he saw
In `presets-reel.mp4` the labels collided or were cut: "One rod" over "Atrium ceiling", "BOP stack" over
"Shear rams", "One gusset plate" cut, "ising water" cut at the left edge. The mechanisms also read as flat line
drawings next to the top channels' animations.

### animation-fx-qc now FAILS on exactly that
- `animation-fx-qc.mjs` + `motion-kit.mjs` measure the **label geometry from the spec, without a browser**:
  - `labelWidth` / `labelBoxOf` (the 3.1 px extra-bold label, its 1.1 px stroke included) and
    `mechanismLabels`, which puts every label box where it lands at its **worst frame**: the kit's own 2.4 %
    push and drift, then the camera at its fullest (rotate `orbit`, scale `1 + push`).
  - `collisionReport` — two labels overlapping on both axes by more than 2 px.
  - `layoutReport` — the collisions plus every label outside the title-safe area, checked against the 5 %
    safe box **plus 1.5 % slack** for the difference between the advance table and the browser's own text
    metrics (a stricter rule, never a looser one).
  - `node render/graphics/animation-fx-qc.mjs --layout` runs it with no browser and exits 1 on a finding;
    the pixel QC (`qcAnimation`, `qcAllPresets`) adds the same findings to its report.
- Wired into CI: `engine-checks.yml` runs the layout gate in the tests job and the pixel QC in the platform
  job (which has Playwright).
- Tests: `render/graphics/motion-kit.test.mjs` — the gate fails a stacked pair and a label cut at the edge,
  every one of the 25 drawings passes at 1920×1080 **and** 1280×720, and every drawing carries the camera and
  the freeze beat.

### The five drawings it found and the fixes
| Preset | Found | Fixed |
|---|---|---|
| hanger-rod-single | "Atrium ceiling" 27 px above the top safe edge | label moved to y = 11.5 |
| torsional-flutter | "Wind" 21 px left of the safe edge | label moved to x = 20 |
| bop-stack | "BOP stack" overlapped "Shear rams" by 219×29 px | "Shear rams" moved from y 42 to y 52 |
| tank-fatigue | "Tank wall" 48 px outside the left edge | label moved from x 22 to x 36 (end-anchored) |
| overtopping | "Rising water" 146 px outside the left edge — **the boss's "ising water"** | label moved from x 18 to x 38 |
| well, bop-stack | "Seabed" 30 px outside the left edge once the 1.5 % slack was added | label moved from x 10 to x 16 |
| overtopping | "Downstream toe" 3 px below the bottom edge | label moved from y 82 to y 80 |

After the fixes: **25 of 25 drawings pass** the layout gate at both sizes.

### So it is not a flat line drawing (Part 1's moves, now on every preset)
- `presetSpec` gives every curated drawing, unless it asks for its own: `cam: { orbit: 1.2, push: 0.012 }`
  (a slow turn and push of the whole drawing) and a `beat` on the failing step — the drawing holds on the
  moment it gives way, the failing part is named in the red freeze label, then the motion resumes.
- The freeze now lands on the failing step's own second: `FREEZE_JS` converted the step index straight into
  seconds (so "give way" froze at 3 s in an 8 s drawing). It now computes
  `.5 + step * (T - 1.3) / steps`, the failing step's real time in the drawing.
- A preset that names its own `cam`, `beat` or `reveal` keeps it exactly.

### Not done, said plainly
- **The cutaway is not on all 25.** `reveal: "cutaway"` needs parts marked `shell`/`core`, and most drawings
  have no enclosing body to cut away; forcing one would draw an invented shell. It stays available and is used
  where the drawing has a body (the BOP stack, the dam and tank drawings can be marked next). The camera and
  the freeze beat work on all 25 and need no extra parts.
- **The true isometric rebuild (isoSlab boxes) is not done for all 25 either**: it changes every drawing's
  geometry, and a wrong projection is worse than a clean flat section. The camera move gives depth of motion
  now; a per-preset isometric rebuild should be done one drawing at a time with a human looking at the frame.
- **No frame was rendered here** (this VM has no ffmpeg/Playwright). The geometry is measured in the spec; the
  pixels are measured by the CI job, and the reel must be re-rendered on a machine that has ffmpeg before the
  boss looks again.
