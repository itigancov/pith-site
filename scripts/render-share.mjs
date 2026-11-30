#!/usr/bin/env node
// Render the share pictures with the headless Chrome the tests use ($CHROME_PATH, else the usual paths):
//   public/og.png               1200x630, the hero's visual at its last frame (the Panel open, the keys at rest)
//   public/apple-touch-icon.png 180x180, the app icon (public/favicon.svg) in its light colours
// Usage: npm run render-share      (from the repo root; check the two PNGs in)
// The hero frame is the built page's own: the desk (found by its accessible name from hero.json) is
// stretched over a 1200x630 viewport, reduced motion shows its last frame. The Panel text is set in the
// system font stack, so render on a Mac: that is the face the real app shows.
import { writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from '../tests/helpers.mjs';
import { serve, launch } from '../tests/browser.mjs';

const root = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const hero = JSON.parse(readFileSync(root('src/content/hero.json'), 'utf8'));

const site = await serve(build('/').out);
const icons = await serve(root('public'));
const browser = await launch();
try {
  const og = await browser.page({ width: 1200, height: 630, media: { 'prefers-reduced-motion': 'reduce' } });
  await og.goto(site.url);
  const found = await og.eval((label) => {
    const desk = document.querySelector(`[role="img"][aria-label="${CSS.escape(label)}"]`);
    if (!desk) return false;
    // the page's own bar is fixed above the hero: leave it out of the frame
    document.querySelectorAll('header, footer').forEach((el) => { el.style.display = 'none'; });
    desk.style.cssText += ';position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483647';
    return true;
  }, hero.visualLabel);
  if (!found) throw new Error('the hero visual is not on the page');
  await og.eval('document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))');
  writeFileSync(root('public/og.png'), Buffer.from(await og.shot({ x: 0, y: 0, width: 1200, height: 630 }), 'base64'));

  const touch = await browser.page({ width: 180, height: 180 });
  await touch.goto(`${icons.url}favicon.svg`);
  // the SVG's own rounded square is white on white: the corners vanish, the icon is full-bleed as iOS wants it
  await touch.eval(`document.documentElement.style.cssText = 'width:180px;height:180px;background:#fff'`);
  await touch.eval(`(() => { const s = document.documentElement; s.setAttribute('width', '180'); s.setAttribute('height', '180'); })()`);
  writeFileSync(root('public/apple-touch-icon.png'), Buffer.from(await touch.shot({ x: 0, y: 0, width: 180, height: 180 }), 'base64'));
  console.log('wrote public/og.png (1200x630) and public/apple-touch-icon.png (180x180)');
} finally {
  await browser.close();
  await site.close();
  await icons.close();
}
