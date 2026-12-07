// Seam: the built page's head and the files it points at. What a chat or a post shows for the link
// (Open Graph, Twitter card, the picture) and what a tab or a home screen shows (favicon, touch icon).
// Run under both bases: every URL is absolute, built from `site` and `base`, and lands on a built file.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { build, DEPLOY_BASE } from './helpers.mjs';

const SITE = 'https://itigancov.github.io';
const TITLE = 'Pith — live-Markdown notes for macOS';
const SUB = 'A live-Markdown note panel for macOS. ⌥Space opens it over any app; your focus stays where it was.';

const tag = (html, name, attr = 'property') =>
  html.match(new RegExp(`<meta[^>]*\\b${attr}="${name}"[^>]*>`))?.[0];
const attr = (t, name) => t?.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
const link = (html, rel) => html.match(new RegExp(`<link[^>]*\\brel="${rel}"[^>]*>`))?.[0];
const pngSize = (file) => {
  const b = readFileSync(file);
  assert.equal(b.subarray(1, 4).toString(), 'PNG', `${file} is a PNG`);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

const builds = {};
before(() => {
  builds[DEPLOY_BASE] = build(DEPLOY_BASE);
  builds['/'] = build('/');
});

for (const base of [DEPLOY_BASE, '/']) {
  const prefix = SITE + base;
  const file = (b, absolute) => join(b.out, absolute.slice(prefix.length));

  test(`base ${base}: Open Graph tags carry the title, the description and an absolute image`, () => {
    const { html, out } = builds[base];
    assert.equal(attr(tag(html, 'og:title'), 'content'), TITLE);
    assert.equal(attr(tag(html, 'og:description'), 'content'), SUB);
    assert.equal(attr(tag(html, 'og:url'), 'content'), prefix);
    const image = attr(tag(html, 'og:image'), 'content');
    assert.equal(image, `${prefix}og.png`);
    assert.ok(existsSync(file(builds[base], image)), 'the og image is a built file');
    assert.deepEqual(pngSize(join(out, 'og.png')), [1200, 630]);
    assert.equal(attr(tag(html, 'og:image:width'), 'content'), '1200');
    assert.equal(attr(tag(html, 'og:image:height'), 'content'), '630');
    assert.ok(attr(tag(html, 'og:image:alt'), 'content')?.length > 10, 'the image has alt text');
  });

  test(`base ${base}: Twitter card is a large summary with the same image`, () => {
    const { html } = builds[base];
    assert.equal(attr(tag(html, 'twitter:card', 'name'), 'content'), 'summary_large_image');
    assert.equal(attr(tag(html, 'twitter:title', 'name'), 'content'), TITLE);
    assert.equal(attr(tag(html, 'twitter:description', 'name'), 'content'), SUB);
    assert.equal(attr(tag(html, 'twitter:image', 'name'), 'content'), `${prefix}og.png`);
    assert.ok(attr(tag(html, 'twitter:image:alt', 'name'), 'content')?.length > 10);
  });

  test(`base ${base}: favicon (SVG) and apple-touch-icon (PNG 180) are linked and built`, () => {
    const { html, out } = builds[base];
    const icon = link(html, 'icon');
    assert.equal(attr(icon, 'type'), 'image/svg+xml');
    assert.equal(attr(icon, 'href'), `${base}favicon.svg`);
    assert.ok(existsSync(join(out, 'favicon.svg')));
    const touch = link(html, 'apple-touch-icon');
    assert.equal(attr(touch, 'href'), `${base}apple-touch-icon.png`);
    assert.deepEqual(pngSize(join(out, 'apple-touch-icon.png')), [180, 180]);
  });
}

test('the favicon follows the system theme, like the app icon', () => {
  const svg = readFileSync(join(builds['/'].out, 'favicon.svg'), 'utf8');
  assert.match(svg, /prefers-color-scheme:\s*dark/);
});

test('title and h1 say "markdown notes", title and description say macOS', () => {
  const { html } = builds[DEPLOY_BASE];
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1].replace(/<[^>]+>/g, '');
  assert.match(TITLE, /markdown notes/i);
  assert.match(h1, /markdown notes/i);
  assert.match(html.match(/<title>([^<]*)/)[1], /macOS/);
  assert.match(attr(tag(html, 'description', 'name'), 'content'), /macOS/);
});
