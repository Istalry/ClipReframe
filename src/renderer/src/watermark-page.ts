import type { WatermarkSettings } from '@shared/types';

import { drawWatermark } from './lib/watermark';

declare global {
  interface Window {
    /** Called by the command line, which has no window of its own to draw in. */
    drawWatermarkForCli?: (settings: WatermarkSettings) => string | null;
  }
}

window.drawWatermarkForCli = (settings) => drawWatermark(settings)?.toDataURL('image/png') ?? null;
