// Seam: the built page. The Details section as a visitor reads it: five features, each a card with a
// fragment of the app (rebuilt in HTML until the real screenshots land), named for a screen reader,
// the shortcuts as key caps, the headings in order.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { build, decode } from './helpers.mjs';

let html, section;
before(() => {
  html = build('/pith-site/').html;
  const start = html.search(/<section[^>]*\bid="details"/);
  assert.ok(start >= 0, 'the page has a Details section');
  const settings = html.search(/<section[^>]*\bid="settings"/);
  assert.ok(settings > start, 'the Settings section follows');
  section = html.slice(start, html.indexOf('</section>', settings));
});

const text = (s) => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const headings = (s) => [...s.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g)].map((m) => ({ level: +m[1], text: text(m[2]) }));
const fragments = () => [...section.matchAll(/<div\b[^>]*role="img"[^>]*>/g)].map((m) => m[0]);
const combos = (s) => [...s.matchAll(/(?:<kbd\b[^>]*>[^<]*<\/kbd>\s*)+/g)]
  .map((m) => [...m[0].matchAll(/<kbd\b[^>]*>([^<]*)<\/kbd>/g)].map((k) => decode(k[1]).trim()).join(''));

test('two sections, each an h2 with h3 cards: Trash and Shortcuts; Open at login, text size, appearance', () => {
  const h = headings(section);
  assert.deepEqual(h.map((x) => x.level), [2, 3, 3, 2, 3, 3, 3]);
  const names = h.filter((x) => x.level === 3).map((x) => x.text);
  for (const re of [/Trash/, /Open at login/, /Text size/, /Appearance/, /Shortcuts/])
    assert.ok(names.some((n) => re.test(n)), `${re} in ${JSON.stringify(names)}`);
});

test('headings on the whole page step one level at a time', () => {
  const h = headings(html);
  assert.equal(h[0].level, 1);
  h.forEach((x, i) => { if (i) assert.ok(x.level <= h[i - 1].level + 1, `${x.text} follows ${h[i - 1].text}`); });
});

test('Details comes after Stack and Search', () => {
  assert.ok(html.indexOf('id="details"') > html.indexOf('id="stack-search"'));
});

test('every fragment has alt text, five fragments, each named for its final file in pith/site-media', () => {
  const frags = fragments();
  assert.equal(frags.length, 5);
  for (const f of frags) assert.ok((f.match(/aria-label="([^"]*)"/)?.[1] ?? '').trim().length >= 20, `a name on ${f}`);
  const comments = [...section.matchAll(/<!--([\s\S]*?)-->/g)].map((m) => m[1]).filter((c) => /pith\/site-media/.test(c));
  assert.equal(comments.length, 5);
  for (const c of comments) assert.match(c, /pith\/site-media:\s*details-\S+\.png/);
});

test('Trash: the undo toast reads "Note moved to Trash" with Undo ⌘Z', () => {
  const t = text(section);
  assert.match(t, /Note moved to Trash/);
  assert.match(t, /Undo\s*⌘Z/);
  assert.ok(combos(section).includes('⌘⌫'));
});

test('Open at login: the row and what it keeps working', () => {
  assert.match(text(section), /Open at login[\s\S]*Keeps the Hotkey working after a restart/);
});

test('text size: 10 to 48 pt with ⌘+ ⌘− ⌘0', () => {
  const t = text(section);
  assert.match(t, /10 to 48 pt/);
  for (const c of ['⌘+', '⌘−', '⌘0']) assert.ok(combos(section).includes(c), c);
});

test('appearance: System, Light and Dark', () => {
  const t = text(section);
  for (const w of ['System', 'Light', 'Dark']) assert.ok(t.includes(w), w);
});

test('seven reassignable Shortcuts, each a row of key caps', () => {
  const list = [...section.matchAll(/<div\b[^>]*data-shortcut[^>]*>([\s\S]*?)<\/div>/g)].map((m) => m[1]);
  assert.equal(list.length, 7);
  const keys = list.map((li) => combos(li)[0]);
  assert.deepEqual(keys, ['⌥Space', '⌘N', '⌘1', '⌘F', '⇧⌘[', '⇧⌘]', '⌘⌫']);
  assert.match(text(section), /seven|Seven/);
});
