import { autoUpdater, CancellationToken, type ProgressInfo } from 'electron-updater';

import { AppError } from '@shared/errors';

import { createLogger } from '../../logger';

const log = createLogger('updater');

/** The only part of electron-updater the app uses, so tests never download anything. */
export interface UpdateBackend {
  /**
   * Download the installer that `feed` offers and return its path. Resumes from the cache when the
   * same file was already downloaded.
   */
  download(
    feed: string,
    version: string,
    onProgress: (percent: number) => void,
    signal: AbortSignal,
  ): Promise<string>;
}

export function createUpdateBackend(): UpdateBackend {
  const updater = autoUpdater;
  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = false;
  updater.allowDowngrade = false;
  updater.disableWebInstaller = true;
  // Rebuild the new installer from the previous one, which the setup keeps in the updater's cache,
  // and download only the blocks that changed. Any problem falls back to the full download.
  updater.disableDifferentialDownload = false;
  updater.logger = log;
  // electron-updater sends a random id per installation for staged roll-outs. ClipReframe has none
  // and promises to send nothing that identifies the user, so the header is blanked.
  updater.requestHeaders = { 'x-user-staging-id': '00000000-0000-0000-0000-000000000000' };
  // Failures also reject the calls below; without a listener the event itself would throw.
  updater.on('error', (err) => {
    log.warn(err.message);
  });

  return {
    async download(feed, version, onProgress, signal) {
      // GitHub's download servers answer one range per request only.
      updater.setFeedURL({ provider: 'generic', url: feed, useMultipleRangeRequest: false });
      const offered = await updater.checkForUpdates();
      if (!offered?.isUpdateAvailable || offered.updateInfo.version !== version) {
        throw new AppError('UPDATE_FAILED', 'The release files are for another version.');
      }
      const token = new CancellationToken();
      const cancel = (): void => {
        token.cancel();
      };
      const report = ({ percent }: ProgressInfo): void => {
        onProgress(percent);
      };
      if (signal.aborted) {
        throw new AppError('UPDATE_CANCELLED', 'Cancelled');
      }
      signal.addEventListener('abort', cancel, { once: true });
      updater.on('download-progress', report);
      try {
        const files = await updater.downloadUpdate(token);
        const installer = files.find((f) => f.toLowerCase().endsWith('.exe'));
        if (!installer) {
          throw new AppError('UPDATE_FAILED', 'The release has no installer.');
        }
        return installer;
      } finally {
        signal.removeEventListener('abort', cancel);
        updater.off('download-progress', report);
      }
    },
  };
}
