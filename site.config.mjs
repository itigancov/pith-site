// The only place that knows where the site lives. Moving to a custom domain later:
// change `site` here and set `base` to '/'. Everything else (links, assets, canonical)
// is derived from these two values through src/lib/url.ts.
//
// SITE_BASE overrides the base for one build: the design gate serves `dist-gate` at the
// root of its own server, so it is built with SITE_BASE=/ (see `npm run build:gate`).
export const site = 'https://itigancov.github.io';
export const base = process.env.SITE_BASE ?? '/pith/';

// Cloudflare Web Analytics: the token of the user site https://itigancov.github.io/ (public in its HTML), so
// both share one dashboard. The beacon loads only on `host` (src/layouts/Base.astro, docs/adr/0005).
export const analytics = { token: '7521a24da6e64111825450c5960b92a0', host: new URL(site).hostname };
