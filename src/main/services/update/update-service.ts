import { AppError } from '@shared/errors';
import { releaseFeedUrl } from '@shared/update/release';
import type { UpdateState } from '@shared/update/state';
import { isNewerVersion } from '@shared/update/version';

import { createLogger } from '../../logger';

import type { UpdateBackend } from './backend';
import type { PublishedRelease } from './feed';

const log = createLogger('update');

export interface UpdateServiceDeps {
  currentVersion: string;
  /** False for the portable exe and development builds. */
  canInstall: boolean;
  /** Loopback feed of the end-to-end test; null in normal use. */
  testFeed: string | null;
  backend: UpdateBackend;
  fetchLatestRelease: (testFeed: string | null) => Promise<PublishedRelease>;
  fetchSignedManifest: (
    feed: string,
    signal: AbortSignal,
  ) => Promise<{ manifest: Buffer; signature: Buffer }>;
  readSignedManifest: (manifest: Buffer, signature: Buffer) => { version: string; sha512: string };
  hashFile: (path: string) => Promise<string>;
  /** An export or a transcription is running. */
  hasUserJob: () => boolean;
  hasOtherInstance: () => Promise<boolean>;
  startInstallerAfterExit: (installerPath: string, version: string) => void;
  onStateChange: (state: UpdateState) => void;
  quit: () => void;
}

interface Download {
  path: string;
  sha512: string;
}

/**
 * Check → download → restart. The version always comes from the last check, never from the
 * renderer, and nothing is downloaded before the release's signature has been verified.
 */
export class UpdateService {
  private current: UpdateState = { status: 'idle' };
  private checking: Promise<UpdateState> | null = null;
  private abort: AbortController | null = null;
  private downloaded: Download | null = null;
  private quitting = false;

  constructor(private readonly deps: UpdateServiceDeps) {}

  get state(): UpdateState {
    return this.current;
  }

  get canInstall(): boolean {
    return this.deps.canInstall;
  }

  /** True once the app is quitting in order to install. */
  get installPending(): boolean {
    return this.quitting;
  }

  /** Rejects with UPDATE_CHECK_FAILED: a failed check must never read as "up to date". */
  check(): Promise<UpdateState> {
    this.checking ??= this.runCheck().finally(() => {
      this.checking = null;
    });
    return this.checking;
  }

  private async runCheck(): Promise<UpdateState> {
    const release = await this.deps.fetchLatestRelease(this.deps.testFeed);
    // Read the state after the request: the user may have started a download meanwhile.
    if (['downloading', 'ready', 'installing'].includes(this.current.status)) {
      return this.current;
    }
    const { version, downloadBytes } = release;
    this.publish(
      isNewerVersion(version, this.deps.currentVersion)
        ? { status: 'available', version, downloadBytes }
        : { status: 'idle' },
    );
    return this.current;
  }

  /** Failures end up in the state, with a reason to show; only a misplaced call rejects. */
  async download(): Promise<void> {
    const start = this.current;
    if (start.status === 'downloading') {
      return; // a second click
    }
    if (!this.deps.canInstall || (start.status !== 'available' && start.status !== 'failed')) {
      throw new AppError('INVALID_INPUT', 'There is no update to download.');
    }
    const { version } = start;
    const abort = new AbortController();
    this.abort = abort;
    this.publish({ status: 'downloading', version, percent: 0 });
    try {
      this.downloaded = await this.fetchVerified(version, abort.signal);
      this.publish({ status: 'ready', version });
    } catch (err) {
      if (abort.signal.aborted) {
        const downloadBytes = start.status === 'available' ? start.downloadBytes : null;
        this.publish({ status: 'available', version, downloadBytes });
      } else {
        this.fail(version, err);
      }
    } finally {
      this.abort = null;
    }
  }

  private async fetchVerified(version: string, signal: AbortSignal): Promise<Download> {
    const feed = this.deps.testFeed ?? releaseFeedUrl(version);
    const { manifest, signature } = await this.deps.fetchSignedManifest(feed, signal);
    const signed = this.deps.readSignedManifest(manifest, signature);
    if (signed.version !== version) {
      throw new AppError('UPDATE_FAILED', 'The release files are for another version.');
    }
    const path = await this.deps.backend.download(
      feed,
      version,
      (percent) => {
        this.reportProgress(version, percent);
      },
      signal,
    );
    const download = { path, sha512: signed.sha512 };
    await this.assertSigned(download);
    // Cancelled while hashing, once there was nothing left to abort.
    signal.throwIfAborted();
    return download;
  }

  /** electron-updater checks its own copy of the manifest, which is not the one we verified. */
  private async assertSigned({ path, sha512 }: Download): Promise<void> {
    if ((await this.deps.hashFile(path)) !== sha512) {
      throw new AppError(
        'UPDATE_FAILED',
        'The downloaded file does not match the signed release, so it was not installed.',
      );
    }
  }

  private reportProgress(version: string, raw: number): void {
    const percent = Math.min(100, Math.max(0, Math.floor(raw)));
    if (this.current.status === 'downloading' && this.current.percent !== percent) {
      this.publish({ status: 'downloading', version, percent });
    }
  }

  cancelDownload(): void {
    this.abort?.abort();
  }

  /** Quit and install. Rejects with UPDATE_BUSY while that would destroy work in progress. */
  async restart(): Promise<void> {
    const { downloaded } = this;
    if (this.current.status !== 'ready' || !downloaded) {
      throw new AppError('INVALID_INPUT', 'There is no update ready to install.');
    }
    this.assertNoUserJob();
    const { version } = this.current;
    this.publish({ status: 'installing', version });
    try {
      if (await this.deps.hasOtherInstance()) {
        throw new AppError(
          'UPDATE_BUSY',
          'Another ClipReframe window is open. Close it, then restart to update.',
        );
      }
      // The file may have waited on disk for hours since it was checked.
      await this.assertSigned(downloaded);
      this.assertNoUserJob();
    } catch (err) {
      if (err instanceof AppError && err.code === 'UPDATE_BUSY') {
        this.publish({ status: 'ready', version });
        throw err;
      }
      this.fail(version, err);
      return;
    }
    this.quitting = true;
    this.deps.quit();
  }

  private assertNoUserJob(): void {
    if (this.deps.hasUserJob()) {
      throw new AppError(
        'UPDATE_BUSY',
        'An export or a transcription is running. Restart to update once it has finished.',
      );
    }
  }

  /** Last step of the shutdown, after the app has cleaned up: the installer waits for our exit. */
  startInstaller(): void {
    if (this.quitting && this.downloaded && this.current.status === 'installing') {
      this.deps.startInstallerAfterExit(this.downloaded.path, this.current.version);
    }
  }

  private fail(version: string, err: unknown): void {
    log.error(`update to ${version} failed`, err);
    this.downloaded = null;
    // Our own errors are written for the user; anything else comes from the download itself.
    const reason =
      err instanceof AppError
        ? err.message
        : 'The download did not finish. Check your connection and your free disk space.';
    this.publish({ status: 'failed', version, reason });
  }

  private publish(state: UpdateState): void {
    this.current = state;
    this.deps.onStateChange(state);
  }
}
