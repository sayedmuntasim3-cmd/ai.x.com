# P1 round 2 — the first film, built and measured here

Date: 1 Dec 2026. This round fixed the failure that stopped the last daily film, then built the Deepwater
Horizon film through the product's own pipeline, in this VM, with no key of any kind.

## 1. The failure that stopped a film for 3.5 hours

Run `46542450058` (Daily film hoover-dam) died at the words stage:

```
SC0155: type-missing (2 shots, 0 types)
```

A free brain wrote two shots on a scene line and left the `TYPE` field empty. The shot plan's own
consistency check turned that missing field into a stopped film.

Fix (`engine/src/shot-plan.mjs`, PR branch `freebuff/p1-proof-loop`):

- `repairSceneTypes(markdown, shots)` writes the `TYPE` list back from the shots the plan actually cut: one type
  per shot, in order, from the closed vocabulary. A blank or unknown type becomes `DEFAULT_SHOT_TYPE =
  "photo-2.5D"` — a still with a designed move, the one picture type that always has something to draw.
- `type-missing` is no longer a finding at all. What can still block is `shots-unplanned`: a line claiming more
  shots than the plan has, which would be a picture that does not exist.
- The plan reports what it repaired (`typeRepairs: { filled, trimmed, retyped }`).
- `engine/test/shot-plan.test.mjs`: the planned markdown with every `TYPE` field stripped still plans with zero
  findings, every line ends up with exactly one type per planned shot, an out-of-vocabulary type becomes the
  default, and the old expectation that a missing type blocks is replaced by these.

Checks: `npm test` engine **641 pass**, root **438 pass**, 0 fail; `cd engine && npm run typecheck` pass;
`npm run check` pass; CI "Engine checks" on the branch: see the run linked in `LOG.md`.

## 2. The film, built here

The narration from round 1 (the owner's 2,391 words, 16:08) went through the product's own local runner — the
same code path `voice-film.yml` runs on a GitHub runner:

```
node local/voice-film.mjs --audio narration.mp3 --kind narration --out p1film \
  --transcript transcript.json --script script.txt \
  --topic "Deepwater Horizon: the well that was already finished" --media
```

`transcript.json` was built from the narrator's own per-scene `alignment.json` files and the exact concat order
(`concat.txt`), so the word times are the narrator's, not a second recognition pass: **13,605 characters, 968.08 s,
identical to the master's length**.

What the run reported, and what it measured:

| Step | Result |
|---|---|
| Voice checked | 968.1 s, −13.5 LUFS, true peak −1.2 dBTP, 10 % silence |
| Long pauses | 9 shortened to 0.7 s (6.54 s of dead air out; the original file untouched) |
| Words | 2,391 heard, **all of them the script's, 100 % timed where heard** |
| Understanding | narration, English, **97 scenes** cut on the voice's own word times |
| Beats | plan written without a brain (no key, no API) |
| Shot plan | **223 shots**, median **4.36 s** (winners 4.5), 1.53–6.71 s, **0 findings** |
| Hook | score **10/10**, 9 picture beats in the first 30 s, title at **13.4 s** |
| Designed moments | **39** in 16 minutes = 2.4 a minute (critic floor 1.2) |
| Pictures | **147 of 147** shots found a licensed picture, 0 missing; 11 music cues composed |
| Packaging | title, 12 chapters, description (crew: 7 agents ran) |

The plan passes the critic's structural rules on paper before a frame is drawn. The film itself is rendering.

## 3. What this round still cannot claim

- Nothing here came from a GitHub run: this sandbox has no `gh`, no GitHub token, no Cloudflare token and no
  studio key, so no workflow could be dispatched and the Worker could not be redeployed.
- The `type-missing` repair is proven on the real plan above and on the test suite; it has not yet been seen on a
  fresh workflow run.
- The mp4 was rendered in this VM at the size stated in `FINAL.md`; the production render on GitHub runners is
  1920×1080.
