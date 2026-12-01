# Two token families: the kit's `--p-*` and the app's `--pith-*`

The page chrome (nav, sections, buttons, footer) is styled by the taste kit's tokens, `--p-*`, set by `start.mjs brand` from Pith's colours (canvas `#E7E6E2`, ink `#1D1D1F`, accent Ink `#3B5BDB`) with the Geist pairing and the soft radius. Every rebuild of Pith's own UI on the page (the Panel, key caps, the undo toast, Search rows) uses a second family, `--pith-*`, taken from the app's artboards and `Theme.swift`: the macOS system font stack, the Panel's solid ground, Marker grey, Ink, highlight, code plate, the app's radii. Both families live in `src/styles/tokens.css` with a light and a dark value each, the light `--p-*` are the kit's `brand` block as printed (the first block of the file, loaded after the kit's stylesheets).

Why: the kit's checkers judge the page chrome by its own tokens, and its `brand` command accepts only library Google faces, while Pith is set in SF Pro. Mixing the two would either put a Google face inside a picture of the app or the system font in the page chrome. A separate family keeps the app's look exact and lets the later Panel, key-cap and toast components share it.

Rules this sets:

- A component that draws Pith's UI uses `--pith-*` only; page chrome uses `--p-*` only. No colour, face or radius literals in components.
- Every colour token has a dark value under `prefers-color-scheme: dark`; there is no theme switch. Tests check it, check WCAG AA contrast for the pairs a visitor reads, and that no colour of the page's own is violet.
