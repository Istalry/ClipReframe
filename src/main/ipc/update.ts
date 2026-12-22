import { app, shell } from 'electron';

import { UPDATED_SWITCH } from '@shared/update/relaunch-script';
import { RELEASES_PAGE, releasePageUrl } from '@shared/update/release';

import type { UpdateService } from '../services/update/update-service';

import { handle } from './handle';

export function registerUpdateHandlers(updates: UpdateService): void {
  handle('update:info', () => ({
    currentVersion: app.getVersion(),
    canInstall: updates.canInstall,
    justUpdated: process.argv.includes(UPDATED_SWITCH),
    state: updates.state,
  }));
  handle('update:check', () => updates.check());
  handle('update:download', () => updates.download());
  handle('update:cancelDownload', () => {
    updates.cancelDownload();
  });
  handle('update:restart', () => updates.restart());
  handle('update:openReleasePage', () => {
    const { state } = updates;
    return shell.openExternal(
      state.status === 'idle' ? RELEASES_PAGE : releasePageUrl(state.version),
    );
  });
}
