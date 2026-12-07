// A real browser for the build tests: serves a built site over http on 127.0.0.1 and drives a headless
// Chrome over the DevTools protocol (Node >= 22: global WebSocket and fetch, no dependencies).
// Chrome: $CHROME_PATH, else the usual macOS and Linux paths (GitHub's ubuntu runners have Chrome).
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webm': 'video/webm',
};

/** Serve a folder at the site root. Returns { url, close }. */
export async function serve(dir) {
  const server = createServer((req, res) => {
    let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    let file = join(dir, p);
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise((r) => server.close(r)) };
}

function chromePath() {
  const found = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser']
    .find((p) => p && existsSync(p));
  if (!found) throw new Error('no Chrome found: set CHROME_PATH');
  return found;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Start a headless Chrome. Returns { page(), close() }. */
export async function launch() {
  const profile = mkdtempSync(join(tmpdir(), 'pith-site-chrome-'));
  const child = spawn(chromePath(), [
    '--headless=new', `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', '--mute-audio', '--disable-gpu',
    ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank',
  ], { stdio: 'ignore' });
  let port = null;
  for (let i = 0; i < 200 && !port; i++) {
    await sleep(50);
    try { port = parseInt(readFileSync(join(profile, 'DevToolsActivePort'), 'utf8'), 10) || null; } catch { /* not yet */ }
  }
  if (!port) { child.kill(); throw new Error('Chrome did not start'); }
  const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const ws = new WebSocket(webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r, { once: true }); ws.addEventListener('error', j, { once: true }); });

  let id = 0;
  const pending = new Map();
  const listeners = new Set();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else listeners.forEach((f) => f(m));
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const i = ++id;
    pending.set(i, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
    ws.send(JSON.stringify({ id: i, method, params, sessionId }));
  });

  /** A fresh tab at a viewport size, with emulated media features (e.g. { 'prefers-reduced-motion': 'reduce' }).
   *  Motion and colour scheme are always set (no motion preference, light), so the machine's own settings
   *  never leak into a test. `frozen`: the page's animation clock stands still from the first frame, so a
   *  test can seek through its animations. */
  async function page({ width = 1440, height = 900, media = {}, frozen = false } = {}) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const S = (method, params) => send(method, params, sessionId);
    await S('Page.enable');
    await S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    const features = { 'prefers-reduced-motion': 'no-preference', 'prefers-color-scheme': 'light', ...media };
    await S('Emulation.setEmulatedMedia', { features: Object.entries(features).map(([name, value]) => ({ name, value })) });
    if (frozen) { await S('Animation.enable'); await S('Animation.setPlaybackRate', { playbackRate: 0 }); }
    return {
      /** Load a URL; resolves on the load event. */
      async goto(url) {
        const loaded = new Promise((r) => {
          const f = (m) => { if (m.sessionId === sessionId && m.method === 'Page.loadEventFired') { listeners.delete(f); r(); } };
          listeners.add(f);
        });
        await S('Page.navigate', { url });
        await loaded;
      },
      /** Evaluate an expression (or a function and its JSON arguments) in the page; returns its value. */
      async eval(fn, ...args) {
        const expression = typeof fn === 'function' ? `(${fn})(...${JSON.stringify(args)})` : fn;
        const { result, exceptionDetails } = await S('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        return result.value;
      },
      /** Move the mouse to a point of the viewport (hover). */
      async move(x, y) {
        await S('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, pointerType: 'mouse' });
      },
      /** Press and release a key, e.g. 'Tab'. */
      async press(key) {
        const code = { Tab: 9, Enter: 13, Escape: 27 }[key];
        for (const type of ['rawKeyDown', 'keyUp'])
          await S('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code });
      },
      /** A PNG (base64) of a region of the viewport. */
      async shot({ x, y, width: w, height: h }) {
        const { data } = await S('Page.captureScreenshot', { format: 'png', clip: { x, y, width: w, height: h, scale: 1 } });
        return data;
      },
      close: () => send('Target.closeTarget', { targetId }),
    };
  }

  return {
    page,
    async close() {
      try { await Promise.race([send('Browser.close'), sleep(2000)]); } catch { /* closing */ }
      ws.close();
      child.kill();
      await sleep(100);
      rmSync(profile, { recursive: true, force: true });
    },
  };
}
