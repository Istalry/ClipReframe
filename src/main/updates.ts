import { app, BrowserWindow } from 'electron';

import { parseTestFeed } from '@shared/update/release';

import { emit } from './ipc/handle';
import { jobs } from './services/jobs';
import { createUpdateBackend } from './services/update/backend';
import { fetchLatestRelease, fetchSignedManifest } from './services/update/feed';
import {
  hasOtherInstance,
  isInstalledCopy,
  startInstallerAfterExit,
} from './services/update/installer';
import { readSignedManifest, sha512Base64 } from './services/update/signature';
import { UpdateService } from './services/update/update-service';

/** The update service wired to Electron, the network and the disk. */
export function createUpdateService(): UpdateService {
  return new UpdateService({
    currentVersion: app.getVersion(),
    canInstall: isInstalledCopy(),
    testFeed: parseTestFeed(process.argv),
    backend: createUpdateBackend(),
    fetchLatestRelease,
    fetchSignedManifest,
    readSignedManifest: (manifest, signature) => readSignedManifest(manifest, signature),
    hashFile: sha512Base64,
    hasUserJob: () => jobs.hasUserJob(),
    hasOtherInstance,
    startInstallerAfterExit,
    onStateChange: (state) => {
      for (const window of BrowserWindow.getAllWindows()) {
        emit(window.webContents, 'update:state', state);
      }
    },
    quit: () => {
      app.quit();
    },
  });
}
