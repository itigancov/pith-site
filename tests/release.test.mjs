// Seam: the release-data module. Runs against recorded GitHub API responses
// (tests/fixtures), with `fetch` injected: no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getRelease, badgeLabel } from '../src/lib/release.ts';

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8');

/** A fetch that answers with a recorded body and records the request. */
function recorded(name, status = 200) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url: String(url), headers: init?.headers ?? {} });
    return new Response(fixture(name), { status, headers: { 'content-type': 'application/json' } });
  };
  return { fetch, calls };
}

test('latest release: version, tag, zip, release page and changelog', async () => {
  const { fetch } = recorded('release-latest');
  assert.deepEqual(await getRelease({ fetch }), {
    version: '0.2.0',
    tag: 'v0.2.0',
    zipUrl: 'https://github.com/itigancov/pith/releases/download/v0.2.0/Pith-0.2.0.zip',
    releaseUrl: 'https://github.com/itigancov/pith/releases/tag/v0.2.0',
    changelogUrl: 'https://github.com/itigancov/pith/blob/main/CHANGELOG.md',
  });
});

test('asks for the latest release of itigancov/pith, with the token when there is one', async () => {
  const anon = recorded('release-latest');
  await getRelease({ fetch: anon.fetch, token: '' });
  assert.equal(anon.calls[0].url, 'https://api.github.com/repos/itigancov/pith/releases/latest');
  assert.equal(anon.calls[0].headers.Authorization, undefined);

  const authed = recorded('release-latest');
  await getRelease({ fetch: authed.fetch, token: 'secret' });
  assert.equal(authed.calls[0].headers.Authorization, 'Bearer secret');
});

test('no zip asset named Pith-<version>.zip: the build fails and says which', async () => {
  const { fetch } = recorded('release-no-zip');
  await assert.rejects(getRelease({ fetch }), /Pith-0\.2\.0\.zip/);
});

test('HTTP error: the build fails with the status', async () => {
  await assert.rejects(getRelease({ fetch: recorded('release-404', 404).fetch }), /404/);
  await assert.rejects(getRelease({ fetch: recorded('release-403-ratelimit', 403).fetch }), /403.*rate limit/is);
});

test('network failure: the build fails and says so', async () => {
  const fetch = async () => { throw new TypeError('fetch failed'); };
  await assert.rejects(getRelease({ fetch }), /release/i);
});

test('badge: v<major>.<minor> · early while major is 0', () => {
  assert.equal(badgeLabel('0.2.0'), 'v0.2 · early');
  assert.equal(badgeLabel('0.10.3'), 'v0.10 · early');
  assert.equal(badgeLabel('1.0.0'), 'v1.0');
  assert.equal(badgeLabel('2.4.1'), 'v2.4');
});
