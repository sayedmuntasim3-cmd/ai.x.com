ONE BIG TASK: PUT THE OWNER'S IDEA-FILM AGENTS TO WORK IN THE VOICEOVER FILM
Repo: sayedmuntasim3-cmd/ai.x.com. Work from the latest main. Do the parts IN ORDER in this one chat, and do not stop after one part.
If your shot-scripts task (SHOT-SCRIPTS) is not merged yet, finish it first.

READ FIRST: docs/AGENT_MAP.md. It says where every agent lives and gives the recipe for moving an Idea-film role into the voiceover film.

WHY
- On 4 Dec 2026 the owner chose Voiceover → video as the main product for growing his YouTube channel.
- The Boss decided: reuse the owner's paid roles before building new ones.
- Today, 32 model roles and about 27 code roles run only in the Idea film (engine/src/film-run.mjs).
- Two Claude workers are already moving these:
  - the research roles, as engine/src/research-crew.mjs;
  - the Boss review round and viewer panel, as a pre-render revision.
- DO NOT touch those roles or engine/src/voice-visuals.mjs picture planning. Everything below is yours.

RULE FOR EVERY ROLE YOU MOVE
- Reuse its existing words, from prompts/4 via local/role-craft-build.mjs, and its existing code. Never copy them.
- Keep a code-only fallback for when there is no brain. Stay within the free brain limits (worker/groq.mjs, engine/src/brain-budget.mjs).
- Its result must CHANGE the film or its upload kit, not only write a report.
- Update its ROLE_STATUS note and docs/AGENTS_AT_WORK.md. Add a test.

PART 1. The upload kit, so every film is ready to upload
Squad 10, Viral SEO & Thumbnails, in prompts/4. Roles: audience-title, audience-metadata, audience-thumbnail, audience-midpoint, audience-cta, story-chapter-arc, audience-platform-specs.
- Extend engine/src/voice-crew.mjs packagingPack with the full squad-10 craft.
- It produces:
  - 10 title candidates, ranked, with the title contract (the first 30 seconds of the film must pay off the title);
  - a description with sources;
  - YouTube chapters from the real scene timings, with the first chapter at 0:00 and each chapter at least 10 s;
  - tags;
  - a pinned comment;
  - a mid-film re-hook line.
- Make 3 thumbnail variants with render/thumbnails.mjs: the film's strongest real frame, plus 2-4 big words, passing the existing style gate.
- Put everything in the film artifact (upload-kit.json and upload-kit.md) and show it on the film page in the studio, in en and bn, through engine/src/messages.mjs.
- Never promise views.

PART 2. Safe for YouTube and advertisers
Roles: quality-defamation, quality-sensitive-context, quality-claim-language.
- Run them on the owner's transcript.
- Flag lines that blame a named living person or company without a source.
- Flag graphic descriptions of death, and absolute claims ("the worst ever").
- Write each finding with its timecode into upload-kit.md as advice to the owner.
- Never edit his words. On screen, never show a graphic image of a victim; add that to the picture refusal rules in code.

PART 3. The owner's own voice, cleaned
Roles: voice-voice-guardian, voice-tone-dynamics, and the planned voice-repair-engineer (build it).
- Use only free ffmpeg filters: high-pass, gentle de-noise (afftdn/arnndn when available), de-ess, light compression.
- Target loudness: -14 LUFS integrated for YouTube. Keep the existing LRA gate; never lower it.
- Measure before and after, and save it in the film report.
- If the cleaned voice measures worse, keep the original.

PART 4. Pictures look like a real documentary
Roles: cinematography-shot-variety, cinematography-lens-language, cinematography-environment, editing-b-roll-balance, footage-provider-coverage, footage-metadata, and the planned color-archive-grade (build it with free ffmpeg).
- Shot variety: wide, medium and close are mixed. Distinct regions are cropped from one large archive photo instead of repeating it. Respect engine/src/footage-variety.mjs; do not change its repeat logic.
- Environment and establishing shots open each chapter (location now, map, wide).
- Archive grade: restore old photos and film with gentle denoise, deband and sharpen. Scale small archive stills up without a soft look. Apply it only to archive.
- Provider coverage: the report counts pictures per source, so the owner sees archives used before stock.

PART 5. Captions
Role: quality-subtitle-text.
- Burned captions are optional. Always produce an .srt from the real word timings.
- Names are spelled as in the script, there are at most 2 lines and 42 characters per line, and no line ends on a weak word.
- Put the .srt in the artifact for YouTube upload.

PART 6. Checks, PR, merge (your merge rules)
- Run npm test, cd engine && npm run typecheck, and npm run check. Run cd engine && npm run sync after engine/src edits.
- Fetch main again before each PR and keep the other workers' changes.
- One PR per part is fine. Merge each one only when CI is green and the preview returns 200 on /, /studio/ and /api/health; then verify production.
- Update docs/AGENT_MAP.md (place 5 table) and docs/AGENTS_AT_WORK.md.
- Write docs/missions/round3/VOICE-AGENTS-PORT-LOG.md. It lists each role moved, the file, the test, and what it changed in a real film.
- Never lower a gate, critic or test threshold. Never change the landing page look. Zero cost.

DONE MEANS
- The voiceover film artifact holds upload-kit.json and .md, 3 thumbnails, an .srt, the safety advice, and the cleaned voice with before/after loudness.
- The archive grade and shot variety show in the film.
- Every moved role's ROLE_STATUS note names where it runs in the voiceover film.
- The PRs are merged with production checked.
