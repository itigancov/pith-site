// Seam: the built page. The design system as a visitor meets it: the app's colours and type,
// light and dark from the system setting, readable text, no violet, and copy that lives in content files.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import {
  build, pageCopy, contentStrings, pageCss, tokens, resolve, parseColour, over, contrast, colourLiterals, DEPLOY_BASE
} from './helpers.mjs';

const CONTENT = fileURLToPath(new URL('../src/content/', import.meta.url));

let site, css, theme;
before(() => {
  site = build(DEPLOY_BASE);
  css = pageCss(site);
  theme = tokens(css);
});

const colour = (name, t) => {
  const c = parseColour(resolve(`var(${name})`, theme[t]));
  assert.ok(c, `${name} (${t}) is a colour`);
  return c;
};

test('the theme follows the system: the page declares both schemes and has no switch', () => {
  assert.match(site.html, /<meta[^>]*name="color-scheme"[^>]*content="light dark"/);
  assert.doesNotMatch(site.html, /data-theme|theme-toggle/i);
});

test('every colour token set for light has its own dark value', () => {
  const colours = Object.entries(theme.light)
    .filter(([k, v]) => !k.startsWith('--tw-') && /^(#|rgba?\()/.test(v.trim()));
  assert.ok(colours.length > 10);
  const missing = colours.map(([k]) => k).filter((k) => !(k in theme.darkOnly));
  assert.deepEqual(missing, []);
});

test('the page wears the app: Ink accent, the Panel ground and canvas, light and dark', () => {
  // Values from Pith's artboards and Theme.swift.
  const expect = {
    light: { '--p-accent': '#3b5bdb', '--p-bg': '#e7e6e2', '--pith-accent': '#3b5bdb', '--pith-panel-bg': '#ffffff' },
    dark: { '--p-accent': '#83a5f5', '--p-bg': '#161618', '--pith-accent': '#8da2f5', '--pith-panel-bg': '#262628' },
  };
  for (const t of ['light', 'dark'])
    for (const [k, v] of Object.entries(expect[t]))
      assert.deepEqual(colour(k, t), parseColour(v), `${k} (${t})`);
});

test('theme-color metas equal the page ground token, light and dark', () => {
  const tags = site.html.match(/<meta[^>]*name="theme-color"[^>]*>/g) ?? [];
  for (const t of ['light', 'dark']) {
    const tag = tags.find((m) => m.includes(`prefers-color-scheme: ${t}`));
    assert.ok(tag, `${t} theme-color`);
    assert.deepEqual(parseColour(tag.match(/content="([^"]*)"/)[1]), colour('--p-bg', t), `theme-color (${t}) vs --p-bg`);
  }
});

test('the Panel is set in the macOS system font, the page chrome in the kit face', () => {
  assert.match(theme.light['--pith-font'], /^-apple-system, BlinkMacSystemFont/);
  assert.match(theme.light['--pith-font-mono'], /^ui-monospace, "SF Mono"/);
  assert.match(theme.light['--font-text'], /^"Geist"/);
});

test('the Panel radius is the app\'s 16px; the page uses the kit\'s soft radius', () => {
  assert.equal(theme.light['--pith-r-panel'], '16px');
  assert.match(site.html, /<html[^>]*data-radius="soft"/);
});

test('text is readable in both themes (WCAG AA, 4.5:1)', () => {
  // [text, ground] pairs a visitor reads; translucent grounds are painted over the page ground.
  const pairs = [
    ['--p-ink', '--p-bg'], ['--p-muted', '--p-bg'], ['--p-ink', '--p-surface'], ['--p-muted', '--p-surface'],
    ['--p-action-ink', '--p-action'], ['--p-accent', '--p-bg'],
    ['--pith-text', '--pith-panel-bg'], ['--pith-secondary', '--pith-panel-bg'], ['--pith-link', '--pith-panel-bg'],
    ['--pith-key-ink', '--pith-key-bg'], ['--pith-toast-ink', '--pith-toast-bg'], ['--pith-toast-action', '--pith-toast-bg'],
  ];
  const low = [];
  for (const t of ['light', 'dark']) {
    const page = colour('--p-bg', t);
    for (const [fg, bg] of pairs) {
      const ground = over(colour(bg, t), page);
      const ratio = contrast(colour(fg, t), ground);
      if (ratio < 4.5) low.push(`${fg} on ${bg} (${t}): ${ratio.toFixed(2)}`);
    }
  }
  assert.deepEqual(low, []);
});

test('never violet: no colour of the page\'s own falls in the violet band', () => {
  // The kit's rule (start.mjs isViolet): OKLCH chroma > 0.05 and hue 275-330.
  const violet = colourLiterals(css).filter(([, [, C, h]]) => C > 0.05 && h > 275 && h < 330).map(([t]) => t);
  assert.deepEqual(violet, []);
});

test('all copy comes from the content files', () => {
  const corpus = contentStrings(CONTENT);
  // Release data is not copy: the badge reads the version of the recorded release (tests/fixtures/release-latest.json).
  const fromRelease = ['v0.2 · early'];
  const stray = pageCopy(site.html).filter((s) => !fromRelease.includes(s) && !corpus.some((c) => c.includes(s)));
  assert.deepEqual(stray, []);
});
