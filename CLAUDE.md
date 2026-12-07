# Pith site

One-page static landing site for Pith (a live-Markdown note app for macOS), at https://itigancov.github.io/pith/, served by the Pages of the app repo `itigancov/pith` ([Deploy](#deploy)). Vocabulary: [GLOSSARY.md](GLOSSARY.md), decisions: [docs/adr/](docs/adr/).

## Commands

- `npm ci` — install (Node >= 22.23.4, `.nvmrc` says 24)
- `npm run dev` — Astro dev server at `/pith/`
- `npm run build` — static site into `dist/` with the deploy base `/pith/`
- `npm test` — `node --test 'tests/*.test.mjs'`, one file at a time (a glob: Node 24 does not take a folder): builds the site (deploy base and `SITE_BASE=/`) and checks the built page: head, base path, the design system (tokens light and dark, contrast, no violet), copy only from content files; `hero.test.mjs` and `live-markdown.test.mjs` check the hero and the live-Markdown moment, `layout.test.mjs` the screens at 1440, 820, 768 and 390 (whole sections, no picture cut by a screen edge, no copy button over its command), in a headless Chrome (`$CHROME_PATH`, else the usual install paths)
- `npm run gate` — `scripts/gate.sh`: builds `dist-gate/` with `SITE_BASE=/`, arms the taste kit's gate, runs it, prints the last line. Exit 0 on `GATE: PASS` or `GATE: OPEN`, 1 otherwise. Needs the kit at `$TASTE_SKILL` (default `~/.agents/skills/design-taste-frontend`), Chrome, Node >= 22. A run takes about a minute
- `scripts/sync-kit.sh [kit-dir]` — recopy the kit's assets into `public/assets` (pruned). Run after bumping `scripts/kit-version`; CI fails when `public/assets` differs from the kit at that commit
- `scripts/setup-github.sh` — one-time GitHub setup of both repos via `gh`, safe to re-run; the maintainer runs it. pith-site: settings, the `main` ruleset, Pages off, the secret `PITH_DEPLOY_TOKEN` from the env var (skipped when unset). pith: Pages (workflow build), homepage, a deploy
- `scripts/convert-media.sh <name.gif>...` — GIF to mp4 + webm + poster PNG with ffmpeg, next to the GIF. The converted files are checked in, so build and CI need no ffmpeg; run it only when a source GIF changes
- `npm run render-share` — `scripts/render-share.mjs`: renders `public/og.png` (1200x630, the built hero's last frame) and `public/apple-touch-icon.png` (180x180, from `public/favicon.svg`) in headless Chrome, and the PNGs are checked in. Run it when the hero visual, the Note or the app icon changes; render on a Mac (the Panel uses the system font). `Base.astro` links them (`og.png`, Twitter card, favicon) through `url()`
- Other kit scripts (`consistency.mjs`, `check.mjs`, `shoot.mjs`, `perf.mjs`) run from `$TASTE_SKILL/scripts` against `dist-gate`: `node $TASTE_SKILL/scripts/shoot.mjs --url dist-gate/index.html --root dist-gate --w 1440 --out shots/1440.png --profile .taste-skill/chrome-check` (add `--dark`, `--reduced`). Run each in the foreground, one at a time

## Layout

- `site.config.mjs` — the only place that knows `site` and `base`, and the analytics token and host. `SITE_BASE` overrides the base for one build. Never hard-code a path: links and assets go through `url()` in `src/lib/url.ts`
- `astro.config.mjs` — static output, Tailwind through the Vite plugin
- `src/pages/index.astro` — the page, sections in order of the spec; `src/layouts/Base.astro` — head, kit links and scripts, the analytics loader; the `theme-color` metas read `src/lib/theme.ts` (a test ties it to `--p-bg`)
- `src/components/<section>/` — one folder per section; `hero/DesktopPanel.astro` is the hero visual (CSS-only entrance, once on load; reduced motion shows its last frame); `live-markdown/LiveMarkdown.astro` is the page's dealt moment (a Note typed into the Panel: CSS animations on NoteLine's typed keys, timed by `src/lib/typing.ts`, and the row of the Marker being typed lit beside it; an inline script only starts it on view and replays it on hover or from the "Type it again" button under the rows (shown only with script and motion); on a desktop the rows stand level with the Note's lines; the Panel is a picture, not a Tab stop; at rest, without script and under reduced motion the finished Note shows)
- `src/components/ui/` — Pith's own UI rebuilt on `--pith-*`, shared by sections: `Panel.astro` (the Panel showing a Note from Markdown, or lines passed in its slot), `NoteLine.astro` (one line of a Note, Markers visible; `NoteKey.astro` is one typed key of it), `KeyCap.astro` (one key: `<KeyCap>⌘</KeyCap>`). Their usage and motion hooks (`data-*`) are in each file's header
- `src/content/` — all page copy, apart from layout: one JSON file per section (`site.json`: title, name, nav, skip link, links; `hero.json`; `footer.json`; `live-markdown.json`, `stack-search.json`, `details.json`, `install.json`), `keys.json` (keys shown as key caps), and `notes/*.md`: the Markdown Notes shown in rebuilt Panels, as plain Markdown (`src/lib/note.ts` splits a line into its Block Marker and text, and the text into Inline Spans). A test fails when visible text, an accessible name or alt text is not in a content file
- Media: every picture and video is a slot in `src/lib/media.ts` (light and dark files, the final file name in `pith/site-media`, the stand-in), alt text in `src/content/media.json` (a slot without it fails the build), rendered by `<Media slot="id" />` in `src/components/ui/` (`eager`, `fit="fill"`, `sizes`). Images become AVIF/WebP at build (astro:assets, sharp), lazy below the fold; video is mp4/webm with a WebP poster, `preload="none"`, native controls. Sources live in `src/assets/media/`; each slot is marked in the page by a `pith/site-media` comment
- `src/styles/tokens.css` — every token the page adds: light `--p-*` (the kit's `brand` block as printed, first) and dark `--p-*` (the kit has no dark mode) and the app's own `--pith-*` (Panel, Note text and Markers, key caps, toast, Search, radii, the system font stack), light and dark. Components rebuilding Pith's UI use only `--pith-*`; page chrome uses the kit's `--p-*`
- `src/styles/global.css` — Tailwind (prefixed `tw:`, layered under the kit); `src/styles/page.css` — page CSS the kit lacks, loaded after the kit
- `public/assets/` — the taste kit, copied by `scripts/sync-kit.sh`, loaded as plain files with `is:inline`. Never edit it
- `.taste-skill/waivers.json` — the gate's waivers, each with a reason (max 5). The rest of `.taste-skill/` is working state, ignored
- `src/lib/release.ts` — Pith's latest release at build time (`latestRelease()`, `badgeLabel()`); reads `GITHUB_TOKEN` when set, throws (build fails) on an HTTP error or a missing `Pith-<version>.zip`. Pages import it; never hard-code a version or a zip link. Test seam: `PITH_RELEASE_FIXTURE=<file>` makes `latestRelease()` read a recorded API response instead of the network (`build()` in `tests/helpers.mjs` sets it; option `{ release: '<fixture name>' }`)
- `src/components/ui/CopyButton.tsx` — the copy button island (React, `@astrojs/react`): `<CopyButton client:load text label copied failed name? variant? />` inside a `[data-copy]` box with the `<code>` (a refused clipboard selects it and shows `failed`); `variant="secondary"` for commands that are not the first choice; all words from the caller's content file; styles `.copy*` in `page.css`. Reuse it for any command to copy
- `tests/` — build tests, `release.test.mjs` on recorded API responses in `tests/fixtures/`, `copy-button.test.mjs` (the island in jsdom), `browser.mjs` (serves a build, drives headless Chrome over CDP; no dependencies); `analytics.test.mjs` (the beacon, on the built page in jsdom); `.github/workflows/ci.yml` (PR: build, tests, gate), `build.yml` and `deploy.yml` ([Deploy](#deploy))
- `docs/adr/` — decisions

## Rules

- All repo content is in English: docs, comments, commit messages, PR descriptions.
- Never edit kit files (`public/assets`): the gate fails the build (`kit-edited`). Page overrides go in `src/styles/page.css` or a component, after the kit. Never test for `navigator.webdriver` and the like (`checker-gaming`).
- Tailwind classes carry the `tw:` prefix. The kit names classes Tailwind also names (`start-7`, `grid`), and an unprefixed utility would move the kit's layout.
- Zero client JS by default. React only for the hero animation, if CSS cannot do it, and the copy button. A moment's trigger may be a small inline script that sets an attribute (live Markdown); the motion itself stays in CSS. The analytics loader in `Base.astro` is the other permitted inline script: it appends Cloudflare's beacon only on the host in `site.config.mjs` ([ADR 0005](docs/adr/0005-analytics-beacon-host-guarded.md)).
- Kit stylesheets, scripts and links use `is:inline`, so Astro does not hash or move them.
- Dark mode is the page's own: the kit has none. Dark swaps the same `--p-*` and `--pith-*` tokens under `prefers-color-scheme: dark` in `src/styles/tokens.css`; no toggle. Every colour token needs a dark value. The gate checks light only; look at dark with `shoot.mjs --dark`.
- No hard-coded colours, faces or radii in components: add a token. Never violet (OKLCH chroma > .05, hue 275-330; a test checks the page's CSS).
- No copy in `.astro` files: text goes in `src/content/`.
- No mention of other apps. Do not use the `pith.app` domain. Copy follows the kit's copy rules (`copy-lint` runs inside the gate) and the voice of Pith's README: dry, precise, glossary terms capitalised.
- A gate waiver needs a reason of 12+ characters in `.taste-skill/waivers.json`; never waive to hide a real defect.

## Workflow

- `main` changes only through squash-merged pull requests; never commit on or push to `main` (`.claude/hooks/guard-main.sh` blocks it, a GitHub ruleset rejects it).
- One ticket = one worktree = one branch = one PR. Start with `claude -w <ticket-slug>` from the repo root; the worktree lives in `.claude/worktrees/<ticket-slug>`.
- Before opening a PR: `npm run build`, `npm test` and `npm run gate` pass, branch rebased on `origin/main`. Open it with `gh pr create`; CI (`.github/workflows/ci.yml`, job `build-and-gate`) runs the same and must be green: the gate's last line is `GATE: PASS` or `GATE: OPEN`.
- Merge only when the user asks: `gh pr merge <n> --squash --delete-branch`. A merge to `main` deploys the site.

## Deploy

[ADR 0004](docs/adr/0004-deploy-from-the-app-repo.md). This repo deploys nothing itself; its Pages is off.

- `build.yml` — reusable (`workflow_call`): checks out this repo, builds with the default base and the caller's `GITHUB_TOKEN` (the build reads Pith's latest release), uploads the Pages artifact.
- `itigancov/pith`, `.github/workflows/site.yml` — calls `build.yml@main` and deploys to pith's Pages. Dispatch only.
- Triggers: `deploy.yml` here on push to `main`; pith's release script after a Release; by hand, `gh workflow run site.yml --repo itigancov/pith`.
- `PITH_DEPLOY_TOKEN` — secret of this repo, used by `deploy.yml`: a fine-grained PAT, owner `itigancov`, only `itigancov/pith`, `Actions: read and write`, 1 year. A red `deploy` run on `main` most likely means it expired. Rotate: the maintainer makes a new PAT with that scope in GitHub settings, then `gh secret set PITH_DEPLOY_TOKEN --repo itigancov/pith-site` (it prompts for the value).
