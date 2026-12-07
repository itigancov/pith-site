// Every internal link and asset goes through `url()`, so the base path lives in site.config.mjs only.

const base = import.meta.env.BASE_URL.replace(/\/+$/, '');

/** `url('assets/system.css')` -> `/pith-site/assets/system.css` (or `/assets/...` when the base is `/`). */
export function url(path = ''): string {
  return `${base}/${path.replace(/^\/+/, '')}`;
}

/** Absolute URL of a page of this site, for canonical and share tags. */
export function absoluteUrl(path = '', site: URL | string | undefined): string {
  return new URL(url(path), site).href;
}
