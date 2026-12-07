# Deploy from the app repo

The site is served at `https://itigancov.github.io/pith/` by GitHub Pages of the app repo, `itigancov/pith`. Its source, tests and gate stay in `itigancov/pith-site`. Supersedes the URL, the deploy workflow and its triggers of [0001](0001-github-pages-over-vercel.md); Pages over Vercel stands.

How: pith-site publishes a reusable build workflow (`.github/workflows/build.yml`), and pith's `.github/workflows/site.yml` calls it at `@main` and deploys the artifact. `site.yml` runs on `workflow_dispatch` only, dispatched by:

- pith-site, on a push to `main` (`deploy.yml`, with the secret `PITH_DEPLOY_TOKEN`);
- pith's release script, after a Release is published;
- the maintainer, by hand.

The daily rebuild is gone: a release now asks for its own deploy. Pages of pith-site is off and `/pith-site/` returns 404, without a redirect: nothing linked to it yet.

Why: a project site is named after its repo, so `/pith-site/` showed how the repos are split and not the product's name.

Why `workflow_dispatch` and not `on: release`: a release event runs on the tag's ref, and the `github-pages` environment allows deploys from the default branch only. A dispatch runs on `main`.

Rejected:

- **A custom domain.** None is wanted now. Buying one later still changes `site` and `base` only.
- **Renaming the repos.** Once a new repo took the name `pith`, GitHub would stop redirecting the app's old URL, breaking release links, the Homebrew tap and outside links.
- **A monorepo.** It moves the site's Node toolchain, gate and ruleset into the app repo to change a URL.
- **Pushing built files to a `gh-pages` branch of pith.** Built files in the app's git, and a token with write access to its contents.

Consequences:

- Two repos make one deploy. The build steps live only here; the Pages environment and the run history live in pith.
- The build runs with pith's `GITHUB_TOKEN`; enough, both repos are public.
- `PITH_DEPLOY_TOKEN` is a fine-grained PAT with `Actions: read and write` on `itigancov/pith` only. It expires: then the `deploy` run on pith-site's `main` goes red and merges stop going live until it is rotated. Releases still redeploy, with the maintainer's own auth.
