// Seam: the copy button island, as a visitor meets it in a browser DOM (jsdom): press it, the
// clipboard holds the text, "Copied" shows at once and a status region announces it, then it rests.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { transformWithOxc } from 'vite';

// The island is TSX: compile it next to the repo's node_modules so `react` resolves.
const root = fileURLToPath(new URL('..', import.meta.url));
const cache = join(root, 'node_modules/.cache/pith-site-tests');
mkdirSync(cache, { recursive: true });
const source = join(root, 'src/components/ui/CopyButton.tsx');
const { code } = await transformWithOxc(readFileSync(source, 'utf8'), source, { jsx: { runtime: 'automatic' } });
writeFileSync(join(cache, 'CopyButton.mjs'), code);

const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://example.test/' });
for (const k of ['window', 'document', 'navigator', 'HTMLElement', 'Node', 'MutationObserver'])
  Object.defineProperty(globalThis, k, { value: dom.window[k], configurable: true, writable: true });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act } = React;
const { default: CopyButton } = await import(pathToFileURL(join(cache, 'CopyButton.mjs')).href);

const TEXT = 'brew install --cask itigancov/tap/pith';
let host, root_, written;

beforeEach(async () => {
  written = [];
  Object.defineProperty(dom.window.navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (t) => { written.push(t); } },
  });
  host = dom.window.document.getElementById('root');
  root_ = createRoot(host);
  await act(async () => {
    root_.render(React.createElement('div', { 'data-copy': '' },
      React.createElement('code', null, TEXT),
      React.createElement(CopyButton, { text: TEXT, label: 'Copy', copied: 'Copied', failed: 'Press ⌘C', name: 'Copy install command' })));
  });
});
afterEach(async () => { await act(async () => root_.unmount()); });

const button = () => host.querySelector('button');
const status = () => host.querySelector('[role="status"]');
const press = () => act(async () => { button().dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });

test('a real button with an accessible name, reachable by Tab', () => {
  assert.equal(button().type, 'button');
  assert.equal(button().getAttribute('aria-label'), 'Copy install command');
  assert.ok(button().tabIndex >= 0);
  assert.ok(button().textContent.includes('Copy'));
});

test('press: the clipboard holds the text', async () => {
  await press();
  assert.deepEqual(written, [TEXT]);
});

test('press: "Copied" shows at once and a status region announces it', async () => {
  assert.equal(status().textContent, '');
  await press();
  assert.equal(status().textContent, 'Copied');
  assert.equal(button().getAttribute('data-copied'), 'true');
});

test('it goes back to "Copy" after a moment, and can be pressed again', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await press();
  await act(async () => t.mock.timers.tick(2000));
  assert.equal(status().textContent, '');
  assert.notEqual(button().getAttribute('data-copied'), 'true');
  await press();
  assert.deepEqual(written, [TEXT, TEXT]);
  assert.equal(status().textContent, 'Copied');
});

test('when the clipboard refuses, it does not say "Copied": it selects the command and says to press ⌘C', async () => {
  Object.defineProperty(dom.window.navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async () => { throw new Error('denied'); } },
  });
  dom.window.document.execCommand = () => false;
  await press();
  assert.equal(status().textContent, 'Press ⌘C');
  assert.notEqual(button().getAttribute('data-copied'), 'true');
  assert.equal(button().getAttribute('data-failed'), 'true');
  assert.equal(dom.window.getSelection().toString(), TEXT);
});

test('a secondary button for the commands that are not the first choice', async () => {
  await act(async () => {
    root_.render(React.createElement(CopyButton, { text: TEXT, label: 'Copy', copied: 'Copied', failed: 'Press ⌘C', variant: 'secondary' }));
  });
  assert.match(button().className, /btn--secondary/);
  assert.doesNotMatch(button().className, /btn--primary/);
});
