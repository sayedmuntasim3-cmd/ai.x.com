# The picture engine and the visual recipe: what was built, what was measured (BIG-6)

> Task: `docs/missions/round3/BIG-6-picture-engine-and-visual-recipe.txt`. Owner's biggest problem: the picture
> does not match what the voice says (Hyatt run 47362989695, 2/10). Four parts, in order, in this one PR
> (`docs/missions/round3/WORK-BOARD.md` sends BIG-3 to BIG-6 next). Delete nothing; free only; no gate lowered.

## Part 1. The visual recipe of the top films — measured from free public data

### Changed
- `engine/src/visual-recipe.mjs` (new, pure):
  - `storyboardSpec` parses YouTube's public storyboard spec (`<sheet url with $L/$N>|w#h#frames#cols#rows#intervalMs#name#sigh…`)
    into levels; a level whose interval cannot place a frame in time is dropped, never guessed.
  - `storyboardFrames` maps every frame to its sheet, cell and second (the player's own seek previews).
  - `cutsFromDiffs` calls a cut only when the jump is at least 10 levels **and** 3× the film's own median jump
    (a slow pan is not a cut).
  - `cuesFromVtt` parses the public caption track; `firstNumberAt`, `wordsPerMinuteOf` read it.
  - `classOfKind` maps the local eyes' four-word answer to the eight picture classes (event-archive, map,
    diagram, text-card, document, face, stock, unknown). `unknown` is counted, never folded into stock.
  - `recipeOf` gives a film's `shotSeconds`, class shares, `graphicsShare`, `archiveShare`, `stockShare`,
    `firstNumberAtSec`, `disasterShownAtSec`, `wordsPerMinute`; an input that was not read gives `null`, never 0.
- `engine/src/craft-ledger.mjs`: `measureReference` takes the film's measured recipe; the visual measures leave
  that film's `unmeasured` list **only where they were really read**. `visualTargets` (medians over the films
  that were read) feed `targetsOf`, so `CRAFT_TARGETS` carries `shotSeconds`, `graphicsShare`, `archiveShare`,
  `stockShare`, `firstNumberAtSec`, `disasterShownAtSec`, `wordsPerMinute` and `visualFilms` (how many films
  stand behind them). A measure no film carries stays `null` and the house standard applies.
- `tools/research/measure-visuals.mjs` (new): for each reference film it reads the storyboard stills (decoded
  with the runner's ffmpeg into 8×8 luma signatures per cell — no image library, no video download), the public
  caption track, and the local eyes on 24 sampled frames; writes `docs/research/data/engineering-visuals.json`.
  Every missing tool is named (`unread`), and it exits 2 when nothing could be measured.
- `tools/research/build-craft-ledger.mjs`: reads `--visuals` and prints what it got; the weekly
  `youtube-watch.yml` job runs the measurement first (continue-on-error) and the ledger afterwards, and commits
  the visuals file with the ledger.

### Measured
- `node --test engine/test/visual-recipe.test.mjs`: **9 of 9 pass** (spec parsing, frame cells, cuts vs pans,
  captions, classes, the recipe, the disaster moment, the ledger merge, the median).
- `node --test engine/test/craft-ledger.test.mjs` (18 tests, with the new ones): pass.
- **Not measured here, and said plainly:** this VM's datacenter IP gets YouTube's bot wall (`LOGIN_REQUIRED`), and
  it has no ffmpeg, so no reference film was actually measured on this machine. The numbers appear when the
  Monday job (or the owner's own runner) runs `measure-visuals.mjs` where yt-dlp/ffmpeg reach YouTube. Until
  then `CRAFT_TARGETS` keeps those measures `null`, and `stockCeiling` falls back to the house share (0.25).

## Part 2. The picture engine: a line → its true picture, never generic filler

### Changed
- `engine/src/picture-engine.mjs` (new, pure):
  - `PICTURE_STEPS` is the order: script beat → topic bank → open archive → designed graphic → stock, and
    `stepOfPicture` says which rung a chosen picture came from (recorded for every line).
  - `namesLine`: does the picture's own title (or the eyes' description) name a **distinctive** word of the line
    spoken over it? Filler titles — crane, rebar, two workers, garage, tree, table, stock footage — never match.
    A line that names nothing distinctive returns `null` and is not counted either way. This is the exact failure
    the Boss measured (20 repeated generic clips).
  - `graphicForLine` is step 4: a timeline when the line says years, a number card when it says a figure, a quote
    card for a quotation, a document card for a report/hearing, a map for a place, else the shortest clause. A
    beat whose pictures were all refused therefore gets its own designed graphic, never a repeated clip.
  - `refusalSummary` tallies why the candidates never became pictures, by reason **and** by provider, from the
    search trace `chapterMedia` already writes (too-short, unreachable, none, unavailable, held/reused).
  - `pictureAudit` is the film's own number: `checked`, `matched`, `share`, `stockShare`, `archiveShare`, the
    counts per step, and the graphics each refused line asks for.
- `engine/src/voice-visuals.mjs`: runs `pictureAudit` on the plan that was really built (each scene's chosen
  assets, not the planned description), attaches `graphic` to a line that got one, tallies the refusals, and
  returns `pictures` / `refusals`; two messages say the matched share and the graphics that stand in
  (`voice.pictureMatch`, `voice.pictureLow`, en + bn).
- `local/voice-film.mjs`: saves both into `pictures-plan.json` (with the resume path).

### Measured
- `node --test engine/test/picture-engine.test.mjs`: **6 of 6 pass**.
- `node --test engine/test/voice-visuals.test.mjs`: 20 pass.

## Part 3. The picture auditor that fails the film, and the release rule

### Changed
- `render/film-agents.mjs`: new code role **quality-picture-match** (`pictureMatch(plan, o)`), which runs the
  audit above and `matchGate`:
  - **fail when the matched share is under 85 %** (`critic.pictureMismatch`, block, film-level);
  - **fail when generic stock is over the best films' measured share + 10 points** (`critic.stockShare`, block),
    with the house fallback (0.25 + 10) only while no film has been measured;
  - every miss is a warning naming the line and the picture shown (capped at 12 so the report stays readable).
- `engine/src/voice-crew.mjs`: the role runs on the pictures plan; its block findings join `shotFindings`, which
  the voice run writes into `agents-plan.json`, which the renderer reads into the critic — so the existing
  release gate refuses the film (`render/critic.mjs` line ~528 already folds crew plan findings in). The crew
  report gains the role's line.
- `render/autofix.mjs`: `critic.pictureMismatch` is added to `SHOT_CODES`, so a shot-level block of this kind is
  re-picked like the other picture blocks.
- `render/voice-delivery.mjs`: `delivery.md` gains a "Pictures against the words" section (matched share, stock
  share, the sources that gave a picture, the graphics that stand in). `writeDelivery` takes an optional `run`
  folder for it; `render/voice-runner.mjs` passes it.

### Measured
- `matchGate` and the 85 % floor are covered by `engine/test/picture-engine.test.mjs` (6 of 6).
- `node --test render/film-agents.test.mjs render/autofix.test.mjs render/voice-delivery.test.mjs` pass.
- `node --test local/voice-film.test.mjs` **could not run here**: `@anthropic-ai/sdk` is not installed on this VM
  (`npm ci` is not in this task). It is a module-not-found at import, not a failing assertion.

## Part 4. What is still wrong (honest)

- **No real film was run here.** The VM has no ffmpeg, no Playwright, no `node_modules`, and YouTube blocks its
  IP. So the matched share of a real Hyatt or Deepwater voice film is **not measured** by me; the audit runs in
  the voice run and reports it, and the gate reads it. A film must now be rendered on a machine that has ffmpeg
  and watched frame by frame before anyone calls the pictures fixed.
- **The audit reads titles, not pixels.** The local eyes' description is used when one is attached to a pick; the
  OpenCLIP rerank and the eyes remain the pixel evidence. A wrong picture whose title happens to name the line
  will still pass — the eyes and the critic's other agents are the guard for that.
- **`graphicForLine` makes a graphic *spec*, not pixels.** It names the kind and the text; the renderer's existing
  designed-moment path draws cards of this shape, but no film has been rendered here to look at one.
- Deaths, sensitive material: untouched by this PR (film-safety.mjs keeps its own rules).
