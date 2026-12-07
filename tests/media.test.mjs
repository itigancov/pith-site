// Seam: the built page. Media as a visitor and the browser get it: pictures in modern formats, video
// with a poster instead of a GIF, alt text on all of it, lazy below the first screen, light and dark
// variants, a comment per slot, and the shortcuts of Stack and Search as key caps. Every slot is an HTML
// rebuild until its final file lands (src/lib/media.ts): the picture and video checks hold for every
// <picture> and <video> there is, and pass with none.
// Nothing here knows class names.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { build, decode, DEPLOY_BASE } from './helpers.mjs';

let site, below;
before(() => {
  site = build(DEPLOY_BASE);
  // everything after the hero: media below the first screen
  const i = site.html.search(/<section[^>]*\bhero\b[^>]*>/);
  below = site.html.slice(site.html.indexOf('</section>', i));
});

const tags = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'g'))].map((m) => m[0]);
const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\s${name}(?:="([^"]*)")?(?=[\\s>/])`));
  return m ? decode(m[1] ?? '') : null;
};
/** A built URL (`/pith/_astro/x.avif`) as a file in the build output. */
const file = (u) => join(site.out, decodeURI(u.slice(DEPLOY_BASE.length).split(/[?#]/)[0]));
const urls = (set) => set.split(',').map((s) => s.trim().split(/\s+/)[0]).filter(Boolean);
const head = (u) => readFileSync(file(u)).subarray(0, 12);
const is = {
  avif: (b) => b.subarray(4, 12).toString('latin1') === 'ftypavif',
  webp: (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
  mp4: (b) => b.subarray(4, 8).toString('latin1') === 'ftyp',
  webm: (b) => b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])),
};
const KiB = 1024;
const pictures = () => [...below.matchAll(/<picture\b[\s\S]*?<\/picture>/g)].map((m) => m[0]);
const videos = () => [...below.matchAll(/<video\b[\s\S]*?<\/video>/g)].map((m) => m[0]);
const css = () => {
  const dir = join(site.out, '_astro');
  return (existsSync(dir) ? readdirSync(dir) : []).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
};

test('the shortcuts of Stack and Search are key caps: ⌘N, ⇧⌘[ / ⇧⌘], ⌘1, ⌘F', () => {
  const combos = [...below.matchAll(/(?:<kbd\b[^>]*>[^<]*<\/kbd>\s*)+/g)]
    .map((m) => [...m[0].matchAll(/<kbd\b[^>]*>([^<]*)<\/kbd>/g)].map((k) => decode(k[1]).trim()).join(''));
  for (const combo of ['⌘N', '⇧⌘[', '⇧⌘]', '⌘1', '⌘F']) assert.ok(combos.includes(combo), `${combo} in ${JSON.stringify(combos)}`);
});

test('every picture has alt text and every video a name', () => {
  for (const t of tags(below, 'img')) assert.ok((attr(t, 'alt') ?? '').trim().length >= 10, `alt on ${t}`);
  for (const t of tags(below, 'video')) assert.ok((attr(t, 'aria-label') ?? '').trim().length >= 10, `name on ${t}`);
});

test('pictures are AVIF and WebP, light and dark, sized, and lazy below the first screen', () => {
  for (const p of pictures()) {
    const sources = tags(p, 'source');
    const kind = (s) => (attr(s, 'type') === 'image/avif' ? 'avif' : 'webp');
    assert.deepEqual([...new Set(sources.map(kind))].sort(), ['avif', 'webp']);
    assert.ok(sources.some((s) => /prefers-color-scheme:\s*dark/.test(attr(s, 'media') ?? '')), 'a dark variant');
    assert.ok(sources.some((s) => !attr(s, 'media')), 'a light variant');
    for (const s of sources)
      for (const u of urls(attr(s, 'srcset'))) assert.ok(is[kind(s)](head(u)), `${u} is really ${kind(s)}`);
    const img = tags(p, 'img')[0];
    assert.ok(is.webp(head(attr(img, 'src'))), 'the fallback is WebP');
    assert.equal(attr(img, 'loading'), 'lazy');
    assert.equal(attr(img, 'decoding'), 'async');
    assert.ok(attr(img, 'width') && attr(img, 'height'), 'width and height reserve the space');
  }
});

test('picture files stay within the perf budget (350 KiB each)', () => {
  const files = new Set();
  for (const t of tags(below, 'source')) for (const u of urls(attr(t, 'srcset') ?? '')) files.add(u);
  assert.equal(files.size === 0 || files.size >= 4, true, 'a picture comes in AVIF and WebP, light and dark');
  for (const u of files) assert.ok(statSync(file(u)).size <= 350 * KiB, `${u}: ${statSync(file(u)).size} B`);
});

test('video replaces the GIF: webm and mp4 with a WebP poster, muted, with controls, fetched only when played', () => {
  assert.equal(videos().length % 2, 0, 'light and dark');
  for (const v of videos()) {
    const open = tags(v, 'video')[0];
    assert.equal(attr(open, 'preload'), 'none');
    for (const a of ['muted', 'playsinline', 'controls']) assert.notEqual(attr(open, a), null, a);
    assert.ok(attr(open, 'width') && attr(open, 'height'));
    assert.ok(is.webp(head(attr(open, 'poster'))), 'a WebP poster');
    const byType = Object.fromEntries(tags(v, 'source').map((s) => [attr(s, 'type'), attr(s, 'src')]));
    assert.ok(is.webm(head(byType['video/webm'])), 'webm');
    assert.ok(is.mp4(head(byType['video/mp4'])), 'mp4');
    for (const u of Object.values(byType)) assert.ok(statSync(file(u)).size <= 200 * KiB, `${u}: ${statSync(file(u)).size} B`);
  }
  const served = [...site.html.matchAll(/\b(?:src|srcset|poster|href)="([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(served.filter((u) => /\.gif\b/i.test(u)), [], 'no GIF is served');
  assert.deepEqual(readdirSync(join(site.out, '_astro')).filter((f) => f.endsWith('.gif')), [], 'no GIF in the build');
});

test('light and dark: the page shows the variant of the visitor\'s scheme and hides the other', () => {
  assert.match(css(), /prefers-color-scheme:\s*dark/);
  const classes = videos().map((v) => attr(tags(v, 'video')[0], 'class') ?? '');
  if (classes.length) assert.equal(new Set(classes).size, 2, 'two different variants');
});

test('every medium slot is named in a comment with its final file in pith/site-media', () => {
  const comments = [...site.html.matchAll(/<!--([\s\S]*?)-->/g)].map((m) => m[1]).filter((c) => /pith\/site-media/.test(c));
  // a video slot is a light and a dark <video>; a fragment slot (an HTML rebuild until its file lands) is a named image.
  // The live-Markdown Panel is a named image too, but it is the page's moment in HTML, no stand-in for a file.
  const moment = JSON.parse(readFileSync(new URL('../src/content/live-markdown.json', import.meta.url), 'utf8')).visualLabel;
  const fragments = [...below.matchAll(/<div\b[^>]*role="img"[^>]*>/g)].filter((m) => attr(m[0], 'aria-label') !== moment).length;
  const slots = pictures().length + videos().length / 2 + fragments;
  assert.equal(comments.length, slots);
  for (const c of comments) assert.match(c, /pith\/site-media:\s*\S+\.(png|jpg|mp4)/);
});
