# Job 4 · picture exam · state (2 Jan 2027)

## Done
- Part 1 (PR #948, merged): 600 labelled pairs in `docs/missions/pictures10/eye-exam.json` (open 400) and `eye-exam-blind.json` (locked blind 200).
  100 per story: Deepwater, Hyatt, Surfside, Buffalo Creek, Sunshine Skyway, Johnstown. 50 shows, 414 topic, 135 wrong, 1 draw.
  437 hard. 4 used pairs came from saved films (Deepwater 53097949687, Hyatt 52329050440); the rest from public banks + scripts.
  Looked at every picture on contact sheets, judged by eye, never by title. Faults: text 109, cartoon 42, soft 9, repeat 133.
- Part 2 (PR #948, merged): 100 pairs labelled again blind (shuffled, new ids): 95/100 agreed. The 5 disagreements and 1 unclear pair were removed before choosing 600.
  Report: `docs/missions/pictures10/eye-exam-selfcheck.json`. Blind file says nobody may tune on it.
- Could not open: 3 candidate pictures failed download (deepwater-041 a .mp4 URL, deepwater-057 and deepwater-098 Wikimedia 429); not in the exam.
- Part 3: `docs/missions/pictures10/tools/judge-bench.mjs` has `--exam` (open 400), `--exam --blind` (blind 200), `--out <file>`, and `--check` (format check of exam + self-check). CI `.github/workflows/engine-checks.yml` runs `node docs/missions/pictures10/tools/judge-bench.mjs --check` on pushes/PRs touching the exam files.
- Part 4: `docs/missions/pictures10/WHY-RIGHT-PICTURES-LOSE.md` (83 lines): 60 Hyatt lines (run 52329050440) where a fitting picture was in reach but another was chosen — repeat rule 23, size rule 20, later pass 17; grouped, with exact code change under FOR THE LEAD. Deepwater run 53097949687 checked (25 of 29 prep picks replaced; no fitting alternate in reach).

## RUN NEEDED (judges not run here: no llama server in this sandbox)
1. Start the two local models:
   - Read (own brain): `llama-server -m Qwen3VL-4B-Instruct-Q4_K_M.gguf -c 8192 --jinja` on port 8080
   - See: `llama-server -m gemma-4-E4B_q4_0-it.gguf --mmproj gemma-4-E4B-it-mmproj.gguf -c 4096 --image-max-tokens 256 --jinja --reasoning-budget 0` on port 8081
2. Run the exam and keep the result files:
   - `ZUPONA_OWN_BRAIN_URL=http://127.0.0.1:8080/v1 ZUPONA_JUDGE_SEE_URL=http://127.0.0.1:8081/v1 node docs/missions/pictures10/tools/judge-bench.mjs --exam --out run/eye-exam-open.json`
   - `ZUPONA_OWN_BRAIN_URL=http://127.0.0.1:8080/v1 ZUPONA_JUDGE_SEE_URL=http://127.0.0.1:8081/v1 node docs/missions/pictures10/tools/judge-bench.mjs --exam --blind --out run/eye-exam-blind.json`
3. Format check only: `node docs/missions/pictures10/tools/judge-bench.mjs --check`

## Notes
- Truth rules: pictures from the story's own bank/film; no other place shown as this story.
- The 3 failed downloads and the 1 unclear pair are written here, as the job asks.
- No judge score is claimed; only the format check and the by-eye labels were run.
