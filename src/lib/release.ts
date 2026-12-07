// Pith's latest release, read at build time. The only logic on the site.
// A failed request or a missing zip throws: a failed build beats a stale download link.

import { readFile } from 'node:fs/promises';

const REPO = 'itigancov/pith';

export interface Release {
  /** `0.2.0` */
  version: string;
  /** `v0.2.0` */
  tag: string;
  /** Release asset `Pith-<version>.zip` */
  zipUrl: string;
  releaseUrl: string;
  changelogUrl: string;
}

export interface ReleaseOptions {
  /** Defaults to the global `fetch`; tests pass recorded responses. */
  fetch?: typeof fetch;
  /** Defaults to `GITHUB_TOKEN`; lifts the API rate limit. Public data, so optional. */
  token?: string;
}

export async function getRelease(options: ReleaseOptions = {}): Promise<Release> {
  const doFetch = options.fetch ?? fetch;
  const token = options.token ?? process.env.GITHUB_TOKEN;
  const endpoint = `https://api.github.com/repos/${REPO}/releases/latest`;

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'pith-site-build',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await doFetch(endpoint, { headers });
  } catch (cause) {
    throw new Error(`Could not read Pith's latest release (${endpoint}): ${(cause as Error).message}`);
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    let detail = body;
    try { detail = JSON.parse(body).message ?? body; } catch { /* not JSON */ }
    throw new Error(
      `Could not read Pith's latest release: GET ${endpoint} answered ${res.status} ${detail}`.trim() +
        (token ? '' : ' (no GITHUB_TOKEN set; unauthenticated requests are rate limited)'),
    );
  }

  const data = await res.json();
  const tag: unknown = data.tag_name;
  if (typeof tag !== 'string' || !/^v\d+\.\d+\.\d+/.test(tag)) {
    throw new Error(`Pith's latest release has an unexpected tag: ${JSON.stringify(tag)} (expected v<major>.<minor>.<patch>)`);
  }
  const version = tag.slice(1);
  const zipName = `Pith-${version}.zip`;
  const zip = (data.assets ?? []).find((a: { name: string; state?: string }) => a.name === zipName && a.state === 'uploaded');
  if (!zip) {
    throw new Error(`Pith's latest release ${tag} has no uploaded asset named ${zipName}; refusing to build a page without a download.`);
  }

  return {
    version,
    tag,
    zipUrl: zip.browser_download_url,
    releaseUrl: data.html_url,
    changelogUrl: `https://github.com/${REPO}/blob/main/CHANGELOG.md`,
  };
}

let latest: Promise<Release> | undefined;
/**
 * The release for this build, fetched once and shared by every page and component.
 * Test seam: when PITH_RELEASE_FIXTURE names a file of a recorded API response, the build reads
 * that instead of the network. Only the tests set it.
 */
export function latestRelease(): Promise<Release> {
  return (latest ??= getRelease({ fetch: recordedFetch(process.env.PITH_RELEASE_FIXTURE) }));
}

function recordedFetch(file: string | undefined): typeof fetch | undefined {
  if (!file) return undefined;
  return async () => new Response(await readFile(file, 'utf8'), { status: 200, headers: { 'content-type': 'application/json' } });
}

/** `v0.2 · early` while the major version is 0, `v1.0` after. */
export function badgeLabel(version: string): string {
  const [major, minor] = version.split('.');
  return `v${major}.${minor}${major === '0' ? ' · early' : ''}`;
}
