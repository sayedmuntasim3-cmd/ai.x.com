# Explainer animations: what was built, what was measured, what was not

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
- `node --test render/graphics/motion-kit.test.mjs`: **14 of 16 pass**, including every new test
  (primitives draw, the projection is pure, camera/reveal/beat/split are on the page, `beatTime` holds
  and resumes). The 2 browser tests could **not run here**: Playwright's Chromium binary is installed but
  the VM lacks its system libraries (`libglib-2.0.so.0`) and there is no root to install them. CI's
  "Engine checks" job installs `--with-deps chromium` and runs the same file.
- The generated page's own script was extracted and `node --check`-ed for both a full mechanism and a
  split: syntax OK.
- `cd engine && npm test`: **779 pass, 0 fail**; `npm run typecheck`: 0; `npm run check` (wrangler
  dry-run): 0; `npm run sync`: 108 modules copied.

### Not measured
- **No frame has been rendered here**: this VM has no ffmpeg, so no animation of a film was produced and
  watched. The engine's timing maths is tested; its pixels are not.

## Part 2. The 25 presets for the owner's 11 films
Not started. `MECH_PRESETS` still holds the 3 older drawings (well, cement, buckling).

## Part 3. animation-fx-qc
Not started.

## Part 4. Proof reel
Not started.
