# The v2 scripts after the story doctor (22 Dec 2026)

`NN-name.txt` is the improved version to voice, `NN-name.notes.md` the notes line by line (Bangla) with the fact check.
The originals in `docs/voices/v2/` are untouched. Made by rule only (no model): the strongest moment opens the film, lines
about the film itself are cut, over-long sentences are split. Nothing was added, so no new fact can be wrong.
What rules cannot fix is in the notes: every script still has slow stretches that need a person or a turn.

Again for any script: `node local/script-doctor.mjs --script draft.txt --topic "Teton Dam" --out dir --lang bn` (add `--brain`
for a rewrite by the free brain), or the Script coach tab in the studio.
