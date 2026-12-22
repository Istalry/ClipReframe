import { join } from 'node:path';

import { electronApp, optimizer } from '@electron-toolkit/utils';
import { app, BrowserWindow, shell } from 'electron';

import { registerIpcHandlers } from './ipc';
import { createLogger } from './logger';
import { registerMediaProtocolHandler, registerMediaSchemePrivileges } from './media-protocol';
import { detectHardwareEncoders } from './services/encoders';
import { jobs } from './services/jobs';
import { OutroLibrary } from './services/outro-library';
import { PresetsStore } from './services/presets-store';
import { disposePreviewAudio } from './services/preview-audio';
import { disposeProxy } from './services/proxy';
import type { UpdateService } from './services/update/update-service';
import { createUpdateService } from './updates';

const log = createLogger('main');

/** How long an updating app may take to exit; the installer helper gives up waiting after 60 s. */
const FORCED_EXIT_MS = 3000;

let updates: UpdateService | null = null;
let cleanUp: Promise<unknown> = Promise.resolve();

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0f0f12',
    title: 'ClipReframe',
    webPreferences: {
      // Built as CommonJS (.cjs) because sandboxed preload scripts cannot be ES modules.
      preload: join(__dirname, '../preload/index.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.on('ready-to-show', () => {
    win.show();
  });

  // A dropped file must never navigate the window away from the app.
  win.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });

  // Any external link opens in the default browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'));
  }
  return win;
}

/** Start the normal app, with its window. Must run before Electron is ready. */
export function startGui(): void {
  registerMediaSchemePrivileges();

  void app.whenReady().then(() => {
    // Must match `appId` in electron-builder.yml: the installer writes it into the shortcuts, and
    // Windows groups the window with its taskbar pin by comparing the two.
    electronApp.setAppUserModelId('com.istalry.clipreframe');
    app.on('browser-window-created', (_, window) => {
      optimizer.watchWindowShortcuts(window);
    });

    registerMediaProtocolHandler();
    const presets = PresetsStore.forUserData(app.getPath('userData'));
    const outros = OutroLibrary.forUserData(app.getPath('userData'));
    updates = createUpdateService();
    registerIpcHandlers(presets, outros, updates);
    // Drop outro copies that no preset references any more (a deleted preset's outro, typically).
    void presets
      .load()
      .then((file) => outros.prune(file.presets.map((p) => p.outro?.path)))
      .catch((err: unknown) => {
        log.warn('outro clean-up skipped', err);
      });
    createWindow();
    // Warm the GPU encoder probe so the first export does not wait for it.
    void detectHardwareEncoders();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
    log.info('ready');
  });

  app.on('before-quit', () => {
    // Kill any ffmpeg/whisper still running so we never leave orphans behind.
    jobs.cancelAll();
    cleanUp = Promise.allSettled([disposePreviewAudio(), disposeProxy()]);
  });

  app.on('will-quit', (event) => {
    const service = updates;
    if (!service?.installPending) {
      return;
    }
    // Start the installer last: it kills a copy that is still running, clean-up included.
    event.preventDefault();
    void cleanUp.then(() => {
      try {
        service.startInstaller();
      } catch (err) {
        log.error('could not start the installer', err);
      }
      setTimeout(() => process.exit(0), FORCED_EXIT_MS);
      app.exit(0);
    });
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
