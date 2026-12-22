import type { OutroLibrary } from '../services/outro-library';
import type { PresetsStore } from '../services/presets-store';
import type { UpdateService } from '../services/update/update-service';

import { registerAppHandlers } from './app';
import { registerAudioHandlers } from './audio';
import { registerDialogHandlers } from './dialog';
import { registerExportHandlers } from './export';
import { registerFontHandlers } from './fonts';
import { registerOutroHandlers } from './outro';
import { registerPresetHandlers } from './presets';
import { registerSubtitleHandlers } from './subtitles';
import { registerUpdateHandlers } from './update';
import { registerVideoHandlers } from './video';

export function registerIpcHandlers(
  presets: PresetsStore,
  outros: OutroLibrary,
  updates: UpdateService,
): void {
  registerAppHandlers();
  registerDialogHandlers();
  registerVideoHandlers();
  registerPresetHandlers(presets);
  registerOutroHandlers(outros);
  registerFontHandlers();
  registerSubtitleHandlers();
  registerExportHandlers();
  registerAudioHandlers();
  registerUpdateHandlers(updates);
}
