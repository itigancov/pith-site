// Seam: the built page in a real browser. The live-Markdown section as a visitor sees it: right after the
// hero, a Panel where a Note is typed once when it comes into view, styled as Pith styles it while it is
// typed (the Markers stay, the heading and **bold** turn bold, the dash turns into a list Marker); a mouse
// over it types it again; it is a picture, so the keyboard passes it by; reduced motion shows the finished Note. Elements are found
// by what they show (headings, the visual's accessible name, the Note's characters), never by class names.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from './helpers.mjs';
import { serve, launch } from './browser.mjs';

const read = (path) => readFileSync(new URL(`../src/content/${path}`, import.meta.url), 'utf8');
const copy = JSON.parse(read('live-markdown.json'));
const next = JSON.parse(read('stack-search.json'));
const source = read('notes/live-markdown.md').replace(/\n+$/, ''); // the Note as typed, Markers included
const lines = source.split('\n');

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
function install(label, h2) {
  const visual = document.querySelector(`[role="img"][aria-label="${CSS.escape(label)}"]`);
  const section = [...document.querySelectorAll('main > section')].find((s) => s.querySelector('h2')?.textContent.trim() === h2) ?? null;
  const rect = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
  const animations = () => document.getAnimations().filter((a) => section && section.contains(a.effect?.target));
  const running = () => animations().filter((a) => a.playState === 'running');
  // one frame of the visual: every character it shows, in order, with the face and weight it is drawn in
  // (a line starts with '\n'), and how many carets show (a 2px bar, the Panel's caret)
  const observe = () => {
    const glyphs = [];
    let carets = 0;
    const content = (el, p) => { const c = getComputedStyle(el, p).content; return /^".*"$/.test(c) ? JSON.parse(c) : ''; };
    const caret = (el, p) => {
      const cs = getComputedStyle(el, p);
      if (p && (cs.content === 'none' || cs.content === 'normal')) return false;
      return cs.display !== 'none' && cs.visibility === 'visible' && +cs.opacity > 0 && cs.width === '2px' && parseFloat(cs.height) >= 14;
    };
    const push = (ch, el, p) => {
      const cs = getComputedStyle(el, p);
      if (cs.visibility === 'visible') glyphs.push({ ch, weight: cs.fontWeight, mono: /^ui-monospace/.test(cs.fontFamily) });
    };
    const walk = (el, top) => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none') return;
      if (!top && /^(block|flex|grid|list-item)$/.test(cs.display) && glyphs.length && glyphs.at(-1).ch !== '\n') glyphs.push({ ch: '\n' });
      carets += [caret(el), caret(el, '::before'), caret(el, '::after')].filter(Boolean).length;
      for (const ch of content(el, '::before')) push(ch, el, '::before');
      for (const n of el.childNodes) {
        if (n.nodeType === 3) for (const ch of n.textContent) push(ch, el);
        else if (n.nodeType === 1) walk(n);
      }
      for (const ch of content(el, '::after')) push(ch, el, '::after');
    };
    if (visual) walk(visual, true);
    while (glyphs.at(-1)?.ch === '\n') glyphs.pop();
    return { text: glyphs.map((g) => g.ch).join(''), glyphs, carets };
  };
  // every frame of the visual's animations, `step` ms apart, read with the clock held
  const frames = (step) => {
    const all = animations();
    all.forEach((a) => a.pause());
    const end = Math.max(0, ...all.map((a) => a.effect.getComputedTiming().endTime));
    const out = [];
    for (let t = 0; t <= end + step; t += step) {
      all.forEach((a) => { a.currentTime = t; });
      out.push({ t, ...observe() });
    }
    return out;
  };
  window.__lm = { visual, section, rect, animations, running, observe, frames };
  return { visual: !!visual, section: !!section };
}

async function open(media = {}, options = {}) {
  const page = await browser.page({ ...options, media });
  await page.goto(server.url);
  const found = await page.eval(install, copy.visualLabel, copy.h2);
  assert.ok(found.section, `a section headed "${copy.h2}"`);
  assert.ok(found.visual, 'its visual is an image named by the content file\'s label');
  return page;
}

const toView = (page) => page.eval(async () => {
  window.__lm.visual.scrollIntoView({ block: 'center', behavior: 'instant' });
  await new Promise((r) => setTimeout(r, 300)); // the IntersectionObserver reports
});

test('it comes right after the hero, before Stack and Search, and says what live Markdown is', async () => {
  const page = await open({ 'prefers-reduced-motion': 'reduce' });
  const r = await page.eval(() => ({
    h2s: [...document.querySelectorAll('main h2')].map((h) => h.textContent.trim()),
    sections: [...document.querySelectorAll('main > section')].indexOf(window.__lm.section),
  }));
  assert.equal(r.sections, 1, 'the second section of the page');
  assert.deepEqual(r.h2s.slice(0, 2), [copy.h2, next.h2]);
  await page.close();
});

test('reduced motion: the finished Note at rest, styled as Pith shows it, and nothing moves when it is seen, hovered or focused', async () => {
  const page = await open({ 'prefers-reduced-motion': 'reduce' });
  await toView(page);
  const box = await page.eval(() => window.__lm.rect(window.__lm.visual));
  await page.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.eval(() => window.__lm.visual.focus());
  const r = await page.eval(() => ({ ...window.__lm.observe(), moving: window.__lm.animations().length }));
  assert.equal(r.text, source, 'every line of the Note shows as written, its Markers included');
  assert.equal(r.carets, 1, 'one caret, after the last line');
  assert.equal(r.moving, 0, 'nothing in the section animates');

  const at = (needle) => { const i = r.text.indexOf(needle); assert.ok(i >= 0, needle); return r.glyphs.slice(i, i + needle.length); };
  const [heading, bold, item] = [lines[0], lines[1].match(/\*\*[^*]+\*\*/)[0], lines[2]];
  const hashes = heading.match(/^#+/)[0].length;
  assert.ok(at(heading).slice(0, hashes).every((g) => g.mono && g.weight === '400'), 'the heading\'s # Markers in the mono face, not bold');
  assert.ok(at(heading).slice(hashes + 1).every((g) => g.weight === '700'), 'the heading\'s words bold');
  const b = at(bold);
  assert.ok([...b.slice(0, 2), ...b.slice(-2)].every((g) => g.mono && g.weight === '400'), 'the ** Markers in the mono face, not bold');
  assert.ok(b.slice(2, -2).every((g) => g.weight === '700' && !g.mono), `${bold} bold between them`);
  assert.ok(at(item)[0].mono, 'the list\'s dash is a Marker');
  await page.close();
});

test('it waits: nothing in the section moves until the Panel is on screen, and then nothing outside the Panel but the row of the Marker being typed', async () => {
  const page = await open({}, { frozen: true });
  assert.equal(await page.eval(() => window.__lm.running().length), 0, 'nothing runs on load, below the fold');
  await toView(page);
  const r = await page.eval(() => {
    const { running, visual } = window.__lm;
    return { count: running().length, outside: running().filter((a) => !visual.contains(a.effect.target) && !a.effect.target.closest('li')).length };
  });
  assert.ok(r.count > 0, 'the Note starts typing when it is seen');
  assert.equal(r.outside, 0, 'the section\'s words stand still: no fade-in on scroll');
  await page.close();
});

test('it types the Note once, in under 5 s, as Pith shows it at every key: Markers stay, the line styles as it is typed', async () => {
  const page = await open({}, { frozen: true });
  await toView(page);
  const plan = await page.eval(() => {
    const all = window.__lm.animations();
    return { iterations: [...new Set(all.map((a) => a.effect.getComputedTiming().iterations))], end: Math.max(...all.map((a) => a.effect.getComputedTiming().endTime)) };
  });
  assert.deepEqual(plan.iterations, [1], 'every animation plays once');
  assert.ok(plan.end <= 5000, `typed in ${plan.end} ms`);

  const frames = await page.eval(() => window.__lm.frames(10));
  assert.equal(frames[0].text, '', 'it starts on an empty Note');
  assert.equal(frames.at(-1).text, source, 'it ends on the finished Note');
  let typed = '';
  for (const f of frames) {
    assert.ok(source.startsWith(f.text), `at ${f.t} ms it shows a part of the Note, as typed: ${JSON.stringify(f.text)}`);
    assert.ok(f.text.length >= typed.length, `at ${f.t} ms nothing is taken back`);
    assert.equal(f.carets, 1, `at ${f.t} ms one caret shows`);
    typed = f.text;
  }
  // every key shows on its own frame; the `- ` of a list item under another comes with Enter (Pith
  // continues the list), and a new line shows once something is typed on it
  const seen = new Set(frames.map((f) => f.text));
  const keys = [];
  lines.forEach((line, i) => {
    const before = lines.slice(0, i).join('\n') + (i ? '\n' : '');
    const auto = i > 0 && /^- /.test(lines[i - 1]) && /^- /.test(line) ? 2 : 0;
    for (let k = Math.max(1, auto); k <= line.length; k++) keys.push(before + line.slice(0, k));
  });
  assert.deepEqual(keys.filter((k) => !seen.has(k)), [], 'one frame per key');

  // the Markers' look as it is typed, read at each frame
  const glyphsOf = (f, needle) => { const i = f.text.lastIndexOf(needle); return i < 0 ? null : f.glyphs.slice(i, i + needle.length); };
  const hashes = lines[0].match(/^#+/)[0];
  const word = lines[1].match(/\*\*([^*]+)\*\*/)[1];
  for (const f of frames) {
    if (f.text && hashes.startsWith(f.text))
      assert.ok(f.glyphs.every((g) => g.mono), `"${f.text}": a # at the line start is a heading Marker at once`);
    const open = f.text.match(new RegExp(`\\*\\*(${word.slice(0, 1)}[^*]*)\\*?$`));
    if (open) {
      const g = glyphsOf(f, open[0]);
      assert.ok(g.every((x) => !x.mono && x.weight === '400'), `"${open[0]}": plain text until the closing ** is typed`);
    }
    if (f.text.endsWith(`**${word}**`)) {
      const g = glyphsOf(f, `**${word}**`);
      assert.ok(g.slice(2, -2).every((x) => x.weight === '700') && [...g.slice(0, 2), ...g.slice(-2)].every((x) => x.mono),
        `"**${word}**": bold, its Markers dimmed, the moment the pair closes`);
    }
    if (f.text.endsWith(`\n-`)) assert.ok(!f.glyphs.at(-1).mono, '"-" alone is plain text');
    if (f.text.endsWith(`${lines[2].slice(0, 2)}`) && f.text.length > lines[0].length + lines[1].length + 1)
      assert.ok(f.glyphs.at(-2).mono, '"- " is a list Marker once the space is typed');
  }
  await page.close();
});

test('once: scrolled away and back after it finished, it does not type again', async () => {
  const page = await open({}, { frozen: true });
  await toView(page);
  await page.eval(() => window.__lm.animations().forEach((a) => a.finish()));
  await page.eval(async () => { scrollTo({ top: 0, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 300)); });
  await toView(page);
  const r = await page.eval(() => ({ running: window.__lm.running().length, text: window.__lm.observe().text }));
  assert.equal(r.running, 0);
  assert.equal(r.text, source);
  await page.close();
});

test('a mouse over the Panel types it again from the start; another pass while it types does not restart it', async () => {
  const page = await open({}, { frozen: true });
  await toView(page);
  await page.eval(() => window.__lm.animations().forEach((a) => a.finish()));
  const box = await page.eval(() => window.__lm.rect(window.__lm.visual));
  await page.move(box.x + box.width / 2, box.y + box.height / 2);
  let r = await page.eval(() => ({ running: window.__lm.running().length, text: window.__lm.observe().text }));
  assert.ok(r.running > 0, 'typing again');
  assert.equal(r.text, '', 'from an empty Note');

  await page.eval(() => window.__lm.animations().forEach((a) => { a.currentTime = 1500; }));
  const mid = await page.eval(() => window.__lm.observe().text);
  await page.move(box.x - 40, box.y - 40);
  await page.move(box.x + box.width / 2, box.y + box.height / 2);
  r = await page.eval(() => ({ text: window.__lm.observe().text }));
  assert.ok(mid.length > 0);
  assert.equal(r.text, mid, 'still where it was');
  await page.close();
});

test('a button under the rows types it again, for a keyboard or a finger; reduced motion has no button', async () => {
  const page = await open({}, { frozen: true });
  await toView(page);
  await page.eval(() => window.__lm.animations().forEach((a) => a.finish()));
  const r = await page.eval((label) => {
    const button = [...window.__lm.section.querySelectorAll('button')].find((b) => b.textContent.trim() === label);
    if (!button || button.hidden) return { button: false };
    button.focus();
    button.click();
    return { button: true, focused: document.activeElement === button, running: window.__lm.running().length, text: window.__lm.observe().text };
  }, copy.replay);
  assert.ok(r.button, `a visible button "${copy.replay}"`);
  assert.ok(r.focused, 'it takes focus');
  assert.ok(r.running > 0, 'typing again');
  assert.equal(r.text, '', 'from an empty Note');
  await page.close();

  const still = await open({ 'prefers-reduced-motion': 'reduce' });
  const shown = await still.eval(() => [...window.__lm.section.querySelectorAll('button')].filter((b) => b.getClientRects().length).length);
  assert.equal(shown, 0, 'no replay where nothing moves');
  await still.close();
});

test('the Panel is a picture, not a control: Tab passes it by', async () => {
  const page = await open({}, { frozen: true });
  await toView(page);
  const r = await page.eval(() => ({ tabIndex: window.__lm.visual.tabIndex, attr: window.__lm.visual.getAttribute('tabindex') }));
  assert.equal(r.attr, null, 'no tabindex on the Panel');
  assert.ok(r.tabIndex < 0, 'not in the Tab order');
  await page.close();
});

test('on a 390px phone the Panel fits the screen and shows the finished Note whole', async () => {
  const page = await open({ 'prefers-reduced-motion': 'reduce' }, { width: 390, height: 844 });
  await toView(page);
  const r = await page.eval(() => {
    const { visual, rect, observe } = window.__lm;
    const v = rect(visual);
    return { v, text: observe().text, spill: document.documentElement.scrollWidth > innerWidth };
  });
  assert.ok(r.v.x >= 0 && r.v.x + r.v.width <= 390, `inside the screen (${r.v.x}, ${r.v.width})`);
  assert.equal(r.text, source);
  assert.equal(r.spill, false, 'nothing runs past the screen');
  await page.close();
});
