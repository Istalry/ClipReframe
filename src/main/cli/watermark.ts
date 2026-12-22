import { join } from 'node:path';

import { BrowserWindow } from 'electron';

import { AppError } from '@shared/errors';
import type { WatermarkSettings } from '@shared/types';
import { watermarkEntries } from '@shared/watermark/placement';

const PNG_PREFIX = 'data:image/png;base64,';

/**
 * Draw the watermark with the app's own code, in a page that is never shown: text needs a browser
 * canvas, and a second way to draw it would not match the preview.
 */
export async function drawWatermarkPng(
  settings: WatermarkSettings,
): Promise<Uint8Array<ArrayBuffer> | null> {
  if (watermarkEntries(settings).length === 0) {
    return null;
  }
  const win = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  try {
    await win.loadFile(join(__dirname, '../renderer/watermark.html'));
    const url: unknown = await win.webContents.executeJavaScript(
      `window.drawWatermarkForCli(${JSON.stringify(settings)})`,
    );
    if (typeof url !== 'string' || !url.startsWith(PNG_PREFIX)) {
      throw new AppError('EXPORT_FAILED', 'Could not draw the watermark');
    }
    return new Uint8Array(Buffer.from(url.slice(PNG_PREFIX.length), 'base64'));
  } finally {
    win.destroy();
  }
}
