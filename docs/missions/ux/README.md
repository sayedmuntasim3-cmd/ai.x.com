# The site's screens: proof and how to check them

## Screenshots here

| File | What it shows |
| --- | --- |
| `home-desktop.png` | Home at 1440×900: the unchanged hero, the same fonts/colours/logo, and the five places in the top nav (Home · Create · My films · Library · Account), the person icon now opening Account |
| `create-desktop.png` | Create: the same card and the same Idea \| Voiceover switch, with the numbered steps 1 Describe your idea → 2 Duration → More options → 3 Create film |

The browser connection used for these dropped before the remaining screens could be
captured, so there are **no** screenshots yet of My films, the film page, Account,
Guide, Library, the phone layouts, dark mode, or `/studio/`. They were rendered and
checked in `tools/smoke.mjs` (see below) but not photographed.

To capture the rest, with a dev server running on port 3000:

```sh
cd tools && npx playwright install chromium   # once
node -e "..."                                  # or use the preview tools: open /, set
                                               # location.hash, screenshot each screen
```

Screens to capture: `#/`, `#/create` (Idea and Voiceover), `#/films` (empty and with
films), `#/film/<id>` (running, stopped, ready), `#/library`, `#/account`, `#/guide`,
`#/nowhere`, `/studio/` — each at 390×844 and 1440×900, light and dark, English and Bangla.

## The runtime check

`tools/smoke.mjs` hydrates the built `public/index.html` with `public/app.js` in jsdom
and asserts what each screen shows:

```sh
cd tools && npm run build && node smoke.mjs
```

It covers: clean hydration (no React mismatch), all five places plus Guide and the 404,
the Bangla switch and `<html lang>`, My films' empty state and cards, and a running /
stopped / ready film page (real percent, time left, the run's own reason, the GitHub
details link, the MP4 in the same frame, the quality score).

Controls and what each one does: `BUTTONS.md` in this folder.
