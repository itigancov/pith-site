# Analytics beacon, host-guarded

The page counts visits with Cloudflare Web Analytics, under the token of the user site `https://itigancov.github.io/`, so one dashboard shows both (the landing page is the path `/pith/`). A small inline script in `Base.astro` appends the beacon only when `location.hostname` is the configured host. Token and host are in `site.config.mjs` (the host is that of `site`).

Why a host check: the dev server, the tests and the gate must not send hits, and the HTML must be the same in every build, so the gate judges what ships. The check is on where the page is served, not on who is looking, so it is not the gate's `checker-gaming`.

Rejected:

- **A deploy-only build flag.** The gate would check other HTML than what ships.
- **Filtering junk hits in the dashboard.** Every pull request would add visits, and the filter would have to be remembered at each look.

Consequences:

- A second permitted piece of inline client JS, beside the live-Markdown trigger (the copy button is the one island).
- A custom domain later moves the host with `site`.
- The beacon sets no cookies, so the page needs no consent banner.
