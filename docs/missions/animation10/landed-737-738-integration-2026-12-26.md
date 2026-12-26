# Preserve chronology and source cards when integrating #737 and #738

Main `668d364840fe7d33ec7c36fa3ab79de80d791f21` adds room choices and lets a reconstruction fit beside a title. Integrated main into this draft only; no production merge. Two conflict files combine both branches' logic and tests.

* The existing explicit Teton phase-reset guard now records the actual matched spoken cue as a lower bound for those guarded event shots. The expressly selected opening remains an exception at zero. Round upward to the first valid frame before selecting a source shot; never absorb stock before that frame. The beside-title search cannot borrow space before the bound. Final phase-end check still rejects shifts across the reset.
* Exact 741 words show the 8.97s reset and the later "crest" at 847.17s. In a deliberately tight title-adjacent fixture, ordinary cinema can start earlier (as #737 intends), but this guarded event must leave the original pictures alone. A safe spot after a title remains usable and the title is kept. A cue near a frame boundary never rounds backward. Preserve #738's choice of later room references and its historical-year range, plus the previous phase-safe repeated-phrase selection.
* All 79 scoped cinema/visual-plan/3D tests pass and strict engine typecheck passes. Initial test expectation corrected from 847.07 ("the") to the actual matched pattern start 847.17 ("crest").
* Actual source artifact 17850337470 (SHA-256 `8bca3db2d03631e37ff6b0d476742db1cba136f0fc9bbb0d281cf9a7879922ba`), 4,380 ASR words, 524 original shots, 48,854 frames of source intervals. Replay the exact word/shot clocks against the actual Teton bank (16 ready) and rooms bank (five ready, built 26 Dec 00:27:08 UTC). New room bank assets are not yet verified present. Use picture placeholders; protect actual source titles in the stricter reported replay. No new full-film render, audio, actual retention or visual quality score.

| Source-title-protected replay | Event reconstructions | Generic rooms | Authored cards |
|---|---:|---:|---:|
| Prior draft, event only | 17 | 0 | 45 |
| Integrated draft, event only | 17 | 0 | 45 |
| Integrated draft, five live rooms, current order | 17 | 5 | 44 |
| Integrated draft, ten ready room **fixture**, current order | 17 | 10 | 42 |
| Integrated draft, five live rooms, held authored-first order | 17 | 4 | 45 |
| Integrated draft, ten ready room **fixture**, held authored-first order | 17 | 7 | 45 |

All six preserve exactly 48,854 source interval frames (the pre-existing two-frame hole in the original source intervals is not newly introduced), all actual source titles and the single 0–6s opening before 8.97s. All guarded output frames satisfy their cue and reset bounds. The late failure-start reconstruction now begins 847.2s instead of 846.683s, on/after the matched 847.17s word. It keeps the same 852.314s end. Remaining chapter pictures/footage are not evaluated by this calculation.

**Held ordering defect:** five live rooms currently displace the 1978 law card. Ten-room fixture also displaces two named, authored cards (Stephen Wade and the testimony about the site). An isolated event-first/authored-second/rooms-third replay restores all 45 cards while keeping four real-bank room placements or seven fixture placements, respectively. No renderer patch applied while #726 and #733 remain open and edit the same renderer. The exact proposed ordering patch is retained as `room-priority-737-738-fixture-only.patch` for later review. These are plan results, not evidence of downloaded or rendered new rooms.

Replay with the small original artifact unpacked to a temporary directory containing `run/words.json`, `run/shots.json`, `run/visual-plan.json`, `teton-live.json` and `rooms-live.json` (the last two are separately fetched exact bank manifests):

```sh
node docs/missions/animation10/teton-741-737-738-replay.mjs "$PWD" replay.json /path/to/source
node docs/missions/animation10/teton-741-737-738-replay.mjs "$PWD" authored-first.json /path/to/source --authored-first
```
