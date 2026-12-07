// Seam: the built page in a real browser, at the sizes the spec checks (desktop, two upright tablets, a
// phone). What a visitor scrolling screen by screen sees: every section after the hero fills one or two
// whole screens, so each screen shows one section; no picture is cut in two by the edge of a screen; and
// no copy button lies over the command it copies.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from './helpers.mjs';
import { serve, launch } from './browser.mjs';

const SIZES = [[1440, 900], [820, 1180], [768, 1024], [390, 844]];

let server, browser;
before(async () => {
  server = await serve(build('/').out);
  browser = await launch();
});
after(async () => {
  await browser?.close();
  await server?.close();
});

async function open(width, height) {
  const page = await browser.page({ width, height, media: { 'prefers-reduced-motion': 'reduce' } });
  await page.goto(server.url);
  await page.eval(() => document.fonts.ready.then(() => true));
  return page;
}

for (const [width, height] of SIZES) {
  test(`${width}x${height}: every section after the hero is one or two whole screens`, async () => {
    const page = await open(width, height);
    const sections = await page.eval(() => [...document.querySelectorAll('main > section, body > footer')]
      .slice(1).map((s) => ({ name: s.querySelector('h2')?.textContent.trim(), top: s.getBoundingClientRect().top + scrollY, height: s.offsetHeight })));
    await page.close();
    for (const s of sections) {
      const screens = s.height / height;
      assert.ok([1, 2].some((n) => Math.abs(screens - n) * height <= 2), `"${s.name}" is ${s.height}px tall, ${screens.toFixed(2)} screens`);
      assert.ok(Math.abs(s.top / height - Math.round(s.top / height)) * height <= 2, `"${s.name}" starts at ${s.top}px, off the screen grid`);
    }
  });

  test(`${width}x${height}: no picture is cut by the edge of a screen`, async () => {
    const page = await open(width, height);
    const cut = await page.eval((H) => [...document.querySelectorAll('main > section:not(:first-child) :is(picture, video, [role="img"])')]
      .filter((el) => el.getClientRects().length)
      .map((el) => { const r = el.getBoundingClientRect(); return { name: el.getAttribute('aria-label') ?? el.querySelector('img')?.alt ?? '', top: r.top + scrollY, bottom: r.bottom + scrollY }; })
      .filter((p) => Math.floor((p.top + 1) / H) !== Math.floor((p.bottom - 1) / H)), height);
    await page.close();
    assert.deepEqual(cut.map((p) => `${p.name.slice(0, 48)} (${Math.round(p.top)}-${Math.round(p.bottom)})`), []);
  });

  test(`${width}x${height}: no copy button lies over the command it copies`, async () => {
    const page = await open(width, height);
    const hits = await page.eval(() => [...document.querySelectorAll('button')].filter((b) => b.closest('div')?.querySelector('code')).flatMap((b) => {
      const code = b.closest('div:has(> code), div:has(code)').querySelector('code');
      const range = document.createRange();
      range.selectNodeContents(code);
      const br = b.getBoundingClientRect();
      return [...range.getClientRects()].filter((r) => r.width > 0 && r.left < br.right && r.right > br.left && r.top < br.bottom && r.bottom > br.top)
        .map((r) => `${b.getAttribute('aria-label')}: over "${code.textContent}" (button ${Math.round(br.left)}-${Math.round(br.right)}, ${Math.round(br.top)}-${Math.round(br.bottom)}; text ${Math.round(r.left)}-${Math.round(r.right)}, ${Math.round(r.top)}-${Math.round(r.bottom)})`);
    }));
    await page.close();
    assert.deepEqual([...new Set(hits)], []);
  });
}
