// Seam: the built page. What the hero offers a visitor who wants to install: the Homebrew
// command to copy, the zip of the latest release, the version badge. The build reads the
// release from a recorded response (tests/fixtures/release-next.json, v0.3.1), never the network.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { build, decode, DEPLOY_BASE } from './helpers.mjs';

const ZIP = 'https://github.com/itigancov/pith/releases/download/v0.3.1/Pith-0.3.1.zip';
const CHANGELOG = 'https://github.com/itigancov/pith/blob/main/CHANGELOG.md';
const BREW = 'brew install --cask itigancov/tap/pith';

let html;
before(() => { html = build(DEPLOY_BASE, { release: 'release-next' }).html; });

const links = () =>
  [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({
    href: m[1].match(/href="([^"]*)"/)?.[1],
    text: decode(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim(),
  }));

test('"Download for Mac" is a link to the zip of the latest release, the same words as the nav and the close', () => {
  const zip = links().filter((l) => l.href === ZIP);
  // the nav, the hero and the close say it word for word; the Install steps link it in their sentence
  assert.ok(zip.filter((l) => l.text === 'Download for Mac').length >= 3, JSON.stringify(zip));
  assert.deepEqual(zip.filter((l) => l.text !== 'Download for Mac').map((l) => l.text), ['Download the zip']);
});

test('the version shows the latest release, early while 0.x, and links to the changelog', () => {
  const badge = links().find((l) => l.text === 'v0.3 · early');
  assert.equal(badge?.href, CHANGELOG);
});

test('the Homebrew command is on the page, as text to select', () => {
  const text = decode(html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<wbr\s*\/?>/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
  assert.ok(text.includes(BREW));
});

test('the copy control is a button with a name', () => {
  const buttons = html.match(/<button\b[^>]*>/g) ?? [];
  const copy = buttons.find((b) => /aria-label="Copy install command"/.test(b));
  assert.ok(copy, `buttons: ${buttons.join(' ')}`);
  assert.match(copy, /type="button"/);
});

test('the only client JS besides the kit is the copy button island', () => {
  const islands = [...html.matchAll(/<astro-island\b[^>]*component-url="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(islands.length >= 1);
  for (const i of islands) assert.match(i, /CopyButton/);
});
