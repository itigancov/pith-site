// The only place that knows where the site lives. Moving to a custom domain later:
// change `site` here and set `base` to '/'. Everything else (links, assets, canonical)
// is derived from these two values through src/lib/url.ts.
//
// SITE_BASE overrides the base for one build: the design gate serves `dist-gate` at the
// root of its own server, so it is built with SITE_BASE=/ (see `npm run build:gate`).
export const site = 'https://itigancov.github.io';
export const base = process.env.SITE_BASE ?? '/pith-site/';
