# CentralBanksy

Unauthorized monetary interventions. Live at [veigapunk.github.io/centralbanksy](https://veigapunk.github.io/centralbanksy/).

Also includes `/bingo` — SHINY_FLAKES watch-party bingo.

Static HTML/CSS/JS. Served via GitHub Pages from `main` (root). `vercel.json` is kept for Vercel mirrors; Pages ignores it.

## Preview and check

```sh
python3 -m http.server 8000    # then open http://localhost:8000/
node scripts/check.mjs         # Node 24 and Chromium, no packages
```

The check lays out both pages and all bingo prompts from 320 to 1280 px and fails on clipped or badly split text, text under 12 px, sideways scrolling, links or buttons under 24 px high, requests to other sites, and font files that are unused, misnamed or missing a character. A bingo prompt with a new word longer than seven characters may need an entry in `SPLITS` in `bingo/main.js`; the check names it.

## Fonts

The pages load nothing from other sites. `assets/fonts` holds latin subsets of Inter 4.001 (400), Space Grotesk 2.000 (500–700) and JetBrains Mono NL 2.304 (400, 500, 700), each under the SIL Open Font License in the `OFL-*.txt` file beside it. Names carry the first 8 characters of the file's SHA-256 because `vercel.json` lets browsers cache them for a year: a changed file needs a new name.
