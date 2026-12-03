# Every control, what it does, and whether it works

Scope: the five places (Home, Create, My films, Library, Account), the film page,
Guide, the 404 screen, and `/studio/`. Phone 390×844 and desktop 1440×900,
light + dark, English + বাংলা.

How this list was checked: every screen was rendered and clicked through in the
built site (`tools/smoke.mjs`, jsdom: hydration, all routes, both languages,
a running / stopped / ready film from the real route shapes). Anything that needs
the live Worker (a real film, the studio key, the archives) is marked as such —
it was read in the code but not run against production in this session.

## Shell (every screen)

| Control | What it does | Works |
| --- | --- | --- |
| Logo | Goes to Home (`#/`) | yes |
| Top nav: Home · Create · My films · Library · Account | Opens that screen; `aria-current` marks the open one | yes |
| Person icon (top right) | Opens Account. It used to leave for zupona.com (F2) | fixed |
| Theme button | Light ⇄ dark, remembered; the same control also sits in Account | yes |
| Bottom nav (phone) | The same five places, same names as the desktop nav (F3) | fixed |
| Skip link | Jumps to `#main` | yes (text fixed: it said "Skip to the studio") |
| Footer: Create · My films · Guide · zupona.com | Real screens; `zupona.com` is the only link that leaves the product (F8) | fixed |

## Home

| Control | What it does | Works |
| --- | --- | --- |
| Start creating | Opens Create | yes |
| My films | Opens My films — the film list is no longer missing from the landing page (F1) | fixed |
| How it works (3 cards) | Read-only | yes |
| Closing card: Start creating / Guide | Opens Create / Guide. "Visit Zupona" (left the product) is gone (F8) | fixed |

## Create — Idea

| Control | What it does | Works |
| --- | --- | --- |
| Idea / Voiceover switch | Switches product; look unchanged | yes |
| 1 · Describe your idea + counter | Writes the idea into the saved draft | yes |
| Wand ("Inspire me") | Types a sample idea into the box | yes |
| 2 · Length chips (3/8/15/30/40 min, Custom) | Sets the film's length | yes |
| Preset lengths dropdown, − / + | Same length, other steps | yes |
| More options (collapsed by default) | Opens the four options below | yes |
| Idea system | Sent as `notes` with the film and read by the run; follows the idea's words until picked by hand | wired (code path) |
| Age system | Same `notes`; also sets calm motion for children's films | wired (code path) |
| Style | `notes` + `motionLevel` (calm for observational/minimal/storybook) | wired (code path) |
| Music | `notes` | wired (code path) |
| 3 · Create documentary | Validates (≥12 characters, plain message), opens the brief sheet | yes |
| Brief sheet: Make my film | Starts the film with the studio key, then goes **straight to the film's page** | yes |
| Brief sheet: Copy brief / Keep editing / Close | Copies the brief (toast "Copied"), closes | yes |

## Create — Voiceover

| Control | What it does | Works |
| --- | --- | --- |
| 1 · Choose file / Record | Upload (mp3/wav/m4a/ogg, ≤200 MB, length read from the file) or record; shows name, size and length | yes |
| Play / Pause, Remove | Plays the chosen recording, or removes it | yes |
| 2 · What is it about? | Free text sent as the film's topic (placeholder "e.g. My grandfather's village…") | yes |
| Quran recitation (details) | Surah, reciter, scholar review | yes |
| Add your own photos or clips | Optional own media for the film | yes |
| 3 · Make my film | Uploads in parts (resumable), starts the film | yes (needs the studio key) |
| "Already made a film? See My films" | Loads the voiceover film list | yes (needs the studio key) |
| Studio-key dialog | Asks once, explains what it is, "Not now" is honoured | yes |

## My films

| Control | What it does | Works |
| --- | --- | --- |
| Refresh | Re-reads the films | yes |
| Film card | Opens the film page | yes |
| Empty state → Create a film | Opens Create | yes |
| Key notice → Open Account | Opens Account when no key is on the device | yes |
| Status | One status in plain words + the six-step bar (Uploaded → Ready) | fixed |

## Film page (running / stopped / ready)

| Control | What it does | Works |
| --- | --- | --- |
| ← My films | Back to the list | yes |
| The 16:9 frame | Shows what the film really is: the waveform while listening, the run's own chosen pictures (from the edit pack) with their sentences, then the finished MP4 in the same frame | fixed |
| Timeline bar | Real percent, stage and an estimate from the film's own elapsed time ("62 % · about 9 min left"); red at the reached percent when stopped | fixed |
| Try again (voiceover, stopped) | Re-starts the same film from the recording already saved — no new upload | yes |
| details | Opens the run's own log (GitHub) | yes |
| Download MP4 | The studio's short-lived download link | yes |
| Quality | Shown only when the run's report carries a score | yes |
| Edit this film → studio | Opens `/studio/` for shot swaps and own pictures | yes |
| 20 minutes with no progress | Says so instead of spinning | fixed |

## Library

| Control | What it does | Works |
| --- | --- | --- |
| Search + HD / 16:9 / licence filters | The existing open-archive search | yes (needs the Worker) |
| Example chips | Run a sample search | yes |
| "N connected archives" (details) | **Collapsed by default now** (F4); expands to the full list with licences | fixed |
| A picture | Opens the picture dialog with licence and source page | yes |

## Account

| Control | What it does | Works |
| --- | --- | --- |
| Studio key: status | "Connected" / "Not set" | fixed |
| Paste + Save key | Saves on this device only, never shown in full | yes |
| Remove | Forgets the key on this device | yes |
| English / বাংলা | Switches the whole shell, remembered | fixed |
| Light / Dark | Theme, remembered | yes |
| Today | Films made today, films running, free-brain status (`/api/health`) | fixed |
| Open the guide | Opens Guide | yes |

## Guide

| Control | What it does | Works |
| --- | --- | --- |
| How it works (3 steps) | Read-only | yes |
| Seven questions | Open/close, plain answers, English and Bangla | fixed |

## 404

| Control | What it does | Works |
| --- | --- | --- |
| Go home | Home | fixed |

## /studio/

| Control | What it does | Works |
| --- | --- | --- |
| Top banner | In the landing design: "This is the advanced studio. For everyday films use Create." → `/#/create` | fixed |
| The rest of the studio | Unchanged (tabs, engine checks, shot swap) | yes |
| Intro copy | The false claim "no server, no API keys, nothing is uploaded" is gone (F5) | fixed |

## Not wired (hidden, code kept)

Nothing on Create was found unwired: `src/landing.tsx` (`notes` = "Audience … Idea system … Style … Music …") and `motionLevel` are both read out of the saved draft and sent to `POST /api/films`.

Deliberately hidden, code kept: the `Explore` gallery and the live `Preview` card — `SHOW_PREVIEW_AND_GALLERY = false` in `src/data.ts` already hid them; they are not shown on any screen.
