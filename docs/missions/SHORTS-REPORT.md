# Shorts Phase 6 — interim acceptance report and integration handoff

**Fact: NOT ACCEPTED.** Research, picker, measured-evidence foundation, pixel diagnostic, and delivery UI are separate tested PRs. Actual crop/caption/loop changes, calibrated judge, integrated real film comparisons, and nine 8+/10 Shorts have NOT been demonstrated. No deployment or merge by this workstream. Owner's integrator retains responsibility for joint test/merge.

## 1. PRs and CI (24 Dec 2026, 06:45–06:47 UTC)

| PR | Branch | Scope | Evidence |
|---|---|---|---|
| #675 | dot/shorts-phase0-plan | Plan/log | 22/22 targeted tests on inspected base; root not certified |
| #676 | dot/shorts-phase1-evidence | 44 niche metadata samples (22 train, 22 held-back) | Docs only; benchmark visual fields null |
| #677 | dot/shorts-phase2-evidence | Measured judge foundation | [51512633929](../../actions/runs/51512633929): engine + strict check passed; platform initially cancelled during ffmpeg install; one cancelled-job retry accepted, pending at report |
| #678 | dot/shorts-phase3-picker | Grounded 3–7-word hook/cues and optional opening match | [51517188237](../../actions/runs/51517188237) engine AND platform success including full tests, layout, animation QC, Cloudflare build |
| #679 | dot/shorts-viral-research | Expanded English-language benchmark | 719 distinct public listings; 429 >=30M, 67 >=100M; docs-only, no playback/retention/geography evidence |
| #680 | dot/shorts-phase4-pixels | Standalone video-only probe | [51521504038](../../actions/runs/51521504038) engine AND platform success |
| #681 | dot/shorts-phase5-delivery | Stable IDs and honest per-Short kit/status | [51526201053](../../actions/runs/51526201053) engine AND platform success, 43/43 focused tests, strict typecheck |

All seven open; no writer merges. Exact heads in the PR links. The code CI successes do not mean the video scores pass. A rerun is not yet a pass.

## 2. Acceptance A1–A13

| ID | State | Actual finding / next reproducible action |
|---|---|---|
| A1 | PARTIAL | CI both jobs green on #678/#680/#681. #677 engine green, platform retry pending. Run `npm test` and existing strict typecheck/Cloudflare CI on combined branch. Docs-only PRs do not establish full test results. |
| A2 | NOT PROVEN | 44 niche listings, deterministic seed shorts-bar-20261224-v1. 22 holdback, no fit to missing video evidence. Collect permitted visual/time data and freeze all thresholds on train before measuring tied ranks Spearman >=0.4 vs log(views) on heldback. |
| A3 | PARTIAL | Same Teton raw inputs produced identical evidence, but overall null. Repeat final numeric judge twice; difference <=0.2. |
| A4 | NOT PROVEN | Need all 3 full sources and 9 before/after outputs. New overall >=8 AND all 11 dimensions >=7. No substitute for standalone clips. |
| A5 | NOT PROVEN | Old Teton 3 opening hook texts are 12 words. Replay candidate choices 6/4/6 words, 1/3 opening match candidate, actual first-second moving event unverified. Review 9/9 decoded first seconds. |
| A6 | NOT PROVEN | Teton 4,618 decoded frames; 2,064 crop flags among 4,202 valid boxes, 416 unknown, not proven bar count. Short 2 two 2.633s central low-change stretches. Run existing pixel/motion and master black/freeze probes, inspect flags, verify 0 bars/0 frozen stretches/no source hold >2.5s. |
| A7 | NOT PROVEN | Teton ASS 142/143,134/134,137/137 timed token matches; one zero-duration unresolved. Right margin declaration 7%, not compliant 12% exclusion proof. Actual glyph bounds and readable 360x640 captions still required. |
| A8 | BASELINE ONLY | Teton -14.1/-14.1/-14.0 LUFS, Old River original report -14.1/-14.1/-14.1. Run existing master meter/ebur128 on each of nine new MP4s; -14 +/-1. |
| A9 | PARTIAL | 3/3 selected Teton candidate ordered text cues, not verified semantic standalone story. Write actual source-words setup/turn/payoff per new Short; review meaning without full film. |
| A10 | NOT PROVEN | No intended long-film or Quran change. SHA256 same input film and compare exact 13-scorecard evidence before/after on same frozen run; no full replay yet. |
| A11 | PARTIAL | #681 mock runner/Worker tests show failed slot, actual next slot, refused upload and no fake readiness; full film delivery bad-input regression still to demonstrate on combined path. |
| A12 | PARTIAL | Plan lists reused modules; studio mirrors exact by existing invariant. Reviewer grep still due (no duplicate scorer/meter/owner logic). |
| A13 | PARTIAL | All 33 changed-file patches from #675–681 fetched; added-line regex checks for email, GitHub/OpenAI/Google key forms and PEM private-key header returned 0 matches. Not a full git history/secret detector nor claim that all personal details checked. Integrator run `git log -p main..HEAD` in local checkout with existing secret scan, confirm no credentials or personal details. |

## 3. Before/after artifact ledger (no invented after scores)

| Film/source | Original Short 1 | Original 2 | Original 3 | New render / calibrated score |
|---|---|---|---|---|
| [Teton 51131939625](../../actions/runs/51131939625) | 54.4s; -14.1; blurred; planned hook 12; 89.6% caption-time | 48.767s; -14.1; blurred; hook 12; 90.2% | 50.767s; -14.0; blurred; hook 12; 89.5% | All 3 absent / null |
| [Old River 51360071052](../../actions/runs/51360071052) | 52.267s; report -14.1; blurred; 88.3% caption-time | 53.966s; report -14.1; crop; 86.4% | 45.1s; report -14.1; blurred; 85.8% | All 3 absent / null |
| Unseen subject | Not chosen | Not chosen | Not chosen | All 3 absent / null |

Caption-time is not word completeness; original overall scores were never established. Teton finish ZIP ID 17603555052 SHA256 aa4fb371f4689bb0a38ed49750c961444541a1562864a8eaf59ae4808ddd2b83, run ZIP 17585529284 SHA256 7f4548393cc9bc4c18992e7670cb57508c88a0947cd90933ff9de25c73be0caa. Old River finish ZIP 17695583125 SHA256 490f6d414318d6c454373a4d475c508c42498cf1e348b1cdccc707524e1bb708, run ZIP 17684989255 SHA256 531adea157b04f7110d6223c57beb3660ef702a439bfcd906afaa9d13599f4f8. These are **not** complete source film MP4s. Original full Teton artifact 17598324673 (~626MB) failed connector download. Old River full archive ~1GB. Use accessible authorized complete MP4s with matching run words/shots/match-score, not the finished Shorts as source; no new full runs in parallel. No old River pixel job final results retained. Keep source digests.

## 4. Joint integration steps (integrator, not merged by this worker)

1. Review #675/#676/#679 reference docs; leave heldback samples untouched for tuning. Review #677/#678/#680/#681 together and resolve/retest on a joint branch from latest main. No long-film or Quran owners' files. Actual per-shot source motion/fit use existing matched evidence; do not promise story from a word list.
2. Wire optional `shots` and `matchRows` to narration `pickVoiceShorts` as in SHORTS-PICKER.md; pass cue and actual rendered frame evidence into report. #677 owns renderer edits, #680 standalone probe needs integration. Do not silently convert missing evidence into positive scores.
3. Fix actual renderer as per brief: use source subject-box geometry (35%+ subject, verify pixels), choose event footage opening and usable crop per shot; count fallback; no text-only opening; 3–7 spoken words within first second; actual phone-safe caption bounds, word/alignment/legibility; review low-motion, black/freeze and flash flags including source detail; truthful end/payoff/replay, voice/loudness. No new searches or original media required.
4. Map final measured judge schema to delivery; preserve stable ids and unknown/failed/missing, never mark ready without calibrated judge and actual delivered file + kit. Ensure no hidden bad Short and bad input cannot block full film.
5. Freeze authorized sources and original scorecards; run separately for three films, including one blind subject. Commands:
```sh
npm test
node render/shorts.mjs --run "$RUN_DIR" --film "$FILM_MP4" --out "$SHORTS_OUT"
node render/shorts-evidence.mjs "$RUN_DIR" "$SHORTS_OUT"
node render/shorts-pixel-evidence.mjs "$SHORTS_OUT"
sha256sum "$FILM_MP4"
```
Use base and combined branch separately on same inputs/outputs distinct, existing master meter and actual final frames; record every A1–A13 outcome, all 9 scorecards, side-by-side and exact artifact links. No fresh full-film start unless authorized quota and one-at-a-time; preserve original hashes. Only integrator can merge after joint test.

## 5. Audience research and limits

**Fact:** 719 public English listing IDs across three creators, not 719 watched videos. Numeric view labels rounded; no private viewer country, retention, actual visual timing, or causal evidence. Two genuine demonstrations among publicly displayed 500M+ examples; two subscriber milestone appeals excluded from production pattern. Top channels and their audiences are not interchangeable. Original 44 niche samples need actual visual measurements; the expanded set is not the heldback set.

**Opinion:** prioritize curiosity -> visible proof -> answer; actual event -> mechanism -> consequence; demonstration -> escalation -> result. Distinct original mini-stories instead of stock montage or copying a viral clip. Five actual top niche side-by-side comparisons are not possible with the presently available visual evidence; do not claim completed viewing or score. No protected external media fetched. Views not guaranteed.

**Blockers:** integrator must coordinate review/merge/combined test of the draft phases, and provide accessible fully authorized source MP4s with matching run artifacts. Benchmark needs permitted visual measurements of niche Shorts incl heldback; otherwise judge cannot be calibrated. No more redundant isolated phase PRs until those dependencies are resolved. This is an interim report; final phase-grade/score remains unmeasured.

**Phase log for integrator to consolidate (do not overwrite open #675 log):** #676 44 selected/22 holdback; #677 actual Teton ASS 142/143,134/134,137/137; #678 6/4/6-word hooks and 1/3 pre-render opening match; #679 719 listings; #680 4,618 decoded frames; #681 43 focused checks plus full CI; report is partial, zero accepted new Shorts.
