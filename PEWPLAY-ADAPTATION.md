# Color Guess for PewPlay

This directory contains the original static game adapted for the PewPlay game template. Open `index.html` to play.

`game.json` holds the game page text. `preview.png` and `cover.png` provide the page images. The PewPlay workflow checks pushes to `preview` and `main`. The game remains a draft until you remove `"draft": true` after reviewing it.

Game controls: Read the RGB value and pick the matching colored circle. Use Change colors to get a fresh set.

## Update (October 2026)
Full-screen responsive layout: the six circles are sized to fill the free space (3×2, 2×3 or 6×1 depending on the screen). Wrong picks fade out, a correct pick turns every circle into the answer and shows a Next colors button. Added first-try streak and best streak (`color-guess:bestStreak`), keyboard keys 1–6 / Enter / N. Scoring is unchanged (+3 per correct pick, no penalty). New cover and screenshots.
