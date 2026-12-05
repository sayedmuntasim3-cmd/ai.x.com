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

## Part 2. The 25 presets for the owner's 11 films
Not started. `MECH_PRESETS` still holds the 3 older drawings (well, cement, buckling).

## Part 3. animation-fx-qc
Not started.

## Part 4. Proof reel
Not started.
