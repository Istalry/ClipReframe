import { createDefaultSettings, projectSettingsSchema } from '../presets/schema';

import { createDefaultWatermark, watermarkSettingsSchema } from './schema';

describe('watermarkSettingsSchema', () => {
  it('accepts the defaults, which show nothing', () => {
    const defaults = createDefaultWatermark();
    expect(watermarkSettingsSchema.parse(defaults)).toEqual(defaults);
    expect(defaults.youtube.enabled || defaults.twitch.enabled).toBe(false);
  });

  it('rejects out-of-range values', () => {
    const defaults = createDefaultWatermark();
    for (const patch of [
      { size: 500 },
      { opacity: 0 },
      { positionY: 1.2 },
      { style: 'neon' },
      { youtube: { enabled: true, text: 'x'.repeat(41) } },
    ]) {
      expect(watermarkSettingsSchema.safeParse({ ...defaults, ...patch }).success).toBe(false);
    }
  });

  it('is off in configurations saved before 0.3.0', () => {
    const { watermark: _watermark, ...legacy } = createDefaultSettings();
    expect(projectSettingsSchema.parse(legacy).watermark).toEqual(createDefaultWatermark());
  });
});
