# Picture Boss: where it stands (24 Dec 2026, 15:25 UTC). Resume here

Session ids are not written here (public repository). Goal, targets: `PLAN.md`. Jobs and files: `TEAM.md`. Each part's state: `dN.md` on its branch.

## PR #692 (branch `claude/pictures-joint-1`): joins d1, d4, d5, d6 (step a) and d7
CI on 9009ce0: engine, eyes, master, Workers Builds green; platform was still running. Before the merge, in this order:
0. DONE 15:28 UTC: d1 (16dcc852, warn only) and d7 (534d27cb) joined and pushed; only d4's logo proof is still to come.
1. Join the newest `claude/pic-d1-measure` once it holds "mark and warn only" (last look: no swaps, no release block by default), `claude/pic-d7-look`
   (534d27cb or later) and `claude/pic-d4-footage` once its logo proof is rerun (79c013eb: code in, proof pending).
   `package.json` conflicts only on the test list: take the union. No session ids in the notes.
2. CI green on the new head; open the preview in a browser (key page loads, no console errors); merge under the owner's standing permission
   (CLAUDE.md, 23 Dec); then `/api/health` 200. If the permission system blocks the merge: stop, tell the owner, no other route.
3. A bank build is needed before the new clips reach a film (`bank-build.yml`; nobody has run it).
4. Then ONE proof film, not Teton first if another topic says more (Deepwater 51534959760 is the baseline: pictures 4.5, film 7.9). Tell "বস 2" before the start.

## Found today
- #686 is live but does nothing in a film: `guardTimeline` never got `bankLines`. Fixed in #692. So Teton run 51591905593 (started 13:10 UTC, about 4 h)
  shows the state BEFORE; it is only a baseline (best Teton: 51247132161, 8.0).
- Every bank clip was refused as "thumbnail not seen"; real colour photographs were recoloured; "1973 flood" locked Old River to the word "flood".
- The free 2B judge is weak: of 6 "sure" refusals on Old River 2 were right pictures; 3 of 9 changes were better. Hence warn only.
- Supply is the main limit (my opinion): St. Francis has 49 bank pictures for over 500 shots.
- T5 has two counts (holds in / out): Teton 62/6, Old River 53/13, Deepwater 69/7. A changed count is not a gain.

## Decisions
- Teton's 21 clips and all clips with unclear rights are borrowed (QUOTED), at most 4 a film. No burned-in TV logos.
- 2.39 bars off by default (they fill only 74 % of the frame, T17 wants 85 %); the owner was told and may ask for them back.
- `bankAi` stays unwired until Down 2 proves the label and the upload-kit disclosure (T19). d2's branch is not in #692 for that reason.

## Open work
| Down | Doing | Next |
|---|---|---|
| 1 | done (warn only; 32 eye verdicts saved); old session can be archived | fresh session: find a free local judge that agrees with the eye |
| 2 | St. Francis replay with wider library use, 20+ hidden pairs; T19 | second topic |
| 3 | banks; Old River bank marks Bonnet Carre as another structure (7231c64e); no report yet | St. Francis supply |
| 4 | logo refusal, rebuilt bridge named | wait for the first film with its clips |
| 5 | why shots stay empty; year guard | not twice: PR #665 (another session) has the after-event rule |
| 6 | b: score unused bank pictures for the fresh pass | c: press pages, if any left |
| 7 | bars comment, Teton after-render, logos T14 | casts, tilted swaths |
| 8 | shot length 4.1-5.7 s, reasons for moves, then-and-now | keep off #691's lines in weak-joins.mjs |

## Traps
- The account runs only a limited number of sessions at once. A new session may stay PENDING: archive the finished one, then send "Please start your job".
  Never open a second session for the same job. Two parts (5 and 8) run as background agents inside the previous boss session because of this.
- Locally 11 render/graphics tests fail (browser version), on main too; CI is green.
