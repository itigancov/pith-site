// Seam: the built page in a real browser. The hero visual as a visitor sees it: a desktop where
// ⌥ Space light up and the Panel slides in over another window, once, then rests; with reduced
// motion the Panel is open from the first frame. Elements are found by what they show (the visual's
// accessible name, the Note's text, the key caps), never by class names.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from './helpers.mjs';
import { serve, launch } from './browser.mjs';

const hero = JSON.parse(readFileSync(new URL('../src/content/hero.json', import.meta.url), 'utf8'));
const note = readFileSync(new URL('../src/content/notes/hero.md', import.meta.url), 'utf8');
const noteLines = note.replace(/\n+$/, '').split('\n').filter((l) => l.trim());
const heading = noteLines[0]; // the Note's first line, Marker included: `# Release notes draft`

let server, browser;
before(async () => {
  server = await serve(build('/').out);
  browser = await launch();
});
after(async () => {
  await browser?.close();
  await server?.close();
});

/** Installed in the page: find things by what they show. */
function install(label) {
  const visual = document.querySelector(`[role="img"][aria-label="${CSS.escape(label)}"]`);
  // the text an element shows: its text and the generated content of its pseudo-elements
  const shown = (el) => {
    const pseudo = (p) => { const c = getComputedStyle(el, p).content; return /^".*"$/.test(c) ? JSON.parse(c) : ''; };
    return pseudo('::before') + [...el.childNodes].map((n) => (n.nodeType === 3 ? n.textContent : n.nodeType === 1 ? shown(n) : '')).join('') + pseudo('::after');
  };
  const all = () => (visual ? [visual, ...visual.querySelectorAll('*')] : []);
  // the innermost element that shows exactly this text
  const find = (text) => all().filter((el) => shown(el).trim() === text.trim()).at(-1) ?? null;
  const opacity = (el) => { let o = 1; for (let e = el; e; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o; };
  const rect = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
  const animations = () => document.getAnimations().filter((a) => visual && visual.contains(a.effect?.target));
  const keys = () => (visual ? [...visual.querySelectorAll('kbd')] : []);
  window.__hero = { visual, shown, find, opacity, rect, animations, keys };
  return !!visual;
}

async function open(media = {}, options = {}) {
  const page = await browser.page({ ...options, media });
  await page.goto(server.url);
  assert.ok(await page.eval(install, hero.visualLabel), 'the hero visual is an image with the content file\'s label');
  return page;
}

test('reduced motion: the Panel is open on the first frame, the Note fully shown, and nothing in the visual moves', async () => {
  const page = await open({ 'prefers-reduced-motion': 'reduce' });
  const r = await page.eval((h) => {
    const { find, opacity, animations, keys } = window.__hero;
    const el = find(h);
    return { found: !!el, opacity: el && opacity(el), moving: animations().length, keys: keys().map((k) => k.textContent.trim()) };
  }, heading);
  assert.ok(r.found, `the Note's heading "${heading}" shows`);
  assert.equal(r.opacity, 1);
  assert.equal(r.moving, 0);
  assert.deepEqual(r.keys, ['⌥', 'Space'], 'the Hotkey shows as key caps');
  await page.close();
});

const near = (a, b) => ['x', 'y', 'width', 'height'].every((k) => Math.abs(a[k] - b[k]) < 0.5);

/** The box round the key caps, a few pixels wider. */
function keysBox() {
  const r = window.__hero.keys().map(window.__hero.rect);
  const x = Math.min(...r.map((b) => b.x)), y = Math.min(...r.map((b) => b.y));
  return { x: x - 4, y: y - 4, width: Math.max(...r.map((b) => b.x + b.width)) - x + 8, height: Math.max(...r.map((b) => b.y + b.height)) - y + 8 };
}

test('on load ⌥ Space light up, then the Panel slides in, once, settling by 1.5 s on the open Panel', async () => {
  // the last frame, as a reduced-motion visitor sees it from the start
  const still = await open({ 'prefers-reduced-motion': 'reduce' });
  const rest = await still.eval((h) => window.__hero.rect(window.__hero.find(h)), heading);
  const box = await still.eval(keysBox);
  const keysAtRest = await still.shot(box);
  await still.close();

  const page = await open({}, { frozen: true });
  // every animation in the visual, paused, so its frames can be read one by one
  const plan = await page.eval((h) => {
    const { find, keys, animations } = window.__hero;
    const line = find(h), caps = keys();
    const all = animations();
    all.forEach((a) => a.pause());
    const t = (a) => a.effect.getComputedTiming();
    const onCap = (a) => caps.some((c) => c.contains(a.effect.target));
    const onPanel = (a) => a.effect.target.contains(line) && !caps.some((c) => a.effect.target.contains(c));
    return {
      count: all.length,
      iterations: [...new Set(all.map((a) => t(a).iterations))],
      end: Math.max(...all.map((a) => t(a).endTime)),
      keysStart: Math.min(...all.filter(onCap).map((a) => t(a).delay)),
      panelStart: Math.min(...all.filter(onPanel).map((a) => t(a).delay)),
    };
  }, heading);
  assert.ok(plan.count > 0, 'the visual animates on load');
  assert.deepEqual(plan.iterations, [1], 'every animation plays once');
  assert.ok(plan.end <= 1500, `settled by 1.5 s (ends at ${plan.end} ms)`);
  assert.ok(Number.isFinite(plan.keysStart) && Number.isFinite(plan.panelStart), 'the key caps and the Panel both move');
  assert.ok(plan.keysStart < plan.panelStart, 'the keys light before the Panel comes');

  const frame = (ms) => page.eval((h, at) => {
    const { find, animations, opacity, rect } = window.__hero;
    animations().forEach((a) => { a.currentTime = at; });
    const line = find(h);
    return { opacity: opacity(line), rect: rect(line) };
  }, heading, ms);
  const first = await frame(0);
  assert.ok(first.opacity < 0.05, 'no Panel before the keys are pressed');
  const unlit = await page.shot(box);
  await frame(plan.panelStart);
  assert.notEqual(await page.shot(box), unlit, 'the key caps are lit as the Panel comes');
  const last = await frame(plan.end);
  assert.equal(last.opacity, 1);
  assert.ok(near(last.rect, rest), 'the last frame is the open Panel a reduced-motion visitor sees');
  assert.equal(await page.shot(box), keysAtRest, 'the keys are back at rest');
  await page.close();
});

test('the Panel shows the Note as Pith does: every line as written, Markers kept and dimmed, a heading bold at the text\'s size', async () => {
  const page = await open({ 'prefers-reduced-motion': 'reduce' });
  const bold = note.match(/\*\*[^*\n]+\*\*/)?.[0];
  assert.ok(bold, 'the hero Note has some **bold**');
  const r = await page.eval((lines, b) => {
    const { find } = window.__hero;
    const cs = (el) => el && getComputedStyle(el);
    const heading = find(lines[0]), text = find(lines.find((l) => /^\w/.test(l)));
    // the heading's Marker: the element inside it that shows only the `#`s
    const marker = [...heading.querySelectorAll('*')].find((el) => /^#+$/.test(window.__hero.shown(el).trim()));
    const strong = find(b);
    const inner = strong && [...strong.querySelectorAll('*')].find((el) => window.__hero.shown(el).trim() === '**');
    return {
      missing: lines.filter((l) => !find(l)),
      heading: { weight: cs(heading).fontWeight, size: cs(heading).fontSize },
      text: { weight: cs(text).fontWeight, size: cs(text).fontSize },
      marker: marker && { family: cs(marker).fontFamily, weight: cs(marker).fontWeight, colour: cs(marker).color },
      bold: strong && { weight: cs(strong).fontWeight, marker: cs(inner)?.fontWeight },
    };
  }, noteLines, bold);
  assert.deepEqual(r.missing, [], 'every line of the Note shows as written, its Markers included');
  assert.equal(r.heading.weight, '700');
  assert.equal(r.heading.size, r.text.size, 'no size jump: the heading keeps the text size');
  assert.equal(r.text.weight, '400');
  assert.ok(r.marker, 'the heading shows its # Marker');
  assert.match(r.marker.family, /^ui-monospace/, 'Markers are in the mono face');
  assert.equal(r.marker.weight, '400');
  assert.equal(r.marker.colour, 'rgba(0, 0, 0, 0.55)', 'Markers in the secondary colour');
  assert.ok(r.bold, `${bold} shows`);
  assert.equal(r.bold.weight, '700', `${bold} is bold`);
  assert.equal(r.bold.marker, '400', 'its ** Markers are not');
  await page.close();
});

for (const [width, height] of [[390, 844], [320, 640]]) {
  test(`on a ${width}px phone the visual still shows the Panel's heading and both key caps, whole, inside it`, async () => {
    const page = await open({ 'prefers-reduced-motion': 'reduce' }, { width, height });
    const r = await page.eval((h) => {
      const { visual, find, keys, rect } = window.__hero;
      const v = rect(visual), line = find(h);
      const inside = (b) => b.x >= v.x - 0.5 && b.y >= v.y - 0.5 && b.x + b.width <= v.x + v.width + 0.5 && b.y + b.height <= v.y + v.height + 0.5;
      return {
        visual: v,
        heading: !!line && inside(rect(line)),
        keys: keys().map((k) => inside(rect(k))),
        spill: document.documentElement.scrollWidth > innerWidth,
      };
    }, heading);
    assert.ok(r.visual.height >= 200, `the visual has room (${r.visual.height}px tall)`);
    assert.ok(r.heading, 'the Note\'s heading shows inside the visual');
    assert.deepEqual(r.keys, [true, true], 'both key caps show whole inside the visual');
    assert.equal(r.spill, false, 'nothing runs past the screen');
    await page.close();
  });
}

test('then it rests: nothing in the visual moves after 1.5 s', async () => {
  const page = await open();
  await new Promise((r) => setTimeout(r, 1600));
  assert.equal(await page.eval(() => window.__hero.animations().length), 0);
  await new Promise((r) => setTimeout(r, 1000));
  assert.equal(await page.eval(() => window.__hero.animations().length), 0, 'nothing starts again');
  await page.close();
});
