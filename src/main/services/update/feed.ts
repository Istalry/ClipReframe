import { net } from 'electron';

import { AppError } from '@shared/errors';
import { parseManifest } from '@shared/update/manifest';
import { LATEST_RELEASE_API, latestReleaseSchema } from '@shared/update/release';

import { createLogger } from '../../logger';

const log = createLogger('update');

const TIMEOUT_MS = 20_000;

/** A newer release may exist; `version` is not compared with the running one here. */
export interface PublishedRelease {
  version: string;
  downloadBytes: number | null;
}

/**
 * GET a small file. Chromium's network stack is used so the system proxy applies; the fixed
 * User-Agent keeps the app and Windows versions out of the request.
 */
async function get(url: string, signal?: AbortSignal): Promise<Buffer> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let response: Response;
  try {
    response = await net.fetch(url, {
      headers: { 'User-Agent': 'ClipReframe' },
      credentials: 'omit',
      cache: 'no-store',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (response.ok) {
      return Buffer.from(await response.arrayBuffer());
    }
  } catch (err) {
    if (signal?.aborted) {
      throw new AppError('UPDATE_CANCELLED', 'Cancelled');
    }
    log.warn(`GET ${url} failed`, err);
    throw new AppError(
      'UPDATE_CHECK_FAILED',
      'GitHub could not be reached. Check your internet connection.',
    );
  }
  log.warn(`GET ${url} answered ${response.status}`);
  if (response.status === 404) {
    throw new AppError('UPDATE_CHECK_FAILED', 'The release has no update files.');
  }
  throw new AppError(
    'UPDATE_CHECK_FAILED',
    `GitHub refused the request (error ${response.status}). Try again later.`,
  );
}

/** Newest published release, from GitHub or from the end-to-end test feed. */
export async function fetchLatestRelease(testFeed: string | null): Promise<PublishedRelease> {
  if (testFeed) {
    const manifest = parseManifest((await get(`${testFeed}/latest.yml`)).toString('utf8'));
    if (!manifest) {
      throw new AppError('UPDATE_CHECK_FAILED', 'The test feed is unreadable.');
    }
    return { version: manifest.version, downloadBytes: manifest.size };
  }
  const body = (await get(LATEST_RELEASE_API)).toString('utf8');
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    json = null;
  }
  const release = latestReleaseSchema.safeParse(json);
  if (!release.success) {
    log.warn('unexpected answer from the releases API', release.error.issues);
    throw new AppError('UPDATE_CHECK_FAILED', 'GitHub sent an unexpected answer. Try again later.');
  }
  return {
    version: release.data.tag_name.replace(/^v/, ''),
    downloadBytes: release.data.assets.find((a) => a.name.endsWith('-setup.exe'))?.size ?? null,
  };
}

/** The manifest and its detached signature, as the exact bytes that were signed. */
export async function fetchSignedManifest(
  feed: string,
  signal: AbortSignal,
): Promise<{ manifest: Buffer; signature: Buffer }> {
  const [manifest, signature] = await Promise.all([
    get(`${feed}/latest.yml`, signal),
    get(`${feed}/latest.yml.sig`, signal),
  ]);
  return { manifest, signature };
}
