// Seam: the built page, run in a browser DOM (jsdom) at a given address: whether a visit there requests the
// Cloudflare Web Analytics beacon. jsdom runs the inline scripts and fetches nothing, so no hit is sent.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM, VirtualConsole } from 'jsdom';
import { build, DEPLOY_BASE } from './helpers.mjs';
import { analytics } from '../site.config.mjs';

const BEACON = 'https://static.cloudflareinsights.com/beacon.min.js';

let html;
before(() => { html = build(DEPLOY_BASE).html; });

const beaconsAt = (url) => {
  // the page's other inline scripts need browser APIs jsdom lacks; their errors are not this test's
  const { window } = new JSDOM(html, { url, runScripts: 'dangerously', virtualConsole: new VirtualConsole() });
  const beacons = [...window.document.querySelectorAll('script[src*="cloudflareinsights"]')];
  window.close();
  return beacons;
};

test('on the deployed site: one beacon, deferred, with the configured token', () => {
  const beacons = beaconsAt('https://itigancov.github.io/pith/');
  assert.equal(beacons.length, 1);
  assert.equal(beacons[0].getAttribute('src'), BEACON);
  assert.ok(beacons[0].hasAttribute('defer'));
  assert.deepEqual(JSON.parse(beacons[0].getAttribute('data-cf-beacon')), { token: analytics.token });
});

for (const url of ['http://127.0.0.1:4321/', 'http://localhost:4321/pith/']) {
  test(`served from ${url}: no beacon`, () => {
    assert.equal(beaconsAt(url).length, 0);
  });
}

test('the built HTML holds no other analytics token than the configured one', () => {
  assert.deepEqual([...new Set(html.match(/\b[0-9a-f]{32}\b/g))], [analytics.token]);
});
