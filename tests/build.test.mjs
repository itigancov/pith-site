// Seam: the built page. Builds the site and checks what a visitor, a crawler or a link
// preview sees in dist/index.html. Nothing here knows the markup structure or class names.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { build, DEPLOY_BASE } from './helpers.mjs';

const text = (html) =>
  html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '')
    .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const meta = (html, attr, name) =>
  html.match(new RegExp(`<meta[^>]*${attr}="${name}"[^>]*>`, 'g')) ?? [];
const content = (tag) => tag.match(/content="([^"]*)"/)?.[1];

let deploy, root;
before(() => {
  deploy = build(DEPLOY_BASE);
  root = build('/');
});

test('the page says what Pith is, in the words of the spec', () => {
  const h1 = deploy.html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1].replace(/<[^>]+>/g, '').trim();
  assert.equal(h1, 'Markdown notes behind ⌥Space.');
  const body = text(deploy.html);
  assert.ok(body.includes('A live-Markdown note panel for macOS. ⌥Space opens it over any app; your focus stays where it was.'));
  assert.ok(body.includes('Free · open source (MIT) · macOS 14+'));
});

test('head: title, description equal to the sub, language', () => {
  const { html } = deploy;
  assert.match(html, /<title>Pith — live-Markdown notes for macOS<\/title>/);
  assert.match(html, /<html[^>]*lang="en"/);
  const description = content(meta(html, 'name', 'description')[0]);
  assert.equal(description, 'A live-Markdown note panel for macOS. ⌥Space opens it over any app; your focus stays where it was.');
});

test('head: theme-color for light and dark', () => {
  const tags = meta(deploy.html, 'name', 'theme-color');
  const byScheme = (scheme) => tags.find((t) => t.includes(`prefers-color-scheme: ${scheme}`));
  assert.ok(byScheme('light'), 'light theme-color');
  assert.ok(byScheme('dark'), 'dark theme-color');
  assert.notEqual(content(byScheme('light')), content(byScheme('dark')));
});

test('head: canonical and share tags point at the deployed URL', () => {
  const { html } = deploy;
  assert.match(html, /<link[^>]*rel="canonical"[^>]*href="https:\/\/itigancov\.github\.io\/pith\/?"/);
  assert.equal(content(meta(html, 'property', 'og:title')[0]), 'Pith — live-Markdown notes for macOS');
});

const localRefs = (html) =>
  [...html.matchAll(/\b(?:href|src)="(\/[^"]*)"/g)].map((m) => m[1]).filter((u) => !u.startsWith('//'));

test('deploy build: every local link and asset sits under the deploy base', () => {
  const refs = localRefs(deploy.html);
  assert.ok(refs.length > 0);
  assert.deepEqual(refs.filter((u) => !u.startsWith(DEPLOY_BASE)), []);
});

test('SITE_BASE=/ build: the same page served from the root, for the gate', () => {
  const refs = localRefs(root.html);
  assert.ok(refs.some((u) => u.startsWith('/assets/')));
  assert.deepEqual(refs.filter((u) => u.startsWith(DEPLOY_BASE)), []);
  assert.match(root.html, /rel="stylesheet"[^>]*href="\/assets\/system\.css"/);
  assert.ok(existsSync(join(root.out, 'assets', 'system.css')));
});

test('no client JS of its own beyond the copy button island and small inline lines: other scripts are the taste kit', () => {
  const srcs = [...deploy.html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(srcs.filter((s) => !s.includes('/assets/')), []);
  const islands = [...deploy.html.matchAll(/<astro-island\b[^>]*component-url="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(islands.every((u) => /CopyButton/.test(u)), islands.join(' '));
  // inline: the kit's head line, the live-Markdown trigger (it sets one attribute; CSS types the Note) and the
  // analytics loader (analytics.test.mjs), besides Astro's loader for the island
  const inline = [...deploy.html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1])
    .filter((s) => !/self\.Astro|astro-island/.test(s));
  assert.ok(inline.every((s) => s.length < 1500), `inline scripts: ${inline.map((s) => s.length).join(', ')} characters`);
});

test('the main action is a link that lands: "Download for Mac" downloads the zip, wherever it is', () => {
  const download = [...deploy.html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>\s*Download for Mac\s*</g)].map((m) => m[1]);
  assert.ok(download.length >= 2, 'the nav and the close');
  for (const href of download) assert.equal(href, 'https://github.com/itigancov/pith/releases/download/v0.2.0/Pith-0.2.0.zip');
});

test('Tailwind does not collide with the kit: no unprefixed utility named like a kit class', () => {
  const dir = join(deploy.out, '_astro');
  const css = (existsSync(dir) ? readdirSync(dir) : []).filter((f) => f.endsWith('.css'))
    .map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
  assert.ok(!/\.start-\d/.test(css), 'start-N is a kit grid class, Tailwind must be prefixed');
});
