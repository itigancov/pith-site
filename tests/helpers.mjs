// Shared by the build tests: build the site, read what the built page shows and which colours it sets.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { base } from '../site.config.mjs';

/** The base the site is deployed under (site.config.mjs). */
export const DEPLOY_BASE = base;

/** Recorded GitHub release the build reads instead of the network (src/lib/release.ts, PITH_RELEASE_FIXTURE). */
export const fixturePath = (name) => fileURLToPath(new URL(`./fixtures/${name}.json`, import.meta.url));

export function build(base, { release = 'release-latest' } = {}) {
  const out = mkdtempSync(join(tmpdir(), 'pith-site-'));
  execFileSync('npx', ['astro', 'build', '--outDir', out], {
    env: { ...process.env, SITE_BASE: base, PITH_RELEASE_FIXTURE: fixturePath(release) },
    stdio: 'pipe',
  });
  return { out, html: readFileSync(join(out, 'index.html'), 'utf8') };
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©' };
export const decode = (s) =>
  s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) =>
    e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1))
      : ENTITIES[e.toLowerCase()] ?? m);

const squash = (s) => s.replace(/\s+/g, ' ').trim();

/** Every piece of text a visitor or a screen reader meets: text runs, accessible names, alt text, the title. */
export function pageCopy(html) {
  const body = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, '');
  // a tag ends at the first `>` outside a quoted attribute value (a Marker attribute may hold `>`)
  const runs = body.split(/<(?:[^>"']|"[^"]*"|'[^']*')+>/).map((s) => squash(decode(s))).filter(Boolean);
  const attrs = [...body.matchAll(/\b(?:aria-label|alt|title|placeholder)="([^"]*)"/g)]
    .map((m) => squash(decode(m[1]))).filter(Boolean);
  const head = [...html.matchAll(/<meta[^>]*name="description"[^>]*content="([^"]*)"/g)].map((m) => squash(decode(m[1])));
  return [...new Set([...runs.filter((r) => r !== '<!doctype html>'), ...attrs, ...head])];
}

/** All strings in the content files (src/content): JSON string values and the lines of Markdown notes. */
export function contentStrings(dir) {
  const strings = [];
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (extname(p) === '.json') collect(JSON.parse(readFileSync(p, 'utf8')));
      else if (extname(p) === '.md') strings.push(...readFileSync(p, 'utf8').split('\n'));
    }
  };
  const collect = (v) => {
    if (typeof v === 'string') strings.push(v);
    else if (v && typeof v === 'object') Object.values(v).forEach(collect);
  };
  walk(dir);
  return strings.map(squash).filter(Boolean);
}

/** The page's own CSS (inline styles and stylesheets under _astro), not the kit's. */
export function pageCss({ out, html }) {
  const inline = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
  const dir = join(out, '_astro');
  const files = (existsSync(dir) ? readdirSync(dir) : []).filter((f) => f.endsWith('.css'))
    .map((f) => readFileSync(join(dir, f), 'utf8'));
  return [...inline, ...files].join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
}

function blocks(css, opener) {
  const found = [];
  let rest = css;
  const re = new RegExp(opener.source, 'g');
  let m;
  while ((m = re.exec(css))) {
    let depth = 1, i = m.index + m[0].length;
    for (; i < css.length && depth; i++) depth += css[i] === '{' ? 1 : css[i] === '}' ? -1 : 0;
    found.push(css.slice(m.index + m[0].length, i - 1));
    rest = rest.replace(css.slice(m.index, i), '');
    re.lastIndex = i;
  }
  return { found, rest };
}

const decls = (css) => {
  const map = {};
  for (const body of blocks(css, /:root\s*\{/).found)
    for (const [, k, v] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+?)\s*(?:;|$)/g)) map[k] = v.trim();
  return map;
};

/** Custom properties set on :root, for the light (default) and the dark colour scheme. */
export function tokens(css) {
  const { found, rest } = blocks(css, /@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)\s*\{/);
  return { light: decls(rest), dark: { ...decls(rest), ...decls(found.join('\n')) }, darkOnly: decls(found.join('\n')) };
}

/** Resolve var() references against one theme's tokens. */
export function resolve(value, theme, depth = 0) {
  if (depth > 10) throw new Error(`var() loop in ${value}`);
  return value.replace(/var\((--[\w-]+)(?:,\s*([^)]+))?\)/g, (_, k, fb) => {
    const v = theme[k] ?? fb;
    if (v == null) throw new Error(`unknown token ${k}`);
    return resolve(v, theme, depth + 1);
  });
}

// ---- colour maths: sRGB, WCAG contrast, OKLCH ----

/** '#3b5bdb' | 'rgb(0 0 0 / .85)' | 'rgba(0,0,0,.85)' -> [r, g, b, a] (0-255, a 0-1), or null. */
export function parseColour(s) {
  s = s.trim().toLowerCase();
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length <= 4) h = [...h].map((c) => c + c).join('');
    const n = (i) => parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  m = s.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean);
    const rgb = p.slice(0, 3).map((x) => (x.endsWith('%') ? parseFloat(x) * 2.55 : parseFloat(x)));
    const a = p[3] == null ? 1 : p[3].endsWith('%') ? parseFloat(p[3]) / 100 : parseFloat(p[3]);
    return [...rgb, a];
  }
  return null;
}

/** Paint a translucent colour over an opaque one. */
export const over = ([r, g, b, a], [R, G, B]) => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1];

const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export function contrast(fg, bg) {
  const [a, b] = [luminance(over(fg, bg)), luminance(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

/** OKLCH [L, C, h] of an sRGB colour. */
export function oklch([r, g, b]) {
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const Bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.hypot(A, Bb);
  return [L, C, ((Math.atan2(Bb, A) * 180) / Math.PI + 360) % 360];
}

/** Every colour literal in a stylesheet, as [source text, OKLCH]. */
export function colourLiterals(css) {
  const out = [];
  for (const [t] of css.matchAll(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|oklch\([^)]*\)/gi)) {
    const ok = t.toLowerCase().startsWith('oklch')
      ? (() => { const p = t.slice(6, -1).split(/[\s/]+/).map(parseFloat); return [p[0] > 1 ? p[0] / 100 : p[0], p[1], p[2]]; })()
      : (() => { const c = parseColour(t); return c && oklch(c); })();
    if (ok && ok.every(Number.isFinite)) out.push([t, ok]);
  }
  return out;
}
