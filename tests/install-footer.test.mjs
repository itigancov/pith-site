// Seam: the built page. What a visitor who wants to install Pith meets in the Install section and
// the footer: Homebrew first with its four commands (each copyable), the zip of the latest release,
// the Gatekeeper steps, the requirements and the reason for no notarization, then the links.
// The build reads the release from a recorded response (tests/fixtures/release-next.json, v0.3.1).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { build, decode, DEPLOY_BASE } from './helpers.mjs';

const ZIP = 'https://github.com/itigancov/pith/releases/download/v0.3.1/Pith-0.3.1.zip';
const text = (s) => decode(s.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<wbr\s*\/?>/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

let html, install, footer;
before(() => {
  html = build(DEPLOY_BASE, { release: 'release-next' }).html;
  install = html.match(/<section\b[^>]*\bid="install"[\s\S]*?<\/section>/)?.[0] ?? '';
  footer = html.match(/<footer\b[\s\S]*?<\/footer>/)?.[0] ?? '';
});

const links = (part) =>
  [...part.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({ href: m[1].match(/href="([^"]*)"/)?.[1], text: text(m[2]) }));

test('the page has an Install section, after the hero and before the footer', () => {
  assert.ok(install, 'no section#install');
  assert.ok(html.indexOf('id="install"') > html.indexOf('class="hero'));
  assert.ok(html.indexOf('id="install"') < html.indexOf('<footer'));
});

test('Homebrew comes first, with install, upgrade, uninstall and uninstall --zap, each in a code element', () => {
  const brew = install.indexOf('Homebrew');
  assert.ok(brew >= 0 && brew < install.search(/Gatekeeper|Open Anyway|\.zip/), 'Homebrew is not before the zip');
  const codes = [...install.matchAll(/<code[^>]*>([\s\S]*?)<\/code>/g)].map((m) => text(m[1]));
  assert.deepEqual(codes.slice(0, 4), [
    'brew install --cask itigancov/tap/pith',
    'brew upgrade --cask pith',
    'brew uninstall --cask pith',
    'brew uninstall --cask --zap pith',
  ]);
});

test('every brew command has its own copy button with a distinct name', () => {
  const names = [...install.matchAll(/<button\b[^>]*aria-label="([^"]*)"/g)].map((m) => m[1]);
  assert.equal(names.length, 4, names.join(' | '));
  assert.equal(new Set(names).size, 4);
  for (const n of names) assert.match(n, /^Copy /);
  const islands = [...install.matchAll(/<astro-island\b[^>]*component-url="([^"]*)"/g)].map((m) => m[1]);
  assert.equal(islands.length, 4);
  for (const i of islands) assert.match(i, /CopyButton/);
});

test('the install section links the zip of the latest release', () => {
  assert.ok(links(install).some((l) => l.href === ZIP && /zip/i.test(l.text)), JSON.stringify(links(install)));
});

test('Gatekeeper is an ordered list of steps: move to Applications, open, Privacy & Security, Open Anyway', () => {
  const list = install.match(/<ol\b[\s\S]*?<\/ol>/)?.[0] ?? '';
  const steps = [...list.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) => text(m[1]));
  assert.ok(steps.length >= 4, JSON.stringify(steps));
  const at = (re) => steps.findIndex((s) => re.test(s));
  const [a, b, c] = [at(/Applications/), at(/Open it|open/i), at(/Privacy & Security/)];
  assert.ok(a >= 0 && b > a && c > b, JSON.stringify(steps));
  assert.match(steps[c], /Open Anyway/);
});

test('it says plainly there is no Developer ID, so no notarization, and that Homebrew handles it', () => {
  const t = text(install);
  assert.match(t, /no Developer ID/);
  assert.match(t, /not notarized/);
  assert.match(t, /Homebrew (does|handles) (that|this|it)/);
});

test('the requirements sit in the Install section before the install options', () => {
  const t = text(install);
  const req = t.search(/macOS 14 \(?Sonoma\)? or later/);
  assert.ok(req >= 0, t);
  assert.match(t, /Apple silicon or Intel/);
  assert.ok(install.search(/macOS 14/) < install.indexOf('<code'), 'requirements come after the commands');
});

test('the footer links GitHub, Changelog, Releases and the MIT licence', () => {
  const found = Object.fromEntries(links(footer).map((l) => [l.text, l.href]));
  assert.equal(found['GitHub'], 'https://github.com/itigancov/pith');
  assert.equal(found['Changelog'], 'https://github.com/itigancov/pith/blob/main/CHANGELOG.md');
  assert.equal(found['Releases'], 'https://github.com/itigancov/pith/releases');
  assert.equal(found['MIT licence'], 'https://github.com/itigancov/pith/blob/main/LICENSE');
});

test('the footer links every section of the page, and each link lands on its section', () => {
  const ids = [...html.matchAll(/<section\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1]).filter((id) => id !== 'top');
  // the link lists only: the close's own buttons may point into the page too (Install with Homebrew)
  const lists = [...footer.matchAll(/<ul\b[\s\S]*?<\/ul>/g)].map((m) => m[0]).join('');
  const anchors = links(lists).map((l) => l.href).filter((h) => h.startsWith('#') && h !== '#top').map((h) => h.slice(1));
  assert.deepEqual(anchors, ids);
});

test('headings step one level at a time', () => {
  const levels = [...html.matchAll(/<h([1-6])\b/g)].map((m) => +m[1]);
  assert.equal(levels[0], 1);
  levels.forEach((l, i) => { if (i) assert.ok(l <= levels[i - 1] + 1, `h${levels[i - 1]} then h${l}: ${levels.join('')}`); });
});
