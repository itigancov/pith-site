# GitHub Pages over Vercel

> Superseded in part by [0004](0004-deploy-from-the-app-repo.md): the URL (now `https://itigancov.github.io/pith/`), the deploy workflow and its triggers.

The site is a static page. It is built from its own repo and deployed by GitHub Pages with a GitHub Actions workflow (Pages build type "workflow"), at `https://itigancov.github.io/pith-site/`. Deploys run on a push to `main`, daily and on manual dispatch; the daily run picks up a new Pith release, because the build reads the latest one.

Why Pages: the page, the repo and the releases it links to live in one place under one account. No second account, token or project to keep in step. HTTPS is provided. The deploy workflow is a file in the repo, reviewed like the code.

Rejected:

- **Vercel.** Preview deploys per pull request are its main gain, and the site does not need them: the gate and a local build are the review. It adds an external account and a webhook for no other benefit.
- **Deploying from a branch** (`gh-pages`). The build needs Node and the kit, so a build step is needed anyway; the workflow type keeps built files out of git.

Consequences:

- The site lives under a path, `/pith-site/`. `site` and `base` are set in `site.config.mjs` only, and every internal link and asset goes through it. A custom domain later changes those two values and nothing else.
- The gate serves its build at the root of its own server, so CI builds a second copy with `SITE_BASE=/` for the gate and deploys the one with the real base.
- No preview URLs for pull requests.
- A custom `.app` domain would need HTTPS, which Pages provides.
