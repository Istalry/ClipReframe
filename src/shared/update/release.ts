import { z } from 'zod';

const REPOSITORY = 'Istalry/ClipReframe';

export const LATEST_RELEASE_API = `https://api.github.com/repos/${REPOSITORY}/releases/latest`;

export const RELEASES_PAGE = `https://github.com/${REPOSITORY}/releases/latest`;

/** The part of GitHub's answer that the update check reads. */
export const latestReleaseSchema = z.object({
  tag_name: z.string(),
  assets: z.array(z.object({ name: z.string(), size: z.number().nonnegative() })),
});

/**
 * Folder holding the files of one release. The updater is pointed at this folder rather than at
 * "the latest release", so it can only install the version the banner named.
 */
export function releaseFeedUrl(version: string): string {
  return `https://github.com/${REPOSITORY}/releases/download/v${version}`;
}

export function releasePageUrl(version: string): string {
  return `https://github.com/${REPOSITORY}/releases/tag/v${version}`;
}

const FEED_SWITCH = '--update-feed=';
const LOOPBACK_HOSTS = ['127.0.0.1', 'localhost', '[::1]'];

/**
 * Feed used by the end-to-end test instead of GitHub. Restricted to plain HTTP on this machine, so
 * a crafted shortcut cannot point the updater at another server (the signature is checked anyway).
 */
export function parseTestFeed(argv: readonly string[]): string | null {
  const arg = argv.find((a) => a.startsWith(FEED_SWITCH));
  if (!arg) {
    return null;
  }
  try {
    const url = new URL(arg.slice(FEED_SWITCH.length));
    const allowed = url.protocol === 'http:' && LOOPBACK_HOSTS.includes(url.hostname);
    return allowed ? url.href.replace(/\/+$/, '') : null;
  } catch {
    return null;
  }
}
